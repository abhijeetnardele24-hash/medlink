import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import { ConsultationSummaryModal } from '../components/ConsultationSummaryModal';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Video,
  AlertCircle,
  Download,
  FileText,
  ShieldAlert,
} from 'lucide-react';
import type { Appointment, Encounter } from '../types';
import {
  Button,
  PageHeader,
  StatusBadge,
  EmptyState,
  InlineAlert,
  type BadgeTone,
} from '../components/ui';
import { formatConcern, getInitials } from '../lib/formatters';
import { SkeletonBlock } from '../components/Skeleton';

interface PatientFullProfile {
  id: string;
  fullName: string;
  email: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  bloodGroup?: string | null;
  height?: number | null;
  weight?: number | null;
  allergies?: string[] | null;
  chronicConditions?: string[] | null;
  currentMedications?: string[] | null;
  pastSurgeries?: string[] | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  address?: string | null;
  smokingStatus?: string | null;
  alcoholStatus?: string | null;
  dietPreference?: string | null;
  abhaId?: string | null;
  insurancePolicyNumber?: string | null;
  locationDistrict?: string | null;
}

const statusTone: Record<string, BadgeTone> = {
  confirmed: 'confirmed',
  in_progress: 'urgent',
  completed: 'completed',
  requested: 'requested',
  cancelled: 'cancelled',
  rejected: 'cancelled',
};

