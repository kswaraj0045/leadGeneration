import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldOff, CheckCircle2, AlertCircle, Cpu } from 'lucide-react';
import api from '../services/api';
import { Footer } from '../components/common/Footer';

export const OptOutPage: React.FC = () => {
  const [workEmail, setWorkEmail] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmittedMsg(null);
    setError(null);
    try {
      const res = await api.post('/compliance/opt-out', { workEmail, reason: reason || undefined });
      if (res.data?.success) {
        setSubmittedMsg(res.data.message);
        setWorkEmail('');
        setReason('');
      }
    } catch (err: any) {
      setError(err.message || 'Unable to process opt-out request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="bg-white border-b border-saas-border px-6 py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-saas-primary">
          <Cpu size={18} className="text-saas-accent" />
          <span>VIASET</span>
        </Link>
        <Link to="/privacy" className="text-xs font-semibold text-saas-secondary hover:text-saas-primary">
          Privacy Policy
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-saas-border p-8 shadow-xs space-y-5">
          <div className="flex items-center gap-2 text-saas-accent text-xs font-mono font-semibold uppercase">
            <ShieldOff size={15} />
            <span>GDPR / CCPA / DPDP Opt-Out</span>
          </div>
          <div>
            <h1 className="text-xl font-bold text-saas-primary">Do Not Sell or Share My Business Contact</h1>
            <p className="text-xs text-saas-secondary mt-1 leading-relaxed">
              Submit your corporate email address below to suppress your individual contact details from VIASET search, reveals, and outreach.
            </p>
          </div>

          {submittedMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>{submittedMsg}</span>
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-saas-primary mb-1">Business Email Address *</label>
              <input
                type="email"
                required
                value={workEmail}
                onChange={(e) => setWorkEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2 border border-saas-border rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-saas-primary mb-1">Reason (Optional)</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="GDPR Article 21 / CCPA / DPDP removal request"
                className="w-full px-3 py-2 border border-saas-border rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-saas-primary hover:bg-slate-800 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Suppressing Record...' : 'Submit Opt-Out Request'}
            </button>
          </form>
        </div>
      </main>
      <Footer />
    </div>
  );
};
