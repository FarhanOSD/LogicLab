import type { ExprNode, FunctionDeclStmt, ProgramNode, StmtNode } from './ast.ts';
import { BUILTIN_FUNCTION_SET } from './tokens.ts';
import type { InterpreterDiagnostic } from './tokens.ts';

const BUILTIN_ARITY: Record<string, { min: number; max: number }> = {
  LENGTH: { min: 1, max: 1 },
  ABS: { min: 1, max: 1 },
  FLOOR: { min: 1, max: 1 },
  CEIL: { min: 1, max: 1 },
  ROUND: { min: 1, max: 1 },
  SQRT: { min: 1, max: 1 },
  MIN: { min: 1, max: 64 },
  MAX: { min: 1, max: 64 },
  TO_NUMBER: { min: 1, max: 1 },
  TO_STRING: { min: 1, max: 1 },
  UPPER: { min: 1, max: 1 },
  LOWER: { min: 1, max: 1 },
  PUSH: { min: 2, max: 2 },
  POP: { min: 1, max: 1 },
};

/**
 * Deterministic static semantic validator. Checks control-flow validity,
 * duplicate functions, function arity, constant division by zero, and
 * potentially undefined variable reads without modifying user code.
 */
export function validateSemantics(program: ProgramNode): InterpreterDiagnostic[] {
  const diagnostics: InterpreterDiagnostic[] = [];
  const functions = new Map<string, FunctionDeclStmt>();

  // Pass 1: register top-level functions
  for (const stmt of program.body) {
    if (stmt.kind === 'FunctionDeclStmt') {
      if (BUILTIN_FUNCTION_SET.has(stmt.name.toUpperCase())) {
        diagnostics.push({
          category: 'semantic',
          severity: 'error',
          code: 'SEM_SHADOW_BUILTIN',
          message: `Function "${stmt.name}" conflicts with a built-in function name.`,
          line: stmt.span.line,
          column: stmt.span.column,
        });
      } else if (functions.has(stmt.name)) {
        diagnostics.push({
          category: 'semantic',
          severity: 'error',
          code: 'SEM_DUPLICATE_FUNCTION',
          message: `Duplicate function declaration "${stmt.name}".`,
          line: stmt.span.line,
          column: stmt.span.column,
        });
      } else {
        const paramSet = new Set<string>();
        for (const p of stmt.params) {
          if (paramSet.has(p)) {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_DUPLICATE_PARAM',
              message: `Duplicate parameter name "${p}" in function "${stmt.name}".`,
              line: stmt.span.line,
              column: stmt.span.column,
            });
          }
          paramSet.add(p);
        }
        functions.set(stmt.name, stmt);
      }
    }
  }

  const checkExpr = (expr: ExprNode, defined: Set<string>): void => {
    switch (expr.kind) {
      case 'VarExpr':
        if (!defined.has(expr.name)) {
          diagnostics.push({
            category: 'semantic',
            severity: 'warning',
            code: 'SEM_UNDEFINED_VAR',
            message: `Variable "${expr.name}" may be used before being assigned.`,
            line: expr.span.line,
            column: expr.span.column,
            hint: `Initialize "${expr.name}" with SET or INPUT before reading it.`,
          });
        }
        break;
      case 'UnaryExpr':
        checkExpr(expr.operand, defined);
        break;
      case 'BinaryExpr':
        checkExpr(expr.left, defined);
        checkExpr(expr.right, defined);
        if (
          (expr.operator === '/' || expr.operator === 'MOD') &&
          expr.right.kind === 'NumberLiteral' &&
          expr.right.value === 0
        ) {
          diagnostics.push({
            category: 'semantic',
            severity: 'error',
            code: 'SEM_CONST_DIV_ZERO',
            message: `Constant ${expr.operator === '/' ? 'division' : 'modulo'} by zero detected.`,
            line: expr.span.line,
            column: expr.span.column,
          });
        }
        break;
      case 'ArrayLiteral':
        for (const el of expr.elements) checkExpr(el, defined);
        break;
      case 'IndexExpr':
        checkExpr(expr.object, defined);
        checkExpr(expr.index, defined);
        break;
      case 'CallExpr': {
        for (const arg of expr.args) checkExpr(arg, defined);
        const upper = expr.callee.toUpperCase();
        if (BUILTIN_FUNCTION_SET.has(upper)) {
          const arity = BUILTIN_ARITY[upper];
          if (expr.args.length < arity.min || expr.args.length > arity.max) {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_BAD_ARITY',
              message: `Built-in function ${upper} expects ${
                arity.min === arity.max ? arity.min : `${arity.min}–${arity.max}`
              } argument(s), got ${expr.args.length}.`,
              line: expr.span.line,
              column: expr.span.column,
            });
          }
        } else if (functions.has(expr.callee)) {
          const fn = functions.get(expr.callee)!;
          if (expr.args.length !== fn.params.length) {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_BAD_ARITY',
              message: `Function "${expr.callee}" expects ${fn.params.length} argument(s), got ${expr.args.length}.`,
              line: expr.span.line,
              column: expr.span.column,
            });
          }
        } else {
          diagnostics.push({
            category: 'semantic',
            severity: 'error',
            code: 'SEM_UNDEFINED_FUNCTION',
            message: `Undefined function "${expr.callee}".`,
            line: expr.span.line,
            column: expr.span.column,
          });
        }
        break;
      }
      case 'NumberLiteral':
      case 'StringLiteral':
      case 'BooleanLiteral':
        break;
    }
  };

  const checkBlock = (
    stmts: StmtNode[],
    defined: Set<string>,
    inLoop: boolean,
    inFunction: boolean,
  ): void => {
    for (const stmt of stmts) {
      switch (stmt.kind) {
        case 'InputStmt':
          if (stmt.index) {
            if (!defined.has(stmt.name)) {
              diagnostics.push({
                category: 'semantic',
                severity: 'warning',
                code: 'SEM_UNDEFINED_VAR',
                message: `Array "${stmt.name}" may be indexed before being declared.`,
                line: stmt.span.line,
                column: stmt.span.column,
              });
            }
            checkExpr(stmt.index, defined);
          } else {
            defined.add(stmt.name);
          }
          break;
        case 'OutputStmt':
          for (const e of stmt.expressions) checkExpr(e, defined);
          break;
        case 'SetStmt':
          checkExpr(stmt.value, defined);
          defined.add(stmt.name);
          break;
        case 'IndexSetStmt':
          if (!defined.has(stmt.target)) {
            diagnostics.push({
              category: 'semantic',
              severity: 'warning',
              code: 'SEM_UNDEFINED_VAR',
              message: `Array "${stmt.target}" may be indexed before being initialized.`,
              line: stmt.span.line,
              column: stmt.span.column,
            });
          }
          checkExpr(stmt.index, defined);
          checkExpr(stmt.value, defined);
          break;
        case 'ArrayDeclStmt':
          checkExpr(stmt.size, defined);
          defined.add(stmt.name);
          break;
        case 'IfStmt': {
          checkExpr(stmt.condition, defined);
          const thenVars = new Set(defined);
          checkBlock(stmt.thenBody, thenVars, inLoop, inFunction);
          for (const branch of stmt.elseIfBranches) {
            checkExpr(branch.condition, defined);
            const brVars = new Set(defined);
            checkBlock(branch.body, brVars, inLoop, inFunction);
          }
          if (stmt.elseBody) {
            const elseVars = new Set(defined);
            checkBlock(stmt.elseBody, elseVars, inLoop, inFunction);
            // Variables defined in all branches become guaranteed defined
            for (const v of thenVars) {
              if (elseVars.has(v)) defined.add(v);
            }
          }
          break;
        }
        case 'ForStmt': {
          checkExpr(stmt.start, defined);
          checkExpr(stmt.end, defined);
          if (stmt.step) {
            checkExpr(stmt.step, defined);
            if (stmt.step.kind === 'NumberLiteral' && stmt.step.value === 0) {
              diagnostics.push({
                category: 'semantic',
                severity: 'error',
                code: 'SEM_ZERO_STEP',
                message: 'FOR loop STEP cannot be 0 (would loop forever).',
                line: stmt.span.line,
                column: stmt.span.column,
              });
            }
          }
          defined.add(stmt.variable);
          const bodyVars = new Set(defined);
          checkBlock(stmt.body, bodyVars, true, inFunction);
          break;
        }
        case 'WhileStmt': {
          checkExpr(stmt.condition, defined);
          const bodyVars = new Set(defined);
          checkBlock(stmt.body, bodyVars, true, inFunction);
          break;
        }
        case 'BreakStmt':
          if (!inLoop) {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_BREAK_OUTSIDE_LOOP',
              message: 'BREAK can only be used inside a FOR or WHILE loop.',
              line: stmt.span.line,
              column: stmt.span.column,
            });
          }
          break;
        case 'ContinueStmt':
          if (!inLoop) {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_CONTINUE_OUTSIDE_LOOP',
              message: 'CONTINUE can only be used inside a FOR or WHILE loop.',
              line: stmt.span.line,
              column: stmt.span.column,
            });
          }
          break;
        case 'FunctionDeclStmt': {
          if (inFunction) {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_NESTED_FUNCTION',
              message: `Nested function declaration "${stmt.name}" is not allowed; declare functions at the top level.`,
              line: stmt.span.line,
              column: stmt.span.column,
            });
          } else {
            const fnVars = new Set<string>(stmt.params);
            checkBlock(stmt.body, fnVars, false, true);
          }
          break;
        }
        case 'ReturnStmt':
          if (!inFunction) {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_RETURN_OUTSIDE_FUNCTION',
              message: 'RETURN can only be used inside a FUNCTION block.',
              line: stmt.span.line,
              column: stmt.span.column,
            });
          } else if (stmt.value) {
            checkExpr(stmt.value, defined);
          }
          break;
        case 'CallStmt': {
          for (const arg of stmt.args) checkExpr(arg, defined);
          const upper = stmt.name.toUpperCase();
          if (BUILTIN_FUNCTION_SET.has(upper)) {
            const arity = BUILTIN_ARITY[upper];
            if (stmt.args.length < arity.min || stmt.args.length > arity.max) {
              diagnostics.push({
                category: 'semantic',
                severity: 'error',
                code: 'SEM_BAD_ARITY',
                message: `Built-in function ${upper} expects ${
                  arity.min === arity.max ? arity.min : `${arity.min}–${arity.max}`
                } argument(s), got ${stmt.args.length}.`,
                line: stmt.span.line,
                column: stmt.span.column,
              });
            }
          } else if (functions.has(stmt.name)) {
            const fn = functions.get(stmt.name)!;
            if (stmt.args.length !== fn.params.length) {
              diagnostics.push({
                category: 'semantic',
                severity: 'error',
                code: 'SEM_BAD_ARITY',
                message: `Function "${stmt.name}" expects ${fn.params.length} argument(s), got ${stmt.args.length}.`,
                line: stmt.span.line,
                column: stmt.span.column,
              });
            }
          } else {
            diagnostics.push({
              category: 'semantic',
              severity: 'error',
              code: 'SEM_UNDEFINED_FUNCTION',
              message: `Undefined function "${stmt.name}".`,
              line: stmt.span.line,
              column: stmt.span.column,
            });
          }
          break;
        }
      }
    }
  };

  const globalDefined = new Set<string>();
  checkBlock(program.body, globalDefined, false, false);
  return diagnostics;
}
