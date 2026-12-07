import { SINGLE_KEYWORDS } from './tokens.ts';
import type { InterpreterDiagnostic, Token } from './tokens.ts';

export interface LexResult {
  tokens: Token[];
  /** Includes comment tokens for accurate syntax highlighting in the editor */
  allTokens: Token[];
  errors: InterpreterDiagnostic[];
}

function isAlpha(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isAlphaNum(ch: string): boolean {
  return isAlpha(ch) || isDigit(ch);
}

/**
 * Deterministic single-pass tokenizer with multi-word keyword folding
 * (`END IF`, `ELSE IF`, `END FOR`, `END WHILE`, `END FUNCTION`).
 */
export function tokenize(source: string): LexResult {
  const raw: Token[] = [];
  const errors: InterpreterDiagnostic[] = [];

  let i = 0;
  let line = 1;
  let column = 1;
  const len = source.length;

  const advance = (): string => {
    const ch = source[i++];
    if (ch === '\n') {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return ch;
  };

  while (i < len) {
    const ch = source[i];

    // Carriage return normalization
    if (ch === '\r') {
      i += 1;
      if (i < len && source[i] === '\n') {
        const startOffset = i - 1;
        const startCol = column;
        const startLine = line;
        i += 1;
        line += 1;
        column = 1;
        raw.push({
          type: 'NEWLINE',
          value: '\n',
          canonical: '\n',
          span: { line: startLine, column: startCol, endColumn: startCol + 1, startOffset, endOffset: i },
        });
      }
      continue;
    }

    if (ch === '\n') {
      const startOffset = i;
      const startLine = line;
      const startCol = column;
      advance();
      raw.push({
        type: 'NEWLINE',
        value: '\n',
        canonical: '\n',
        span: { line: startLine, column: startCol, endColumn: startCol + 1, startOffset, endOffset: i },
      });
      continue;
    }

    // Horizontal whitespace
    if (ch === ' ' || ch === '\t') {
      advance();
      continue;
    }

    // Line comments: // or #
    if ((ch === '/' && source[i + 1] === '/') || ch === '#') {
      const startOffset = i;
      const startLine = line;
      const startCol = column;
      while (i < len && source[i] !== '\n' && source[i] !== '\r') {
        advance();
      }
      const value = source.slice(startOffset, i);
      raw.push({
        type: 'COMMENT',
        value,
        canonical: value,
        span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
      });
      continue;
    }

    // String literals ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const startOffset = i;
      const startLine = line;
      const startCol = column;
      advance(); // consume opening quote
      let parsed = '';
      let closed = false;

      while (i < len && source[i] !== '\n' && source[i] !== '\r') {
        const curr = source[i];
        if (curr === '\\' && i + 1 < len) {
          advance();
          const esc = advance();
          switch (esc) {
            case 'n':
              parsed += '\n';
              break;
            case 't':
              parsed += '\t';
              break;
            case '"':
              parsed += '"';
              break;
            case "'":
              parsed += "'";
              break;
            case '\\':
              parsed += '\\';
              break;
            default:
              parsed += esc;
              break;
          }
          continue;
        }
        if (curr === quote) {
          advance();
          closed = true;
          break;
        }
        parsed += advance();
      }

      if (!closed) {
        errors.push({
          category: 'lexical',
          severity: 'error',
          code: 'LEX_UNTERMINATED_STRING',
          message: `Unterminated string literal starting with ${quote}.`,
          line: startLine,
          column: startCol,
          endColumn: column,
          hint: `Add a matching closing ${quote} before the end of line ${startLine}.`,
        });
      }

      raw.push({
        type: 'STRING',
        value: parsed,
        canonical: parsed,
        span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
      });
      continue;
    }

    // Numeric literals (integer or decimal)
    if (isDigit(ch)) {
      const startOffset = i;
      const startLine = line;
      const startCol = column;
      let hasDot = false;
      let invalidNumber = false;

      while (i < len && (isDigit(source[i]) || source[i] === '.')) {
        if (source[i] === '.') {
          if (hasDot) {
            invalidNumber = true;
          }
          if (!isDigit(source[i + 1] ?? '')) {
            invalidNumber = true;
          }
          hasDot = true;
        }
        advance();
      }

      // Catch malformed identifier immediately after number like 123abc
      if (i < len && isAlpha(source[i])) {
        invalidNumber = true;
        while (i < len && isAlphaNum(source[i])) {
          advance();
        }
      }

      const value = source.slice(startOffset, i);
      if (invalidNumber) {
        errors.push({
          category: 'lexical',
          severity: 'error',
          code: 'LEX_INVALID_NUMBER',
          message: `Malformed numeric literal "${value}".`,
          line: startLine,
          column: startCol,
          endColumn: column,
          hint: 'Numbers may only contain digits and at most one decimal point.',
        });
      }

      raw.push({
        type: 'NUMBER',
        value,
        canonical: value,
        span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
      });
      continue;
    }

    // Identifiers and keywords
    if (isAlpha(ch)) {
      const startOffset = i;
      const startLine = line;
      const startCol = column;
      while (i < len && isAlphaNum(source[i])) {
        advance();
      }
      const value = source.slice(startOffset, i);
      const upper = value.toUpperCase();

      if (upper === 'TRUE' || upper === 'FALSE') {
        raw.push({
          type: 'BOOLEAN',
          value,
          canonical: upper,
          span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
        });
      } else if (upper === 'AND' || upper === 'OR' || upper === 'NOT' || upper === 'MOD') {
        raw.push({
          type: 'KEYWORD',
          value,
          canonical: upper,
          span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
        });
      } else if (SINGLE_KEYWORDS.has(upper)) {
        const normalized =
          upper === 'ENDIF'
            ? 'END IF'
            : upper === 'ENDFOR'
              ? 'END FOR'
              : upper === 'ENDWHILE'
                ? 'END WHILE'
                : upper === 'ENDFUNCTION'
                  ? 'END FUNCTION'
                  : upper === 'ELSEIF'
                    ? 'ELSE IF'
                    : upper;
        raw.push({
          type: 'KEYWORD',
          value,
          canonical: normalized,
          span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
        });
      } else {
        raw.push({
          type: 'IDENTIFIER',
          value,
          canonical: value,
          span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
        });
      }
      continue;
    }

    // Two-character operators
    const two = source.slice(i, i + 2);
    const startOffset = i;
    const startLine = line;
    const startCol = column;

    if (two === '<-') {
      advance();
      advance();
      raw.push({
        type: 'ASSIGN',
        value: two,
        canonical: '<-',
        span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
      });
      continue;
    }

    if (two === '==' || two === '!=' || two === '<>' || two === '<=' || two === '>=') {
      advance();
      advance();
      const canonical = two === '<>' ? '!=' : two === '==' ? '=' : two;
      raw.push({
        type: 'OPERATOR',
        value: two,
        canonical,
        span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
      });
      continue;
    }

    // Unicode arrow support ←
    if (ch === '←') {
      advance();
      raw.push({
        type: 'ASSIGN',
        value: ch,
        canonical: '<-',
        span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
      });
      continue;
    }

    // Single-character punctuation & operators
    if (ch === '(') {
      advance();
      raw.push({ type: 'LPAREN', value: ch, canonical: ch, span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i } });
      continue;
    }
    if (ch === ')') {
      advance();
      raw.push({ type: 'RPAREN', value: ch, canonical: ch, span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i } });
      continue;
    }
    if (ch === '[') {
      advance();
      raw.push({ type: 'LBRACKET', value: ch, canonical: ch, span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i } });
      continue;
    }
    if (ch === ']') {
      advance();
      raw.push({ type: 'RBRACKET', value: ch, canonical: ch, span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i } });
      continue;
    }
    if (ch === ',') {
      advance();
      raw.push({ type: 'COMMA', value: ch, canonical: ch, span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i } });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '%' || ch === '=' || ch === '<' || ch === '>') {
      advance();
      raw.push({
        type: 'OPERATOR',
        value: ch,
        canonical: ch === '%' ? 'MOD' : ch,
        span: { line: startLine, column: startCol, endColumn: column, startOffset, endOffset: i },
      });
      continue;
    }

    // Unknown character
    advance();
    errors.push({
      category: 'lexical',
      severity: 'error',
      code: 'LEX_UNEXPECTED_CHAR',
      message: `Unexpected character "${ch}".`,
      line: startLine,
      column: startCol,
      endColumn: column,
      hint: 'Check for stray punctuation or unsupported symbols.',
    });
  }

  // Fold multi-word keywords on the same line: END IF, END FOR, END WHILE, END FUNCTION, ELSE IF
  const allTokens: Token[] = [];
  for (let idx = 0; idx < raw.length; idx++) {
    const curr = raw[idx];
    const next = raw[idx + 1];
    if (
      curr.type === 'KEYWORD' &&
      next &&
      next.type === 'KEYWORD' &&
      curr.span.line === next.span.line
    ) {
      if (
        curr.canonical === 'END' &&
        (next.canonical === 'IF' ||
          next.canonical === 'FOR' ||
          next.canonical === 'WHILE' ||
          next.canonical === 'FUNCTION')
      ) {
        allTokens.push({
          type: 'KEYWORD',
          value: source.slice(curr.span.startOffset, next.span.endOffset),
          canonical: `END ${next.canonical}`,
          span: {
            line: curr.span.line,
            column: curr.span.column,
            endColumn: next.span.endColumn,
            startOffset: curr.span.startOffset,
            endOffset: next.span.endOffset,
          },
        });
        idx += 1;
        continue;
      }
      if (curr.canonical === 'ELSE' && next.canonical === 'IF') {
        allTokens.push({
          type: 'KEYWORD',
          value: source.slice(curr.span.startOffset, next.span.endOffset),
          canonical: 'ELSE IF',
          span: {
            line: curr.span.line,
            column: curr.span.column,
            endColumn: next.span.endColumn,
            startOffset: curr.span.startOffset,
            endOffset: next.span.endOffset,
          },
        });
        idx += 1;
        continue;
      }
    }
    allTokens.push(curr);
  }

  const eofToken: Token = {
    type: 'EOF',
    value: '',
    canonical: 'EOF',
    span: { line, column, endColumn: column, startOffset: len, endOffset: len },
  };
  allTokens.push(eofToken);

  const tokens = allTokens.filter((t) => t.type !== 'COMMENT');
  return { tokens, allTokens, errors };
}
