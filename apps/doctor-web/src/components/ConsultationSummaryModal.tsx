import React, { useEffect, useState } from 'react';
import { X, FileCheck2, Save, CheckCircle2, AlertCircle, Loader2, ClipboardList } from 'lucide-react';
import { api } from '../lib/api';
import toast from 'react-hot-toast';

export interface ConsultationSummaryData {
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
  generatorType?: 'structured_template';
}

interface ConsultationSummaryModalProps {
  encounterId: string;
  onClose: () => void;
  onSaved?: (status: 'draft' | 'approved') => void;
}

export const ConsultationSummaryModal: React.FC<ConsultationSummaryModalProps> = ({
  encounterId,
  onClose,
  onSaved,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'draft' | 'approved'>('draft');
  const [approvedAt, setApprovedAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState<ConsultationSummaryData>({
    patientDetails: 'Not recorded',
    consultationDate: 'Not recorded',
    doctorDetails: 'Not recorded',
    chiefComplaint: 'Not recorded',
    symptomsRecorded: 'Not recorded',
    clinicalObservations: 'Not recorded',
    assessment: 'Not recorded',
    treatmentAndPrescription: 'Not recorded',
    recommendedFollowUp: 'Not recorded',
    additionalInstructions: 'Not recorded',
    generatorType: 'structured_template',
  });

  useEffect(() => {
    let active = true;
    const loadOrGenerate = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.post(`/encounters/${encounterId}/summary/generate`);
        const record = res.data?.data;
        if (active && record?.summaryJson) {
          setForm({
            ...record.summaryJson,
            generatorType: 'structured_template',
          });
          setStatus(record.status === 'approved' ? 'approved' : 'draft');
          setApprovedAt(record.approvedAt || null);
        }
      } catch (err: any) {
        if (active) {
          setError(err.response?.data?.error || 'Failed to generate consultation summary.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadOrGenerate();
    return () => {
      active = false;
    };
  }, [encounterId]);

  const handleFieldChange = (field: keyof ConsultationSummaryData, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async (targetStatus: 'draft' | 'approved') => {
    setSaving(true);
    setError('');
    try {
      const payload = {
        status: targetStatus,
        summaryJson: {
          patientDetails: form.patientDetails.trim() || 'Not recorded',
          consultationDate: form.consultationDate.trim() || 'Not recorded',
          doctorDetails: form.doctorDetails.trim() || 'Not recorded',
          chiefComplaint: form.chiefComplaint.trim() || 'Not recorded',
          symptomsRecorded: form.symptomsRecorded.trim() || 'Not recorded',
          clinicalObservations: form.clinicalObservations.trim() || 'Not recorded',
          assessment: form.assessment.trim() || 'Not recorded',
          treatmentAndPrescription: form.treatmentAndPrescription.trim() || 'Not recorded',
          recommendedFollowUp: form.recommendedFollowUp.trim() || 'Not recorded',
          additionalInstructions: form.additionalInstructions.trim() || 'Not recorded',
          generatorType: 'structured_template' as const,
        },
      };
      const res = await api.put(`/encounters/${encounterId}/summary`, payload);
      const saved = res.data?.data;
      setStatus(saved?.status === 'approved' ? 'approved' : 'draft');
      setApprovedAt(saved?.approvedAt || null);
      toast.success(
        targetStatus === 'approved'
          ? 'Consultation summary approved and added to patient records.'
          : 'Consultation summary draft saved.'
      );
      onSaved?.(targetStatus);
      if (targetStatus === 'approved') {
        onClose();
      }
    } catch (err: any) {
      const msg = err.response?.data?.error || 'Failed to save consultation summary.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-[#161618] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-white">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-white/10 bg-black/30">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400">
              <ClipboardList size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold">Consultation Summary</h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide ${
                    status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {status === 'approved' ? 'Approved' : 'Draft — Not Visible to Patient'}
                </span>
              </div>
              <p className="text-xs text-white/50 mt-0.5">
                Structured Summary Generator (compiled from recorded encounter &amp; prescription data — review before approving)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close summary modal"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-white/60">
              <Loader2 size={28} className="animate-spin text-indigo-400" />
              <p className="text-sm">Compiling consultation summary from encounter records...</p>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
                  <AlertCircle size={18} />
                  <span>{error}</span>
                </div>
              )}

              {status === 'approved' && approvedAt && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 size={16} />
                  <span>Approved on {new Date(approvedAt).toLocaleString()}. You may still update and re-save if needed.</span>
                </div>
              )}

              {/* Read-only Metadata */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white/5 border border-white/10 rounded-xl p-4 text-xs">
                <div>
                  <span className="text-white/40 uppercase tracking-wider font-semibold block mb-1">Patient</span>
                  <span className="text-white/90 font-medium">{form.patientDetails}</span>
                </div>
                <div>
                  <span className="text-white/40 uppercase tracking-wider font-semibold block mb-1">Doctor</span>
                  <span className="text-white/90 font-medium">{form.doctorDetails}</span>
                </div>
                <div>
                  <span className="text-white/40 uppercase tracking-wider font-semibold block mb-1">Consultation Date</span>
                  <span className="text-white/90 font-medium">{form.consultationDate}</span>
                </div>
              </div>

              {/* Editable Clinical Sections */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-white/70 mb-1.5">Chief Complaint</label>
                  <input
                    type="text"
                    value={form.chiefComplaint}
                    onChange={(e) => handleFieldChange('chiefComplaint', e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/70 mb-1.5">Recommended Follow-Up</label>
                  <input
                    type="text"
                    value={form.recommendedFollowUp}
                    onChange={(e) => handleFieldChange('recommendedFollowUp', e.target.value)}
                    placeholder="e.g. Follow up in 7 days or if fever persists"
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-white/70 mb-1.5">Symptoms Recorded</label>
                  <textarea
                    rows={3}
                    value={form.symptomsRecorded}
                    onChange={(e) => handleFieldChange('symptomsRecorded', e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/70 mb-1.5">Clinical Observations</label>
                  <textarea
                    rows={3}
                    value={form.clinicalObservations}
                    onChange={(e) => handleFieldChange('clinicalObservations', e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-white/70 mb-1.5">Doctor&apos;s Assessment</label>
                  <textarea
                    rows={3}
                    value={form.assessment}
                    onChange={(e) => handleFieldChange('assessment', e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/70 mb-1.5">Treatment &amp; Prescription Details</label>
                  <textarea
                    rows={3}
                    value={form.treatmentAndPrescription}
                    onChange={(e) => handleFieldChange('treatmentAndPrescription', e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-white/70 mb-1.5">Additional Instructions</label>
                <textarea
                  rows={2}
                  value={form.additionalInstructions}
                  onChange={(e) => handleFieldChange('additionalInstructions', e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 px-6 py-4 border-t border-white/10 bg-black/30">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSave('draft')}
            disabled={loading || saving}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 text-white flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Save size={16} /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => handleSave('approved')}
            disabled={loading || saving}
            className="px-5 py-2 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white flex items-center gap-2 shadow-lg shadow-indigo-600/25 transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <FileCheck2 size={16} />}
            Approve &amp; Save Summary
          </button>
        </div>
      </div>
    </div>
  );
};