export const PatientDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [patient, setPatient] = useState<PatientFullProfile | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [encounters, setEncounters] = useState<Encounter[]>([]);
  const [loading, setLoading] = useState(true);
  const [summaryTargetId, setSummaryTargetId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    const uid = auth?.currentUser?.uid || '';
    const fetchData = async () => {
      const cached =
        uid && id
          ? await getCachedRecord<{
              patient: PatientFullProfile | null;
              appointments: Appointment[];
              encounters: Encounter[];
            }>(uid, `doctor:patient:${id}`).catch(() => null)
          : null;
      if (cached) {
        setPatient(cached.data.patient);
        setAppointments(cached.data.appointments);
        setEncounters(cached.data.encounters);
        setLoading(false);
      }
      if (!navigator.onLine) {
        setLoading(false);
        return;
      }
      try {
        const [patientRes, apptRes, encRes] = await Promise.all([
          api.get(`/patients/${id}`).catch(() => null),
          api.get('/appointments').catch(() => ({ data: { data: [] } })),
          api.get('/encounters').catch(() => ({ data: { data: [] } })),
        ]);

        let resolvedPatient: PatientFullProfile | null = patientRes?.data?.data || null;
        const allAppts: Appointment[] = apptRes?.data?.data || [];
        const patientAppts = allAppts.filter(
          (a) => a.patient?.id === id || a.patientId === id
        );
        setAppointments(patientAppts);

        if (!resolvedPatient && patientAppts.length > 0 && patientAppts[0].patient) {
          resolvedPatient = patientAppts[0].patient as any;
        }
        if (resolvedPatient) setPatient(resolvedPatient);

        const patientEncs: Encounter[] = (encRes?.data?.data || []).filter(
          (e: Encounter) => patientAppts.some((a) => a.id === e.appointmentId)
        );
        setEncounters(patientEncs);

        if (uid && id) {
          await setCachedRecord(uid, `doctor:patient:${id}`, {
            patient: resolvedPatient,
            appointments: patientAppts,
            encounters: patientEncs,
          }).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to fetch patient detail', err);
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchData();
  }, [id]);

  const handleDownload = async (prescriptionId: string) => {
    const newWindow = window.open('', '_blank');
    if (!newWindow) return;

    try {
      const res = await api.get(`/prescriptions/${prescriptionId}/pdf`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(
        new Blob([res.data], { type: 'text/html' })
      );
      newWindow.location.href = url;
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      newWindow.close();
      console.error('Failed to download prescription', err);
    }
  };

  const sortedAppointments = useMemo(
    () =>
      [...appointments].sort(
        (a, b) =>
          new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()
      ),
    [appointments]
  );

  const prescriptionItems = useMemo(
    () =>
      sortedAppointments
        .map((appt) => ({
          appt,
          enc: encounters.find((e) => e.appointmentId === appt.id),
        }))
        .filter((item) => item.enc?.prescriptionId),
    [sortedAppointments, encounters]
  );

  const recordItems = useMemo(
    () =>
      sortedAppointments
        .map((appt) => ({
          appt,
          enc: encounters.find((e) => e.appointmentId === appt.id),
        }))
        .filter((item) => item.enc),
    [sortedAppointments, encounters]
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-10 w-56" />
        <SkeletonBlock className="h-32 w-full rounded-[14px]" />
        <SkeletonBlock className="h-64 w-full rounded-[14px]" />
      </div>
    );
  }

  if (!patient) {
    return (
      <EmptyState
        icon={<AlertCircle size={22} />}
        title="Patient chart not found"
        description="This patient record is unavailable or you do not have access to it."
        action={
          <Button variant="secondary" onClick={() => navigate('/patients')} icon={<ArrowLeft size={16} />}>
            Back to Patients
          </Button>
        }
      />
    );
  }

  const heightM = patient.height ? patient.height / 100 : 0;
  const weightKg = patient.weight || 0;
  const bmi = heightM > 0 && weightKg > 0 ? (weightKg / (heightM * heightM)).toFixed(1) : null;
  const nextConfirmed = sortedAppointments.find(
    (a) => a.status === 'confirmed' || a.status === 'in_progress'
  );

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        backLink={
          <button
            type="button"
            onClick={() => navigate('/patients')}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#627D98] hover:text-[#102A43] bg-transparent border-0 cursor-pointer"
          >
            <ArrowLeft size={15} /> Back to Patients
          </button>
        }
        title={patient.fullName || 'Patient Chart'}
        subtitle={[
          patient.email,
          patient.gender ? `Gender: ${patient.gender}` : null,
          patient.dateOfBirth
            ? `DOB: ${new Date(patient.dateOfBirth).toLocaleDateString()}`
            : null,
          patient.bloodGroup ? `Blood Group: ${patient.bloodGroup}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <Button
            variant="primary"
            icon={<Video size={16} />}
            onClick={() => {
              if (nextConfirmed) navigate(`/consultation/${nextConfirmed.id}`);
              else navigate('/');
            }}
          >
            {nextConfirmed ? 'Join Consultation' : 'Go to Today'}
          </Button>
        }
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'appointments', label: 'Appointments', count: appointments.length },
          { id: 'records', label: 'Records', count: recordItems.length },
          { id: 'prescriptions', label: 'Prescriptions', count: prescriptionItems.length },
          { id: 'notes', label: 'Notes' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {/* Critical Allergies Callout (calm clinical highlight) */}
      {patient.allergies && patient.allergies.length > 0 && (
        <InlineAlert tone="danger" title="Recorded Allergies">
          <span className="font-medium">{patient.allergies.join(', ')}</span>
        </InlineAlert>
      )}

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 cols: Clinical Summary & Timeline */}
          <div className="lg:col-span-2 space-y-6">
            {/* Biometrics Strip */}
            <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[16px] font-semibold text-[#102A43]">
                  Biometrics & Identifiers
                </h2>
                <span className="text-[12px] font-mono text-[#627D98]">
                  ID: {patient.id.slice(0, 8)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <div className="p-3.5 rounded-[10px] bg-[#F4F7FA] border border-[#D9E2EC]">
                  <div className="text-[12px] text-[#627D98]">Height</div>
                  <div className="text-[18px] font-bold text-[#102A43] tabular-nums mt-0.5">
                    {patient.height ? `${patient.height} cm` : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-[10px] bg-[#F4F7FA] border border-[#D9E2EC]">
                  <div className="text-[12px] text-[#627D98]">Weight</div>
                  <div className="text-[18px] font-bold text-[#102A43] tabular-nums mt-0.5">
                    {patient.weight ? `${patient.weight} kg` : '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-[10px] bg-[#F4F7FA] border border-[#D9E2EC]">
                  <div className="text-[12px] text-[#627D98]">BMI</div>
                  <div className="text-[18px] font-bold text-[#2563EB] tabular-nums mt-0.5">
                    {bmi || '—'}
                  </div>
                </div>
                <div className="p-3.5 rounded-[10px] bg-[#F4F7FA] border border-[#D9E2EC]">
                  <div className="text-[12px] text-[#627D98]">Blood Group</div>
                  <div className="text-[18px] font-bold text-[#102A43] mt-0.5">
                    {patient.bloodGroup || '—'}
                  </div>
                </div>
              </div>

              <dl className="divide-y divide-[#D9E2EC] text-[14px]">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#627D98]">District / Location</dt>
                  <dd className="font-medium text-[#102A43] text-right">
                    {patient.locationDistrict || 'Not specified'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#627D98]">Address</dt>
                  <dd className="font-medium text-[#102A43] text-right max-w-xs">
                    {patient.address || 'Not specified'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#627D98]">Emergency Contact</dt>
                  <dd className="font-medium text-[#102A43] text-right tabular-nums">
                    {patient.emergencyContactName
                      ? `${patient.emergencyContactName} (${patient.emergencyContactPhone || 'No phone'})`
                      : 'Not recorded'}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#627D98]">ABHA Health ID</dt>
                  <dd className="font-mono font-semibold text-[#2563EB] text-right">
                    {patient.abhaId || 'Not linked'}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Chronological Clinical Timeline */}
            <div className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#D9E2EC] flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-[#102A43]">
                  Recent Care Timeline
                </h2>
                <span className="text-[13px] text-[#627D98] tabular-nums">
                  {sortedAppointments.length} events
                </span>
              </div>
              {sortedAppointments.length === 0 ? (
                <div className="p-8 text-center text-[14px] text-[#627D98]">
                  No clinical events recorded yet.
                </div>
              ) : (
                <ol className="divide-y divide-[#D9E2EC]">
                  {sortedAppointments.slice(0, 5).map((appt) => {
                    const enc = encounters.find((e) => e.appointmentId === appt.id);
                    return (
                      <li key={appt.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-[8px] bg-[#EAF0F5] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                            <Calendar size={16} aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[14px] font-semibold text-[#102A43]">
                                {formatConcern(appt.concernCategory)}
                              </span>
                              <StatusBadge
                                tone={statusTone[appt.status] || 'neutral'}
                                label={appt.status.replace(/_/g, ' ')}
                              />
                            </div>
                            <div className="text-[13px] text-[#627D98] tabular-nums mt-0.5 flex items-center gap-1.5">
                              <Clock size={13} aria-hidden="true" />
                              {new Date(appt.scheduledAt).toLocaleString(undefined, {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {enc && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setSummaryTargetId(appt.id)}
                              icon={<FileText size={14} />}
                            >
                              Summary
                            </Button>
                          )}
                          {enc?.prescriptionId && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleDownload(enc.prescriptionId!)}
                              icon={<Download size={14} />}
                            >
                              Rx PDF
                            </Button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>

          {/* Right Col: Clinical Facts */}
          <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-5 space-y-5">
            <div className="flex items-center gap-3 pb-4 border-b border-[#D9E2EC]">
              <div className="w-11 h-11 rounded-[10px] bg-[#EAF0F5] text-[#102A43] font-semibold text-[14px] flex items-center justify-center shrink-0">
                {getInitials(patient.fullName)}
              </div>
              <div className="min-w-0">
                <div className="text-[15px] font-semibold text-[#102A43] truncate">
                  Clinical Background
                </div>
                <div className="text-[13px] text-[#627D98]">
                  Allergies, conditions & active meds
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#A3332E] mb-2 flex items-center gap-1.5">
                <ShieldAlert size={14} aria-hidden="true" /> Allergies
              </h3>
              {patient.allergies && patient.allergies.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {patient.allergies.map((a) => (
                    <StatusBadge key={a} tone="danger" label={a} showIcon={false} />
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#627D98]">No known allergies recorded.</p>
              )}
            </div>

            <div>
              <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#9A5B00] mb-2">
                Chronic Conditions
              </h3>
              {patient.chronicConditions && patient.chronicConditions.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {patient.chronicConditions.map((c) => (
                    <StatusBadge key={c} tone="warning" label={c} showIcon={false} />
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#627D98]">None recorded.</p>
              )}
            </div>

            <div>
              <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#1D4ED8] mb-2">
                Current Medications
              </h3>
              {patient.currentMedications && patient.currentMedications.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {patient.currentMedications.map((m) => (
                    <StatusBadge key={m} tone="info" label={m} showIcon={false} />
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#627D98]">No active medications logged.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* APPOINTMENTS TAB */}
      {activeTab === 'appointments' && (
        <div className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
          {sortedAppointments.length === 0 ? (
            <EmptyState
              compact
              icon={<Calendar size={22} />}
              title="No appointments recorded"
              description="This patient has no scheduled or past appointments."
            />
          ) : (
            <ol className="divide-y divide-[#D9E2EC]">
              {sortedAppointments.map((appt) => (
                <li key={appt.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold text-[#102A43]">
                        {formatConcern(appt.concernCategory)}
                      </span>
                      <StatusBadge
                        tone={statusTone[appt.status] || 'neutral'}
                        label={appt.status.replace(/_/g, ' ')}
                      />
                    </div>
                    <p className="text-[13px] text-[#627D98] tabular-nums mt-0.5">
                      {new Date(appt.scheduledAt).toLocaleString()}
                    </p>
                  </div>
                  {(appt.status === 'confirmed' || appt.status === 'in_progress') && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Video size={15} />}
                      onClick={() => navigate(`/consultation/${appt.id}`)}
                    >
                      Join Room
                    </Button>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {/* RECORDS TAB */}
      {activeTab === 'records' && (
        <div className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
          {recordItems.length === 0 ? (
            <EmptyState
              compact
              icon={<FileText size={22} />}
              title="No encounter records yet"
              description="Consultation summaries will appear here after completed sessions."
            />
          ) : (
            <div className="divide-y divide-[#D9E2EC]">
              {recordItems.map(({ appt }) => (
                <div key={appt.id} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[15px] font-semibold text-[#102A43]">
                      {formatConcern(appt.concernCategory)}
                    </div>
                    <div className="text-[13px] text-[#627D98] tabular-nums">
                      {new Date(appt.scheduledAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSummaryTargetId(appt.id)}
                    icon={<FileText size={14} />}
                  >
                    View Summary
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PRESCRIPTIONS TAB */}
      {activeTab === 'prescriptions' && (
        <div className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
          {prescriptionItems.length === 0 ? (
            <EmptyState
              compact
              icon={<FileText size={22} />}
              title="No prescriptions issued"
              description="Prescriptions issued during consultations will appear here."
            />
          ) : (
            <div className="divide-y divide-[#D9E2EC]">
              {prescriptionItems.map(({ appt, enc }) => (
                <div key={appt.id} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[15px] font-semibold text-[#102A43]">
                      Prescription · {formatConcern(appt.concernCategory)}
                    </div>
                    <div className="text-[13px] text-[#627D98] tabular-nums">
                      Issued {new Date(appt.scheduledAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownload(enc!.prescriptionId!)}
                    icon={<Download size={14} />}
                  >
                    Download PDF
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* NOTES TAB */}
      {activeTab === 'notes' && (
        <div className="bg-white border border-[#D9E2EC] rounded-[14px] p-6 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#102A43]">
            Clinical Notes & Lifestyle Context
          </h2>
          <dl className="divide-y divide-[#D9E2EC] text-[14px]">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#627D98]">Past Surgeries</dt>
              <dd className="font-medium text-[#102A43] text-right">
                {patient.pastSurgeries && patient.pastSurgeries.length > 0
                  ? patient.pastSurgeries.join(', ')
                  : 'None recorded'}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#627D98]">Smoking Status</dt>
              <dd className="font-medium text-[#102A43] capitalize">
                {patient.smokingStatus || 'Not recorded'}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#627D98]">Alcohol Use</dt>
              <dd className="font-medium text-[#102A43] capitalize">
                {patient.alcoholStatus || 'Not recorded'}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#627D98]">Diet Preference</dt>
              <dd className="font-medium text-[#102A43] capitalize">
                {patient.dietPreference || 'Not recorded'}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {summaryTargetId && (
        <ConsultationSummaryModal
          encounterId={summaryTargetId}
          onClose={() => setSummaryTargetId(null)}
        />
      )}
    </div>
  );
};
export default PatientDetail;
