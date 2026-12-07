import { Type } from '@google/genai';
import { z } from 'zod';
import type { LogicCheckItem, LogicIssue, LogicReview, LogicStep } from '../../src/types/domain.ts';
import { newId } from '../store.ts';
import { AiServiceError, generateStructuredJson } from './geminiClient.ts';

const LogicIssueSchema = z.object({
  relatedStepOrder: z.number().int().min(1).nullable(),
  relatedStepTitle: z.string().max(160),
  category: z.enum([
    'Problem Understanding',
    'Missing Input',
    'Missing Output',
    'Incorrect Logic',
    'Incorrect Order',
    'Missing Step',
    'Incomplete Condition',
    'Loop Termination',
    'Edge Case',
    'Contradictory Assumption',
    'Unnecessary Step',
    'Dependency Issue',
  ]),
  severity: z.enum(['critical', 'major', 'minor', 'suggestion']),
  isConfirmedError: z.boolean(),
  explanation: z.string().min(4).max(450),
  whyIncorrect: z.string().min(4).max(450),
  consequences: z.string().min(4).max(400),
  recommendedFocus: z.string().min(4).max(400),
});

const LogicCheckSchema = z.object({
  criterion: z.string().min(2).max(120),
  status: z.enum(['pass', 'warning', 'fail']),
  note: z.string().min(2).max(260),
});

const AiLogicReviewSchema = z.object({
  summary: z.string().min(4).max(700),
  aiRecommendation: z.enum(['needs_improvement', 'ready_for_user_approval']),
  strengths: z.array(z.string().min(2).max(240)).max(6),
  checks: z.array(LogicCheckSchema).min(6).max(12),
  issues: z.array(LogicIssueSchema).max(14),
  resolvedFromPrevious: z.array(z.string().max(240)).max(12),
  remainingFromPrevious: z.array(z.string().max(240)).max(12),
});

const LOGIC_REVIEW_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING, description: 'Overall assessment of the problem-solving plan (2-3 sentences).' },
    aiRecommendation: {
      type: Type.STRING,
      enum: ['needs_improvement', 'ready_for_user_approval'],
      description: 'AI recommendation ONLY — never auto-approves on behalf of the user.',
    },
    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
    checks: {
      type: Type.ARRAY,
      description: 'Exactly the 12 mandatory logic criteria evaluated with pass/warning/fail.',
      items: {
        type: Type.OBJECT,
        properties: {
          criterion: { type: Type.STRING },
          status: { type: Type.STRING, enum: ['pass', 'warning', 'fail'] },
          note: { type: Type.STRING },
        },
        required: ['criterion', 'status', 'note'],
      },
    },
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          relatedStepOrder: { type: Type.INTEGER, nullable: true },
          relatedStepTitle: { type: Type.STRING },
          category: {
            type: Type.STRING,
            enum: [
              'Problem Understanding',
              'Missing Input',
              'Missing Output',
              'Incorrect Logic',
              'Incorrect Order',
              'Missing Step',
              'Incomplete Condition',
              'Loop Termination',
              'Edge Case',
              'Contradictory Assumption',
              'Unnecessary Step',
              'Dependency Issue',
            ],
          },
          severity: { type: Type.STRING, enum: ['critical', 'major', 'minor', 'suggestion'] },
          isConfirmedError: { type: Type.BOOLEAN },
          explanation: { type: Type.STRING },
          whyIncorrect: { type: Type.STRING },
          consequences: { type: Type.STRING },
          recommendedFocus: { type: Type.STRING },
        },
        required: [
          'relatedStepOrder',
          'relatedStepTitle',
          'category',
          'severity',
          'isConfirmedError',
          'explanation',
          'whyIncorrect',
          'consequences',
          'recommendedFocus',
        ],
      },
    },
    resolvedFromPrevious: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Short descriptions of issues from the previous review that are now resolved.',
    },
    remainingFromPrevious: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Short descriptions of previous issues that still remain unresolved.',
    },
  },
  required: [
    'summary',
    'aiRecommendation',
    'strengths',
    'checks',
    'issues',
    'resolvedFromPrevious',
    'remainingFromPrevious',
  ],
};

/**
 * Dedicated Service #2 — Logic Review Service (completely independent of Pseudocode Review).
 * Evaluates all 12 reasoning checks and compares against previous review version.
 */
