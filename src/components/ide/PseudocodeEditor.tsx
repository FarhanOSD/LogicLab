import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { BUILTIN_FUNCTION_SET, tokenize } from '../../interpreter/index';
import type { Token } from '../../interpreter/index';
import { Button } from '../ui/Primitives';

interface LineMarker {
  severity: 'error' | 'warning' | 'ai';
  message: string;
}

interface PseudocodeEditorProps {
  value: string;
  onChange: (next: string) => void;
  fontSize: number;
  wordWrap: boolean;
  lineMarkers: Map<number, LineMarker>;
  highlightedRange?: { start: number; end: number } | null;
  jumpRequest?: { line: number; seq: number } | null;
  onRunShortcut: () => void;
  onSaveShortcut: () => void;
  onCursorChange?: (line: number, column: number) => void;
  findOpen: boolean;
  onFindOpenChange: (open: boolean) => void;
}

const INDENT = '  ';

const OPEN_BLOCK_RE = /^\s*(IF\b.*\bTHEN|IF\b.*|ELSE\s+IF\b.*|ELSE|FOR\b.*|WHILE\b.*|FUNCTION\b.*)\s*$/i;
const CLOSE_BLOCK_RE = /^\s*(END\s+IF|END\s+FOR|END\s+WHILE|END\s+FUNCTION|ELSE|ELSE\s+IF\b.*)\s*$/i;

