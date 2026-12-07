import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Copy,
  FlaskConical,
  GitBranch,
  HelpCircle,
  Keyboard,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Button, SegmentedTabs, Textarea } from '../components/ui/Primitives';
import {
  BUILTIN_FUNCTION_NAMES,
  DEFAULT_EXECUTION_LIMITS,
  executePseudocode,
} from '../interpreter/index';
import type { ExecutionOutput } from '../interpreter/index';

type GuideTab = 'start' | 'logic' | 'ide' | 'syntax' | 'faq';

interface StarterExample {
  id: string;
  title: string;
  concept: string;
  explanation: string;
  code: string;
  defaultInput: string;
  inputHint?: string;
}

const STARTER_EXAMPLES: StarterExample[] = [
  {
    id: 'hello',
    title: '1. Greeting someone',
    concept: 'INPUT & OUTPUT',
    explanation:
      'Reads a line of text into the variable name, then joins it with greeting text using +. You can also use PRINT instead of OUTPUT.',
    code: `// Ask for a name and say hello\nINPUT name\nOUTPUT "Hello, " + name + "!"`,
    defaultInput: 'Maya',
    inputHint: 'Type any name on line 1',
  },
  {
    id: 'temp',
    title: '2. Variables & math',
    concept: 'SET & operators',
    explanation:
      'Converts Celsius to Fahrenheit. LogicLab automatically reads numeric lines as numbers. Assignment accepts =, TO, or <-.',
    code: `INPUT celsius\nSET fahrenheit = (celsius * 9 / 5) + 32\nOUTPUT fahrenheit`,
    defaultInput: '25',
    inputHint: 'Temperature in Celsius',
  },
  {
    id: 'decision',
    title: '3. Making decisions',
    concept: 'IF / ELSE IF / ELSE',
    explanation:
      'Checks conditions from top to bottom and runs the first branch that matches. Always finish with END IF.',
    code: `INPUT score\nIF score >= 60 THEN\n  OUTPUT "PASS"\nELSE IF score >= 50 THEN\n  OUTPUT "ALMOST"\nELSE\n  OUTPUT "TRY AGAIN"\nEND IF`,
    defaultInput: '55',
    inputHint: 'Try 75, 55, or 40',
  },
  {
    id: 'for-loop',
    title: '4. Counting with a FOR loop',
    concept: 'FOR / TO / END FOR',
    explanation:
      'Adds every integer from 1 through n. Add STEP 2 to skip by twos, or STEP -1 to count downward.',
    code: `INPUT n\nSET total = 0\nFOR i = 1 TO n\n  SET total = total + i\nEND FOR\nOUTPUT total`,
    defaultInput: '5',
    inputHint: 'Positive whole number',
  },
  {
    id: 'while-loop',
    title: '5. Repeating with WHILE',
    concept: 'WHILE / END WHILE',
    explanation:
      'Keeps looping as long as the condition stays TRUE. Remember to update your counter inside the loop so it eventually stops.',
    code: `SET count = 3\nWHILE count > 0\n  OUTPUT count\n  SET count = count - 1\nEND WHILE\nOUTPUT "Go!"`,
    defaultInput: '',
  },
  {
    id: 'arrays',
    title: '6. Finding the largest item in an array',
    concept: 'Arrays (0-indexed)',
    explanation:
      'Arrays start counting at index 0. The last valid index is LENGTH(scores) - 1.',
    code: `SET scores = [72, 88, 95, 64, 91]\nSET highest = scores[0]\nFOR i = 1 TO LENGTH(scores) - 1\n  IF scores[i] > highest THEN\n    SET highest = scores[i]\n  END IF\nEND FOR\nOUTPUT highest`,
    defaultInput: '',
  },
  {
    id: 'functions',
    title: '7. Writing a reusable function',
    concept: 'FUNCTION / RETURN',
    explanation:
      'Groups logic you want to reuse under a name. Functions accept parameters and send back a value with RETURN.',
    code: `FUNCTION square(n)\n  RETURN n * n\nEND FUNCTION\n\nINPUT value\nOUTPUT square(value)`,
    defaultInput: '7',
    inputHint: 'Any number to square',
  },
];

