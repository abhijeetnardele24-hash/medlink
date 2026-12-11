import React, { useState } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { api } from '../lib/api';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail, User, Phone } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Button, FormField, InlineAlert, MedLinkLogo } from '../components/ui';

export const Signup: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const userCredential = await createUserWithEmailAndPassword(auth!, email, password);
      const idToken = await userCredential.user.getIdToken();

      await api.post('/auth/register', {
        idToken,
        role: 'doctor',
        displayName: fullName,
        contactNumber: `+91${contactNumber}`,
      });

      if (refreshProfile) {
        await refreshProfile();
      }

      navigate('/onboarding');
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || err.message || 'Failed to create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] bg-[radial-gradient(ellipse_at_top_left,_rgba(37,99,235,0.09),_transparent_50%),radial-gradient(ellipse_at_bottom_right,_rgba(15,143,131,0.08),_transparent_50%)] flex items-center justify-center p-4">
      <div className="w-full max-w-[460px] bg-white/85 backdrop-blur-xl border border-white/90 rounded-[14px] p-6 sm:p-8 shadow-[0_20px_50px_-12px_rgba(16,42,67,0.12)]">
        <div className="mb-6">
          <div className="mb-5">
            <MedLinkLogo subtitle="Doctor Portal" variant="doctor" />
          </div>
          <h1 className="text-[24px] font-bold text-[#102A43]">Create clinician account</h1>
          <p className="text-[14px] text-[#627D98] mt-1">
            Step 1 of 2: Account & contact details
          </p>
        </div>

        {error && (
          <InlineAlert tone="danger" className="mb-5">
            {error}
          </InlineAlert>
        )}

        <form onSubmit={handleSignup} className="space-y-4">
          <FormField label="Full Name" htmlFor="doc-signup-name" required>
            <div className="relative">
              <User
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="doc-signup-name"
                type="text"
                className="input-field pl-10"
                placeholder="Vikram Patel"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          </FormField>

          <FormField label="Contact Number" htmlFor="doc-signup-phone" required>
            <div className="relative">
              <Phone
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
                aria-hidden="true"
              />
              <span className="absolute left-10 top-1/2 -translate-y-1/2 text-[14px] font-medium text-[#102A43] tabular-nums">
                +91
              </span>
              <input
                id="doc-signup-phone"
                type="tel"
                className="input-field pl-[4.75rem] tabular-nums"
                placeholder="9876543210"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                maxLength={10}
                required
              />
            </div>
          </FormField>

          <FormField label="Email Address" htmlFor="doc-signup-email" required>
            <div className="relative">
              <Mail
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="doc-signup-email"
                type="email"
                className="input-field pl-10"
                placeholder="doctor@medlink.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </FormField>

          <FormField
            label="Password"
            htmlFor="doc-signup-password"
            helper="Minimum 6 characters."
            required
          >
            <div className="relative">
              <Lock
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="doc-signup-password"
                type="password"
                className="input-field pl-10"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>
          </FormField>

          <div className="pt-2">
            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
              Continue to Verification
            </Button>
          </div>
        </form>

        <p className="mt-6 text-center text-[14px] text-[#627D98]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] no-underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};
