import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, RefreshCw, Cpu } from 'lucide-react';
import api from '../services/api';

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token.');
      return;
    }

    api
      .post('/auth/verify-email', { token })
      .then((res) => {
        setStatus('success');
        setMessage(res.data?.message || 'Email verified successfully.');
      })
      .catch((err: any) => {
        setStatus('error');
        setMessage(err.message || 'Invalid or expired verification token.');
      });
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-saas-border p-8 shadow-xs text-center space-y-4">
        <div className="inline-flex items-center gap-2 font-bold text-saas-primary">
          <Cpu size={18} className="text-saas-accent" />
          <span>VIASET Email Verification</span>
        </div>

        {status === 'loading' && (
          <div className="py-6">
            <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Verifying your email address...</p>
          </div>
        )}

        {status === 'success' && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-2">
            <CheckCircle2 size={24} className="mx-auto text-emerald-600" />
            <p className="font-semibold">{message}</p>
          </div>
        )}

        {status === 'error' && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs space-y-2">
            <AlertCircle size={24} className="mx-auto text-red-500" />
            <p className="font-semibold">{message}</p>
          </div>
        )}

        <Link to="/app/overview" className="inline-block text-xs font-semibold text-saas-accent hover:underline">
          Continue to VIASET Workspace →
        </Link>
      </div>
    </div>
  );
};
