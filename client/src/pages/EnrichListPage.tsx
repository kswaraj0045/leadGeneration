import React, { useState } from 'react';
import { FileUp, Download, FileSpreadsheet, CheckCircle2, AlertCircle, RefreshCw, Lock } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import api from '../services/api';

const SAMPLE_LIST = `companyName,website
Kaynes Semicon Private Limited,https://www.kaynestechnology.net
Semi-Conductor Laboratory (SCL),https://www.scl.gov.in
Unknown Fab Co,https://unknown-example-fab.io`;

export const EnrichListPage: React.FC = () => {
  const [csvContent, setCsvContent] = useState(SAMPLE_LIST);
  const [autoReveal, setAutoReveal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    rows: any[];
    summary: { totalInput: number; matchedCount: number; revealedCount: number };
  } | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setCsvContent(ev.target.result);
      }
    };
    reader.readAsText(file);
  };

  const handleEnrich = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/enrich/preview', {
        csvContent,
        autoRevealTopContact: autoReveal,
      });
      if (res.data?.success) {
        setResult(res.data.data);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to enrich CSV list.');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (format: 'CSV' | 'EXCEL') => {
    if (!result?.rows?.length) return;
    setExporting(true);
    try {
      const res = await api.post(
        `/enrich/export?format=${format}`,
        { rows: result.rows },
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', `viaset_enriched_list.${format === 'EXCEL' ? 'xlsx' : 'csv'}`);
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      alert(err.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-saas-border pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-saas-primary">Enrich My List</h1>
            <p className="text-xs text-saas-secondary mt-0.5">
              Upload a CSV of company names or domains to append verified firmographics, certifications, signals, and decision makers.
            </p>
          </div>
          {result && result.rows.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExport('CSV')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-xs font-semibold text-saas-primary cursor-pointer"
              >
                <Download size={13} />
                Export CSV
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => handleExport('EXCEL')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-xs font-semibold text-saas-primary cursor-pointer"
              >
                <FileSpreadsheet size={13} />
                Export Excel
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleEnrich} className="bg-white rounded-xl border border-saas-border p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <label className="font-semibold text-saas-primary">CSV Input (Columns: companyName, website / domain)</label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-saas-bg hover:bg-slate-100 cursor-pointer font-semibold text-saas-primary">
                <FileUp size={13} />
                <span>Upload .csv File</span>
                <input type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setCsvContent(SAMPLE_LIST)}
                className="text-saas-accent font-semibold hover:underline cursor-pointer"
              >
                Reset Sample
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={csvContent}
            onChange={(e) => setCsvContent(e.target.value)}
            placeholder="companyName,website&#10;Kaynes Semicon,kaynestechnology.net"
            className="w-full p-3 font-mono text-xs bg-saas-bg border border-saas-border rounded-lg focus:outline-none focus:border-saas-accent"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-saas-primary cursor-pointer">
              <input
                type="checkbox"
                checked={autoReveal}
                onChange={(e) => setAutoReveal(e.target.checked)}
                className="accent-teal-600"
              />
              <Lock size={13} className="text-saas-accent" />
              <span>Auto-reveal top decision maker for matched accounts (uses 1 credit per unrevealed contact)</span>
            </label>

            <button
              type="submit"
              disabled={loading || !csvContent.trim()}
              className="px-5 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
              <span>{loading ? 'Enriching...' : 'Match & Enrich List'}</span>
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          )}
        </form>

        {result && (
          <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
            <div className="px-5 py-3 border-b border-saas-border bg-saas-bg flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-saas-primary">
                Enrichment Results ({result.summary.matchedCount} / {result.summary.totalInput} matched)
              </span>
              <span className="font-mono text-saas-secondary">
                Contacts auto-revealed: {result.summary.revealedCount}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-saas-border text-xs">
                <thead className="bg-slate-50 text-saas-secondary">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Input Row</th>
                    <th className="px-4 py-2.5 text-left">Match</th>
                    <th className="px-4 py-2.5 text-left">Matched Account &amp; Location</th>
                    <th className="px-4 py-2.5 text-left">Capabilities / Certs</th>
                    <th className="px-4 py-2.5 text-left">Top Decision Maker</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-saas-border">
                  {result.rows.map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-saas-primary">{r.inputName}</div>
                        <div className="text-[11px] font-mono text-saas-secondary">{r.inputDomain}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                            r.matched
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {r.matched ? r.matchMethod : 'UNMATCHED'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-saas-primary">{r.companyName}</div>
                        <div className="text-[11px] text-saas-secondary">
                          {r.location} • {r.verificationStatus}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-saas-secondary max-w-xs truncate">
                        {r.capabilities || r.certifications || '—'}
                      </td>
                      <td className="px-4 py-3">
                        {r.topContactName ? (
                          <div>
                            <div className="font-semibold text-saas-primary">{r.topContactName}</div>
                            <div className="text-[11px] font-mono text-slate-600">{r.topContactEmail || 'Masked'}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">No contact</span>
                        )}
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
