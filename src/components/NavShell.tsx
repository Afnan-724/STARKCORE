import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlarmClock,
  Bell,
  BellRing,
  BookOpen,
  Bot,
  Briefcase,
  Calendar,
  CheckSquare,
  Cpu,
  Dumbbell,
  FileText,
  HeartPulse,
  Home,
  LayoutGrid,
  LogOut,
  Settings,
  Shield,
  Wallet,
  X,
} from 'lucide-react';
import type { ModuleId, NotificationItem, UserProfile } from '../types/starkcore';
import { StarkLogo } from './StarkBrand';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: ModuleId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Command Center', subtitle: 'Stark HUD', icon: Home, accentClass: 'text-amber-400' },
  { id: 'ai', label: 'JARVIS', subtitle: 'AI Assistant', icon: Cpu, accentClass: 'text-cyan-400' },
  { id: 'health', label: 'Health Centre', subtitle: 'Biometrics & Wellness', icon: HeartPulse, accentClass: 'text-red-400' },
  { id: 'missions', label: 'Mission Control', subtitle: 'Tasks & Objectives', icon: CheckSquare, accentClass: 'text-red-400' },
  { id: 'alarms', label: 'Stark Alarms', subtitle: 'Timers & Alerts', icon: AlarmClock, accentClass: 'text-amber-300' },
  { id: 'reminders', label: 'Reminders', subtitle: 'Scheduled Alerts', icon: BellRing, accentClass: 'text-cyan-300' },
  { id: 'fitness', label: 'Armor Protocol', subtitle: 'Fitness & Biometrics', icon: Dumbbell, accentClass: 'text-amber-400' },
  { id: 'discipline', label: 'Habit Protocol', subtitle: 'Streaks & Goals', icon: Shield, accentClass: 'text-cyan-400' },
  { id: 'planner', label: 'Stark Calendar', subtitle: 'Schedule & Focus', icon: Calendar, accentClass: 'text-amber-300' },
  { id: 'intelligence', label: 'Stark Notes', subtitle: 'Notes & Research', icon: FileText, accentClass: 'text-red-400' },
  { id: 'knowledge', label: 'Learning Protocol', subtitle: 'Study & Mastery', icon: BookOpen, accentClass: 'text-cyan-300' },
  { id: 'finance', label: 'Stark Finance', subtitle: 'Ledger & Budgets', icon: Wallet, accentClass: 'text-amber-400' },
  { id: 'journal', label: 'Memory Core', subtitle: 'Personal Timeline', icon: Activity, accentClass: 'text-red-300' },
  { id: 'utilities', label: 'Stark Ops', subtitle: 'Comms & Vault', icon: Briefcase, accentClass: 'text-slate-300' },
  { id: 'settings', label: 'Settings', subtitle: 'OS Configuration', icon: Settings, accentClass: 'text-amber-200' },
];

