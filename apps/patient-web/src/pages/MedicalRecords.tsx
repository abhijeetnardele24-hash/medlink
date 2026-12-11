import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { auth } from '../lib/firebase';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import {
  FileText,
  Download,
  Calendar,
  Stethoscope,
  ClipboardCheck,
  CheckCircle2
} from 'lucide-react';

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
    try {
      const res = await api.get(`/prescriptions/${id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `prescription-${id.substring(0, 8)}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);
    } catch (err) {
      console.error('Failed to download prescription', err);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '5rem' }}>
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="fade-in" style={{ padding: '2.5rem', maxWidth: '1100px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '2.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: 'rgba(37, 99, 235, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563eb' }}>
            <FileText size={24} />
          </div>
          <div>
            <h1 style={{ fontSize: '2rem', fontWeight: 800, margin: 0 }}>Health Records & Prescriptions</h1>
            <p style={{ color: 'var(--text-muted)', margin: '0.25rem 0 0 0' }}>Access and download your official clinical prescriptions</p>
          </div>
        </div>
      </div>

      {/* Stale Cache Banner */}
      {isCached && (
        <div style={{ marginBottom: '1.5rem', padding: '0.85rem 1.25rem', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', color: '#b45309', fontSize: '0.875rem', fontWeight: 500 }}>
          Offline / Cached View — Showing locally saved records{lastSyncedAt ? ` (last synced ${new Date(lastSyncedAt).toLocaleString()})` : ''}. PDF downloads require internet.
        </div>
      )}

      {/* Consultation Summaries Section */}
      <div style={{ marginBottom: '3rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.25rem' }}>
          <ClipboardCheck size={20} color="var(--accent)" />
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0 }}>Consultation Summaries</h2>
        </div>
        {summaries.length === 0 ? (
          <div className="glass-panel" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            <ClipboardCheck size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.2 }} />
            <p style={{ margin: 0 }}>No approved consultation summaries yet. Summaries appear here once reviewed and approved by your doctor.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.25rem' }}>
            {summaries.map((sum) => (
              <div key={sum.id} className="glass-panel" style={{ padding: '1.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <h3 style={{ fontWeight: 700, fontSize: '1.1rem', margin: 0, color: 'var(--text-main)' }}>
                      {sum.summaryJson?.doctorDetails || `Dr. ${sum.doctorFullName}`}
                    </h3>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Calendar size={14} /> {sum.summaryJson?.consultationDate || new Date(sum.approvedAt || sum.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.25rem 0.75rem', borderRadius: '999px', fontSize: '0.75rem', fontWeight: 600, background: 'rgba(16, 185, 129, 0.12)', color: '#059669' }}>
                    <CheckCircle2 size={14} /> Doctor Approved
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', fontSize: '0.9rem' }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Chief Complaint</div>
                    <div style={{ color: 'var(--text-main)' }}>{sum.summaryJson?.chiefComplaint || 'Not recorded'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Symptoms Recorded</div>
                    <div style={{ color: 'var(--text-main)' }}>{sum.summaryJson?.symptomsRecorded || 'Not recorded'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Clinical Observations</div>
                    <div style={{ color: 'var(--text-main)' }}>{sum.summaryJson?.clinicalObservations || 'Not recorded'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Assessment</div>
                    <div style={{ color: 'var(--text-main)' }}>{sum.summaryJson?.assessment || 'Not recorded'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Treatment &amp; Prescription</div>
                    <div style={{ color: 'var(--text-main)', whiteSpace: 'pre-line' }}>{sum.summaryJson?.treatmentAndPrescription || 'Not recorded'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Recommended Follow-Up</div>
                    <div style={{ color: 'var(--text-main)' }}>{sum.summaryJson?.recommendedFollowUp || 'Not recorded'}</div>
                  </div>
                </div>
                {sum.summaryJson?.additionalInstructions && sum.summaryJson.additionalInstructions !== 'Not recorded' && (
                  <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border)', fontSize: '0.9rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginRight: '0.5rem' }}>Additional Instructions:</span>
                    <span style={{ color: 'var(--text-main)' }}>{sum.summaryJson.additionalInstructions}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Prescriptions List */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.25rem' }}>
        <FileText size={20} color="var(--accent)" />
        <h2 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0 }}>Prescriptions</h2>
      </div>
      <div>
        {prescriptions.length === 0 ? (
          <div className="glass-panel" style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            <FileText size={56} style={{ margin: '0 auto 1.25rem', opacity: 0.15 }} />
            <h3 style={{ fontWeight: 700, fontSize: '1.25rem', color: 'var(--text-main)', marginBottom: '0.5rem' }}>No medical records yet</h3>
            <p>Your prescriptions will appear here after your consultations.</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.5rem' }}>
            {prescriptions.map(rx => (
              <div key={rx.id} className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', transition: 'all 0.2s' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'rgba(66,63,222,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Stethoscope size={22} color="var(--accent)" />
                    </div>
                    <div>
                      <h3 style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-main)', margin: 0 }}>Dr. {rx.doctorName}</h3>
                      <div style={{ fontSize: '0.85rem', color: 'var(--accent)', fontWeight: 500 }}>{rx.doctorSpeciality}</div>
                    </div>
                  </div>
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                    <Calendar size={16} /> 
                    {new Date(rx.issuedAt).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' })}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                    <FileText size={16} /> 
                    Rx ID: {rx.id.substring(0, 8).toUpperCase()}
                  </div>
                </div>

                <button 
                  onClick={() => handleDownload(rx.id)} 
                  className="btn btn-secondary" 
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', width: '100%', padding: '0.75rem' }}
                >
                  <Download size={16} /> Download Official PDF
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
