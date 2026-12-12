import React, { useState, useEffect } from 'react';
import { Check, AlertCircle, UserPlus, Trash2, Copy, Key, Webhook, Link2, Target, ShieldOff } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { PlanBadge } from '../components/common/Badge';
import api from '../services/api';

export const SettingsPage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'profile' | 'organization' | 'icp' | 'exclusions' | 'team' | 'developers' | 'crm' | 'security'>('profile');

  // ICP Profile & Exclusions state
  const [icpProfiles, setIcpProfiles] = useState<any[]>([]);
  const [icpName, setIcpName] = useState('Tier-1 Electronics & OSAT ICP');
  const [icpCategories, setIcpCategories] = useState('Semiconductor Foundry, PCB Assembly & EMS');
  const [icpCountries, setIcpCountries] = useState('India, Taiwan, Germany');
  const [icpCapabilities, setIcpCapabilities] = useState('SMT, PCB Assembly, 28nm');
  const [icpCerts, setIcpCerts] = useState('ISO 9001, IATF 16949');
  const [icpMessage, setIcpMessage] = useState<string | null>(null);

  const [exclusions, setExclusions] = useState<any[]>([]);
  const [exclusionDomainsText, setExclusionDomainsText] = useState('');
  const [exclusionReason, setExclusionReason] = useState('Existing Customer');

  const fetchIcpAndExclusions = async () => {
    try {
      const [icpRes, excRes] = await Promise.all([api.get('/org/icp'), api.get('/org/exclusions')]);
      if (icpRes.data?.success) setIcpProfiles(icpRes.data.data || []);
      if (excRes.data?.success) setExclusions(excRes.data.data || []);
    } catch {
      // ignore
    }
  };

  // Developers (API Keys + Webhooks) & CRM state
  const [apiKeys, setApiKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookDesc, setWebhookDesc] = useState('');
  const [webhookEvents, setWebhookEvents] = useState<string[]>(['lead.saved', 'contact.revealed', 'rfq.matched']);
  const [createdWebhookSecret, setCreatedWebhookSecret] = useState<string | null>(null);

  const [crmStatus, setCrmStatus] = useState<any | null>(null);
  const [crmAccessToken, setCrmAccessToken] = useState('');
  const [crmPortalId, setCrmPortalId] = useState('');
  const [crmMappingText, setCrmMappingText] = useState('');
  const [crmMessage, setCrmMessage] = useState<string | null>(null);

  const fetchDevAndCrm = async () => {
    try {
      const [keysRes, hooksRes, crmRes] = await Promise.all([
        api.get('/integrations/api-keys'),
        api.get('/integrations/webhooks'),
        api.get('/integrations/crm'),
      ]);
      if (keysRes.data?.success) setApiKeys(keysRes.data.data || []);
      if (hooksRes.data?.success) setWebhooks(hooksRes.data.data || []);
      if (crmRes.data?.success) {
        setCrmStatus(crmRes.data.data);
        setCrmMappingText(JSON.stringify(crmRes.data.data?.integration?.fieldMapping || {}, null, 2));
      }
    } catch {
      // ignore unauthenticated
    }
  };

  const canManageTeam = user?.role === 'COMPANY_ADMIN' || user?.role === 'ADMIN';
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'COMPANY_USER' | 'COMPANY_ADMIN'>('COMPANY_USER');
  const [inviting, setInviting] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);

  const fetchTeamData = async () => {
    if (!canManageTeam) return;
    try {
      const res = await api.get('/org/invites');
      if (res.data?.success) {
        setTeamMembers(res.data.data?.members || []);
        setInvites(res.data.data?.invites || []);
      }
    } catch {
      // Ignore if unavailable
    }
  };

  useEffect(() => {
    if (activeTab === 'team' && canManageTeam) {
      fetchTeamData();
    }
    if ((activeTab === 'developers' || activeTab === 'crm') && canManageTeam) {
      fetchDevAndCrm();
    }
    if (activeTab === 'icp' || activeTab === 'exclusions') {
      fetchIcpAndExclusions();
    }
  }, [activeTab, canManageTeam]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviting(true);
    setInviteFeedback(null);
    setInviteError(null);
    setLatestInviteUrl(null);
    try {
      const res = await api.post('/org/invites', { email: inviteEmail, role: inviteRole });
      if (res.data?.success) {
        setInviteFeedback(`Invitation created for ${inviteEmail}.`);
        setLatestInviteUrl(res.data.data?.inviteUrl || null);
        setInviteEmail('');
        fetchTeamData();
      }
    } catch (err: any) {
      setInviteError(err.message || 'Failed to send invitation.');
    } finally {
      setInviting(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await api.delete(`/org/invites/${inviteId}`);
      fetchTeamData();
    } catch (err: any) {
      alert(err.message || 'Failed to revoke invite.');
    }
  };

  // Profile form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [bookingLink, setBookingLink] = useState(user?.bookingLink || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.fullName) {
      setFullName(user.fullName);
    }
    if (user?.bookingLink !== undefined) {
      setBookingLink(user.bookingLink || '');
    }
  }, [user?.fullName, user?.bookingLink]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);

    if (fullName.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await api.put('/auth/profile', {
        fullName: fullName.trim(),
        bookingLink: bookingLink.trim(),
      });
      if (res.data?.success) {
        await refreshProfile();
        setProfileSuccess('Profile updated successfully.');
      }
    } catch (err: any) {
      setProfileError(err?.response?.data?.message || err?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Current password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await api.put('/auth/password', {
        currentPassword,
        newPassword,
      });
      if (res.data?.success) {
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordSuccess('Password updated successfully.');
      }
    } catch (err: any) {
      setPasswordError(err?.response?.data?.message || err?.message || 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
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
            onClick={() => setActiveTab('icp')}
            className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
              activeTab === 'icp'
                ? 'border-saas-accent text-saas-accent'
                : 'border-transparent text-saas-secondary hover:text-saas-primary'
            }`}
          >
            ICP Profile
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('exclusions')}
            className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
              activeTab === 'exclusions'
                ? 'border-saas-accent text-saas-accent'
                : 'border-transparent text-saas-secondary hover:text-saas-primary'
            }`}
          >
            Exclude Customers
          </button>
          {canManageTeam && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('team')}
                className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'team'
                    ? 'border-saas-accent text-saas-accent'
                    : 'border-transparent text-saas-secondary hover:text-saas-primary'
                }`}
              >
                Team &amp; Invites
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('developers')}
                className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'developers'
                    ? 'border-saas-accent text-saas-accent'
                    : 'border-transparent text-saas-secondary hover:text-saas-primary'
                }`}
              >
                API Keys &amp; Webhooks
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('crm')}
                className={`pb-2.5 transition-colors cursor-pointer border-b-2 ${
                  activeTab === 'crm'
                    ? 'border-saas-accent text-saas-accent'
                    : 'border-transparent text-saas-secondary hover:text-saas-primary'
                }`}
              >
                CRM Sync
              </button>
            </>
          )}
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

        {/* TAB CONTENT */}
        {activeTab === 'profile' && (
          <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4">
            {profileSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <Check size={14} />
                <span>{profileSuccess}</span>
              </div>
            )}
            {profileError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle size={14} />
                <span>{profileError}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-saas-primary mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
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
                  Booking / Calendar Link (used in <code>{'{{bookingLink}}'}</code> email sequences)
                </label>
                <input
                  type="url"
                  value={bookingLink}
                  onChange={(e) => setBookingLink(e.target.value)}
                  placeholder="https://cal.com/your-name/15min"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                />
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
                  disabled={savingProfile}
                  className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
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
                <span className="text-saas-secondary text-[11px] block mb-1">Country</span>
                <span className="font-bold text-saas-primary">{user?.organization?.country || 'India'}</span>
              </div>
            </div>

            {canManageTeam && (
              <div className="pt-4 border-t border-saas-border space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-saas-primary">
                  GDPR / CCPA / DPDP Data Portability &amp; Erasure
                </h4>
                <p className="text-xs text-saas-secondary">
                  Export your organization&apos;s workspace data (leads, searches, RFQs, and ledger) or permanently delete your organization workspace.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await api.get('/compliance/org-export', { responseType: 'blob' });
                      const url = window.URL.createObjectURL(new Blob([res.data]));
                      const a = document.createElement('a');
                      a.href = url;
                      a.setAttribute('download', `viaset-org-export.json`);
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                    }}
                    className="px-3.5 py-2 rounded-lg border border-saas-border bg-white hover:bg-slate-50 text-xs font-semibold text-saas-primary cursor-pointer"
                  >
                    Download Organization JSON Export
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const confirmation = prompt('Type DELETE to permanently erase your organization workspace and all user accounts:');
                      if (confirmation !== 'DELETE') return;
                      try {
                        await api.delete('/compliance/org-data', { data: { confirmation } });
                        window.location.href = '/';
                      } catch (err: any) {
                        alert(err.message || 'Workspace deletion failed.');
                      }
                    }}
                    className="px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 cursor-pointer"
                  >
                    Erase Organization Workspace
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'icp' && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <Target size={16} className="text-saas-accent" />
                <div>
                  <h3 className="text-sm font-bold text-saas-primary">Ideal Customer Profile (ICP) &amp; Auto-Grading</h3>
                  <p className="text-saas-secondary">
                    Companies matching your active ICP automatically receive an <strong>A / B / C</strong> Fit Grade across Discover Companies and Profiles.
                  </p>
                </div>
              </div>

              {icpMessage && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">{icpMessage}</div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setIcpMessage(null);
                  const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
                  try {
                    const res = await api.post('/org/icp', {
                      name: icpName,
                      isActive: true,
                      targetCategories: split(icpCategories),
                      targetCountries: split(icpCountries),
                      requiredCapabilities: split(icpCapabilities),
                      requiredCertifications: split(icpCerts),
                    });
                    if (res.data?.success) {
                      setIcpMessage(res.data.message);
                      fetchIcpAndExclusions();
                    }
                  } catch (err: any) {
                    alert(err.message || 'Failed to save ICP profile.');
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block font-semibold text-saas-primary mb-1">ICP Name *</label>
                  <input
                    type="text"
                    required
                    value={icpName}
                    onChange={(e) => setIcpName(e.target.value)}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-saas-primary mb-1">Target Categories (comma-separated)</label>
                    <input
                      type="text"
                      value={icpCategories}
                      onChange={(e) => setIcpCategories(e.target.value)}
                      className="w-full px-3 py-2 border border-saas-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-saas-primary mb-1">Target Countries (comma-separated)</label>
                    <input
                      type="text"
                      value={icpCountries}
                      onChange={(e) => setIcpCountries(e.target.value)}
                      className="w-full px-3 py-2 border border-saas-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-saas-primary mb-1">Required Capabilities</label>
                    <input
                      type="text"
                      value={icpCapabilities}
                      onChange={(e) => setIcpCapabilities(e.target.value)}
                      className="w-full px-3 py-2 border border-saas-border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-saas-primary mb-1">Required Certifications</label>
                    <input
                      type="text"
                      value={icpCerts}
                      onChange={(e) => setIcpCerts(e.target.value)}
                      className="w-full px-3 py-2 border border-saas-border rounded-lg"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white font-semibold cursor-pointer"
                >
                  Save &amp; Activate ICP
                </button>
              </form>
            </div>

            {icpProfiles.length > 0 && (
              <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
                <div className="px-5 py-3 border-b border-saas-border bg-saas-bg text-xs font-bold text-saas-primary">
                  Saved Organization ICPs ({icpProfiles.length})
                </div>
                <div className="divide-y divide-saas-border text-xs">
                  {icpProfiles.map((icp) => (
                    <div key={icp.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 font-bold text-saas-primary">
                          <span>{icp.name}</span>
                          {icp.isActive && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-saas-secondary mt-0.5">
                          Countries: {icp.targetCountries?.join(', ') || 'Any'} • Certs: {icp.requiredCertifications?.join(', ') || 'Any'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!icp.isActive && (
                          <button
                            type="button"
                            onClick={async () => {
                              await api.patch(`/org/icp/${icp.id}/activate`);
                              fetchIcpAndExclusions();
                            }}
                            className="px-2.5 py-1 rounded border border-saas-border hover:bg-slate-50 font-semibold cursor-pointer"
                          >
                            Set Active
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await api.delete(`/org/icp/${icp.id}`);
                            fetchIcpAndExclusions();
                          }}
                          className="text-red-600 hover:underline font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'exclusions' && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4 text-xs">
              <div className="flex items-center gap-2">
                <ShieldOff size={16} className="text-amber-600" />
                <div>
                  <h3 className="text-sm font-bold text-saas-primary">Exclude Existing Customers (&ldquo;Do Not Prospect&rdquo;)</h3>
                  <p className="text-saas-secondary">
                    Paste website domains (one per line or comma-separated) to hide existing customers or competitors from Discover Companies and Partner Matching.
                  </p>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await api.post('/org/exclusions', {
                    domainsText: exclusionDomainsText,
                    reason: exclusionReason,
                  });
                  if (res.data?.success) {
                    setExclusionDomainsText('');
                    fetchIcpAndExclusions();
                  }
                }}
                className="space-y-3"
              >
                <textarea
                  rows={4}
                  required
                  value={exclusionDomainsText}
                  onChange={(e) => setExclusionDomainsText(e.target.value)}
                  placeholder="example-customer.com&#10;competitor-foundry.io"
                  className="w-full p-3 font-mono border border-saas-border rounded-lg bg-saas-bg"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="text"
                    value={exclusionReason}
                    onChange={(e) => setExclusionReason(e.target.value)}
                    placeholder="Reason (e.g. Existing Customer)"
                    className="px-3 py-2 border border-saas-border rounded-lg w-64"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-saas-primary hover:bg-slate-800 text-white font-semibold cursor-pointer"
                  >
                    Add to Exclusion List
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
              <div className="px-5 py-3 border-b border-saas-border bg-saas-bg text-xs font-bold text-saas-primary">
                Excluded Domains &amp; Accounts ({exclusions.length})
              </div>
              {exclusions.length > 0 ? (
                <div className="divide-y divide-saas-border text-xs">
                  {exclusions.map((ex) => (
                    <div key={ex.id} className="px-5 py-3 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold text-saas-primary">{ex.domain || ex.companyName}</span>
                        <span className="text-saas-secondary ml-2">• {ex.reason}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/org/exclusions/${ex.id}`);
                          fetchIcpAndExclusions();
                        }}
                        className="text-red-600 hover:underline font-semibold cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-6 text-xs text-slate-400">No excluded accounts or domains configured.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'team' && canManageTeam && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4">
              <div>
                <h3 className="text-sm font-bold text-saas-primary">Invite Organization Teammate</h3>
                <p className="text-xs text-saas-secondary mt-0.5">
                  Invited teammates share organization saved leads, contact reveals, and pipeline ownership.
                </p>
              </div>

              {inviteFeedback && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <Check size={14} />
                    <span>{inviteFeedback}</span>
                  </div>
                  {latestInviteUrl && (
                    <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-emerald-200 font-mono text-[11px]">
                      <span className="truncate">{latestInviteUrl}</span>
                      <button
                        type="button"
                        onClick={() => navigator.clipboard?.writeText(latestInviteUrl)}
                        className="inline-flex items-center gap-1 text-teal-700 font-sans font-semibold shrink-0 cursor-pointer"
                      >
                        <Copy size={12} />
                        Copy Link
                      </button>
                    </div>
                  )}
                </div>
              )}

              {inviteError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <AlertCircle size={14} />
                  <span>{inviteError}</span>
                </div>
              )}

              <form onSubmit={handleSendInvite} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-saas-primary mb-1">Work Email</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@company.com"
                    className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-saas-primary mb-1">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as any)}
                    className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs bg-white"
                  >
                    <option value="COMPANY_USER">Member (COMPANY_USER)</option>
                    <option value="COMPANY_ADMIN">Org Admin (COMPANY_ADMIN)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus size={14} />
                  {inviting ? 'Sending...' : 'Send Invite'}
                </button>
              </form>
            </div>

            <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
              <div className="px-5 py-3 border-b border-saas-border bg-saas-bg text-xs font-bold text-saas-primary">
                Workspace Members ({teamMembers.length})
              </div>
              <div className="divide-y divide-saas-border text-xs">
                {teamMembers.map((m) => (
                  <div key={m.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-saas-primary">{m.fullName}</div>
                      <div className="text-saas-secondary font-mono text-[11px]">{m.email}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                      {m.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {invites.length > 0 && (
              <div className="bg-white rounded-xl border border-saas-border overflow-hidden shadow-xs">
                <div className="px-5 py-3 border-b border-saas-border bg-saas-bg text-xs font-bold text-saas-primary">
                  Invitations ({invites.length})
                </div>
                <div className="divide-y divide-saas-border text-xs">
                  {invites.map((inv) => (
                    <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-saas-primary font-mono">{inv.email}</div>
                        <div className="text-[11px] text-saas-secondary">
                          {inv.role} • {inv.status} • Expires {new Date(inv.expiresAt).toLocaleDateString()}
                        </div>
                      </div>
                      {inv.status === 'PENDING' && (
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Revoke invitation"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'developers' && canManageTeam && (
          <div className="space-y-6">
            {/* API KEYS */}
            <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Key size={16} className="text-saas-accent" />
                <h3 className="text-sm font-bold text-saas-primary">Organization API Keys</h3>
              </div>
              <p className="text-xs text-saas-secondary">
                Pass generated keys in the <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">X-API-Key</code> header for programmatic access.
              </p>

              {createdRawKey && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
                  <div className="font-bold text-emerald-900">Copy your API key now (shown once):</div>
                  <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-emerald-200 font-mono text-[11px]">
                    <span className="truncate">{createdRawKey}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(createdRawKey)}
                      className="text-teal-700 font-sans font-semibold shrink-0 cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const res = await api.post('/integrations/api-keys', { name: newKeyName });
                    if (res.data?.success) {
                      setCreatedRawKey(res.data.data?.rawKey || null);
                      setNewKeyName('');
                      fetchDevAndCrm();
                    }
                  } catch (err: any) {
                    alert(err.message || 'Failed to generate API key.');
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  required
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key label (e.g. ERP Procurement Pipeline)"
                  className="flex-1 px-3 py-2 border border-saas-border rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Generate Key
                </button>
              </form>

              {apiKeys.length > 0 && (
                <div className="divide-y divide-saas-border border border-saas-border rounded-lg text-xs">
                  {apiKeys.map((k) => (
                    <div key={k.id} className="px-4 py-2.5 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-saas-primary">{k.name}</div>
                        <div className="text-[11px] font-mono text-saas-secondary">
                          {k.keyPrefix} • Scopes: {k.scopes?.join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.delete(`/integrations/api-keys/${k.id}`);
                          fetchDevAndCrm();
                        }}
                        className="text-red-600 hover:underline text-[11px] font-semibold cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* WEBHOOKS */}
            <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2">
                <Webhook size={16} className="text-indigo-600" />
                <h3 className="text-sm font-bold text-saas-primary">Signed Outbound Webhooks (HMAC-SHA256)</h3>
              </div>

              {createdWebhookSecret && (
                <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs space-y-1">
                  <div className="font-bold text-teal-900">Webhook Signing Secret (X-VIASET-Signature):</div>
                  <div className="font-mono text-[11px] bg-white px-2.5 py-1.5 rounded border border-teal-200">{createdWebhookSecret}</div>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const res = await api.post('/integrations/webhooks', {
                      url: webhookUrl,
                      description: webhookDesc || undefined,
                      events: webhookEvents,
                    });
                    if (res.data?.success) {
                      setCreatedWebhookSecret(res.data.data?.signingSecret || null);
                      setWebhookUrl('');
                      setWebhookDesc('');
                      fetchDevAndCrm();
                    }
                  } catch (err: any) {
                    alert(err.message || 'Failed to register webhook.');
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="url"
                    required
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://hooks.yourcompany.com/viaset"
                    className="px-3 py-2 border border-saas-border rounded-lg"
                  />
                  <input
                    type="text"
                    value={webhookDesc}
                    onChange={(e) => setWebhookDesc(e.target.value)}
                    placeholder="Description (optional)"
                    className="px-3 py-2 border border-saas-border rounded-lg"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-3">
                    {['lead.saved', 'contact.revealed', 'rfq.matched', 'crm.pushed'].map((ev) => (
                      <label key={ev} className="inline-flex items-center gap-1.5 cursor-pointer font-mono text-[11px]">
                        <input
                          type="checkbox"
                          checked={webhookEvents.includes(ev)}
                          onChange={(e) =>
                            setWebhookEvents((prev) =>
                              e.target.checked ? [...prev, ev] : prev.filter((x) => x !== ev)
                            )
                          }
                        />
                        {ev}
                      </label>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-saas-primary hover:bg-slate-800 text-white font-semibold cursor-pointer"
                  >
                    Add Endpoint
                  </button>
                </div>
              </form>

              {webhooks.length > 0 && (
                <div className="divide-y divide-saas-border border border-saas-border rounded-lg text-xs">
                  {webhooks.map((wh) => (
                    <div key={wh.id} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-mono font-semibold text-saas-primary">{wh.url}</div>
                        <div className="text-[11px] text-saas-secondary">
                          Events: {wh.events?.join(', ')} • Deliveries: {wh.deliveries?.length || 0}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await api.post(`/integrations/webhooks/${wh.id}/test`);
                            alert(res.data?.message || 'Test webhook queued.');
                            fetchDevAndCrm();
                          }}
                          className="px-2.5 py-1 rounded border border-saas-border hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                        >
                          Send Test
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.delete(`/integrations/webhooks/${wh.id}`);
                            fetchDevAndCrm();
                          }}
                          className="text-red-600 hover:underline text-[11px] font-semibold cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'crm' && canManageTeam && (
          <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-saas-border pb-4">
              <div className="flex items-center gap-2">
                <Link2 size={16} className="text-saas-accent" />
                <div>
                  <h3 className="text-sm font-bold text-saas-primary">HubSpot CRM Integration</h3>
                  <p className="text-xs text-saas-secondary">
                    Tokens are encrypted at rest with AES-256-GCM. Use 1-click &ldquo;Push to CRM&rdquo; on any saved company or profile.
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded text-xs font-mono font-semibold border ${
                  crmStatus?.integration?.isConnected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {crmStatus?.integration?.isConnected ? 'CONNECTED' : 'DISCONNECTED'}
              </span>
            </div>

            {crmMessage && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
                {crmMessage}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCrmMessage(null);
                try {
                  const res = await api.post('/integrations/crm/connect', {
                    accessToken: crmAccessToken,
                    portalId: crmPortalId || undefined,
                  });
                  if (res.data?.success) {
                    setCrmMessage(res.data.message);
                    setCrmAccessToken('');
                    fetchDevAndCrm();
                  }
                } catch (err: any) {
                  alert(err.message || 'Failed to connect HubSpot.');
                }
              }}
              className="space-y-3 text-xs max-w-lg"
            >
              <div>
                <label className="block font-semibold text-saas-primary mb-1">
                  HubSpot Private App Token (or <code className="font-mono">pat-demo-viaset</code> for local sandbox sync)
                </label>
                <input
                  type="password"
                  required
                  value={crmAccessToken}
                  onChange={(e) => setCrmAccessToken(e.target.value)}
                  placeholder="pat-na1-... or pat-demo-viaset"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-saas-primary mb-1">HubSpot Portal ID (Optional)</label>
                <input
                  type="text"
                  value={crmPortalId}
                  onChange={(e) => setCrmPortalId(e.target.value)}
                  placeholder="e.g. 44812091"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg font-mono"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white font-semibold cursor-pointer"
                >
                  Save &amp; Connect HubSpot
                </button>
                {crmStatus?.authorizeUrl && (
                  <a
                    href={crmStatus.authorizeUrl}
                    className="px-3.5 py-2 rounded-lg border border-saas-border text-saas-primary hover:bg-slate-50 font-semibold"
                  >
                    Connect via OAuth
                  </a>
                )}
                {crmStatus?.integration?.isConnected && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete('/integrations/crm');
                      setCrmMessage('HubSpot disconnected.');
                      fetchDevAndCrm();
                    }}
                    className="px-3.5 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                  >
                    Disconnect
                  </button>
                )}
              </div>
            </form>

            <div className="pt-4 border-t border-saas-border space-y-2 text-xs">
              <label className="block font-semibold text-saas-primary">Field Mapping (VIASET → HubSpot Company Properties)</label>
              <textarea
                rows={6}
                value={crmMappingText}
                onChange={(e) => setCrmMappingText(e.target.value)}
                className="w-full p-3 font-mono text-[11px] bg-saas-bg border border-saas-border rounded-lg"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    const parsed = JSON.parse(crmMappingText);
                    const res = await api.put('/integrations/crm/mapping', { fieldMapping: parsed });
                    if (res.data?.success) setCrmMessage(res.data.message);
                  } catch {
                    alert('Invalid JSON format for field mapping.');
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg border border-saas-border hover:bg-slate-50 font-semibold text-saas-primary cursor-pointer"
              >
                Save Field Mapping
              </button>
            </div>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="bg-white rounded-xl border border-saas-border p-6 shadow-xs space-y-5">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-saas-primary">Authentication & Passwords</h3>
              <p className="text-xs text-saas-secondary">
                Update your account password. Your current password is verified before saving changes.
              </p>
            </div>

            {passwordSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <Check size={14} />
                <span>{passwordSuccess}</span>
              </div>
            )}
            {passwordError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle size={14} />
                <span>{passwordError}</span>
              </div>
            )}

            <form onSubmit={handleUpdatePassword} className="space-y-3 pt-2 max-w-md">
              <div>
                <label className="block text-xs font-semibold text-saas-primary mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-saas-primary mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-saas-primary mb-1">Confirm New Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-3 py-2 border border-saas-border rounded-lg text-xs text-saas-primary focus:outline-none focus:border-saas-accent"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="px-4 py-2 rounded-lg bg-saas-accent hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer mt-2 disabled:opacity-50"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>
        )}
      </div>
    </AppLayout>
  );
};
