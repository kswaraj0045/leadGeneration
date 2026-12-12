import React, { useEffect, useState } from 'react';
import { Send, Plus, Trash2, CheckCircle2, Pause, Play, MessageSquare, Sparkles, RefreshCw } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import api from '../services/api';

export const SequencesPage: React.FC = () => {
  const [sequences, setSequences] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBuilder, setShowBuilder] = useState(false);

  const [seqName, setSeqName] = useState('');
  const [seqDesc, setSeqDesc] = useState('');
  const [steps, setSteps] = useState([
    {
      stepOrder: 1,
      delayDays: 0,
      subjectTemplate: 'Supplier Qualification Inquiry: {{companyName}} ({{capability}})',
      bodyTemplate:
        'Hi {{firstName}},\n\nWe reviewed {{companyName}}\'s capabilities in {{capability}} on VIASET and would love to discuss upcoming qualification schedules.\n\nBook a call: {{bookingLink}}',
    },
  ]);

  const fetchSequences = async () => {
    setLoading(true);
    try {
      const [seqRes, tplRes] = await Promise.all([api.get('/sequences'), api.get('/sequences/templates')]);
      if (seqRes.data?.success) setSequences(seqRes.data.data || []);
      if (tplRes.data?.success) setTemplates(tplRes.data.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSequences();
  }, []);

  const handleUseTemplate = (tpl: any) => {
    setSeqName(tpl.name);
    setSeqDesc(tpl.description);
    setSteps(tpl.steps);
    setShowBuilder(true);
  };

  const handleCreateSequence = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/sequences', {
        name: seqName,
        description: seqDesc || undefined,
        steps: steps.map((s, idx) => ({ ...s, stepOrder: idx + 1 })),
      });
      if (res.data?.success) {
        setShowBuilder(false);
        setSeqName('');
        setSeqDesc('');
        fetchSequences();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to create outreach sequence.');
    }
  };

  const handleEnrollmentAction = async (enrollmentId: string, status: 'PAUSED' | 'ACTIVE' | 'REPLIED') => {
    try {
      await api.patch(`/sequences/enrollments/${enrollmentId}`, { status });
      fetchSequences();
    } catch (err: any) {
      alert(err.message || 'Failed to update enrollment.');
    }
  };

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-saas-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">Email Sequences</h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Automate multi-step outreach using personalization tokens (<code>{'{{firstName}}'}</code>, <code>{'{{companyName}}'}</code>, <code>{'{{capability}}'}</code>) with automatic stop-on-reply.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowBuilder(!showBuilder)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
          >
            <Plus size={14} />
            {showBuilder ? 'Close Builder' : 'New Sequence'}
          </button>
        </div>

        {/* TEMPLATE LIBRARY */}
        {templates.length > 0 && (
          <div className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-saas-secondary flex items-center gap-1.5">
              <Sparkles size={13} className="text-saas-accent" />
              Pre-Built B2B Semiconductor &amp; EMS Template Library
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {templates.map((tpl) => (
                <div key={tpl.id} className="bg-white rounded-xl border border-saas-border p-4 shadow-xs flex flex-col justify-between space-y-3">
                  <div>
                    <div className="text-xs font-bold text-saas-primary">{tpl.name}</div>
                    <p className="text-[11px] text-saas-secondary mt-1">{tpl.description}</p>
                    <span className="inline-block mt-2 text-[10px] font-mono bg-teal-50 text-teal-800 px-2 py-0.5 rounded border border-teal-200">
                      {tpl.steps.length} automated steps
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleUseTemplate(tpl)}
                    className="w-full py-1.5 rounded-lg border border-saas-border hover:bg-slate-50 text-xs font-semibold text-saas-primary cursor-pointer"
                  >
                    Use Template
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SEQUENCE BUILDER */}
        {showBuilder && (
          <form onSubmit={handleCreateSequence} className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4 text-xs">
            <h3 className="text-sm font-bold text-saas-primary">Configure Outreach Sequence</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-saas-primary mb-1">Sequence Name *</label>
                <input
                  type="text"
                  required
                  value={seqName}
                  onChange={(e) => setSeqName(e.target.value)}
                  placeholder="e.g. Q3 Tier-1 EMS Qualification"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-saas-primary mb-1">Description</label>
                <input
                  type="text"
                  value={seqDesc}
                  onChange={(e) => setSeqDesc(e.target.value)}
                  placeholder="Target automotive/industrial PCB assemblers"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-3">
              {steps.map((st, idx) => (
                <div key={idx} className="p-4 rounded-lg bg-saas-bg border border-saas-border space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-saas-primary">Step {idx + 1}</span>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-saas-secondary">Delay (days):</label>
                      <input
                        type="number"
                        min={0}
                        max={90}
                        value={st.delayDays}
                        onChange={(e) => {
                          const next = [...steps];
                          next[idx] = { ...next[idx], delayDays: Number(e.target.value) };
                          setSteps(next);
                        }}
                        className="w-16 px-2 py-1 border border-saas-border rounded bg-white font-mono"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    required
                    value={st.subjectTemplate}
                    onChange={(e) => {
                      const next = [...steps];
                      next[idx] = { ...next[idx], subjectTemplate: e.target.value };
                      setSteps(next);
                    }}
                    placeholder="Email Subject"
                    className="w-full px-3 py-1.5 border border-saas-border rounded bg-white"
                  />
                  <textarea
                    rows={3}
                    required
                    value={st.bodyTemplate}
                    onChange={(e) => {
                      const next = [...steps];
                      next[idx] = { ...next[idx], bodyTemplate: e.target.value };
                      setSteps(next);
                    }}
                    className="w-full px-3 py-1.5 border border-saas-border rounded bg-white resize-none"
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setSteps([
                    ...steps,
                    {
                      stepOrder: steps.length + 1,
                      delayDays: 3,
                      subjectTemplate: 'Follow-up: {{companyName}}',
                      bodyTemplate: 'Hi {{firstName}},\n\nChecking back on our note regarding {{capability}}.',
                    },
                  ])
                }
                className="text-xs font-semibold text-saas-accent hover:underline cursor-pointer"
              >
                + Add Follow-Up Step
              </button>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="px-4 py-2 rounded-lg border border-saas-border text-saas-secondary cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white font-semibold cursor-pointer"
              >
                Save Sequence
              </button>
            </div>
          </form>
        )}

        {/* SEQUENCES LIST */}
        {loading ? (
          <div className="bg-white rounded-xl border border-saas-border p-10 text-center">
            <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Loading sequences...</p>
          </div>
        ) : sequences.length === 0 ? (
          <div className="bg-white rounded-xl border border-saas-border p-10 text-center text-xs text-saas-secondary">
            No sequences created yet. Choose a template above or click <strong>New Sequence</strong>, then enroll revealed decision makers from Discover Companies or Company Profiles.
          </div>
        ) : (
          <div className="space-y-4">
            {sequences.map((seq) => (
              <div key={seq.id} className="bg-white rounded-xl border border-saas-border p-5 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-4 border-b border-saas-border pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Send size={14} className="text-saas-accent" />
                      <h3 className="text-sm font-bold text-saas-primary">{seq.name}</h3>
                      <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-mono text-[10px]">
                        {seq.steps?.length || 0} steps
                      </span>
                    </div>
                    {seq.description && <p className="text-xs text-saas-secondary mt-0.5">{seq.description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete(`/sequences/${seq.id}`);
                      fetchSequences();
                    }}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {/* ENROLLMENTS */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-saas-secondary">
                    Enrolled Contacts ({seq.enrollments?.length || 0})
                  </div>
                  {seq.enrollments?.length > 0 ? (
                    <div className="divide-y divide-saas-border border border-saas-border rounded-lg text-xs">
                      {seq.enrollments.map((en: any) => (
                        <div key={en.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-saas-primary">{en.contact?.fullName}</span>
                            <span className="text-saas-secondary"> • {en.contact?.company?.name}</span>
                            <div className="text-[11px] font-mono text-slate-500">
                              {en.contact?.workEmail} • Step {en.currentStep}/{seq.steps?.length || 1} • Events: {en.events?.map((ev: any) => ev.eventType).join(', ') || 'Queued'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                                en.status === 'REPLIED'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : en.status === 'ACTIVE'
                                  ? 'bg-teal-50 text-teal-700 border-teal-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {en.status}
                            </span>
                            {en.status === 'ACTIVE' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEnrollmentAction(en.id, 'REPLIED')}
                                  className="px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="Simulate prospect reply (auto-stops sequence & sets CONTACTED)"
                                >
                                  <MessageSquare size={11} />
                                  Mark Replied
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEnrollmentAction(en.id, 'PAUSED')}
                                  className="p-1 rounded border border-saas-border text-slate-500 hover:bg-slate-50 cursor-pointer"
                                  title="Pause"
                                >
                                  <Pause size={12} />
                                </button>
                              </>
                            )}
                            {en.status === 'PAUSED' && (
                              <button
                                type="button"
                                onClick={() => handleEnrollmentAction(en.id, 'ACTIVE')}
                                className="p-1 rounded border border-saas-border text-teal-700 hover:bg-teal-50 cursor-pointer"
                                title="Resume"
                              >
                                <Play size={12} />
                              </button>
                            )}
                            {en.status === 'REPLIED' && <CheckCircle2 size={14} className="text-emerald-600" />}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No contacts enrolled yet. Reveal a contact on Discover Companies to add them here.</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
};