const SHORTCUTS: Array<{ keys: string; mac: string; action: string }> = [
  { keys: 'Ctrl + Enter', mac: 'Cmd + Enter', action: 'Run your pseudocode in the Console' },
  { keys: 'Ctrl + S', mac: 'Cmd + S', action: 'Save a named version snapshot' },
  { keys: 'Ctrl + F', mac: 'Cmd + F', action: 'Open Find & Replace in the editor' },
  { keys: 'Tab', mac: 'Tab', action: 'Indent current line or selected lines (2 spaces)' },
  { keys: 'Shift + Tab', mac: 'Shift + Tab', action: 'Remove one level of indentation' },
  { keys: 'Enter', mac: 'Enter', action: 'Auto-indent after IF, FOR, WHILE, or FUNCTION' },
];

const COMMON_ERRORS: Array<{ type: string; cause: string; fix: string }> = [
  {
    type: 'Syntax error (missing END ...)',
    cause: 'An IF, FOR, WHILE, or FUNCTION block was opened without a matching closing line.',
    fix: 'Add END IF, END FOR, END WHILE, or END FUNCTION at the end of the block.',
  },
  {
    type: 'Lexical error (unterminated string)',
    cause: 'Text inside quotes is missing its closing quote mark on the same line.',
    fix: 'Wrap text with matching double ("text") or single (\'text\') quotes.',
  },
  {
    type: 'Semantic error (undefined variable)',
    cause: 'Reading a variable before setting it, or different letter casing (total vs Total).',
    fix: 'Check capitalization and assign the variable first using SET or INPUT.',
  },
  {
    type: 'Runtime error (division by zero)',
    cause: 'Dividing or computing MOD by 0 (for example, averaging 0 scores).',
    fix: 'Guard the calculation with IF count = 0 THEN before dividing.',
  },
  {
    type: 'Runtime error (index out of bounds)',
    cause: 'Accessing arr[5] on a 5-item array whose valid indexes are 0 through 4.',
    fix: 'Loop from 0 to LENGTH(arr) - 1 instead of LENGTH(arr).',
  },
  {
    type: 'Missing input',
    cause: 'Your program hit an INPUT line after running out of queued input values.',
    fix: 'Put one value per line in Program inputs, or use Append & Run in the Console.',
  },
  {
    type: 'Stopped by safety limit',
    cause: 'Usually a WHILE loop whose condition never becomes FALSE (infinite loop).',
    fix: 'Make sure the loop variable changes toward the stopping condition each turn.',
  },
];

const BUILTIN_DOCS: Array<{ fn: string; desc: string; example: string }> = [
  { fn: 'LENGTH(v)', desc: 'Count of items in an array or characters in text', example: 'LENGTH("code") -> 4' },
  { fn: 'ABS(n)', desc: 'Positive distance from zero', example: 'ABS(-9) -> 9' },
  { fn: 'FLOOR(n)', desc: 'Round down to a whole number', example: 'FLOOR(3.9) -> 3' },
  { fn: 'CEIL(n)', desc: 'Round up to a whole number', example: 'CEIL(3.1) -> 4' },
  { fn: 'ROUND(n)', desc: 'Round to nearest whole number', example: 'ROUND(3.5) -> 4' },
  { fn: 'SQRT(n)', desc: 'Square root (n must be >= 0)', example: 'SQRT(16) -> 4' },
  { fn: 'MIN(a, b, ...)', desc: 'Smallest number among arguments', example: 'MIN(4, 2, 9) -> 2' },
  { fn: 'MAX(a, b, ...)', desc: 'Largest number among arguments', example: 'MAX(4, 2, 9) -> 9' },
  { fn: 'TO_NUMBER(v)', desc: 'Convert text or boolean to a number', example: 'TO_NUMBER("42") -> 42' },
  { fn: 'TO_STRING(v)', desc: 'Convert any value into text', example: 'TO_STRING(42) -> "42"' },
  { fn: 'UPPER(s)', desc: 'Convert text to UPPERCASE', example: 'UPPER("hi") -> "HI"' },
  { fn: 'LOWER(s)', desc: 'Convert text to lowercase', example: 'LOWER("HI") -> "hi"' },
  { fn: 'PUSH(arr, v)', desc: 'Append v to end of array; returns new length', example: 'PUSH(list, 10)' },
  { fn: 'POP(arr)', desc: 'Remove and return the last array element', example: 'POP(list)' },
];

