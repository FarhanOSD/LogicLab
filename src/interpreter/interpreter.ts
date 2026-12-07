import type { ExprNode, FunctionDeclStmt, ProgramNode, StmtNode } from './ast.ts';
import { tokenize } from './lexer.ts';
import { parseTokens } from './parser.ts';
import {
  BreakSignal,
  ContinueSignal,
  DEFAULT_EXECUTION_LIMITS,
  Environment,
  ExecutionError,
  InputManager,
  OutputManager,
  ReturnSignal,
  describeType,
  formatValue,
  invokeBuiltin,
  requireNumber,
} from './runtime.ts';
import type { ExecutionLimits, RuntimeValue } from './runtime.ts';
import { validateSemantics } from './semantic.ts';
import { BUILTIN_FUNCTION_SET } from './tokens.ts';
import type { InterpreterDiagnostic, SourceSpan } from './tokens.ts';

export type ExecutionStatus =
  | 'success'
  | 'syntax_error'
  | 'semantic_error'
  | 'runtime_error'
  | 'missing_input'
  | 'limit_exceeded';

export interface StaticAnalysisResult {
  ast: ProgramNode;
  lexicalErrors: InterpreterDiagnostic[];
  syntaxErrors: InterpreterDiagnostic[];
  semanticDiagnostics: InterpreterDiagnostic[];
  allDiagnostics: InterpreterDiagnostic[];
  hasBlockingErrors: boolean;
  requiredInputsHint: Array<{ variable: string; line: number }>;
}

export interface ExecutionOutput {
  status: ExecutionStatus;
  outputLines: string[];
  outputText: string;
  errors: InterpreterDiagnostic[];
  warnings: InterpreterDiagnostic[];
  variables: Record<string, string>;
  inputsConsumed: number;
  missingInputVariable?: string;
  missingInputLine?: number;
  stepCount: number;
  loopIterations: number;
  durationMs: number;
}

export interface TestCaseInput {
  id: string;
  name: string;
  inputs: string[];
  expectedOutput: string;
}

export interface TestCaseRunResult {
  testId: string;
  name: string;
  passed: boolean;
  status: 'passed' | 'failed' | 'error';
  expectedOutput: string;
  actualOutput: string;
  errorMessage?: string;
  errorLine?: number;
  durationMs: number;
  stepCount: number;
}

export interface TestSuiteRunResult {
  total: number;
  passed: number;
  failed: number;
  errors: number;
  results: TestCaseRunResult[];
  durationMs: number;
}

function collectInputHints(stmts: StmtNode[], out: Array<{ variable: string; line: number }>): void {
  for (const s of stmts) {
    if (s.kind === 'InputStmt') {
      out.push({ variable: s.name, line: s.span.line });
    } else if (s.kind === 'IfStmt') {
      collectInputHints(s.thenBody, out);
      for (const b of s.elseIfBranches) collectInputHints(b.body, out);
      if (s.elseBody) collectInputHints(s.elseBody, out);
    } else if (s.kind === 'ForStmt' || s.kind === 'WhileStmt' || s.kind === 'FunctionDeclStmt') {
      collectInputHints(s.body, out);
    }
  }
}

/**
 * Runs Lexer -> Parser -> Static Semantic Validator deterministically.
 */
export function analyzePseudocode(source: string): StaticAnalysisResult {
  const lex = tokenize(source);
  const parsed = parseTokens(lex.tokens);
  const semanticDiagnostics =
    lex.errors.length === 0 && parsed.errors.length === 0
      ? validateSemantics(parsed.ast)
      : [];

  const allDiagnostics = [...lex.errors, ...parsed.errors, ...semanticDiagnostics];
  const hasBlockingErrors = allDiagnostics.some((d) => d.severity === 'error');
  const requiredInputsHint: Array<{ variable: string; line: number }> = [];
  collectInputHints(parsed.ast.body, requiredInputsHint);

  return {
    ast: parsed.ast,
    lexicalErrors: lex.errors,
    syntaxErrors: parsed.errors,
    semanticDiagnostics,
    allDiagnostics,
    hasBlockingErrors,
    requiredInputsHint,
  };
}

