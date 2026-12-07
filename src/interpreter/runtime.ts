import type { DiagnosticCategory, InterpreterDiagnostic, SourceSpan } from './tokens.ts';

export type RuntimeValue = number | string | boolean | null | RuntimeValue[];

export interface ExecutionLimits {
  maxSteps: number;
  maxLoopIterations: number;
  maxExecutionMs: number;
  maxOutputChars: number;
  maxCallDepth: number;
  maxArrayLength: number;
  maxInputCount: number;
}

export const DEFAULT_EXECUTION_LIMITS: ExecutionLimits = {
  maxSteps: 10_000,
  maxLoopIterations: 2_500,
  maxExecutionMs: 1_500,
  maxOutputChars: 16_000,
  maxCallDepth: 64,
  maxArrayLength: 1_000,
  maxInputCount: 500,
};

export class ExecutionError extends Error {
  readonly diagnostic: InterpreterDiagnostic;

  constructor(
    category: DiagnosticCategory,
    code: string,
    message: string,
    span: SourceSpan,
    hint?: string,
  ) {
    super(message);
    this.diagnostic = {
      category,
      severity: 'error',
      code,
      message,
      line: span.line,
      column: span.column,
      endColumn: span.endColumn,
      hint,
    };
  }
}

export class BreakSignal {}
export class ContinueSignal {}
export class ReturnSignal {
  readonly value: RuntimeValue;
  constructor(value: RuntimeValue) {
    this.value = value;
  }
}

/** Formats any runtime value deterministically for OUTPUT console rendering. */
export function formatValue(val: RuntimeValue): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') {
    if (Object.is(val, -0)) return '0';
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(10)));
  }
  if (typeof val === 'string') return val;
  if (Array.isArray(val)) {
    return `[${val.map((item) => (typeof item === 'string' ? `"${item}"` : formatValue(item))).join(', ')}]`;
  }
  return String(val);
}

/** Parses raw string stdin line into number/boolean/string deterministically. */
export function parseInputValue(raw: string): RuntimeValue {
  const trimmed = raw.trim();
  if (trimmed === '') return '';
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }
  if (trimmed.toUpperCase() === 'TRUE') return true;
  if (trimmed.toUpperCase() === 'FALSE') return false;
  return raw;
}

export class InputManager {
  private readonly inputs: string[];
  private cursor = 0;
  readonly consumed: Array<{ variable: string; raw: string; parsed: RuntimeValue; line: number }> = [];

  constructor(inputs: string[], maxInputCount: number) {
    this.inputs = inputs.slice(0, maxInputCount);
  }

  read(variable: string, span: SourceSpan): RuntimeValue {
    if (this.cursor >= this.inputs.length) {
      throw new ExecutionError(
        'missing_input',
        'RUN_MISSING_INPUT',
        `Missing input value for "${variable}" on line ${span.line} (needed input #${this.cursor + 1}).`,
        span,
        `Add at least ${this.cursor + 1} line(s) in the Input panel and run again.`,
      );
    }
    const raw = this.inputs[this.cursor++];
    const parsed = parseInputValue(raw);
    this.consumed.push({ variable, raw, parsed, line: span.line });
    return parsed;
  }

  get consumedCount(): number {
    return this.cursor;
  }
}

export class OutputManager {
  readonly lines: string[] = [];
  private totalChars = 0;
  private readonly maxChars: number;

  constructor(maxChars: number) {
    this.maxChars = maxChars;
  }

  writeLine(text: string, span: SourceSpan): void {
    const nextSize = this.totalChars + text.length + 1;
    if (nextSize > this.maxChars) {
      throw new ExecutionError(
        'limit_exceeded',
        'LIM_OUTPUT_SIZE',
        `Output exceeded the safety limit of ${this.maxChars.toLocaleString()} characters.`,
        span,
        'Check for loops printing on every iteration without terminating.',
      );
    }
    this.lines.push(text);
    this.totalChars = nextSize;
  }

  get text(): string {
    return this.lines.join('\n');
  }
}

export class Environment {
  private readonly values = new Map<string, RuntimeValue>();
  private readonly parent: Environment | null;

  constructor(parent: Environment | null = null) {
    this.parent = parent;
  }

  define(name: string, value: RuntimeValue): void {
    this.values.set(name, value);
  }

  assign(name: string, value: RuntimeValue): void {
    if (this.values.has(name)) {
      this.values.set(name, value);
      return;
    }
    if (this.parent && this.parent.has(name)) {
      this.parent.assign(name, value);
      return;
    }
    this.values.set(name, value);
  }

  has(name: string): boolean {
    if (this.values.has(name)) return true;
    return this.parent ? this.parent.has(name) : false;
  }

