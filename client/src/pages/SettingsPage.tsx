import React, { useState } from 'react';
import { User, Lock, Building2, Bell, Shield, Check } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { PlanBadge } from '../components/common/Badge';

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'profile' | 'organization' | 'security'>('profile');
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  return (
    <AppLayout>
      <div className="p-6 md:p-8 space-y-6 max-w-4xl mx-auto">
        <div className="border-b border-saas-border pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-saas-primary">Settings</h1>
          <p className="text-xs text-saas-secondary mt-0.5">
            Manage your account preferences, security credentials, and organization details.
          </p>
        </div>

        {/* TAB NAVIGATION */}
        <div className="flex border-b border-saas-border gap-6 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
              activeTab === 'profile'
                ? 'border-saas-accent text-saas-accent'
                : 'border-transparent text-saas-secondary hover:text-saas-primary'
            }`}
          >
            User Profile
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('organization')}
            className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
              activeTab === 'organization'
                ? 'border-saas-accent text-saas-accent'
                : 'border-transparent text-saas-secondary hover:text-saas-primary'
            }`}
          >
            Organization
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
              activeTab === 'security'
                ? 'border-saas-accent text-saas-accent'
                : 'border-transparent text-saas-secondary hover:text-saas-primary'
            }`}
          >
            Security & Access
          </button>
        </div>

        {savedSuccess && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <Check size={14} />
            <span>Preferences saved successfully.</span>
          </div>
        )}

        {/* TAB CONTENT */}
        {activeTab === 'profile' && (
          <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-6">
            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-saas-primary mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    defaultValue={user?.fullName || ''}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-saas-primary mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    disabled
                    value={user?.email || ''}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-slate-500 bg-slate-50 cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-saas-primary mb-1">
                  User Role
                </label>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 text-xs font-mono border border-slate-200">
                    {user?.role || 'USER'}
                  </span>
                  <span className="text-xs text-saas-secondary">
                    {user?.role === 'ADMIN'
                      ? 'Full platform administration privileges'
                      : 'Standard enterprise discovery and sourcing access'}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        )}

        {activeTab === 'organization' && (
          <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-saas-border">
              <div>
                <h3 className="text-sm font-bold text-saas-primary">
                  {user?.organization?.name || 'Default Organization'}
                </h3>
                <p className="text-xs text-saas-secondary mt-0.5">
                  Tenant workspace ID: {user?.organizationId || 'Personal Workspace'}
                </p>
              </div>
              {user?.organization?.planCode && (
                <PlanBadge plan={user.organization.planCode} />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-slate-50 border border-saas-border">
                <span className="text-saas-secondary text-[11px] block mb-1">Account Tier</span>
                <span className="font-bold text-saas-primary">{user?.organization?.planCode || 'BASIC'}</span>
              </div>
              <div className="p-4 rounded-lg bg-slate-50 border border-saas-border">
                <span className="text-saas-secondary text-[11px] block mb-1">Data Retention</span>
                <span className="font-bold text-saas-primary">Enterprise Cloud Sync</span>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-5">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-saas-primary">Authentication & Passwords</h3>
              <p className="text-xs text-saas-secondary">
                Manage your enterprise login credentials and active session security.
              </p>
            </div>

            <div className="space-y-3 pt-2 max-w-md">
              <div>
                <label className="block text-xs font-semibold text-saas-primary mb-1">Current Password</label>
                <input
                  type="password"
                  placeholder="••••••••••••"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-saas-primary mb-1">New Password</label>
                <input
                  type="password"
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                />
              </div>
              <button
                type="button"
                onClick={() => alert('Password update preference noted.')}
                className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer mt-2"
              >
                Update Password
              </button>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
};
