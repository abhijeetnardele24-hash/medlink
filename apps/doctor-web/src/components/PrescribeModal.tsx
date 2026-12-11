import React, { useState, useEffect, useMemo } from 'react';
import { X, Search, Plus, CheckCircle, Package, AlertCircle } from 'lucide-react';
import { useICD10Search } from '../hooks/useICD10Search';
import { api } from '../lib/api';
import toast from 'react-hot-toast';
import { syncManager } from '../lib/sync/SyncManager';

interface Medicine {
  id: string;
  name: string;
  category: string;
  price: number;
}

interface PrescribedMedicine {
  medicineId: string;
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  recommend: boolean;
}

interface PrescribeModalProps {
  encounterId: string;
  doctorId: string;
  initialMedicines?: PrescribedMedicine[];
  initialDiagnosis?: { code: string; name: string } | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const PrescribeModal: React.FC<PrescribeModalProps> = ({
  encounterId,
  doctorId,
  initialMedicines,
  initialDiagnosis,
  onClose,
  onSuccess
}) => {
  const [medicines, setMedicines] = useState<PrescribedMedicine[]>(initialMedicines || []);
  const [instructions, setInstructions] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Medicine[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [patientAllergies, setPatientAllergies] = useState<string[]>([]);
  const [patientCurrentMeds, setPatientCurrentMeds] = useState<string[]>([]);

  useEffect(() => {
    if (!navigator.onLine) return;
    api.get(`/encounters/${encounterId}`)
      .then((res) => {
        if (Array.isArray(res.data?.patientAllergies)) {
          setPatientAllergies(res.data.patientAllergies);
        }
        if (Array.isArray(res.data?.patientCurrentMedications)) {
          setPatientCurrentMeds(res.data.patientCurrentMedications);
        }
      })
      .catch(() => {});
  }, [encounterId]);

  const safetyAlerts = useMemo(() => {
    const alerts: { severity: 'high' | 'medium'; message: string }[] = [];
    const medNames = medicines.map((m) => m.name.toLowerCase());

    const allergyClasses: Record<string, string[]> = {
      penicillin: ['amoxicillin', 'ampicillin', 'augmentin', 'piperacillin'],
      sulfa: ['sulfamethoxazole', 'cotrimoxazole', 'bactrim'],
      nsaid: ['ibuprofen', 'diclofenac', 'naproxen', 'aspirin', 'aceclofenac'],
    };

    for (const allergy of patientAllergies) {
      const a = allergy.trim().toLowerCase();
      if (!a) continue;
      const related = allergyClasses[a] || [];
      for (const med of medicines) {
        const m = med.name.toLowerCase();
        if (m.includes(a) || related.some((kw) => m.includes(kw))) {
          alerts.push({
            severity: 'high',
            message: `Allergy conflict: "${med.name}" may conflict with recorded allergy "${allergy}".`,
          });
        }
      }
    }

    for (const current of patientCurrentMeds) {
      const c = current.trim().toLowerCase();
      if (!c) continue;
      const cBase = c.split(/\s+/)[0];
      for (const med of medicines) {
        const m = med.name.toLowerCase();
        if (cBase && cBase.length >= 4 && m.includes(cBase)) {
          alerts.push({
            severity: 'medium',
            message: `Duplicate therapy: "${med.name}" overlaps with current medication "${current}".`,
          });
        }
      }
    }

    const interactionPairs: [string[], string[], string][] = [
      [['warfarin'], ['aspirin', 'ibuprofen', 'naproxen', 'diclofenac'], 'Increased bleeding risk (anticoagulant + NSAID).'],
      [['lisinopril', 'enalapril', 'ramipril'], ['spironolactone', 'potassium'], 'Hyperkalemia risk (ACE inhibitor + potassium-sparing agent).'],
      [['azithromycin', 'ciprofloxacin'], ['ondansetron'], 'Potential QT prolongation risk.'],
    ];

    const allActive = [...medNames, ...patientCurrentMeds.map((m) => m.toLowerCase())];
    for (const [groupA, groupB, note] of interactionPairs) {
      const hitA = groupA.find((kw) => allActive.some((n) => n.includes(kw)));
      const hitB = groupB.find((kw) => allActive.some((n) => n.includes(kw)));
      if (hitA && hitB) {
        alerts.push({
          severity: 'high',
          message: `Drug interaction (${hitA} + ${hitB}): ${note}`,
        });
      }
    }

    return alerts;
  }, [medicines, patientAllergies, patientCurrentMeds]);

  // Diagnosis State (ICD-10) from custom hook
  const {
    diagnosisQuery,
    setDiagnosisQuery,
    diagnosisResults,
    setDiagnosisResults,
    selectedDiagnosis,
    setSelectedDiagnosis,
    isSearchingDiagnosis
  } = useICD10Search();

  // Set initial diagnosis if provided
  useEffect(() => {
    if (initialDiagnosis) {
      setSelectedDiagnosis(initialDiagnosis);
    }
  }, [initialDiagnosis, setSelectedDiagnosis]);

  // Debounced search for medicines
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await api.get(`/medicines?search=${encodeURIComponent(searchQuery)}`);
        setSearchResults(res.data.medicines || []);
      } catch (err) {
        console.error(err);
      } finally {
        setIsSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const addMedicine = (med: Medicine) => {
    if (medicines.some(m => m.medicineId === med.id)) return;
    setMedicines(prev => [...prev, {
      medicineId: med.id,
      name: med.name,
      dosage: '',
      frequency: '',
      duration: '',
      recommend: true
    }]);
    setSearchQuery('');
  };

  const updateMedicine = (id: string, field: keyof PrescribedMedicine, value: any) => {
    setMedicines(prev => prev.map(m => m.medicineId === id ? { ...m, [field]: value } : m));
  };

  const removeMedicine = (id: string) => {
    setMedicines(prev => prev.filter(m => m.medicineId !== id));
  };

  const handleSubmit = async () => {
    if (medicines.length === 0 && !instructions.trim() && !selectedDiagnosis) {
      toast.error("Please add at least one medicine, diagnosis, or instructions.");
      return;
    }
    setSubmitting(true);

    let finalInstructions = instructions;
    if (selectedDiagnosis) {
      finalInstructions = `Diagnosis: ${selectedDiagnosis.code} - ${selectedDiagnosis.name}\n\n${finalInstructions}`.trim();
    }

    try {
      const normalizedMedicines = medicines.map((m) => {
        const parsedDays = parseInt(m.duration, 10);
        return {
          ...m,
          dosage: m.dosage.trim() || 'As directed',
          ...(Number.isFinite(parsedDays) && parsedDays > 0 ? { durationDays: parsedDays } : {}),
        };
      });

      const payload = {
        doctorId,
        medicinesJson: normalizedMedicines,
        instructionsText: finalInstructions
      };

      if (!navigator.onLine) {
        // Enqueue offline
        await syncManager.enqueueOperation('prescription', 'CREATE', { encounterId, ...payload });
        toast.success("Offline: Prescription queued for sync.");
        onSuccess();
      } else {
        // Online: Direct API call
        await api.post(`/encounters/${encounterId}/prescriptions`, payload);
        toast.success("Prescription issued successfully!");
        onSuccess();
      }
    } catch (err: any) {
      console.error(err);
      const firstIssue = err.response?.data?.issues?.[0];
      const msg = firstIssue
        ? `${firstIssue.field ? `${firstIssue.field}: ` : ''}${firstIssue.message}`
        : (err.response?.data?.error || "Failed to issue prescription");
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm fade-in">
      <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl">
        <div className="flex justify-between items-center p-6 border-b border-white/10 bg-black/20">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Package size={24} className="text-blue-500" /> Issue Prescription
          </h2>
          <button onClick={onClose} className="text-white/50 hover:text-white transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 flex gap-6">
          {/* Left Column: Search & Add */}
          <div className="w-1/3 flex flex-col gap-4 border-r border-white/10 pr-6">
            <h3 className="font-semibold text-white/80">Search Pharmacy Catalog</h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" size={18} />
              <input
                type="text"
                placeholder="Search medicines..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-lg py-3 pl-10 pr-4 text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex-1 overflow-y-auto min-h-[300px] border border-white/5 rounded-lg bg-black/20 p-2 space-y-2">
              {isSearching ? (
                <div className="text-center text-white/50 py-4 text-sm">Searching...</div>
              ) : searchResults.length === 0 && searchQuery ? (
                <div className="text-center text-white/50 py-4 text-sm">No medicines found.</div>
              ) : (
                searchResults.map(res => (
                  <div key={res.id} className="p-3 bg-white/5 rounded-lg border border-white/5 flex justify-between items-start hover:border-blue-500/50 transition-colors">
                    <div>
                      <div className="font-semibold text-white/90 text-sm">{res.name}</div>
                      <div className="text-xs text-white/50">{res.category}</div>
                    </div>
                    <button 
                      onClick={() => addMedicine(res)}
                      className="p-1.5 bg-blue-500/20 text-blue-400 rounded-md hover:bg-blue-500 hover:text-white transition-colors"
                      disabled={medicines.some(m => m.medicineId === res.id)}
                    >
                      {medicines.some(m => m.medicineId === res.id) ? <CheckCircle size={16} /> : <Plus size={16} />}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Prescribed Medicines */}
          <div className="w-2/3 flex flex-col gap-6">
            <div>
              <h3 className="font-semibold text-white/80 mb-4">Prescribed Medicines</h3>
              {medicines.length === 0 ? (
                <div className="text-center p-8 bg-white/5 border border-white/10 rounded-xl text-white/40">
                  <Package size={48} className="mx-auto mb-3 opacity-20" />
                  <p>Search and add medicines from the catalog</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {medicines.map((med) => (
                    <div key={med.medicineId} className="bg-white/5 border border-white/10 rounded-xl p-4 relative">
                      <button onClick={() => removeMedicine(med.medicineId)} className="absolute top-4 right-4 text-white/30 hover:text-red-400 transition-colors">
                        <X size={18} />
                      </button>
                      <h4 className="font-bold text-blue-400 mb-3">{med.name}</h4>
                      <div className="grid grid-cols-3 gap-3 mb-3">
                        <input
                          type="text"
                          placeholder="Dosage (e.g. 500mg)"
                          value={med.dosage}
                          onChange={(e) => updateMedicine(med.medicineId, 'dosage', e.target.value)}
                          className="bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          placeholder="Frequency (e.g. 1-0-1)"
                          value={med.frequency}
                          onChange={(e) => updateMedicine(med.medicineId, 'frequency', e.target.value)}
                          className="bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          placeholder="Duration (e.g. 5 Days)"
                          value={med.duration}
                          onChange={(e) => updateMedicine(med.medicineId, 'duration', e.target.value)}
                          className="bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <label className="flex items-center gap-2 cursor-pointer mt-2 w-fit">
                        <input 
                          type="checkbox" 
                          checked={med.recommend} 
                          onChange={(e) => updateMedicine(med.medicineId, 'recommend', e.target.checked)}
                          className="w-4 h-4 rounded border-white/20 bg-black/40 text-blue-500 focus:ring-blue-500/50"
                        />
                        <span className="text-sm text-white/80">Tag as <span className="font-semibold text-blue-400">Doctor Recommended</span> (adds trust signal to pharmacy marketplace)</span>
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1 flex flex-col gap-4">
              {/* Diagnosis Field */}
              <div className="bg-white/5 border border-white/10 rounded-xl p-4">
                <h3 className="font-semibold text-white/80 mb-3 flex items-center gap-2">
                  <Search size={16} /> ICD-10 Diagnosis
                </h3>
                {selectedDiagnosis ? (
                  <div className="flex justify-between items-center bg-blue-500/20 border border-blue-500/30 p-3 rounded-lg">
                    <div>
                      <span className="font-bold text-blue-400">{selectedDiagnosis.code}</span>
                      <span className="text-white ml-2">{selectedDiagnosis.name}</span>
                    </div>
                    <button onClick={() => setSelectedDiagnosis(null)} className="text-white/50 hover:text-white transition-colors">
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Search condition (e.g., Asthma, J00)..."
                      value={diagnosisQuery}
                      onChange={(e) => setDiagnosisQuery(e.target.value)}
                      className="w-full bg-black/40 border border-white/10 rounded-lg py-2.5 px-4 text-white focus:outline-none focus:border-blue-500"
                    />
                    {diagnosisQuery && (
                      <div className="absolute z-10 w-full mt-1 bg-[#2a2a2a] border border-white/10 rounded-lg shadow-xl max-h-48 overflow-y-auto">
                        {isSearchingDiagnosis ? (
                          <div className="p-3 text-center text-white/50 text-sm">Searching ICD-10...</div>
                        ) : diagnosisResults.length === 0 ? (
                          <div className="p-3 text-center text-white/50 text-sm">No codes found.</div>
                        ) : (
                          diagnosisResults.map((res: any, idx: number) => (
                            <button
                              key={idx}
                              onClick={() => {
                                setSelectedDiagnosis({ code: res[0], name: res[1] });
                                setDiagnosisQuery('');
                                setDiagnosisResults([]);
                              }}
                              className="w-full text-left p-3 hover:bg-white/10 border-b border-white/5 flex gap-3 items-start last:border-0 transition-colors"
                            >
                              <span className="font-bold text-blue-400 shrink-0">{res[0]}</span>
                              <span className="text-white/80 text-sm">{res[1]}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Instructions Field */}
              <div className="flex-1 flex flex-col">
                <h3 className="font-semibold text-white/80 mb-2">Clinical Instructions</h3>
                <textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Add general advice, diet restrictions, or next steps..."
                  className="w-full flex-1 min-h-[120px] bg-white/5 border border-white/10 rounded-xl p-4 text-white placeholder-white/30 focus:outline-none focus:border-blue-500 resize-none"
                ></textarea>
              </div>
            </div>
          </div>
        </div>

        {safetyAlerts.length > 0 && (
          <div className="mx-6 mb-4 p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs space-y-1.5">
            <div className="font-bold flex items-center gap-2 text-amber-300">
              <AlertCircle size={15} /> Rule-Based Safety Check ({safetyAlerts.length} alert{safetyAlerts.length > 1 ? 's' : ''})
            </div>
            {safetyAlerts.map((alert, i) => (
              <div key={i} className="pl-5">
                • <span className="font-semibold uppercase text-[10px] mr-1">[{alert.severity}]</span> {alert.message}
              </div>
            ))}
          </div>
        )}

        <div className="p-6 border-t border-white/10 bg-black/20 flex justify-end gap-3">
          <button onClick={onClose} className="px-6 py-2.5 rounded-lg border border-white/10 text-white hover:bg-white/5 transition-colors font-semibold">
            Cancel
          </button>
          <button 
            onClick={handleSubmit} 
            disabled={submitting || (medicines.length === 0 && !instructions.trim() && !selectedDiagnosis)}
            className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50 flex items-center gap-2"
          >
            {submitting ? 'Issuing...' : <><CheckCircle size={18} /> Issue Prescription & End Call</>}
          </button>
        </div>
      </div>
    </div>
  );
};