function isTruthy(val: RuntimeValue, span: SourceSpan): boolean {
  if (typeof val === 'boolean') return val;
  throw new ExecutionError(
    'runtime',
    'RUN_TYPE_MISMATCH',
    `Condition must evaluate to a BOOLEAN (TRUE/FALSE), got ${describeType(val)} (${formatValue(val)}).`,
    span,
    'Use comparison operators (=, !=, <, <=, >, >=) or boolean literals.',
  );
}

/**
 * Executes pseudocode strictly via our tree-walking AST interpreter.
 * Zero eval(), zero Function(), zero LLM invocation.
 */
export function executePseudocode(
  source: string,
  inputs: string[] = [],
  customLimits: Partial<ExecutionLimits> = {},
): ExecutionOutput {
  const startTime = Date.now();
  const limits: ExecutionLimits = { ...DEFAULT_EXECUTION_LIMITS, ...customLimits };

  const analysis = analyzePseudocode(source);
  const warnings = analysis.semanticDiagnostics.filter((d) => d.severity === 'warning');

  if (analysis.lexicalErrors.length > 0 || analysis.syntaxErrors.length > 0) {
    return {
      status: 'syntax_error',
      outputLines: [],
      outputText: '',
      errors: [...analysis.lexicalErrors, ...analysis.syntaxErrors],
      warnings,
      variables: {},
      inputsConsumed: 0,
      stepCount: 0,
      loopIterations: 0,
      durationMs: Math.max(0, Date.now() - startTime),
    };
  }

  const blockingSemantic = analysis.semanticDiagnostics.filter((d) => d.severity === 'error');
  if (blockingSemantic.length > 0) {
    return {
      status: 'semantic_error',
      outputLines: [],
      outputText: '',
      errors: blockingSemantic,
      warnings,
      variables: {},
      inputsConsumed: 0,
      stepCount: 0,
      loopIterations: 0,
      durationMs: Math.max(0, Date.now() - startTime),
    };
  }

  const globalEnv = new Environment(null);
  const functions = new Map<string, FunctionDeclStmt>();
  const inputMgr = new InputManager(inputs, limits.maxInputCount);
  const outputMgr = new OutputManager(limits.maxOutputChars);

  let stepCount = 0;
  let loopIterations = 0;
  let callDepth = 0;

  for (const stmt of analysis.ast.body) {
    if (stmt.kind === 'FunctionDeclStmt') {
      functions.set(stmt.name, stmt);
    }
  }

  const guardStep = (span: SourceSpan): void => {
    stepCount += 1;
    if (stepCount > limits.maxSteps) {
      throw new ExecutionError(
        'limit_exceeded',
        'LIM_MAX_STEPS',
        `Execution stopped after exceeding ${limits.maxSteps.toLocaleString()} steps.`,
        span,
        'Check your loops or recursion for a missing termination condition.',
      );
    }
    if (stepCount % 250 === 0 && Date.now() - startTime > limits.maxExecutionMs) {
      throw new ExecutionError(
        'limit_exceeded',
        'LIM_TIMEOUT',
        `Execution timed out after ${limits.maxExecutionMs}ms.`,
        span,
      );
    }
  };

  const resolveIndex = (arr: RuntimeValue, idxVal: RuntimeValue, span: SourceSpan): number => {
    const idx = requireNumber(idxVal, 'array index', span);
    if (!Number.isInteger(idx)) {
      throw new ExecutionError('runtime', 'RUN_INVALID_INDEX', `Array index must be an integer, got ${idx}.`, span);
    }
    const len = Array.isArray(arr) ? arr.length : typeof arr === 'string' ? arr.length : -1;
    if (len < 0) {
      throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `Cannot index into value of type ${describeType(arr)}.`, span);
    }
    if (idx < 0 || idx >= len) {
      throw new ExecutionError(
        'runtime',
        'RUN_INDEX_OUT_OF_BOUNDS',
        `Index ${idx} is out of bounds for length ${len} (valid range: 0 to ${Math.max(0, len - 1)}).`,
        span,
      );
    }
    return idx;
  };

  const callFunction = (name: string, args: RuntimeValue[], span: SourceSpan): RuntimeValue => {
    const upper = name.toUpperCase();
    if (BUILTIN_FUNCTION_SET.has(upper)) {
      return invokeBuiltin(upper, args, span, limits);
    }
    const fn = functions.get(name);
    if (!fn) {
      throw new ExecutionError('runtime', 'RUN_UNDEFINED_FUNCTION', `Undefined function "${name}".`, span);
    }
    if (args.length !== fn.params.length) {
      throw new ExecutionError(
        'runtime',
        'RUN_BAD_ARITY',
        `Function "${name}" expects ${fn.params.length} argument(s), got ${args.length}.`,
        span,
      );
    }
    callDepth += 1;
    if (callDepth > limits.maxCallDepth) {
      throw new ExecutionError(
        'limit_exceeded',
        'LIM_STACK_OVERFLOW',
        `Maximum call stack depth (${limits.maxCallDepth}) exceeded inside "${name}".`,
        span,
        'Check recursive functions for a missing or unreachable base case.',
      );
    }
    const fnEnv = new Environment(globalEnv);
    for (let i = 0; i < fn.params.length; i++) {
      fnEnv.define(fn.params[i], args[i]);
    }
    try {
      execBlock(fn.body, fnEnv);
      return null;
    } catch (sig) {
      if (sig instanceof ReturnSignal) {
        return sig.value;
      }
      throw sig;
    } finally {
      callDepth -= 1;
    }
  };

  const evalExpr = (expr: ExprNode, env: Environment): RuntimeValue => {
    switch (expr.kind) {
      case 'NumberLiteral':
        return expr.value;
      case 'StringLiteral':
        return expr.value;
      case 'BooleanLiteral':
        return expr.value;
      case 'ArrayLiteral': {
        if (expr.elements.length > limits.maxArrayLength) {
          throw new ExecutionError('limit_exceeded', 'LIM_ARRAY_SIZE', `Array literal exceeds max size of ${limits.maxArrayLength}.`, expr.span);
        }
        return expr.elements.map((el) => evalExpr(el, env));
      }
      case 'VarExpr':
        return env.get(expr.name, expr.span);
      case 'IndexExpr': {
        const obj = evalExpr(expr.object, env);
        const idxVal = evalExpr(expr.index, env);
        const idx = resolveIndex(obj, idxVal, expr.span);
        return Array.isArray(obj) ? obj[idx] : (obj as string)[idx];
      }
      case 'CallExpr': {
        const argVals = expr.args.map((a) => evalExpr(a, env));
        return callFunction(expr.callee, argVals, expr.span);
      }
      case 'UnaryExpr': {
        const val = evalExpr(expr.operand, env);
        if (expr.operator === 'NOT') {
          return !isTruthy(val, expr.span);
        }
        const n = requireNumber(val, `unary ${expr.operator}`, expr.span);
        return expr.operator === '-' ? -n : n;
      }
      case 'BinaryExpr': {
        // Short-circuit logical operators
        if (expr.operator === 'AND') {
          const left = isTruthy(evalExpr(expr.left, env), expr.span);
          if (!left) return false;
          return isTruthy(evalExpr(expr.right, env), expr.span);
        }
        if (expr.operator === 'OR') {
          const left = isTruthy(evalExpr(expr.left, env), expr.span);
          if (left) return true;
          return isTruthy(evalExpr(expr.right, env), expr.span);
        }

        const left = evalExpr(expr.left, env);
        const right = evalExpr(expr.right, env);

        switch (expr.operator) {
          case '+':
            if (typeof left === 'string' || typeof right === 'string') {
              return `${formatValue(left)}${formatValue(right)}`;
            }
            return requireNumber(left, 'addition (+)', expr.span) + requireNumber(right, 'addition (+)', expr.span);
          case '-':
            return requireNumber(left, 'subtraction (-)', expr.span) - requireNumber(right, 'subtraction (-)', expr.span);
          case '*':
            return requireNumber(left, 'multiplication (*)', expr.span) * requireNumber(right, 'multiplication (*)', expr.span);
          case '/': {
            const a = requireNumber(left, 'division (/)', expr.span);
            const b = requireNumber(right, 'division (/)', expr.span);
            if (b === 0) {
              throw new ExecutionError('runtime', 'RUN_DIV_BY_ZERO', 'Division by zero is undefined.', expr.span, 'Guard denominators with an IF divisor != 0 check.');
            }
            return a / b;
          }
          case 'MOD': {
            const a = requireNumber(left, 'modulo (MOD)', expr.span);
            const b = requireNumber(right, 'modulo (MOD)', expr.span);
            if (b === 0) {
              throw new ExecutionError('runtime', 'RUN_DIV_BY_ZERO', 'Modulo by zero is undefined.', expr.span);
            }
            return a % b;
          }
          case '=':
            return valuesEqual(left, right);
          case '!=':
            return !valuesEqual(left, right);
          case '<':
          case '<=':
          case '>':
          case '>=': {
            if (typeof left === 'string' && typeof right === 'string') {
              return expr.operator === '<'
                ? left < right
                : expr.operator === '<='
                  ? left <= right
                  : expr.operator === '>'
                    ? left > right
                    : left >= right;
            }
            const a = requireNumber(left, `comparison (${expr.operator})`, expr.span);
            const b = requireNumber(right, `comparison (${expr.operator})`, expr.span);
            return expr.operator === '<'
              ? a < b
              : expr.operator === '<='
                ? a <= b
                : expr.operator === '>'
                  ? a > b
                  : a >= b;
          }
        }
      }
    }
  };

  const execBlock = (stmts: StmtNode[], env: Environment): void => {
    for (const stmt of stmts) {
      execStmt(stmt, env);
    }
  };

  const execStmt = (stmt: StmtNode, env: Environment): void => {
    if (stmt.kind === 'FunctionDeclStmt') return; // hoisted before execution
    guardStep(stmt.span);

    switch (stmt.kind) {
      case 'InputStmt': {
        const val = inputMgr.read(stmt.name, stmt.span);
        if (stmt.index) {
          const arr = env.get(stmt.name, stmt.span);
          if (!Array.isArray(arr)) {
            throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `"${stmt.name}" is not an ARRAY.`, stmt.span);
          }
          const idx = resolveIndex(arr, evalExpr(stmt.index, env), stmt.span);
          arr[idx] = val;
        } else {
          env.assign(stmt.name, val);
        }
        break;
      }
      case 'OutputStmt': {
        const parts = stmt.expressions.map((e) => formatValue(evalExpr(e, env)));
        outputMgr.writeLine(parts.join(' '), stmt.span);
        break;
      }
      case 'SetStmt': {
        const val = evalExpr(stmt.value, env);
        env.assign(stmt.name, val);
        break;
      }
      case 'IndexSetStmt': {
        const arr = env.get(stmt.target, stmt.span);
        if (!Array.isArray(arr)) {
          throw new ExecutionError('runtime', 'RUN_TYPE_MISMATCH', `Cannot assign by index to "${stmt.target}" (${describeType(arr)}).`, stmt.span);
        }
        const idx = resolveIndex(arr, evalExpr(stmt.index, env), stmt.span);
        arr[idx] = evalExpr(stmt.value, env);
        break;
      }
      case 'ArrayDeclStmt': {
        const rawSize = requireNumber(evalExpr(stmt.size, env), 'ARRAY size', stmt.span);
        if (!Number.isInteger(rawSize) || rawSize < 0) {
          throw new ExecutionError('runtime', 'RUN_INVALID_ARRAY_SIZE', `ARRAY size must be a non-negative integer, got ${rawSize}.`, stmt.span);
        }
        if (rawSize > limits.maxArrayLength) {
          throw new ExecutionError('limit_exceeded', 'LIM_ARRAY_SIZE', `ARRAY size ${rawSize} exceeds limit of ${limits.maxArrayLength}.`, stmt.span);
        }
        env.assign(stmt.name, new Array<RuntimeValue>(rawSize).fill(0));
        break;
      }
      case 'IfStmt': {
        if (isTruthy(evalExpr(stmt.condition, env), stmt.span)) {
          execBlock(stmt.thenBody, env);
          return;
        }
        for (const branch of stmt.elseIfBranches) {
          if (isTruthy(evalExpr(branch.condition, env), branch.span)) {
            execBlock(branch.body, env);
            return;
          }
        }
        if (stmt.elseBody) {
          execBlock(stmt.elseBody, env);
        }
        break;
      }
      case 'ForStmt': {
        const startVal = requireNumber(evalExpr(stmt.start, env), 'FOR start value', stmt.span);
        const endVal = requireNumber(evalExpr(stmt.end, env), 'FOR end value', stmt.span);
        const stepVal = stmt.step ? requireNumber(evalExpr(stmt.step, env), 'FOR STEP value', stmt.span) : 1;

        if (stepVal === 0) {
          throw new ExecutionError('runtime', 'RUN_ZERO_STEP', 'FOR loop STEP cannot be 0.', stmt.span);
        }

        let localIter = 0;
        let current = startVal;
        env.assign(stmt.variable, current);

        while (stepVal > 0 ? current <= endVal : current >= endVal) {
          localIter += 1;
          loopIterations += 1;
          if (localIter > limits.maxLoopIterations) {
            throw new ExecutionError(
              'limit_exceeded',
              'LIM_LOOP_ITERATIONS',
              `FOR loop on line ${stmt.span.line} exceeded ${limits.maxLoopIterations.toLocaleString()} iterations.`,
              stmt.span,
              'Verify your start, end, and STEP values move toward termination.',
            );
          }
          env.assign(stmt.variable, current);
          try {
            execBlock(stmt.body, env);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) {
              // continue to step increment
            } else {
              throw sig;
            }
          }
          current = Number((current + stepVal).toFixed(10));
        }
        break;
      }
      case 'WhileStmt': {
        let localIter = 0;
        while (isTruthy(evalExpr(stmt.condition, env), stmt.span)) {
          localIter += 1;
          loopIterations += 1;
          if (localIter > limits.maxLoopIterations) {
            throw new ExecutionError(
              'limit_exceeded',
              'LIM_LOOP_ITERATIONS',
              `WHILE loop on line ${stmt.span.line} exceeded ${limits.maxLoopIterations.toLocaleString()} iterations (possible infinite loop).`,
              stmt.span,
              'Ensure the loop condition variables are updated inside the loop body.',
            );
          }
          try {
            execBlock(stmt.body, env);
          } catch (sig) {
            if (sig instanceof BreakSignal) break;
            if (sig instanceof ContinueSignal) continue;
            throw sig;
          }
        }
        break;
      }
      case 'BreakStmt':
        throw new BreakSignal();
      case 'ContinueStmt':
        throw new ContinueSignal();
      case 'ReturnStmt': {
        const val = stmt.value ? evalExpr(stmt.value, env) : null;
        throw new ReturnSignal(val);
      }
      case 'CallStmt': {
        const argVals = stmt.args.map((a) => evalExpr(a, env));
        callFunction(stmt.name, argVals, stmt.span);
        break;
      }
    }
  };

  try {
    execBlock(analysis.ast.body, globalEnv);
    return {
      status: 'success',
      outputLines: outputMgr.lines,
      outputText: outputMgr.text,
      errors: [],
      warnings,
      variables: globalEnv.snapshot(),
      inputsConsumed: inputMgr.consumedCount,
      stepCount,
      loopIterations,
      durationMs: Math.max(0, Date.now() - startTime),
    };
  } catch (err) {
    if (err instanceof ExecutionError) {
      const diag = err.diagnostic;
      const status: ExecutionStatus =
        diag.category === 'missing_input'
          ? 'missing_input'
          : diag.category === 'limit_exceeded'
            ? 'limit_exceeded'
            : 'runtime_error';
      const missingMatch = diag.code === 'RUN_MISSING_INPUT' ? diag.message.match(/"([^"]+)"/) : null;
      return {
        status,
        outputLines: outputMgr.lines,
        outputText: outputMgr.text,
        errors: [diag],
        warnings,
        variables: globalEnv.snapshot(),
        inputsConsumed: inputMgr.consumedCount,
        missingInputVariable: missingMatch?.[1],
        missingInputLine: diag.code === 'RUN_MISSING_INPUT' ? diag.line : undefined,
        stepCount,
        loopIterations,
        durationMs: Math.max(0, Date.now() - startTime),
      };
    }
    return {
      status: 'runtime_error',
      outputLines: outputMgr.lines,
      outputText: outputMgr.text,
      errors: [
        {
          category: 'runtime',
          severity: 'error',
          code: 'RUN_INTERNAL',
          message: err instanceof Error ? err.message : 'Unexpected runtime error.',
          line: 1,
          column: 1,
        },
      ],
      warnings,
      variables: globalEnv.snapshot(),
      inputsConsumed: inputMgr.consumedCount,
      stepCount,
      loopIterations,
      durationMs: Math.max(0, Date.now() - startTime),
    };
  }
}

