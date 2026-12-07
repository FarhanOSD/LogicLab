# LogicLab — Pseudocode Language Specification

Every keyword listed below is **both highlighted by the editor and deterministically executed by the AST interpreter**.

## 1. Lexical Rules
- **Case sensitivity**: Keywords are case-insensitive (`SET` / `set`); variable and function identifiers are case-sensitive.
- **Line comments**: Start with `//` or `#` and run to end of line.
- **Statement separators**: Newlines terminate statements. Blank lines are ignored.
- **Literals**:
  - Number: integer or floating-point (`0`, `42`, `3.14159`)
  - String: double-quoted (`"Hello"`) or single-quoted (`'World'`) with `\n`, `\t`, `\"`, `\'`, `\\` escapes
  - Boolean: `TRUE`, `FALSE`
  - Array: `[expr1, expr2, ...]`

## 2. Executable Keywords
`INPUT`, `OUTPUT`, `PRINT`, `SET`, `TO`, `IF`, `THEN`, `ELSE`, `ELSE IF`, `END IF`, `FOR`, `STEP`, `END FOR`, `WHILE`, `DO`, `END WHILE`, `BREAK`, `CONTINUE`, `FUNCTION`, `RETURN`, `END FUNCTION`, `CALL`, `ARRAY`, `AND`, `OR`, `NOT`, `MOD`, `TRUE`, `FALSE`

*(Note: `PRINT` is accepted as an alias for `OUTPUT`; `<-` and `=` are accepted in `SET x = expr` / `SET x TO expr` / `SET x <- expr`.)*

## 3. Operators & Precedence (Lowest to Highest)
1. Logical OR: `OR`
2. Logical AND: `AND`
3. Logical NOT: `NOT` (unary prefix)
4. Comparison: `=`, `==`, `!=`, `<>`, `<`, `<=`, `>`, `>=`
5. Additive: `+` (number addition or string concatenation), `-`
6. Multiplicative: `*`, `/`, `MOD`, `%`
7. Unary: `-`, `+`
8. Postfix: `ident(args...)`, `expr[index]`
9. Primary: literals, array literals, identifiers, `(expr)`

## 4. Formal EBNF Grammar
```ebnf
Program       ::= { Newline } { Statement { Newline+ Statement } } { Newline } EOF ;

Statement     ::= InputStmt
                | OutputStmt
                | SetStmt
                | IfStmt
                | ForStmt
                | WhileStmt
                | BreakStmt
                | ContinueStmt
                | FunctionDecl
                | ReturnStmt
                | CallStmt ;

InputStmt     ::= "INPUT" Identifier [ "[" Expr "]" ] ;
OutputStmt    ::= ( "OUTPUT" | "PRINT" ) Expr { "," Expr } ;
SetStmt       ::= "SET" Identifier [ "[" Expr "]" ] ( "=" | "TO" | "<-" ) Expr
                | "ARRAY" Identifier "[" Expr "]" ;

IfStmt        ::= "IF" Expr [ "THEN" ] Newline+ Block
                  { "ELSE IF" Expr [ "THEN" ] Newline+ Block }
                  [ "ELSE" Newline+ Block ]
                  "END IF" ;

ForStmt       ::= "FOR" Identifier ( "=" | "<-" ) Expr "TO" Expr [ "STEP" Expr ] [ "DO" ] Newline+
                  Block
                  "END FOR" ;

WhileStmt     ::= "WHILE" Expr [ "DO" ] Newline+
                  Block
                  "END WHILE" ;

BreakStmt     ::= "BREAK" ;
ContinueStmt  ::= "CONTINUE" ;

FunctionDecl  ::= "FUNCTION" Identifier "(" [ ParamList ] ")" Newline+
                  Block
                  "END FUNCTION" ;

ParamList     ::= Identifier { "," Identifier } ;
ReturnStmt    ::= "RETURN" [ Expr ] ;
CallStmt      ::= "CALL" Identifier "(" [ ArgList ] ")" ;
ArgList       ::= Expr { "," Expr } ;
Block         ::= { Statement Newline+ } ;
```

## 5. Built-in Pure Functions
- `LENGTH(value)` — length of an array or string
- `ABS(n)`, `FLOOR(n)`, `CEIL(n)`, `ROUND(n)`, `SQRT(n)`
- `MIN(a, b, ...)`, `MAX(a, b, ...)`
- `TO_NUMBER(v)`, `TO_STRING(v)`
- `UPPER(s)`, `LOWER(s)`
- `PUSH(arr, value)` — appends value to array and returns new length
- `POP(arr)` — removes and returns last element of array

## 6. Execution Safety Limits
- Maximum executed AST statements: `10,000`
- Maximum iterations per loop: `2,500`
- Maximum wall-clock execution time: `1,500 ms`
- Maximum stdout size: `16,000 characters`
- Maximum call stack depth: `64`
- Maximum array length: `1,000 elements`
- Maximum queued input lines: `500`

## 7. Diagnostic Error Categories
1. **Lexical Error** — unterminated string, unknown character, malformed number.
2. **Syntax Error** — missing `END IF`/`END FOR`/`END WHILE`/`END FUNCTION`, unexpected token, malformed expression.
3. **Semantic Error** — undefined variable reference, `BREAK`/`CONTINUE` outside loop, `RETURN` outside function, duplicate function name, argument count mismatch.
4. **Runtime Error** — division/modulo by zero, type mismatch, out-of-bounds array index, non-numeric `FOR` bounds, zero `STEP` in `FOR`, negative `SQRT`.
5. **Missing Input** — `INPUT` statement executed when no remaining stdin value was provided.
6. **Execution Limit Exceeded** — infinite/excessive loop, step cap, stack overflow, output limit, or timeout.