interface NavShellProps {
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  user: UserProfile;
  isDemo: boolean;
  notifications: NotificationItem[];
  onMarkNotificationRead: (id: number) => void;
  onMarkAllNotificationsRead: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const NavShell: React.FC<NavShellProps> = ({
  activeModule,
  onSelectModule,
  user,
  isDemo,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onSignOut,
  children,
}) => {
  const [now, setNow] = useState(new Date());
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeItem = NAV_ITEMS.find((i) => i.id === activeModule) ?? NAV_ITEMS[0];
  const mobilePrimary: ModuleId[] = ['home', 'ai', 'missions', 'planner'];

  return (
    <div className="relative z-10 min-h-screen text-slate-100 flex">
      {/* Desktop Translucent Metallic Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-amber-500/18 bg-[#06080d]/78 backdrop-blur-xl sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-amber-500/15 flex items-center justify-between">
          <StarkLogo size={34} />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeModule;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectModule(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all min-h-[42px] cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-red-900/55 via-red-800/35 to-amber-500/15 text-white border border-amber-400/35 shadow-[0_0_20px_rgba(220,38,38,0.22)]'
                    : 'text-slate-300/80 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? item.accentClass : 'text-slate-400'}`} />
                <span className="text-sm font-medium truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-amber-500/15 space-y-3">
          <PWAInstallButton />
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {user.displayName || user.email}
              </div>
              <div className="text-[11px] text-amber-300/75 truncate">
                {isDemo ? 'Demo Mode' : 'Cloud SQL Synced'}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title={isDemo ? 'Exit Demo & Sign In' : 'Sign Out'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-red-300 hover:bg-red-500/15 transition-colors shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: 3 clean zones */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-[#06080d]/72 backdrop-blur-xl border-b border-amber-500/18 px-4 lg:px-8 flex items-center justify-between gap-4">
          {/* Zone 1: Brand / Active Module */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <StarkLogo size={28} compact />
            </div>
            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <span className="font-display text-lg font-bold text-white whitespace-nowrap shrink-0 tracking-wide">
                {activeItem.label}
              </span>
              <span className="text-amber-500/40" aria-hidden="true">·</span>
              <span className="text-xs text-slate-300/80 whitespace-nowrap truncate">
                {activeItem.subtitle}
              </span>
            </div>
          </div>

          {/* Zone 2: Live Clock & Demo Indicator */}
          <div className="hidden md:flex items-center gap-3 text-xs text-slate-300 font-mono tabular-nums whitespace-nowrap shrink-0">
            <span>
              {now.toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </span>
            <span className="text-amber-500/40" aria-hidden="true">·</span>
            <span className="text-amber-300">
              {now.toLocaleTimeString(undefined, {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
            {isDemo && (
              <>
                <span className="text-amber-500/40" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-amber-400 hover:text-amber-200 font-sans font-medium cursor-pointer"
                >
                  Demo Mode — Sign In
                </button>
              </>
            )}
          </div>

          {/* Zone 3: Quick Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectModule('ai')}
              className="stark-btn-primary min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5 text-amber-300" />
              <span>JARVIS</span>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Open notifications"
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-amber-500/25 bg-[#090c14]/75 text-amber-200 hover:bg-amber-500/15 transition-colors shrink-0 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 border border-amber-300/60 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 pb-24 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Notification Centre Drawer */}
      {notifOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#070a10]/92 backdrop-blur-2xl border-l border-amber-500/25 h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-amber-500/15 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-bold text-white">Alert Grid</h3>
                <p className="text-xs text-slate-400">{unreadCount} unread notifications</p>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllNotificationsRead}
                    className="text-xs font-medium text-amber-400 hover:text-amber-200 px-2 py-1 cursor-pointer"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/8">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  No alerts active. Upcoming reminders and mission briefings will appear here.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-4 flex items-start justify-between gap-3 ${
                      n.isRead ? 'opacity-60' : 'bg-red-950/15'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{n.title}</div>
                      <div className="mt-1 text-xs text-slate-300 leading-relaxed">{n.message}</div>
                      <div className="mt-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
                        {new Date(n.createdAt).toLocaleString()}
                      </div>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => onMarkNotificationRead(n.id)}
                        className="text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0 px-2 py-1 cursor-pointer"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#06080d]/85 backdrop-blur-xl border-t border-amber-500/20 grid grid-cols-5 items-center">
        {mobilePrimary.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeModule === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelectModule(id);
                setMobileMenuOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer ${
                active ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium truncate max-w-[64px]">
                {item.id === 'home'
                  ? 'Home'
                  : item.id === 'missions'
                  ? 'Missions'
                  : item.id === 'planner'
                  ? 'Calendar'
                  : item.label}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-1 cursor-pointer ${
            !mobilePrimary.includes(activeModule) ? 'text-amber-400' : 'text-slate-400'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span className="text-[10px] font-medium">More</span>
        </button>
      </nav>

      {/* Mobile Expandable Modules Sheet */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] rounded-t-3xl bg-[#070a10]/95 backdrop-blur-2xl border-t border-amber-500/25 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-amber-500/15 flex items-center justify-between">
              <StarkLogo size={26} compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close modules menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[56px] p-3 rounded-xl border text-left flex items-center gap-3 cursor-pointer ${
                      active
                        ? 'border-amber-400/45 bg-gradient-to-br from-red-900/50 to-amber-500/15 text-white'
                        : 'border-white/10 bg-white/[0.03] text-slate-200'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 ${item.accentClass}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.label}</div>
                      <div className="text-[10px] text-slate-400 truncate">{item.subtitle}</div>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-amber-500/15 flex items-center justify-between gap-3 pb-safe">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="min-h-[44px] px-4 rounded-xl border border-red-500/30 bg-red-950/30 text-xs font-medium text-red-200 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{isDemo ? 'Exit Demo' : 'Sign Out'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
