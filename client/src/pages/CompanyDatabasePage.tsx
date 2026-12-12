import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Database,
  MapPin,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  X,
  ArrowUpDown,
} from 'lucide-react';
import api from '../services/api';
import { Company } from '../types';
import { AppLayout } from '../components/layout/AppLayout';
import { VerificationBadge } from '../components/common/Badge';
import { CompanyDetailModal } from '../components/company/CompanyDetailModal';

interface DatabaseFacets {
  totalCompanies: number;
  industries: { id: string; name: string; slug: string }[];
  locations: { country: string; count: number }[];
  services: string[];
  products: string[];
  certifications: string[];
}

type SortOption = 'recent' | 'name_asc' | 'name_desc';

const renderBadgePreview = (
  items: { id: string; name: string }[] | undefined,
  badgeClassName: string
) => {
  if (!items || items.length === 0) {
    return <span className="text-slate-400 text-[11px]">—</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1 max-w-[200px]">
      {items.slice(0, 2).map((item) => (
        <span
          key={item.id}
          title={item.name}
          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border truncate max-w-[140px] ${badgeClassName}`}
        >
          {item.name}
        </span>
      ))}
      {items.length > 2 && (
        <span className="text-[10px] text-saas-secondary font-mono">+{items.length - 2}</span>
      )}
    </div>
  );
};

export const CompanyDatabasePage: React.FC = () => {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [facets, setFacets] = useState<DatabaseFacets | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Query state
  const [nameInput, setNameInput] = useState('');
  const [appliedName, setAppliedName] = useState('');
  const [industry, setIndustry] = useState('all');
  const [country, setCountry] = useState('all');
  const [service, setService] = useState('all');
  const [product, setProduct] = useState('all');
  const [certification, setCertification] = useState('all');
  const [sortOption, setSortOption] = useState<SortOption>('recent');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Profile modal state
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [loadingProfileId, setLoadingProfileId] = useState<string | null>(null);

  useEffect(() => {
    api
      .get('/companies/facets')
      .then((res) => {
        if (res.data?.success) {
          setFacets(res.data.data);
        }
      })
      .catch((err) => {
        console.error('Failed to load database facets:', err);
      });
  }, []);

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sortConfig: Record<SortOption, { sortBy: string; sortOrder: 'asc' | 'desc' }> = {
        recent: { sortBy: 'createdAt', sortOrder: 'desc' },
        name_asc: { sortBy: 'name', sortOrder: 'asc' },
        name_desc: { sortBy: 'name', sortOrder: 'desc' },
      };

      const params: Record<string, any> = {
        page,
        limit,
        ...sortConfig[sortOption],
      };

      if (appliedName.trim()) params.name = appliedName.trim();
      if (industry !== 'all') params.industry = industry;
      if (country !== 'all') params.country = country;
      if (service !== 'all') params.service = service;
      if (product !== 'all') params.product = product;
      if (certification !== 'all') params.certification = certification;

      const res = await api.get('/companies', { params });
      if (res.data?.success) {
        setCompanies(res.data.data || []);
        setTotalPages(Math.max(1, res.data.meta?.totalPages || 1));
        setTotalCount(res.data.meta?.total ?? 0);
      } else {
        setError('Unable to load company records from the database.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load company database.');
      setCompanies([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortOption, appliedName, industry, country, service, product, certification]);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedName(nameInput);
  };

  const handleOpenProfile = async (rowCompany: Company) => {
    setLoadingProfileId(rowCompany.id);
    try {
      const res = await api.get(`/companies/${rowCompany.id}`);
      if (res.data?.success && res.data.data) {
        setSelectedCompany(res.data.data);
      } else {
        setSelectedCompany(rowCompany);
      }
    } catch {
      setSelectedCompany(rowCompany);
    } finally {
      setLoadingProfileId(null);
    }
  };

  const clearFilters = () => {
    setNameInput('');
    setAppliedName('');
    setIndustry('all');
    setCountry('all');
    setService('all');
    setProduct('all');
    setCertification('all');
    setSortOption('recent');
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(appliedName.trim()) ||
    industry !== 'all' ||
    country !== 'all' ||
    service !== 'all' ||
    product !== 'all' ||
    certification !== 'all';

  const totalStoredCompanies = facets?.totalCompanies ?? totalCount;
  const startRecord = totalCount === 0 ? 0 : (page - 1) * limit + 1;
  const endRecord = Math.min(page * limit, totalCount);

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-5 max-w-7xl mx-auto">
        {/* HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-saas-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">
              Company Database
            </h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Complete directory of semiconductor and electronics companies stored in VIASET.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-saas-border text-xs shadow-xs shrink-0 self-start sm:self-auto">
            <Database size={14} className="text-saas-accent" />
            <span className="font-semibold text-saas-primary font-mono">{totalStoredCompanies}</span>
            <span className="text-saas-secondary">Total Companies in Database</span>
          </div>
        </div>

        {/* SEARCH, FILTERS & SORTING */}
        <div className="bg-white rounded-xl border border-saas-border p-4 shadow-xs space-y-3">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-saas-secondary pointer-events-none"
              />
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Search by company name..."
                className="w-full pl-9 pr-3 py-2 bg-saas-bg border border-saas-border rounded-lg text-xs text-saas-primary placeholder:text-slate-400 focus:outline-none focus:border-saas-accent focus:bg-white transition-colors"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex items-center">
                <ArrowUpDown size={13} className="absolute left-2.5 text-saas-secondary pointer-events-none" />
                <select
                  aria-label="Sort companies"
                  value={sortOption}
                  onChange={(e) => {
                    setSortOption(e.target.value as SortOption);
                    setPage(1);
                  }}
                  className="pl-8 pr-3 py-2 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                >
                  <option value="recent">Sort: Recently Added</option>
                  <option value="name_asc">Sort: Company Name (A–Z)</option>
                  <option value="name_desc">Sort: Company Name (Z–A)</option>
                </select>
              </div>

              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                Search
              </button>
            </div>
          </form>

          {/* BACKEND-DRIVEN FILTER CONTROLS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-2 border-t border-saas-border">
            <select
              aria-label="Filter by industry"
              value={industry}
              onChange={(e) => {
                setIndustry(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
            >
              <option value="all">All Industries</option>
              {facets?.industries.map((ind) => (
                <option key={ind.id} value={ind.slug}>
                  {ind.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by location"
              value={country}
              onChange={(e) => {
                setCountry(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
            >
              <option value="all">All Locations</option>
              {facets?.locations.map((loc) => (
                <option key={loc.country} value={loc.country}>
                  {loc.country} ({loc.count})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by service"
              value={service}
              onChange={(e) => {
                setService(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
            >
              <option value="all">All Services</option>
              {facets?.services.map((svc) => (
                <option key={svc} value={svc}>
                  {svc}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by product or component"
              value={product}
              onChange={(e) => {
                setProduct(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
            >
              <option value="all">All Products & Components</option>
              {facets?.products.map((prod) => (
                <option key={prod} value={prod}>
                  {prod}
                </option>
              ))}
            </select>

            {facets && facets.certifications.length > 0 && (
              <select
                aria-label="Filter by certification"
                value={certification}
                onChange={(e) => {
                  setCertification(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              >
                <option value="all">All Certifications</option>
                {facets.certifications.map((cert) => (
                  <option key={cert} value={cert}>
                    {cert}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* ACTIVE FILTER SUMMARY */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <span className="text-saas-secondary">
              {hasActiveFilters ? (
                <>
                  Matching records: <strong className="text-saas-primary font-mono">{totalCount}</strong>
                </>
              ) : (
                <>
                  Showing <strong className="text-saas-primary font-mono">{startRecord}–{endRecord}</strong> of{' '}
                  <strong className="text-saas-primary font-mono">{totalCount}</strong> records
                </>
              )}
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs text-red-600 hover:bg-red-50 border border-red-200 font-medium transition-colors cursor-pointer"
              >
                <X size={12} />
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>

        {/* STATES: LOADING / ERROR / TABLE / EMPTY */}
        {loading ? (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center shadow-xs">
            <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Loading companies from database...</p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-red-200 p-10 text-center max-w-lg mx-auto shadow-xs space-y-3">
            <AlertCircle size={28} className="text-red-500 mx-auto" />
            <h3 className="text-sm font-bold text-saas-primary">Unable to load companies</h3>
            <p className="text-xs text-saas-secondary">{error}</p>
            <button
              type="button"
              onClick={fetchCompanies}
              className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : companies.length > 0 ? (
          <div className="bg-white rounded-xl border border-saas-border shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-saas-bg text-saas-secondary font-semibold border-b border-saas-border">
                  <tr>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Industry</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Services</th>
                    <th className="px-4 py-3">Products / Components</th>
                    <th className="px-4 py-3">Data Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-saas-border">
                  {companies.map((c) => {
                    const isOpening = loadingProfileId === c.id;
                    const industryLabel = c.category?.industry?.name || c.category?.name || '—';
                    const subCategoryLabel =
                      c.category?.industry?.name && c.category?.name ? c.category.name : null;

                    return (
                      <tr
                        key={c.id}
                        onClick={() => handleOpenProfile(c)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 align-top">
                          <div className="font-semibold text-saas-primary hover:text-saas-accent transition-colors flex items-center gap-1.5">
                            <span>{c.name}</span>
                            {isOpening && <RefreshCw size={11} className="animate-spin text-saas-accent" />}
                          </div>
                          <div className="text-[11px] text-saas-secondary mt-0.5">{c.companyType}</div>
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="text-xs font-medium text-saas-primary">{industryLabel}</div>
                          {subCategoryLabel && (
                            <div className="text-[11px] text-saas-secondary mt-0.5">{subCategoryLabel}</div>
                          )}
                        </td>

                        <td className="px-4 py-3 align-top text-saas-secondary whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} className="text-slate-400 shrink-0" />
                            <span>
                              {c.hqCity}, {c.hqCountry}
                            </span>
                          </span>
                        </td>

                        <td className="px-4 py-3 align-top">
                          {renderBadgePreview(
                            c.services,
                            'bg-teal-50 text-teal-800 border-teal-200/70'
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          {renderBadgePreview(
                            c.products,
                            'bg-slate-100 text-slate-700 border-slate-200'
                          )}
                        </td>

                        <td className="px-4 py-3 align-top">
                          <div className="space-y-1">
                            <VerificationBadge status={c.verificationStatus} size="sm" />
                            {c.dataSource && (
                              <div
                                className="text-[10px] text-saas-secondary truncate max-w-[150px]"
                                title={c.dataSource}
                              >
                                {c.dataSource}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* SERVER-SIDE PAGINATION FOOTER */}
            <div className="px-4 py-3 border-t border-saas-border bg-saas-bg/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 text-saas-secondary">
                <span>
                  Showing <strong className="text-saas-primary">{startRecord}–{endRecord}</strong> of{' '}
                  <strong className="text-saas-primary">{totalCount}</strong> companies
                </span>
                <select
                  aria-label="Rows per page"
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2 py-1 bg-white border border-saas-border rounded text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                >
                  <option value={10}>10 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-saas-border bg-white hover:bg-slate-50 text-saas-primary disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>
                <span className="px-2.5 font-mono text-saas-secondary">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-saas-border bg-white hover:bg-slate-50 text-saas-primary disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center max-w-lg mx-auto shadow-xs">
            <Database size={32} className="text-slate-400 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-saas-primary">No Matching Companies Found</h3>
            <p className="text-xs text-saas-secondary mt-1 mb-4">
              No database records match your current search or filter criteria.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* REUSED COMPANY PROFILE MODAL */}
      {selectedCompany && (
        <CompanyDetailModal
          company={selectedCompany}
          onClose={() => setSelectedCompany(null)}
          onSaveUpdated={() => fetchCompanies()}
        />
      )}
    </AppLayout>
  );
};
