import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Image as ImageIcon, KeyRound, LogOut, Save, Trash2, Upload, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiFetch, buildMediaUrl } from '../services/api';
import { FrameStyleId, FrameStyleMeta } from '../types/studio';

export const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'admin';

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<{ settings: Record<string, Record<string, unknown>> }>('/settings'),
  });

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    enabled: isAdmin,
    queryFn: () =>
      apiFetch<{
        users: Array<{ id: number; email: string; full_name: string; role: string; is_active: number; last_login: string | null }>;
      }>('/users'),
  });

  const { data: backupsData } = useQuery({
    queryKey: ['system-backups'],
    enabled: isAdmin,
    queryFn: () =>
      apiFetch<{
        backups: Array<{ fileName: string; sizeBytes: number; modifiedAtUtc: string }>;
      }>('/system/backups'),
  });

  const { data: logsData } = useQuery({
    queryKey: ['audit-logs'],
    enabled: isAdmin,
    queryFn: () =>
      apiFetch<{
        logs: Array<{ id: number; user_email: string | null; action: string; resource_type: string; resource_id: string | null; created_at: string }>;
      }>('/audit-logs'),
  });

  const [nodeMode, setNodeMode] = useState<'true' | 'mean'>('true');
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [autoApprove, setAutoApprove] = useState(true);
  const [autoGenerateVideos, setAutoGenerateVideos] = useState(true);
  const [autoScheduleSocial, setAutoScheduleSocial] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('05:30');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [cooldownDays, setCooldownDays] = useState(14);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'editor' | 'admin'>('editor');
  const [resetUserId, setResetUserId] = useState<number | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data: templatesData } = useQuery({
    queryKey: ['video-templates'],
    queryFn: () => apiFetch<{ frameStyles: FrameStyleMeta[] }>('/videos/templates'),
  });

  const { data: brandingData } = useQuery({
    queryKey: ['branding'],
    queryFn: () =>
      apiFetch<{
        config: {
          logoAssetId: number | null;
          watermarkEnabled: boolean;
          watermarkPosition: 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right' | 'center_subtle';
          watermarkOpacity: number;
          watermarkScale: 'small' | 'medium' | 'large';
          frameStyle?: FrameStyleId;
        };
        logos: Array<{ id: number; title: string; created_at: string }>;
      }>('/branding'),
  });

  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [watermarkPosition, setWatermarkPosition] = useState<'top_left' | 'top_right' | 'bottom_left' | 'bottom_right' | 'center_subtle'>('top_right');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.85);
  const [watermarkScale, setWatermarkScale] = useState<'small' | 'medium' | 'large'>('medium');
  const [logoAssetId, setLogoAssetId] = useState<number | null>(null);
  const [defaultFrameStyle, setDefaultFrameStyle] = useState<FrameStyleId>('temple_toran');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (brandingData?.config) {
      setWatermarkEnabled(brandingData.config.watermarkEnabled);
      setWatermarkPosition(brandingData.config.watermarkPosition);
      setWatermarkOpacity(brandingData.config.watermarkOpacity);
      setWatermarkScale(brandingData.config.watermarkScale);
      setLogoAssetId(brandingData.config.logoAssetId);
      if (brandingData.config.frameStyle) setDefaultFrameStyle(brandingData.config.frameStyle);
    }
  }, [brandingData]);

  useEffect(() => {
    if (settingsData?.settings) {
      const astro = settingsData.settings.astronomy || {};
      const auto = settingsData.settings.automation || {};
      const uniq = settingsData.settings.uniqueness || {};
      if (astro.nodeMode === 'mean' || astro.nodeMode === 'true') setNodeMode(astro.nodeMode);
      if (typeof auto.enabled === 'boolean') setAutoEnabled(auto.enabled);
      if (typeof auto.autoApprove === 'boolean') setAutoApprove(auto.autoApprove);
      if (typeof auto.autoGenerateVideos === 'boolean') setAutoGenerateVideos(auto.autoGenerateVideos);
      if (typeof auto.autoScheduleSocial === 'boolean') setAutoScheduleSocial(auto.autoScheduleSocial);
      if (typeof auto.scheduleTimeLocal === 'string') setScheduleTime(auto.scheduleTimeLocal);
      if (typeof auto.timezone === 'string') setTimezone(auto.timezone);
      if (typeof uniq.defaultCooldownDays === 'number') setCooldownDays(uniq.defaultCooldownDays);
    }
  }, [settingsData]);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setFeedback(null);
    try {
      const form = new FormData();
      form.append('logo', file);
      form.append('activateAsDefault', 'true');
      const res = await apiFetch<{ logo: { id: number; title: string; width: number; height: number } }>('/branding/logo', {
        method: 'POST',
        body: form,
      });
      setLogoAssetId(res.logo.id);
      setWatermarkEnabled(true);
      setFeedback(`Uploaded brand logo "${res.logo.title}" (${res.logo.width}×${res.logo.height}px) and activated as default watermark.`);
      queryClient.invalidateQueries({ queryKey: ['branding'] });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSaveWatermarkDefaults = async () => {
    setFeedback(null);
    await apiFetch('/branding/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        watermarkEnabled,
        watermarkPosition,
        watermarkOpacity,
        watermarkScale,
        logoAssetId,
        frameStyle: defaultFrameStyle,
      }),
    });
    setFeedback('Saved default brand logo, frame design & video watermark settings.');
    queryClient.invalidateQueries({ queryKey: ['branding'] });
  };

  const handleDeleteLogo = async (id: number) => {
    setFeedback(null);
    await apiFetch(`/branding/logo/${id}`, { method: 'DELETE' });
    setFeedback(`Removed brand logo #${id}.`);
    queryClient.invalidateQueries({ queryKey: ['branding'] });
  };

  const handleSaveSettings = async () => {
    setFeedback(null);
    await apiFetch('/settings/astronomy', {
      method: 'PATCH',
      body: JSON.stringify({ ...(settingsData?.settings?.astronomy || {}), nodeMode, timezone }),
    });
    await apiFetch('/settings/automation', {
      method: 'PATCH',
      body: JSON.stringify({
        ...(settingsData?.settings?.automation || {}),
        enabled: autoEnabled,
        autoApprove,
        autoGenerateVideos,
        autoScheduleSocial,
        scheduleTimeLocal: scheduleTime,
        timezone,
      }),
    });
    await apiFetch('/settings/uniqueness', {
      method: 'PATCH',
      body: JSON.stringify({
        ...(settingsData?.settings?.uniqueness || {}),
        defaultCooldownDays: cooldownDays,
      }),
    });
    setFeedback('Saved astronomy, uniqueness cooldown, and daily automation settings.');
    queryClient.invalidateQueries({ queryKey: ['settings'] });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({ email: newEmail, fullName: newName, password: newPassword, role: newRole }),
      });
      setNewEmail('');
      setNewName('');
      setNewPassword('');
      setFeedback('Created studio user account.');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to create user');
    }
  };

  const handleRevokeSessions = async (id: number) => {
    await apiFetch(`/users/${id}/revoke-sessions`, { method: 'POST' });
    setFeedback(`Revoked all active refresh sessions for user #${id}.`);
    queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId) return;
    await apiFetch(`/users/${resetUserId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword: resetPasswordVal }),
    });
    setResetUserId(null);
    setResetPasswordVal('');
    setFeedback(`Updated password and revoked active sessions for user #${resetUserId}.`);
    queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
  };

  const handleCreateBackup = async () => {
    const res = await apiFetch<{ fileName: string; integrityCheck: string; sizeBytes: number }>('/system/backup', {
      method: 'POST',
    });
    setFeedback(`Verified SQLite WAL backup created: ${res.fileName} (${Math.round(res.sizeBytes / 1024)} KB, integrity=${res.integrityCheck})`);
    queryClient.invalidateQueries({ queryKey: ['system-backups'] });
    queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#1C1915]">Studio Settings, Access Control & Backups</h1>
        <p className="text-xs text-[#6E6557] mt-1">
          Configure Lahiri lunar node mode, uniqueness cooldowns, automation schedule, role-based user accounts, and database backups.
        </p>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-[#EBF5F0] border border-[#C6A45B]/35 text-xs text-[#1C1915]">{feedback}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#1C1915]">Astronomy, Uniqueness & Daily Automation</h2>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[#4A4236] mb-1">Ayanamsa System</label>
              <input
                type="text"
                disabled
                value="Lahiri (Chitrapaksha Sidereal)"
                className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#6E6557]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[#4A4236] mb-1">Rahu / Ketu Lunar Node Mode</label>
                <select
                  value={nodeMode}
                  disabled={!isAdmin}
                  onChange={(e) => setNodeMode(e.target.value as 'true' | 'mean')}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
                >
                  <option value="true">True Node (Osculating)</option>
                  <option value="mean">Mean Node</option>
                </select>
              </div>
              <div>
                <label className="block text-[#4A4236] mb-1">Phrase Cooldown Window (Days)</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  disabled={!isAdmin}
                  value={cooldownDays}
                  onChange={(e) => setCooldownDays(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 font-mono text-[#1C1915]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[#4A4236] mb-1">Daily Schedule Time</label>
                <input
                  type="time"
                  disabled={!isAdmin}
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 font-mono text-[#1C1915]"
                />
              </div>
              <div>
                <label className="block text-[#4A4236] mb-1">Schedule Timezone</label>
                <input
                  type="text"
                  disabled={!isAdmin}
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 font-mono text-[#1C1915]"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={autoEnabled}
                  onChange={(e) => setAutoEnabled(e.target.checked)}
                  className="accent-[#D99B32]"
                />
                <span className="text-[#1C1915]">Enable Automated Daily Generation Scheduler</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={autoGenerateVideos}
                  onChange={(e) => setAutoGenerateVideos(e.target.checked)}
                  className="accent-[#D99B32]"
                />
                <span className="text-[#1C1915]">Auto-Render Daily Panchang & Top Rashifal Videos</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={autoScheduleSocial}
                  onChange={(e) => setAutoScheduleSocial(e.target.checked)}
                  className="accent-[#D99B32]"
                />
                <span className="text-[#1C1915]">Auto-Schedule Videos to Enabled Social Channels</span>
              </label>
            </div>
          </div>

          {isAdmin ? (
            <button
              type="button"
              onClick={handleSaveSettings}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D99B32] text-[#1C1915] font-semibold text-xs"
            >
              <Save className="h-4 w-4" />
              <span>Save Configuration</span>
            </button>
          ) : (
            <div className="text-xs text-[#6E6557]">Editor role is read-only for global system settings.</div>
          )}
        </div>

        {/* Team Account Management (Admin Only) */}
        <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#1C1915]">Studio Accounts & Session Control (Admin Only)</h2>
          {!isAdmin ? (
            <div className="text-xs text-[#6E6557]">Administrator privileges are required to manage user accounts.</div>
          ) : (
            <>
              <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
                />
                <div className="flex gap-2">
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as 'editor' | 'admin')}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-[#1C1915]"
                  >
                    <option value="editor">Editor</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/40 text-[#1C1915] whitespace-nowrap"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#9A7225]" />
                    <span>Add</span>
                  </button>
                </div>
              </form>

              {resetUserId !== null && (
                <form onSubmit={handleResetPassword} className="p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/45 flex gap-2 text-xs">
                  <input
                    type="password"
                    required
                    minLength={8}
                    placeholder={`New password for user #${resetUserId}`}
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded bg-white border border-[#C6A45B]/35 text-[#1C1915]"
                  />
                  <button type="submit" className="px-3 py-1.5 rounded bg-[#D99B32] text-[#1C1915] font-semibold">
                    Confirm Reset
                  </button>
                  <button type="button" onClick={() => setResetUserId(null)} className="px-2 text-[#6E6557]">
                    Cancel
                  </button>
                </form>
              )}

              <div className="divide-y divide-[#C6A45B]/20 text-xs pt-2">
                {(usersData?.users || []).map((u) => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-[#1C1915]">
                        {u.full_name} · <span className="text-[#9A7225]">{u.role}</span> · {u.is_active ? 'Active' : 'Inactive'}
                      </div>
                      <div className="text-[#6E6557]">{u.email}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setResetUserId(u.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EFE9DC] text-[#4A4236] hover:text-[#1C1915]"
                      >
                        <KeyRound className="h-3 w-3" />
                        <span>Reset PW</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevokeSessions(u.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EFE9DC] text-amber-800 hover:text-amber-900"
                      >
                        <LogOut className="h-3 w-3" />
                        <span>Revoke</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Brand Logo & Default Video Watermark Settings */}
      <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[#9A7225]" />
            <h2 className="text-sm font-semibold text-[#1C1915]">Brand Logo & Default Video Watermark</h2>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFE9DC] hover:bg-[#E4DAC4] border border-[#C6A45B]/35 text-xs text-[#1C1915] cursor-pointer">
            <Upload className="h-3.5 w-3.5 text-[#9A7225]" />
            <span>{uploadingLogo ? 'Uploading Logo...' : 'Upload Custom Logo (PNG/JPG/WebP)'}</span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={handleUploadLogo}
              disabled={uploadingLogo}
              className="hidden"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center text-xs">
          <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35">
            <img
              src={
                logoAssetId
                  ? buildMediaUrl(`/media/${logoAssetId}/stream`)
                  : '/src/assets/images/dashamarg_emblem_1797568319198.jpg'
              }
              alt="Default Video Watermark"
              className="h-14 w-14 rounded-lg object-contain bg-white border border-[#C6A45B]/45 p-1 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0 space-y-1">
              <div className="font-medium text-[#1C1915] truncate">
                {logoAssetId ? `Custom Logo #${logoAssetId}` : 'Dashamarg Default Emblem'}
              </div>
              <div className="text-[11px] text-[#6E6557]">
                Applied automatically to new single renders and daily video batches.
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[#1C1915] cursor-pointer">
              <input
                type="checkbox"
                checked={watermarkEnabled}
                onChange={(e) => setWatermarkEnabled(e.target.checked)}
                className="accent-[#D99B32]"
              />
              <span>Enable Watermark on Videos</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={watermarkPosition}
                onChange={(e) =>
                  setWatermarkPosition(
                    e.target.value as 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right' | 'center_subtle'
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                <option value="top_right">Top Right</option>
                <option value="top_left">Top Left</option>
                <option value="bottom_right">Bottom Right</option>
                <option value="bottom_left">Bottom Left</option>
                <option value="center_subtle">Center Subtle</option>
              </select>
              <select
                value={watermarkScale}
                onChange={(e) => setWatermarkScale(e.target.value as 'small' | 'medium' | 'large')}
                className="px-2.5 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#6E6557] mb-1">Default Astrological Frame Design</label>
              <select
                value={defaultFrameStyle}
                onChange={(e) => setDefaultFrameStyle(e.target.value as FrameStyleId)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                {(templatesData?.frameStyles || [
                  { id: 'temple_toran', name: 'Temple Toran Gold' },
                  { id: 'nakshatra_chakra', name: 'Nakshatra Chakra Dial' },
                  { id: 'sacred_yantra', name: 'Sacred Sri Yantra' },
                  { id: 'surya_chandra', name: 'Surya-Chandra Eclipse' },
                  { id: 'navagraha_stars', name: 'Navagraha Constellation' },
                  { id: 'editorial_luxe', name: 'Royal Editorial Minimal' },
                ]).map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-[#4A4236]">
              <span>Watermark Opacity</span>
              <span className="font-mono tabular-nums text-[#1C1915]">{Math.round(watermarkOpacity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.05}
              value={watermarkOpacity}
              onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
              className="w-full accent-[#D99B32]"
            />
            <button
              type="button"
              onClick={handleSaveWatermarkDefaults}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#D99B32] text-[#1C1915] font-semibold text-xs"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Brand Defaults</span>
            </button>
          </div>
        </div>

        {(brandingData?.logos || []).length > 0 && (
          <div className="border-t border-[#C6A45B]/35 pt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLogoAssetId(null)}
              className={`px-3 py-1.5 rounded-lg text-xs border ${
                logoAssetId === null
                  ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                  : 'bg-[#F4EFE4] border-[#C6A45B]/45 text-[#6E6557]'
              }`}
            >
              Use Default Emblem
            </button>
            {(brandingData?.logos || []).map((logo) => (
              <div
                key={logo.id}
                className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs ${
                  logoAssetId === logo.id
                    ? 'bg-[#EFE9DC] border-[#C6A45B] text-[#1C1915]'
                    : 'bg-[#F4EFE4] border-[#C6A45B]/45 text-[#4A4236]'
                }`}
              >
                <button type="button" onClick={() => setLogoAssetId(logo.id)} className="flex items-center gap-2">
                  <img
                    src={buildMediaUrl(`/media/${logo.id}/stream`)}
                    alt={logo.title}
                    className="h-5 w-5 rounded object-contain bg-[#EFE9DC]"
                    referrerPolicy="no-referrer"
                  />
                  <span>{logo.title}</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDeleteLogo(logo.id)}
                    className="text-red-700 hover:text-red-700"
                    title="Delete uploaded logo"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Admin Database Backups & Audit Trail */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1C1915]">Database Backups (SQLite WAL Snapshot)</h2>
              <button
                type="button"
                onClick={handleCreateBackup}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/35 text-xs text-[#1C1915]"
              >
                <Database className="h-3.5 w-3.5 text-[#9A7225]" />
                <span>Create Verified Backup</span>
              </button>
            </div>
            <div className="divide-y divide-[#C6A45B]/20 text-xs max-h-52 overflow-y-auto">
              {(backupsData?.backups || []).length === 0 ? (
                <div className="text-[#6E6557] py-2">No backups created yet.</div>
              ) : (
                (backupsData?.backups || []).map((b) => (
                  <div key={b.fileName} className="py-2 flex justify-between font-mono">
                    <span className="text-[#1C1915] truncate">{b.fileName}</span>
                    <span className="text-[#6E6557]">{(b.sizeBytes / 1024).toFixed(1)} KB</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-[#C6A45B]/45 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#1C1915]">Recent Security & Operations Audit Log</h2>
            <div className="divide-y divide-[#C6A45B]/20 text-xs max-h-52 overflow-y-auto">
              {(logsData?.logs || []).slice(0, 15).map((l) => (
                <div key={l.id} className="py-2 flex justify-between gap-3">
                  <span className="text-[#1C1915] font-mono">{l.action}</span>
                  <span className="text-[#6E6557] truncate">{l.user_email || 'system'} · {l.created_at}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
