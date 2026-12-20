import React, { useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Circle,
  Download,
  Film,
  Image as ImageIcon,
  Mail,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CHARACTER_ASSET_SLOTS, type CharacterSlotId } from '../lib/characterAssets';
import { authFetch } from '../lib/firebase';
import type { DashboardState, UserPreferences } from '../types/starkcore';
import { CharacterVisual } from '../components/CharacterVisual';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface LifeUtilitiesProps {
  data: DashboardState;
  isDemo: boolean;
  onCreateLifeItem: (payload: {
    module: string;
    title: string;
    subtitle: string;
    metaDate: string;
  }) => Promise<void>;
  onToggleLifeItem: (id: number, isDone: boolean) => Promise<void>;
  onDeleteLifeItem: (id: number) => Promise<void>;
}

export const LifeUtilitiesModule: React.FC<LifeUtilitiesProps> = ({
  data,
  isDemo,
  onCreateLifeItem,
  onToggleLifeItem,
  onDeleteLifeItem,
}) => {
  const [activeTab, setActiveTab] = useState<
    'email' | 'shopping' | 'birthday' | 'travel' | 'emergency' | 'document'
  >('email');

  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState('');
  const [keyPoints, setKeyPoints] = useState('');
  const [tone, setTone] = useState('Executive & concise');
  const [draft, setDraft] = useState<{ subject: string; body: string } | null>(null);
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const [itemTitle, setItemTitle] = useState('');
  const [itemSub, setItemSub] = useState('');
  const [itemDate, setItemDate] = useState(new Date().toISOString().slice(0, 10));

  const itemsForTab = data.lifeItems.filter((i) => i.module === activeTab);

  const handleDraftEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setDraftError('Sign in with Google to use the AI Email Assistant.');
      return;
    }
    setDraftError(null);
    setDraftLoading(true);
    try {
      const res = await authFetch('/api/ai/email-draft', {
        method: 'POST',
        body: JSON.stringify({ recipient, subject, keyPoints, tone }),
      });
      const json = (await res.json()) as { subject?: string; body?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'Failed to draft email.');
      setDraft({ subject: json.subject || subject, body: json.body || '' });
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Email drafting failed.');
    } finally {
      setDraftLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="stark-panel rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Briefcase className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Stark Ops
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              Email Assistant · Shopping · Birthdays · Travel · Emergency Contacts · Vault
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-black/40 border border-white/10 w-fit">
        {[
          { id: 'email' as const, label: 'Email Assistant' },
          { id: 'shopping' as const, label: 'Shopping' },
          { id: 'birthday' as const, label: 'Birthdays' },
          { id: 'travel' as const, label: 'Travel' },
          { id: 'emergency' as const, label: 'Emergency Contacts' },
          { id: 'document' as const, label: 'Important Docs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === t.id
                ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'email' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleDraftEmail} className="stark-panel rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-cyan-300" />
              <h2 className="font-display text-xl font-bold text-white">AI Email Assistant</h2>
            </div>
            <input
              type="text"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="Recipient Name or Role"
              className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
            />
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Topic / Subject"
              className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
            />
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm"
            >
              <option value="Executive & concise">Executive &amp; concise</option>
              <option value="Warm & collaborative">Warm &amp; collaborative</option>
              <option value="Direct & firm">Direct &amp; firm</option>
            </select>
            <textarea
              rows={4}
              required
              value={keyPoints}
              onChange={(e) => setKeyPoints(e.target.value)}
              placeholder="Key points to cover..."
              className="stark-input w-full rounded-xl p-3 text-sm"
            />
            {draftError && <div className="text-xs text-red-300">{draftError}</div>}
            <button
              type="submit"
              disabled={draftLoading}
              className="stark-btn-primary w-full min-h-[44px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>{draftLoading ? 'Drafting...' : 'Generate Draft'}</span>
            </button>
          </form>

          <div className="stark-panel-cyan rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
              Generated Draft
            </h2>
            {draft ? (
              <div className="mt-4 space-y-3">
                <div className="text-xs text-slate-300">
                  Subject: <span className="text-white font-semibold">{draft.subject}</span>
                </div>
                <div className="text-sm text-slate-100 whitespace-pre-wrap leading-relaxed bg-black/40 rounded-xl p-4 border border-cyan-400/20">
                  {draft.body}
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-slate-300">
                Enter key points on the left to draft an email.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!itemTitle.trim()) return;
              await onCreateLifeItem({
                module: activeTab,
                title: itemTitle.trim(),
                subtitle: itemSub.trim(),
                metaDate: itemDate,
              });
              setItemTitle('');
              setItemSub('');
            }}
            className="stark-panel rounded-2xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-xl font-bold text-white capitalize">
              Add {activeTab} Entry
            </h2>
            <input
              type="text"
              required
              value={itemTitle}
              onChange={(e) => setItemTitle(e.target.value)}
              placeholder={activeTab === 'emergency' ? 'Contact Name' : 'Title'}
              className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
            />
            <input
              type="text"
              value={itemSub}
              onChange={(e) => setItemSub(e.target.value)}
              placeholder={
                activeTab === 'emergency'
                  ? 'Phone / Relationship'
                  : activeTab === 'travel'
                  ? 'Destination / Flight Info'
                  : 'Details / Quantity'
              }
              className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
            />
            <input
              type="date"
              value={itemDate}
              onChange={(e) => setItemDate(e.target.value)}
              className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm font-mono"
            />
            <button
              type="submit"
              className="stark-btn-gold w-full min-h-[44px] rounded-xl font-bold text-sm cursor-pointer"
            >
              Save Item
            </button>
          </form>

          <div className="lg:col-span-2 stark-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white capitalize pb-3 border-b border-white/10">
              {activeTab} List ({itemsForTab.length})
            </h2>
            <div className="mt-3 divide-y divide-white/8">
              {itemsForTab.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-300">No items added yet.</p>
              ) : (
                itemsForTab.map((item) => (
                  <div key={item.id} className="py-3.5 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleLifeItem(item.id, !item.isDone)}
                      className="flex items-center gap-3 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {item.isDone ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-amber-400/70 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium ${
                            item.isDone ? 'line-through text-slate-500' : 'text-white'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-300/80">
                          {item.subtitle}
                          {item.metaDate ? ` · ${item.metaDate}` : ''}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLifeItem(item.id)}
                      aria-label="Delete item"
                      className="text-slate-400 hover:text-red-400 p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface SettingsProps {
  data: DashboardState;
  isDemo: boolean;
  onUpdatePreferences: (updates: Partial<UserPreferences>) => Promise<void>;
  onSignOut: () => void;
}

export const SettingsModule: React.FC<SettingsProps> = ({
  data,
  isDemo,
  onUpdatePreferences,
  onSignOut,
}) => {
  const prefs = data.preferences;
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const videoEnabled = prefs.characterArtOverrides?.videoEnabled !== 'false';

  const handleToggleVideo = async (enabled: boolean) => {
    setSaving(true);
    await onUpdatePreferences({
      characterArtOverrides: {
        ...(prefs.characterArtOverrides || {}),
        videoEnabled: enabled ? 'true' : 'false',
      },
    });
    setSaving(false);
    setStatusMsg(enabled ? 'Fixed background Iron Man video enabled.' : 'Switched to static fallback backdrop.');
  };

  const handleExport = async () => {
    if (isDemo) {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `starkcore-demo-export.json`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const res = await authFetch('/api/me/export');
    const json = await res.json();
    const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `starkcore-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCharacterImageUpload = (slotId: CharacterSlotId, file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      setSaving(true);
      await onUpdatePreferences({
        characterArtOverrides: {
          ...(prefs.characterArtOverrides || {}),
          [slotId]: dataUrl,
        },
      });
      setSaving(false);
      setStatusMsg(`Updated artwork slot for ${CHARACTER_ASSET_SLOTS[slotId].characterName}.`);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div className="stark-panel rounded-2xl p-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Settings className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              System Settings
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              JARVIS persona · Voice · Background video · Notifications · Data export
            </p>
          </div>
        </div>
        <div className="hidden sm:block">
          <PWAInstallButton compact />
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-2.5 text-xs text-emerald-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Display, AI & Voice Controls */}
        <div className="stark-panel rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-xl font-bold text-white">OS &amp; JARVIS Controls</h2>

          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <Film className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="text-sm font-medium text-white">Iron Man Background Video</div>
                <div className="text-xs text-slate-400">
                  Fixed, continuously looping cinematic video behind all modules
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={videoEnabled}
              disabled={saving}
              onChange={(e) => void handleToggleVideo(e.target.checked)}
              className="w-5 h-5 accent-amber-400 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">AI Persona</label>
            <select
              value={prefs.aiPersona}
              disabled={saving}
              onChange={(e) => void onUpdatePreferences({ aiPersona: e.target.value })}
              className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm"
            >
              <option value="jarvis">J.A.R.V.I.S. — Composed &amp; Tactical</option>
              <option value="friday">F.R.I.D.A.Y. — Agile &amp; Direct</option>
              <option value="shuri">Lab Core — Inventive &amp; Analytical</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Spoken JARVIS Responses</div>
              <div className="text-xs text-slate-400">Read replies aloud using browser speech</div>
            </div>
            <input
              type="checkbox"
              checked={prefs.voiceEnabled}
              onChange={(e) => void onUpdatePreferences({ voiceEnabled: e.target.checked })}
              className="w-5 h-5 accent-amber-400 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs text-slate-300 mb-1 tabular-nums">
              <span>Voice Speech Rate</span>
              <span className="font-mono text-amber-300">{prefs.voiceRate}×</span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.4}
              step={0.1}
              value={prefs.voiceRate}
              onChange={(e) => void onUpdatePreferences({ voiceRate: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-white">Daily Reminder Alerts</div>
              <div className="text-xs text-slate-400">In-app and browser alerts when due</div>
            </div>
            <input
              type="checkbox"
              checked={prefs.notificationsEnabled}
              onChange={(e) =>
                void onUpdatePreferences({ notificationsEnabled: e.target.checked })
              }
              className="w-5 h-5 accent-amber-400 cursor-pointer"
            />
          </div>
        </div>

        {/* Account & Data Export */}
        <div className="stark-panel rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-xl font-bold text-white">Account &amp; Data Vault</h2>
          <div className="rounded-xl border border-amber-500/25 bg-black/40 p-4 space-y-1 text-sm">
            <div className="font-semibold text-white">{data.user.displayName || 'Operator'}</div>
            <div className="text-xs text-slate-300">{data.user.email}</div>
            <div className="text-xs text-amber-300 pt-1">
              {isDemo
                ? 'Preview Demo Session'
                : 'Authenticated via Firebase · Synced to PostgreSQL'}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[44px] px-4 rounded-xl border border-amber-400/35 bg-amber-500/10 text-sm font-medium text-amber-200 hover:bg-amber-500/20 flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-amber-300" />
              <span>Export All Data (JSON)</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] px-4 rounded-xl border border-red-500/40 bg-red-950/50 text-sm font-medium text-red-200 hover:bg-red-900/50 cursor-pointer"
            >
              {isDemo ? 'Exit Demo Mode' : 'Sign Out'}
            </button>
          </div>
        </div>
      </div>

      {/* Replaceable Artwork Slots */}
      <div className="stark-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-amber-400" />
          <h2 className="font-display text-xl font-bold text-white">Custom Artwork Slots</h2>
        </div>
        <p className="text-xs text-slate-300">
          Optionally replace visual slots with your own custom artwork.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(Object.keys(CHARACTER_ASSET_SLOTS) as CharacterSlotId[]).map((slotId) => {
            const slot = CHARACTER_ASSET_SLOTS[slotId];
            return (
              <div
                key={slotId}
                className="rounded-xl border border-white/10 bg-black/35 p-3 flex items-center gap-3"
              >
                <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-amber-500/20">
                  <CharacterVisual
                    slotId={slotId}
                    overrides={prefs.characterArtOverrides}
                    className="w-full h-full"
                    compact
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white truncate">
                    {slot.characterName}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">{slot.divisionName}</div>
                  <label className="mt-1.5 inline-block text-[11px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer">
                    Replace image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleCharacterImageUpload(slotId, f);
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
