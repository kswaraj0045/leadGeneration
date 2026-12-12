import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ShieldCheck,
  Globe,
  Layers,
  RefreshCw,
  Building2,
  AlertCircle,
} from 'lucide-react';
import api from '../services/api';
import { AppLayout } from '../components/layout/AppLayout';
import { PlanBadge } from '../components/common/Badge';

const COLORS = ['#0F8B8D', '#0284c7', '#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981'];

export const AnalyticsPage: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [usage, setUsage] = useState<any | null>(null);
  const [roi, setRoi] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [overviewRes, usageRes, roiRes] = await Promise.allSettled([
      api.get('/analytics/overview'),
      api.get('/analytics/usage'),
      api.get('/analytics/roi'),
    ]);

    if (overviewRes.status === 'fulfilled' && overviewRes.value.data?.success) {
      setData(overviewRes.value.data.data);
    } else {
      const reason = overviewRes.status === 'rejected' ? overviewRes.reason?.message : 'Failed to load analytics data.';
      setError(reason || 'Failed to load analytics data.');
    }

    if (usageRes.status === 'fulfilled' && usageRes.value.data?.success) {
      setUsage(usageRes.value.data.data);
    }
    if (roiRes.status === 'fulfilled' && roiRes.value.data?.success) {
      setRoi(roiRes.value.data.data);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const kpis = data?.kpis || {
    totalCompanies: 0,
    verifiedCompanies: 0,
    claimedCompanies: 0,
    verificationRate: 0,
  };
  const categoryData = (data?.categoryDistribution || []).map((c: any) => ({
    name: (c.industry || 'Other').replace('Semiconductor ', '').replace('Electronics ', ''),
    count: c.companyCount ?? 0,
  }));
  const countryData = data?.countryDistribution || [];

  const normalizedUsage = usage
    ? {
      plan: usage.planCode || usage.plan || 'BASIC',
      metrics: [
        {
          label: 'Monthly Searches',
          used: usage.currentMonth?.searchesUsed ?? usage.searches?.used ?? 0,
          limit: usage.limits?.maxMonthlySearches ?? usage.searches?.limit ?? 50,
          barColor: 'bg-saas-accent',
        },
        {
          label: 'Saved Companies',
          used: usage.currentMonth?.savedCompaniesCount ?? usage.savedCompanies?.used ?? 0,
          limit: usage.limits?.maxSavedCompanies ?? usage.savedCompanies?.limit ?? 25,
          barColor: 'bg-indigo-600',
        },
        {
          label: 'Data Exports',
          used: usage.currentMonth?.exportsUsed ?? usage.exports?.used ?? 0,
          limit: usage.limits?.maxMonthlyExports ?? usage.exports?.limit ?? 5,
          barColor: 'bg-emerald-600',
        },
      ],
    }
    : null;

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-saas-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">
              Analytics
            </h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Company distribution, industry breakdown, and geographic coverage across the platform.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center shadow-xs">
            <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Loading platform analytics...</p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-red-200 p-10 text-center max-w-lg mx-auto shadow-xs space-y-3">
            <AlertCircle size={28} className="text-red-500 mx-auto" />
            <h2 className="text-sm font-bold text-saas-primary">Unable to load analytics</h2>
            <p className="text-xs text-saas-secondary">{error}</p>
            <button
              type="button"
              onClick={loadAnalytics}
              className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* METRICS ROW */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
                <div className="flex items-center justify-between text-saas-secondary mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Companies</span>
                  <Building2 size={16} className="text-saas-accent" />
                </div>
                <div className="text-2xl font-bold text-saas-primary font-mono">{kpis.totalCompanies}</div>
                <div className="text-[11px] text-emerald-600 font-medium mt-0.5">Indexed company profiles</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
                <div className="flex items-center justify-between text-saas-secondary mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Verified Companies</span>
                  <ShieldCheck size={16} className="text-emerald-600" />
                </div>
                <div className="text-2xl font-bold text-saas-primary font-mono">{kpis.verifiedCompanies}</div>
                <div className="text-[11px] text-saas-secondary mt-0.5">
                  {kpis.verificationRate}% verified rate
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
                <div className="flex items-center justify-between text-saas-secondary mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Active Locations</span>
                  <Globe size={16} className="text-blue-600" />
                </div>
                <div className="text-2xl font-bold text-saas-primary font-mono">{countryData.length}</div>
                <div className="text-[11px] text-saas-secondary mt-0.5">Global manufacturing hubs</div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
                <div className="flex items-center justify-between text-saas-secondary mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Industries Covered</span>
                  <Layers size={16} className="text-indigo-600" />
                </div>
                <div className="text-2xl font-bold text-saas-primary font-mono">{categoryData.length}</div>
                <div className="text-[11px] text-saas-secondary mt-0.5">Supply chain categories</div>
              </div>
            </div>

            {/* 2 CHARTS ROW */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* CATEGORY DISTRIBUTION */}
              <div className="bg-white p-6 rounded-xl border border-saas-border shadow-xs">
                <h2 className="text-xs font-bold text-saas-primary uppercase tracking-wide mb-1">
                  Companies by Industry
                </h2>
                <p className="text-xs text-saas-secondary mb-4">
                  Distribution of companies across semiconductor and electronics categories
                </p>

                {categoryData.length > 0 ? (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={120} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#172033',
                            borderColor: '#334155',
                            borderRadius: '8px',
                            color: '#fff',
                            fontSize: '11px',
                          }}
                        />
                        <Bar dataKey="count" fill="#0F8B8D" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-64 flex items-center justify-center text-xs text-saas-secondary">
                    No industry distribution data available.
                  </div>
                )}
              </div>

              {/* GEOGRAPHIC CORRIDOR CONCENTRATION */}
              <div className="bg-white p-6 rounded-xl border border-saas-border shadow-xs">
                <h2 className="text-xs font-bold text-saas-primary uppercase tracking-wide mb-1">
                  Geographic Distribution
                </h2>
                <p className="text-xs text-saas-secondary mb-4">
                  Breakdown of companies by country
                </p>

                {countryData.length > 0 ? (
                  <div className="h-64 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={countryData}
                          dataKey="count"
                          nameKey="country"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label={(entry) => `${entry.country} (${entry.count})`}
                        >
                          {countryData.map((_: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#172033',
                            borderColor: '#334155',
                            borderRadius: '8px',
                            color: '#fff',
                            fontSize: '11px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-64 flex items-center justify-center text-xs text-saas-secondary">
                    No geographic distribution data available.
                  </div>
                )}
              </div>
            </div>

            {/* SUBSCRIPTION & USAGE QUOTAS WIDGET */}
            {normalizedUsage && (
              <div className="bg-white p-6 rounded-xl border border-saas-border shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-saas-border">
                  <div>
                    <h2 className="text-xs font-bold text-saas-primary uppercase tracking-wide">
                      Account Plan & Monthly Usage
                    </h2>
                    <p className="text-xs text-saas-secondary">
                      Current monthly searches, exports, and saved company limits
                    </p>
                  </div>
                  <PlanBadge plan={normalizedUsage.plan} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
                  {normalizedUsage.metrics.map((metric) => {
                    const percent = metric.limit > 0 ? Math.min(100, (metric.used / metric.limit) * 100) : 0;
                    return (
                      <div key={metric.label}>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="font-semibold text-saas-primary">{metric.label}</span>
                          <span className="font-mono text-saas-secondary">
                            {metric.used} / {metric.limit}
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 rounded-full h-2">
                          <div
                            className={`${metric.barColor} h-2 rounded-full`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* OUTREACH & PIPELINE ROI FUNNEL */}
            {roi && (
              <div className="space-y-6">
                <div className="bg-white p-6 rounded-xl border border-saas-border shadow-xs space-y-4">
                  <div className="border-b border-saas-border pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xs font-bold text-saas-primary uppercase tracking-wide">
                        Outreach &amp; Pipeline ROI Funnel
                      </h2>
                      <p className="text-xs text-saas-secondary">
                        Organization conversion funnel, sequence engagement, and credit efficiency
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs font-mono">
                      <span className="px-2.5 py-1 rounded bg-teal-50 text-teal-800 border border-teal-200">
                        Reply Rate: {roi.sequenceEngagement.replyRatePct}%
                      </span>
                      <span className="px-2.5 py-1 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                        Open Rate: {roi.sequenceEngagement.openRatePct}%
                      </span>
                      <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200">
                        Reveals: {roi.creditsEfficiency.totalReveals} (Refunded: {roi.creditsEfficiency.refundedReveals})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                    {roi.pipelineFunnel.map((st: any) => (
                      <div key={st.stage} className="p-3 rounded-lg bg-saas-bg border border-saas-border text-center">
                        <div className="text-lg font-bold font-mono text-saas-primary">{st.count}</div>
                        <div className="text-[10px] font-mono text-saas-secondary truncate">{st.stage}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {roi.teamBreakdown?.length > 0 && (
                  <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
                    <div className="px-5 py-3 border-b border-saas-border bg-saas-bg text-xs font-bold text-saas-primary uppercase tracking-wider">
                      Team Activity &amp; Conversion Breakdown
                    </div>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-saas-border text-xs">
                        <thead className="bg-slate-50 text-saas-secondary">
                          <tr>
                            <th className="px-4 py-2.5 text-left">Team Member</th>
                            <th className="px-4 py-2.5 text-left">Role</th>
                            <th className="px-4 py-2.5 text-right">Reveals</th>
                            <th className="px-4 py-2.5 text-right">Saved Leads</th>
                            <th className="px-4 py-2.5 text-right">Notes Logged</th>
                            <th className="px-4 py-2.5 text-right">CRM Pushes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-saas-border">
                          {roi.teamBreakdown.map((tm: any) => (
                            <tr key={tm.userId}>
                              <td className="px-4 py-2.5 font-semibold text-saas-primary">{tm.fullName}</td>
                              <td className="px-4 py-2.5 font-mono text-[11px] text-saas-secondary">{tm.role}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{tm.reveals}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{tm.saves}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{tm.notes}</td>
                              <td className="px-4 py-2.5 text-right font-mono">{tm.crmPushes}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>

        )}
      </div>
    </AppLayout>
  );
};
