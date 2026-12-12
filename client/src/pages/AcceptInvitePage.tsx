import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Cpu, ArrowRight, RefreshCw } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const token = searchParams.get('token') || '';

  const [inviteInfo, setInviteInfo] = useState<{
    email: string;
    role: string;
    organizationName: string;
    invitedByName: string;
    accountExists: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError('Missing invitation token in URL.');
      setLoading(false);
      return;
    }

    api
      .get(`/org/invites/verify/${token}`)
      .then((res) => {
        if (res.data?.success) setInviteInfo(res.data.data);
      })
      .catch((err: any) => {
        setError(err.message || 'Invitation is invalid or has expired.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload: any = { token };
      if (!inviteInfo?.accountExists) {
        payload.fullName = fullName;
        payload.password = password;
      }
      const res = await api.post('/org/invites/accept', payload);
      if (res.data?.success) {
        if (res.data.data?.token) {
          localStorage.setItem('viaset_token', res.data.data.token);
        }
        await refreshProfile();
        navigate('/app/overview');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to accept organization invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-saas-border rounded-2xl p-8 shadow-xs space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-saas-primary text-white flex items-center justify-center">
            <Cpu size={16} />
          </div>
          <span className="text-base font-bold text-saas-primary tracking-tight">VIASET Workspace Invite</span>
        </div>

        {loading ? (
          <div className="py-8 text-center">
            <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Verifying invitation token...</p>
          </div>
        ) : error ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <Link to="/login" className="block text-center text-xs font-semibold text-saas-accent hover:underline">
              Return to Sign In
            </Link>
          </div>
        ) : inviteInfo ? (
          <form onSubmit={handleAccept} className="space-y-4">
            <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-1">
              <div className="flex items-center gap-1.5 text-teal-800 text-xs font-bold">
                <CheckCircle2 size={14} />
                Invitation Validated
              </div>
              <p className="text-xs text-teal-900">
                <strong>{inviteInfo.invitedByName}</strong> invited <strong>{inviteInfo.email}</strong> to join{' '}
                <strong>{inviteInfo.organizationName}</strong> as <span className="font-mono">{inviteInfo.role}</span>.
              </p>
            </div>

            {!inviteInfo.accountExists && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-saas-primary mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-saas-primary mb-1">Set Password (min 8 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Joining Workspace...' : `Join ${inviteInfo.organizationName}`}
              <ArrowRight size={14} />
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
};
