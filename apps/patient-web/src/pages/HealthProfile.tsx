import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { getCachedRecord, setCachedRecord } from '../lib/sync/SyncDB';
import { syncManager } from '../lib/sync/SyncManager';
import { Save } from 'lucide-react';
import {
  PageHeader,
  Button,
  StatusBadge,
  InlineAlert,
  FormField,
} from '../components/ui';

interface PatientProfileData {
  id?: string;
  fullName?: string;
  email?: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  bloodGroup?: string | null;
  height?: number | string | null;
  weight?: number | string | null;
  allergies?: string[] | string | null;
  chronicConditions?: string[] | string | null;
  currentMedications?: string[] | string | null;
  pastSurgeries?: string[] | string | null;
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

export const HealthProfile: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState({
    fullName: '',
    gender: '',
    dateOfBirth: '',
    bloodGroup: '',
    height: '',
    weight: '',
    allergies: '',
    chronicConditions: '',
    currentMedications: '',
    pastSurgeries: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    address: '',
    smokingStatus: '',
    alcoholStatus: '',
    dietPreference: '',
    abhaId: '',
    insurancePolicyNumber: '',
    locationDistrict: '',
  });

  useEffect(() => {
    const uid = user?.uid || '';
    const applyProfileData = (d: PatientProfileData) => {
      setFormData({
        fullName: d.fullName || user?.displayName || '',
        gender: d.gender || '',
        dateOfBirth: d.dateOfBirth ? d.dateOfBirth.split('T')[0] : '',
        bloodGroup: d.bloodGroup || '',
        height: d.height ? String(d.height) : '',
        weight: d.weight ? String(d.weight) : '',
        allergies: Array.isArray(d.allergies) ? d.allergies.join(', ') : d.allergies || '',
        chronicConditions: Array.isArray(d.chronicConditions)
          ? d.chronicConditions.join(', ')
          : d.chronicConditions || '',
        currentMedications: Array.isArray(d.currentMedications)
          ? d.currentMedications.join(', ')
          : d.currentMedications || '',
        pastSurgeries: Array.isArray(d.pastSurgeries)
          ? d.pastSurgeries.join(', ')
          : d.pastSurgeries || '',
        emergencyContactName: d.emergencyContactName || '',
        emergencyContactPhone: d.emergencyContactPhone || '',
        address: d.address || '',
        smokingStatus: d.smokingStatus || '',
        alcoholStatus: d.alcoholStatus || '',
        dietPreference: d.dietPreference || '',
        abhaId: d.abhaId || '',
        insurancePolicyNumber: d.insurancePolicyNumber || '',
        locationDistrict: d.locationDistrict || '',
      });
    };

    const fetchProfile = async () => {
      const cached = uid
        ? await getCachedRecord<PatientProfileData>(uid, 'patient:profile').catch(() => null)
        : null;
      if (cached?.data) {
        applyProfileData(cached.data);
        setLoading(false);
      }
      if (!navigator.onLine) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/patients/me');
        if (res.data.data) {
          applyProfileData(res.data.data);
          if (uid) await setCachedRecord(uid, 'patient:profile', res.data.data).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to fetch patient health profile', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [user]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const heightM = Number(formData.height) ? Number(formData.height) / 100 : 0;
  const weightKg = Number(formData.weight) || 0;
  const bmi = heightM > 0 && weightKg > 0 ? Number((weightKg / (heightM * heightM)).toFixed(1)) : null;

  const getBmiTone = (val: number) => {
    if (val < 18.5) return { label: 'Underweight', tone: 'warning' as const };
    if (val < 25) return { label: 'Normal', tone: 'available' as const };
    if (val < 30) return { label: 'Overweight', tone: 'warning' as const };
    return { label: 'Obese', tone: 'danger' as const };
  };

  const missingCritical: string[] = [];
  if (!formData.bloodGroup) missingCritical.push('Blood group');
  if (!formData.emergencyContactName || !formData.emergencyContactPhone) {
    missingCritical.push('Emergency contact');
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    const updatePayload = {
      ...formData,
      height: formData.height ? Number(formData.height) : null,
      weight: formData.weight ? Number(formData.weight) : null,
    };

    try {
      if (!navigator.onLine) {
        if (user?.uid) {
          await setCachedRecord(user.uid, 'patient:profile', updatePayload).catch(() => {});
        }
        await syncManager.enqueueOperation('patient_profile', 'UPDATE', updatePayload);
        setSuccessMsg('Offline: Profile changes saved locally and queued for sync.');
        setTimeout(() => setSuccessMsg(''), 5000);
        return;
      }

      const res = await api.put('/patients/me', updatePayload);
      setSuccessMsg('Health profile saved.');
      if (res.data.data) {
        const d = res.data.data;
        if (user?.uid) await setCachedRecord(user.uid, 'patient:profile', d).catch(() => {});
        setFormData((prev) => ({ ...prev, fullName: d.fullName || prev.fullName }));
      }
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      console.error('Failed to update patient profile', err);
      setErrorMsg(
        err.response?.data?.error ||
          err.response?.data?.message ||
          'Failed to save health profile. Please check your connection.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-56 bg-[#EAF0F5] rounded animate-pulse" />
        <div className="h-64 bg-white border border-[#D9E2EC] rounded-[14px] animate-pulse" />
      </div>
    );
  }

  const bmiMeta = bmi !== null ? getBmiTone(bmi) : null;

  return (
    <div className="fade-in space-y-6 max-w-4xl">
      <PageHeader
        title="Health Profile"
        subtitle="Keep your demographics, allergies, medications, and emergency contact up to date for your clinicians"
        actions={
          <Button
            type="submit"
            form="health-profile-form"
            variant="primary"
            loading={saving}
            icon={<Save size={16} />}
          >
            Save Profile
          </Button>
        }
      />

      {missingCritical.length > 0 && (
        <InlineAlert tone="warning" title="Incomplete Critical Clinical Information">
          Please add your <strong>{missingCritical.join(' and ')}</strong> so clinicians have
          essential context before consultations.
        </InlineAlert>
      )}

      {successMsg && <InlineAlert tone="success">{successMsg}</InlineAlert>}
      {errorMsg && <InlineAlert tone="danger">{errorMsg}</InlineAlert>}

      <form
        id="health-profile-form"
        onSubmit={handleSubmit}
        className="bg-white border border-[#D9E2EC] rounded-[14px] divide-y divide-[#D9E2EC]"
      >
        {/* 1. Personal Details */}
        <section className="p-6 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#102A43]">Personal Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <FormField label="Full Name" htmlFor="hp-name" className="sm:col-span-2" required>
              <input
                id="hp-name"
                name="fullName"
                type="text"
                className="input-field"
                value={formData.fullName}
                onChange={handleChange}
                required
              />
            </FormField>

            <FormField label="Gender" htmlFor="hp-gender">
              <select
                id="hp-gender"
                name="gender"
                className="input-field"
                value={formData.gender}
                onChange={handleChange}
              >
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </FormField>

            <FormField label="Date of Birth" htmlFor="hp-dob">
              <input
                id="hp-dob"
                name="dateOfBirth"
                type="date"
                className="input-field tabular-nums"
                value={formData.dateOfBirth}
                onChange={handleChange}
              />
            </FormField>
          </div>
        </section>

        {/* 2. Biometrics */}
        <section className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-[#102A43]">Biometrics & Blood Group</h2>
            {bmi !== null && bmiMeta && (
              <div className="flex items-center gap-2">
                <span className="text-[13px] text-[#627D98] tabular-nums">
                  Calculated BMI: <strong className="text-[#102A43]">{bmi}</strong>
                </span>
                <StatusBadge tone={bmiMeta.tone} label={bmiMeta.label} showIcon={false} />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Blood Group" htmlFor="hp-blood">
              <select
                id="hp-blood"
                name="bloodGroup"
                className="input-field"
                value={formData.bloodGroup}
                onChange={handleChange}
              >
                <option value="">Select blood group</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Height (cm)" htmlFor="hp-height">
              <input
                id="hp-height"
                name="height"
                type="number"
                min={30}
                max={260}
                className="input-field tabular-nums"
                placeholder="e.g. 172"
                value={formData.height}
                onChange={handleChange}
              />
            </FormField>
            <FormField label="Weight (kg)" htmlFor="hp-weight">
              <input
                id="hp-weight"
                name="weight"
                type="number"
                min={2}
                max={350}
                className="input-field tabular-nums"
                placeholder="e.g. 68"
                value={formData.weight}
                onChange={handleChange}
              />
            </FormField>
          </div>
        </section>

        {/* 3. Allergies, Conditions & Medications */}
        <section className="p-6 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#102A43]">
            Allergies, Conditions & Medications
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Known Allergies"
              htmlFor="hp-allergies"
              helper="Comma-separated (e.g. Penicillin, Peanuts, Dust)"
            >
              <input
                id="hp-allergies"
                name="allergies"
                type="text"
                className="input-field"
                placeholder="None"
                value={formData.allergies}
                onChange={handleChange}
              />
            </FormField>
            <FormField
              label="Chronic Conditions"
              htmlFor="hp-conditions"
              helper="Comma-separated (e.g. Asthma, Type 2 Diabetes)"
            >
              <input
                id="hp-conditions"
                name="chronicConditions"
                type="text"
                className="input-field"
                placeholder="None"
                value={formData.chronicConditions}
                onChange={handleChange}
              />
            </FormField>
            <FormField
              label="Current Medications"
              htmlFor="hp-meds"
              helper="Include dosage if known"
            >
              <input
                id="hp-meds"
                name="currentMedications"
                type="text"
                className="input-field"
                placeholder="None"
                value={formData.currentMedications}
                onChange={handleChange}
              />
            </FormField>
            <FormField label="Past Surgeries" htmlFor="hp-surgeries">
              <input
                id="hp-surgeries"
                name="pastSurgeries"
                type="text"
                className="input-field"
                placeholder="None"
                value={formData.pastSurgeries}
                onChange={handleChange}
              />
            </FormField>
          </div>
        </section>

        {/* 4. Emergency Contact & Address */}
        <section className="p-6 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#102A43]">
            Emergency Contact & Location
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Emergency Contact Name" htmlFor="hp-ec-name">
              <input
                id="hp-ec-name"
                name="emergencyContactName"
                type="text"
                className="input-field"
                value={formData.emergencyContactName}
                onChange={handleChange}
              />
            </FormField>
            <FormField label="Emergency Contact Phone" htmlFor="hp-ec-phone">
              <input
                id="hp-ec-phone"
                name="emergencyContactPhone"
                type="tel"
                className="input-field tabular-nums"
                value={formData.emergencyContactPhone}
                onChange={handleChange}
              />
            </FormField>
            <FormField label="City / District" htmlFor="hp-district">
              <input
                id="hp-district"
                name="locationDistrict"
                type="text"
                className="input-field"
                value={formData.locationDistrict}
                onChange={handleChange}
              />
            </FormField>
            <FormField label="Residential Address" htmlFor="hp-address">
              <input
                id="hp-address"
                name="address"
                type="text"
                className="input-field"
                value={formData.address}
                onChange={handleChange}
              />
            </FormField>
          </div>
        </section>

        {/* 5. Lifestyle & Health IDs */}
        <section className="p-6 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#102A43]">
            Lifestyle & Health Identifiers
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <FormField label="Smoking Status" htmlFor="hp-smoking">
              <select
                id="hp-smoking"
                name="smokingStatus"
                className="input-field"
                value={formData.smokingStatus}
                onChange={handleChange}
              >
                <option value="">Select</option>
                <option value="never">Never</option>
                <option value="former">Former</option>
                <option value="occasional">Occasional</option>
                <option value="regular">Regular</option>
              </select>
            </FormField>
            <FormField label="Alcohol Use" htmlFor="hp-alcohol">
              <select
                id="hp-alcohol"
                name="alcoholStatus"
                className="input-field"
                value={formData.alcoholStatus}
                onChange={handleChange}
              >
                <option value="">Select</option>
                <option value="never">Never</option>
                <option value="occasional">Occasional</option>
                <option value="regular">Regular</option>
              </select>
            </FormField>
            <FormField label="Diet Preference" htmlFor="hp-diet">
              <select
                id="hp-diet"
                name="dietPreference"
                className="input-field"
                value={formData.dietPreference}
                onChange={handleChange}
              >
                <option value="">Select</option>
                <option value="vegetarian">Vegetarian</option>
                <option value="non-vegetarian">Non-Vegetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </FormField>
            <FormField
              label="ABHA Health ID"
              htmlFor="hp-abha"
              helper="Optional 14-digit Ayushman Bharat Health Account number for India digital health records."
            >
              <input
                id="hp-abha"
                name="abhaId"
                type="text"
                className="input-field font-mono"
                placeholder="14-digit ABHA number"
                value={formData.abhaId}
                onChange={handleChange}
              />
            </FormField>
            <FormField label="Insurance Policy No." htmlFor="hp-ins" className="sm:col-span-2">
              <input
                id="hp-ins"
                name="insurancePolicyNumber"
                type="text"
                className="input-field"
                value={formData.insurancePolicyNumber}
                onChange={handleChange}
              />
            </FormField>
          </div>
        </section>

        <div className="px-6 py-4 bg-[#F4F7FA] flex items-center justify-end gap-3">
          <Button type="submit" variant="primary" loading={saving} icon={<Save size={16} />}>
            Save Health Profile
          </Button>
        </div>
      </form>
    </div>
  );
};
export default HealthProfile;
