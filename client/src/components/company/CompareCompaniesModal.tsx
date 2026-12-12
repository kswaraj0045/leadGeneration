import React from 'react';
import { X, Printer, MapPin, Award, Cpu, Users, TrendingUp } from 'lucide-react';
import { Company } from '../../types';
import { VerificationBadge } from '../common/Badge';

interface CompareCompaniesModalProps {
  companies: Company[];
  onClose: () => void;
}

export const CompareCompaniesModal: React.FC<CompareCompaniesModalProps> = ({ companies, onClose }) => {
  if (!companies || companies.length < 2) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 print:static print:bg-white print:p-0">
      <div className="bg-white rounded-xl border border-saas-border shadow-xl max-w-6xl w-full max-h-[90vh] flex flex-col overflow-hidden print:max-h-none print:shadow-none print:border-0">
        <div className="px-6 py-4 border-b border-saas-border flex items-center justify-between bg-slate-50 print:bg-white">
          <div>
            <h2 className="text-base font-bold text-saas-primary">Side-by-Side Company Comparison Matrix</h2>
            <p className="text-xs text-saas-secondary">
              Comparing {companies.length} suppliers across capabilities, compliance, and buying signals.
            </p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-xs font-semibold text-saas-primary cursor-pointer"
            >
              <Printer size={14} />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto overflow-y-auto p-6">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-saas-border">
                <th className="py-3 px-3 text-saas-secondary font-semibold w-44">Attribute</th>
                {companies.map((c) => (
                  <th key={c.id} className="py-3 px-4 font-bold text-saas-primary align-top min-w-[200px]">
                    <div className="text-sm">{c.name}</div>
                    <div className="text-[11px] font-normal text-saas-secondary mt-0.5">{c.category?.name || c.companyType}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-saas-border">
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary">Verification Status</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4">
                    <VerificationBadge status={c.verificationStatus} size="sm" />
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary">ICP Fit Grade</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4 font-mono">
                    {c.icpFit ? (
                      <span
                        className={`px-2 py-0.5 rounded font-bold border ${
                          c.icpFit.grade === 'A'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : c.icpFit.grade === 'B'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        Grade {c.icpFit.grade} ({c.icpFit.score}%)
                      </span>
                    ) : (
                      <span className="text-slate-400">No active ICP</span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary">Headquarters</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4 text-saas-primary">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-slate-400" />
                      {c.hqCity}, {c.hqCountry}
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary">Scale / Founded</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4 font-mono text-saas-primary">
                    {c.employeeCountRange || 'Undisclosed'} • {c.yearEstablished || '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary align-top">Capabilities &amp; Nodes</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4 align-top">
                    <div className="flex flex-wrap gap-1">
                      {(c.capabilities || []).map((cap) => (
                        <span key={cap.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 font-mono text-[10px]">
                          <Cpu size={10} />
                          {cap.name}
                        </span>
                      ))}
                      {(!c.capabilities || c.capabilities.length === 0) && <span className="text-slate-400">—</span>}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary align-top">Certifications</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4 align-top">
                    <div className="flex flex-wrap gap-1">
                      {(c.certifications || []).map((cert) => (
                        <span key={cert.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono text-[10px]">
                          <Award size={10} />
                          {cert.name}
                        </span>
                      ))}
                      {(!c.certifications || c.certifications.length === 0) && <span className="text-slate-400">—</span>}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary align-top">Products</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4 align-top text-saas-secondary">
                    {(c.products || []).map((p) => p.name).join(', ') || '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-3 font-semibold text-saas-secondary">Signals &amp; Contacts</td>
                {companies.map((c) => (
                  <td key={c.id} className="py-3 px-4">
                    <div className="space-y-1 text-[11px]">
                      <div className="flex items-center gap-1 text-indigo-700 font-mono">
                        <TrendingUp size={11} />
                        {c.intentSignals?.length || 0} intent signals
                      </div>
                      <div className="flex items-center gap-1 text-slate-600">
                        <Users size={11} />
                        {c._count?.contacts ?? c.contacts?.length ?? 0} decision makers
                      </div>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
