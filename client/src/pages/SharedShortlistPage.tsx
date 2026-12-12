import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Cpu, MapPin, Award, AlertCircle, RefreshCw, ExternalLink } from 'lucide-react';
import api from '../services/api';
import { VerificationBadge } from '../components/common/Badge';

export const SharedShortlistPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [shortlist, setShortlist] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .get(`/shortlists/public/${token}`)
      .then((res) => {
        if (res.data?.success) setShortlist(res.data.data);
      })
      .catch((err: any) => {
        setError(err.message || 'Shared shortlist link unavailable.');
      })
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F7F8FA]">
      <header className="bg-white border-b border-saas-border px-6 py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-saas-primary">
          <Cpu size={18} className="text-saas-accent" />
          <span>VIASET Shared Shortlist</span>
        </Link>
        <Link to="/login" className="text-xs font-semibold text-saas-accent hover:underline">
          Sign In to Workspace
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        {loading ? (
          <div className="bg-white rounded-xl border border-saas-border p-12 text-center">
            <RefreshCw size={22} className="animate-spin text-saas-accent mx-auto mb-2" />
            <p className="text-xs text-saas-secondary">Loading shared supplier shortlist...</p>
          </div>
        ) : error ? (
          <div className="bg-white rounded-xl border border-red-200 p-8 text-center space-y-2">
            <AlertCircle size={24} className="text-red-500 mx-auto" />
            <p className="text-sm font-bold text-saas-primary">Shortlist Unavailable</p>
            <p className="text-xs text-red-700">{error}</p>
          </div>
        ) : shortlist ? (
          <>
            <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-2">
              <span className="text-[10px] font-mono uppercase tracking-wider bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded font-semibold">
                Read-Only Executive Shortlist • Shared by {shortlist.organizationName}
              </span>
              <h1 className="text-2xl font-bold text-saas-primary">{shortlist.title}</h1>
              {shortlist.notes && <p className="text-xs text-saas-secondary">{shortlist.notes}</p>}
              <p className="text-[11px] font-mono text-slate-400">
                Curated by {shortlist.createdByName} • {shortlist.companies?.length || 0} suppliers
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(shortlist.companies || []).map((c: any) => (
                <div key={c.id} className="bg-white rounded-xl border border-saas-border p-5 shadow-xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-saas-primary">{c.name}</h3>
                      <span className="text-[11px] text-saas-secondary">{c.category?.name || c.companyType}</span>
                    </div>
                    <VerificationBadge status={c.verificationStatus} size="sm" />
                  </div>
                  <p className="text-xs text-saas-secondary leading-relaxed">{c.description}</p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-slate-400" />
                      {c.hqCity}, {c.hqCountry}
                    </span>
                    {c.website && (
                      <a href={c.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-teal-700 hover:underline">
                        <ExternalLink size={12} />
                        Website
                      </a>
                    )}
                  </div>
                  {c.certifications?.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {c.certifications.slice(0, 4).map((cert: any) => (
                        <span key={cert.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                          <Award size={10} />
                          {cert.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
};
