import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useNavigate, Link } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import { Button, FormField, InlineAlert, MedLinkLogo } from '../components/ui';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await signInWithEmailAndPassword(auth!, email, password);
      navigate('/');
    } catch (err: any) {
      console.error(err);
      setError('Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7FA] bg-[radial-gradient(ellipse_at_top_left,_rgba(37,99,235,0.09),_transparent_50%),radial-gradient(ellipse_at_bottom_right,_rgba(15,143,131,0.08),_transparent_50%)] flex items-center justify-center p-4">
      <div className="w-full max-w-[440px] bg-white/85 backdrop-blur-xl border border-white/90 rounded-[14px] p-6 sm:p-8 shadow-[0_20px_50px_-12px_rgba(16,42,67,0.12)]">
        <div className="mb-6">
          <div className="mb-5">
            <MedLinkLogo subtitle="Doctor Portal" variant="doctor" />
          </div>
          <h1 className="text-[24px] font-bold text-[#102A43]">Sign in to your practice</h1>
          <p className="text-[14px] text-[#627D98] mt-1">
            Access today&apos;s consultations, patient charts, and schedule.
          </p>
        </div>

        {error && (
          <InlineAlert tone="danger" className="mb-5">
            {error}
          </InlineAlert>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <FormField label="Email Address" htmlFor="doctor-login-email" required>
            <div className="relative">
              <Mail
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="doctor-login-email"
                type="email"
                className="input-field pl-10"
                placeholder="doctor@medlink.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </FormField>

          <FormField label="Password" htmlFor="doctor-login-password" required>
            <div className="relative">
              <Lock
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#627D98] pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="doctor-login-password"
                type="password"
                className="input-field pl-10"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </FormField>

          <div className="pt-2">
            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
              Sign In
            </Button>
          </div>
        </form>

        <p className="mt-6 text-center text-[14px] text-[#627D98]">
          New clinician on MedLink?{' '}
          <Link to="/signup" className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] no-underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
};
