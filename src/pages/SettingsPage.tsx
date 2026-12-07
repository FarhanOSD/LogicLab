import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import {
  BUILTIN_FUNCTION_NAMES,
  DEFAULT_EXECUTION_LIMITS,
  LANGUAGE_REFERENCE,
} from '../interpreter/index';
import { Button, FieldLabel, Input, SegmentedTabs, Select } from '../components/ui/Primitives';

export function SettingsPage() {
  const { user, updatePreferences, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { pushToast } = useToast();

  const [name, setName] = useState(user?.name ?? '');
  const [fontSize, setFontSize] = useState(user?.preferences.editorFontSize ?? 14);
  const [autosave, setAutosave] = useState(user?.preferences.autosaveEnabled ?? true);
  const [wordWrap, setWordWrap] = useState(user?.preferences.wordWrap ?? false);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updatePreferences({
        name: name.trim() || user?.name,
        theme,
        editorFontSize: fontSize,
        autosaveEnabled: autosave,
        wordWrap,
      });
      pushToast('Preferences saved.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save preferences.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Configure workspace theme, editor behavior, and review deterministic interpreter safety bounds.
        </p>
      </div>

      {/* Account & Editor Preferences */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] divide-y divide-slate-200 dark:divide-[#1E2634]"
      >
        <div className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Account &amp; appearance
          </h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="set-name" label="Display name" />
              <Input
                id="set-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={80}
              />
            </div>
            <div>
              <FieldLabel label="Account email" />
              <Input
                value={user?.isGuest ? 'Isolated guest session' : user?.email ?? ''}
                disabled
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div>
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">Color theme</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Dark theme is optimized for extended pseudocode sessions.
              </p>
            </div>
            <SegmentedTabs
              value={theme}
              onChange={(next) => setTheme(next)}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
              ]}
            />
          </div>
        </div>

        <div className="p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Editor defaults
          </h2>
          <div className="grid sm:grid-cols-3 gap-4 items-center">
            <div>
              <FieldLabel htmlFor="set-font" label="Font size" />
              <Select
                id="set-font"
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
              >
                {[12, 13, 14, 15, 16, 18].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}px (JetBrains Mono)
                  </option>
                ))}
              </Select>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={autosave}
                onChange={(e) => setAutosave(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
              />
              <span>Enable debounced autosave (1.2s)</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-4">
              <input
                type="checkbox"
                checked={wordWrap}
                onChange={(e) => setWordWrap(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
              />
              <span>Wrap long editor lines</span>
            </label>
          </div>
        </div>

        <div className="px-5 py-3.5 flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={logout}>
            Sign out
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            Save preferences
          </Button>
        </div>
      </form>

      {/* Deterministic Interpreter Safety Limits */}
      <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Deterministic interpreter safety limits
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Pseudocode runs through a custom Lexer, Parser, and tree-walking AST evaluator—never via eval() or an LLM.
          </p>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
          {[
            ['Max execution steps', DEFAULT_EXECUTION_LIMITS.maxSteps.toLocaleString()],
            ['Max loop iterations', DEFAULT_EXECUTION_LIMITS.maxLoopIterations.toLocaleString()],
            ['Timeout limit', `${DEFAULT_EXECUTION_LIMITS.maxExecutionMs} ms`],
            ['Max output size', `${DEFAULT_EXECUTION_LIMITS.maxOutputChars.toLocaleString()} chars`],
            ['Max call stack depth', String(DEFAULT_EXECUTION_LIMITS.maxCallDepth)],
            ['Max array elements', DEFAULT_EXECUTION_LIMITS.maxArrayLength.toLocaleString()],
          ].map(([label, val]) => (
            <div key={label} className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1118] border border-slate-200 dark:border-[#1E2634]">
              <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {val}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Supported Pseudocode Specification */}
      <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-[#1E2634]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Executable pseudocode specification
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Built-in functions: <code className="text-[11px]">{BUILTIN_FUNCTION_NAMES.join(', ')}</code>
          </p>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
          {LANGUAGE_REFERENCE.map((item) => (
            <div key={item.keyword} className="px-5 py-3 grid sm:grid-cols-12 gap-2">
              <code className="sm:col-span-3 font-semibold text-blue-600 dark:text-blue-400">
                {item.keyword}
              </code>
              <code className="sm:col-span-4 text-slate-700 dark:text-slate-200 text-[11px]">
                {item.syntax}
              </code>
              <p className="sm:col-span-5 text-slate-500 dark:text-slate-400">{item.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
