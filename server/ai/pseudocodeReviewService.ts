import { Type } from '@google/genai';
import { z } from 'zod';
import type { StaticAnalysisResult } from '../../src/interpreter/index.ts';
import type {
  ExecutionResultRecord,
  LogicStep,
  PseudocodeIssue,
  PseudocodeIssueCategory,
  TestCase,
} from '../../src/types/domain.ts';
import { newId } from '../store.ts';
import { AiServiceError, generateStructuredJson } from './geminiClient.ts';

const AiCodeIssueSchema = z.object({
  category: z.enum([
    'Logical Error',
    'Edge Case Failure',
    'Inefficient Approach',
    'Missing Validation',
    'Syntax Error',
    'Semantic Error',
    'Runtime Error',
  ]),
  severity: z.enum(['critical', 'major', 'minor', 'suggestion']),
  isConfirmedError: z.boolean(),
  line: z.number().int().min(1).nullable(),
  description: z.string().min(4).max(400),
  whyProblem: z.string().min(4).max(500),
  expectedBehavior: z.string().min(2).max(400),
  actualBehavior: z.string().min(2).max(400),
});

const AiPseudocodeReviewSchema = z.object({
  summary: z.string().min(4).max(700),
  strengths: z.array(z.string().min(2).max(240)).max(6),
  issues: z.array(AiCodeIssueSchema).max(12),
});

const PSEUDOCODE_REVIEW_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: 'Concise overall educational assessment (2-3 sentences).' },
    strengths: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Specific things the learner wrote well.',
    },
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: [
              'Logical Error',
              'Edge Case Failure',
              'Inefficient Approach',
              'Missing Validation',
              'Syntax Error',
              'Semantic Error',
              'Runtime Error',
            ],
          },
          severity: { type: Type.STRING, enum: ['critical', 'major', 'minor', 'suggestion'] },
          isConfirmedError: {
            type: Type.BOOLEAN,
            description: 'True only when backed by clear evidence; false for possible improvements/warnings.',
          },
          line: {
            type: Type.INTEGER,
            nullable: true,
            description: '1-based line number where the issue occurs, or null if structural.',
          },
          description: { type: Type.STRING, description: 'Clear statement of the issue without giving away fixed code.' },
          whyProblem: { type: Type.STRING, description: 'Why this matters for correctness or edge cases.' },
          expectedBehavior: { type: Type.STRING, description: 'What the program should achieve.' },
          actualBehavior: { type: Type.STRING, description: 'What the current code actually does.' },
        },
        required: [
          'category',
          'severity',
          'isConfirmedError',
          'line',
          'description',
          'whyProblem',
          'expectedBehavior',
          'actualBehavior',
        ],
      },
    },
  },
  required: ['summary', 'strengths', 'issues'],
};

function mapDiagnosticToIssue(
  diag: { category: string; severity: string; message: string; line: number; column: number; hint?: string },
): PseudocodeIssue {
  let category: PseudocodeIssueCategory = 'Syntax Error';
  if (diag.category === 'semantic') category = 'Semantic Error';
  else if (diag.category === 'runtime' || diag.category === 'missing_input' || diag.category === 'limit_exceeded') {
    category = 'Runtime Error';
  }
  return {
    id: newId('pci'),
    source: 'deterministic',
    category,
    severity: diag.severity === 'warning' ? 'minor' : 'critical',
    isConfirmedError: diag.severity === 'error',
    line: diag.line,
    column: diag.column,
    description: diag.message,
    whyProblem:
      category === 'Syntax Error'
        ? 'The parser cannot build a valid AST until this syntax rule is satisfied.'
        : category === 'Semantic Error'
          ? 'This static semantic issue may cause incorrect behavior or prevent safe execution.'
          : 'The deterministic interpreter stopped when evaluating this instruction.',
    expectedBehavior: diag.hint ?? 'Statement conforms to the LogicLab pseudocode specification.',
    actualBehavior: diag.message,
    resolved: false,
    resolvedAt: null,
  };
}

/**
 * Dedicated Service #1 — Pseudocode Review Service.
 * Combines deterministic parser/semantic/runtime diagnostics with independent Gemini
 * logical analysis. Never rewrites the user's code or treats AI feedback as proof of execution.
 */
