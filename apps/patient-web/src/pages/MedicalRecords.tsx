import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import {
  FileText,
  Download,
  Calendar,
  ClipboardCheck,
  ShieldCheck,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  StatusBadge,
  EmptyState,
  InlineAlert,
} from '../components/ui';
import { formatDoctorName } from '../lib/formatters';

interface Prescription {
  id: string;
  issuedAt: string;
  doctorName: string;
  doctorSpeciality: string;
}

interface ConsultationSummaryItem {
  id: string;
  encounterId: string;
  appointmentId: string;
  status: string;
  approvedAt: string | null;
  createdAt: string;
  doctorFullName: string;
  doctorSpeciality: string;
  summaryJson: {
    patientDetails: string;
    consultationDate: string;
    doctorDetails: string;
    chiefComplaint: string;
    symptomsRecorded: string;
    clinicalObservations: string;
    assessment: string;
    treatmentAndPrescription: string;
    recommendedFollowUp: string;
    additionalInstructions: string;
  };
}

export const MedicalRecords: React.FC = () => {
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [summaries, setSummaries] = useState<ConsultationSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCached, setIsCached] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'prescriptions' | 'summaries'>('all');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState('');

  useEffect(() => {
    const uid = auth?.currentUser?.uid || '';
    const fetchRecords = async () => {
      const [cachedRx, cachedSum] = uid
        ? await Promise.all([
            getCachedRecord<Prescription[]>(uid, 'patient:prescriptions').catch(() => null),
            getCachedRecord<ConsultationSummaryItem[]>(uid, 'patient:summaries').catch(() => null),
          ])
        : [null, null];

      if (cachedRx) setPrescriptions(cachedRx.data);
      if (cachedSum) setSummaries(cachedSum.data);
      if (cachedRx || cachedSum) {
        setLastSyncedAt(cachedSum?.updatedAt || cachedRx?.updatedAt || null);
        setLoading(false);
      }

      if (!navigator.onLine) {
        setIsCached(true);
        setLoading(false);
        return;
      }
      try {
        const [rxRes, sumRes] = await Promise.all([
          api.get('/prescriptions/me'),
          api.get('/encounters/summaries/me').catch(() => ({ data: { data: [] } })),
        ]);
        const list = rxRes.data.data || [];
        const sumList = sumRes.data.data || [];
        setPrescriptions(list);
        setSummaries(sumList);
        setIsCached(false);
        setLastSyncedAt(Date.now());
        if (uid) {
          await Promise.all([
            setCachedRecord(uid, 'patient:prescriptions', list),
            setCachedRecord(uid, 'patient:summaries', sumList),
          ]).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to fetch medical records', err);
      } finally {
        setLoading(false);
      }
    };
    fetchRecords();
  }, []);

  const handleDownload = async (id: string) => {
    setDownloadingId(id);
    setDownloadError('');
    try {
      const res = await api.get(`/prescriptions/${id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `prescription-${id.substring(0, 8)}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
    } catch (err) {
      console.error('Failed to download prescription', err);
      setDownloadError('Unable to download prescription PDF. Please verify your internet connection.');
    } finally {
      setDownloadingId(null);
    }
  };

  const showSummaries = activeTab === 'all' || activeTab === 'summaries';
  const showPrescriptions = activeTab === 'all' || activeTab === 'prescriptions';

  return (
    <div className="fade-in space-y-6">
      <PageHeader
        title="Medical Records"
        subtitle="Doctor-approved visit summaries and official clinical prescriptions"
        tabs={[
          { id: 'all', label: 'All Records', count: summaries.length + prescriptions.length },
          { id: 'summaries', label: 'Visit Summaries', count: summaries.length },
          { id: 'prescriptions', label: 'Prescriptions', count: prescriptions.length },
        ]}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as 'all' | 'prescriptions' | 'summaries')}
      />

      {isCached && (
        <InlineAlert tone="warning" title="Offline / Cached Records">
          Showing locally saved records
          {lastSyncedAt ? ` (last synced ${new Date(lastSyncedAt).toLocaleString()})` : ''}. PDF
          downloads require an internet connection.
        </InlineAlert>
      )}

      {downloadError && <InlineAlert tone="danger">{downloadError}</InlineAlert>}

      {loading ? (
        <div className="space-y-3">
          <div className="h-28 bg-white border border-[#D9E2EC] rounded-[14px] animate-pulse" />
          <div className="h-28 bg-white border border-[#D9E2EC] rounded-[14px] animate-pulse" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Visit Summaries */}
          {showSummaries && (
            <section aria-labelledby="summaries-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 id="summaries-heading" className="text-[17px] font-semibold text-[#102A43]">
                  Consultation Summaries
                </h2>
                <span className="text-[13px] text-[#627D98] tabular-nums">
                  {summaries.length} summary{summaries.length === 1 ? '' : 'ies'}
                </span>
              </div>

              {summaries.length === 0 ? (
                <EmptyState
                  compact
                  icon={<ClipboardCheck size={20} />}
                  title="No approved visit summaries yet"
                  description="After a consultation, your clinician reviews and approves a clinical summary that appears here."
                />
              ) : (
                <div className="space-y-4">
                  {summaries.map((sum) => (
                    <article
                      key={sum.id}
                      className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden"
                    >
                      <div className="px-5 py-4 border-b border-[#D9E2EC] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[16px] font-semibold text-[#102A43]">
                            {sum.summaryJson?.doctorDetails || formatDoctorName(sum.doctorFullName)}
                          </h3>
                          <div className="text-[13px] text-[#627D98] tabular-nums flex items-center gap-1.5 mt-0.5">
                            <Calendar size={13} aria-hidden="true" />
                            {sum.summaryJson?.consultationDate ||
                              new Date(sum.approvedAt || sum.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <StatusBadge tone="verified" label="Clinician Approved" />
                      </div>

                      <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-[14px]">
                        {[
                          { label: 'Chief Complaint', val: sum.summaryJson?.chiefComplaint },
                          { label: 'Symptoms Recorded', val: sum.summaryJson?.symptomsRecorded },
                          { label: 'Clinical Observations', val: sum.summaryJson?.clinicalObservations },
                          { label: 'Assessment', val: sum.summaryJson?.assessment },
                          { label: 'Treatment & Prescription', val: sum.summaryJson?.treatmentAndPrescription },
                          { label: 'Recommended Follow-Up', val: sum.summaryJson?.recommendedFollowUp },
                        ].map((field) => (
                          <div key={field.label}>
                            <div className="text-[12px] font-semibold uppercase tracking-wider text-[#627D98] mb-1">
                              {field.label}
                            </div>
                            <div className="text-[#102A43] whitespace-pre-line">
                              {field.val || 'Not recorded'}
                            </div>
                          </div>
                        ))}
                      </div>

                      {sum.summaryJson?.additionalInstructions &&
                        sum.summaryJson.additionalInstructions !== 'Not recorded' && (
                          <div className="px-5 py-3 bg-[#F4F7FA] border-t border-[#D9E2EC] text-[13px] text-[#334E68]">
                            <span className="font-semibold text-[#102A43] mr-1.5">
                              Additional Instructions:
                            </span>
                            {sum.summaryJson.additionalInstructions}
                          </div>
                        )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Prescriptions */}
          {showPrescriptions && (
            <section aria-labelledby="prescriptions-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 id="prescriptions-heading" className="text-[17px] font-semibold text-[#102A43]">
                  Prescriptions
                </h2>
                <span className="text-[13px] text-[#627D98] tabular-nums">
                  {prescriptions.length} document{prescriptions.length === 1 ? '' : 's'}
                </span>
              </div>

              {prescriptions.length === 0 ? (
                <EmptyState
                  compact
                  icon={<FileText size={20} />}
                  title="No prescriptions issued yet"
                  description="Digital prescriptions issued by your doctor will appear here for download."
                />
              ) : (
                <div className="bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden">
                  <ol className="divide-y divide-[#D9E2EC]">
                    {prescriptions.map((rx) => (
                      <li
                        key={rx.id}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-[8px] bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                            <FileText size={18} aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[15px] font-semibold text-[#102A43]">
                                {formatDoctorName(rx.doctorName)}
                              </span>
                              <StatusBadge tone="info" label="Prescription" showIcon={false} />
                            </div>
                            <p className="text-[13px] text-[#627D98] tabular-nums mt-0.5">
                              {rx.doctorSpeciality} · Issued{' '}
                              {new Date(rx.issuedAt).toLocaleDateString(undefined, {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}{' '}
                              · Rx #{rx.id.slice(0, 8).toUpperCase()}
                            </p>
                          </div>
                        </div>

                        <Button
                          variant="secondary"
                          size="sm"
                          loading={downloadingId === rx.id}
                          onClick={() => handleDownload(rx.id)}
                          icon={<Download size={15} />}
                        >
                          Download PDF
                        </Button>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Calm Privacy Footer */}
      <div className="flex items-center gap-2 text-[13px] text-[#627D98] pt-2">
        <ShieldCheck size={15} className="text-[#0F8F83] shrink-0" aria-hidden="true" />
        <span>
          Your medical records are encrypted and accessible only to you and clinicians assigned to
          your consultations.
        </span>
      </div>
    </div>
  );
};
export default MedicalRecords;
