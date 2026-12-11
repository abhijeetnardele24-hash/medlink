import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import { Users, Search, ArrowRight, Calendar } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Patient, Appointment } from '../types';
import { PageHeader, Button, StatusBadge, EmptyState, InlineAlert } from '../components/ui';
import { formatConcern, getInitials } from '../lib/formatters';
import { SkeletonBlock } from '../components/Skeleton';

interface PatientRowData {
  patient: Patient;
  lastConsultation?: Appointment;
  nextAppointment?: Appointment;
  latestConcern?: string;
  totalVisits: number;
  hasUpcoming: boolean;
  hasPending: boolean;
}

export const Patients: React.FC = () => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCached, setIsCached] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'requested' | 'completed'>('all');
  const navigate = useNavigate();

  useEffect(() => {
    const uid = auth?.currentUser?.uid || '';
    const fetchPatients = async () => {
      const cached = uid
        ? await getCachedRecord<Appointment[]>(uid, 'doctor:appointments').catch(() => null)
        : null;
      if (cached) {
        setAppointments(cached.data);
        setLoading(false);
      }
      if (!navigator.onLine) {
        setIsCached(true);
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/appointments');
        const appts: Appointment[] = res.data.data || [];
        setAppointments(appts);
        setIsCached(false);
        if (uid) await setCachedRecord(uid, 'doctor:appointments', appts).catch(() => {});
      } catch (err) {
        console.error('Failed to fetch patients', err);
        if (cached) setIsCached(true);
      } finally {
        setLoading(false);
      }
    };
    fetchPatients();
  }, []);

  const rows = useMemo<PatientRowData[]>(() => {
    const byPatient = new Map<string, Appointment[]>();
    for (const appt of appointments) {
      if (!appt.patient?.id) continue;
      const list = byPatient.get(appt.patient.id) || [];
      list.push(appt);
      byPatient.set(appt.patient.id, list);
    }

    const now = Date.now();
    const result: PatientRowData[] = [];
    for (const [, appts] of byPatient.entries()) {
      const sortedDesc = [...appts].sort(
        (a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()
      );
      const sortedAsc = [...appts].sort(
        (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
      );
      const patient = sortedDesc[0].patient!;
      const nextAppointment = sortedAsc.find(
        (a) =>
          (a.status === 'confirmed' || a.status === 'in_progress' || a.status === 'requested') &&
          new Date(a.scheduledAt).getTime() >= now - 3600_000
      );
      const lastConsultation = sortedDesc.find(
        (a) => a.status === 'completed' || new Date(a.scheduledAt).getTime() < now
      );
      result.push({
        patient,
        lastConsultation,
        nextAppointment,
        latestConcern: sortedDesc[0].concernCategory,
        totalVisits: appts.length,
        hasUpcoming: appts.some((a) => a.status === 'confirmed' || a.status === 'in_progress'),
        hasPending: appts.some((a) => a.status === 'requested'),
      });
    }

    return result.sort((a, b) =>
      (a.patient.fullName || '').localeCompare(b.patient.fullName || '')
    );
  }, [appointments]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (statusFilter === 'upcoming' && !row.hasUpcoming) return false;
      if (statusFilter === 'requested' && !row.hasPending) return false;
      if (statusFilter === 'completed' && !row.lastConsultation) return false;

      if (!q) return true;
      const name = (row.patient.fullName || '').toLowerCase();
      const id = row.patient.id.toLowerCase();
      const concern = (row.latestConcern || '').toLowerCase();
      return name.includes(q) || id.includes(q) || concern.includes(q);
    });
  }, [rows, searchQuery, statusFilter]);

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        title="My Patients"
        subtitle="Clinical patient roster, consultation history, and upcoming follow-ups"
        actions={
          <Button variant="secondary" onClick={() => navigate('/availability')} icon={<Calendar size={16} />}>
            Manage Schedule
          </Button>
        }
      />

      {isCached && (
        <InlineAlert tone="warning" title="Offline / Cached Roster">
          Showing locally cached patient records. Roster updates will sync when online.
        </InlineAlert>
      )}

      {/* Search and Status Filters */}
      <div className="bg-white border border-[#D9E2EC] rounded-[12px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={17}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by patient name, ID, or concern..."
            aria-label="Search patients"
            className="input-field pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter patients by status">
          {(
            [
              { id: 'all', label: `All (${rows.length})` },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'requested', label: 'Pending Request' },
              { id: 'completed', label: 'Past Visits' },
            ] as const
          ).map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-[8px] text-[13px] font-medium transition-colors border ${
                  active
                    ? 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE] font-semibold'
                    : 'bg-white text-[#334E68] border-[#D9E2EC] hover:bg-[#EAF0F5]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading */}
      {loading ? (
        <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-5 space-y-3">
          <SkeletonBlock className="h-12 w-full" />
          <SkeletonBlock className="h-12 w-full" />
          <SkeletonBlock className="h-12 w-full" />
        </div>
      ) : filteredRows.length === 0 ? (
        <EmptyState
          icon={<Users size={22} />}
          title={rows.length === 0 ? 'No patients in your roster yet' : 'No matching patients'}
          description={
            rows.length === 0
              ? 'Patients will appear here once they book or request an appointment with you.'
              : 'Try adjusting your search query or clearing the active status filter.'
          }
          action={
            rows.length > 0 ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="hidden md:block bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#F4F7FA] border-b border-[#D9E2EC] text-[12px] font-semibold uppercase tracking-wider text-[#627D98]">
                  <th className="py-3 px-5">Patient</th>
                  <th className="py-3 px-4">Primary Concern</th>
                  <th className="py-3 px-4">Recent Consultation</th>
                  <th className="py-3 px-4">Next Appointment</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D9E2EC]">
                {filteredRows.map(({ patient, lastConsultation, nextAppointment, latestConcern, totalVisits, hasUpcoming, hasPending }) => (
                  <tr
                    key={patient.id}
                    className="hover:bg-[#F4F7FA]/60 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-[10px] bg-[#EAF0F5] border border-[#D9E2EC] text-[#102A43] font-semibold text-[13px] flex items-center justify-center shrink-0">
                          {getInitials(patient.fullName)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-semibold text-[#102A43] truncate">
                            {patient.fullName || 'Patient'}
                          </div>
                          <div className="text-[12px] text-[#627D98] tabular-nums">
                            ID {patient.id.slice(0, 8)} · {totalVisits} visit{totalVisits === 1 ? '' : 's'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[14px] text-[#334E68]">
                      {formatConcern(latestConcern)}
                    </td>
                    <td className="py-3.5 px-4 text-[13px] text-[#627D98] tabular-nums">
                      {lastConsultation
                        ? new Date(lastConsultation.scheduledAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })
                        : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-[13px] text-[#102A43] font-medium tabular-nums">
                      {nextAppointment
                        ? new Date(nextAppointment.scheduledAt).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'None scheduled'}
                    </td>
                    <td className="py-3.5 px-4">
                      {hasUpcoming ? (
                        <StatusBadge tone="confirmed" label="Upcoming" />
                      ) : hasPending ? (
                        <StatusBadge tone="requested" label="Pending" />
                      ) : (
                        <StatusBadge tone="completed" label="Completed" />
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/patients/${patient.id}`)}
                      >
                        Open Chart <ArrowRight size={14} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked List */}
          <div className="md:hidden space-y-3">
            {filteredRows.map(({ patient, lastConsultation, nextAppointment, latestConcern, hasUpcoming, hasPending }) => (
              <div
                key={patient.id}
                className="bg-white border border-[#D9E2EC] rounded-[12px] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-[10px] bg-[#EAF0F5] border border-[#D9E2EC] text-[#102A43] font-semibold text-[13px] flex items-center justify-center shrink-0">
                      {getInitials(patient.fullName)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold text-[#102A43] truncate">
                        {patient.fullName || 'Patient'}
                      </div>
                      <div className="text-[13px] text-[#627D98] truncate">
                        {formatConcern(latestConcern)}
                      </div>
                    </div>
                  </div>
                  {hasUpcoming ? (
                    <StatusBadge tone="confirmed" label="Upcoming" />
                  ) : hasPending ? (
                    <StatusBadge tone="requested" label="Pending" />
                  ) : (
                    <StatusBadge tone="completed" label="Completed" />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[13px] pt-2 border-t border-[#D9E2EC]">
                  <div>
                    <div className="text-[12px] text-[#627D98]">Recent</div>
                    <div className="text-[#102A43] font-medium tabular-nums">
                      {lastConsultation
                        ? new Date(lastConsultation.scheduledAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] text-[#627D98]">Next</div>
                    <div className="text-[#102A43] font-medium tabular-nums">
                      {nextAppointment
                        ? new Date(nextAppointment.scheduledAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })
                        : 'None'}
                    </div>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  fullWidth
                  onClick={() => navigate(`/patients/${patient.id}`)}
                >
                  Open Patient Chart <ArrowRight size={15} />
                </Button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
