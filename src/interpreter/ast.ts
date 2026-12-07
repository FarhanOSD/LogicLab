import type { SourceSpan } from './tokens.ts';

export interface ProgramNode {
  kind: 'Program';
  body: StmtNode[];
}

export type StmtNode =
  | InputStmt
  | OutputStmt
  | SetStmt
  | IndexSetStmt
  | ArrayDeclStmt
  | IfStmt
  | ForStmt
  | WhileStmt
  | BreakStmt
  | ContinueStmt
  | FunctionDeclStmt
  | ReturnStmt
  | CallStmt;

export interface InputStmt {
  kind: 'InputStmt';
  name: string;
  index?: ExprNode;
  span: SourceSpan;
}

export interface OutputStmt {
  kind: 'OutputStmt';
  expressions: ExprNode[];
  span: SourceSpan;
}

export interface SetStmt {
  kind: 'SetStmt';
  name: string;
  value: ExprNode;
  span: SourceSpan;
}

export interface IndexSetStmt {
  kind: 'IndexSetStmt';
  target: string;
  index: ExprNode;
  value: ExprNode;
  span: SourceSpan;
}

export interface ArrayDeclStmt {
  kind: 'ArrayDeclStmt';
  name: string;
  size: ExprNode;
  span: SourceSpan;
}

export interface ElseIfBranch {
  condition: ExprNode;
  body: StmtNode[];
  span: SourceSpan;
}

export interface IfStmt {
  kind: 'IfStmt';
  condition: ExprNode;
  thenBody: StmtNode[];
  elseIfBranches: ElseIfBranch[];
  elseBody: StmtNode[] | null;
  span: SourceSpan;
}

export interface ForStmt {
  kind: 'ForStmt';
  variable: string;
  start: ExprNode;
  end: ExprNode;
  step: ExprNode | null;
  body: StmtNode[];
  span: SourceSpan;
}

export interface WhileStmt {
  kind: 'WhileStmt';
  condition: ExprNode;
  body: StmtNode[];
  span: SourceSpan;
}

export interface BreakStmt {
  kind: 'BreakStmt';
  span: SourceSpan;
}

export interface ContinueStmt {
  kind: 'ContinueStmt';
  span: SourceSpan;
}

export interface FunctionDeclStmt {
  kind: 'FunctionDeclStmt';
  name: string;
  params: string[];
  body: StmtNode[];
  span: SourceSpan;
}

export interface ReturnStmt {
  kind: 'ReturnStmt';
  value: ExprNode | null;
  span: SourceSpan;
}

export interface CallStmt {
  kind: 'CallStmt';
  name: string;
  args: ExprNode[];
  span: SourceSpan;
}

export type ExprNode =
  | NumberLiteral
  | StringLiteral
  | BooleanLiteral
  | ArrayLiteral
  | VarExpr
  | UnaryExpr
  | BinaryExpr
  | IndexExpr
  | CallExpr;

export interface NumberLiteral {
  kind: 'NumberLiteral';
  value: number;
  span: SourceSpan;
}

export interface StringLiteral {
  kind: 'StringLiteral';
  value: string;
  span: SourceSpan;
}

export interface BooleanLiteral {
  kind: 'BooleanLiteral';
  value: boolean;
  span: SourceSpan;
}

export interface ArrayLiteral {
  kind: 'ArrayLiteral';
  elements: ExprNode[];
  span: SourceSpan;
}

export interface VarExpr {
  kind: 'VarExpr';
  name: string;
  span: SourceSpan;
}

export interface UnaryExpr {
  kind: 'UnaryExpr';
  operator: 'NOT' | '-' | '+';
  operand: ExprNode;
  span: SourceSpan;
}

export interface BinaryExpr {
  kind: 'BinaryExpr';
  operator: 'OR' | 'AND' | '=' | '!=' | '<' | '<=' | '>' | '>=' | '+' | '-' | '*' | '/' | 'MOD';
  left: ExprNode;
  right: ExprNode;
  span: SourceSpan;
}

export interface IndexExpr {
  kind: 'IndexExpr';
  object: ExprNode;
  index: ExprNode;
  span: SourceSpan;
}

export interface CallExpr {
  kind: 'CallExpr';
  callee: string;
  args: ExprNode[];
  span: SourceSpan;
}
