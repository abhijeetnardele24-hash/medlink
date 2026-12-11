import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';
import { ShieldCheck } from 'lucide-react';
import { Button, FormField, InlineAlert } from '../components/ui';
import { formatDoctorName } from '../lib/formatters';

export const Onboarding: React.FC = () => {
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (profile && profile.verificationStatus !== 'draft') {
      navigate('/');
    }
  }, [profile, navigate]);

  const [formData, setFormData] = useState({
    hospital: '',
    isPartTime: false,
    speciality: '',
    education: '',
    experience: '',
    registration: '',
    consultationFee: 500,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await api.post('/doctors/me/profile', {
        facilityName: formData.hospital,
        isPartTime: formData.isPartTime,
        speciality: formData.speciality,
        educationBackground: formData.education,
        experienceYears: parseInt(formData.experience) || 0,
        registrationNumber: formData.registration,
        fullName: profile?.fullName || user?.displayName || '',
        languagesSpoken: ['English'],
        supportedModes: ['video', 'audio'],
        consultationFee: Number(formData.consultationFee) || 500,
      });
      window.location.href = '/';
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error || 'Failed to submit application');
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    }));
  };

  if (!profile) return null;

  return (
    <div className="min-h-screen bg-[#F4F7FA] py-10 px-4 flex justify-center items-start">
      <div className="w-full max-w-2xl bg-white border border-[#D9E2EC] rounded-[14px] overflow-hidden shadow-[0_1px_2px_rgba(16,42,67,0.05)]">
        <div className="px-6 py-6 border-b border-[#D9E2EC]">
          <div className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0F8F83] mb-2">
            <ShieldCheck size={16} aria-hidden="true" /> Practitioner Verification
          </div>
          <h1 className="text-[24px] sm:text-[28px] font-bold text-[#102A43]">
            Complete Your Clinical Application
          </h1>
          <p className="text-[14px] text-[#627D98] mt-1">
            Welcome, {formatDoctorName(profile.fullName || user?.displayName)}. Provide your medical
            credentials so our clinical team can verify your account.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {error && <InlineAlert tone="danger">{error}</InlineAlert>}

          <div className="space-y-4">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[#627D98] border-b border-[#D9E2EC] pb-1.5">
              Credentials & Training
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Primary Speciality" htmlFor="onb-spec" required>
                <input
                  id="onb-spec"
                  name="speciality"
                  type="text"
                  className="input-field"
                  placeholder="e.g. Cardiology, General Practice"
                  value={formData.speciality}
                  onChange={handleChange}
                  required
                />
              </FormField>
              <FormField label="Medical Registration Number" htmlFor="onb-reg" required>
                <input
                  id="onb-reg"
                  name="registration"
                  type="text"
                  className="input-field"
                  placeholder="e.g. MCI-123456"
                  value={formData.registration}
                  onChange={handleChange}
                  required
                />
              </FormField>
              <FormField label="Education & Degrees" htmlFor="onb-edu" required>
                <input
                  id="onb-edu"
                  name="education"
                  type="text"
                  className="input-field"
                  placeholder="e.g. MBBS, MD"
                  value={formData.education}
                  onChange={handleChange}
                  required
                />
              </FormField>
              <FormField label="Years of Experience" htmlFor="onb-exp" required>
                <input
                  id="onb-exp"
                  name="experience"
                  type="number"
                  min={0}
                  max={70}
                  className="input-field tabular-nums"
                  value={formData.experience}
                  onChange={handleChange}
                  required
                />
              </FormField>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider text-[#627D98] border-b border-[#D9E2EC] pb-1.5">
              Practice & Consultation Fee
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField label="Clinic / Hospital Name" htmlFor="onb-hosp" required>
                <input
                  id="onb-hosp"
                  name="hospital"
                  type="text"
                  className="input-field"
                  placeholder="e.g. City Care Hospital"
                  value={formData.hospital}
                  onChange={handleChange}
                  required
                />
              </FormField>
              <FormField label="Consultation Fee (₹)" htmlFor="onb-fee" required>
                <input
                  id="onb-fee"
                  name="consultationFee"
                  type="number"
                  min={0}
                  step={50}
                  className="input-field tabular-nums"
                  value={formData.consultationFee}
                  onChange={handleChange}
                  required
                />
              </FormField>
            </div>

            <label className="flex items-center gap-2.5 text-[14px] text-[#334E68] cursor-pointer">
              <input
                type="checkbox"
                name="isPartTime"
                checked={formData.isPartTime}
                onChange={handleChange}
                className="w-4 h-4 accent-[#2563EB]"
              />
              <span>I practice part-time on MedLink</span>
            </label>
          </div>

          <div className="pt-4 border-t border-[#D9E2EC] flex justify-end">
            <Button type="submit" variant="primary" size="lg" loading={loading}>
              Submit Application for Verification
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
