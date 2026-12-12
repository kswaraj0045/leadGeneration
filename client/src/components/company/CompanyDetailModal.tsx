import React, { useState, useEffect } from 'react';
import {
  X,
  MapPin,
  Globe,
  Mail,
  Phone,
  Calendar,
  Users,
  ShieldCheck,
  Cpu,
  Award,
  Bookmark,
  CheckCircle2,
  AlertCircle,
  Lock,
  Unlock,
  TrendingUp,
  Linkedin,
  Sparkles,
  Eye,
  Send,
  Flag,
} from 'lucide-react';
import { Company, Contact, PipelineStage } from '../../types';
import { VerificationBadge } from '../common/Badge';
import api from '../../services/api';

interface CompanyDetailModalProps {
  company: Company | null;
  onClose: () => void;
  onSaveUpdated?: () => void;
}

export const CompanyDetailModal: React.FC<CompanyDetailModalProps> = ({ company, onClose, onSaveUpdated }) => {
  if (!company) return null;

  const [detailCompany, setDetailCompany] = useState<Company>(company);
  const [contacts, setContacts] = useState<Contact[]>(company.contacts || []);
  const [revealingContactId, setRevealingContactId] = useState<string | null>(null);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [draftingContactId, setDraftingContactId] = useState<string | null>(null);
  const [outreachDraft, setOutreachDraft] = useState<{ subject: string; body: string; contactName: string } | null>(null);
  const [isWatched, setIsWatched] = useState<boolean>(Boolean(company.isWatched));
  const [lookalikes, setLookalikes] = useState<any[] | null>(null);
  const [loadingLookalikes, setLoadingLookalikes] = useState(false);
  const [sequencesList, setSequencesList] = useState<any[]>([]);
  const [enrollContactId, setEnrollContactId] = useState<string | null>(null);
  const [selectedSeqId, setSelectedSeqId] = useState<string>('');
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'contacts' | 'capabilities' | 'products' | 'certifications' | 'pipeline' | 'claim'>('overview');
  const [claimWorkEmail, setClaimWorkEmail] = useState('');
  const [claimRole, setClaimRole] = useState('');
  const [claimNotes, setClaimNotes] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimTokenInput, setClaimTokenInput] = useState('');
  const [verifyingClaim, setVerifyingClaim] = useState(false);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStage>(
    (company as any).savedDetails?.status || 'EVALUATING'
  );
  const [pipelineNotes, setPipelineNotes] = useState((company as any).savedDetails?.notes || '');
  const [pipelineTags, setPipelineTags] = useState((company as any).savedDetails?.tags || '');
  const [savingPipeline, setSavingPipeline] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setDetailCompany(company);
    setContacts(company.contacts || []);
    setIsWatched(Boolean(company.isWatched));
    setLookalikes(null);
    setActionNotice(null);
    setRevealError(null);

    api
      .get(`/companies/${company.id}`)
      .then((res) => {
        if (res.data?.success && res.data.data) {
          const full: Company = res.data.data;
          setDetailCompany(full);
          setContacts(full.contacts || []);
          setIsWatched(Boolean(full.isWatched));
          if ((full as any).savedDetails) {
            setPipelineStatus((full as any).savedDetails.status || 'EVALUATING');
            setPipelineNotes((full as any).savedDetails.notes || '');
            setPipelineTags((full as any).savedDetails.tags || '');
          }
        }
      })
      .catch(() => {
        // Keep initial company prop if detail fetch fails
      });

    api
      .get('/sequences')
      .then((res) => {
        if (res.data?.success) {
          setSequencesList(res.data.data || []);
          if (res.data.data?.[0]?.id) setSelectedSeqId(res.data.data[0].id);
        }
      })
      .catch(() => {});
  }, [company.id]);

  const handleRevealContact = async (contactId: string) => {
    setRevealingContactId(contactId);
    setRevealError(null);
    try {
      const res = await api.post(`/contacts/${contactId}/reveal`);
      if (res.data?.success && res.data.data?.contact) {
        const revealed: Contact = res.data.data.contact;
        setContacts((prev) => prev.map((c) => (c.id === contactId ? revealed : c)));
      }
    } catch (err: any) {
      setRevealError(err?.message || 'Sign in with an organization account to reveal contact details.');
    } finally {
      setRevealingContactId(null);
    }
  };

  const handleSaveToPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPipeline(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      await api.post('/saved', {
        companyId: detailCompany.id,
        status: pipelineStatus,
        notes: pipelineNotes,
        tags: pipelineTags,
      });
      setSaveSuccess(true);
      if (onSaveUpdated) onSaveUpdated();
    } catch (err: any) {
      setSaveError(err.message || 'Failed to save company to pipeline.');
    } finally {
      setSavingPipeline(false);
    }
  };

  const signals = detailCompany.intentSignals || [];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-mono">
                {detailCompany.category?.name || detailCompany.companyType}
              </span>
              <VerificationBadge status={detailCompany.verificationStatus} />
              {detailCompany.icpFit && (
                <span
                  title={detailCompany.icpFit.reasons?.join('; ')}
                  className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                    detailCompany.icpFit.grade === 'A'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : detailCompany.icpFit.grade === 'B'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  ICP Grade {detailCompany.icpFit.grade} ({detailCompany.icpFit.score}%)
                </span>
              )}
              {signals.length > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <TrendingUp size={11} />
                  {signals.length} Active Signal{signals.length > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">{detailCompany.name}</h2>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
              <span className="flex items-center gap-1">
                <MapPin size={13} className="text-slate-400" />
                {detailCompany.hqCity}, {detailCompany.hqState ? `${detailCompany.hqState}, ` : ''}
                {detailCompany.hqCountry}
              </span>
              {detailCompany.yearEstablished && (
                <span className="flex items-center gap-1 font-mono">
                  <Calendar size={13} className="text-slate-400" />
                  Est. {detailCompany.yearEstablished}
                </span>
              )}
              {detailCompany.employeeCountRange && (
                <span className="flex items-center gap-1">
                  <Users size={13} className="text-slate-400" />
                  {detailCompany.employeeCountRange} Employees
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  if (isWatched) {
                    await api.delete(`/companies/${detailCompany.id}/watch`);
                    setIsWatched(false);
                  } else {
                    await api.post(`/companies/${detailCompany.id}/watch`);
                    setIsWatched(true);
                  }
                } catch (err: any) {
                  alert(err.message || 'Sign in to watch accounts.');
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                isWatched
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Eye size={13} />
              <span>{isWatched ? 'Watching' : 'Follow / Watch'}</span>
            </button>
            <button
              type="button"
              disabled={loadingLookalikes}
              onClick={async () => {
                setLoadingLookalikes(true);
                try {
                  const res = await api.get(`/companies/${detailCompany.id}/lookalikes`);
                  if (res.data?.success) {
                    setLookalikes(res.data.data?.lookalikes || []);
                  }
                } catch (err: any) {
                  alert(err.message || 'Failed to find lookalikes.');
                } finally {
                  setLoadingLookalikes(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Sparkles size={13} />
              <span>{loadingLookalikes ? 'Finding...' : 'Find Lookalikes'}</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {lookalikes && (
          <div className="px-6 py-4 bg-teal-50/40 border-b border-teal-200 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                <Sparkles size={13} className="text-teal-700" />
                Top Lookalike Companies ({lookalikes.length})
              </span>
              <button
                type="button"
                onClick={() => setLookalikes(null)}
                className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Hide Lookalikes
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {lookalikes.slice(0, 6).map((item) => (
                <button
                  key={item.company.id}
                  type="button"
                  onClick={() => {
                    setDetailCompany(item.company);
                    setLookalikes(null);
                    api.get(`/companies/${item.company.id}`).then((r) => {
                      if (r.data?.success) {
                        setDetailCompany(r.data.data);
                        setContacts(r.data.data.contacts || []);
                      }
                    });
                  }}
                  className="text-left p-2.5 rounded-lg bg-white border border-teal-200/80 hover:border-teal-500 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900 truncate">{item.company.name}</span>
                    <span className="text-[10px] font-mono font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded shrink-0">
                      {item.lookalikeScore}%
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {item.matchReasons?.[0] || item.company.hqCountry}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="px-6 border-b border-slate-200 flex space-x-5 overflow-x-auto text-xs font-medium bg-white shrink-0">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'contacts', label: `Decision Makers (${contacts.length})` },
            { id: 'capabilities', label: `Services & Capabilities (${detailCompany.capabilities?.length || 0})` },
            { id: 'products', label: `Products (${(detailCompany.products?.length || 0) + (detailCompany.services?.length || 0)})` },
            { id: 'certifications', label: `Certifications (${detailCompany.certifications?.length || 0})` },
            { id: 'pipeline', label: 'Saved Status & Notes' },
            { id: 'claim', label: 'Claim Profile' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-3 border-b-2 font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'border-teal-600 text-teal-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                  About Company
                </h4>
                <p className="text-sm text-slate-700 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  {detailCompany.description}
                </p>
              </div>

              {/* Intent Signals Preview */}
              {signals.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Buying & Intent Signals
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {signals.map((sig) => (
                      <div key={sig.id} className="p-3.5 rounded-xl border border-indigo-200/80 bg-indigo-50/40 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                            {sig.signalType.replace('_', ' ')}
                          </span>
                          <span className="text-[11px] font-mono text-indigo-700 font-semibold">
                            Strength: {sig.strengthScore}/100
                          </span>
                        </div>
                        <h5 className="text-xs font-bold text-slate-900">{sig.title}</h5>
                        <p className="text-[11px] text-slate-600 leading-relaxed">{sig.summary}</p>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {new Date(sig.signalDate).toLocaleDateString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Data Verification & Source Audit Card */}
              <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-teal-900">
                  <ShieldCheck size={16} className="text-teal-600" />
                  <span>Verification Details</span>
                </div>
                <p className="text-teal-800">
                  <strong>Status:</strong> {detailCompany.verificationStatus}
                  {detailCompany.verificationNotes && ` — ${detailCompany.verificationNotes}`}
                </p>
                <p className="text-teal-700 font-mono text-[11px]">
                  <strong>Data Source:</strong> {detailCompany.dataSource} •{' '}
                  <strong>Last Updated:</strong> {new Date(detailCompany.updatedAt).toLocaleDateString()}
                </p>
              </div>

              {/* Contact & Corporate Info Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1">
                  <span className="text-slate-400 font-semibold uppercase text-[10px]">Website</span>
                  <div className="font-medium text-slate-800 flex items-center gap-1.5">
                    <Globe size={14} className="text-slate-400" />
                    {detailCompany.website ? (
                      <a href={detailCompany.website} target="_blank" rel="noreferrer" className="text-teal-600 hover:underline">
                        {detailCompany.website}
                      </a>
                    ) : (
                      <span className="text-slate-400">Unavailable</span>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1">
                  <span className="text-slate-400 font-semibold uppercase text-[10px]">Public Email</span>
                  <div className="font-medium text-slate-800 flex items-center gap-1.5">
                    <Mail size={14} className="text-slate-400" />
                    {detailCompany.contactEmail ? (
                      <a href={`mailto:${detailCompany.contactEmail}`} className="text-teal-600 hover:underline">
                        {detailCompany.contactEmail}
                      </a>
                    ) : (
                      <span className="text-slate-400">Unavailable</span>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1">
                  <span className="text-slate-400 font-semibold uppercase text-[10px]">Phone</span>
                  <div className="font-medium text-slate-800 flex items-center gap-1.5">
                    <Phone size={14} className="text-slate-400" />
                    <span>{detailCompany.contactPhone || 'Unavailable'}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1">
                  <span className="text-slate-400 font-semibold uppercase text-[10px]">Annual Revenue</span>
                  <div className="font-medium text-slate-800 font-mono">
                    {detailCompany.revenueRange || 'Private / Undisclosed'}
                  </div>
                </div>
              </div>

              {/* Industries Served */}
              {detailCompany.industriesServed && detailCompany.industriesServed.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                    Industries Served
                  </h4>
                  <div className="flex flex-wrap gap-1.5">
                    {detailCompany.industriesServed.map((ind) => (
                      <span key={ind.id} className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-200">
                        {ind.industryName}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* DECISION MAKERS / BUYING COMMITTEE TAB */}
          {activeTab === 'contacts' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Buying Committee &amp; Key Decision Makers
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Grouped by Executive Decision Makers, Procurement &amp; Supply Chain, and Technical Evaluators.
                  </p>
                </div>
              </div>

              {actionNotice && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 size={15} />
                  <span>{actionNotice}</span>
                </div>
              )}

              {revealError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{revealError}</span>
                </div>
              )}

              {contacts.length > 0 ? (
                <div className="space-y-5">
                  {[
                    {
                      title: 'Executive Decision Makers',
                      items: contacts.filter((c) => c.seniority === 'C_LEVEL' || c.seniority === 'VP'),
                    },
                    {
                      title: 'Procurement & Supply Chain',
                      items: contacts.filter(
                        (c) =>
                          c.seniority !== 'C_LEVEL' &&
                          c.seniority !== 'VP' &&
                          /procure|supply|purchas|sourc|business|sales/i.test(c.department)
                      ),
                    },
                    {
                      title: 'Technical Evaluators',
                      items: contacts.filter(
                        (c) =>
                          c.seniority !== 'C_LEVEL' &&
                          c.seniority !== 'VP' &&
                          !/procure|supply|purchas|sourc|business|sales/i.test(c.department)
                      ),
                    },
                  ]
                    .filter((group) => group.items.length > 0)
                    .map((group) => (
                      <div key={group.title} className="space-y-2.5">
                        <h5 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200 pb-1">
                          {group.title} ({group.items.length})
                        </h5>
                        <div className="grid grid-cols-1 gap-3">
                          {group.items.map((contact) => (
                            <div
                              key={contact.id}
                              className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col gap-3"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h5 className="text-sm font-bold text-slate-900">{contact.fullName}</h5>
                                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                      {contact.seniority}
                                    </span>
                                    <span
                                      className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                                        contact.emailStatus === 'VERIFIED'
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : contact.emailStatus === 'BOUNCED'
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                          : 'bg-amber-50 text-amber-700 border-amber-200'
                                      }`}
                                    >
                                      {contact.emailStatus}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600">
                                    {contact.jobTitle} • {contact.department}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-1 font-mono">
                                    <span className="flex items-center gap-1.5">
                                      <Mail size={12} className="text-slate-400" />
                                      <span>{contact.workEmail || 'Unavailable'}</span>
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                      <Phone size={12} className="text-slate-400" />
                                      <span>{contact.directPhone || 'Unavailable'}</span>
                                    </span>
                                    {contact.isRevealed && contact.linkedinUrl && (
                                      <a
                                        href={contact.linkedinUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-teal-600 hover:underline font-sans font-semibold"
                                      >
                                        <Linkedin size={12} />
                                        <span>LinkedIn</span>
                                      </a>
                                    )}
                                  </div>
                                </div>

                                <div className="shrink-0 flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={draftingContactId === contact.id}
                                    onClick={async () => {
                                      setDraftingContactId(contact.id);
                                      setRevealError(null);
                                      try {
                                        const res = await api.post(`/contacts/${contact.id}/draft-outreach`, {});
                                        if (res.data?.success) {
                                          setOutreachDraft({
                                            subject: res.data.data.subject,
                                            body: res.data.data.body,
                                            contactName: contact.fullName,
                                          });
                                        }
                                      } catch (err: any) {
                                        setRevealError(err.message || 'Sign in to draft personalized outreach.');
                                      } finally {
                                        setDraftingContactId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    <Mail size={12} />
                                    <span>{draftingContactId === contact.id ? 'Drafting...' : 'Draft Email'}</span>
                                  </button>
                                  {contact.isRevealed ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => setEnrollContactId(enrollContactId === contact.id ? null : contact.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold cursor-pointer"
                                      >
                                        <Send size={12} />
                                        <span>Add to Sequence</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            const res = await api.post(`/contacts/${contact.id}/report-outdated`, {
                                              reason: 'EMAIL_BOUNCED',
                                            });
                                            if (res.data?.success) {
                                              setActionNotice(res.data.message);
                                              setContacts((prev) =>
                                                prev.map((c) => (c.id === contact.id ? { ...c, emailStatus: 'BOUNCED' } : c))
                                              );
                                            }
                                          } catch (err: any) {
                                            setRevealError(err.message || 'Report failed.');
                                          }
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold cursor-pointer"
                                        title="Report bounced email for automatic 1-credit refund"
                                      >
                                        <Flag size={11} />
                                        <span>Report Bounce</span>
                                      </button>
                                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                                        <Unlock size={12} />
                                        <span>Revealed</span>
                                      </span>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={revealingContactId === contact.id}
                                      onClick={() => handleRevealContact(contact.id)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                                    >
                                      <Lock size={13} />
                                      <span>{revealingContactId === contact.id ? 'Revealing...' : 'Reveal Contact'}</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              {enrollContactId === contact.id && (
                                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                                  {sequencesList.length > 0 ? (
                                    <>
                                      <select
                                        value={selectedSeqId}
                                        onChange={(e) => setSelectedSeqId(e.target.value)}
                                        className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                                      >
                                        {sequencesList.map((seq) => (
                                          <option key={seq.id} value={seq.id}>
                                            {seq.name}
                                          </option>
                                        ))}
                                      </select>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            const res = await api.post(`/sequences/${selectedSeqId}/enroll`, {
                                              contactId: contact.id,
                                            });
                                            if (res.data?.success) {
                                              setActionNotice(res.data.message);
                                              setEnrollContactId(null);
                                            }
                                          } catch (err: any) {
                                            setRevealError(err.message || 'Enrollment failed.');
                                          }
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                                      >
                                        Confirm Enroll
                                      </button>
                                    </>
                                  ) : (
                                    <span className="text-slate-500">
                                      No active sequences yet. Create one in Email Sequences first.
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No decision-maker contacts indexed for this company yet.</p>
              )}

              {outreachDraft && (
                <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/50 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-teal-900">Outreach Draft for {outreachDraft.contactName}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(`Subject: ${outreachDraft.subject}\n\n${outreachDraft.body}`)}
                        className="px-2.5 py-1 rounded bg-white border border-teal-200 text-teal-800 font-semibold cursor-pointer"
                      >
                        Copy Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => setOutreachDraft(null)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                  <div className="font-semibold text-slate-800">Subject: {outreachDraft.subject}</div>
                  <pre className="whitespace-pre-wrap font-sans text-slate-700 bg-white p-3 rounded-lg border border-teal-100 leading-relaxed">
                    {outreachDraft.body}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* CAPABILITIES TAB */}
          {activeTab === 'capabilities' && (
            <div className="space-y-4">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Services & Technical Capabilities
              </h4>
              {detailCompany.capabilities && detailCompany.capabilities.length > 0 ? (
                <div className="grid grid-cols-1 gap-3">
                  {detailCompany.capabilities.map((cap) => (
                    <div key={cap.id} className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-teal-500/50 transition-colors flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                        <Cpu size={16} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <h5 className="text-sm font-bold text-slate-900">{cap.name}</h5>
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                            {cap.capabilityType}
                          </span>
                        </div>
                        {cap.specifications && (
                          <p className="mt-1 text-xs text-slate-600 leading-relaxed font-mono">
                            {cap.specifications}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No specific capabilities listed yet.</p>
              )}
            </div>
          )}

          {/* PRODUCTS & SERVICES TAB */}
          {activeTab === 'products' && (
            <div className="space-y-6">
              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                  Products & Components
                </h4>
                {detailCompany.products && detailCompany.products.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {detailCompany.products.map((p) => (
                      <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-bold text-slate-900">{p.name}</h5>
                          {p.category && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                              {p.category}
                            </span>
                          )}
                        </div>
                        {p.description && (
                          <p className="mt-1 text-xs text-slate-600 leading-relaxed">{p.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic">No products listed.</p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
                  Manufacturing Services
                </h4>
                {detailCompany.services && detailCompany.services.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {detailCompany.services.map((s) => (
                      <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-bold text-slate-900">{s.name}</h5>
                          {s.capabilityLevel && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-teal-50 text-teal-700">
                              {s.capabilityLevel}
                            </span>
                          )}
                        </div>
                        {s.description && (
                          <p className="mt-1 text-xs text-slate-600 leading-relaxed">{s.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 italic">No services listed.</p>
                )}
              </div>
            </div>
          )}

          {/* CERTIFICATIONS TAB */}
          {activeTab === 'certifications' && (
            <div className="space-y-4">
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
                Quality Certifications & Standards
              </h4>
              {detailCompany.certifications && detailCompany.certifications.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detailCompany.certifications.map((cert) => (
                    <div key={cert.id} className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Award size={18} />
                      </div>
                      <div>
                        <h5 className="text-sm font-bold text-slate-900">{cert.name}</h5>
                        {cert.issuingBody && (
                          <p className="text-xs text-slate-500 mt-0.5">Audited by: {cert.issuingBody}</p>
                        )}
                        {cert.validUntil && (
                          <p className="text-[11px] font-mono text-slate-400 mt-1">Valid until: {cert.validUntil}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No certifications listed.</p>
              )}
            </div>
          )}

          {/* PIPELINE / WORKSPACE TAB */}
          {activeTab === 'pipeline' && (
            <form onSubmit={handleSaveToPipeline} className="space-y-4 max-w-lg">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <span className="font-semibold text-slate-800">Saved Status:</span> Save this company to your organization&apos;s list to track evaluation progress, add internal notes, and organize potential partners.
              </div>

              {saveSuccess && (
                <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs flex items-center gap-2">
                  <CheckCircle2 size={16} />
                  <span>Company status and notes updated successfully!</span>
                </div>
              )}

              {saveError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle size={16} />
                  <span>{saveError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Status
                </label>
                <select
                  value={pipelineStatus}
                  onChange={(e) => setPipelineStatus(e.target.value as PipelineStage)}
                  className="block w-full py-2 px-3 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500"
                >
                  <option value="IDENTIFIED">Identified / Shortlisted</option>
                  <option value="EVALUATING">Evaluating</option>
                  <option value="CONTACTED">Contacted</option>
                  <option value="APPROVED">Approved Partner</option>
                  <option value="PARTNER">Partner</option>
                  <option value="SUPPLIER">Supplier</option>
                  <option value="DISQUALIFIED">Disqualified</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={pipelineTags}
                  onChange={(e) => setPipelineTags(e.target.value)}
                  placeholder="e.g. PCB Assembly, High Priority, Q3 Evaluation"
                  className="block w-full py-2 px-3 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Internal Notes
                </label>
                <textarea
                  rows={4}
                  value={pipelineNotes}
                  onChange={(e) => setPipelineNotes(e.target.value)}
                  placeholder="Record discussions, capability evaluation feedback, quotes, or next steps..."
                  className="block w-full py-2 px-3 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <button
                type="submit"
                disabled={savingPipeline}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-medium text-sm transition-all shadow-sm shadow-teal-500/20 disabled:opacity-50 cursor-pointer"
              >
                <Bookmark size={15} />
                <span>{savingPipeline ? 'Saving...' : 'Save Status & Notes'}</span>
              </button>
            </form>
          )}

          {/* CLAIM PROFILE TAB */}
          {activeTab === 'claim' && (
            <div className="space-y-5 max-w-lg">
              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                <div className="font-semibold text-slate-900">Corporate Profile Ownership Claim</div>
                <p>
                  Verify your corporate email address to mark this company profile as <strong>CLAIMED</strong> and route it for administrator verification.
                </p>
              </div>

              {claimMessage && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>{claimMessage}</span>
                </div>
              )}
              {claimError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{claimError}</span>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setClaimSubmitting(true);
                  setClaimMessage(null);
                  setClaimError(null);
                  try {
                    const res = await api.post(`/companies/${detailCompany.id}/claim`, {
                      workEmail: claimWorkEmail,
                      roleAtCompany: claimRole,
                      evidenceNotes: claimNotes || undefined,
                    });
                    if (res.data?.success) {
                      setClaimMessage(res.data.message);
                      if (res.data.data?.devVerificationToken) {
                        setClaimTokenInput(res.data.data.devVerificationToken);
                      }
                    }
                  } catch (err: any) {
                    setClaimError(err.message || 'Sign in with an organization account to claim a company.');
                  } finally {
                    setClaimSubmitting(false);
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Corporate Work Email *</label>
                  <input
                    type="email"
                    required
                    value={claimWorkEmail}
                    onChange={(e) => setClaimWorkEmail(e.target.value)}
                    placeholder={`you@${detailCompany.website?.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] || 'company.com'}`}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Your Role / Title *</label>
                  <input
                    type="text"
                    required
                    value={claimRole}
                    onChange={(e) => setClaimRole(e.target.value)}
                    placeholder="e.g. VP Operations / Authorized Representative"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Supporting Details (Optional)</label>
                  <textarea
                    rows={2}
                    value={claimNotes}
                    onChange={(e) => setClaimNotes(e.target.value)}
                    placeholder="Reference registration number or official contact verification..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={claimSubmitting}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {claimSubmitting ? 'Submitting...' : 'Submit Claim & Send Verification Token'}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                <label className="block font-semibold text-slate-700">Verify Email Token</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={claimTokenInput}
                    onChange={(e) => setClaimTokenInput(e.target.value)}
                    placeholder="Paste verification token..."
                    className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                  <button
                    type="button"
                    disabled={verifyingClaim || !claimTokenInput.trim()}
                    onClick={async () => {
                      setVerifyingClaim(true);
                      setClaimMessage(null);
                      setClaimError(null);
                      try {
                        const res = await api.post('/companies/claims/verify-email', { token: claimTokenInput.trim() });
                        if (res.data?.success) {
                          setClaimMessage(res.data.message);
                          if (onSaveUpdated) onSaveUpdated();
                        }
                      } catch (err: any) {
                        setClaimError(err.message || 'Verification failed.');
                      } finally {
                        setVerifyingClaim(false);
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {verifyingClaim ? 'Verifying...' : 'Verify Token'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>Record ID: {detailCompany.id}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.post('/integrations/crm/push-lead', { companyId: detailCompany.id });
                  alert(res.data?.message || 'Synced to CRM.');
                } catch (err: any) {
                  alert(err.message || 'Sign in and connect CRM in Settings -> CRM Sync.');
                }
              }}
              className="px-3.5 py-2 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 font-semibold transition-colors cursor-pointer"
            >
              Push to CRM
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
