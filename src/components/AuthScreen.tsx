import React, { useState } from 'react';
import { ArrowRight, KeyRound, Mail, ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react';
import {
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import { IronManVideoBackdrop } from './IronManVideoBackdrop';
import { ArcReactor, StarkLogo } from './StarkBrand';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  onEnterDemo: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onEnterDemo }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        await resetPassword(email.trim());
        setNotice('Password recovery link sent to your email.');
        setMode('login');
      } else if (mode === 'register') {
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          setLoading(false);
          return;
        }
        await signUpWithEmail(email.trim(), password, displayName);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Authentication failed.';
      if (raw.includes('operation-not-allowed')) {
        setError(
          'Email/password authentication is not enabled on this Firebase project yet. Please sign in with Google below or enable Email/Password in Firebase Console.',
        );
      } else {
        setError(raw);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col lg:flex-row bg-[#040507] text-slate-100 overflow-hidden">
      {/* Live Iron Man full-screen video background */}
      <IronManVideoBackdrop intensity="auth" enabled />

      {/* Left Cinematic Hero */}
      <div className="relative z-10 flex-1 min-h-[290px] lg:min-h-screen flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between gap-4">
          <StarkLogo size={38} />
          <div className="lg:hidden">
            <PWAInstallButton compact />
          </div>
        </div>

        <div className="max-w-xl my-8 lg:my-0">
          <div className="flex items-center gap-3 text-amber-400 text-xs font-mono uppercase tracking-[0.18em]">
            <span>Personal Operating System</span>
            <span aria-hidden="true">·</span>
            <span className="text-cyan-300">Mark Core</span>
          </div>

          <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white [text-wrap:balance] drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)]">
            Your Life. Your Mission. Your Command.
          </h1>

          <p className="mt-4 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-lg drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
            Step inside the Stark Command Center. Coordinate JARVIS AI, missions, armor fitness
            protocols, calendar schedules, notes, learning roadmaps, and finances in one private OS.
          </p>

          <div className="mt-8 hidden sm:grid grid-cols-3 gap-5 border-t border-amber-500/20 pt-5 max-w-lg">
            <div>
              <div className="font-display text-lg font-bold text-amber-300">JARVIS AI</div>
              <div className="text-xs text-slate-300/80">Voice &amp; action intelligence</div>
            </div>
            <div>
              <div className="font-display text-lg font-bold text-red-400">12 Modules</div>
              <div className="text-xs text-slate-300/80">Full life operations</div>
            </div>
            <div>
              <div className="font-display text-lg font-bold text-cyan-300">Cloud Sync</div>
              <div className="text-xs text-slate-300/80">PostgreSQL &amp; PWA</div>
            </div>
          </div>
        </div>

        <div className="hidden lg:flex items-center justify-between max-w-md gap-6">
          <PWAInstallButton />
          <div className="flex items-center gap-2.5 text-xs text-slate-300/80">
            <ArcReactor size="sm" state="idle" />
            <span>Arc Reactor Online</span>
          </div>
        </div>
      </div>

      {/* Right Translucent Metallic Titanium Auth Panel */}
      <div className="relative z-10 w-full lg:w-[460px] shrink-0 flex items-center justify-center bg-[#06080d]/78 backdrop-blur-xl border-t lg:border-t-0 lg:border-l border-amber-500/20 p-6 sm:p-10 shadow-[-20px_0_60px_rgba(0,0,0,0.65)]">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-medium">
            <ShieldCheck className="w-4 h-4" />
            <span>Authenticated Command Access</span>
          </div>
          <h2 className="mt-2 font-display text-3xl font-bold text-white tracking-wide">
            {mode === 'login'
              ? 'Access STARKCORE'
              : mode === 'register'
              ? 'Initialize Profile'
              : 'Recover Credentials'}
          </h2>

          {error && (
            <div className="mt-4 rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-3 text-xs text-red-200 leading-relaxed">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-xs text-emerald-200 leading-relaxed">
              {notice}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="mt-6 w-full min-h-[46px] flex items-center justify-center gap-3 rounded-xl bg-white text-slate-950 font-semibold text-sm hover:bg-amber-50 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-white/10" />
            <span>or email credentials</span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Operator Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Tony Stark"
                    className="stark-input w-full min-h-[44px] rounded-xl pl-10 pr-3.5 text-sm placeholder:text-slate-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tony@starkindustries.com"
                  className="stark-input w-full min-h-[44px] rounded-xl pl-10 pr-3.5 text-sm placeholder:text-slate-500"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="stark-input w-full min-h-[44px] rounded-xl pl-10 pr-3.5 text-sm placeholder:text-slate-500"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="stark-btn-primary w-full min-h-[46px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <span>
                {loading
                  ? 'Authenticating...'
                  : mode === 'login'
                  ? 'Enter Command Center'
                  : mode === 'register'
                  ? 'Create Profile'
                  : 'Send Recovery Link'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-xs text-slate-300">
            {mode === 'login' ? (
              <>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
                >
                  Create account
                </button>
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
              >
                Back to sign in
              </button>
            )}
          </div>

          <div className="mt-6 pt-5 border-t border-white/10">
            <button
              type="button"
              onClick={onEnterDemo}
              className="w-full min-h-[44px] rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-sm font-medium hover:bg-amber-500/18 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Preview Demo Mode</span>
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-400">
              Demo Mode uses sample data in memory. Sign in to sync with PostgreSQL.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