function RunnableExampleCard({ example }: { example: StarterExample }) {
  const [stdin, setStdin] = useState(example.defaultInput);
  const [result, setResult] = useState<ExecutionOutput | null>(null);
  const [copied, setCopied] = useState(false);

  const needsInput = example.code.includes('INPUT ');

  const handleRun = () => {
    const lines = stdin.length
      ? stdin.replace(/\r\n/g, '\n').split('\n')
      : [];
    while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    setResult(executePseudocode(example.code, lines));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(example.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be restricted in sandboxed contexts
    }
  };

  return (
    <article className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#1E2634] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {example.title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{example.concept}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button size="sm" variant="ghost" onClick={handleCopy}>
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          <Button size="sm" variant="primary" onClick={handleRun}>
            <Play className="w-3.5 h-3.5" />
            Try it
          </Button>
        </div>
      </div>

      <div className="p-5 space-y-3.5">
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {example.explanation}
        </p>

        <div className="grid md:grid-cols-12 gap-3.5 items-stretch">
          <pre className="md:col-span-7 rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50 dark:bg-[#0B0E14] p-3.5 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-100 overflow-x-auto">
            <code>{example.code}</code>
          </pre>

          <div className="md:col-span-5 flex flex-col gap-2.5">
            {needsInput && (
              <div className="space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor={`guide-in-${example.id}`}
                    className="text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Sample input
                  </label>
                  {example.inputHint && (
                    <span className="text-[11px] text-slate-400 truncate">{example.inputHint}</span>
                  )}
                </div>
                <Textarea
                  id={`guide-in-${example.id}`}
                  rows={1}
                  value={stdin}
                  onChange={(e) => setStdin(e.target.value)}
                  className="font-mono text-xs py-1.5 min-h-[34px]"
                />
              </div>
            )}

            <div className="flex-1 rounded-lg border border-slate-200 dark:border-[#222B3B] bg-slate-50/70 dark:bg-[#0D1118] p-3 flex flex-col justify-between min-h-[78px]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Live output
                </span>
                {result && (
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setStdin(example.defaultInput);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>
              {!result ? (
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  Click <span className="font-medium text-slate-600 dark:text-slate-300">Try it</span> to run on the AST interpreter.
                </p>
              ) : result.status === 'success' ? (
                <div className="space-y-1">
                  <pre className="font-mono text-xs text-emerald-700 dark:text-emerald-400 whitespace-pre-wrap">
                    {result.outputText || '(No OUTPUT produced)'}
                  </pre>
                  <p className="text-[10px] font-mono tabular-nums text-slate-400">
                    {result.stepCount} steps · {result.durationMs}ms
                  </p>
                </div>
              ) : (
                <p className="font-mono text-xs text-red-600 dark:text-red-400">
                  {result.errors[0]?.message ?? 'Provide a sample input value and run again.'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

interface UserGuidePageProps {
  onCreateProject: () => void;
  onOpenLogic: () => void;
  onOpenIde: () => void;
}

export function UserGuidePage({
  onCreateProject,
  onOpenLogic,
  onOpenIde,
}: UserGuidePageProps) {
  const [tab, setTab] = useState<GuideTab>('start');

  return (
    <div className="space-y-8 max-w-5xl pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Beginner User Guide
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
            A plain-English walkthrough for planning algorithms, writing runnable pseudocode, testing your solutions, and using progressive hints in LogicLab.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <Button size="sm" variant="secondary" onClick={onOpenIde}>
            <Code2 className="w-3.5 h-3.5" />
            Open IDE
          </Button>
          <Button size="sm" variant="primary" onClick={onCreateProject}>
            <Plus className="w-3.5 h-3.5" />
            New project
          </Button>
        </div>
      </div>

      {/* Section selector */}
      <div className="overflow-x-auto pb-1">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'start', label: 'Quick Start' },
            { value: 'logic', label: 'Logic Builder' },
            { value: 'ide', label: 'Pseudocode IDE' },
            { value: 'syntax', label: 'Syntax & Live Examples' },
            { value: 'faq', label: 'Hints, Errors & FAQ' },
          ]}
        />
      </div>

      {/* TAB 1: QUICK START */}
      {tab === 'start' && (
        <div className="space-y-6">
          {/* Two systems overview */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-[#1E2634]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Two connected workspaces in every project
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                LogicLab teaches problem-solving step by step—not by handing out copied answers.
              </p>
            </div>
            <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-[#1E2634]">
              <div className="p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>1. Logic Builder</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Plan how to solve the problem in plain English before writing code. Organize ordered steps, link dependencies, inspect the auto-drawn flowchart, check your reasoning against 12 criteria, and approve your own plan.
                </p>
                <button
                  type="button"
                  onClick={onOpenLogic}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline pt-1"
                >
                  Go to Logic Builder
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-5 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <Code2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>2. Pseudocode IDE</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Translate your steps into clean, readable pseudocode and run it on a real deterministic interpreter. Add custom test cases to verify edge cases, and unlock step-by-step hints if you get stuck.
                </p>
                <button
                  type="button"
                  onClick={onOpenIde}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline pt-1"
                >
                  Go to Pseudocode IDE
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>

          {/* 5-step workflow */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Your 5-step learning workflow
            </h2>
            <ol className="grid sm:grid-cols-5 gap-4 text-xs">
              {[
                ['01', 'Pick a project', 'Open a starter project from the sidebar dropdown or click New project.'],
                ['02', 'Plan in steps', 'Write what goes in, what checks happen, and what prints out in Logic Builder.'],
                ['03', 'Review & approve', 'Run Review logic to catch missing edge cases, then manually approve your plan.'],
                ['04', 'Write & run code', 'Turn each step into pseudocode in the IDE and press Run (Ctrl+Enter).'],
                ['05', 'Test & complete', 'Run custom test cases, resolve open issues, and mark the project complete.'],
              ].map(([num, title, body]) => (
                <li
                  key={num}
                  className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-3.5 space-y-1.5"
                >
                  <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                    Step {num}
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{title}</p>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{body}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* Starter projects */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="p-5 border-b border-slate-200 dark:border-[#1E2634]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Your 5-minute starter tutorial
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every new account and guest workspace starts with two built-in practice projects.
              </p>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
              <div className="p-5 space-y-1.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Prime Number Verifier — <span className="font-normal text-emerald-600 dark:text-emerald-400">Best first example</span>
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Already includes an approved 5-step logic plan, working pseudocode, and 4 test cases. Select it in the sidebar, open <strong>Pseudocode IDE</strong>, and click <strong>Run tests</strong> to see what a finished project looks like.
                </p>
              </div>
              <div className="p-5 space-y-2">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Class Score Average &amp; Pass Count — <span className="font-normal text-amber-600 dark:text-amber-400">Best hands-on exercise</span>
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Intentionally includes two realistic beginner bugs so you can practice debugging:
                </p>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 pl-1">
                  <li>Select it in the sidebar dropdown and open <strong>Logic Builder</strong>.</li>
                  <li>Add a <strong>Validation</strong> step right after Step 1 to handle <code className="font-mono">N &lt;= 0</code> (print <code className="font-mono">"NO SCORES"</code> instead of dividing by zero).</li>
                  <li>Run <strong>Review logic</strong>, then open the <strong>Approval</strong> tab and click <strong>Approve logic plan</strong>.</li>
                  <li>Switch to <strong>Pseudocode IDE</strong>, click <strong>Run tests</strong>, fix both the <code className="font-mono">N &lt;= 0</code> check and the passing threshold (<code className="font-mono">&gt;= 60</code>), then re-run until every test passes.</li>
                  <li>Click <strong>Complete</strong> in the IDE toolbar to finish your first project!</li>
                </ol>
              </div>
            </div>
          </section>

          {/* Account note */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-slate-50 dark:bg-[#0D1118] p-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <strong className="text-slate-900 dark:text-slate-100">Session privacy note:</strong>{' '}
            For security, LogicLab keeps your sign-in token in memory rather than browser storage. If you refresh or close the tab, sign back in—registered accounts keep all saved projects, snapshots, and test cases intact.
          </section>
        </div>
      )}

      {/* TAB 2: LOGIC BUILDER */}
      {tab === 'logic' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Four authoring views
            </h2>
            <div className="grid sm:grid-cols-2 gap-4 text-xs">
              {[
                ['Combined (default)', 'View your structured step cards alongside free-form reasoning notes on the same screen.'],
                ['Steps', 'Focus purely on adding, editing, duplicating, and dragging your ordered step cards.'],
                ['Free Writing', 'Use an expanded writing area to brainstorm ideas, assumptions, and edge cases in plain sentences.'],
                ['Flow Canvas', 'Inspect a live visual flowchart built directly from your steps and dependencies. Click any node to jump back and edit it.'],
              ].map(([name, desc]) => (
                <div key={name} className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-3.5 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{name}</p>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Choosing the right step type
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Drag the grip handle on any card (or click the Up / Down arrows) to reorder steps anytime.
              </p>
            </div>
            <dl className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                ['Input', 'Read data given to the program (e.g., a number N or list of scores).'],
                ['Validation', 'Guard against invalid or empty input before doing math (e.g., N <= 0).'],
                ['Storage', 'Initialize variables, counters, flags, or arrays.'],
                ['Processing', 'Compute values, formulas, or transformations.'],
                ['Decision', 'Branch based on a TRUE/FALSE condition (IF / ELSE).'],
                ['Loop', 'Repeat work for each item or while a condition holds.'],
                ['Output', 'Print or display the final answer.'],
                ['Custom', 'Any specialized step that does not fit the above.'],
              ].map(([type, desc]) => (
                <div key={type} className="rounded-lg border border-slate-200 dark:border-[#1E2634] p-3 space-y-1">
                  <dt className="font-semibold text-slate-900 dark:text-slate-100">{type}</dt>
                  <dd className="text-slate-500 dark:text-slate-400 leading-snug">{desc}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
            <div className="p-5 flex gap-3">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  12-criteria AI Logic Review
                </h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Click <strong>Review logic</strong> to analyze your plan across 12 areas: understanding, inputs, outputs, correctness, order, completeness, conditions, loop termination, edge cases, contradictions, redundancy, and dependencies. Re-running a review shows which issues were resolved since the previous version.
                </p>
              </div>
            </div>
            <div className="p-5 space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Why approval is always manual
              </h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                AI review gives an advisory <strong>AI recommendation</strong> only—it can never auto-approve your plan. Open the <strong>Approval</strong> tab, jot down any edge cases you checked, and click <strong>Approve logic plan</strong> yourself once you are confident.
              </p>
            </div>
            <div className="p-5 space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Autosave &amp; version snapshots
              </h3>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Edits autosave <strong>1.2 seconds</strong> after you stop typing. Before trying a big change, click <strong>Save snapshot</strong> to store a labeled version. Restoring an older version from <strong>Versions</strong> automatically backs up your current draft first.
              </p>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: PSEUDOCODE IDE */}
      {tab === 'ide' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              How the IDE panels fit together
            </h2>
            <div className="grid md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-4 space-y-1.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Left · Logic Plan Reference
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Keep your problem statement and logic steps visible while coding (toggle with <strong>Logic plan</strong> on wide screens). Click <strong>Map</strong> on a step to attach it to specific line numbers—clicking the step highlights and jumps right to those lines.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-4 space-y-1.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Center · Syntax-Highlighted Editor
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Every highlighted word is a real executable keyword. Live static checking flags missing <code className="font-mono">END</code> lines or undefined variables as you type. Click the <strong>Book</strong> icon anytime for a quick grammar popup.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-4 space-y-1.5">
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  Right · Console, Tests &amp; Review
                </p>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Drag the vertical divider to resize on desktop. Switch tabs between <strong>Console</strong> (inputs, output, final variables), <strong>Input &amp; Tests</strong> (saved test cases), and <strong>Review</strong> (AI mistake detection).
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
            <div className="p-5 flex gap-3">
              <Play className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Providing program inputs (INPUT)
                </h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Type <strong>one value per line</strong> in the <strong>Program inputs</strong> box inside the Console tab. Numbers (like <code className="font-mono">42</code> or <code className="font-mono">-3.5</code>) and booleans (<code className="font-mono">TRUE</code> / <code className="font-mono">FALSE</code>) are parsed automatically; everything else is treated as text. If your program asks for more inputs than you supplied, use the inline <strong>Append &amp; Run</strong> prompt.
                </p>
              </div>
            </div>
            <div className="p-5 flex gap-3">
              <FlaskConical className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Writing strong custom test cases
                </h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Open the <strong>Input &amp; Tests</strong> tab and click <strong>Add</strong>. Include three kinds of cases: a <strong>normal case</strong> (typical input), a <strong>boundary case</strong> (like exactly <code className="font-mono">60</code> or <code className="font-mono">2</code>), and an <strong>edge case</strong> (like <code className="font-mono">0</code> or negative numbers).
                </p>
              </div>
            </div>
            <div className="p-5 flex gap-3">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Finding mistakes with AI review
                </h3>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Click <strong>Find mistakes</strong> to inspect syntax issues, logic bugs, and edge cases. Click any line reference to jump directly to that line in the editor, and click <strong>Get hint</strong> for guided coaching without changing your code.
                </p>
              </div>
            </div>
          </section>

          {/* Keyboard shortcuts */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E2634] flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Editor keyboard shortcuts
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="px-5 py-3 grid sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-4 flex items-center gap-2 font-mono text-[11px]">
                    <kbd className="px-2 py-0.5 rounded border border-slate-200 dark:border-[#2A3446] bg-slate-50 dark:bg-[#0D1118] text-slate-800 dark:text-slate-200">
                      {s.keys}
                    </kbd>
                    {s.mac !== s.keys && (
                      <span className="text-slate-400 hidden lg:inline">/ {s.mac}</span>
                    )}
                  </div>
                  <p className="sm:col-span-8 text-slate-600 dark:text-slate-300">{s.action}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: SYNTAX & LIVE EXAMPLES */}
      {tab === 'syntax' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-slate-50 dark:bg-[#0D1118] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>
                Keywords are <strong>case-insensitive</strong> (<code className="font-mono">SET</code> = <code className="font-mono">set</code>). Variable and function names are <strong>case-sensitive</strong> (<code className="font-mono">n</code> &ne; <code className="font-mono">N</code>). Comments start with <code className="font-mono">//</code> or <code className="font-mono">#</code>.
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {STARTER_EXAMPLES.map((example) => (
              <RunnableExampleCard key={example.id} example={example} />
            ))}
          </div>

          {/* Operators quick grid */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Operators at a glance
            </h2>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-3 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Math</p>
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  + &nbsp; - &nbsp; * &nbsp; / &nbsp; MOD &nbsp; %
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Use <code className="font-mono">MOD</code> for remainders (e.g., <code className="font-mono">10 MOD 3 = 1</code>).
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-3 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Comparisons</p>
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  = &nbsp; == &nbsp; != &nbsp; &lt;&gt; &nbsp; &lt; &nbsp; &lt;= &nbsp; &gt; &nbsp; &gt;=
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Always return <code className="font-mono">TRUE</code> or <code className="font-mono">FALSE</code>.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-[#1E2634] bg-slate-50/70 dark:bg-[#0D1118] p-3 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">Logical</p>
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                  AND &nbsp; OR &nbsp; NOT
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Combine conditions (e.g., <code className="font-mono">age &gt;= 18 AND hasId</code>).
                </p>
              </div>
            </div>
          </section>

          {/* Built-in functions */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E2634]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Built-in functions ({BUILTIN_FUNCTION_NAMES.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Ready to use anywhere in your pseudocode without defining them first.
              </p>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
              {BUILTIN_DOCS.map((item) => (
                <div key={item.fn} className="px-5 py-2.5 grid sm:grid-cols-12 gap-2 items-center">
                  <code className="sm:col-span-3 font-semibold text-blue-600 dark:text-blue-400">
                    {item.fn}
                  </code>
                  <p className="sm:col-span-5 text-slate-600 dark:text-slate-300">{item.desc}</p>
                  <code className="sm:col-span-4 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.example}
                  </code>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 5: HINTS, ERRORS & FAQ */}
      {tab === 'faq' && (
        <div className="space-y-6">
          {/* 4-level progressive hints */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E2634] flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  How the 4-level progressive hints work
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Hints unlock strictly one level at a time per issue (1 &rarr; 2 &rarr; 3 &rarr; 4) and are tracked separately for Logic Builder and Pseudocode IDE.
                </p>
              </div>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
              {[
                ['Hint 1', 'Question — Asks a guiding question', 'Direction — Gentle conceptual nudge'],
                ['Hint 2', 'Concept — Explains the relevant logic idea', 'Guidance — More specific debugging pointer'],
                ['Hint 3', 'Reasoning — Points to missing or flawed logic', 'Concept — Underlying concept explanation'],
                ['Hint 4', 'Blueprint — Detailed conceptual walkthrough', 'Strong Guide — Guided fix (never auto-edits code)'],
              ].map(([lvl, logicDesc, codeDesc]) => (
                <div key={lvl} className="px-5 py-3 grid sm:grid-cols-12 gap-2">
                  <span className="sm:col-span-2 font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {lvl}
                  </span>
                  <span className="sm:col-span-5 text-slate-700 dark:text-slate-200">
                    <strong className="font-medium text-slate-500 dark:text-slate-400">Logic:</strong> {logicDesc}
                  </span>
                  <span className="sm:col-span-5 text-slate-700 dark:text-slate-200">
                    <strong className="font-medium text-slate-500 dark:text-slate-400">Code:</strong> {codeDesc}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Common errors */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E2634]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Common beginner errors &amp; how to fix them
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
              {COMMON_ERRORS.map((err) => (
                <div key={err.type} className="px-5 py-3.5 grid md:grid-cols-12 gap-2">
                  <p className="md:col-span-3 font-semibold text-slate-900 dark:text-slate-100">
                    {err.type}
                  </p>
                  <p className="md:col-span-4 text-slate-600 dark:text-slate-400 leading-relaxed">
                    {err.cause}
                  </p>
                  <p className="md:col-span-5 text-slate-700 dark:text-slate-200 leading-relaxed">
                    {err.fix}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* FAQ */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] divide-y divide-slate-200 dark:divide-[#1E2634] text-xs">
            <div className="px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Frequently asked questions
              </h2>
            </div>
            {[
              [
                'What is required to mark a project Complete?',
                'By default, three checks apply: (1) your Logic Plan is manually approved by you, (2) all saved custom test cases pass, and (3) no critical review issues remain open.',
              ],
              [
                'Can I recover an older draft if I break my code or plan?',
                'Yes. Use Undo for quick changes, or open Versions (vX in the IDE) to restore any saved snapshot. Restoring automatically backs up your current draft first.',
              ],
              [
                'What happens if AI review is unavailable?',
                'AI reviews and progressive hints require a server-side Gemini API key. Even without AI configured, Logic Builder, Flow Canvas, Pseudocode Editor, deterministic execution, and custom test cases all work normally.',
              ],
              [
                'Can I write pseudocode before finishing a logic plan?',
                'Yes—both workspaces operate independently. Planning first simply makes edge cases easier to catch, and approving your logic plan unlocks the default project completion gate.',
              ],
            ].map(([q, a]) => (
              <div key={q} className="px-5 py-3.5 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">{q}</p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{a}</p>
              </div>
            ))}
          </section>

          {/* Safety limits */}
          <section className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#11161F] p-5 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Interpreter safety limits
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Protects your session from accidental infinite loops or runaway recursion.
              </p>
            </div>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              {[
                ['Max executed statements', DEFAULT_EXECUTION_LIMITS.maxSteps.toLocaleString()],
                ['Max loop iterations', DEFAULT_EXECUTION_LIMITS.maxLoopIterations.toLocaleString()],
                ['Timeout limit', `${DEFAULT_EXECUTION_LIMITS.maxExecutionMs} ms`],
                ['Max output size', `${DEFAULT_EXECUTION_LIMITS.maxOutputChars.toLocaleString()} chars`],
                ['Max call stack depth', String(DEFAULT_EXECUTION_LIMITS.maxCallDepth)],
                ['Max array elements', DEFAULT_EXECUTION_LIMITS.maxArrayLength.toLocaleString()],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#0D1118] border border-slate-200 dark:border-[#1E2634]"
                >
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    {val}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}