export async function runPseudocodeReview(input: {
  projectName: string;
  problemStatement: string;
  code: string;
  analysis: StaticAnalysisResult;
  lastExecution: ExecutionResultRecord | null;
  testCases: TestCase[];
  approvedSteps: LogicStep[];
}): Promise<{
  summary: string;
  strengths: string[];
  deterministicErrorCount: number;
  aiIssueCount: number;
  issues: PseudocodeIssue[];
}> {
  const deterministicIssues: PseudocodeIssue[] = [];

  for (const d of input.analysis.allDiagnostics) {
    deterministicIssues.push(mapDiagnosticToIssue(d));
  }

  if (input.lastExecution && input.lastExecution.status !== 'success') {
    for (const err of input.lastExecution.errors) {
      const alreadyReported = deterministicIssues.some(
        (existing) => existing.line === err.line && existing.description === err.message,
      );
      if (!alreadyReported) {
        deterministicIssues.push(mapDiagnosticToIssue(err));
      }
    }
  }

  const numberedCode = input.code
    .split('\n')
    .map((line, i) => `${String(i + 1).padStart(3, ' ')} | ${line}`)
    .join('\n');

  const testSummary =
    input.testCases.length === 0
      ? 'No custom test cases defined yet.'
      : input.testCases
          .map(
            (tc) =>
              `- ${tc.name} [${tc.lastStatus}]: inputs=${JSON.stringify(tc.inputs)}, expected=${JSON.stringify(
                tc.expectedOutput,
              )}, actual=${JSON.stringify(tc.lastActualOutput)}${tc.lastError ? `, error=${tc.lastError}` : ''}`,
          )
          .join('\n');

  const planContext =
    input.approvedSteps.length === 0
      ? 'No structured logic steps recorded.'
      : input.approvedSteps
          .map((s) => `${s.order}. [${s.stepType}] ${s.title}: ${s.explanation}`)
          .join('\n');

  const detContext =
    deterministicIssues.length === 0
      ? 'Zero lexer/parser/semantic/runtime errors reported.'
      : deterministicIssues
          .map((i) => `- Line ${i.line ?? '?'}: [${i.category}] ${i.description}`)
          .join('\n');

  const systemInstruction = `You are the LogicLab Pseudocode Review Assistant. Your role is strictly educational problem-solving mentorship.
Rules:
1. NEVER provide a complete rewritten solution or corrected pseudocode snippet inside issue descriptions.
2. Focus on Logical Errors, Edge Case Failures, Missing Validation, and Inefficient Approaches. Do NOT duplicate syntax or semantic errors already reported by the deterministic analyzer.
3. Distinguish confirmed errors (isConfirmedError: true, backed by test failure or unambiguous logic contradiction) from possible improvements (isConfirmedError: false).
4. Do NOT invent errors when the code accurately solves the problem statement. Returning an empty issues array is encouraged when logic is sound.
5. Never treat your review as proof of execution; remind the learner to verify changes with test cases when appropriate.
6. Reference exact 1-based line numbers from the numbered pseudocode.`;

  const prompt = `Project: ${input.projectName}
Problem Statement:
${input.problemStatement || 'Not explicitly provided.'}

Reference Logic Plan Steps:
${planContext}

Numbered Pseudocode:
${numberedCode}

Deterministic Analyzer / Last Execution Findings (DO NOT DUPLICATE):
${detContext}

Test Case Results:
${testSummary}

Analyze the pseudocode for logical correctness, edge cases, missing input validation, and efficiency. Return strict JSON matching the schema.`;

  const rawJson = await generateStructuredJson({
    systemInstruction,
    contents: prompt,
    responseSchema: PSEUDOCODE_REVIEW_SCHEMA,
  });

  const parsed = AiPseudocodeReviewSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new AiServiceError('AI pseudocode review response failed schema validation.', 502);
  }

  const aiIssues: PseudocodeIssue[] = parsed.data.issues
    .filter((issue) => {
      // Avoid repeating deterministic syntax issues on the same line
      if (issue.category === 'Syntax Error' && deterministicIssues.some((d) => d.line === issue.line)) {
        return false;
      }
      return true;
    })
    .map((issue) => ({
      id: newId('pci'),
      source: 'ai',
      category: issue.category,
      severity: issue.severity,
      isConfirmedError: issue.isConfirmedError,
      line: issue.line,
      column: null,
      description: issue.description,
      whyProblem: issue.whyProblem,
      expectedBehavior: issue.expectedBehavior,
      actualBehavior: issue.actualBehavior,
      resolved: false,
      resolvedAt: null,
    }));

  return {
    summary: parsed.data.summary,
    strengths: parsed.data.strengths,
    deterministicErrorCount: deterministicIssues.length,
    aiIssueCount: aiIssues.length,
    issues: [...deterministicIssues, ...aiIssues],
  };
}
