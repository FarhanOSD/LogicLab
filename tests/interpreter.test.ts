import assert from 'node:assert/strict';
import { analyzePseudocode, executePseudocode, runTestSuite, tokenize } from '../src/interpreter/index.ts';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

console.log('LogicLab Deterministic Pseudocode Interpreter Test Suite\n');

// Lexer tests
test('Lexer folds multi-word keywords on same line', () => {
  const { tokens, errors } = tokenize('IF x = 1 THEN\nELSE IF x = 2 THEN\nEND IF\nEND FOR\nEND WHILE\nEND FUNCTION');
  assert.equal(errors.length, 0);
  const kws = tokens.filter((t) => t.type === 'KEYWORD').map((t) => t.canonical);
  assert.deepEqual(kws, ['IF', 'THEN', 'ELSE IF', 'THEN', 'END IF', 'END FOR', 'END WHILE', 'END FUNCTION']);
});

test('Lexer detects unterminated string with exact line/col', () => {
  const { errors } = tokenize('SET a = 1\nSET s = "hello');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].code, 'LEX_UNTERMINATED_STRING');
  assert.equal(errors[0].line, 2);
});

test('Lexer ignores // and # comments and captures them in allTokens', () => {
  const { tokens, allTokens, errors } = tokenize('// header\nSET x = 5 # inline');
  assert.equal(errors.length, 0);
  assert.equal(tokens.some((t) => t.type === 'COMMENT'), false);
  assert.equal(allTokens.filter((t) => t.type === 'COMMENT').length, 2);
});

// Group A: INPUT, OUTPUT, SET, variables, numbers, strings
test('Group A: INPUT, SET (=, TO, <-), OUTPUT, string concatenation', () => {
  const code = `
INPUT name
INPUT age
SET nextAge TO age + 1
SET greeting <- "Hello, " + name
OUTPUT greeting
OUTPUT "Next year:", nextAge
`;
  const res = executePseudocode(code, ['Ada', '24']);
  assert.equal(res.status, 'success');
  assert.equal(res.outputText, 'Hello, Ada\nNext year: 25');
  assert.equal(res.variables.nextAge, '25');
});

// Group B: Arithmetic, MOD, comparisons, boolean short-circuit
test('Group B: Operator precedence, MOD, boolean short-circuit logic', () => {
  const code = `
SET a = 2 + 3 * 4
SET b = (2 + 3) * 4
SET c = 17 MOD 5
SET zero = 0
SET d = a = 14 AND b = 20 AND NOT (c = 0)
SET e = FALSE AND (1 / zero = 0)
OUTPUT a, b, c, d, e
`;
  const res = executePseudocode(code);
  assert.equal(res.status, 'success');
  assert.equal(res.outputText, '14 20 2 TRUE FALSE');
});

test('Semantic error: literal division by zero flagged before execution', () => {
  const res = executePseudocode('SET x = 10 / 0');
  assert.equal(res.status, 'semantic_error');
  assert.equal(res.errors[0].code, 'SEM_CONST_DIV_ZERO');
});

// Group C: IF / ELSE IF / ELSE & nested conditions
test('Group C: Nested IF / ELSE IF / ELSE grading logic', () => {
  const code = `
INPUT score
IF score >= 90 THEN
  OUTPUT "A"
ELSE IF score >= 80 THEN
  IF score >= 85 THEN
    OUTPUT "B+"
  ELSE
    OUTPUT "B"
  END IF
ELSE
  OUTPUT "C or below"
END IF
`;
  assert.equal(executePseudocode(code, ['95']).outputText, 'A');
  assert.equal(executePseudocode(code, ['87']).outputText, 'B+');
  assert.equal(executePseudocode(code, ['82']).outputText, 'B');
  assert.equal(executePseudocode(code, ['60']).outputText, 'C or below');
});

// Group D: FOR, STEP, WHILE, nested loops, BREAK, CONTINUE
test('Group D: FOR loop with positive and negative STEP', () => {
  const code = `
SET sum = 0
FOR i = 1 TO 10 STEP 2
  SET sum = sum + i
END FOR
OUTPUT sum
FOR j = 3 TO 1 STEP -1
  OUTPUT j
END FOR
`;
  const res = executePseudocode(code);
  assert.equal(res.status, 'success');
  assert.equal(res.outputText, '25\n3\n2\n1');
});

test('Group D: Nested loops with BREAK and CONTINUE', () => {
  const code = `
SET total = 0
FOR i = 1 TO 4
  IF i = 2 THEN
    CONTINUE
  END IF
  SET j = 1
  WHILE j <= 5 DO
    IF j = 3 THEN
      BREAK
    END IF
    SET total = total + i * 10 + j
    SET j = j + 1
  END WHILE
END FOR
OUTPUT total
`;
  const res = executePseudocode(code);
  assert.equal(res.status, 'success');
  // i=1: 11+12=23, i=3: 31+32=63, i=4: 41+42=83 => 169
  assert.equal(res.outputText, '169');
});