function tokenColorClass(tok: Token): string {
  switch (tok.type) {
    case 'KEYWORD':
      if (tok.canonical === 'AND' || tok.canonical === 'OR' || tok.canonical === 'NOT' || tok.canonical === 'MOD') {
        return 'text-amber-600 dark:text-amber-400 font-medium';
      }
      return 'text-blue-600 dark:text-blue-400 font-semibold';
    case 'BOOLEAN':
      return 'text-amber-600 dark:text-amber-400 font-medium';
    case 'NUMBER':
      return 'text-teal-700 dark:text-teal-300';
    case 'STRING':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'COMMENT':
      return 'text-slate-400 dark:text-slate-500 italic';
    case 'OPERATOR':
    case 'ASSIGN':
      return 'text-sky-700 dark:text-sky-300';
    case 'IDENTIFIER':
      if (BUILTIN_FUNCTION_SET.has(tok.value.toUpperCase())) {
        return 'text-indigo-600 dark:text-indigo-300 font-medium';
      }
      return 'text-slate-900 dark:text-slate-100';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

/**
 * Renders highlighted tokens into safe React nodes (zero innerHTML / XSS risk).
 */
function renderHighlightedLine(lineText: string): ReactNode {
  if (!lineText) return ' ';
  const { allTokens } = tokenize(lineText);
  const parts: ReactNode[] = [];
  let cursor = 0;

  for (let i = 0; i < allTokens.length; i++) {
    const tok = allTokens[i];
    if (tok.type === 'EOF' || tok.type === 'NEWLINE') continue;
    const { startOffset, endOffset } = tok.span;
    if (startOffset > cursor) {
      parts.push(lineText.slice(cursor, startOffset));
    }
    const rawSlice = lineText.slice(startOffset, endOffset);
    parts.push(
      <span key={i} className={tokenColorClass(tok)}>
        {rawSlice}
      </span>,
    );
    cursor = endOffset;
  }
  if (cursor < lineText.length) {
    parts.push(lineText.slice(cursor));
  }
  return parts.length > 0 ? parts : ' ';
}

export function PseudocodeEditor({
  value,
  onChange,
  fontSize,
  wordWrap,
  lineMarkers,
  highlightedRange,
  jumpRequest,
  onRunShortcut,
  onSaveShortcut,
  onCursorChange,
  findOpen,
  onFindOpenChange,
}: PseudocodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const [activeLine, setActiveLine] = useState(1);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');

  const lines = useMemo(() => value.split('\n'), [value]);
  const lineHeightPx = Math.round(fontSize * 1.65);

  const highlightedLines = useMemo(
    () => lines.map((line) => renderHighlightedLine(line)),
    [lines],
  );

  const matchCount = useMemo(() => {
    if (!findQuery) return 0;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return (value.match(new RegExp(escaped, 'gi')) ?? []).length;
  }, [value, findQuery]);

  const syncScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const updateCursorMeta = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart;
    const before = value.slice(0, pos);
    const split = before.split('\n');
    const line = split.length;
    const col = split[split.length - 1].length + 1;
    setActiveLine(line);
    onCursorChange?.(line, col);
  };

  useEffect(() => {
    if (!jumpRequest || !textareaRef.current) return;
    const targetLine = Math.max(1, Math.min(jumpRequest.line, lines.length));
    let offset = 0;
    for (let i = 0; i < targetLine - 1; i++) {
      offset += lines[i].length + 1;
    }
    const ta = textareaRef.current;
    ta.focus();
    ta.setSelectionRange(offset, offset + (lines[targetLine - 1]?.length ?? 0));
    const scrollTarget = Math.max(0, (targetLine - 4) * lineHeightPx);
    ta.scrollTop = scrollTarget;
    syncScroll();
    setActiveLine(targetLine);
    onCursorChange?.(targetLine, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpRequest?.seq]);

  const applyEdit = (nextText: string, selStart: number, selEnd = selStart) => {
    onChange(nextText);
    window.requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      ta.setSelectionRange(selStart, selEnd);
      updateCursorMeta();
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;

    // Global IDE shortcuts
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onRunShortcut();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onSaveShortcut();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      onFindOpenChange(true);
      return;
    }

    // Tab / Shift+Tab indentation
    if (e.key === 'Tab') {
      e.preventDefault();
      if (start === end && !e.shiftKey) {
        applyEdit(`${value.slice(0, start)}${INDENT}${value.slice(end)}`, start + INDENT.length);
        return;
      }
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const lineEndIdx = value.indexOf('\n', end);
      const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
      const block = value.slice(lineStart, lineEnd);
      const blockLines = block.split('\n');
      const transformed = blockLines.map((ln) => {
        if (e.shiftKey) {
          if (ln.startsWith(INDENT)) return ln.slice(INDENT.length);
          if (ln.startsWith('\t')) return ln.slice(1);
          if (ln.startsWith(' ')) return ln.slice(1);
          return ln;
        }
        return `${INDENT}${ln}`;
      });
      const joined = transformed.join('\n');
      const next = `${value.slice(0, lineStart)}${joined}${value.slice(lineEnd)}`;
      applyEdit(next, lineStart, lineStart + joined.length);
      return;
    }

    // Smart auto-indentation on Enter
    if (e.key === 'Enter') {
      e.preventDefault();
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const currentLine = value.slice(lineStart, start);
      const baseIndentMatch = currentLine.match(/^(\s*)/);
      let nextIndent = baseIndentMatch ? baseIndentMatch[1] : '';
      const trimmed = currentLine.trim();

      // Auto-dedent the current line if user just finished typing END IF / ELSE etc.
      let prefixText = value.slice(0, start);
      let cursorDelta = 0;
      if (CLOSE_BLOCK_RE.test(trimmed) && nextIndent.length >= INDENT.length) {
        const dedentedLine = currentLine.slice(INDENT.length);
        prefixText = `${value.slice(0, lineStart)}${dedentedLine}`;
        nextIndent = nextIndent.slice(INDENT.length);
        cursorDelta = -INDENT.length;
      }

      const opensBlock =
        OPEN_BLOCK_RE.test(trimmed) &&
        !/^END\s+/i.test(trimmed) &&
        !/^IF\b.*\bEND\s+IF$/i.test(trimmed);
      if (opensBlock) {
        nextIndent += INDENT;
      }

      const insertion = `\n${nextIndent}`;
      const next = `${prefixText}${insertion}${value.slice(end)}`;
      applyEdit(next, start + cursorDelta + insertion.length);
      return;
    }

    // Bracket & quote auto-closing
    const pairs: Record<string, string> = { '(': ')', '[': ']', '"': '"', "'": "'" };
    if (pairs[e.key] && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const closing = pairs[e.key];
      const nextChar = value[end];
      if ((e.key === '"' || e.key === "'") && nextChar === e.key && start === end) {
        e.preventDefault();
        applyEdit(value, start + 1);
        return;
      }
      e.preventDefault();
      const selected = value.slice(start, end);
      const next = `${value.slice(0, start)}${e.key}${selected}${closing}${value.slice(end)}`;
      applyEdit(next, start + 1, end + 1);
      return;
    }

    // Skip over matching closing bracket
    if ((e.key === ')' || e.key === ']') && start === end && value[start] === e.key) {
      e.preventDefault();
      applyEdit(value, start + 1);
    }
  };

  const handleFindNext = () => {
    if (!findQuery || !textareaRef.current) return;
    const ta = textareaRef.current;
    const lower = value.toLowerCase();
    const q = findQuery.toLowerCase();
    let idx = lower.indexOf(q, ta.selectionEnd);
    if (idx === -1) idx = lower.indexOf(q, 0);
    if (idx !== -1) {
      ta.focus();
      ta.setSelectionRange(idx, idx + findQuery.length);
      updateCursorMeta();
    }
  };

  const handleReplaceOne = () => {
    if (!findQuery || !textareaRef.current) return;
    const ta = textareaRef.current;
    const selected = value.slice(ta.selectionStart, ta.selectionEnd);
    if (selected.toLowerCase() === findQuery.toLowerCase()) {
      const next = `${value.slice(0, ta.selectionStart)}${replaceQuery}${value.slice(ta.selectionEnd)}`;
      applyEdit(next, ta.selectionStart + replaceQuery.length);
    } else {
      handleFindNext();
    }
  };

  const handleReplaceAll = () => {
    if (!findQuery) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const next = value.replace(new RegExp(escaped, 'gi'), replaceQuery);
    onChange(next);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-[#0D1118] relative overflow-hidden">
      {/* Find & Replace overlay bar */}
      {findOpen && (
        <div className="px-3 py-2 border-b border-slate-200 dark:border-[#1E2634] bg-slate-50 dark:bg-[#131924] flex flex-wrap items-center gap-2 text-xs shrink-0">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleFindNext();
                if (e.key === 'Escape') onFindOpenChange(false);
              }}
              placeholder="Find..."
              className="h-7 pl-7 pr-2 w-40 rounded border border-slate-200 dark:border-[#263042] bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <input
            type="text"
            value={replaceQuery}
            onChange={(e) => setReplaceQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onFindOpenChange(false);
            }}
            placeholder="Replace with..."
            className="h-7 px-2 w-36 rounded border border-slate-200 dark:border-[#263042] bg-white dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
          />
          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 min-w-[54px]">
            {findQuery ? `${matchCount} match${matchCount === 1 ? '' : 'es'}` : ''}
          </span>
          <Button size="sm" variant="secondary" onClick={handleFindNext} className="h-7 px-2.5 text-[11px]">
            Next
          </Button>
          <Button size="sm" variant="secondary" onClick={handleReplaceOne} className="h-7 px-2.5 text-[11px]">
            Replace
          </Button>
          <Button size="sm" variant="secondary" onClick={handleReplaceAll} className="h-7 px-2.5 text-[11px]">
            All
          </Button>
          <button
            type="button"
            onClick={() => onFindOpenChange(false)}
            aria-label="Close find bar"
            className="ml-auto p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Editor surface: Line gutter + synced highlighted pre + transparent textarea */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Line number gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden bg-slate-50 dark:bg-[#0B0E14] border-r border-slate-200 dark:border-[#1E2634] py-3 text-right font-mono tabular-nums"
          style={{ fontSize: `${Math.max(11, fontSize - 1)}px`, lineHeight: `${lineHeightPx}px` }}
        >
          {lines.map((_, idx) => {
            const lineNum = idx + 1;
            const marker = lineMarkers.get(lineNum);
            const isActive = lineNum === activeLine;
            const inRange =
              highlightedRange &&
              lineNum >= highlightedRange.start &&
              lineNum <= highlightedRange.end;
            return (
              <div
                key={lineNum}
                title={marker?.message}
                className={`px-2.5 flex items-center justify-end gap-1 ${
                  marker?.severity === 'error'
                    ? 'text-red-600 dark:text-red-400 bg-red-500/10 font-semibold'
                    : marker?.severity === 'warning' || marker?.severity === 'ai'
                      ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10'
                      : inRange
                        ? 'text-blue-600 dark:text-blue-400 bg-blue-500/10'
                        : isActive
                          ? 'text-slate-800 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-600'
                }`}
              >
                <span>{lineNum}</span>
              </div>
            );
          })}
        </div>

        {/* Highlight overlay + native editable textarea */}
        <div className="flex-1 relative min-w-0 min-h-0 overflow-hidden">
          <div
            ref={highlightRef}
            aria-hidden="true"
            className={`absolute inset-0 py-3 px-4 font-mono pointer-events-none overflow-hidden ${
              wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
            }`}
            style={{ fontSize: `${fontSize}px`, lineHeight: `${lineHeightPx}px`, tabSize: 2 }}
          >
            {highlightedLines.map((nodes, idx) => {
              const lineNum = idx + 1;
              const marker = lineMarkers.get(lineNum);
              const isActive = lineNum === activeLine;
              const inRange =
                highlightedRange &&
                lineNum >= highlightedRange.start &&
                lineNum <= highlightedRange.end;
              return (
                <div
                  key={lineNum}
                  className={`-mx-4 px-4 ${
                    marker?.severity === 'error'
                      ? 'bg-red-500/10 dark:bg-red-500/12'
                      : marker?.severity === 'warning' || marker?.severity === 'ai'
                        ? 'bg-amber-500/8 dark:bg-amber-500/10'
                        : inRange
                          ? 'bg-blue-500/10 dark:bg-blue-500/12'
                          : isActive
                            ? 'bg-slate-100/70 dark:bg-white/[0.025]'
                            : ''
                  }`}
                >
                  {nodes}
                </div>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              window.requestAnimationFrame(updateCursorMeta);
            }}
            onScroll={syncScroll}
            onClick={updateCursorMeta}
            onKeyUp={updateCursorMeta}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Pseudocode editor"
            className={`absolute inset-0 w-full h-full py-3 px-4 font-mono bg-transparent text-transparent caret-blue-600 dark:caret-blue-400 selection:bg-blue-500/25 resize-none focus:outline-none overflow-auto ${
              wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
            }`}
            style={{ fontSize: `${fontSize}px`, lineHeight: `${lineHeightPx}px`, tabSize: 2 }}
          />
        </div>
      </div>
    </div>
  );
}
