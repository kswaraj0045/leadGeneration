import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Cpu } from 'lucide-react';
import { Footer } from '../components/common/Footer';

export const PrivacyPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="bg-white border-b border-saas-border px-6 py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 font-bold text-saas-primary">
          <Cpu size={18} className="text-saas-accent" />
          <span>VIASET</span>
        </Link>
        <div className="flex items-center gap-4 text-xs font-semibold">
          <Link to="/opt-out" className="text-saas-accent hover:underline">Contact Opt-Out</Link>
          <Link to="/login" className="text-saas-primary hover:underline">Sign In</Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto px-6 py-12 space-y-6">
        <div className="bg-white rounded-xl border border-saas-border p-8 space-y-5 shadow-xs">
          <div className="flex items-center gap-2 text-saas-accent text-xs font-mono uppercase font-semibold">
            <ShieldCheck size={16} />
            <span>GDPR, CCPA &amp; DPDP Compliance</span>
          </div>
          <h1 className="text-2xl font-bold text-saas-primary">Privacy Policy &amp; Data Governance</h1>
          <p className="text-sm text-saas-secondary leading-relaxed">
            VIASET processes strictly business-to-business corporate capabilities, public regulatory registrations, and professional work contact information for supply-chain discovery.
          </p>
          <section className="space-y-2 text-xs text-saas-secondary leading-relaxed">
            <h2 className="text-sm font-bold text-saas-primary">1. Lawful Basis &amp; B2B Scope</h2>
            <p>Organization accounts and saved lead workspaces are isolated at the tenant level. Corporate decision-maker emails and direct phone numbers are masked by default and revealed only to authenticated enterprise users with active entitlements.</p>
          </section>
          <section className="space-y-2 text-xs text-saas-secondary leading-relaxed">
            <h2 className="text-sm font-bold text-saas-primary">2. Data Subject Rights &amp; Suppression</h2>
            <p>Under GDPR, CCPA, and India&apos;s Digital Personal Data Protection (DPDP) Act, individuals can request immediate suppression of their corporate contact record at any time via our self-service <Link to="/opt-out" className="text-saas-accent font-semibold hover:underline">Contact Suppression Portal</Link>. Workspace administrators can also export or erase organization records directly from Settings.</p>
          </section>
          <section className="space-y-2 text-xs text-saas-secondary leading-relaxed">
            <h2 className="text-sm font-bold text-saas-primary">3. Security Controls</h2>
            <p>Sensitive integration credentials and webhook signing secrets are encrypted at rest with AES-256-GCM, passwords are salted and hashed with bcrypt, and API access requires scoped authentication keys or HTTP-only signed JWT cookies.</p>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
};