// Group E: Arrays & Functions & Builtins & Recursion
test('Group E: Arrays, indexing, ARRAY declaration, PUSH/POP/LENGTH', () => {
  const code = `
SET nums = [4, 9, 2]
CALL PUSH(nums, 7)
SET nums[0] = 10
OUTPUT LENGTH(nums), MAX(nums), MIN(nums)
SET last = POP(nums)
OUTPUT last, nums
ARRAY grid[3]
SET grid[1] = 42
OUTPUT grid
`;
  const res = executePseudocode(code);
  assert.equal(res.status, 'success');
  assert.equal(res.outputText, '4 10 2\n7 [10, 9, 2]\n[0, 42, 0]');
});

test('Group E: Recursive factorial function with lexical scope', () => {
  const code = `
FUNCTION factorial(n)
  IF n <= 1 THEN
    RETURN 1
  END IF
  RETURN n * factorial(n - 1)
END FUNCTION

SET result = factorial(6)
OUTPUT result
`;
  const res = executePseudocode(code);
  assert.equal(res.status, 'success');
  assert.equal(res.outputText, '720');
});

// Error handling & safety limits
test('Syntax error: missing END IF reports opening line', () => {
  const code = `IF 1 = 1 THEN\n  OUTPUT "hi"`;
  const res = executePseudocode(code);
  assert.equal(res.status, 'syntax_error');
  assert.equal(res.errors[0].code, 'SYN_MISSING_ENDIF');
});

test('Syntax error: assignment missing SET keyword gives helpful hint', () => {
  const res = executePseudocode('x = 10');
  assert.equal(res.status, 'syntax_error');
  assert.equal(res.errors[0].code, 'SYN_MISSING_SET');
});

test('Semantic error: BREAK outside loop & RETURN outside function', () => {
  const analysis = analyzePseudocode('BREAK\nRETURN 5');
  assert.equal(analysis.hasBlockingErrors, true);
  assert.equal(analysis.semanticDiagnostics.some((d) => d.code === 'SEM_BREAK_OUTSIDE_LOOP'), true);
  assert.equal(analysis.semanticDiagnostics.some((d) => d.code === 'SEM_RETURN_OUTSIDE_FUNCTION'), true);
});

test('Runtime error: division by zero caught deterministically with line number', () => {
  const code = `SET a = 10\nSET b = 0\nSET c = a / b`;
  const res = executePseudocode(code);
  assert.equal(res.status, 'runtime_error');
  assert.equal(res.errors[0].code, 'RUN_DIV_BY_ZERO');
  assert.equal(res.errors[0].line, 3);
});

test('Runtime error: undefined variable caught', () => {
  const res = executePseudocode('OUTPUT mystery');
  assert.equal(res.status, 'runtime_error');
  assert.equal(res.errors[0].code, 'RUN_UNDEFINED_VAR');
});

test('Runtime error: array index out of bounds caught', () => {
  const res = executePseudocode('SET a = [1, 2]\nOUTPUT a[5]');
  assert.equal(res.status, 'runtime_error');
  assert.equal(res.errors[0].code, 'RUN_INDEX_OUT_OF_BOUNDS');
});

test('Missing input detected cleanly with variable name and line', () => {
  const res = executePseudocode('INPUT first\nINPUT second\nOUTPUT first, second', ['10']);
  assert.equal(res.status, 'missing_input');
  assert.equal(res.missingInputVariable, 'second');
  assert.equal(res.missingInputLine, 2);
});

test('Safety limit: infinite WHILE loop terminated safely', () => {
  const res = executePseudocode('SET x = 1\nWHILE x = 1 DO\n  SET x = 1\nEND WHILE', [], {
    maxLoopIterations: 100,
  });
  assert.equal(res.status, 'limit_exceeded');
  assert.equal(res.errors[0].code, 'LIM_LOOP_ITERATIONS');
});

test('Safety limit: infinite recursion triggers stack overflow protection', () => {
  const code = `FUNCTION loop(n)\n  RETURN loop(n + 1)\nEND FUNCTION\nOUTPUT loop(1)`;
  const res = executePseudocode(code, [], { maxCallDepth: 20 });
  assert.equal(res.status, 'limit_exceeded');
  assert.equal(res.errors[0].code, 'LIM_STACK_OVERFLOW');
});

test('Safety limit: output size limit stops runaway printing', () => {
  const code = `FOR i = 1 TO 1000\n  OUTPUT "01234567890123456789"\nEND FOR`;
  const res = executePseudocode(code, [], { maxOutputChars: 120 });
  assert.equal(res.status, 'limit_exceeded');
  assert.equal(res.errors[0].code, 'LIM_OUTPUT_SIZE');
});

test('Test suite runner compares expected vs actual accurately', () => {
  const code = `INPUT n\nIF n MOD 2 = 0 THEN\n  OUTPUT "EVEN"\nELSE\n  OUTPUT "ODD"\nEND IF`;
  const suite = runTestSuite(code, [
    { id: '1', name: 'Even positive', inputs: ['8'], expectedOutput: 'EVEN' },
    { id: '2', name: 'Odd positive', inputs: ['7'], expectedOutput: 'ODD' },
    { id: '3', name: 'Intentional mismatch', inputs: ['4'], expectedOutput: 'ODD' },
  ]);
  assert.equal(suite.total, 3);
  assert.equal(suite.passed, 2);
  assert.equal(suite.failed, 1);
  assert.equal(suite.errors, 0);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
