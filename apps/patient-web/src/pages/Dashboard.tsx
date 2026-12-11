import React, { useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { usePatientDashboard } from '../hooks/usePatientDashboard';
import {
  Calendar,
  Clock,
  Video,
  ArrowRight,
  Search,
  FileText,
  UserCircle2,
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import {
  PageHeader,
  Button,
  StatusBadge,
  EmptyState,
  InlineAlert,
  type BadgeTone,
} from '../components/ui';
import {
  formatDoctorName,
  formatPersonName,
  formatCountdown,
  formatConcern,
  getInitials,
  classifyAppointment,
} from '../lib/formatters';

const statusTone: Record<string, BadgeTone> = {
  confirmed: 'confirmed',
  in_progress: 'urgent',
  requested: 'requested',
  rejected: 'cancelled',
  cancelled: 'cancelled',
  completed: 'completed',
};

export const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { doctors, appointments, loading, isCached, lastSyncedAt, error } =
    usePatientDashboard();

  const [careQuery, setCareQuery] = useState('');
  const [careMode, setCareMode] = useState<'all' | 'video' | 'offline'>('all');

  const displayName = formatPersonName(user?.displayName, user?.email, 'there');
  const firstName = displayName.split(' ')[0];

  const { nextAppt, nextTwoUpcoming, totalUpcomingCount } = useMemo(() => {
    const now = Date.now();
    const active = appointments
      .filter((a) => {
        const bucket = classifyAppointment(a.scheduledAt, a.status, now);
        return bucket === 'live' || bucket === 'upcoming' || bucket === 'requested';
      })
      .sort(
        (a, b) =>
          new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
      );

    const primary =
      active.find((a) => {
        const b = classifyAppointment(a.scheduledAt, a.status, now);
        return b === 'live' || b === 'upcoming';
      }) ||
      active[0] ||
      null;

    const rest = primary
      ? active.filter((a) => a.id !== primary.id).slice(0, 2)
      : [];

    return {
      nextAppt: primary,
      nextTwoUpcoming: rest,
      totalUpcomingCount: active.length,
    };
  }, [appointments]);

  const handleFindCareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (careQuery.trim()) params.set('q', careQuery.trim());
    if (careMode !== 'all') params.set('mode', careMode);
    navigate(`/triage${params.toString() ? `?${params.toString()}` : ''}`);
  };

  const nextBucket = nextAppt
    ? classifyAppointment(nextAppt.scheduledAt, nextAppt.status)
    : null;

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        title={`Good day, ${firstName}`}
        subtitle="Your upcoming care, clinician search, and medical records"
      />

      {isCached && (
        <InlineAlert tone="warning" title="Showing cached care data">
          Last updated{' '}
          {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'earlier'}. Live updates
          will resume when online.
        </InlineAlert>
      )}

      {error && (
        <InlineAlert
          tone="danger"
          action={
            <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
              Retry
            </Button>
          }
        >
          {error}
        </InlineAlert>
      )}

      {/* 1. Next Appointment */}
      <section aria-labelledby="next-appt-heading">
        {loading ? (
          <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-6 animate-pulse space-y-3">
            <div className="h-4 w-36 bg-[#EAF0F5] rounded" />
            <div className="h-7 w-64 bg-[#EAF0F5] rounded" />
            <div className="h-4 w-48 bg-[#EAF0F5] rounded" />
          </div>
        ) : nextAppt ? (
          <div className="bg-gradient-to-br from-white/95 via-[#F8FBFF]/90 to-[#EFF6FF]/85 backdrop-blur-xl border border-[#BFDBFE]/90 border-l-4 border-l-[#2563EB] rounded-[14px] p-5 sm:p-6 shadow-[0_10px_30px_-8px_rgba(37,99,235,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-12 h-12 rounded-[10px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] font-semibold text-[15px] flex items-center justify-center shrink-0">
                  {getInitials(nextAppt.doctor?.fullName)}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      id="next-appt-heading"
                      className="text-[12px] font-semibold uppercase tracking-wider text-[#2563EB]"
                    >
                      Next Appointment
                    </span>
                    <StatusBadge
                      tone={
                        nextBucket === 'live'
                          ? 'urgent'
                          : statusTone[nextAppt.status] || 'neutral'
                      }
                      label={
                        nextBucket === 'live'
                          ? 'In progress'
                          : nextAppt.status === 'confirmed'
                          ? `Confirmed · ${formatCountdown(nextAppt.scheduledAt)}`
                          : nextAppt.status === 'requested'
                          ? 'Pending confirmation'
                          : nextAppt.status.replace(/_/g, ' ')
                      }
                    />
                  </div>

                  <h2 className="text-[20px] sm:text-[22px] font-bold text-[#102A43] truncate">
                    {formatDoctorName(nextAppt.doctor?.fullName)}
                    {nextAppt.doctor?.speciality && (
                      <span className="font-normal text-[#627D98] text-[16px]">
                        {' '}
                        · {nextAppt.doctor.speciality}
                      </span>
                    )}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[#334E68]">
                    <span className="inline-flex items-center gap-1.5 tabular-nums font-medium">
                      <Clock size={15} className="text-[#627D98]" aria-hidden="true" />
                      {new Date(nextAppt.scheduledAt).toLocaleString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span>Video consultation</span>
                    <span className="text-[#627D98]">
                      {formatConcern(nextAppt.concernCategory)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <Button variant="secondary" onClick={() => navigate('/history')}>
                  View Details
                </Button>
                {nextAppt.status === 'confirmed' || nextAppt.status === 'in_progress' ? (
                  <Button
                    variant="primary"
                    onClick={() => navigate(`/consultation/${nextAppt.id}`)}
                    icon={<Video size={16} />}
                  >
                    Join Consultation
                  </Button>
                ) : (
                  <Button variant="primary" onClick={() => navigate('/triage')}>
                    Find Care
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            compact
            icon={<Calendar size={22} />}
            title="No upcoming appointments"
            description="Search for a verified clinician below to book a video or in-person consultation."
          />
        )}
      </section>

      {/* 2. Find Care (Single Primary Route to Care) */}
      <section
        aria-labelledby="find-care-heading"
        className="bg-white border border-[#D9E2EC] rounded-[14px] p-5 sm:p-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 id="find-care-heading" className="text-[18px] font-semibold text-[#102A43]">
              Find Care
            </h2>
            <p className="text-[14px] text-[#627D98]">
              Search {doctors.length} verified clinicians by symptom, speciality, or name
            </p>
          </div>
          <Link
            to="/triage?tab=intake"
            className="text-[14px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] no-underline inline-flex items-center gap-1"
          >
            Not sure which specialist? Guided symptom helper <ArrowRight size={14} />
          </Link>
        </div>

        <form onSubmit={handleFindCareSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={careQuery}
              onChange={(e) => setCareQuery(e.target.value)}
              placeholder="Search symptom, speciality (e.g. Cardiology), or doctor..."
              aria-label="Search by symptom, speciality, or doctor"
              className="input-field pl-10"
            />
          </div>

          <select
            value={careMode}
            onChange={(e) => setCareMode(e.target.value as 'all' | 'video' | 'offline')}
            aria-label="Consultation preference"
            className="input-field md:w-48"
          >
            <option value="all">Online or In-Person</option>
            <option value="video">Video Consultation</option>
            <option value="offline">In-Person Clinic</option>
          </select>

          <Button type="submit" variant="primary" icon={<Search size={16} />}>
            Find Care
          </Button>
        </form>
      </section>

      {/* 3. Upcoming Appointments (max 2) & Records */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <section
          aria-labelledby="upcoming-list-heading"
          className="lg:col-span-2 bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2EC] flex items-center justify-between gap-3">
            <div>
              <h2 id="upcoming-list-heading" className="text-[17px] font-semibold text-[#102A43]">
                Upcoming Appointments
              </h2>
              <p className="text-[14px] text-[#627D98] tabular-nums">
                {totalUpcomingCount} upcoming
              </p>
            </div>
            <Link
              to="/history"
              className="text-[14px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] no-underline inline-flex items-center gap-1"
            >
              View all <ArrowRight size={14} />
            </Link>
          </div>

          {nextTwoUpcoming.length === 0 ? (
            <div className="px-5 py-6 text-[14px] text-[#627D98] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>
                {nextAppt
                  ? 'No additional upcoming appointments beyond your next visit above.'
                  : 'No upcoming appointments scheduled.'}
              </span>
              <Link
                to="/history"
                className="text-[14px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] no-underline shrink-0"
              >
                View past visits →
              </Link>
            </div>
          ) : (
            <ol className="divide-y divide-[#D9E2EC]">
              {nextTwoUpcoming.map((appt) => (
                <li
                  key={appt.id}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold text-[#102A43]">
                        {formatDoctorName(appt.doctor?.fullName)}
                      </span>
                      <StatusBadge
                        tone={statusTone[appt.status] || 'neutral'}
                        label={appt.status === 'requested' ? 'Pending' : 'Confirmed'}
                      />
                    </div>
                    <p className="text-[14px] text-[#627D98] tabular-nums mt-0.5">
                      {appt.doctor?.speciality ? `${appt.doctor.speciality} · ` : ''}
                      {new Date(appt.scheduledAt).toLocaleString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {formatConcern(appt.concernCategory)}
                    </p>
                  </div>

                  {appt.status === 'confirmed' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/consultation/${appt.id}`)}
                      icon={<Video size={15} />}
                    >
                      Join Consultation
                    </Button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* 4. Secondary Shortcuts: Records & Health Profile */}
        <section
          aria-labelledby="records-shortcuts-heading"
          className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2EC]">
            <h2
              id="records-shortcuts-heading"
              className="text-[17px] font-semibold text-[#102A43]"
            >
              Records & Profile
            </h2>
          </div>

          <div className="divide-y divide-[#D9E2EC]">
            <Link
              to="/medical-records"
              className="px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#F4F7FA] transition-colors no-underline"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText size={18} className="text-[#2563EB] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#102A43]">Medical Records</div>
                  <div className="text-[14px] text-[#627D98]">
                    Visit summaries & prescriptions
                  </div>
                </div>
              </div>
              <ArrowRight size={16} className="text-[#627D98] shrink-0" />
            </Link>

            <Link
              to="/profile"
              className="px-5 py-4 flex items-center justify-between gap-3 hover:bg-[#F4F7FA] transition-colors no-underline"
            >
              <div className="flex items-center gap-3 min-w-0">
                <UserCircle2 size={18} className="text-[#0F8F83] shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#102A43]">Health Profile</div>
                  <div className="text-[14px] text-[#627D98]">
                    Allergies, medications & emergency info
                  </div>
                </div>
              </div>
              <ArrowRight size={16} className="text-[#627D98] shrink-0" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
