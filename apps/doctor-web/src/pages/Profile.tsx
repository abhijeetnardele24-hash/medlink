import React, { useState, useEffect } from 'react';
import { Edit3, Save } from 'lucide-react';
import { api } from '../lib/api';
import {
  PageHeader,
  Button,
  StatusBadge,
  InlineAlert,
  FormField,
  Modal,
} from '../components/ui';
import { formatDoctorName, getInitials } from '../lib/formatters';
import { SkeletonBlock } from '../components/Skeleton';

interface DoctorProfile {
  id?: string;
  fullName: string;
  speciality: string;
  facilityName: string;
  languagesSpoken: string[];
  supportedModes: string[];
  verificationStatus: string;
  bio: string;
  contactNumber: string;
  registrationNumber: string;
  educationBackground: string;
  experienceYears: number;
  consultationFee: number;
  isPartTime: boolean;
}

const AVAILABLE_SPECIALITIES = [
  'General Practice',
  'Cardiology',
  'Dermatology',
  'Pediatrics',
  'Neurology',
  'Orthopedics',
  'Gynecology',
  'Psychiatry',
  'ENT Specialist',
  'Ophthalmology',
  'Endocrinology',
  'Gastroenterology',
  'General Medicine',
];

const AVAILABLE_LANGUAGES = [
  'English',
  'Hindi',
  'Marathi',
  'Gujarati',
  'Tamil',
  'Telugu',
  'Kannada',
  'Bengali',
  'Malayalam',
  'Punjabi',
];

const CONSULTATION_MODES = [
  { id: 'video', label: 'Video Call' },
  { id: 'audio', label: 'Audio Call' },
  { id: 'async_chat', label: 'Async Chat' },
  { id: 'offline', label: 'In-Person Clinic' },
];

