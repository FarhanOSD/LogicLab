export type TokenType =
  | 'KEYWORD'
  | 'IDENTIFIER'
  | 'NUMBER'
  | 'STRING'
  | 'BOOLEAN'
  | 'OPERATOR'
  | 'ASSIGN'
  | 'LPAREN'
  | 'RPAREN'
  | 'LBRACKET'
  | 'RBRACKET'
  | 'COMMA'
  | 'COMMENT'
  | 'NEWLINE'
  | 'EOF';

export interface SourceSpan {
  line: number;
  column: number;
  endColumn: number;
  startOffset: number;
  endOffset: number;
}

export interface Token {
  type: TokenType;
  value: string;
  /** Canonical uppercase form for keywords/operators */
  canonical: string;
  span: SourceSpan;
}

export type DiagnosticCategory =
  | 'lexical'
  | 'syntax'
  | 'semantic'
  | 'runtime'
  | 'missing_input'
  | 'limit_exceeded';

export type DiagnosticSeverity = 'error' | 'warning';

export interface InterpreterDiagnostic {
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  message: string;
  line: number;
  column: number;
  endColumn?: number;
  code: string;
  hint?: string;
}

/**
 * Every keyword listed here is both highlighted by the editor AND
 * deterministically executable by the AST interpreter.
 */
export const EXECUTABLE_KEYWORDS = [
  'INPUT',
  'OUTPUT',
  'PRINT',
  'SET',
  'TO',
  'IF',
  'THEN',
  'ELSE',
  'ELSE IF',
  'END IF',
  'FOR',
  'STEP',
  'END FOR',
  'WHILE',
  'DO',
  'END WHILE',
  'BREAK',
  'CONTINUE',
  'FUNCTION',
  'RETURN',
  'END FUNCTION',
  'CALL',
  'ARRAY',
  'AND',
  'OR',
  'NOT',
  'MOD',
  'TRUE',
  'FALSE',
] as const;

export const SINGLE_KEYWORDS = new Set<string>([
  'INPUT',
  'OUTPUT',
  'PRINT',
  'SET',
  'TO',
  'IF',
  'THEN',
  'ELSE',
  'FOR',
  'STEP',
  'WHILE',
  'DO',
  'BREAK',
  'CONTINUE',
  'FUNCTION',
  'RETURN',
  'CALL',
  'ARRAY',
  'AND',
  'OR',
  'NOT',
  'MOD',
  'TRUE',
  'FALSE',
  'END',
  'ENDIF',
  'ENDFOR',
  'ENDWHILE',
  'ENDFUNCTION',
  'ELSEIF',
]);

export const BUILTIN_FUNCTION_NAMES = [
  'LENGTH',
  'ABS',
  'FLOOR',
  'CEIL',
  'ROUND',
  'SQRT',
  'MIN',
  'MAX',
  'TO_NUMBER',
  'TO_STRING',
  'UPPER',
  'LOWER',
  'PUSH',
  'POP',
] as const;

export const BUILTIN_FUNCTION_SET = new Set<string>(BUILTIN_FUNCTION_NAMES);

export interface KeywordDoc {
  keyword: string;
  group: 'I/O & Variables' | 'Conditionals' | 'Loops' | 'Functions & Arrays' | 'Operators & Literals';
  syntax: string;
  description: string;
}

export const LANGUAGE_REFERENCE: KeywordDoc[] = [
  { keyword: 'INPUT', group: 'I/O & Variables', syntax: 'INPUT name', description: 'Reads the next line from the Input panel into a variable (auto-parses numbers when valid).' },
  { keyword: 'OUTPUT', group: 'I/O & Variables', syntax: 'OUTPUT expr1, expr2', description: 'Prints one or more expressions separated by spaces to the console. PRINT is an accepted alias.' },
  { keyword: 'SET', group: 'I/O & Variables', syntax: 'SET x = 10  |  SET x TO 10  |  SET x <- 10', description: 'Assigns a value to a variable or array slot (SET arr[0] = 5).' },
  { keyword: 'ARRAY', group: 'Functions & Arrays', syntax: 'ARRAY nums[5]', description: 'Creates a zero-initialized array of the given length. Also supports literal [1, 2, 3].' },
  { keyword: 'IF / ELSE IF / ELSE / END IF', group: 'Conditionals', syntax: 'IF score >= 60 THEN ... ELSE ... END IF', description: 'Executes conditional branches with arbitrary nesting.' },
  { keyword: 'FOR / TO / STEP / END FOR', group: 'Loops', syntax: 'FOR i = 1 TO 10 STEP 2 ... END FOR', description: 'Counted loop (inclusive bounds). Defaults to STEP 1 (or -1 when not specified? Explicit STEP recommended for descending).' },
  { keyword: 'WHILE / DO / END WHILE', group: 'Loops', syntax: 'WHILE count > 0 DO ... END WHILE', description: 'Pre-test loop guarded by strict iteration safety limits.' },
  { keyword: 'BREAK / CONTINUE', group: 'Loops', syntax: 'BREAK  |  CONTINUE', description: 'Exits the innermost loop or skips to its next iteration.' },
  { keyword: 'FUNCTION / RETURN / END FUNCTION', group: 'Functions & Arrays', syntax: 'FUNCTION add(a, b) ... RETURN a + b ... END FUNCTION', description: 'Defines a reusable function with lexical scope and recursion support.' },
  { keyword: 'CALL', group: 'Functions & Arrays', syntax: 'CALL greet("Ada")', description: 'Invokes a function as a standalone statement (functions can also be called inside expressions).' },
  { keyword: 'AND / OR / NOT / MOD', group: 'Operators & Literals', syntax: 'a > 0 AND b MOD 2 = 0', description: 'Boolean logic and integer/float modulo operator (% also supported).' },
  { keyword: 'TRUE / FALSE', group: 'Operators & Literals', syntax: 'SET isReady = TRUE', description: 'Boolean literals.' },
];
