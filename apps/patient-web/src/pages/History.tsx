import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import { Download, Calendar, Video, CalendarPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  PageHeader,
  Button,
  StatusBadge,
  EmptyState,
  InlineAlert,
  type BadgeTone,
} from '../components/ui';
import { formatDoctorName, formatConcern, classifyAppointment } from '../lib/formatters';

interface AppointmentItem {
  id: string;
  scheduledAt: string;
  status: string;
  concernCategory: string;
  preferredMode?: string;
  doctor?: {
    id?: string;
    fullName: string;
    speciality: string;
  };
}

interface EncounterItem {
  id: string;
  appointmentId?: string;
  status: string;
  startedAt: string;
  endedAt?: string;
  appointment?: {
    concernCategory: string;
    doctor: {
      fullName: string;
      speciality: string;
    };
  };
  prescriptionId?: string;
}

const toneMap: Record<string, BadgeTone> = {
  confirmed: 'confirmed',
  in_progress: 'urgent',
  requested: 'requested',
  completed: 'completed',
  ended: 'completed',
  cancelled: 'cancelled',
  rejected: 'cancelled',
};

export const History: React.FC = () => {
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [encounters, setEncounters] = useState<EncounterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCached, setIsCached] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'requests' | 'completed' | 'cancelled'>('upcoming');

  useEffect(() => {
    const uid = auth?.currentUser?.uid || '';
    const fetchAll = async () => {
      const [cachedAppts, cachedEncs] = uid
        ? await Promise.all([
            getCachedRecord<AppointmentItem[]>(uid, 'patient:appointments').catch(() => null),
            getCachedRecord<EncounterItem[]>(uid, 'patient:encounters').catch(() => null),
          ])
        : [null, null];

      if (cachedAppts) setAppointments(cachedAppts.data);
      if (cachedEncs) setEncounters(cachedEncs.data);
      if (cachedAppts || cachedEncs) {
        setLastSyncedAt(cachedAppts?.updatedAt || cachedEncs?.updatedAt || null);
        setLoading(false);
      }

      if (!navigator.onLine) {
        setIsCached(true);
        setLoading(false);
        return;
      }

      try {
        const [apptRes, encRes] = await Promise.all([
          api.get('/appointments').catch(() => ({ data: { data: [] } })),
          api.get('/encounters').catch(() => ({ data: { data: [] } })),
        ]);
        const appts: AppointmentItem[] = apptRes.data.data || [];
        const encs: EncounterItem[] = encRes.data.data || [];
        setAppointments(appts);
        setEncounters(encs);
        setIsCached(false);
        setLastSyncedAt(Date.now());
        if (uid) {
          await Promise.all([
            setCachedRecord(uid, 'patient:appointments', appts),
            setCachedRecord(uid, 'patient:encounters', encs),
          ]).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to fetch appointments and history', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  const handleDownload = async (prescriptionId?: string) => {
    if (!prescriptionId) return;
    const newWindow = window.open('', '_blank');
    if (!newWindow) return;

    try {
      const res = await api.get(`/prescriptions/${prescriptionId}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      newWindow.location.href = url;
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      newWindow.close();
      console.error('Failed to download prescription', err);
    }
  };

  const upcoming = useMemo(
    () =>
      appointments
        .filter((a) => {
          const b = classifyAppointment(a.scheduledAt, a.status);
          return b === 'live' || b === 'upcoming';
        })
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [appointments]
  );

  const requests = useMemo(
    () =>
      appointments
        .filter((a) => classifyAppointment(a.scheduledAt, a.status) === 'requested')
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()),
    [appointments]
  );

  const completed = useMemo(() => {
    const pastOrCompleted = appointments
      .filter((a) => {
        const b = classifyAppointment(a.scheduledAt, a.status);
        return a.status === 'completed' || b === 'past_unclosed';
      })
      .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
    if (pastOrCompleted.length > 0) return pastOrCompleted;
    return encounters
      .filter((e) => e.status === 'ended')
      .map((e) => ({
        id: e.appointmentId || e.id,
        scheduledAt: e.startedAt,
        status: 'completed',
        concernCategory: e.appointment?.concernCategory || 'general_consultation',
        doctor: e.appointment?.doctor,
      }));
  }, [appointments, encounters]);

  const cancelled = useMemo(
    () =>
      appointments
        .filter((a) => a.status === 'cancelled' || a.status === 'rejected')
        .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()),
    [appointments]
  );

  const currentList =
    activeTab === 'upcoming'
      ? upcoming
      : activeTab === 'requests'
      ? requests
      : activeTab === 'completed'
      ? completed
      : cancelled;

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        title="Appointments"
        subtitle="Track upcoming consultations, pending requests, and past visit summaries"
        actions={
          <Button
            variant="primary"
            onClick={() => navigate('/triage')}
            icon={<CalendarPlus size={16} />}
          >
            Book Appointment
          </Button>
        }
        tabs={[
          { id: 'upcoming', label: 'Upcoming', count: upcoming.length },
          { id: 'requests', label: 'Requests', count: requests.length },
          { id: 'completed', label: 'Completed', count: completed.length },
          { id: 'cancelled', label: 'Cancelled', count: cancelled.length },
        ]}
        activeTab={activeTab}
        onTabChange={(id) =>
          setActiveTab(id as 'upcoming' | 'requests' | 'completed' | 'cancelled')
        }
      />

      {isCached && (
        <InlineAlert tone="warning" title="Offline / Cached View">
          Showing your last synced appointments
          {lastSyncedAt ? ` (${new Date(lastSyncedAt).toLocaleString()})` : ''}.
        </InlineAlert>
      )}

      {loading ? (
        <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-5 space-y-3">
          <div className="h-14 bg-[#EAF0F5] rounded-[10px] animate-pulse" />
          <div className="h-14 bg-[#EAF0F5] rounded-[10px] animate-pulse" />
          <div className="h-14 bg-[#EAF0F5] rounded-[10px] animate-pulse" />
        </div>
      ) : currentList.length === 0 ? (
        <EmptyState
          icon={<Calendar size={22} />}
          title={`No ${activeTab} appointments`}
          description={
            activeTab === 'upcoming'
              ? 'Schedule a consultation with a verified clinician to see it here.'
              : activeTab === 'requests'
              ? 'You have no pending appointment requests awaiting doctor confirmation.'
              : activeTab === 'completed'
              ? 'Completed consultations and downloadable prescriptions will appear here.'
              : 'You have no cancelled or declined appointments.'
          }
          action={
            activeTab === 'upcoming' ? (
              <Button variant="primary" onClick={() => navigate('/triage')}>
                Find Care
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
          <ol className="divide-y divide-[#D9E2EC]">
            {currentList.map((appt) => {
              const matchingEncounter = encounters.find(
                (e) => e.appointmentId === appt.id || e.id === appt.id
              );
              const dateObj = new Date(appt.scheduledAt);
              const bucket = classifyAppointment(appt.scheduledAt, appt.status);
              const isConfirmedActive = bucket === 'live' || bucket === 'upcoming';

              return (
                <li
                  key={appt.id}
                  className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F4F7FA]/50 transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    {/* Date/Time column */}
                    <div className="w-24 shrink-0 tabular-nums">
                      <div className="text-[14px] font-semibold text-[#102A43]">
                        {dateObj.toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </div>
                      <div className="text-[13px] text-[#627D98]">
                        {dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[#102A43]">
                          {formatDoctorName(appt.doctor?.fullName)}
                        </span>
                        <StatusBadge
                          tone={
                            bucket === 'past_unclosed'
                              ? 'neutral'
                              : toneMap[appt.status] || 'neutral'
                          }
                          label={
                            bucket === 'past_unclosed'
                              ? 'Past visit'
                              : appt.status === 'requested'
                              ? 'Pending'
                              : appt.status.replace(/_/g, ' ')
                          }
                        />
                      </div>
                      <p className="text-[14px] text-[#627D98]">
                        {appt.doctor?.speciality ? `${appt.doctor.speciality} · ` : ''}
                        {formatConcern(appt.concernCategory)} · Video
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isConfirmedActive && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => navigate(`/consultation/${appt.id}`)}
                        icon={<Video size={15} />}
                      >
                        Join Consultation
                      </Button>
                    )}

                    {matchingEncounter?.prescriptionId && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleDownload(matchingEncounter.prescriptionId)}
                        icon={<Download size={15} />}
                      >
                        Prescription PDF
                      </Button>
                    )}

                    {appt.status === 'completed' && !matchingEncounter?.prescriptionId && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate('/medical-records')}
                      >
                        View Records
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
};
export default History;
