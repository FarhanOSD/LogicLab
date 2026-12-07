import { ArrowRight, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { ApiError } from '../../lib/api';
import { LogicLabMark } from '../layout/AppShell';
import { Button, FieldLabel, Input, SegmentedTabs } from '../ui/Primitives';

export function AuthScreen() {
  const { login, register, startGuestWorkspace } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pushToast } = useToast();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(name, email, password);
        pushToast('Account created with starter projects.', 'success');
      } else {
        await login(email, password);
        pushToast('Signed in to LogicLab.', 'success');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setGuestLoading(true);
    try {
      await startGuestWorkspace();
      pushToast('Private guest workspace ready with 2 starter projects.', 'info');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to start guest workspace.');
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      {/* Minimal 3-zone top bar */}
      <header className="h-14 px-6 flex items-center justify-between gap-8 border-b border-slate-200 dark:border-[#1E2634] bg-white dark:bg-[#11161F]">
        <div className="flex items-center gap-2.5 font-display font-bold text-base tracking-tight whitespace-nowrap shrink-0">
          <LogicLabMark className="w-5 h-5 text-blue-600 dark:text-blue-500" />
          <span>LogicLab</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1A212E] transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <Button variant="primary" size="sm" onClick={handleGuest} loading={guestLoading}>
            Open Workspace
          </Button>
        </div>
      </header>

      {/* Main 2-column balanced split */}
      <div className="flex-1 grid lg:grid-cols-12 items-stretch max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 gap-12">
        {/* Left: calm architectural explanation + concrete logic-to-code artifact */}
        <section className="lg:col-span-7 flex flex-col justify-center space-y-8">
          <div className="space-y-4">
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12] text-slate-900 dark:text-slate-50 max-w-xl">
              Think through the algorithm before you write a single line.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 max-w-xl leading-relaxed">
              LogicLab pairs a structured logic-plan builder with a deterministic pseudocode
              interpreter, custom test runner, and progressive hints that guide your reasoning
              without overwriting your work.
            </p>
          </div>

          {/* Concrete preview artifact showing the two interconnected systems */}
          <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#222B3B]">
              <div className="p-5 space-y-3">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  01. Structured Logic Plan
                </p>
                <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                  <li className="flex gap-2.5">
                    <span className="font-mono tabular-nums text-slate-400">1</span>
                    <span>Read integer N from input</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-mono tabular-nums text-slate-400">2</span>
                    <span>Reject N &le; 1 as not prime</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-mono tabular-nums text-slate-400">3</span>
                    <span>Check divisors 2 to floor(&radic;N)</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-mono tabular-nums text-slate-400">4</span>
                    <span>Print classification result</span>
                  </li>
                </ol>
                <p className="pt-2 text-[11px] text-emerald-600 dark:text-emerald-400 border-t border-slate-100 dark:border-[#1D2533]">
                  Reviewed across 12 criteria · Approved by learner
                </p>
              </div>
              <div className="p-5 bg-slate-50/70 dark:bg-[#0D1118] space-y-3">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  02. Deterministic Execution
                </p>
                <pre className="text-[12px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 overflow-x-auto">
                  <code>
                    <span className="text-blue-600 dark:text-blue-400">INPUT</span> n{'\n'}
                    <span className="text-blue-600 dark:text-blue-400">IF</span> n &lt;= 1{' '}
                    <span className="text-blue-600 dark:text-blue-400">THEN</span>
                    {'\n  '}
                    <span className="text-blue-600 dark:text-blue-400">OUTPUT</span>{' '}
                    <span className="text-emerald-600 dark:text-emerald-400">&quot;NOT PRIME&quot;</span>
                    {'\n'}
                    <span className="text-blue-600 dark:text-blue-400">END IF</span>
                  </code>
                </pre>
                <p className="pt-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 border-t border-slate-200/70 dark:border-[#1D2533]">
                  AST interpreter · 4/4 tests · No eval
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-2 text-xs text-slate-600 dark:text-slate-400">
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">
                Deterministic runtime
              </p>
              <p className="leading-relaxed">Lexer, parser, AST, and loop-safe evaluator.</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">
                4-level hints
              </p>
              <p className="leading-relaxed">Separate progressive coaching per detected issue.</p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mb-0.5">
                Manual approval
              </p>
              <p className="leading-relaxed">AI recommends readiness; you own final sign-off.</p>
            </div>
          </div>
        </section>

        {/* Right: Sign in / Register / Instant guest workspace */}
        <section className="lg:col-span-5 flex flex-col justify-center">
          <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-6 sm:p-7 space-y-6">
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {mode === 'login' ? 'Sign in to your workspace' : 'Create a private account'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your logic plans, pseudocode revisions, and hint history stay isolated to your account.
              </p>
            </div>

            <SegmentedTabs
              value={mode}
              onChange={(v) => {
                setMode(v);
                setError(null);
              }}
              options={[
                { value: 'login', label: 'Sign In' },
                { value: 'register', label: 'Create Account' },
              ]}
              className="w-full grid grid-cols-2"
            />

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <FieldLabel htmlFor="auth-name" label="Full name" required />
                  <Input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Ada Lovelace"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                  />
                </div>
              )}
              <div>
                <FieldLabel htmlFor="auth-email" label="Email address" required />
                <Input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div>
                <FieldLabel
                  htmlFor="auth-password"
                  label="Password"
                  hint={mode === 'register' ? 'Min 8 characters' : undefined}
                  required
                />
                <Input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                />
              </div>

              {error && (
                <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              <Button type="submit" variant="primary" className="w-full" loading={submitting}>
                {mode === 'login' ? 'Sign In' : 'Create Account'}
              </Button>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t border-slate-200 dark:border-[#222B3B]" />
              <span className="px-3 text-[11px] text-slate-400 dark:text-slate-500">or</span>
              <div className="flex-1 border-t border-slate-200 dark:border-[#222B3B]" />
            </div>

            <Button
              variant="secondary"
              className="w-full"
              onClick={handleGuest}
              loading={guestLoading}
            >
              <span>Try Private Guest Workspace</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
