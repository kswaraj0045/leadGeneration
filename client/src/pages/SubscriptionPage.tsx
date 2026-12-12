import React, { useState, useEffect } from 'react';
import { Check, Zap, Clock, AlertCircle, Send } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AppLayout } from '../components/layout/AppLayout';
import { PlanBadge } from '../components/common/Badge';
import { SubscriptionPlanCode } from '../types';

interface UsageOverview {
  planCode: SubscriptionPlanCode;
  planName: string;
  limits: {
    maxMonthlySearches: number;
    maxSavedCompanies: number;
    maxMonthlyExports: number;
    canExportExcel: boolean;
    canAccessAdvancedFilters: boolean;
  };
  currentMonth: {
    yearMonth: string;
    searchesUsed: number;
    exportsUsed: number;
    savedCompaniesCount: number;
  };
}

interface UpgradeRequestRecord {
  id: string;
  currentPlanCode: string;
  requestedPlanCode: string;
  notes?: string | null;
  status: string;
  createdAt: string;
}

export const SubscriptionPage: React.FC = () => {
  const { user } = useAuth();
  const [usage, setUsage] = useState<UsageOverview | null>(null);
  const [creditsInfo, setCreditsInfo] = useState<any | null>(null);
  const [upgradeRequests, setUpgradeRequests] = useState<UpgradeRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestTargetPlan, setRequestTargetPlan] = useState<'PRO' | 'ENTERPRISE' | null>(null);
  const [requestNotes, setRequestNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadSubscriptionData = async () => {
    setLoading(true);
    try {
      const [usageRes, creditsRes, reqRes] = await Promise.allSettled([
        api.get('/analytics/usage'),
        api.get('/analytics/credits'),
        api.get('/analytics/upgrade-requests'),
      ]);
      if (usageRes.status === 'fulfilled' && usageRes.value.data?.success) {
        setUsage(usageRes.value.data.data);
      }
      if (creditsRes.status === 'fulfilled' && creditsRes.value.data?.success) {
        setCreditsInfo(creditsRes.value.data.data);
      }
      if (reqRes.status === 'fulfilled' && reqRes.value.data?.success) {
        setUpgradeRequests(reqRes.value.data.data || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscriptionData();
  }, []);

  const currentPlan = usage?.planCode || user?.organization?.planCode || 'BASIC';
  const pendingRequest = upgradeRequests.find((r) => r.status === 'PENDING');

  const plans: {
    code: SubscriptionPlanCode;
    name: string;
    price: string;
    description: string;
    features: string[];
    popular?: boolean;
    current: boolean;
  }[] = [
    {
      code: 'BASIC',
      name: 'Basic Starter',
      price: 'Free',
      description: 'Ideal for small teams and early supply-chain evaluations across verified manufacturers.',
      features: [
        '50 Monthly Company Searches',
        '25 Saved Pipeline Companies',
        '5 CSV Exports / Month',
        'Standard Industry Filters',
        'Explainable Partner Matching',
      ],
      current: currentPlan === 'BASIC',
    },
    {
      code: 'PRO',
      name: 'Professional Tier',
      price: '₹499 / month',
      description: 'Purpose-built for semiconductor startups, fabless design teams, and procurement managers.',
      features: [
        '500 Monthly Company Searches',
        '200 Saved Pipeline Companies',
        '50 Full Excel & CSV Exports',
        'Advanced Capability & Certification Filters',
        'Custom Matching Weight Preferences',
        'Priority Data Updates',
      ],
      popular: true,
      current: currentPlan === 'PRO',
    },
    {
      code: 'ENTERPRISE',
      name: 'Enterprise Intelligence',
      price: '₹1,499 / month',
      description: 'Designed for tier-1 OEMs, foundries, and multi-user procurement divisions.',
      features: [
        '5,000 Monthly Searches',
        '2,000 Saved Pipeline Companies',
        '500 Full Excel & CSV Exports',
        'Multi-User Team Management',
        'Batch Data Import & Governance',
        'Dedicated Verification Support',
      ],
      current: currentPlan === 'ENTERPRISE',
    },
  ];

  const handleSubmitUpgradeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestTargetPlan) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.post('/analytics/upgrade-request', {
        requestedPlanCode: requestTargetPlan,
        notes: requestNotes,
      });
      if (res.data?.success) {
        setFeedback({ type: 'success', message: res.data.message });
        setRequestTargetPlan(null);
        setRequestNotes('');
        await loadSubscriptionData();
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || err?.message || 'Unable to submit upgrade request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const quotaRows = usage
    ? [
        {
          label: 'Monthly Searches',
          used: usage.currentMonth.searchesUsed,
          limit: usage.limits.maxMonthlySearches,
          barColor: 'bg-saas-accent',
        },
        {
          label: 'Contact Reveals (+ Bonus)',
          used: (usage.currentMonth as any).revealsUsed || 0,
          limit: ((usage.limits as any).maxMonthlyReveals || 10) + ((usage as any).bonusRevealCredits || 0),
          barColor: 'bg-teal-600',
        },
        {
          label: 'Saved Companies',
          used: usage.currentMonth.savedCompaniesCount,
          limit: usage.limits.maxSavedCompanies,
          barColor: 'bg-indigo-600',
        },
        {
          label: 'Monthly Exports',
          used: usage.currentMonth.exportsUsed,
          limit: usage.limits.maxMonthlyExports,
          barColor: 'bg-emerald-600',
        },
        {
          label: 'Team Seats',
          used: (usage.currentMonth as any).teamSeatsUsed || 1,
          limit: (usage.limits as any).maxTeamSeats || 2,
          barColor: 'bg-slate-700',
        },
      ]
    : [];

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        {/* HEADER */}
        <div className="border-b border-saas-border pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">
              Subscription & Usage
            </h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Review your organization&apos;s active entitlements, monthly quota usage, and available plan upgrades.
            </p>
          </div>
          <PlanBadge plan={currentPlan} />
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {feedback.type === 'success' ? <Check size={14} /> : <AlertCircle size={14} />}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* LIVE ORGANIZATION ENTITLEMENTS & QUOTA USAGE */}
        {!loading && usage && (
          <div className="bg-white rounded-xl border border-saas-border p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-saas-border">
              <div>
                <h2 className="text-sm font-bold text-saas-primary">
                  {user?.organization?.name || 'Organization'} — {usage.planName}
                </h2>
                <p className="text-xs text-saas-secondary">
                  Billing period: {usage.currentMonth.yearMonth} • Excel Export:{' '}
                  <strong>{usage.limits.canExportExcel ? 'Enabled' : 'Upgrade Required'}</strong> • Advanced Filters:{' '}
                  <strong>{usage.limits.canAccessAdvancedFilters ? 'Enabled' : 'Standard'}</strong>
                </p>
              </div>
              {pendingRequest && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium">
                  <Clock size={12} />
                  Pending upgrade to {pendingRequest.requestedPlanCode}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-5">
              {quotaRows.map((row) => {
                const pct = row.limit > 0 ? Math.min(100, (row.used / row.limit) * 100) : 0;
                return (
                  <div key={row.label}>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-semibold text-saas-primary">{row.label}</span>
                      <span className="font-mono text-saas-secondary">
                        {row.used} / {row.limit}
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div className={`${row.barColor} h-2 rounded-full`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CREDIT LEDGER HISTORY */}
        {!loading && creditsInfo?.ledger && creditsInfo.ledger.length > 0 && (
          <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
            <div className="px-5 py-3 border-b border-saas-border bg-saas-bg flex items-center justify-between">
              <h3 className="text-xs font-bold text-saas-primary uppercase tracking-wider">
                Credit Metering &amp; Ledger Activity
              </h3>
              <span className="text-[11px] font-mono text-saas-secondary">
                Bonus Credits Balance: {creditsInfo.entitlements?.reveals?.bonusCredits || 0}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-saas-border text-xs">
                <thead className="bg-slate-50 text-saas-secondary">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Reason</th>
                    <th className="px-4 py-2.5 text-left">Notes</th>
                    <th className="px-4 py-2.5 text-right">Delta</th>
                    <th className="px-4 py-2.5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-saas-border">
                  {creditsInfo.ledger.slice(0, 10).map((entry: any) => (
                    <tr key={entry.id}>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-saas-primary">{entry.reason}</td>
                      <td className="px-4 py-2.5 text-saas-secondary">{entry.notes || '—'}</td>
                      <td className={`px-4 py-2.5 text-right font-mono font-bold ${entry.delta > 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
                        {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-400 font-mono text-[11px]">
                        {new Date(entry.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3 TIERS GRID */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((p) => (
            <div
              key={p.code}
              className={`rounded-2xl p-6 transition-all flex flex-col justify-between ${
                p.popular
                  ? 'bg-white border-2 border-saas-accent shadow-md relative'
                  : 'bg-white border border-saas-border shadow-xs'
              }`}
            >
              {p.popular && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-saas-accent text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                  Recommended for Sourcing Teams
                </span>
              )}

              <div>
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-saas-primary">{p.name}</h3>
                    <p className="text-xs text-saas-secondary mt-1">{p.description}</p>
                  </div>
                  {p.current && <PlanBadge plan={p.code} />}
                </div>

                <div className="mb-6 pb-6 border-b border-saas-border">
                  <span className="text-3xl font-extrabold text-saas-primary">{p.price}</span>
                  {p.code !== 'BASIC' && <span className="text-xs text-saas-secondary font-mono"> / billed monthly</span>}
                </div>

                <div className="space-y-3 mb-8">
                  <p className="text-[10px] uppercase font-bold tracking-wider text-saas-secondary">
                    Included Plan Entitlements:
                  </p>
                  {p.features.map((feat, i) => (
                    <div key={i} className="flex items-start gap-2 text-xs text-saas-primary">
                      <Check size={14} className="text-saas-accent shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                {p.current ? (
                  <button
                    disabled
                    className="w-full py-2.5 rounded-xl bg-slate-100 text-slate-500 font-semibold text-xs border border-slate-200 cursor-not-allowed"
                  >
                    Active Organization Plan
                  </button>
                ) : p.code === 'BASIC' ? (
                  <button
                    disabled
                    className="w-full py-2.5 rounded-xl bg-slate-50 text-slate-400 font-semibold text-xs border border-slate-200 cursor-not-allowed"
                  >
                    Included Base Tier
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!!pendingRequest}
                    onClick={() => setRequestTargetPlan(p.code as 'PRO' | 'ENTERPRISE')}
                    className={`w-full py-2.5 rounded-xl font-semibold text-xs transition-colors shadow-xs cursor-pointer disabled:opacity-50 ${
                      p.popular
                        ? 'bg-saas-accent hover:bg-teal-700 text-white'
                        : 'bg-saas-primary hover:bg-slate-800 text-white'
                    }`}
                  >
                    {pendingRequest
                      ? `Pending Request (${pendingRequest.requestedPlanCode})`
                      : p.code === 'ENTERPRISE'
                      ? 'Contact Sales / Request Upgrade'
                      : `Request Upgrade to ${p.name}`}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* REQUEST UPGRADE MODAL */}
        {requestTargetPlan && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-saas-border max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-2">
                <Zap size={18} className="text-saas-accent" />
                <h3 className="text-base font-bold text-saas-primary">
                  Request Plan Upgrade to {requestTargetPlan}
                </h3>
              </div>
              <p className="text-xs text-saas-secondary">
                Submit an upgrade request for <strong>{user?.organization?.name}</strong>. A platform administrator will review and activate your upgraded entitlements.
              </p>

              <form onSubmit={handleSubmitUpgradeRequest} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-saas-primary mb-1">
                    Notes for Account Team (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={requestNotes}
                    onChange={(e) => setRequestNotes(e.target.value)}
                    placeholder="Expected monthly search volume, team size, or procurement timeline..."
                    className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setRequestTargetPlan(null)}
                    className="px-3 py-1.5 rounded-lg border border-saas-border text-xs text-saas-secondary hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Send size={13} />
                    <span>{submitting ? 'Submitting...' : 'Submit Upgrade Request'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};
