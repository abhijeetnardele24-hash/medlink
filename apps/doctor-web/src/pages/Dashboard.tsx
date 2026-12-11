import React, { useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  Calendar,
  RefreshCw,
  Clock,
  Video,
  MessageSquare,
  ArrowRight,
  CheckCircle2,
  UserCheck,
  FileText,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppointments } from '../hooks/useAppointments';
import { DashboardSkeleton } from '../components/Skeleton';
import {
  Button,
  StatusBadge,
  PageHeader,
  MetricStrip,
  EmptyState,
  InlineAlert,
} from '../components/ui';
import {
  formatDoctorName,
  formatCountdown,
  formatConcern,
  getInitials,
  classifyAppointment,
  isSameDay,
} from '../lib/formatters';

export const Dashboard: React.FC = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [showAllRequests, setShowAllRequests] = useState(false);

  const {
    appointments,
    unreadMessages,
    loading,
    refreshing,
    error,
    isCached,
    lastSyncedAt,
    fetchAppointments,
    handleAction,
  } = useAppointments();

  const {
    liveOrNext,
    todaysQueue,
    laterQueue,
    pendingRequests,
    completedCount,
    uniquePatients,
  } = useMemo(() => {
    const now = Date.now();
    const today = new Date();
    const live: typeof appointments = [];
    const upcoming: typeof appointments = [];
    const requested: typeof appointments = [];
    let completed = 0;

    for (const appt of appointments) {
      const bucket = classifyAppointment(appt.scheduledAt, appt.status, now);
      if (bucket === 'live') live.push(appt);
      else if (bucket === 'upcoming') upcoming.push(appt);
      else if (bucket === 'requested') requested.push(appt);
      else if (appt.status === 'completed') completed += 1;
    }

    const byAsc = (a: (typeof appointments)[0], b: (typeof appointments)[0]) =>
      new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();

    live.sort(byAsc);
    upcoming.sort(byAsc);
    requested.sort(byAsc);

    const activeSchedule = [...live, ...upcoming];
    const nextItem = activeSchedule[0] || null;
    const todayItems = activeSchedule.filter((a) => isSameDay(a.scheduledAt, today));
    const laterItems = activeSchedule.filter((a) => a.id !== nextItem?.id);

    const patientIds = new Set(appointments.map((a) => a.patient?.id).filter(Boolean));

    return {
      liveOrNext: nextItem,
      todaysQueue: todayItems,
      laterQueue: laterItems,
      pendingRequests: requested,
      completedCount: completed,
      uniquePatients: patientIds.size,
    };
  }, [appointments]);

  const doctorName = formatDoctorName(profile?.fullName || user?.displayName);
  const fullDateLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const visibleRequests = showAllRequests ? pendingRequests : pendingRequests.slice(0, 3);
  const nextBucket = liveOrNext
    ? classifyAppointment(liveOrNext.scheduledAt, liveOrNext.status)
    : null;

  if (loading) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="fade-in space-y-6">
      {/* Header — One primary action */}
      <PageHeader
        title="Today"
        subtitle={`${fullDateLabel} · ${doctorName}`}
        actions={
          <Button
            variant="primary"
            onClick={() => navigate('/availability')}
            icon={<Calendar size={16} />}
          >
            Manage availability
          </Button>
        }
      />

      {/* Freshness / Verification / Error Alerts */}
      {isCached && (
        <InlineAlert
          tone="warning"
          title="Showing cached schedule"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchAppointments(true)}
              loading={refreshing}
              icon={<RefreshCw size={14} />}
            >
              Retry sync
            </Button>
          }
        >
          Last updated{' '}
          {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'earlier'}. Changes will sync
          automatically when online.
        </InlineAlert>
      )}

      {profile?.verificationStatus === 'pending_verification' && (
        <InlineAlert tone="warning" title="Credential Verification in Progress">
          Your practitioner profile is under review. You will appear in patient search once verified.
        </InlineAlert>
      )}

      {error && (
        <InlineAlert
          tone="danger"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fetchAppointments(true)}
              loading={refreshing}
            >
              Retry
            </Button>
          }
        >
          {error}
        </InlineAlert>
      )}

      {/* 1. NOW: Primary Focal Surface */}
      <section aria-labelledby="now-heading">
        {liveOrNext ? (
          <div className="bg-gradient-to-br from-white/95 via-[#F8FBFF]/90 to-[#EFF6FF]/85 backdrop-blur-xl border border-[#BFDBFE]/90 border-l-4 border-l-[#2563EB] rounded-[14px] p-5 sm:p-6 shadow-[0_10px_30px_-8px_rgba(37,99,235,0.14),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-start gap-4 min-w-0">
                <div className="w-12 h-12 rounded-[10px] bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] font-semibold text-[15px] flex items-center justify-center shrink-0">
                  {getInitials(liveOrNext.patient?.fullName)}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      id="now-heading"
                      className="text-[12px] font-semibold uppercase tracking-wider text-[#2563EB]"
                    >
                      {nextBucket === 'live' ? 'Now' : 'Next Consultation'}
                    </span>
                    <StatusBadge
                      tone={nextBucket === 'live' ? 'urgent' : 'confirmed'}
                      label={
                        nextBucket === 'live'
                          ? 'In progress'
                          : formatCountdown(liveOrNext.scheduledAt)
                      }
                    />
                  </div>

                  <h2 className="text-[20px] sm:text-[22px] font-bold text-[#102A43] truncate">
                    {liveOrNext.patient?.fullName || 'Patient'}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[#334E68]">
                    <span className="inline-flex items-center gap-1.5 tabular-nums font-medium">
                      <Clock size={15} className="text-[#627D98]" aria-hidden="true" />
                      {new Date(liveOrNext.scheduledAt).toLocaleString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span>Video consultation</span>
                    <span className="text-[#627D98]">
                      {formatConcern(liveOrNext.concernCategory)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                {liveOrNext.patient?.id && (
                  <Button
                    variant="secondary"
                    onClick={() => navigate(`/patients/${liveOrNext.patient!.id}`)}
                    icon={<UserCheck size={16} />}
                  >
                    Patient Summary
                  </Button>
                )}
                <Button
                  variant="primary"
                  onClick={() => navigate(`/consultation/${liveOrNext.id}`)}
                  icon={<Video size={16} />}
                >
                  Join Consultation
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            compact
            icon={<CheckCircle2 size={22} />}
            title="No consultations scheduled right now"
            description="Your live queue is clear. Open availability slots so patients can book with you."
            action={
              <Button variant="primary" onClick={() => navigate('/availability')}>
                Open Availability Slots
              </Button>
            }
          />
        )}
      </section>

      {/* 2. NEEDS ACTION + 3. LATER TODAY */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Needs Action (Triage, Unread Messages, Past Unclosed) */}
        <section
          aria-labelledby="needs-action-heading"
          className="lg:col-span-1 bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2EC] flex items-center justify-between gap-2">
            <h2 id="needs-action-heading" className="text-[17px] font-semibold text-[#102A43]">
              Needs Action
            </h2>
            <span className="tabular-nums text-[13px] font-semibold text-[#627D98]">
              {pendingRequests.length + unreadMessages.length}
            </span>
          </div>

          <div className="divide-y divide-[#D9E2EC]">
            {/* Pending Triage Requests */}
            {visibleRequests.map((appt) => (
              <div key={appt.id} className="px-5 py-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#102A43] truncate">
                      {appt.patient?.fullName || 'Patient'}
                    </div>
                    <div className="text-[14px] text-[#627D98] truncate">
                      {formatConcern(appt.concernCategory)}
                    </div>
                  </div>
                  <span className="text-[13px] font-medium text-[#627D98] tabular-nums shrink-0">
                    {new Date(appt.scheduledAt).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="teal"
                    size="sm"
                    fullWidth
                    onClick={() => handleAction(appt.id, 'confirm', appt.version)}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    onClick={() => handleAction(appt.id, 'reject', appt.version)}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ))}

            {pendingRequests.length > 3 && (
              <div className="px-5 py-3 bg-[#F4F7FA]">
                <button
                  type="button"
                  onClick={() => setShowAllRequests((v) => !v)}
                  className="w-full text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] bg-transparent border-0 cursor-pointer py-1"
                >
                  {showAllRequests
                    ? 'Show fewer requests'
                    : `View all ${pendingRequests.length} requests`}
                </button>
              </div>
            )}

            {/* Unread Messages */}
            {unreadMessages.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  navigate(`/consultation/${(unreadMessages[0] as any).encounterId}`)
                }
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left bg-white hover:bg-[#F4F7FA] transition-colors border-0 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MessageSquare size={17} className="text-[#2563EB] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#102A43]">
                      Unread patient messages
                    </div>
                    <div className="text-[14px] text-[#627D98]">
                      {unreadMessages.length} follow-up message
                      {unreadMessages.length === 1 ? '' : 's'}
                    </div>
                  </div>
                </div>
                <ArrowRight size={16} className="text-[#627D98] shrink-0" />
              </button>
            )}

            {pendingRequests.length === 0 && unreadMessages.length === 0 && (
              <div className="px-5 py-8 text-center text-[14px] text-[#627D98]">
                Nothing pending action right now.
              </div>
            )}
          </div>
        </section>

        {/* Later Today / Upcoming Schedule */}
        <section
          aria-labelledby="later-heading"
          className="lg:col-span-2 bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2EC] flex items-center justify-between gap-3">
            <div>
              <h2 id="later-heading" className="text-[17px] font-semibold text-[#102A43]">
                Later Today & Upcoming
              </h2>
              <p className="text-[14px] text-[#627D98]">
                Confirmed consultations on your upcoming calendar
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/availability')}>
              Schedule <ArrowRight size={15} />
            </Button>
          </div>

          {laterQueue.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-[14px] text-[#627D98]">
                {liveOrNext
                  ? 'No additional consultations after your next session.'
                  : 'No upcoming consultations scheduled.'}
              </p>
              <Button variant="secondary" size="sm" onClick={() => navigate('/availability')}>
                Open Time Slots
              </Button>
            </div>
          ) : (
            <ol className="divide-y divide-[#D9E2EC]">
              {laterQueue.map((appt) => {
                const dateObj = new Date(appt.scheduledAt);
                return (
                  <li
                    key={appt.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F4F7FA]/60 transition-colors"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="w-24 shrink-0 tabular-nums">
                        <div className="text-[14px] font-semibold text-[#102A43]">
                          {dateObj.toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                        <div className="text-[13px] text-[#627D98]">
                          {isSameDay(appt.scheduledAt)
                            ? 'Today'
                            : dateObj.toLocaleDateString([], {
                                month: 'short',
                                day: 'numeric',
                              })}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-semibold text-[#102A43] truncate">
                            {appt.patient?.fullName || 'Patient'}
                          </span>
                          <span className="text-[13px] font-medium text-[#0B6E64]">
                            Confirmed
                          </span>
                        </div>
                        <p className="text-[14px] text-[#627D98] mt-0.5 truncate">
                          {formatConcern(appt.concernCategory)} · Video consultation
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {appt.patient?.id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigate(`/patients/${appt.patient!.id}`)}
                        >
                          Chart
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/consultation/${appt.id}`)}
                        icon={<Video size={15} />}
                      >
                        Join Consultation
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {/* 4. Secondary Summaries: Single Compact Metric Strip */}
      <MetricStrip
        items={[
          {
            id: 'today',
            label: "Today's Schedule",
            value: todaysQueue.length,
            tone: 'teal',
            hint: `${laterQueue.length + (liveOrNext ? 1 : 0)} total upcoming`,
          },
          {
            id: 'pending',
            label: 'Pending Requests',
            value: pendingRequests.length,
            tone: pendingRequests.length > 0 ? 'amber' : 'neutral',
            hint: pendingRequests.length > 0 ? 'Needs triage' : 'All reviewed',
          },
          {
            id: 'messages',
            label: 'Unread Messages',
            value: unreadMessages.length,
            tone: unreadMessages.length > 0 ? 'blue' : 'neutral',
            hint: unreadMessages.length > 0 ? 'Reply needed' : 'Inbox clear',
          },
          {
            id: 'patients',
            label: 'Active Patients',
            value: uniquePatients,
            tone: 'neutral',
            hint: `${completedCount} completed`,
            onClick: () => navigate('/patients'),
          },
        ]}
      />

      {/* Contextual Refresh Footer */}
      <div className="flex items-center justify-between text-[13px] text-[#627D98] pt-1">
        <span className="inline-flex items-center gap-1.5">
          <FileText size={14} aria-hidden="true" />
          Showing live schedule for {fullDateLabel}
        </span>
        <button
          type="button"
          onClick={() => fetchAppointments(true)}
          disabled={refreshing}
          className="text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] bg-transparent border-0 cursor-pointer inline-flex items-center gap-1"
        >
          <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
          {refreshing ? 'Refreshing...' : 'Refresh data'}
        </button>
      </div>
    </div>
  );
};
