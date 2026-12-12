import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Filter,
  Building2,
  Calendar,
  CheckCircle2,
  ArrowRight,
  Send,
  Sparkles,
  Cpu,
  Plus,
  RefreshCw,
  AlertCircle,
  X,
  Users,
  Award,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

interface OpportunityRecord {
  id: string;
  rfqNumber: string;
  title: string;
  summary: string;
  vertical: string;
  buyerType: string;
  targetGeometry: string;
  requiredServices: string[];
  requiredProducts: string[];
  certificationsRequired: string[];
  preferredCountries: string[];
  volumeRequirement: string;
  budgetRange?: string | null;
  deadline?: string | null;
  status: 'OPEN' | 'REVIEWING' | 'SOURCED' | 'CLOSED';
  organizationId: string;
  organization?: { id: string; name: string; country: string };
  createdBy?: { id: string; fullName: string };
  _count?: { proposals: number };
  createdAt: string;
}

const VERTICALS = [
  'all',
  'Semiconductor Foundries',
  'Electronics Manufacturing Services (EMS)',
  'PCB Manufacturing & Fabrication',
  'OSAT Packaging & Testing',
  'Electronic Components & Distribution',
];

export const OpportunitiesPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const [opportunities, setOpportunities] = useState<OpportunityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVertical, setSelectedVertical] = useState<string>('all');

  // Detail & Proposal state
  const [selectedOppDetail, setSelectedOppDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [proposalMessages, setProposalMessages] = useState<Record<string, any[]>>({});
  const [threadOpenId, setThreadOpenId] = useState<string | null>(null);
  const [threadReplyText, setThreadReplyText] = useState('');
  const [proposalMessage, setProposalMessage] = useState('');
  const [estimatedLeadTime, setEstimatedLeadTime] = useState('');
  const [quotedUnitPrice, setQuotedUnitPrice] = useState('');
  const [submittingProposal, setSubmittingProposal] = useState(false);
  const [proposalSent, setProposalSent] = useState(false);
  const [proposalError, setProposalError] = useState<string | null>(null);

  // Create RFQ Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingRfq, setCreatingRfq] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newRfq, setNewRfq] = useState({
    title: '',
    vertical: 'Electronics Manufacturing Services (EMS)',
    buyerType: 'OEM / System Integrator',
    targetGeometry: '',
    requiredServicesText: '',
    requiredProductsText: '',
    certificationsText: '',
    preferredCountriesText: 'India',
    volumeRequirement: '',
    budgetRange: '',
    deadline: '',
    summary: '',
  });

  const fetchOpportunities = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {};
      if (selectedVertical !== 'all') params.vertical = selectedVertical;
      const res = await api.get('/opportunities', { params });
      if (res.data?.success) {
        setOpportunities(res.data.data || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load sourcing opportunities.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOpportunities();
  }, [selectedVertical]);

  const openRfqDetail = async (id: string) => {
    setDetailLoading(true);
    setProposalSent(false);
    setProposalError(null);
    setProposalMessage('');
    setEstimatedLeadTime('');
    setQuotedUnitPrice('');
    try {
      const res = await api.get(`/opportunities/${id}`);
      if (res.data?.success) {
        setSelectedOppDetail(res.data.data);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to load RFQ details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmitProposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOppDetail) return;
    setSubmittingProposal(true);
    setProposalError(null);
    try {
      const res = await api.post(`/opportunities/${selectedOppDetail.id}/proposals`, {
        message: proposalMessage,
        estimatedLeadTime: estimatedLeadTime || undefined,
        quotedUnitPrice: quotedUnitPrice || undefined,
      });
      if (res.data?.success) {
        setProposalSent(true);
        await openRfqDetail(selectedOppDetail.id);
        fetchOpportunities();
      }
    } catch (err: any) {
      setProposalError(err.message || 'Failed to submit proposal.');
    } finally {
      setSubmittingProposal(false);
    }
  };

  const handleCreateRfq = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingRfq(true);
    setCreateError(null);
    try {
      const splitList = (txt: string) =>
        txt
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      const res = await api.post('/opportunities', {
        title: newRfq.title,
        vertical: newRfq.vertical,
        buyerType: newRfq.buyerType,
        targetGeometry: newRfq.targetGeometry,
        requiredServices: splitList(newRfq.requiredServicesText),
        requiredProducts: splitList(newRfq.requiredProductsText),
        certificationsRequired: splitList(newRfq.certificationsText),
        preferredCountries: splitList(newRfq.preferredCountriesText),
        volumeRequirement: newRfq.volumeRequirement,
        budgetRange: newRfq.budgetRange || undefined,
        deadline: newRfq.deadline || undefined,
        summary: newRfq.summary,
      });

      if (res.data?.success) {
        setShowCreateModal(false);
        setNewRfq({
          title: '',
          vertical: 'Electronics Manufacturing Services (EMS)',
          buyerType: 'OEM / System Integrator',
          targetGeometry: '',
          requiredServicesText: '',
          requiredProductsText: '',
          certificationsText: '',
          preferredCountriesText: 'India',
          volumeRequirement: '',
          budgetRange: '',
          deadline: '',
          summary: '',
        });
        await fetchOpportunities();
        if (res.data.data?.id) {
          openRfqDetail(res.data.data.id);
        }
      }
    } catch (err: any) {
      setCreateError(err.message || 'Failed to publish RFQ.');
    } finally {
      setCreatingRfq(false);
    }
  };

  const handleProposalDecision = async (proposalId: string, status: 'SHORTLISTED' | 'ACCEPTED' | 'DECLINED') => {
    if (!selectedOppDetail) return;
    try {
      await api.patch(`/opportunities/${selectedOppDetail.id}/proposals/${proposalId}`, { status });
      await openRfqDetail(selectedOppDetail.id);
    } catch (err: any) {
      alert(err.message || 'Failed to update proposal status.');
    }
  };

  const isOwnerOrAdmin =
    selectedOppDetail &&
    (user?.role === 'ADMIN' || (user?.organizationId && user.organizationId === selectedOppDetail.organizationId));

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        {/* HEADER */}
        <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-saas-accent bg-teal-50 border border-teal-200 px-2 py-0.5 rounded font-semibold">
                Sourcing Demand Board
              </span>
              <span className="text-xs text-saas-secondary">
                {opportunities.length} Active Industry RFQs
              </span>
            </div>
            <h1 className="text-2xl font-bold text-saas-primary tracking-tight">
              Semiconductor & Electronics Sourcing Opportunities
            </h1>
            <p className="text-sm text-saas-secondary mt-1">
              Live capacity and component RFQs posted by OEMs, fabless IC teams, and procurement managers with automated supplier matching.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 rounded-lg bg-saas-primary hover:bg-slate-800 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus size={14} />
                Post New RFQ
              </button>
            )}
            <Link
              to="/app/matching"
              className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors"
            >
              <Sparkles size={14} />
              Company Matching
            </Link>
          </div>
        </div>

        {/* VERTICAL FILTERS */}
        <div className="flex flex-wrap items-center gap-2 bg-white p-3 rounded-xl border border-saas-border">
          <span className="text-xs font-semibold text-saas-secondary px-2 flex items-center gap-1.5">
            <Filter size={13} />
            Filter by Category:
          </span>
          {VERTICALS.map((vert) => (
            <button
              key={vert}
              onClick={() => setSelectedVertical(vert)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                selectedVertical === vert
                  ? 'bg-saas-primary text-white shadow-xs'
                  : 'bg-saas-bg text-saas-secondary hover:text-saas-primary'
              }`}
            >
              {vert === 'all' ? 'All RFQs' : vert}
            </button>
          ))}
        </div>

        {/* RFQ LIST */}
        <div className="bg-white rounded-xl border border-saas-border shadow-xs overflow-hidden">
          <div className="p-4 border-b border-saas-border flex items-center justify-between">
            <h2 className="text-xs font-bold text-saas-primary uppercase tracking-wide">
              Active RFQs & Capacity Inquiries ({opportunities.length})
            </h2>
            <span className="text-xs text-saas-secondary font-mono">
              PostgreSQL Marketplace Ledger
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center">
              <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
              <p className="text-xs text-saas-secondary">Loading live RFQs...</p>
            </div>
          ) : error ? (
            <div className="p-8 text-center space-y-2">
              <AlertCircle size={22} className="text-red-500 mx-auto" />
              <p className="text-xs text-red-700">{error}</p>
              <button
                onClick={fetchOpportunities}
                className="px-3 py-1.5 rounded border border-saas-border text-xs font-semibold text-saas-primary hover:bg-slate-50 cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : opportunities.length === 0 ? (
            <div className="p-12 text-center text-xs text-saas-secondary">
              No RFQs found for the selected category.
            </div>
          ) : (
            <div className="divide-y divide-saas-border">
              {opportunities.map((opp) => (
                <div
                  key={opp.id}
                  className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-2 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-saas-accent bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                        {opp.rfqNumber}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        {opp.vertical}
                      </span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                          opp.status === 'OPEN'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : opp.status === 'REVIEWING'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {opp.status}
                      </span>
                      {opp._count && (
                        <span className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                          <Users size={11} />
                          {opp._count.proposals} proposals
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-saas-primary">{opp.title}</h3>
                    <p className="text-xs text-saas-secondary leading-relaxed">{opp.summary}</p>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-saas-secondary pt-1">
                      <span className="flex items-center gap-1 font-medium text-saas-primary">
                        <Building2 size={13} className="text-saas-accent" />
                        {opp.organization?.name || 'Buyer Organization'} ({opp.buyerType})
                      </span>
                      <span className="flex items-center gap-1 font-mono text-[11px]">
                        <Cpu size={12} className="text-indigo-600" />
                        {opp.targetGeometry}
                      </span>
                      {opp.deadline && (
                        <span className="flex items-center gap-1 font-mono text-[11px]">
                          <Calendar size={12} className="text-slate-400" />
                          Deadline: {new Date(opp.deadline).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    {opp.certificationsRequired && opp.certificationsRequired.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {opp.certificationsRequired.map((cert, i) => (
                          <span key={i} className="text-[10px] font-mono bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded border border-slate-200">
                            {cert}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => openRfqDetail(opp.id)}
                      className="px-3.5 py-2 rounded-lg bg-saas-primary hover:bg-slate-800 text-white text-xs font-semibold shadow-xs flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      View & Respond
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* RFQ DETAIL + AUTO-MATCHED SUPPLIERS + PROPOSAL MODAL */}
      {(selectedOppDetail || detailLoading) && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-saas-border shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            {detailLoading ? (
              <div className="p-10 text-center">
                <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
                <p className="text-xs text-saas-secondary">Running supplier matching engine & loading proposals...</p>
              </div>
            ) : selectedOppDetail ? (
              <>
                <div className="flex items-start justify-between border-b border-saas-border pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-saas-accent font-bold">{selectedOppDetail.rfqNumber}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {selectedOppDetail.status}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-saas-primary mt-1">{selectedOppDetail.title}</h3>
                    <p className="text-xs text-saas-secondary mt-0.5">
                      Issued by {selectedOppDetail.organization?.name} • Volume: {selectedOppDetail.volumeRequirement}
                      {selectedOppDetail.budgetRange ? ` • Budget: ${selectedOppDetail.budgetRange}` : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedOppDetail(null)}
                    className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* AUTO-MATCHED RECOMMENDED SUPPLIERS */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-saas-primary flex items-center gap-1.5">
                    <Sparkles size={14} className="text-saas-accent" />
                    Auto-Matched Verified Suppliers ({selectedOppDetail.matchedSuppliers?.length || 0})
                  </h4>
                  {selectedOppDetail.matchedSuppliers?.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {selectedOppDetail.matchedSuppliers.map((m: any) => (
                        <div key={m.company.id} className="p-3 rounded-lg border border-saas-border bg-saas-bg/60 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-saas-primary truncate">{m.company.name}</div>
                            <div className="text-[11px] text-saas-secondary">
                              {m.company.hqCity}, {m.company.hqCountry}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                              {m.explanation?.slice(0, 2).join(' • ') || m.company.companyType}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 font-mono text-[11px] font-bold shrink-0">
                            {m.overallScore}%
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-saas-secondary">No pre-matched suppliers identified for this specification.</p>
                  )}
                </div>

                {/* PROPOSALS RECEIVED (FOR OWNER/ADMIN OR SUBMITTER'S OWN PROPOSAL) */}
                {selectedOppDetail.proposals && selectedOppDetail.proposals.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-saas-border">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-saas-primary flex items-center gap-1.5">
                      <Award size={14} className="text-indigo-600" />
                      Submitted Proposals ({selectedOppDetail.proposals.length})
                    </h4>
                    <div className="space-y-2">
                      {selectedOppDetail.proposals.map((prop: any) => (
                        <div key={prop.id} className="p-3 rounded-lg border border-saas-border bg-white space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-saas-primary">
                              {prop.organization?.name} ({prop.submittedBy?.fullName})
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700">
                              {prop.status}
                            </span>
                          </div>
                          <p className="text-saas-secondary">{prop.message}</p>
                          {(prop.estimatedLeadTime || prop.quotedUnitPrice) && (
                            <div className="flex gap-4 font-mono text-[11px] text-slate-500">
                              {prop.estimatedLeadTime && <span>Lead time: {prop.estimatedLeadTime}</span>}
                              {prop.quotedUnitPrice && <span>Quote: {prop.quotedUnitPrice}</span>}
                            </div>
                          )}
                          {isOwnerOrAdmin && prop.status === 'SUBMITTED' && (
                            <div className="flex gap-2 pt-1">
                              <button
                                onClick={() => handleProposalDecision(prop.id, 'SHORTLISTED')}
                                className="px-2.5 py-1 rounded bg-teal-50 text-teal-700 border border-teal-200 text-[11px] font-semibold hover:bg-teal-100 cursor-pointer"
                              >
                                Shortlist
                              </button>
                              <button
                                onClick={() => handleProposalDecision(prop.id, 'ACCEPTED')}
                                className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-700 cursor-pointer"
                              >
                                Accept Quote
                              </button>
                              <button
                                onClick={() => handleProposalDecision(prop.id, 'DECLINED')}
                                className="px-2.5 py-1 rounded border border-red-200 text-red-600 text-[11px] font-semibold hover:bg-red-50 cursor-pointer"
                              >
                                Decline
                              </button>
                            </div>
                          )}

                          {/* DIRECT DEAL THREAD MESSAGING */}
                          <div className="pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={async () => {
                                if (threadOpenId === prop.id) {
                                  setThreadOpenId(null);
                                  return;
                                }
                                setThreadOpenId(prop.id);
                                const res = await api.get(`/opportunities/${selectedOppDetail.id}/proposals/${prop.id}/messages`);
                                if (res.data?.success) {
                                  setProposalMessages((prev) => ({ ...prev, [prop.id]: res.data.data || [] }));
                                }
                              }}
                              className="text-[11px] font-semibold text-saas-accent hover:underline cursor-pointer"
                            >
                              {threadOpenId === prop.id ? 'Hide Deal Thread' : 'Open Direct Deal Thread'}
                            </button>

                            {threadOpenId === prop.id && (
                              <div className="mt-2 p-2.5 rounded bg-slate-50 border border-saas-border space-y-2">
                                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                                  {(proposalMessages[prop.id] || []).length === 0 ? (
                                    <p className="text-[11px] text-slate-400">No messages in this deal thread yet.</p>
                                  ) : (
                                    (proposalMessages[prop.id] || []).map((m: any) => (
                                      <div key={m.id} className="bg-white p-2 rounded border border-slate-200 text-[11px]">
                                        <span className="font-bold text-saas-primary">{m.sender?.fullName}: </span>
                                        <span className="text-saas-secondary">{m.body}</span>
                                      </div>
                                    ))
                                  )}
                                </div>
                                <form
                                  onSubmit={async (e) => {
                                    e.preventDefault();
                                    if (!threadReplyText.trim()) return;
                                    const res = await api.post(
                                      `/opportunities/${selectedOppDetail.id}/proposals/${prop.id}/messages`,
                                      { body: threadReplyText }
                                    );
                                    if (res.data?.success) {
                                      setProposalMessages((prev) => ({
                                        ...prev,
                                        [prop.id]: [...(prev[prop.id] || []), res.data.data],
                                      }));
                                      setThreadReplyText('');
                                    }
                                  }}
                                  className="flex gap-2"
                                >
                                  <input
                                    type="text"
                                    value={threadReplyText}
                                    onChange={(e) => setThreadReplyText(e.target.value)}
                                    placeholder="Message supplier/buyer on specifications or MOQ..."
                                    className="flex-1 px-2.5 py-1 bg-white border border-saas-border rounded text-[11px]"
                                  />
                                  <button
                                    type="submit"
                                    className="px-3 py-1 rounded bg-saas-primary text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Send
                                  </button>
                                </form>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* SUBMIT PROPOSAL FORM */}
                <div className="pt-3 border-t border-saas-border">
                  {!isAuthenticated ? (
                    <div className="p-4 rounded-lg bg-slate-50 border border-saas-border text-xs flex items-center justify-between">
                      <span className="text-saas-secondary">Sign in with your organization account to submit a capability proposal.</span>
                      <Link to="/login" className="px-3 py-1.5 rounded bg-saas-accent text-white font-semibold">
                        Sign In
                      </Link>
                    </div>
                  ) : proposalSent ? (
                    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-center space-y-1.5">
                      <CheckCircle2 size={24} className="text-emerald-600 mx-auto" />
                      <h4 className="text-xs font-bold text-emerald-900">Proposal Recorded in Database</h4>
                      <p className="text-xs text-emerald-700">
                        Your proposal has been transmitted to {selectedOppDetail.organization?.name}.
                      </p>
                    </div>
                  ) : selectedOppDetail.status === 'SOURCED' || selectedOppDetail.status === 'CLOSED' ? (
                    <div className="p-3 rounded-lg bg-slate-50 border border-saas-border text-xs text-saas-secondary">
                      This RFQ is closed ({selectedOppDetail.status}) and no longer accepting proposals.
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitProposal} className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-saas-primary">
                        Submit Technical Proposal
                      </h4>
                      {proposalError && (
                        <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">
                          {proposalError}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-saas-primary mb-1">
                            Estimated Lead Time (Optional)
                          </label>
                          <input
                            type="text"
                            value={estimatedLeadTime}
                            onChange={(e) => setEstimatedLeadTime(e.target.value)}
                            placeholder="e.g. 6-8 weeks NRE + production"
                            className="w-full px-3 py-2 text-xs border border-saas-border rounded-lg focus:outline-none focus:border-saas-accent"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-saas-primary mb-1">
                            Indicative Pricing / MOQ (Optional)
                          </label>
                          <input
                            type="text"
                            value={quotedUnitPrice}
                            onChange={(e) => setQuotedUnitPrice(e.target.value)}
                            placeholder="e.g. $4.80/unit at 10k MOQ"
                            className="w-full px-3 py-2 text-xs border border-saas-border rounded-lg focus:outline-none focus:border-saas-accent"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-saas-primary mb-1">
                          Capability Alignment Statement
                        </label>
                        <textarea
                          rows={3}
                          required
                          minLength={10}
                          value={proposalMessage}
                          onChange={(e) => setProposalMessage(e.target.value)}
                          placeholder="Detail your process node, SMT/OSAT capacity, quality certifications, and engineering readiness..."
                          className="w-full px-3 py-2 text-xs border border-saas-border rounded-lg focus:outline-none focus:border-saas-accent resize-none"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedOppDetail(null)}
                          className="px-3.5 py-1.5 rounded-lg border border-saas-border text-xs text-saas-secondary hover:text-saas-primary cursor-pointer"
                        >
                          Close
                        </button>
                        <button
                          type="submit"
                          disabled={submittingProposal}
                          className="px-4 py-1.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Send size={13} />
                          {submittingProposal ? 'Submitting...' : 'Submit Proposal'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* CREATE NEW RFQ MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-saas-border shadow-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-saas-border pb-3">
              <div>
                <h3 className="text-base font-bold text-saas-primary">Publish Sourcing RFQ</h3>
                <p className="text-xs text-saas-secondary">Suppliers matching your services and certifications will be automatically paired.</p>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            {createError && (
              <div className="p-2.5 rounded bg-red-50 border border-red-200 text-red-700 text-xs">{createError}</div>
            )}

            <form onSubmit={handleCreateRfq} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-saas-primary mb-1">RFQ Title *</label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={newRfq.title}
                  onChange={(e) => setNewRfq({ ...newRfq, title: e.target.value })}
                  placeholder="e.g. High-Volume Automotive EMS Assembly Line"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Vertical *</label>
                  <select
                    value={newRfq.vertical}
                    onChange={(e) => setNewRfq({ ...newRfq, vertical: e.target.value })}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg bg-white"
                  >
                    {VERTICALS.filter((v) => v !== 'all').map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Volume Requirement *</label>
                  <input
                    type="text"
                    required
                    value={newRfq.volumeRequirement}
                    onChange={(e) => setNewRfq({ ...newRfq, volumeRequirement: e.target.value })}
                    placeholder="e.g. 25,000 units/quarter"
                    className="w-full px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-saas-primary mb-1">Technical Geometry / Process Node *</label>
                <input
                  type="text"
                  required
                  value={newRfq.targetGeometry}
                  onChange={(e) => setNewRfq({ ...newRfq, targetGeometry: e.target.value })}
                  placeholder="e.g. 0201 SMT, 0.4mm BGA, X-ray inspection"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Required Services (comma-separated)</label>
                  <input
                    type="text"
                    value={newRfq.requiredServicesText}
                    onChange={(e) => setNewRfq({ ...newRfq, requiredServicesText: e.target.value })}
                    placeholder="PCB Assembly, Testing"
                    className="w-full px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Required Certifications (comma-separated)</label>
                  <input
                    type="text"
                    value={newRfq.certificationsText}
                    onChange={(e) => setNewRfq({ ...newRfq, certificationsText: e.target.value })}
                    placeholder="IATF 16949, ISO 9001"
                    className="w-full px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Preferred Countries</label>
                  <input
                    type="text"
                    value={newRfq.preferredCountriesText}
                    onChange={(e) => setNewRfq({ ...newRfq, preferredCountriesText: e.target.value })}
                    placeholder="India, Germany"
                    className="w-full px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Submission Deadline</label>
                  <input
                    type="date"
                    value={newRfq.deadline}
                    onChange={(e) => setNewRfq({ ...newRfq, deadline: e.target.value })}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-saas-primary mb-1">Detailed Requirements Summary *</label>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={newRfq.summary}
                  onChange={(e) => setNewRfq({ ...newRfq, summary: e.target.value })}
                  placeholder="Describe engineering tolerance requirements, compliance needs, and target schedule..."
                  className="w-full px-3 py-2 border border-saas-border rounded-lg resize-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-lg border border-saas-border text-saas-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingRfq}
                  className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {creatingRfq ? 'Publishing...' : 'Publish RFQ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
};
