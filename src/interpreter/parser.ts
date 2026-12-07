import type {
  ElseIfBranch,
  ExprNode,
  ProgramNode,
  StmtNode,
} from './ast.ts';
import type { InterpreterDiagnostic, Token } from './tokens.ts';

export interface ParseResult {
  ast: ProgramNode;
  errors: InterpreterDiagnostic[];
}

class ParseRecoveryError extends Error {}

const BLOCK_TERMINATORS = new Set<string>([
  'END IF',
  'ELSE',
  'ELSE IF',
  'END FOR',
  'END WHILE',
  'END FUNCTION',
]);

/**
 * Recursive-descent parser matching the formal EBNF grammar in
 * docs/PSEUDOCODE_LANGUAGE_SPECIFICATION.md with line-level error recovery.
 */
export function parseTokens(tokens: Token[]): ParseResult {
  let pos = 0;
  const errors: InterpreterDiagnostic[] = [];

  const peek = (offset = 0): Token => tokens[Math.min(pos + offset, tokens.length - 1)];
  const current = (): Token => peek(0);
  const isEof = (): boolean => current().type === 'EOF';

  const advance = (): Token => {
    const tok = current();
    if (!isEof()) pos += 1;
    return tok;
  };

  const skipNewlines = (): void => {
    while (current().type === 'NEWLINE') {
      advance();
    }
  };

  const addError = (
    code: string,
    message: string,
    token: Token,
    hint?: string,
  ): ParseRecoveryError => {
    errors.push({
      category: 'syntax',
      severity: 'error',
      code,
      message,
      line: token.span.line,
      column: token.span.column,
      endColumn: token.span.endColumn,
      hint,
    });
    return new ParseRecoveryError(message);
  };

  const synchronize = (): void => {
    while (!isEof() && current().type !== 'NEWLINE') {
      advance();
    }
    skipNewlines();
  };

  const expectEndOfLine = (context: string): void => {
    if (current().type === 'NEWLINE' || current().type === 'EOF') {
      skipNewlines();
      return;
    }
    throw addError(
      'SYN_UNEXPECTED_TOKEN',
      `Unexpected token "${current().value}" after ${context}.`,
      current(),
      'Start each pseudocode statement on its own line.',
    );
  };

  const matchKeyword = (kw: string): boolean => {
    if (current().type === 'KEYWORD' && current().canonical === kw) {
      advance();
      return true;
    }
    return false;
  };

  const expectIdentifier = (context: string): Token => {
    const tok = current();
    if (tok.type === 'IDENTIFIER') {
      advance();
      return tok;
    }
    throw addError(
      'SYN_EXPECTED_IDENTIFIER',
      `Expected an identifier for ${context}, found "${tok.value || 'end of line'}".`,
      tok,
    );
  };

  const parseBlock = (stopKeywords: Set<string>): StmtNode[] => {
    const stmts: StmtNode[] = [];
    skipNewlines();
    while (!isEof()) {
      const tok = current();
      if (tok.type === 'KEYWORD' && stopKeywords.has(tok.canonical)) {
        break;
      }
      // Also break on unexpected outer block closing keyword to prevent cascading swallows
      if (tok.type === 'KEYWORD' && BLOCK_TERMINATORS.has(tok.canonical)) {
        break;
      }
      try {
        const stmt = parseStatement();
        if (stmt) stmts.push(stmt);
      } catch (err) {
        if (err instanceof ParseRecoveryError) {
          synchronize();
        } else {
          throw err;
        }
      }
      skipNewlines();
    }
    return stmts;
  };

  const parseStatement = (): StmtNode | null => {
    skipNewlines();
    const tok = current();
    if (tok.type === 'EOF') return null;

    if (tok.type === 'KEYWORD') {
      switch (tok.canonical) {
        case 'INPUT':
          return parseInput();
        case 'OUTPUT':
        case 'PRINT':
          return parseOutput();
        case 'SET':
          return parseSet();
        case 'ARRAY':
          return parseArrayDecl();
        case 'IF':
          return parseIf();
        case 'FOR':
          return parseFor();
        case 'WHILE':
          return parseWhile();
        case 'BREAK': {
          advance();
          expectEndOfLine('BREAK');
          return { kind: 'BreakStmt', span: tok.span };
        }
        case 'CONTINUE': {
          advance();
          expectEndOfLine('CONTINUE');
          return { kind: 'ContinueStmt', span: tok.span };
        }
        case 'FUNCTION':
          return parseFunctionDecl();
        case 'RETURN':
          return parseReturn();
        case 'CALL':
          return parseCallStmt();
        case 'END':
          throw addError(
            'SYN_INCOMPLETE_END',
            'Incomplete "END" keyword. Specify END IF, END FOR, END WHILE, or END FUNCTION.',
            tok,
          );
        case 'END IF':
        case 'END FOR':
        case 'END WHILE':
        case 'END FUNCTION':
        case 'ELSE':
        case 'ELSE IF':
          throw addError(
            'SYN_UNMATCHED_BLOCK_END',
            `Unexpected "${tok.canonical}" without a matching opening statement.`,
            tok,
          );
        default:
          throw addError(
            'SYN_INVALID_STMT_START',
            `Keyword "${tok.value}" cannot start a statement.`,
            tok,
          );
      }
    }

    // Helpful diagnostic if user writes `x = 5` without `SET`
    if (tok.type === 'IDENTIFIER') {
      const next = peek(1);
      if (next.type === 'ASSIGN' || (next.type === 'OPERATOR' && next.canonical === '=')) {
        throw addError(
          'SYN_MISSING_SET',
          `Assignment to "${tok.value}" must start with the SET keyword (e.g., SET ${tok.value} = ...).`,
          tok,
          `Prefix this line with SET.`,
        );
      }
      if (next.type === 'LPAREN') {
        throw addError(
          'SYN_MISSING_CALL',
          `Standalone function call "${tok.value}(...)" must start with CALL (e.g., CALL ${tok.value}(...)).`,
          tok,
          'Prefix this statement with CALL, or use SET to capture its return value.',
        );
      }
    }

    throw addError(
      'SYN_UNKNOWN_STATEMENT',
      `Unexpected token "${tok.value}" at start of statement.`,
      tok,
      'Valid statements start with INPUT, OUTPUT, SET, ARRAY, IF, FOR, WHILE, FUNCTION, RETURN, or CALL.',
    );
  };

  const parseInput = (): StmtNode => {
    const startTok = advance(); // INPUT
    const ident = expectIdentifier('INPUT target variable');
    let index: ExprNode | undefined;
    if (current().type === 'LBRACKET') {
      advance();
      index = parseExpression();
      if (current().type !== 'RBRACKET') {
        throw addError('SYN_EXPECTED_RBRACKET', 'Expected "]" after array index in INPUT.', current());
      }
      advance();
    }
    expectEndOfLine('INPUT statement');
    return { kind: 'InputStmt', name: ident.value, index, span: startTok.span };
  };

  const parseOutput = (): StmtNode => {
    const startTok = advance(); // OUTPUT / PRINT
    if (current().type === 'NEWLINE' || current().type === 'EOF') {
      throw addError(
        'SYN_EMPTY_OUTPUT',
        `${startTok.canonical} requires at least one expression to display.`,
        startTok,
      );
    }
    const expressions: ExprNode[] = [parseExpression()];
    while (current().type === 'COMMA') {
      advance();
      expressions.push(parseExpression());
    }
    expectEndOfLine(`${startTok.canonical} statement`);
    return { kind: 'OutputStmt', expressions, span: startTok.span };
  };

  const parseSet = (): StmtNode => {
    const startTok = advance(); // SET
    const ident = expectIdentifier('variable name after SET');

    let indexExpr: ExprNode | null = null;
    if (current().type === 'LBRACKET') {
      advance();
      indexExpr = parseExpression();
      if (current().type !== 'RBRACKET') {
        throw addError('SYN_EXPECTED_RBRACKET', 'Expected "]" after array index in SET.', current());
      }
      advance();
    }

    const op = current();
    if (
      op.type === 'ASSIGN' ||
      (op.type === 'OPERATOR' && op.value === '=') ||
      (op.type === 'KEYWORD' && op.canonical === 'TO')
    ) {
      advance();
    } else {
      throw addError(
        'SYN_EXPECTED_ASSIGN',
        `Expected "=", "TO", or "<-" after "${ident.value}" in SET statement.`,
        op,
        `Write: SET ${ident.value} = <expression>`,
      );
    }

    const value = parseExpression();
    expectEndOfLine('SET statement');

    if (indexExpr) {
      return { kind: 'IndexSetStmt', target: ident.value, index: indexExpr, value, span: startTok.span };
    }
    return { kind: 'SetStmt', name: ident.value, value, span: startTok.span };
  };

  const parseArrayDecl = (): StmtNode => {
    const startTok = advance(); // ARRAY
    const ident = expectIdentifier('array name');
    if (current().type !== 'LBRACKET') {
      throw addError('SYN_EXPECTED_LBRACKET', `Expected "[" for array size (e.g., ARRAY ${ident.value}[10]).`, current());
    }
    advance();
    const size = parseExpression();
    if (current().type !== 'RBRACKET') {
      throw addError('SYN_EXPECTED_RBRACKET', 'Expected "]" after array size.', current());
    }
    advance();
    expectEndOfLine('ARRAY declaration');
    return { kind: 'ArrayDeclStmt', name: ident.value, size, span: startTok.span };
  };

  const parseIf = (): StmtNode => {
    const startTok = advance(); // IF
    const condition = parseExpression();
    matchKeyword('THEN');
    if (current().type !== 'NEWLINE') {
      throw addError('SYN_EXPECTED_NEWLINE', 'Expected a new line after IF condition / THEN.', current());
    }
    skipNewlines();

    const stopSet = new Set(['ELSE IF', 'ELSE', 'END IF']);
    const thenBody = parseBlock(stopSet);
    const elseIfBranches: ElseIfBranch[] = [];

    while (current().type === 'KEYWORD' && current().canonical === 'ELSE IF') {
      const elifTok = advance();
      const elifCond = parseExpression();
      matchKeyword('THEN');
      if (current().type !== 'NEWLINE') {
        throw addError('SYN_EXPECTED_NEWLINE', 'Expected a new line after ELSE IF condition / THEN.', current());
      }
      skipNewlines();
      const body = parseBlock(stopSet);
      elseIfBranches.push({ condition: elifCond, body, span: elifTok.span });
    }

    let elseBody: StmtNode[] | null = null;
    if (current().type === 'KEYWORD' && current().canonical === 'ELSE') {
      advance();
      if (current().type !== 'NEWLINE' && current().type !== 'EOF') {
        throw addError('SYN_EXPECTED_NEWLINE', 'Expected a new line after ELSE.', current());
      }
      skipNewlines();
      elseBody = parseBlock(new Set(['END IF']));
    }

    if (!matchKeyword('END IF')) {
      throw addError(
        'SYN_MISSING_ENDIF',
        `Missing "END IF" for IF statement opened on line ${startTok.span.line}.`,
        current(),
        'Every IF block must be closed with END IF.',
      );
    }
    expectEndOfLine('END IF');
    return { kind: 'IfStmt', condition, thenBody, elseIfBranches, elseBody, span: startTok.span };
  };

  const parseFor = (): StmtNode => {
    const startTok = advance(); // FOR
    const variable = expectIdentifier('FOR loop counter variable');

    const assignTok = current();
    if (assignTok.type === 'ASSIGN' || (assignTok.type === 'OPERATOR' && assignTok.value === '=')) {
      advance();
    } else {
      throw addError(
        'SYN_EXPECTED_ASSIGN',
        `Expected "=" or "<-" after loop variable "${variable.value}".`,
        assignTok,
      );
    }

    const start = parseExpression();
    if (!matchKeyword('TO')) {
      throw addError('SYN_EXPECTED_TO', 'Expected "TO" in FOR loop header.', current());
    }
    const end = parseExpression();

    let step: ExprNode | null = null;
    if (matchKeyword('STEP')) {
      step = parseExpression();
    }
    matchKeyword('DO');

    if (current().type !== 'NEWLINE') {
      throw addError('SYN_EXPECTED_NEWLINE', 'Expected a new line after FOR loop header.', current());
    }
    skipNewlines();

    const body = parseBlock(new Set(['END FOR']));
    if (!matchKeyword('END FOR')) {
      throw addError(
        'SYN_MISSING_ENDFOR',
        `Missing "END FOR" for FOR loop opened on line ${startTok.span.line}.`,
        current(),
        'Close every FOR loop with END FOR.',
      );
    }
    expectEndOfLine('END FOR');
    return { kind: 'ForStmt', variable: variable.value, start, end, step, body, span: startTok.span };
  };

  const parseWhile = (): StmtNode => {
    const startTok = advance(); // WHILE
    const condition = parseExpression();
    matchKeyword('DO');

    if (current().type !== 'NEWLINE') {
      throw addError('SYN_EXPECTED_NEWLINE', 'Expected a new line after WHILE condition.', current());
    }
    skipNewlines();

    const body = parseBlock(new Set(['END WHILE']));
    if (!matchKeyword('END WHILE')) {
      throw addError(
        'SYN_MISSING_ENDWHILE',
        `Missing "END WHILE" for WHILE loop opened on line ${startTok.span.line}.`,
        current(),
        'Close every WHILE loop with END WHILE.',
      );
    }
    expectEndOfLine('END WHILE');
    return { kind: 'WhileStmt', condition, body, span: startTok.span };
  };

  const parseFunctionDecl = (): StmtNode => {
    const startTok = advance(); // FUNCTION
    const nameTok = expectIdentifier('function name');
    if (current().type !== 'LPAREN') {
      throw addError('SYN_EXPECTED_LPAREN', `Expected "(" after function name "${nameTok.value}".`, current());
    }
    advance();

    const params: string[] = [];
    if (current().type !== 'RPAREN') {
      params.push(expectIdentifier('parameter name').value);
      while (current().type === 'COMMA') {
        advance();
        params.push(expectIdentifier('parameter name').value);
      }
    }
    if (current().type !== 'RPAREN') {
      throw addError('SYN_EXPECTED_RPAREN', 'Expected ")" after function parameter list.', current());
    }
    advance();

    if (current().type !== 'NEWLINE') {
      throw addError('SYN_EXPECTED_NEWLINE', 'Expected a new line after FUNCTION header.', current());
    }
    skipNewlines();

    const body = parseBlock(new Set(['END FUNCTION']));
    if (!matchKeyword('END FUNCTION')) {
      throw addError(
        'SYN_MISSING_ENDFUNCTION',
        `Missing "END FUNCTION" for function "${nameTok.value}" opened on line ${startTok.span.line}.`,
        current(),
      );
    }
    expectEndOfLine('END FUNCTION');
    return { kind: 'FunctionDeclStmt', name: nameTok.value, params, body, span: startTok.span };
  };

  const parseReturn = (): StmtNode => {
    const startTok = advance(); // RETURN
    if (current().type === 'NEWLINE' || current().type === 'EOF') {
      skipNewlines();
      return { kind: 'ReturnStmt', value: null, span: startTok.span };
    }
    const value = parseExpression();
    expectEndOfLine('RETURN statement');
    return { kind: 'ReturnStmt', value, span: startTok.span };
  };

  const parseCallStmt = (): StmtNode => {
    const startTok = advance(); // CALL
    const nameTok = expectIdentifier('function name after CALL');
    if (current().type !== 'LPAREN') {
      throw addError('SYN_EXPECTED_LPAREN', `Expected "(" after "${nameTok.value}" in CALL statement.`, current());
    }
    advance();
    const args: ExprNode[] = [];
    if (current().type !== 'RPAREN') {
      args.push(parseExpression());
      while (current().type === 'COMMA') {
        advance();
        args.push(parseExpression());
      }
    }
    if (current().type !== 'RPAREN') {
      throw addError('SYN_EXPECTED_RPAREN', 'Expected ")" after CALL arguments.', current());
    }
    advance();
    expectEndOfLine('CALL statement');
    return { kind: 'CallStmt', name: nameTok.value, args, span: startTok.span };
  };

  // Precedence climbing
  const parseExpression = (): ExprNode => parseOr();

  const parseOr = (): ExprNode => {
    let left = parseAnd();
    while (current().type === 'KEYWORD' && current().canonical === 'OR') {
      const op = advance();
      const right = parseAnd();
      left = { kind: 'BinaryExpr', operator: 'OR', left, right, span: op.span };
    }
    return left;
  };

  const parseAnd = (): ExprNode => {
    let left = parseNot();
    while (current().type === 'KEYWORD' && current().canonical === 'AND') {
      const op = advance();
      const right = parseNot();
      left = { kind: 'BinaryExpr', operator: 'AND', left, right, span: op.span };
    }
    return left;
  };

  const parseNot = (): ExprNode => {
    if (current().type === 'KEYWORD' && current().canonical === 'NOT') {
      const op = advance();
      const operand = parseNot();
      return { kind: 'UnaryExpr', operator: 'NOT', operand, span: op.span };
    }
    return parseComparison();
  };

  const parseComparison = (): ExprNode => {
    let left = parseAdditive();
    while (
      current().type === 'OPERATOR' &&
      (current().canonical === '=' ||
        current().canonical === '!=' ||
        current().canonical === '<' ||
        current().canonical === '<=' ||
        current().canonical === '>' ||
        current().canonical === '>=')
    ) {
      const op = advance();
      const right = parseAdditive();
      left = {
        kind: 'BinaryExpr',
        operator: op.canonical as '=' | '!=' | '<' | '<=' | '>' | '>=',
        left,
        right,
        span: op.span,
      };
    }
    return left;
  };

  const parseAdditive = (): ExprNode => {
    let left = parseMultiplicative();
    while (
      current().type === 'OPERATOR' &&
      (current().canonical === '+' || current().canonical === '-')
    ) {
      const op = advance();
      const right = parseMultiplicative();
      left = {
        kind: 'BinaryExpr',
        operator: op.canonical as '+' | '-',
        left,
        right,
        span: op.span,
      };
    }
    return left;
  };

  const parseMultiplicative = (): ExprNode => {
    let left = parseUnary();
    while (
      (current().type === 'OPERATOR' &&
        (current().canonical === '*' || current().canonical === '/' || current().canonical === 'MOD')) ||
      (current().type === 'KEYWORD' && current().canonical === 'MOD')
    ) {
      const op = advance();
      const right = parseUnary();
      left = {
        kind: 'BinaryExpr',
        operator: op.canonical as '*' | '/' | 'MOD',
        left,
        right,
        span: op.span,
      };
    }
    return left;
  };

  const parseUnary = (): ExprNode => {
    if (current().type === 'OPERATOR' && (current().canonical === '-' || current().canonical === '+')) {
      const op = advance();
      const operand = parseUnary();
      return { kind: 'UnaryExpr', operator: op.canonical as '-' | '+', operand, span: op.span };
    }
    return parsePostfix();
  };

  const parsePostfix = (): ExprNode => {
    let expr = parsePrimary();
    while (current().type === 'LBRACKET') {
      const open = advance();
      const index = parseExpression();
      if (current().type !== 'RBRACKET') {
        throw addError('SYN_EXPECTED_RBRACKET', 'Expected "]" after array index.', current());
      }
      advance();
      expr = { kind: 'IndexExpr', object: expr, index, span: open.span };
    }
    return expr;
  };

  const parsePrimary = (): ExprNode => {
    const tok = current();

    if (tok.type === 'NUMBER') {
      advance();
      return { kind: 'NumberLiteral', value: Number(tok.value), span: tok.span };
    }
    if (tok.type === 'STRING') {
      advance();
      return { kind: 'StringLiteral', value: tok.value, span: tok.span };
    }
    if (tok.type === 'BOOLEAN') {
      advance();
      return { kind: 'BooleanLiteral', value: tok.canonical === 'TRUE', span: tok.span };
    }
    if (tok.type === 'LBRACKET') {
      advance();
      const elements: ExprNode[] = [];
      if (current().type !== 'RBRACKET') {
        elements.push(parseExpression());
        while (current().type === 'COMMA') {
          advance();
          elements.push(parseExpression());
        }
      }
      if (current().type !== 'RBRACKET') {
        throw addError('SYN_EXPECTED_RBRACKET', 'Expected "]" to close array literal.', current());
      }
      advance();
      return { kind: 'ArrayLiteral', elements, span: tok.span };
    }
    if (tok.type === 'LPAREN') {
      advance();
      const inner = parseExpression();
      if (current().type !== 'RPAREN') {
        throw addError('SYN_EXPECTED_RPAREN', 'Expected closing ")".', current());
      }
      advance();
      return inner;
    }
    if (tok.type === 'IDENTIFIER') {
      advance();
      if (current().type === 'LPAREN') {
        advance();
        const args: ExprNode[] = [];
        if (current().type !== 'RPAREN') {
          args.push(parseExpression());
          while (current().type === 'COMMA') {
            advance();
            args.push(parseExpression());
          }
        }
        if (current().type !== 'RPAREN') {
          throw addError('SYN_EXPECTED_RPAREN', `Expected ")" after arguments to "${tok.value}".`, current());
        }
        advance();
        return { kind: 'CallExpr', callee: tok.value, args, span: tok.span };
      }
      return { kind: 'VarExpr', name: tok.value, span: tok.span };
    }

    throw addError(
      'SYN_EXPECTED_EXPR',
      `Expected an expression, found "${tok.value || (tok.type === 'NEWLINE' ? 'end of line' : 'end of file')}".`,
      tok,
    );
  };

  const body = parseBlock(new Set());

  // Catch any stray unmatched closing keywords at top level
  while (!isEof()) {
    const stray = current();
    if (stray.type === 'NEWLINE') {
      skipNewlines();
      continue;
    }
    errors.push({
      category: 'syntax',
      severity: 'error',
      code: 'SYN_UNMATCHED_BLOCK_END',
      message: `Unexpected "${stray.value}" with no matching opening block.`,
      line: stray.span.line,
      column: stray.span.column,
      endColumn: stray.span.endColumn,
    });
    synchronize();
  }

  return { ast: { kind: 'Program', body }, errors };
}
