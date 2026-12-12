import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Shield,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Users,
  Building,
  Activity,
  Search,
  Check,
  RefreshCw,
} from 'lucide-react';
import api from '../services/api';
import { Company, User, Organization, VerificationStatus } from '../types';
import { AppLayout } from '../components/layout/AppLayout';
import { VerificationBadge, PlanBadge } from '../components/common/Badge';

export const AdminPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') as 'companies' | 'users' | 'import' | 'audit' || 'companies';
  const [activeTab, setActiveTab] = useState<'companies' | 'users' | 'import' | 'audit'>(initialTab);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['companies', 'users', 'import', 'audit'].includes(tabParam)) {
      setActiveTab(tabParam as any);
    }
  }, [searchParams]);
  const [stats, setStats] = useState<any | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [upgradeRequests, setUpgradeRequests] = useState<any[]>([]);
  const [claims, setClaims] = useState<any[]>([]);
  const [qualityReports, setQualityReports] = useState<any[]>([]);
  const [importJobs, setImportJobs] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // CSV Import State
  const [csvContent, setCsvContent] = useState('');
  const [importFileName, setImportFileName] = useState('dataset_import.csv');
  const [previewResult, setPreviewResult] = useState<any | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const [statsRes, compRes, usersRes, orgsRes, upgradeRes, claimsRes, reportsRes, importsRes, auditRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/companies?limit=100'),
        api.get('/admin/users'),
        api.get('/admin/organizations'),
        api.get('/admin/upgrade-requests'),
        api.get('/admin/claims'),
        api.get('/admin/quality-reports'),
        api.get('/admin/imports'),
        api.get('/admin/audit-logs'),
      ]);

      if (statsRes.data?.success) setStats(statsRes.data.data);
      if (compRes.data?.success) setCompanies(compRes.data.data);
      if (usersRes.data?.success) setUsers(usersRes.data.data);
      if (orgsRes.data?.success) setOrgs(orgsRes.data.data);
      if (upgradeRes.data?.success) setUpgradeRequests(upgradeRes.data.data);
      if (claimsRes.data?.success) setClaims(claimsRes.data.data);
      if (reportsRes.data?.success) setQualityReports(reportsRes.data.data);
      if (importsRes.data?.success) setImportJobs(importsRes.data.data);
      if (auditRes.data?.success) setAuditLogs(auditRes.data.data);
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminData();
  }, []);

  const handleVerifyToggle = async (companyId: string, currentStatus: VerificationStatus) => {
    const newStatus: VerificationStatus = currentStatus === 'VERIFIED' ? 'UNVERIFIED' : 'VERIFIED';
    const notes = prompt(`Enter verification review notes for this company:`, `Verified by platform administrator on ${new Date().toLocaleDateString()}`);
    if (notes === null) return;

    try {
      await api.patch(`/companies/${companyId}/verify`, {
        status: newStatus,
        notes,
      });
      fetchAdminData();
    } catch (err: any) {
      alert(err.message || 'Failed to update verification status.');
    }
  };

  const handleUpdatePlan = async (orgId: string, planCode: string) => {
    try {
      await api.patch(`/admin/organizations/${orgId}/plan`, { planCode });
      fetchAdminData();
    } catch (err: any) {
      alert(err.message || 'Failed to update plan.');
    }
  };

  const handleGrantCredits = async (orgId: string, orgName: string) => {
    const rawAmount = prompt(`Grant bonus reveal credits to ${orgName}:`, '50');
    if (!rawAmount) return;
    const amount = parseInt(rawAmount, 10);
    if (!Number.isFinite(amount) || amount <= 0) {
      alert('Enter a positive integer credit amount.');
      return;
    }
    try {
      const res = await api.post('/admin/credits/grant', {
        organizationId: orgId,
        amount,
        creditType: 'REVEAL',
        notes: `Admin manual grant of ${amount} reveal credits`,
      });
      if (res.data?.success) {
        alert(res.data.message);
        fetchAdminData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to grant credits.');
    }
  };

  const handlePreviewImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvContent.trim()) return;

    try {
      const res = await api.post('/admin/import/preview', { csvContent });
      if (res.data?.success) {
        setPreviewResult(res.data.data);
      }
    } catch (err: any) {
      alert(err.message || 'CSV parse failed');
    }
  };

  const handleReviewUpgradeRequest = async (requestId: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      await api.patch(`/admin/upgrade-requests/${requestId}`, { status });
      fetchAdminData();
    } catch (err: any) {
      alert(err?.response?.data?.message || err.message || 'Failed to review upgrade request.');
    }
  };

  const handleReviewClaim = async (claimId: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      await api.patch(`/admin/claims/${claimId}`, { status });
      fetchAdminData();
    } catch (err: any) {
      alert(err.message || 'Failed to review company claim.');
    }
  };

  const handleQueueAsyncImport = async () => {
    if (!csvContent.trim()) return;
    setImporting(true);
    setImportMessage(null);
    try {
      const res = await api.post('/admin/import/async', {
        csvContent,
        fileName: importFileName || 'async_dataset_import.csv',
      });
      if (res.data?.success) {
        setImportMessage(res.data.message || 'Queued CSV import in background.');
        setCsvContent('');
        setPreviewResult(null);
        fetchAdminData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to queue background import.');
    } finally {
      setImporting(false);
    }
  };

  const handleCommitImport = async () => {
    if (!previewResult || previewResult.validRows.length === 0) return;
    setImporting(true);
    setImportMessage(null);

    try {
      const res = await api.post('/admin/import/commit', {
        validRows: previewResult.validRows,
        fileName: importFileName || 'dataset_import.csv',
      });

      if (res.data?.success) {
        const count = res.data.data?.importedCount ?? previewResult.validRows.length;
        setImportMessage(`Import successful! Added ${count} companies.`);
        setCsvContent('');
        setPreviewResult(null);
        fetchAdminData();
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || err.message || 'Import commit failed');
    } finally {
      setImporting(false);
    }
  };

  const sampleCsvTemplate = `name,companyType,hqCountry,hqCity,website,description,yearEstablished,categorySlug
Kaynes Semicon,MANUFACTURER,India,Sanand,https://kaynes-semicon.io,"Advanced packaging and OSAT manufacturing facility in Sanand.",2024,osat-packaging
Mindgrove Technologies,SERVICE_PROVIDER,India,Bengaluru,https://mindgrove.in,"Fabless IC design house designing secure RISC-V edge IoT SoCs.",2021,ic-design-fabless`;

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-saas-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">
              Platform Administration
            </h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Manage companies, verification statuses, registered user accounts, and batch data imports.
            </p>
          </div>

          <button
            onClick={fetchAdminData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-xs font-semibold text-saas-primary transition-colors cursor-pointer"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>Refresh State</span>
          </button>
        </div>

        {/* METRICS ROW */}
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
              <span className="text-[11px] font-semibold uppercase text-slate-500">Total Companies</span>
              <div className="text-xl font-bold text-saas-primary font-mono mt-1">{stats.totalCompanies}</div>
              <span className="text-[11px] text-teal-700 font-mono">{stats.verifiedCompanies} verified</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
              <span className="text-[11px] font-semibold uppercase text-slate-500">Registered Users</span>
              <div className="text-xl font-bold text-saas-primary font-mono mt-1">{stats.totalUsers}</div>
              <span className="text-[11px] text-indigo-700 font-mono">{stats.adminUsers} administrators</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
              <span className="text-[11px] font-semibold uppercase text-slate-500">Organizations</span>
              <div className="text-xl font-bold text-saas-primary font-mono mt-1">{stats.totalOrganizations}</div>
              <span className="text-[11px] text-blue-700 font-mono">Tenant accounts</span>
            </div>

            <div className="bg-white p-4 rounded-xl border border-saas-border shadow-xs">
              <span className="text-[11px] font-semibold uppercase text-slate-500">Audit Logs</span>
              <div className="text-xl font-bold text-saas-primary font-mono mt-1">{stats.totalAuditLogs}</div>
              <span className="text-[11px] text-amber-700 font-mono">Tracked actions</span>
            </div>
          </div>
        )}

        {/* ADMIN TAB NAVIGATION */}
        <div className="flex border-b border-saas-border space-x-6 text-xs font-semibold">
          {[
            { id: 'companies', label: 'Company Management' },
            { id: 'users', label: 'User Management' },
            { id: 'import', label: 'Data Management' },
            { id: 'audit', label: 'Audit Logs' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id as any);
                setSearchParams({ tab: tab.id });
              }}
              className={`pb-3 border-b-2 transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'border-saas-accent text-saas-accent'
                  : 'border-transparent text-saas-secondary hover:text-saas-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* TAB 1: COMPANY VERIFICATION MATRIX */}
        {activeTab === 'companies' && (
          <div className="space-y-6">
            {qualityReports.filter((r) => r.status === 'OPEN').length > 0 && (
              <div className="bg-white rounded-xl border border-amber-200 overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-amber-50/70 border-b border-amber-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900">
                    Contact Data Quality Reports ({qualityReports.filter((r) => r.status === 'OPEN').length} open)
                  </span>
                </div>
                <div className="divide-y divide-saas-border text-xs">
                  {qualityReports
                    .filter((r) => r.status === 'OPEN')
                    .map((rep) => (
                      <div key={rep.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-saas-primary">
                            {rep.contact?.fullName} ({rep.contact?.company?.name}) — {rep.reason}
                          </div>
                          <div className="text-saas-secondary mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="font-mono">{rep.contact?.workEmail}</span>
                            <span>• Reported by {rep.organization?.name}</span>
                            {rep.refundIssued && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">
                                Auto-Refunded 1 Credit
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.patch(`/admin/quality-reports/${rep.id}`, { status: 'RESOLVED', suppressContact: true });
                              fetchAdminData();
                            }}
                            className="px-3 py-1 rounded bg-saas-primary hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer"
                          >
                            Suppress &amp; Resolve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.patch(`/admin/quality-reports/${rep.id}`, { status: 'DISMISSED' });
                              fetchAdminData();
                            }}
                            className="px-3 py-1 rounded border border-saas-border text-saas-secondary hover:bg-slate-50 font-semibold text-[11px] cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {claims.filter((c) => c.status === 'PENDING_REVIEW' || c.status === 'PENDING_EMAIL').length > 0 && (
              <div className="bg-white rounded-xl border border-teal-200 overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-teal-50/70 border-b border-teal-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-900">
                    Company Ownership Claims ({claims.filter((c) => c.status === 'PENDING_REVIEW' || c.status === 'PENDING_EMAIL').length} pending)
                  </span>
                </div>
                <div className="divide-y divide-saas-border text-xs">
                  {claims
                    .filter((c) => c.status === 'PENDING_REVIEW' || c.status === 'PENDING_EMAIL')
                    .map((cl) => (
                      <div key={cl.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-saas-primary">
                            {cl.company?.name} — claimed by {cl.requestedBy?.fullName} ({cl.organization?.name})
                          </div>
                          <div className="text-saas-secondary mt-0.5 flex flex-wrap gap-2 items-center">
                            <span className="font-mono">{cl.workEmail}</span>
                            <span>• Role: {cl.roleAtCompany}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${cl.domainMatched ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                              {cl.domainMatched ? 'Domain Matched' : 'Domain Unmatched'}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-mono">
                              {cl.status}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReviewClaim(cl.id, 'APPROVED')}
                            className="px-3 py-1 rounded bg-teal-600 hover:bg-teal-700 text-white font-semibold text-[11px] cursor-pointer"
                          >
                            Approve &amp; Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewClaim(cl.id, 'REJECTED')}
                            className="px-3 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50 font-semibold text-[11px] cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-saas-border text-xs">
                <thead className="bg-saas-bg text-saas-secondary font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">Company Name</th>
                    <th className="px-4 py-3 text-left">Vertical</th>
                    <th className="px-4 py-3 text-left">Headquarters</th>
                    <th className="px-4 py-3 text-left">Current Audit Status</th>
                    <th className="px-4 py-3 text-right">Verification Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-saas-border">
                  {companies.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-bold text-saas-primary">{c.name}</td>
                      <td className="px-4 py-3 text-saas-secondary font-mono text-[11px]">{c.category?.name || c.companyType}</td>
                      <td className="px-4 py-3 text-saas-secondary">{c.hqCity}, {c.hqCountry}</td>
                      <td className="px-4 py-3">
                        <VerificationBadge status={c.verificationStatus} size="sm" />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleVerifyToggle(c.id, c.verificationStatus)}
                          className={`px-3 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                            c.verificationStatus === 'VERIFIED'
                              ? 'border-red-200 text-red-600 hover:bg-red-50'
                              : 'border-teal-600 bg-teal-50 text-teal-800 hover:bg-teal-100'
                          }`}
                        >
                          {c.verificationStatus === 'VERIFIED' ? 'Revoke Audit' : 'Approve Audit'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        )}

        {/* TAB 2: USERS & SUBSCRIPTIONS */}
        {activeTab === 'users' && (
          <div className="space-y-6">
            {upgradeRequests.filter((r) => r.status === 'PENDING').length > 0 && (
              <div className="bg-white rounded-xl border border-amber-200 overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-amber-50/70 border-b border-amber-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900">
                    Pending Plan Upgrade Requests ({upgradeRequests.filter((r) => r.status === 'PENDING').length})
                  </span>
                </div>
                <div className="divide-y divide-saas-border text-xs">
                  {upgradeRequests
                    .filter((r) => r.status === 'PENDING')
                    .map((req) => (
                      <div key={req.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="font-bold text-saas-primary">
                            {req.organization?.name || req.organizationId}
                          </div>
                          <div className="text-saas-secondary mt-0.5">
                            Requested upgrade from <span className="font-mono font-semibold">{req.currentPlanCode}</span> to{' '}
                            <span className="font-mono font-semibold text-teal-700">{req.requestedPlanCode}</span>
                            {req.notes ? ` — "${req.notes}"` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReviewUpgradeRequest(req.id, 'APPROVED')}
                            className="px-3 py-1 rounded bg-saas-accent hover:bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Approve Upgrade
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewUpgradeRequest(req.id, 'REJECTED')}
                            className="px-3 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-saas-border text-xs">
                <thead className="bg-saas-bg text-saas-secondary font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">Full Name & Email</th>
                    <th className="px-4 py-3 text-left">System Role</th>
                    <th className="px-4 py-3 text-left">Organization</th>
                    <th className="px-4 py-3 text-left">Assigned Subscription Tier</th>
                    <th className="px-4 py-3 text-right">Plan Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-saas-border">
                  {users.map((u) => {
                    const org = orgs.find((o) => o.id === u.organizationId);
                    return (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-bold text-saas-primary">{u.fullName}</div>
                          <div className="text-saas-secondary font-mono text-[11px]">{u.email}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-saas-primary">{u.role}</td>
                        <td className="px-4 py-3 text-saas-secondary">{org?.name || 'Unassigned'}</td>
                        <td className="px-4 py-3">
                          <PlanBadge plan={org?.planCode || 'BASIC'} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          {org && (
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => handleGrantCredits(org.id, org.name)}
                                className="px-2 py-1 rounded border border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100 text-[11px] font-semibold cursor-pointer"
                              >
                                + Grant Credits
                              </button>
                              <select
                                value={org.planCode}
                                onChange={(e) => handleUpdatePlan(org.id, e.target.value)}
                                className="px-2 py-1 bg-white border border-saas-border rounded text-[11px] font-mono focus:outline-none focus:border-saas-accent cursor-pointer"
                              >
                                <option value="BASIC">BASIC</option>
                                <option value="PRO">PRO</option>
                                <option value="ENTERPRISE">ENTERPRISE</option>
                              </select>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </div>
          </div>
        )}

        {/* TAB 3: BATCH CSV INGESTION ENGINE */}
        {activeTab === 'import' && (
          <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4">
            <div>
              <h3 className="text-sm font-bold text-saas-primary">Batch Company Ingestion Engine</h3>
              <p className="text-xs text-saas-secondary mt-0.5">
                Bulk ingest semiconductor and electronics companies with automated schema validation, category matching, and deduplication.
              </p>
            </div>

            {importMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-semibold">
                {importMessage}
              </div>
            )}

            <form onSubmit={handlePreviewImport} className="space-y-3">
              <div className="flex justify-between items-center text-xs gap-4">
                <label className="font-semibold text-saas-primary">CSV Payload (Header row required)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={importFileName}
                    onChange={(e) => setImportFileName(e.target.value)}
                    placeholder="dataset_import.csv"
                    className="px-2 py-1 border border-saas-border rounded text-xs font-mono text-saas-primary bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setCsvContent(sampleCsvTemplate)}
                    className="text-xs text-saas-accent hover:underline font-semibold cursor-pointer"
                  >
                    Load Sample CSV Template
                  </button>
                </div>
              </div>

              <textarea
                rows={6}
                value={csvContent}
                onChange={(e) => setCsvContent(e.target.value)}
                placeholder="Paste CSV rows here..."
                className="w-full p-3 font-mono text-xs bg-saas-bg border border-saas-border rounded-lg focus:outline-none focus:border-saas-accent resize-none text-saas-primary"
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={importing || !csvContent.trim()}
                  onClick={handleQueueAsyncImport}
                  className="px-4 py-2 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Queue Background Import (BullMQ)
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-saas-primary hover:bg-slate-800 text-white text-xs font-semibold shadow-xs cursor-pointer"
                >
                  Parse & Validate CSV
                </button>
              </div>
            </form>

            {previewResult && (
              <div className="pt-4 border-t border-saas-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-saas-primary">
                    Validation: {previewResult.validRows?.length || 0} valid / {previewResult.duplicateRows?.length || 0} duplicates / {previewResult.errorRows?.length || 0} errors
                  </span>
                  <button
                    type="button"
                    disabled={importing || (previewResult.validRows?.length || 0) === 0}
                    onClick={handleCommitImport}
                    className="px-4 py-1.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {importing ? 'Importing...' : `Commit ${previewResult.validRows?.length || 0} Valid Companies`}
                  </button>
                </div>
              </div>
            )}

            {importJobs.length > 0 && (
              <div className="pt-4 border-t border-saas-border space-y-2">
                <h4 className="text-xs font-bold text-saas-primary">Recent Dataset Import Jobs</h4>
                <div className="overflow-x-auto border border-saas-border rounded-lg">
                  <table className="min-w-full divide-y divide-saas-border text-xs">
                    <thead className="bg-saas-bg text-saas-secondary">
                      <tr>
                        <th className="px-3 py-2 text-left">File</th>
                        <th className="px-3 py-2 text-left">Status</th>
                        <th className="px-3 py-2 text-left">Imported / Total</th>
                        <th className="px-3 py-2 text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-saas-border">
                      {importJobs.map((job) => (
                        <tr key={job.id}>
                          <td className="px-3 py-2 font-mono">{job.fileName}</td>
                          <td className="px-3 py-2 font-mono text-[11px]">{job.status}</td>
                          <td className="px-3 py-2 font-mono">{job.importedRows} / {job.totalRows}</td>
                          <td className="px-3 py-2 text-right text-slate-500">{new Date(job.createdAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-saas-border text-xs">
                <thead className="bg-saas-bg text-saas-secondary font-semibold">
                  <tr>
                    <th className="px-4 py-3 text-left">Action</th>
                    <th className="px-4 py-3 text-left">Target Entity</th>
                    <th className="px-4 py-3 text-left">Admin User</th>
                    <th className="px-4 py-3 text-left">Details</th>
                    <th className="px-4 py-3 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-saas-border font-mono text-[11px]">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-teal-700">{log.action}</td>
                      <td className="px-4 py-3 text-saas-secondary">{log.entityType} ({log.entityId?.substring(0, 8)}...)</td>
                      <td className="px-4 py-3 text-saas-primary">{log.userEmail || 'System'}</td>
                      <td className="px-4 py-3 text-saas-secondary truncate max-w-xs">
                        {typeof log.details === 'string' ? log.details : log.details ? JSON.stringify(log.details) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};
