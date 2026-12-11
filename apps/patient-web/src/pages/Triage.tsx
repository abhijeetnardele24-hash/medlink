import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  MapPin,
  Clock,
  ArrowRight,
  ArrowLeft,
  Languages,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import { usePatientDashboard } from '../hooks/usePatientDashboard';
import {
  PageHeader,
  Button,
  StatusBadge,
  EmptyState,
  InlineAlert,
  FormField,
} from '../components/ui';
import { formatDoctorName, getInitials } from '../lib/formatters';

interface DoctorItem {
  id: string;
  fullName: string;
  speciality: string;
  facilityName?: string | null;
  languagesSpoken?: string[];
  supportedModes?: string[];
  experienceYears?: number;
  consultationFee?: number;
  bio?: string | null;
}

export const Triage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { doctors, openSlots, loading: loadingDir } = usePatientDashboard();

  const initialQ = searchParams.get('q') || '';
  const initialMode = (searchParams.get('mode') as 'all' | 'video' | 'offline') || 'all';
  const initialTab = searchParams.get('tab') === 'intake' ? 'intake' : 'directory';

  const [activeTab, setActiveTab] = useState<'directory' | 'intake'>(initialTab);

  // Directory filters
  const [searchText, setSearchText] = useState(initialQ);
  const [specialityFilter, setSpecialityFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState<string>(initialMode);
  const [languageFilter, setLanguageFilter] = useState('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sortBy, setSortBy] = useState<'earliest' | 'fee_asc' | 'name'>('earliest');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(6);

  // Guided Intake (multi-step)
  const [intakeStep, setIntakeStep] = useState<1 | 2 | 3>(1);
  const [symptomText, setSymptomText] = useState(initialQ);
  const [durationText, setDurationText] = useState('A few days');
  const [preferredMode, setPreferredMode] = useState('video');
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeError, setIntakeError] = useState('');
  const [intakeResult, setIntakeResult] = useState<{
    recommendationReason: string;
    speciality: string;
    data: DoctorItem[];
  } | null>(null);

  useEffect(() => {
    if (initialQ) {
      setSearchText(initialQ);
      setSymptomText(initialQ);
    }
  }, [initialQ]);

  const specialities = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach((d) => {
      if (d.speciality) set.add(d.speciality);
    });
    return Array.from(set).sort();
  }, [doctors]);

  const languages = useMemo(() => {
    const set = new Set<string>();
    doctors.forEach((d) => {
      (d.languagesSpoken || []).forEach((l) => set.add(l));
    });
    return Array.from(set).sort();
  }, [doctors]);

  const slotsByDoctor = useMemo(() => {
    const map = new Map<string, typeof openSlots>();
    const sorted = [...openSlots].sort(
      (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
    );
    for (const s of sorted) {
      const arr = map.get(s.doctorId) || [];
      arr.push(s);
      map.set(s.doctorId, arr);
    }
    return map;
  }, [openSlots]);

  const filteredDoctors = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const list = (doctors as DoctorItem[]).filter((doc) => {
      if (specialityFilter !== 'all' && doc.speciality !== specialityFilter) return false;
      if (languageFilter !== 'all' && !(doc.languagesSpoken || []).includes(languageFilter)) {
        return false;
      }
      const docSlots = slotsByDoctor.get(doc.id) || [];
      if (onlyAvailable && docSlots.length === 0) return false;
      if (modeFilter !== 'all') {
        const hasModeInSlots = docSlots.some((s) => (s.supportedModes || []).includes(modeFilter));
        const hasModeInDoc = (doc.supportedModes || []).includes(modeFilter);
        if (docSlots.length > 0 ? !hasModeInSlots : doc.supportedModes ? !hasModeInDoc : false) {
          return false;
        }
      }
      if (!q) return true;
      return (
        doc.fullName?.toLowerCase().includes(q) ||
        doc.speciality?.toLowerCase().includes(q) ||
        doc.facilityName?.toLowerCase().includes(q) ||
        doc.bio?.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === 'fee_asc') {
        return (a.consultationFee ?? 99999) - (b.consultationFee ?? 99999);
      }
      if (sortBy === 'name') {
        return formatDoctorName(a.fullName).localeCompare(formatDoctorName(b.fullName));
      }
      const aNext = slotsByDoctor.get(a.id)?.[0]?.startsAt;
      const bNext = slotsByDoctor.get(b.id)?.[0]?.startsAt;
      if (aNext && bNext) return new Date(aNext).getTime() - new Date(bNext).getTime();
      if (aNext) return -1;
      if (bNext) return 1;
      return 0;
    });
  }, [
    doctors,
    searchText,
    specialityFilter,
    languageFilter,
    modeFilter,
    onlyAvailable,
    sortBy,
    slotsByDoctor,
  ]);

  const handleRunIntake = async () => {
    if (!symptomText.trim()) return;
    setIntakeLoading(true);
    setIntakeError('');
    try {
      const combinedQuery = `${symptomText.trim()} (duration: ${durationText}, preferred mode: ${preferredMode})`;
      const res = await api.get(`/doctors/recommend?query=${encodeURIComponent(combinedQuery)}`);
      setIntakeResult(res.data);
      setIntakeStep(3);
    } catch (err) {
      console.error(err);
      setIntakeError('Unable to load specialist routing right now. You can browse all verified clinicians below.');
    } finally {
      setIntakeLoading(false);
    }
  };

  const renderDoctorCard = (doc: DoctorItem) => {
    const docSlots = slotsByDoctor.get(doc.id) || [];
    const nextThreeSlots = docSlots.slice(0, 3);
    const fee = doc.consultationFee ?? docSlots[0]?.consultationFee;
    const facility = doc.facilityName || docSlots[0]?.facilityName || 'Telehealth & Clinic';

    return (
      <article
        key={doc.id}
        className="bg-white border border-[#D9E2EC] rounded-[14px] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="flex items-start gap-4 min-w-0 flex-1">
          <div className="w-12 h-12 rounded-[10px] bg-[#EAF0F5] border border-[#D9E2EC] text-[#102A43] font-semibold text-[15px] flex items-center justify-center shrink-0">
            {getInitials(doc.fullName)}
          </div>
          <div className="min-w-0 space-y-1.5 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[17px] font-bold text-[#102A43]">
                {formatDoctorName(doc.fullName)}
              </h3>
              <StatusBadge tone="verified" label="Verified" />
            </div>

            <div className="text-[14px] font-medium text-[#2563EB]">
              {doc.speciality}
              {typeof doc.experienceYears === 'number' && doc.experienceYears > 0 && (
                <span className="text-[#627D98] font-normal">
                  {' '}
                  · {doc.experienceYears} yrs experience
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#627D98]">
              <span className="inline-flex items-center gap-1">
                <MapPin size={14} aria-hidden="true" />
                {facility}
              </span>
              {doc.languagesSpoken && doc.languagesSpoken.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Languages size={14} aria-hidden="true" />
                  {doc.languagesSpoken.join(', ')}
                </span>
              )}
              {typeof fee === 'number' && (
                <span className="font-semibold text-[#102A43] tabular-nums">
                  ₹{fee} consultation fee
                </span>
              )}
            </div>

            {/* Next 3 available slot chips */}
            {nextThreeSlots.length > 0 ? (
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-medium text-[#627D98] inline-flex items-center gap-1">
                  <Clock size={13} aria-hidden="true" /> Next available:
                </span>
                {nextThreeSlots.map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => navigate(`/doctor/${doc.id}?slotId=${slot.id}`)}
                    className="min-h-[34px] px-2.5 py-1 rounded-[8px] bg-[#E6F4F2] hover:bg-[#D1ECE8] border border-[#B2DFDA] text-[#0B6E64] text-[12px] font-semibold tabular-nums transition-colors cursor-pointer"
                  >
                    {new Date(slot.startsAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </button>
                ))}
              </div>
            ) : (
              <p className="pt-1 text-[13px] text-[#627D98]">
                View profile to check upcoming schedule
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 flex sm:flex-row lg:flex-col items-stretch lg:items-end justify-between gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#D9E2EC]">
          <Button
            variant="primary"
            onClick={() => navigate(`/doctor/${doc.id}`)}
            icon={<ArrowRight size={16} />}
          >
            Book Appointment
          </Button>
        </div>
      </article>
    );
  };

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        title="Find Care"
        subtitle="Browse verified clinicians by speciality and availability, or use guided intake for a speciality recommendation"
        tabs={[
          { id: 'directory', label: 'Browse Clinicians', count: filteredDoctors.length },
          { id: 'intake', label: 'Guided Symptom Intake' },
        ]}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as 'directory' | 'intake')}
      />

      {activeTab === 'directory' ? (
        <div className="space-y-5">
          {/* Search & Filters Bar */}
          <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
                <Search
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    setVisibleCount(6);
                  }}
                  placeholder="Search doctor name, speciality, or hospital..."
                  aria-label="Search clinicians"
                  className="input-field pl-10"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={specialityFilter}
                  onChange={(e) => {
                    setSpecialityFilter(e.target.value);
                    setVisibleCount(6);
                  }}
                  aria-label="Filter by speciality"
                  className="input-field"
                >
                  <option value="all">All Specialities</option>
                  {specialities.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex gap-2">
                <select
                  value={modeFilter}
                  onChange={(e) => {
                    setModeFilter(e.target.value);
                    setVisibleCount(6);
                  }}
                  aria-label="Filter by consultation mode"
                  className="input-field flex-1"
                >
                  <option value="all">All Modes</option>
                  <option value="video">Video</option>
                  <option value="audio">Audio</option>
                  <option value="async_chat">Async Chat</option>
                  <option value="offline">In-Person</option>
                </select>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setShowMoreFilters((v) => !v)}
                  aria-expanded={showMoreFilters}
                >
                  {showMoreFilters ? 'Less' : 'More filters'}
                </Button>
              </div>
            </div>

            {showMoreFilters && (
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#D9E2EC]">
                <select
                  value={languageFilter}
                  onChange={(e) => {
                    setLanguageFilter(e.target.value);
                    setVisibleCount(6);
                  }}
                  aria-label="Filter by language"
                  className="h-10 px-3 rounded-[8px] border border-[#D9E2EC] bg-white text-[14px] text-[#334E68]"
                >
                  <option value="all">Any Language</option>
                  {languages.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'earliest' | 'fee_asc' | 'name')}
                  aria-label="Sort clinicians"
                  className="h-10 px-3 rounded-[8px] border border-[#D9E2EC] bg-white text-[14px] text-[#334E68]"
                >
                  <option value="earliest">Sort: Earliest Available</option>
                  <option value="fee_asc">Sort: Lowest Fee</option>
                  <option value="name">Sort: Name (A–Z)</option>
                </select>

                <label className="inline-flex items-center gap-2 text-[14px] font-medium text-[#334E68] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => {
                      setOnlyAvailable(e.target.checked);
                      setVisibleCount(6);
                    }}
                    className="w-4 h-4 accent-[#2563EB]"
                  />
                  <span>Has open slots now</span>
                </label>
              </div>
            )}

            {/* Applied Filter Chips */}
            {(searchText ||
              specialityFilter !== 'all' ||
              modeFilter !== 'all' ||
              languageFilter !== 'all' ||
              onlyAvailable) && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D9E2EC]">
                <span className="text-[13px] text-[#627D98]">Active filters:</span>
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    className="px-2.5 py-1 rounded-[6px] bg-[#EAF0F5] text-[#102A43] text-[13px] font-medium border-0 cursor-pointer"
                  >
                    “{searchText}” ×
                  </button>
                )}
                {specialityFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSpecialityFilter('all')}
                    className="px-2.5 py-1 rounded-[6px] bg-[#EAF0F5] text-[#102A43] text-[13px] font-medium border-0 cursor-pointer"
                  >
                    {specialityFilter} ×
                  </button>
                )}
                {modeFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setModeFilter('all')}
                    className="px-2.5 py-1 rounded-[6px] bg-[#EAF0F5] text-[#102A43] text-[13px] font-medium border-0 cursor-pointer"
                  >
                    Mode: {modeFilter} ×
                  </button>
                )}
                {languageFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setLanguageFilter('all')}
                    className="px-2.5 py-1 rounded-[6px] bg-[#EAF0F5] text-[#102A43] text-[13px] font-medium border-0 cursor-pointer"
                  >
                    {languageFilter} ×
                  </button>
                )}
                {onlyAvailable && (
                  <button
                    type="button"
                    onClick={() => setOnlyAvailable(false)}
                    className="px-2.5 py-1 rounded-[6px] bg-[#EAF0F5] text-[#102A43] text-[13px] font-medium border-0 cursor-pointer"
                  >
                    Open slots only ×
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setSpecialityFilter('all');
                    setModeFilter('all');
                    setLanguageFilter('all');
                    setOnlyAvailable(false);
                    setVisibleCount(6);
                  }}
                  className="text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] bg-transparent border-0 cursor-pointer ml-auto"
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* Results (Progressive loading: 6 initially) */}
          {loadingDir ? (
            <div className="space-y-3">
              <div className="h-32 bg-white border border-[#D9E2EC] rounded-[14px] animate-pulse" />
              <div className="h-32 bg-white border border-[#D9E2EC] rounded-[14px] animate-pulse" />
            </div>
          ) : filteredDoctors.length === 0 ? (
            <EmptyState
              icon={<Search size={22} />}
              title="No clinicians match these filters"
              description="Try broadening your speciality, language, or availability filters."
              action={
                <Button variant="secondary" onClick={() => setActiveTab('intake')}>
                  Try Guided Symptom Helper
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredDoctors.slice(0, visibleCount).map(renderDoctorCard)}
              {filteredDoctors.length > visibleCount && (
                <div className="pt-2 flex justify-center">
                  <Button
                    variant="secondary"
                    onClick={() => setVisibleCount((c) => c + 6)}
                  >
                    Show more clinicians ({filteredDoctors.length - visibleCount} remaining)
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Guided Symptom Intake Flow */
        <div className="max-w-3xl space-y-5">
          {/* Emergency Disclaimer */}
          <InlineAlert tone="warning" title="Not for medical emergencies">
            This intake helper suggests a relevant medical speciality and does not provide a
            medical diagnosis. If you are experiencing chest pain, severe bleeding, or difficulty
            breathing, contact emergency services immediately.
          </InlineAlert>

          {/* Progress Bar */}
          <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-6 space-y-6">
            <div className="flex items-center justify-between text-[13px] font-medium text-[#627D98]">
              <span>Step {intakeStep} of 3</span>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`h-1.5 w-8 rounded-full ${
                      step <= intakeStep ? 'bg-[#2563EB]' : 'bg-[#D9E2EC]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {intakeStep === 1 && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-[20px] font-bold text-[#102A43]">
                    What symptoms or health concerns would you like help with?
                  </h2>
                  <p className="text-[14px] text-[#627D98] mt-1">
                    Describe what you are experiencing in plain words.
                  </p>
                </div>

                <FormField
                  label="Primary concern or symptoms"
                  htmlFor="intake-symptoms"
                  helper="Example: recurring migraine headaches, skin rash on arms, or annual heart checkup."
                  required
                >
                  <textarea
                    id="intake-symptoms"
                    rows={3}
                    className="input-field py-2.5"
                    placeholder="Describe your symptoms or reason for visit..."
                    value={symptomText}
                    onChange={(e) => setSymptomText(e.target.value)}
                  />
                </FormField>

                <div className="flex justify-end pt-2">
                  <Button
                    variant="primary"
                    disabled={!symptomText.trim()}
                    onClick={() => setIntakeStep(2)}
                    icon={<ArrowRight size={16} />}
                  >
                    Continue
                  </Button>
                </div>
              </div>
            )}

            {intakeStep === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-[20px] font-bold text-[#102A43]">
                    A little more context
                  </h2>
                  <p className="text-[14px] text-[#627D98] mt-1">
                    This helps us suggest the most appropriate care setting.
                  </p>
                </div>

                <FormField label="How long have you noticed this?">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {['Today', 'A few days', '1–2 weeks', 'Ongoing / routine'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDurationText(opt)}
                        className={`min-h-[42px] px-3 rounded-[8px] border text-[13px] font-medium transition-colors ${
                          durationText === opt
                            ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB] font-semibold'
                            : 'bg-white border-[#D9E2EC] text-[#334E68] hover:bg-[#EAF0F5]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </FormField>

                <FormField label="Preferred consultation format">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'video', label: 'Video Consultation' },
                      { id: 'audio', label: 'Audio Call' },
                      { id: 'offline', label: 'In-Person Clinic' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPreferredMode(opt.id)}
                        className={`min-h-[42px] px-3 rounded-[8px] border text-[13px] font-medium transition-colors ${
                          preferredMode === opt.id
                            ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB] font-semibold'
                            : 'bg-white border-[#D9E2EC] text-[#334E68] hover:bg-[#EAF0F5]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </FormField>

                {intakeError && <InlineAlert tone="danger">{intakeError}</InlineAlert>}

                <div className="flex items-center justify-between pt-2">
                  <Button
                    variant="secondary"
                    onClick={() => setIntakeStep(1)}
                    icon={<ArrowLeft size={16} />}
                  >
                    Back
                  </Button>
                  <Button
                    variant="primary"
                    loading={intakeLoading}
                    onClick={handleRunIntake}
                    icon={<Search size={16} />}
                  >
                    Find Recommended Specialists
                  </Button>
                </div>
              </div>
            )}

            {intakeStep === 3 && intakeResult && (
              <div className="space-y-5">
                <div className="p-4 rounded-[10px] bg-[#E6F4F2] border border-[#B2DFDA] space-y-1">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[#0B6E64]">
                    <CheckCircle2 size={17} aria-hidden="true" />
                    Suggested Speciality: {intakeResult.speciality}
                  </div>
                  <p className="text-[14px] text-[#102A43] leading-relaxed">
                    {intakeResult.recommendationReason}
                  </p>
                </div>

                <div className="flex items-center justify-between">
                  <h3 className="text-[16px] font-semibold text-[#102A43]">
                    Matching Clinicians ({intakeResult.data.length})
                  </h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIntakeStep(1)}
                  >
                    Start new intake
                  </Button>
                </div>

                {intakeResult.data.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<AlertTriangle size={20} />}
                    title={`No ${intakeResult.speciality} specialists currently listed`}
                    description="Browse the full clinician directory to book with a General Practitioner."
                    action={
                      <Button variant="primary" onClick={() => setActiveTab('directory')}>
                        Browse All Clinicians
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3">{intakeResult.data.map(renderDoctorCard)}</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default Triage;
