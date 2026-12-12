import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, CheckCircle2, AlertCircle, Cpu, ArrowLeft } from 'lucide-react';
import api from '../services/api';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSentMessage(null);
    setDevResetToken(null);
    setError(null);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      if (res.data?.success) {
        setSentMessage(res.data.message);
        if (res.data.data?.devResetToken) {
          setDevResetToken(res.data.data.devResetToken);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Unable to send reset request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-saas-border p-8 shadow-xs space-y-5">
        <div className="flex items-center gap-2 font-bold text-saas-primary">
          <Cpu size={18} className="text-saas-accent" />
          <span>VIASET Password Recovery</span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-saas-primary">Reset your password</h1>
          <p className="text-xs text-saas-secondary mt-1">
            Enter your work email and we will dispatch a time-limited password reset link.
          </p>
        </div>

        {sentMessage && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>{sentMessage}</span>
            </div>
            {devResetToken && (
              <Link
                to={`/reset-password?token=${devResetToken}`}
                className="inline-block font-semibold text-teal-800 underline"
              >
                Open Dev Reset Link →
              </Link>
            )}
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-saas-primary mb-1">Work Email</label>
            <div className="relative">
              <Mail size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full pl-9 pr-3 py-2 border border-saas-border rounded-lg"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Sending...' : 'Send Reset Instructions'}
          </button>
        </form>

        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-saas-secondary hover:text-saas-primary">
          <ArrowLeft size={13} />
          Back to Sign In
        </Link>
      </div>
    </div>
  );
};