export const Profile: React.FC = () => {
  const [profile, setProfile] = useState<DoctorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<DoctorProfile>({
    fullName: '',
    speciality: 'General Practice',
    facilityName: '',
    languagesSpoken: ['English', 'Hindi'],
    supportedModes: ['video', 'audio', 'async_chat'],
    verificationStatus: 'verified',
    bio: '',
    contactNumber: '',
    registrationNumber: '',
    educationBackground: '',
    experienceYears: 5,
    consultationFee: 500,
    isPartTime: false,
  });

  const fetchProfile = async () => {
    try {
      const response = await api.get('/doctors/me');
      const data = response.data;
      setProfile(data);
      setFormData({
        fullName: data.fullName || '',
        speciality: data.speciality || 'General Practice',
        facilityName: data.facilityName || '',
        languagesSpoken:
          data.languagesSpoken && data.languagesSpoken.length > 0
            ? data.languagesSpoken
            : ['English', 'Hindi'],
        supportedModes:
          data.supportedModes && data.supportedModes.length > 0
            ? data.supportedModes
            : ['video', 'audio'],
        verificationStatus: data.verificationStatus || 'verified',
        bio: data.bio || '',
        contactNumber: data.contactNumber || '',
        registrationNumber: data.registrationNumber || '',
        educationBackground: data.educationBackground || '',
        experienceYears: data.experienceYears ?? 5,
        consultationFee: data.consultationFee ?? 500,
        isPartTime: Boolean(data.isPartTime),
      });
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { error?: string } } };
      if (e.response?.status === 404) {
        setIsEditing(true);
      } else {
        setError(e.response?.data?.error || 'Failed to load profile');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleToggleLanguage = (lang: string) => {
    setFormData((prev) => {
      const exists = prev.languagesSpoken.includes(lang);
      return {
        ...prev,
        languagesSpoken: exists
          ? prev.languagesSpoken.filter((l) => l !== lang)
          : [...prev.languagesSpoken, lang],
      };
    });
  };

  const handleToggleMode = (mode: string) => {
    setFormData((prev) => {
      const exists = prev.supportedModes.includes(mode);
      if (exists && prev.supportedModes.length === 1) return prev;
      return {
        ...prev,
        supportedModes: exists
          ? prev.supportedModes.filter((m) => m !== mode)
          : [...prev.supportedModes, mode],
      };
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccessMsg('');

    try {
      await api.patch('/doctors/me', formData);
      setSuccessMsg('Profile updated successfully.');
      setIsEditing(false);
      await fetchProfile();
      setTimeout(() => setSuccessMsg(''), 4000);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { error?: string; message?: string } } };
      setError(e.response?.data?.error || e.response?.data?.message || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-10 w-48" />
        <SkeletonBlock className="h-44 w-full rounded-[14px]" />
        <SkeletonBlock className="h-56 w-full rounded-[14px]" />
      </div>
    );
  }

  if (error && !profile && !isEditing) {
    return (
      <InlineAlert
        tone="danger"
        title="Unable to load clinician profile"
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setError('');
              setLoading(true);
              fetchProfile();
            }}
          >
            Retry
          </Button>
        }
      >
        {error}
      </InlineAlert>
    );
  }

  const doc = profile || formData;
  const isVerified = doc.verificationStatus === 'verified';

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        title="Clinician Profile"
        subtitle="Manage your credentials, practice details, fees, and supported consultation modes"
        actions={
          <>
            <StatusBadge
              tone={isVerified ? 'verified' : 'pending'}
              label={isVerified ? 'Verified Practitioner' : doc.verificationStatus.replace(/_/g, ' ')}
            />
            <Button variant="primary" onClick={() => setIsEditing(true)} icon={<Edit3 size={16} />}>
              Edit Profile
            </Button>
          </>
        }
      />

      {successMsg && <InlineAlert tone="success">{successMsg}</InlineAlert>}
      {error && <InlineAlert tone="danger">{error}</InlineAlert>}

      <div className="bg-white border border-[#D9E2EC] rounded-[14px] divide-y divide-[#D9E2EC]">
        {/* Section 1: Identity */}
        <section className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-[12px] bg-[#102A43] text-white font-semibold text-[18px] flex items-center justify-center shrink-0">
              {getInitials(doc.fullName)}
            </div>
            <div className="min-w-0">
              <h2 className="text-[20px] font-bold text-[#102A43] truncate">
                {formatDoctorName(doc.fullName)}
              </h2>
              <p className="text-[14px] text-[#334E68]">
                {doc.speciality} · {doc.facilityName || 'Independent Practice'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <div>
              <div className="text-[12px] text-[#627D98]">Experience</div>
              <div className="text-[16px] font-bold text-[#102A43] tabular-nums">
                {doc.experienceYears} yrs
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[#627D98]">Consultation Fee</div>
              <div className="text-[16px] font-bold text-[#102A43] tabular-nums">
                ₹{doc.consultationFee}
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Credentials & Contact */}
        <section className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="text-[14px] font-semibold uppercase tracking-wider text-[#627D98]">
              Credentials & Practice
            </h3>
            <dl className="divide-y divide-[#D9E2EC] text-[14px]">
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#627D98]">Registration No.</dt>
                <dd className="font-mono font-semibold text-[#102A43]">
                  {doc.registrationNumber || 'Not provided'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#627D98]">Education</dt>
                <dd className="font-medium text-[#102A43] text-right">
                  {doc.educationBackground || 'Not specified'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#627D98]">Contact Phone</dt>
                <dd className="font-medium text-[#102A43] tabular-nums">
                  {doc.contactNumber || 'Not provided'}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#627D98]">Practice Type</dt>
                <dd className="font-medium text-[#102A43]">
                  {doc.isPartTime ? 'Part-time' : 'Full-time'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-4">
            <h3 className="text-[14px] font-semibold uppercase tracking-wider text-[#627D98]">
              Consultation Modes & Languages
            </h3>
            <div>
              <div className="text-[13px] font-medium text-[#627D98] mb-1.5">Supported Modes</div>
              <div className="flex flex-wrap gap-1.5">
                {doc.supportedModes.map((m) => {
                  const found = CONSULTATION_MODES.find((c) => c.id === m);
                  return (
                    <StatusBadge
                      key={m}
                      tone="info"
                      label={found ? found.label : m}
                      showIcon={false}
                    />
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-[13px] font-medium text-[#627D98] mb-1.5">Languages Spoken</div>
              <div className="flex flex-wrap gap-1.5">
                {doc.languagesSpoken.map((lang) => (
                  <StatusBadge key={lang} tone="neutral" label={lang} showIcon={false} />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Biography */}
        <section className="p-6">
          <h3 className="text-[14px] font-semibold uppercase tracking-wider text-[#627D98] mb-2">
            Clinical Biography
          </h3>
          <p className="text-[14px] text-[#334E68] leading-relaxed max-w-3xl">
            {doc.bio || 'No professional biography added yet. Click Edit Profile to introduce your background to patients.'}
          </p>
        </section>
      </div>

      {/* Edit Modal */}
      <Modal
        open={isEditing}
        onClose={() => setIsEditing(false)}
        title="Edit Clinician Profile"
        subtitle="Changes update your public directory listing immediately."
        maxWidthClass="max-w-2xl"
      >
        <form id="doctor-profile-form" onSubmit={handleSaveProfile} className="space-y-6">
          {/* Identity Section */}
          <div className="space-y-4">
            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[#627D98] border-b border-[#D9E2EC] pb-1.5">
              Identity & Credentials
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Full Name" htmlFor="doc-name" required>
                <input
                  id="doc-name"
                  type="text"
                  className="input-field"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  required
                />
              </FormField>
              <FormField label="Speciality" htmlFor="doc-spec" required>
                <select
                  id="doc-spec"
                  className="input-field"
                  value={formData.speciality}
                  onChange={(e) => setFormData({ ...formData, speciality: e.target.value })}
                >
                  {AVAILABLE_SPECIALITIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Medical Registration No." htmlFor="doc-reg" required>
                <input
                  id="doc-reg"
                  type="text"
                  className="input-field"
                  value={formData.registrationNumber}
                  onChange={(e) => setFormData({ ...formData, registrationNumber: e.target.value })}
                  required
                />
              </FormField>
              <FormField label="Education & Degrees" htmlFor="doc-edu">
                <input
                  id="doc-edu"
                  type="text"
                  className="input-field"
                  placeholder="e.g. MBBS, MD (Cardiology)"
                  value={formData.educationBackground}
                  onChange={(e) =>
                    setFormData({ ...formData, educationBackground: e.target.value })
                  }
                />
              </FormField>
            </div>
          </div>

          {/* Practice & Fees */}
          <div className="space-y-4">
            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[#627D98] border-b border-[#D9E2EC] pb-1.5">
              Practice & Consultation Fees
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Clinic / Hospital Name" htmlFor="doc-facility">
                <input
                  id="doc-facility"
                  type="text"
                  className="input-field"
                  value={formData.facilityName}
                  onChange={(e) => setFormData({ ...formData, facilityName: e.target.value })}
                />
              </FormField>
              <FormField label="Contact Number" htmlFor="doc-phone">
                <input
                  id="doc-phone"
                  type="tel"
                  className="input-field"
                  value={formData.contactNumber}
                  onChange={(e) => setFormData({ ...formData, contactNumber: e.target.value })}
                />
              </FormField>
              <FormField label="Years of Experience" htmlFor="doc-exp">
                <input
                  id="doc-exp"
                  type="number"
                  min={0}
                  max={70}
                  className="input-field tabular-nums"
                  value={formData.experienceYears}
                  onChange={(e) =>
                    setFormData({ ...formData, experienceYears: Number(e.target.value) || 0 })
                  }
                />
              </FormField>
              <FormField label="Consultation Fee (₹)" htmlFor="doc-fee">
                <input
                  id="doc-fee"
                  type="number"
                  min={0}
                  step={50}
                  className="input-field tabular-nums"
                  value={formData.consultationFee}
                  onChange={(e) =>
                    setFormData({ ...formData, consultationFee: Number(e.target.value) || 0 })
                  }
                />
              </FormField>
            </div>
          </div>

          {/* Modes & Languages */}
          <div className="space-y-4">
            <h3 className="text-[13px] font-semibold uppercase tracking-wider text-[#627D98] border-b border-[#D9E2EC] pb-1.5">
              Modes & Languages
            </h3>
            <div>
              <div className="text-[13px] font-semibold text-[#102A43] mb-2">
                Supported Modes (at least one)
              </div>
              <div className="flex flex-wrap gap-2">
                {CONSULTATION_MODES.map((m) => {
                  const active = formData.supportedModes.includes(m.id);
                  return (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => handleToggleMode(m.id)}
                      aria-pressed={active}
                      className={`min-h-[38px] px-3 py-1.5 rounded-[8px] border text-[13px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#EFF6FF] border-[#2563EB] text-[#2563EB]'
                          : 'bg-white border-[#D9E2EC] text-[#627D98]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="text-[13px] font-semibold text-[#102A43] mb-2">
                Languages Spoken
              </div>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_LANGUAGES.map((lang) => {
                  const active = formData.languagesSpoken.includes(lang);
                  return (
                    <button
                      type="button"
                      key={lang}
                      onClick={() => handleToggleLanguage(lang)}
                      aria-pressed={active}
                      className={`min-h-[38px] px-3 py-1.5 rounded-[8px] border text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-[#E6F4F2] border-[#0F8F83] text-[#0B6E64] font-semibold'
                          : 'bg-white border-[#D9E2EC] text-[#627D98]'
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>
            </div>

            <FormField
              label="Professional Bio"
              htmlFor="doc-bio"
              helper="Brief summary of your clinical focus and patient approach."
            >
              <textarea
                id="doc-bio"
                rows={3}
                className="input-field py-2.5"
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
              />
            </FormField>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#D9E2EC]">
            <Button variant="secondary" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving} icon={<Save size={16} />}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
export default Profile;
