import React, { useState, useEffect } from 'react';
import {
  Bookmark,
  MapPin,
  Trash2,
  Edit3,
  Download,
  FileSpreadsheet,
  Check,
  Tag,
  RefreshCw,
  Search,
  LayoutGrid,
  List,
  TrendingUp,
  UserCheck,
  Clock,
  Send,
  Share2,
  Copy,
  X,
} from 'lucide-react';
import api from '../services/api';
import { SavedCompany, PipelineStage, Company } from '../types';
import { AppLayout } from '../components/layout/AppLayout';
import { VerificationBadge, StageBadge } from '../components/common/Badge';
import { CompanyDetailModal } from '../components/company/CompanyDetailModal';
import { CompareCompaniesModal } from '../components/company/CompareCompaniesModal';

interface TeamMemberOption {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export const SavedWorkspacePage: React.FC = () => {
  const [savedList, setSavedList] = useState<SavedCompany[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchFilter, setSearchFilter] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editStatus, setEditStatus] = useState<PipelineStage>('EVALUATING');
  const [editTags, setEditTags] = useState('');
  const [expandedTimelineId, setExpandedTimelineId] = useState<string | null>(null);
  const [newActivityNote, setNewActivityNote] = useState('');
  const [exporting, setExporting] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shortlistTitle, setShortlistTitle] = useState('Supplier Evaluation Shortlist');
  const [shortlistNotes, setShortlistNotes] = useState('');
  const [createdShareUrl, setCreatedShareUrl] = useState<string | null>(null);

  const fetchSaved = async () => {
    setLoading(true);
    try {
      const params = statusFilter !== 'ALL' ? { status: statusFilter } : {};
      const [savedRes, teamRes] = await Promise.allSettled([
        api.get('/saved', { params }),
        api.get('/saved/team-members'),
      ]);
      if (savedRes.status === 'fulfilled' && savedRes.value.data?.success) {
        setSavedList(savedRes.value.data.data);
      }
      if (teamRes.status === 'fulfilled' && teamRes.value.data?.success) {
        setTeamMembers(teamRes.value.data.data || []);
      }
    } catch (err) {
      console.error('Error fetching saved companies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSaved();
  }, [statusFilter]);

  const handleStartEdit = (saved: SavedCompany) => {
    setEditingId(saved.id);
    setEditNotes(saved.notes || '');
    setEditStatus(saved.status);
    setEditTags(saved.tags || '');
  };

  const handleSaveEdit = async (id: string) => {
    try {
      await api.patch(`/saved/${id}`, {
        status: editStatus,
        notes: editNotes,
        tags: editTags,
      });
      setEditingId(null);
      fetchSaved();
    } catch (err: any) {
      alert(err.message || 'Failed to update pipeline stage.');
    }
  };

  const handleQuickStageChange = async (id: string, status: PipelineStage) => {
    try {
      await api.patch(`/saved/${id}`, { status });
      fetchSaved();
    } catch (err: any) {
      alert(err.message || 'Failed to update stage.');
    }
  };

  const handleAssignOwner = async (savedId: string, ownerUserId: string) => {
    try {
      await api.patch(`/saved/${savedId}/assign`, {
        ownerUserId: ownerUserId || null,
      });
      fetchSaved();
    } catch (err: any) {
      alert(err.message || 'Failed to assign owner.');
    }
  };

  const handleAddActivityNote = async (savedId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!newActivityNote.trim()) return;
    try {
      await api.post(`/saved/${savedId}/activities`, {
        activityType: 'NOTE_ADDED',
        description: newActivityNote.trim(),
      });
      setNewActivityNote('');
      fetchSaved();
    } catch (err: any) {
      alert(err.message || 'Failed to add activity note.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remove company from your saved list?')) return;
    try {
      await api.delete(`/saved/${id}`);
      fetchSaved();
    } catch (err: any) {
      alert(err.message || 'Failed to remove saved company.');
    }
  };

  const handleExport = async (format: 'CSV' | 'EXCEL') => {
    if (savedList.length === 0) return;
    setExporting(true);
    try {
      const res = await api.post(
        `/export/saved?format=${format}`,
        {},
        { responseType: 'blob' }
      );
      const blob = new Blob([res.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `saved_companies_${format.toLowerCase()}.${format === 'EXCEL' ? 'xlsx' : 'csv'}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err: any) {
      alert(err.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const stages: { label: string; value: string }[] = [
    { label: 'All Companies', value: 'ALL' },
    { label: 'Identified', value: 'IDENTIFIED' },
    { label: 'Evaluating', value: 'EVALUATING' },
    { label: 'Contacted', value: 'CONTACTED' },
    { label: 'Approved Partners', value: 'APPROVED' },
    { label: 'Partner', value: 'PARTNER' },
    { label: 'Supplier', value: 'SUPPLIER' },
    { label: 'Disqualified', value: 'DISQUALIFIED' },
    { label: 'Archived', value: 'ARCHIVED' },
  ];

  const kanbanColumns: { title: string; stage: PipelineStage }[] = [
    { title: 'Identified', stage: 'IDENTIFIED' },
    { title: 'Evaluating', stage: 'EVALUATING' },
    { title: 'Contacted', stage: 'CONTACTED' },
    { title: 'Approved', stage: 'APPROVED' },
  ];

  const displayList = savedList.filter((s) => {
    if (!searchFilter.trim()) return true;
    const term = searchFilter.toLowerCase();
    return (
      s.company.name.toLowerCase().includes(term) ||
      s.company.hqCity?.toLowerCase().includes(term) ||
      s.company.hqCountry?.toLowerCase().includes(term) ||
      s.tags?.toLowerCase().includes(term)
    );
  });

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        {/* HEADER */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-saas-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">
              Saved Companies
            </h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Track lead scores, assign owners, review activity history, and manage partner evaluation stages.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {compareIds.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowCompareModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
              >
                Compare ({compareIds.length})
              </button>
            )}
            <button
              type="button"
              disabled={savedList.length === 0}
              onClick={() => {
                setCreatedShareUrl(null);
                setShareModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold shadow-xs disabled:opacity-40 cursor-pointer"
            >
              <Share2 size={13} />
              <span>Share Shortlist</span>
            </button>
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
                  alert(err.message || 'Export failed.');
                } finally {
                  setExporting(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold shadow-xs cursor-pointer"
            >
              <Download size={13} />
              <span>Contacts CSV</span>
            </button>
            <div className="flex items-center rounded-lg border border-saas-border p-0.5 bg-white">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded text-xs font-medium cursor-pointer ${
                  viewMode === 'list' ? 'bg-saas-primary text-white shadow-xs' : 'text-saas-secondary hover:text-saas-primary'
                }`}
                title="List View"
              >
                <List size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`p-1.5 rounded text-xs font-medium cursor-pointer ${
                  viewMode === 'kanban' ? 'bg-saas-primary text-white shadow-xs' : 'text-saas-secondary hover:text-saas-primary'
                }`}
                title="Pipeline Board View"
              >
                <LayoutGrid size={15} />
              </button>
            </div>

            <button
              onClick={() => handleExport('CSV')}
              disabled={exporting || savedList.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold shadow-xs disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
            <button
              onClick={() => handleExport('EXCEL')}
              disabled={exporting || savedList.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-saas-primary text-xs font-semibold shadow-xs disabled:opacity-40 transition-colors cursor-pointer"
            >
              <FileSpreadsheet size={13} />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* CONTROLS: SEARCH & STAGE TABS */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-xl border border-saas-border shadow-xs">
          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-saas-secondary pointer-events-none" />
            <input
              type="text"
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Filter saved companies..."
              className="w-full pl-8 pr-3 py-1.5 bg-saas-bg border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent focus:bg-white"
            />
          </div>

          {viewMode === 'list' && (
            <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
              {stages.map((st) => (
                <button
                  key={st.value}
                  onClick={() => setStatusFilter(st.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === st.value
                      ? 'bg-saas-primary text-white shadow-xs'
                      : 'bg-white text-saas-secondary hover:text-saas-primary hover:bg-slate-50'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* CONTENT */}
        {loading ? (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center">
            <RefreshCw size={24} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Loading saved companies...</p>
          </div>
        ) : displayList.length > 0 ? (
          viewMode === 'kanban' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {kanbanColumns.map((col) => {
                const colItems = displayList.filter((i) => i.status === col.stage);
                return (
                  <div key={col.stage} className="bg-slate-50 rounded-xl border border-saas-border p-3 space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-saas-border">
                      <span className="text-xs font-bold text-saas-primary uppercase tracking-wider">
                        {col.title}
                      </span>
                      <span className="text-[11px] font-mono bg-white border border-saas-border px-1.5 py-0.5 rounded text-saas-secondary">
                        {colItems.length}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {colItems.map((item) => (
                        <div key={item.id} className="bg-white rounded-lg border border-saas-border p-3 shadow-xs space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedCompany(item.company)}
                              className="text-xs font-bold text-saas-primary hover:text-saas-accent text-left cursor-pointer"
                            >
                              {item.company.name}
                            </button>
                            {typeof item.leadScore === 'number' && (
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 shrink-0">
                                {item.leadScore}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-saas-secondary">
                            {item.company.hqCity}, {item.company.hqCountry}
                          </div>
                          <select
                            value={item.status}
                            onChange={(e) => handleQuickStageChange(item.id, e.target.value as PipelineStage)}
                            className="w-full px-2 py-1 text-[11px] bg-saas-bg border border-saas-border rounded font-mono text-saas-primary"
                          >
                            {stages
                              .filter((s) => s.value !== 'ALL')
                              .map((s) => (
                                <option key={s.value} value={s.value}>
                                  {s.label}
                                </option>
                              ))}
                          </select>
                        </div>
                      ))}
                      {colItems.length === 0 && (
                        <p className="text-[11px] text-slate-400 text-center py-6">No companies</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {displayList.map((item) => {
                const isEditing = editingId === item.id;
                const timelineOpen = expandedTimelineId === item.id;
                const company = item.company;

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl border border-saas-border p-5 shadow-xs hover:border-slate-300 transition-all flex flex-col space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="checkbox"
                            checked={compareIds.includes(company.id)}
                            disabled={!compareIds.includes(company.id) && compareIds.length >= 4}
                            onChange={() =>
                              setCompareIds((prev) =>
                                prev.includes(company.id)
                                  ? prev.filter((id) => id !== company.id)
                                  : [...prev, company.id]
                              )
                            }
                            className="accent-teal-600 cursor-pointer"
                            title="Select 2-4 companies to compare"
                          />
                          <h3
                            onClick={() => setSelectedCompany(company)}
                            className="text-base font-bold text-saas-primary hover:text-saas-accent cursor-pointer transition-colors"
                          >
                            {company.name}
                          </h3>
                          <VerificationBadge status={company.verificationStatus} size="sm" />
                          <StageBadge stage={item.status} size="sm" />
                          {typeof item.leadScore === 'number' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                              Score: {item.leadScore}/100
                            </span>
                          )}
                          {company.intentSignals && company.intentSignals.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                              <TrendingUp size={10} />
                              {company.intentSignals[0].signalType.replace('_', ' ')}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-saas-secondary">
                          <span className="flex items-center gap-1">
                            <MapPin size={12} className="text-slate-400" />
                            {company.hqCity}, {company.hqCountry}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <UserCheck size={12} className="text-slate-400" />
                            <span>Owner:</span>
                            <select
                              value={item.ownerUserId || ''}
                              onChange={(e) => handleAssignOwner(item.id, e.target.value)}
                              className="px-2 py-0.5 bg-slate-50 border border-saas-border rounded text-[11px] text-saas-primary focus:outline-none focus:border-saas-accent"
                            >
                              <option value="">Unassigned</option>
                              {teamMembers.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.fullName}
                                </option>
                              ))}
                            </select>
                          </span>
                        </div>

                        <p className="text-xs text-saas-secondary max-w-3xl leading-relaxed">
                          {company.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await api.post('/integrations/crm/push-lead', { companyId: company.id });
                              alert(res.data?.message || 'Synced to CRM.');
                              fetchSaved();
                            } catch (err: any) {
                              alert(err.message || 'Connect HubSpot CRM in Settings -> CRM Sync first.');
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800 cursor-pointer"
                        >
                          Push to CRM
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedCompany(company)}
                          className="px-2.5 py-1.5 rounded-lg border border-saas-border hover:bg-slate-50 text-xs font-semibold text-saas-primary cursor-pointer"
                        >
                          View Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedTimelineId(timelineOpen ? null : item.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-saas-border hover:bg-slate-50 text-xs font-semibold text-saas-primary flex items-center gap-1 cursor-pointer"
                        >
                          <Clock size={13} className="text-saas-secondary" />
                          <span>Activity ({item.activities?.length || 0})</span>
                        </button>
                        <button
                          onClick={() => (isEditing ? setEditingId(null) : handleStartEdit(item))}
                          className="px-2.5 py-1.5 rounded-lg border border-saas-border hover:bg-slate-50 text-xs font-semibold text-saas-primary flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Edit3 size={13} className="text-saas-secondary" />
                          <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                        </button>
                        <button
                          onClick={() => handleDelete(item.id)}
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove from saved list"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* ACTIVITY TIMELINE DRAWER */}
                    {timelineOpen && (
                      <div className="pt-3 border-t border-saas-border bg-slate-50/70 p-4 rounded-lg space-y-3">
                        <h4 className="text-xs font-bold text-saas-primary">Lead Activity Timeline</h4>
                        <form onSubmit={(e) => handleAddActivityNote(item.id, e)} className="flex gap-2">
                          <input
                            type="text"
                            value={newActivityNote}
                            onChange={(e) => setNewActivityNote(e.target.value)}
                            placeholder="Log a call, meeting update, or follow-up note..."
                            className="flex-1 px-3 py-1.5 bg-white border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                          />
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Send size={12} />
                            <span>Log</span>
                          </button>
                        </form>
                        {item.activities && item.activities.length > 0 ? (
                          <div className="space-y-2 max-h-48 overflow-y-auto">
                            {item.activities.map((act) => (
                              <div key={act.id} className="flex items-start justify-between text-[11px] bg-white px-3 py-2 rounded border border-saas-border">
                                <div>
                                  <span className="font-mono font-semibold text-teal-700 mr-2">{act.activityType}</span>
                                  <span className="text-saas-primary">{act.description}</span>
                                  {act.user && <span className="text-slate-400 ml-2">by {act.user.fullName}</span>}
                                </div>
                                <span className="text-slate-400 font-mono shrink-0 ml-3">
                                  {new Date(act.createdAt).toLocaleDateString()}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-saas-secondary">No activity recorded yet.</p>
                        )}
                      </div>
                    )}

                    {/* INLINE EDIT FORM */}
                    {isEditing ? (
                      <div className="pt-4 border-t border-saas-border bg-slate-50/70 p-4 rounded-lg space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-saas-primary mb-1">
                              Company Status
                            </label>
                            <select
                              value={editStatus}
                              onChange={(e) => setEditStatus(e.target.value as PipelineStage)}
                              className="w-full px-3 py-1.5 text-xs bg-white border border-saas-border rounded-lg font-mono focus:outline-none focus:border-saas-accent"
                            >
                              <option value="IDENTIFIED">IDENTIFIED (Shortlisted)</option>
                              <option value="EVALUATING">EVALUATING (Under Evaluation)</option>
                              <option value="CONTACTED">CONTACTED (Initial Contact)</option>
                              <option value="APPROVED">APPROVED (Approved Partner)</option>
                              <option value="PARTNER">PARTNER (Strategic Partner)</option>
                              <option value="SUPPLIER">SUPPLIER (Active Supplier)</option>
                              <option value="DISQUALIFIED">DISQUALIFIED (Not a Fit)</option>
                              <option value="ARCHIVED">ARCHIVED (Archived)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-saas-primary mb-1">
                              Project Tags (comma-separated)
                            </label>
                            <input
                              type="text"
                              value={editTags}
                              onChange={(e) => setEditTags(e.target.value)}
                              placeholder="e.g. PCB Assembly, Q3 Pilot, Priority"
                              className="w-full px-3 py-1.5 text-xs bg-white border border-saas-border rounded-lg focus:outline-none focus:border-saas-accent"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-saas-primary mb-1">
                            Internal Notes
                          </label>
                          <textarea
                            rows={3}
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Document meetings, capability feedback, quotes, or evaluation notes..."
                            className="w-full px-3 py-2 text-xs bg-white border border-saas-border rounded-lg focus:outline-none focus:border-saas-accent resize-none"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1.5 rounded-lg border border-saas-border text-xs text-saas-secondary hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(item.id)}
                            className="px-4 py-1.5 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Check size={13} />
                            Save Changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      (item.notes || item.tags) && (
                        <div className="pt-3 border-t border-saas-border flex flex-col md:flex-row md:items-center justify-between text-xs gap-2">
                          {item.notes && (
                            <div className="text-slate-600 bg-slate-50 px-3 py-1.5 rounded border border-saas-border max-w-2xl font-mono text-[11px]">
                              <strong>Notes:</strong> {item.notes}
                            </div>
                          )}
                          {item.tags && (
                            <div className="flex flex-wrap gap-1">
                              {item.tags.split(',').map((tag, idx) => (
                                <span
                                  key={idx}
                                  className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                                >
                                  <Tag size={10} className="text-teal-600" />
                                  {tag.trim()}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center max-w-lg mx-auto">
            <Bookmark size={36} className="text-saas-accent mx-auto mb-3 opacity-50" />
            <h3 className="text-base font-bold text-saas-primary">No Saved Companies</h3>
            <p className="text-xs text-saas-secondary mt-1 mb-4">
              Explore the company directory or use company matching to find and save relevant partners.
            </p>
            <a
              href="/app/discovery"
              className="inline-block px-4 py-2 rounded-lg bg-saas-accent text-white text-xs font-semibold hover:bg-teal-700 transition-colors"
            >
              Discover Companies
            </a>
          </div>
        )}
      </div>

      {/* DETAIL MODAL */}
      {selectedCompany && (
        <CompanyDetailModal
          company={selectedCompany}
          onClose={() => setSelectedCompany(null)}
          onSaveUpdated={() => fetchSaved()}
        />
      )}

      {showCompareModal && (
        <CompareCompaniesModal
          companies={savedList.map((s) => s.company).filter((c) => compareIds.includes(c.id))}
          onClose={() => setShowCompareModal(false)}
        />
      )}

      {shareModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-saas-border max-w-md w-full p-6 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-saas-primary">Share Read-Only Supplier Shortlist</h3>
              <button type="button" onClick={() => setShareModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {createdShareUrl ? (
              <div className="space-y-3">
                <p className="text-saas-secondary">Anyone with this link can view this read-only shortlist without signing in:</p>
                <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-lg border border-saas-border font-mono text-[11px]">
                  <span className="truncate">{createdShareUrl}</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(createdShareUrl)}
                    className="inline-flex items-center gap-1 text-teal-700 font-sans font-semibold shrink-0 cursor-pointer"
                  >
                    <Copy size={12} />
                    Copy
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const companyIdsToShare =
                    compareIds.length > 0 ? compareIds : displayList.slice(0, 10).map((s) => s.company.id);
                  const res = await api.post('/shortlists', {
                    title: shortlistTitle,
                    notes: shortlistNotes || undefined,
                    companyIds: companyIdsToShare,
                    expiresInDays: 30,
                  });
                  if (res.data?.success && res.data.data?.token) {
                    setCreatedShareUrl(`${window.location.origin}/share/${res.data.data.token}`);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Shortlist Title *</label>
                  <input
                    type="text"
                    required
                    value={shortlistTitle}
                    onChange={(e) => setShortlistTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">Notes for Stakeholders (Optional)</label>
                  <textarea
                    rows={2}
                    value={shortlistNotes}
                    onChange={(e) => setShortlistNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg resize-none"
                  />
                </div>
                <p className="text-[11px] text-saas-secondary">
                  Sharing {compareIds.length > 0 ? `${compareIds.length} selected` : `top ${Math.min(10, displayList.length)} filtered`} companies.
                </p>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShareModalOpen(false)} className="px-3 py-1.5 rounded-lg border border-saas-border cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" className="px-4 py-1.5 rounded-lg bg-saas-accent text-white font-semibold cursor-pointer">
                    Create Share Link
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </AppLayout>
  );
};