export async function runLogicReview(input: {
  projectName: string;
  problemStatement: string;
  description: string;
  steps: LogicStep[];
  freeFormText: string;
  previousReview: LogicReview | null;
}): Promise<{
  summary: string;
  aiRecommendation: 'needs_improvement' | 'ready_for_user_approval';
  strengths: string[];
  checks: LogicCheckItem[];
  issues: LogicIssue[];
  resolvedFromPrevious: string[];
  remainingFromPrevious: string[];
}> {
  const stepMap = new Map(input.steps.map((s) => [s.id, s]));

  const formattedSteps =
    input.steps.length === 0
      ? '(No structured steps created yet.)'
      : input.steps
          .map((s) => {
            const deps = s.dependencies
              .map((id) => {
                const target = stepMap.get(id);
                return target ? `Step ${target.order} (${target.title})` : id;
              })
              .join(', ');
            return `Step ${s.order} [${s.stepType.toUpperCase()}]: ${s.title}
  Explanation: ${s.explanation || 'None'}
  Condition: ${s.condition || 'None'}
  Inputs required: ${s.inputReq || 'None'}
  Expected outcome: ${s.expectedOutput || 'None'}
  Dependencies: ${deps || 'None'}
  Connected note: ${s.linkedNote || 'None'}`;
          })
          .join('\n\n');

  const prevContext = input.previousReview
    ? `Previous Review (v${input.previousReview.reviewVersion}) Issues:\n${input.previousReview.issues
        .map((i) => `- [${i.category}] (${i.resolved ? 'marked resolved by user' : 'open'}): ${i.explanation}`)
        .join('\n')}`
    : 'No previous review exists (leave resolvedFromPrevious and remainingFromPrevious empty).';

  const systemInstruction = `You are the LogicLab Independent Logic Plan Reviewer.
Your mission is to examine the learner's pre-code problem-solving plan and evaluate algorithmic reasoning BEFORE they write pseudocode.
Mandatory rules:
1. Evaluate ALL 12 required criteria in the "checks" array:
   (1) Problem understanding, (2) Necessary inputs identified, (3) Expected outputs defined,
   (4) Logical correctness of steps, (5) Step ordering, (6) Essential steps completeness,
   (7) Condition completeness, (8) Loop termination, (9) Edge case handling,
   (10) Absence of contradictory assumptions, (11) No unnecessary steps, (12) Dependency handling.
2. NEVER rewrite the user's entire plan or emit full pseudocode solutions.
3. Only recommend "ready_for_user_approval" when there are NO critical or major logical gaps and sufficient evidence of a complete, sound plan. Otherwise recommend "needs_improvement".
4. Do NOT invent flaws if a plan is genuinely complete and well-reasoned.
5. When a previous review is provided, accurately classify prior issues into resolvedFromPrevious and remainingFromPrevious.`;

  const prompt = `Project: ${input.projectName}
Description: ${input.description || 'None'}
Problem Statement:
${input.problemStatement || 'Not specified.'}

Structured Logic Steps (${input.steps.length} total):
${formattedSteps}

Free-Form Reasoning Notes:
${input.freeFormText || '(Empty)'}

${prevContext}

Return strict JSON matching the response schema.`;

  const rawJson = await generateStructuredJson({
    systemInstruction,
    contents: prompt,
    responseSchema: LOGIC_REVIEW_SCHEMA,
  });

  const parsed = AiLogicReviewSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new AiServiceError('AI logic review response failed schema validation.', 502);
  }

  const issues: LogicIssue[] = parsed.data.issues.map((item) => ({
    id: newId('lgi'),
    relatedStepOrder: item.relatedStepOrder,
    relatedStepTitle: item.relatedStepTitle || 'General Plan',
    category: item.category,
    severity: item.severity,
    isConfirmedError: item.isConfirmedError,
    explanation: item.explanation,
    whyIncorrect: item.whyIncorrect,
    consequences: item.consequences,
    recommendedFocus: item.recommendedFocus,
    resolved: false,
    resolvedAt: null,
  }));

  // Guard: never recommend ready_for_user_approval if any critical/major issue exists or plan is empty
  const hasBlocking =
    input.steps.length === 0 ||
    issues.some((i) => i.severity === 'critical' || (i.severity === 'major' && i.isConfirmedError));
  const aiRecommendation = hasBlocking ? 'needs_improvement' : parsed.data.aiRecommendation;

  return {
    summary: parsed.data.summary,
    aiRecommendation,
    strengths: parsed.data.strengths,
    checks: parsed.data.checks,
    issues,
    resolvedFromPrevious: input.previousReview ? parsed.data.resolvedFromPrevious : [],
    remainingFromPrevious: input.previousReview ? parsed.data.remainingFromPrevious : [],
  };
}
