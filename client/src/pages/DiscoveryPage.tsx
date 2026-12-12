import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Filter,
  Download,
  Bookmark,
  X,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Building2,
  FileSpreadsheet,
  LayoutGrid,
  List,
  MapPin,
  Users,
  TrendingUp,
  Lock,
  Unlock,
  Mail,
  Phone,
  AlertCircle,
} from 'lucide-react';
import api from '../services/api';
import { Company, Contact } from '../types';
import { CompanyCard } from '../components/company/CompanyCard';
import { CompanyDetailModal } from '../components/company/CompanyDetailModal';
import { CompareCompaniesModal } from '../components/company/CompareCompaniesModal';
import { AppLayout } from '../components/layout/AppLayout';
import { VerificationBadge } from '../components/common/Badge';

export const DiscoveryPage: React.FC = () => {
  const [searchParams] = useSearchParams();

  // Mode: Companies vs Decision Makers
  const [discoveryTab, setDiscoveryTab] = useState<'companies' | 'contacts'>('companies');

  // Companies state
  const [companies, setCompanies] = useState<Company[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [locations, setLocations] = useState<{ country: string; count: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Company filter state
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'all');
  const [companyType, setCompanyType] = useState(searchParams.get('companyType') || 'all');
  const [country, setCountry] = useState(searchParams.get('country') || 'all');
  const [verificationStatus, setVerificationStatus] = useState(searchParams.get('verificationStatus') || 'all');
  const [excludeExisting, setExcludeExisting] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [companiesError, setCompaniesError] = useState<string | null>(null);

  // Contacts (Decision Makers) state
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [contactQ, setContactQ] = useState('');
  const [jobTitleFilter, setJobTitleFilter] = useState('');
  const [seniorityFilter, setSeniorityFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [verifiedEmailOnly, setVerifiedEmailOnly] = useState(false);
  const [contactPage, setContactPage] = useState(1);
  const [contactTotalPages, setContactTotalPages] = useState(1);
  const [contactTotalCount, setContactTotalCount] = useState(0);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [sequences, setSequences] = useState<Array<{ id: string; name: string }>>([]);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [enrolledStatus, setEnrolledStatus] = useState<Record<string, string>>({});

  // Save search modal state
  const [saveSearchOpen, setSaveSearchOpen] = useState(false);
  const [searchName, setSearchName] = useState('');
  const [saveSearchSuccess, setSaveSearchSuccess] = useState(false);

  // Export state
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api.get('/companies/categories').then((res) => {
      if (res.data?.success) {
        setCategories(res.data.data);
      }
    });
    api.get('/companies/facets').then((res) => {
      if (res.data?.success && res.data.data?.locations) {
        setLocations(res.data.data.locations);
      }
    });
  }, []);

  const fetchCompanies = async () => {
    setLoading(true);
    setCompaniesError(null);
    try {
      const params: Record<string, any> = { page, limit: 12 };
      if (q.trim()) params.q = q.trim();

      let effectiveCategory = category;
      if (category !== 'all' && categories.length > 0) {
        const found = categories.find(
          (c) => c.slug.toLowerCase() === category.toLowerCase() || c.name.toLowerCase() === category.toLowerCase()
        );
        if (found) {
          // If matched an industry slug, pass industry param cleanly
          params.industry = found.slug;
          effectiveCategory = 'all';
        }
      }
      if (effectiveCategory !== 'all') params.category = effectiveCategory;

      if (companyType !== 'all') params.companyType = companyType;
      if (country !== 'all') params.country = country;
      if (verificationStatus !== 'all') params.verificationStatus = verificationStatus;
      if (excludeExisting) params.excludeExisting = 'true';

      const res = await api.get('/companies', { params });
      if (res.data?.success) {
        setCompanies(res.data.data);
        setTotalPages(res.data.meta?.totalPages || 1);
        setTotalCount(res.data.meta?.total || 0);
      } else {
        setCompanies([]);
        setCompaniesError(res.data?.message || 'Unable to load companies. Please try again.');
      }
    } catch (err: any) {
      console.error('Error fetching companies:', err);
      setCompanies([]);
      setCompaniesError(err?.message || 'Unable to load companies. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchContacts = async () => {
    setContactsLoading(true);
    setContactsError(null);
    try {
      const params: Record<string, any> = { page: contactPage, limit: 12 };
      if (contactQ.trim()) params.q = contactQ.trim();
      if (jobTitleFilter.trim()) params.jobTitle = jobTitleFilter.trim();
      if (seniorityFilter !== 'all') params.seniority = seniorityFilter;
      if (departmentFilter !== 'all') params.department = departmentFilter;
      if (verifiedEmailOnly) params.verifiedEmailOnly = 'true';
      if (country !== 'all') params.country = country;

      const res = await api.get('/contacts', { params });
      if (res.data?.success) {
        setContacts(res.data.data || []);
        setContactTotalPages(res.data.meta?.totalPages || 1);
        setContactTotalCount(res.data.meta?.total || 0);
      } else {
        setContacts([]);
        setContactsError(res.data?.message || 'Unable to load decision makers. Please try again.');
      }
    } catch (err: any) {
      console.error('Error fetching contacts:', err);
      setContacts([]);
      setContactsError(err?.message || 'Unable to load decision makers. Please try again.');
    } finally {
      setContactsLoading(false);
    }
  };

  useEffect(() => {
    if (discoveryTab === 'companies') {
      fetchCompanies();
    }
  }, [discoveryTab, page, category, companyType, country, verificationStatus, excludeExisting]);

  useEffect(() => {
    if (discoveryTab === 'contacts') {
      fetchContacts();
      if (sequences.length === 0) {
        api
          .get('/sequences')
          .then((res) => {
            if (res.data?.success && Array.isArray(res.data.data)) {
              setSequences(res.data.data);
            }
          })
          .catch(() => {});
      }
    }
  }, [discoveryTab, contactPage, seniorityFilter, departmentFilter, verifiedEmailOnly, country]);

  const handleEnrollInSequence = async (contactId: string, sequenceId: string) => {
    if (!sequenceId) return;
    setEnrollingId(contactId);
    try {
      const res = await api.post(`/sequences/${sequenceId}/enroll`, { contactId });
      if (res.data?.success) {
        const seqName = sequences.find((s) => s.id === sequenceId)?.name || 'Sequence';
        setEnrolledStatus((prev) => ({ ...prev, [contactId]: seqName }));
      }
    } catch (err: any) {
      alert(err.message || 'Could not enroll contact in sequence.');
    } finally {
      setEnrollingId(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (discoveryTab === 'companies') {
      setPage(1);
      fetchCompanies();
    } else {
      setContactPage(1);
      fetchContacts();
    }
  };

  const clearFilters = () => {
    setQ('');
    setCategory('all');
    setCompanyType('all');
    setCountry('all');
    setVerificationStatus('all');
    setPage(1);
    setContactQ('');
    setJobTitleFilter('');
    setSeniorityFilter('all');
    setDepartmentFilter('all');
    setVerifiedEmailOnly(false);
    setContactPage(1);
    setCompaniesError(null);
    setContactsError(null);
  };

  const renderErrorCard = (title: string, message: string, onRetry: () => void) => (
    <div className="bg-white rounded-xl border border-red-200 p-10 text-center max-w-lg mx-auto space-y-3" role="alert">
      <AlertCircle size={32} className="text-red-500 mx-auto" />
      <div className="space-y-1">
        <h3 className="text-base font-bold text-red-900">{title}</h3>
        <p className="text-xs text-red-700">{message}</p>
      </div>
      <div className="flex items-center justify-center gap-2">
        {/auth|token|session|sign\s*in|login|expired|unauthori[sz]ed|401/i.test(message) && (
          <Link
            to="/login"
            className="px-4 py-2 rounded-lg bg-saas-accent text-white text-xs font-semibold hover:bg-teal-700 transition-colors"
          >
            Sign In Again
          </Link>
        )}
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-lg border border-saas-border bg-white text-saas-primary text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
        >
          Try Again
        </button>
      </div>
    </div>
  );

  const handleRevealContact = async (contactId: string) => {
    setRevealingId(contactId);
    try {
      const res = await api.post(`/contacts/${contactId}/reveal`);
      if (res.data?.success && res.data.data?.contact) {
        setContacts((prev) => prev.map((c) => (c.id === contactId ? res.data.data.contact : c)));
      }
    } catch (err: any) {
      alert(err.message || 'Sign in with an organization account to reveal contact details.');
    } finally {
      setRevealingId(null);
    }
  };

  const handleExport = async (format: 'CSV' | 'EXCEL') => {
    setExporting(true);
    try {
      const response = await api.post(
        `/export/companies?format=${format}`,
        { companyIds: companies.map((c) => c.id) },
        { responseType: 'blob' }
      );

      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `viaset_companies_${format.toLowerCase()}.${format === 'EXCEL' ? 'xlsx' : 'csv'}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err: any) {
      alert(err.message || 'Export failed. Please check plan limits.');
    } finally {
      setExporting(false);
    }
  };

  const handleSaveSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/searches/saved', {
        name: searchName,
        queryParams: { q, category, companyType, country, verificationStatus },
      });
      setSaveSearchSuccess(true);
      setTimeout(() => {
        setSaveSearchOpen(false);
        setSaveSearchSuccess(false);
        setSearchName('');
      }, 1500);
    } catch (err: any) {
      alert(err.message || 'Failed to save search.');
    }
  };

  const hasActiveFilters =
    q ||
    category !== 'all' ||
    companyType !== 'all' ||
    country !== 'all' ||
    verificationStatus !== 'all' ||
    contactQ ||
    jobTitleFilter ||
    seniorityFilter !== 'all' ||
    departmentFilter !== 'all' ||
    verifiedEmailOnly;

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-5 max-w-7xl mx-auto">
        {/* TOP HEADER */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-saas-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">
              Discover Companies
            </h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Explore semiconductor and electronics companies and verified decision makers by services, products, and location.
            </p>
          </div>

          {/* ACTION TOOLBAR */}
          <div className="flex flex-wrap items-center gap-2">
            {discoveryTab === 'companies' ? (
              <>
                {compareIds.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setShowCompareModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    Compare ({compareIds.length})
                  </button>
                )}
                <div className="flex items-center rounded-lg border border-saas-border p-0.5 bg-white">
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`p-1.5 rounded text-xs font-medium cursor-pointer ${
                      viewMode === 'table' ? 'bg-saas-primary text-white shadow-xs' : 'text-saas-secondary hover:text-saas-primary'
                    }`}
                    title="Table View"
                  >
                    <List size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded text-xs font-medium cursor-pointer ${
                      viewMode === 'grid' ? 'bg-saas-primary text-white shadow-xs' : 'text-saas-secondary hover:text-saas-primary'
                    }`}
                    title="Card View"
                  >
                    <LayoutGrid size={15} />
                  </button>
                </div>

                <button
                  onClick={() => setSaveSearchOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <Bookmark size={13} className="text-saas-secondary" />
                  <span>Save Search</span>
                </button>

                <button
                  onClick={() => handleExport('CSV')}
                  disabled={exporting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <Download size={13} />
                  <span>CSV</span>
                </button>

                <button
                  onClick={() => handleExport('EXCEL')}
                  disabled={exporting}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <FileSpreadsheet size={13} />
                  <span>Excel</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={exporting}
                onClick={async () => {
                  setExporting(true);
                  try {
                    const res = await api.post('/export/contacts?format=CSV', {}, { responseType: 'blob' });
                    const url = window.URL.createObjectURL(new Blob([res.data]));
                    const a = document.createElement('a');
                    a.href = url;
                    a.setAttribute('download', 'viaset_revealed_contacts.csv');
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                  } catch (err: any) {
                    alert(err.message || 'Sign in to export revealed contacts.');
                  } finally {
                    setExporting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold shadow-xs cursor-pointer"
              >
                <Download size={13} />
                <span>Export Revealed Contacts CSV</span>
              </button>
            )}
          </div>
        </div>

        {/* ENTITY TAB SWITCHER: COMPANIES vs DECISION MAKERS */}
        <div className="flex border-b border-saas-border gap-6 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setDiscoveryTab('companies')}
            className={`pb-2.5 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              discoveryTab === 'companies'
                ? 'border-saas-accent text-saas-accent'
                : 'border-transparent text-saas-secondary hover:text-saas-primary'
            }`}
          >
            <Building2 size={14} />
            <span>Companies</span>
          </button>
          <button
            type="button"
            onClick={() => setDiscoveryTab('contacts')}
            className={`pb-2.5 border-b-2 flex items-center gap-1.5 transition-colors cursor-pointer ${
              discoveryTab === 'contacts'
                ? 'border-saas-accent text-saas-accent'
                : 'border-transparent text-saas-secondary hover:text-saas-primary'
            }`}
          >
            <Users size={14} />
            <span>Decision Makers</span>
          </button>
        </div>

        {/* SEARCH & FILTER WORKBENCH */}
        <div className="bg-white rounded-xl border border-saas-border p-4 shadow-xs space-y-3">
          <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 text-saas-secondary" size={16} />
              {discoveryTab === 'companies' ? (
                <input
                  type="text"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search by company name, service, product, or location..."
                  className="w-full pl-9 pr-4 py-2 bg-saas-bg border border-saas-border rounded-lg text-xs text-saas-primary placeholder:text-slate-400 focus:outline-none focus:border-saas-accent focus:bg-white transition-all"
                />
              ) : (
                <input
                  type="text"
                  value={contactQ}
                  onChange={(e) => setContactQ(e.target.value)}
                  placeholder="Search decision makers by name, job title, department, or company..."
                  className="w-full pl-9 pr-4 py-2 bg-saas-bg border border-saas-border rounded-lg text-xs text-saas-primary placeholder:text-slate-400 focus:outline-none focus:border-saas-accent focus:bg-white transition-all"
                />
              )}
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-saas-accent hover:bg-teal-700 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Filter size={14} />
              Search
            </button>
          </form>

          {discoveryTab === 'companies' ? (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-saas-border text-xs">
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={companyType}
                onChange={(e) => {
                  setCompanyType(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              >
                <option value="all">All Company Types</option>
                <option value="Manufacturer">Manufacturer</option>
                <option value="Foundry">Foundry</option>
                <option value="OSAT">OSAT</option>
                <option value="Design House">Design House</option>
                <option value="Service Provider">Service Provider</option>
                <option value="Distributor">Distributor</option>
              </select>

              <select
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              >
                <option value="all">All Locations</option>
                {locations.map((loc) => (
                  <option key={loc.country} value={loc.country}>
                    {loc.country} ({loc.count})
                  </option>
                ))}
              </select>

              <select
                value={verificationStatus}
                onChange={(e) => {
                  setVerificationStatus(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              >
                <option value="all">All Statuses</option>
                <option value="VERIFIED">Verified Only</option>
                <option value="CLAIMED">Claimed Profiles</option>
                <option value="UNVERIFIED">Unverified</option>
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-saas-border bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeExisting}
                  onChange={(e) => {
                    setExcludeExisting(e.target.checked);
                    setPage(1);
                  }}
                  className="accent-teal-600"
                />
                <span className="text-xs text-saas-primary font-medium">Hide Excluded</span>
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-red-600 hover:bg-red-50 border border-red-200 font-medium transition-colors cursor-pointer"
                >
                  <X size={12} />
                  Clear Filters
                </button>
              )}

              <span className="ml-auto text-xs font-mono text-saas-secondary">
                Showing <strong>{companies.length}</strong> of <strong>{totalCount}</strong> companies
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-saas-border text-xs">
              <input
                type="text"
                value={jobTitleFilter}
                onChange={(e) => setJobTitleFilter(e.target.value)}
                placeholder="Job Title (e.g. VP Supply Chain)"
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              />

              <select
                value={seniorityFilter}
                onChange={(e) => {
                  setSeniorityFilter(e.target.value);
                  setContactPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              >
                <option value="all">All Seniority Levels</option>
                <option value="C_LEVEL">C-Level</option>
                <option value="VP">VP</option>
                <option value="DIRECTOR">Director</option>
                <option value="MANAGER">Manager</option>
                <option value="ENGINEER">Engineer</option>
              </select>

              <select
                value={departmentFilter}
                onChange={(e) => {
                  setDepartmentFilter(e.target.value);
                  setContactPage(1);
                }}
                className="px-2.5 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
              >
                <option value="all">All Departments</option>
                <option value="Procurement">Procurement</option>
                <option value="Engineering">Engineering</option>
                <option value="Business Development">Business Development</option>
              </select>

              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-saas-border bg-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedEmailOnly}
                  onChange={(e) => {
                    setVerifiedEmailOnly(e.target.checked);
                    setContactPage(1);
                  }}
                  className="accent-teal-600"
                />
                <span className="text-xs text-saas-primary font-medium">Verified Email Only</span>
              </label>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-red-600 hover:bg-red-50 border border-red-200 font-medium transition-colors cursor-pointer"
                >
                  <X size={12} />
                  Clear Filters
                </button>
              )}

              <span className="ml-auto text-xs font-mono text-saas-secondary">
                Showing <strong>{contacts.length}</strong> of <strong>{contactTotalCount}</strong> decision makers
              </span>
            </div>
          )}
        </div>

        {/* RESULTS VIEWPORT */}
        {discoveryTab === 'companies' ? (
          loading ? (
            <div className="bg-white rounded-xl border border-saas-border p-12 text-center">
              <RefreshCw size={24} className="animate-spin text-saas-accent mx-auto mb-2" />
              <p className="text-xs text-saas-secondary">Filtering company intelligence...</p>
            </div>
          ) : companiesError ? (
            renderErrorCard('Failed to Load Companies', companiesError, fetchCompanies)
          ) : companies.length > 0 ? (
            viewMode === 'table' ? (
              <div className="bg-white rounded-xl border border-saas-border shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-saas-bg text-saas-secondary font-semibold border-b border-saas-border">
                      <tr>
                        <th className="px-3 py-3 w-8">Cmp</th>
                        <th className="px-4 py-3">Company</th>
                        <th className="px-4 py-3">Industry</th>
                        <th className="px-4 py-3">Location</th>
                        <th className="px-4 py-3">Services</th>
                        <th className="px-4 py-3">Signals & Contacts</th>
                        <th className="px-4 py-3">Verification Status</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-saas-border">
                      {companies.map((c) => {
                        const checked = compareIds.includes(c.id);
                        return (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedCompany(c)}
                          className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                        >
                          <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={!checked && compareIds.length >= 4}
                              onChange={() =>
                                setCompareIds((prev) =>
                                  checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                                )
                              }
                              className="accent-teal-600 cursor-pointer"
                              title="Select 2-4 companies to compare"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-saas-primary hover:text-saas-accent transition-colors">
                                {c.name}
                              </span>
                              {c.icpFit && (
                                <span
                                  title={c.icpFit.reasons?.join('; ')}
                                  className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border ${
                                    c.icpFit.grade === 'A'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : c.icpFit.grade === 'B'
                                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  ICP {c.icpFit.grade}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-saas-secondary truncate max-w-xs">
                              {c.description}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-mono border border-slate-200">
                              {c.category?.name || c.companyType}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-saas-secondary">
                            <span className="flex items-center gap-1">
                              <MapPin size={12} className="text-slate-400 shrink-0" />
                              {c.hqCity}, {c.hqCountry}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {c.capabilities?.slice(0, 2).map((cap) => (
                                <span
                                  key={cap.id}
                                  className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 text-[10px] font-mono border border-teal-200/60 truncate max-w-[120px]"
                                  title={cap.name}
                                >
                                  {cap.name}
                                </span>
                              ))}
                              {(c.capabilities?.length || 0) > 2 && (
                                <span className="text-[10px] text-saas-secondary">
                                  +{(c.capabilities?.length || 0) - 2}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-col gap-1">
                              {c.intentSignals && c.intentSignals.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded w-fit">
                                  <TrendingUp size={10} />
                                  {c.intentSignals[0].signalType.replace('_', ' ')}
                                </span>
                              )}
                              {c._count?.contacts ? (
                                <span className="inline-flex items-center gap-1 text-[10px] text-slate-600">
                                  <Users size={10} className="text-slate-400" />
                                  {c._count.contacts} decision makers
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <VerificationBadge status={c.verificationStatus} size="sm" />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedCompany(c);
                              }}
                              className="px-2.5 py-1 rounded border border-saas-border text-saas-primary hover:bg-slate-100 text-[11px] font-semibold cursor-pointer"
                            >
                              View Profile
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {companies.map((company) => (
                  <CompanyCard
                    key={company.id}
                    company={company}
                    onViewDetails={(c) => setSelectedCompany(c)}
                    onSaveToggle={(c) => setSelectedCompany(c)}
                    onFindLookalikes={(c) => setSelectedCompany(c)}
                  />
                ))}
              </div>
            )
          ) : (
            <div className="bg-white rounded-xl border border-saas-border p-12 text-center max-w-lg mx-auto">
              <Building2 size={36} className="text-slate-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-saas-primary">No Companies Found</h3>
              <p className="text-xs text-saas-secondary mt-1 mb-4">
                Try adjusting your search terms or clearing some filters to see more results.
              </p>
              <button
                onClick={clearFilters}
                className="px-4 py-2 rounded-lg bg-saas-accent text-white text-xs font-semibold hover:bg-teal-700 transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          )
        ) : contactsLoading ? (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center">
            <RefreshCw size={24} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Searching decision makers...</p>
          </div>
        ) : contactsError ? (
          renderErrorCard('Failed to Load Decision Makers', contactsError, fetchContacts)
        ) : contacts.length > 0 ? (
          <div className="bg-white rounded-xl border border-saas-border shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-saas-bg text-saas-secondary font-semibold border-b border-saas-border">
                  <tr>
                    <th className="px-4 py-3">Decision Maker</th>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Department & Seniority</th>
                    <th className="px-4 py-3">Email & Phone</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-saas-border">
                  {contacts.map((contact) => (
                    <tr key={contact.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-bold text-saas-primary">{contact.fullName}</div>
                        <div className="text-[11px] text-saas-secondary">{contact.jobTitle}</div>
                      </td>
                      <td className="px-4 py-3">
                        {contact.company ? (
                          <button
                            type="button"
                            onClick={() => setSelectedCompany(contact.company as any)}
                            className="font-semibold text-saas-accent hover:underline text-left cursor-pointer"
                          >
                            {contact.company.name}
                          </button>
                        ) : (
                          '—'
                        )}
                        {contact.company && (
                          <div className="text-[11px] text-saas-secondary">
                            {contact.company.hqCity}, {contact.company.hqCountry}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono border border-slate-200">
                            {contact.seniority}
                          </span>
                          <span className="text-xs text-saas-secondary">{contact.department}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        <div className="flex items-center gap-1.5 text-saas-primary">
                          <Mail size={11} className="text-slate-400" />
                          <span>{contact.workEmail || 'Unavailable'}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.2 rounded border ${
                              contact.emailStatus === 'VERIFIED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {contact.emailStatus}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-saas-secondary mt-0.5">
                          <Phone size={11} className="text-slate-400" />
                          <span>{contact.directPhone || 'Unavailable'}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {contact.isRevealed ? (
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                              <Unlock size={12} />
                              Revealed
                            </span>
                            {enrolledStatus[contact.id] ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-semibold">
                                Enrolled: {enrolledStatus[contact.id]}
                              </span>
                            ) : sequences.length > 0 ? (
                              <select
                                aria-label="Add to sequence"
                                disabled={enrollingId === contact.id}
                                defaultValue=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    handleEnrollInSequence(contact.id, e.target.value);
                                    e.target.value = '';
                                  }
                                }}
                                className="px-2 py-1 rounded border border-teal-200 bg-teal-50/70 text-teal-800 text-[11px] font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-saas-accent disabled:opacity-50"
                              >
                                <option value="" disabled>
                                  {enrollingId === contact.id ? 'Adding...' : '+ Add to Sequence'}
                                </option>
                                {sequences.map((seq) => (
                                  <option key={seq.id} value={seq.id}>
                                    {seq.name}
                                  </option>
                                ))}
                              </select>
                            ) : null}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={revealingId === contact.id}
                            onClick={() => handleRevealContact(contact.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-saas-accent hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Lock size={12} />
                            {revealingId === contact.id ? 'Revealing...' : 'Reveal Contact'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center max-w-lg mx-auto">
            <Users size={36} className="text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-saas-primary">No Decision Makers Found</h3>
            <p className="text-xs text-saas-secondary mt-1 mb-4">
              Adjust your title, seniority, or department filters to view more contacts.
            </p>
            <button
              onClick={clearFilters}
              className="px-4 py-2 rounded-lg bg-saas-accent text-white text-xs font-semibold hover:bg-teal-700 transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* PAGINATION CONTROLS */}
        {(discoveryTab === 'companies' ? totalPages : contactTotalPages) > 1 && (
          <div className="pt-2 flex items-center justify-center gap-2">
            <button
              disabled={(discoveryTab === 'companies' ? page : contactPage) <= 1}
              onClick={() =>
                discoveryTab === 'companies'
                  ? setPage((p) => Math.max(1, p - 1))
                  : setContactPage((p) => Math.max(1, p - 1))
              }
              className="p-2 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="text-xs font-mono text-saas-secondary px-3">
              Page {discoveryTab === 'companies' ? page : contactPage} of{' '}
              {discoveryTab === 'companies' ? totalPages : contactTotalPages}
            </span>
            <button
              disabled={
                (discoveryTab === 'companies' ? page : contactPage) >=
                (discoveryTab === 'companies' ? totalPages : contactTotalPages)
              }
              onClick={() =>
                discoveryTab === 'companies'
                  ? setPage((p) => Math.min(totalPages, p + 1))
                  : setContactPage((p) => Math.min(contactTotalPages, p + 1))
              }
              className="p-2 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {/* DETAIL MODAL */}
      {selectedCompany && (
        <CompanyDetailModal
          company={selectedCompany}
          onClose={() => setSelectedCompany(null)}
          onSaveUpdated={() => fetchCompanies()}
        />
      )}

      {/* SAVE SEARCH MODAL */}
      {saveSearchOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-saas-border max-w-md w-full p-6 shadow-xl animate-in fade-in">
            <h3 className="text-base font-bold text-saas-primary mb-1">Save Search</h3>
            <p className="text-xs text-saas-secondary mb-4">
              Save this search query to quickly run it again later from your workspace.
            </p>

            {saveSearchSuccess && (
              <p className="text-xs text-teal-600 font-semibold mb-3">Search saved successfully!</p>
            )}

            <form onSubmit={handleSaveSearch} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-saas-primary mb-1">Search Name</label>
                <input
                  type="text"
                  required
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder="e.g. PCB Assembly Providers in India"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs font-mono text-saas-primary focus:outline-none focus:border-saas-accent"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSaveSearchOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-saas-border text-xs text-saas-secondary hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Save Search
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCompareModal && (
        <CompareCompaniesModal
          companies={companies.filter((c) => compareIds.includes(c.id))}
          onClose={() => setShowCompareModal(false)}
        />
      )}
    </AppLayout>
  );
};