function valuesEqual(a: RuntimeValue, b: RuntimeValue): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => valuesEqual(item, b[idx]));
  }
  return a === b;
}

function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

/** Runs a batch of custom test cases deterministically against pseudocode source. */
export function runTestSuite(
  source: string,
  testCases: TestCaseInput[],
  customLimits?: Partial<ExecutionLimits>,
): TestSuiteRunResult {
  const suiteStart = Date.now();
  const results: TestCaseRunResult[] = [];
  let passed = 0;
  let failed = 0;
  let errors = 0;

  for (const tc of testCases) {
    const run = executePseudocode(source, tc.inputs, customLimits);
    if (run.status !== 'success') {
      errors += 1;
      const firstErr = run.errors[0];
      results.push({
        testId: tc.id,
        name: tc.name,
        passed: false,
        status: 'error',
        expectedOutput: tc.expectedOutput,
        actualOutput: run.outputText,
        errorMessage: firstErr?.message ?? 'Execution failed',
        errorLine: firstErr?.line,
        durationMs: run.durationMs,
        stepCount: run.stepCount,
      });
      continue;
    }
    const isMatch = normalizeOutput(run.outputText) === normalizeOutput(tc.expectedOutput);
    if (isMatch) {
      passed += 1;
    } else {
      failed += 1;
    }
    results.push({
      testId: tc.id,
      name: tc.name,
      passed: isMatch,
      status: isMatch ? 'passed' : 'failed',
      expectedOutput: tc.expectedOutput,
      actualOutput: run.outputText,
      durationMs: run.durationMs,
      stepCount: run.stepCount,
    });
  }

  return {
    total: testCases.length,
    passed,
    failed,
    errors,
    results,
    durationMs: Math.max(0, Date.now() - suiteStart),
  };
}
