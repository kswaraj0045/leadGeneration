import React from 'react';
import { Link } from 'react-router-dom';
import { Cpu, FileText } from 'lucide-react';
import { Footer } from '../components/common/Footer';

export const TermsPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="bg-white border-b border-saas-border px-6 py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-saas-primary">
          <Cpu size={18} className="text-saas-accent" />
          <span>VIASET</span>
        </Link>
        <div className="flex items-center gap-4 text-xs font-semibold">
          <Link to="/privacy" className="text-saas-secondary hover:text-saas-primary">Privacy Policy</Link>
          <Link to="/login" className="text-saas-primary hover:underline">Sign In</Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto px-6 py-12 space-y-6">
        <div className="bg-white rounded-xl border border-saas-border p-8 space-y-5 shadow-xs">
          <div className="flex items-center gap-2 text-saas-accent text-xs font-mono uppercase font-semibold">
            <FileText size={16} />
            <span>Enterprise Terms</span>
          </div>
          <h1 className="text-2xl font-bold text-saas-primary">Terms of Service</h1>
          <p className="text-sm text-saas-secondary leading-relaxed">
            These Terms govern business access to the VIASET Semiconductor &amp; Electronics Supply-Chain Intelligence Platform.
          </p>
          <section className="space-y-2 text-xs text-saas-secondary leading-relaxed">
            <h2 className="text-sm font-bold text-saas-primary">1. Permitted B2B Intelligence Usage</h2>
            <p>Revealed business contacts, company profiles, and exported datasets may only be used for legitimate B2B supply-chain evaluation, procurement, and partnership outreach. Automated scraping outside sanctioned API Keys or sending unsolicited bulk consumer spam is prohibited.</p>
          </section>
          <section className="space-y-2 text-xs text-saas-secondary leading-relaxed">
            <h2 className="text-sm font-bold text-saas-primary">2. Verification Status Transparency</h2>
            <p>VIASET distinguishes between Unverified, Claimed, and Administrator-Verified company profiles. Users are responsible for conducting formal supplier audits and NDAs before executing production contracts.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};
