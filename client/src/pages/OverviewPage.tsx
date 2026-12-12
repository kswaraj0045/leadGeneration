import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Sparkles,
  Bookmark,
  Building2,
  Cpu,
  Layers,
  Globe2,
  ArrowRight,
  ChevronRight,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import api from '../services/api';
import { Company } from '../types';
import { CompanyDetailModal } from '../components/company/CompanyDetailModal';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();

  const [analytics, setAnalytics] = useState<any>(null);
  const [recentCompanies, setRecentCompanies] = useState<Company[]>([]);
  const [hotLeads, setHotLeads] = useState<{
    watchedAccounts: any[];
    hotSignals: any[];
    recentOpenRfqs: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewRes, companiesRes, hotRes] = await Promise.allSettled([
        api.get('/analytics/overview'),
        api.get('/companies', { params: { limit: 6 } }),
        api.get('/companies/watchlist/hot-leads'),
      ]);

      if (overviewRes.status === 'fulfilled' && overviewRes.value?.data?.success) {
        setAnalytics(overviewRes.value.data.data);
      } else {
        throw new Error('Unable to load dashboard metrics from the database.');
      }
      if (companiesRes.status === 'fulfilled' && companiesRes.value?.data?.success) {
        setRecentCompanies(companiesRes.value.data.data || []);
      }
      if (hotRes.status === 'fulfilled' && hotRes.value?.data?.success) {
        setHotLeads(hotRes.value.data.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard metrics from the database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/app/discovery?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const totalCompanies = analytics?.kpis?.totalCompanies ?? 0;
  const industriesCount = analytics?.kpis?.industriesCount ?? analytics?.categoryDistribution?.length ?? 0;
  const activeLocationsCount = analytics?.kpis?.countriesCount ?? analytics?.countryDistribution?.length ?? 0;
  const categoryDistribution: any[] = analytics?.categoryDistribution || [];

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        {/* HEADER */}
        <div className="border-b border-saas-border pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-saas-primary">Overview</h1>
          <p className="text-xs text-saas-secondary mt-0.5">
            Semiconductor and electronics company intelligence.
          </p>
        </div>

        {/* SEARCH AND PRIMARY ACTIONS BAR */}
        <div className="bg-white rounded-xl border border-saas-border p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
          <form onSubmit={handleSearch} className="relative flex-1 w-full">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-saas-secondary pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search companies, products, services or locations..."
              className="w-full pl-10 pr-4 py-2 bg-saas-bg border border-saas-border rounded-lg text-xs text-saas-primary placeholder:text-slate-400 focus:outline-none focus:border-saas-accent focus:bg-white transition-all"
            />
          </form>

          <div className="flex items-center gap-2.5 w-full md:w-auto shrink-0">
            <button
              type="button"
              onClick={() => navigate('/app/discovery')}
              className="flex-1 md:flex-initial px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Search size={14} />
              <span>Discover Companies</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/app/matching')}
              className="flex-1 md:flex-initial px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-saas-primary border border-saas-border text-xs font-semibold shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles size={14} className="text-saas-accent" />
              <span>Find Business Partners</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center shadow-xs">
            <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Loading overview intelligence...</p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-red-200 p-8 text-center max-w-lg mx-auto shadow-xs space-y-3">
            <AlertCircle size={26} className="text-red-500 mx-auto" />
            <h2 className="text-sm font-bold text-saas-primary">Failed to Load Overview</h2>
            <p className="text-xs text-saas-secondary">{error}</p>
            <button
              type="button"
              onClick={fetchData}
              className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* THREE COMPACT BUSINESS METRICS */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
                <div className="flex items-center justify-between text-saas-secondary mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total Companies
                  </span>
                  <Building2 size={16} className="text-saas-accent" />
                </div>
                <div className="text-2xl font-bold text-saas-primary font-mono">{totalCompanies}</div>
                <p className="text-[11px] text-saas-secondary mt-0.5">Indexed industry profiles</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
                <div className="flex items-center justify-between text-saas-secondary mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Industries Covered
                  </span>
                  <Layers size={16} className="text-indigo-600" />
                </div>
                <div className="text-2xl font-bold text-saas-primary font-mono">{industriesCount}</div>
                <p className="text-[11px] text-saas-secondary mt-0.5">Across semiconductor and EMS</p>
              </div>

              <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
                <div className="flex items-center justify-between text-saas-secondary mb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Active Locations
                  </span>
                  <Globe2 size={16} className="text-emerald-600" />
                </div>
                <div className="text-2xl font-bold text-saas-primary font-mono">{activeLocationsCount}</div>
                <p className="text-[11px] text-saas-secondary mt-0.5">Global manufacturing hubs</p>
              </div>
            </div>

            {/* MAIN DASHBOARD CONTENT GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* RECENTLY ADDED COMPANIES TABLE (2 COLUMNS) */}
              <div className="lg:col-span-2 space-y-3">
                <div className="bg-white rounded-xl border border-saas-border shadow-xs overflow-hidden">
                  <div className="p-4 border-b border-saas-border flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-bold text-saas-primary">Recently Added Companies</h2>
                      <p className="text-xs text-saas-secondary mt-0.5">
                        Newly indexed manufacturers, design houses, and assembly providers.
                      </p>
                    </div>
                    <Link
                      to="/app/discovery"
                      className="text-xs font-semibold text-saas-accent hover:underline flex items-center gap-1"
                    >
                      View All <ArrowRight size={13} />
                    </Link>
                  </div>

                  {recentCompanies.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-saas-bg text-saas-secondary font-semibold border-b border-saas-border">
                          <tr>
                            <th className="py-2.5 px-4">Company</th>
                            <th className="py-2.5 px-4">Industry</th>
                            <th className="py-2.5 px-4">Location</th>
                            <th className="py-2.5 px-4">Main Services</th>
                            <th className="py-2.5 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-saas-border">
                          {recentCompanies.map((c) => (
                            <tr
                              key={c.id}
                              onClick={() => setSelectedCompany(c)}
                              className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 font-semibold text-saas-primary">
                                <div className="hover:text-saas-accent transition-colors font-semibold">
                                  {c.name}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-saas-secondary">
                                <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-mono border border-slate-200">
                                  {c.category?.name || c.companyType}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-saas-secondary">
                                {c.hqCity}, {c.hqCountry}
                              </td>
                              <td className="py-3 px-4">
                                {c.capabilities?.[0] ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-teal-800 bg-teal-50 px-2 py-0.5 rounded font-mono border border-teal-200/60 max-w-[150px] truncate">
                                    <Cpu size={10} className="text-teal-600 shrink-0" />
                                    <span className="truncate">{c.capabilities[0].name}</span>
                                  </span>
                                ) : (
                                  <span className="text-slate-400 font-mono text-[11px]">—</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedCompany(c);
                                  }}
                                  className="text-xs text-saas-accent hover:underline font-semibold cursor-pointer"
                                >
                                  View Profile
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="p-8 text-center text-xs text-saas-secondary">
                      No company profiles stored yet.
                    </div>
                  )}
                </div>

                {/* HOT LEADS TODAY & WATCHLIST FEED */}
                {hotLeads && (
                  <div className="bg-white rounded-xl border border-saas-border shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-saas-border flex items-center justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-saas-primary">Hot Leads Today &amp; Watchlist Alerts</h2>
                        <p className="text-xs text-saas-secondary mt-0.5">
                          High-strength buying signals, active RFQs, and followed accounts.
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-saas-accent bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                        {hotLeads.watchedAccounts.length} Watched
                      </span>
                    </div>
                    <div className="divide-y divide-saas-border text-xs">
                      {hotLeads.hotSignals.slice(0, 4).map((sig: any) => (
                        <div
                          key={sig.id}
                          onClick={() => sig.company && setSelectedCompany(sig.company)}
                          className="p-3.5 hover:bg-slate-50 cursor-pointer flex items-start justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-saas-primary">{sig.company?.name}</span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px]">
                                {sig.signalType}
                              </span>
                              {sig.isWatchedAccount && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">
                                  WATCHING
                                </span>
                              )}
                            </div>
                            <div className="text-saas-secondary mt-0.5">{sig.title}</div>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-teal-700 shrink-0">
                            Score {sig.strengthScore}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: INDUSTRY DISTRIBUTION & SAVED SHORTCUT */}
              <div className="space-y-6">
                {/* COMPACT INDUSTRY DISTRIBUTION */}
                <div className="bg-white rounded-xl border border-saas-border p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-sm font-bold text-saas-primary">Industry Distribution</h2>
                    <Link
                      to="/app/industries"
                      className="text-xs font-semibold text-saas-accent hover:underline"
                    >
                      Explorer
                    </Link>
                  </div>
                  <p className="text-xs text-saas-secondary mb-3">
                    Distribution of companies across industry categories.
                  </p>

                  {categoryDistribution.length > 0 ? (
                    <div className="space-y-2">
                      {categoryDistribution.slice(0, 6).map((cat: any) => {
                        const count = cat.companyCount || cat.count || 0;
                        const percent = totalCompanies > 0 ? Math.round((count / totalCompanies) * 100) : 0;
                        const categoryName = cat.industry || cat.name;

                        return (
                          <Link
                            key={categoryName}
                            to={`/app/database`}
                            className="group block p-2 rounded-lg border border-saas-border hover:bg-slate-50 transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-semibold text-saas-primary group-hover:text-saas-accent transition-colors truncate max-w-[180px]">
                                {categoryName}
                              </span>
                              <span className="font-mono text-slate-500 text-[11px]">
                                {count} ({percent}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-saas-accent rounded-full"
                                style={{ width: `${Math.max(percent, count > 0 ? 8 : 0)}%` }}
                              />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-saas-secondary italic">No industry data available.</p>
                  )}
                </div>

                {/* SAVED WORKSPACE SHORTCUT */}
                <div className="bg-white rounded-xl border border-saas-border p-4 shadow-xs">
                  <div className="flex items-center gap-2 mb-1.5 text-saas-primary">
                    <Bookmark size={15} className="text-saas-accent" />
                    <h3 className="text-sm font-bold">Saved Companies</h3>
                  </div>
                  <p className="text-xs text-saas-secondary leading-relaxed mb-3">
                    Manage and track companies your business is evaluating, contacting, or partnering with.
                  </p>
                  <Link
                    to="/app/workspace"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-saas-accent hover:underline"
                  >
                    <span>Open Saved Companies</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* COMPANY DETAIL MODAL */}
      {selectedCompany && (
        <CompanyDetailModal
          company={selectedCompany}
          onClose={() => setSelectedCompany(null)}
        />
      )}
    </AppLayout>
  );
};