  get(name: string, span: SourceSpan): RuntimeValue {
    if (this.values.has(name)) {
      return this.values.get(name)!;
    }
    if (this.parent) {
      return this.parent.get(name, span);
    }
    throw new ExecutionError(
      'runtime',
      'RUN_UNDEFINED_VAR',
      `Undefined variable "${name}".`,
      span,
      `Assign "${name}" using SET or INPUT before reading it.`,
    );
  }

  snapshot(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of this.values.entries()) {
      out[k] = formatValue(v);
    }
    return out;
  }
}

export function describeType(val: RuntimeValue): string {
  if (val === null) return 'NULL';
  if (Array.isArray(val)) return 'ARRAY';
  return typeof val === 'number' ? 'NUMBER' : typeof val === 'boolean' ? 'BOOLEAN' : 'STRING';
}

export function requireNumber(val: RuntimeValue, context: string, span: SourceSpan): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new ExecutionError(
      'runtime',
      'RUN_TYPE_MISMATCH',
      `Expected a NUMBER for ${context}, got ${describeType(val)} (${formatValue(val)}).`,
      span,
    );
  }
  return val;
}

export function invokeBuiltin(
  name: string,
  args: RuntimeValue[],
  span: SourceSpan,
  limits: ExecutionLimits,
): RuntimeValue {
  const upper = name.toUpperCase();

  switch (upper) {
    case 'LENGTH': {
      const target = args[0];
      if (Array.isArray(target) || typeof target === 'string') return target.length;
      throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `LENGTH expects a STRING or ARRAY, got ${describeType(target)}.`, span);
    }
    case 'ABS':
      return Math.abs(requireNumber(args[0], 'ABS', span));
    case 'FLOOR':
      return Math.floor(requireNumber(args[0], 'FLOOR', span));
    case 'CEIL':
      return Math.ceil(requireNumber(args[0], 'CEIL', span));
    case 'ROUND':
      return Math.round(requireNumber(args[0], 'ROUND', span));
    case 'SQRT': {
      const n = requireNumber(args[0], 'SQRT', span);
      if (n < 0) {
        throw new ExecutionError('runtime', 'RUN_NEGATIVE_SQRT', `SQRT cannot take a negative number (${n}).`, span);
      }
      return Math.sqrt(n);
    }
    case 'MIN': {
      if (args.length === 1 && Array.isArray(args[0])) {
        if (args[0].length === 0) throw new ExecutionError('runtime', 'RUN_EMPTY_ARRAY', 'MIN cannot operate on an empty array.', span);
        return Math.min(...args[0].map((v) => requireNumber(v, 'MIN', span)));
      }
      return Math.min(...args.map((v) => requireNumber(v, 'MIN', span)));
    }
    case 'MAX': {
      if (args.length === 1 && Array.isArray(args[0])) {
        if (args[0].length === 0) throw new ExecutionError('runtime', 'RUN_EMPTY_ARRAY', 'MAX cannot operate on an empty array.', span);
        return Math.max(...args[0].map((v) => requireNumber(v, 'MAX', span)));
      }
      return Math.max(...args.map((v) => requireNumber(v, 'MAX', span)));
    }
    case 'TO_NUMBER': {
      const n = Number(args[0]);
      if (!Number.isFinite(n)) {
        throw new ExecutionError('runtime', 'RUN_INVALID_CAST', `Cannot convert "${formatValue(args[0])}" to NUMBER.`, span);
      }
      return n;
    }
    case 'TO_STRING':
      return formatValue(args[0]);
    case 'UPPER':
      if (typeof args[0] !== 'string') {
        throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `UPPER expects a STRING, got ${describeType(args[0])}.`, span);
      }
      return args[0].toUpperCase();
    case 'LOWER':
      if (typeof args[0] !== 'string') {
        throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `LOWER expects a STRING, got ${describeType(args[0])}.`, span);
      }
      return args[0].toLowerCase();
    case 'PUSH': {
      const arr = args[0];
      if (!Array.isArray(arr)) {
        throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `PUSH expects an ARRAY as its first argument, got ${describeType(arr)}.`, span);
      }
      if (arr.length >= limits.maxArrayLength) {
        throw new ExecutionError('limit_exceeded', 'LIM_ARRAY_SIZE', `Array exceeded maximum length of ${limits.maxArrayLength}.`, span);
      }
      arr.push(args[1]);
      return arr.length;
    }
    case 'POP': {
      const arr = args[0];
      if (!Array.isArray(arr)) {
        throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `POP expects an ARRAY, got ${describeType(arr)}.`, span);
      }
      if (arr.length === 0) {
        throw new ExecutionError('runtime', 'RUN_EMPTY_ARRAY', 'Cannot POP from an empty array.', span);
      }
      return arr.pop() ?? null;
    }
    default:
      throw new ExecutionError('runtime', 'RUN_UNDEFINED_FUNCTION', `Unknown built-in function "${name}".`, span);
  }
}
