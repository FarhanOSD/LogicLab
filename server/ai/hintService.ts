import { Type } from '@google/genai';
import { z } from 'zod';
import type {
  HintHistoryEntry,
  HintLevel,
  LogicIssue,
  LogicStep,
  PseudocodeIssue,
} from '../../src/types/domain.ts';
import { AiServiceError, generateStructuredJson } from './geminiClient.ts';

const HintPayloadSchema = z.object({
  title: z.string().min(3).max(120),
  content: z.string().min(10).max(900),
  guidingQuestion: z.string().min(4).max(260),
});

const HINT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Short label summarizing the focus of this hint level.' },
    content: {
      type: Type.STRING,
      description: 'Progressive educational hint strictly calibrated to the requested level.',
    },
    guidingQuestion: {
      type: Type.STRING,
      description: 'A reflective question helping the learner verify their own fix.',
    },
  },
  required: ['title', 'content', 'guidingQuestion'],
};

const CODE_LEVEL_SPECS: Record<HintLevel, { label: string; instruction: string }> = {
  1: {
    label: 'Level 1 · Gentle conceptual direction',
    instruction:
      'Give a subtle conceptual nudge pointing the learner toward what aspect of their program to inspect. Do NOT name the exact line fix or show code.',
  },
  2: {
    label: 'Level 2 · More specific guidance',
    instruction:
      'Narrow focus to the specific condition, operator, variable lifecycle, or branch involved. Still do NOT output replacement pseudocode.',
  },
  3: {
    label: 'Level 3 · Underlying concept explanation',
    instruction:
      'Explain the underlying programming principle clearly (e.g., inclusive vs exclusive boundary, division-by-zero guard, off-by-one iteration) and trace a small illustrative example unrelated to pasting their full solution.',
  },
  4: {
    label: 'Level 4 · Strong guided correction',
    instruction:
      'Provide strong step-by-step verbal guidance explaining exactly what change to make and where, so the learner can author the fix themselves. Do NOT paste a full replacement program.',
  },
};

const LOGIC_LEVEL_SPECS: Record<HintLevel, { label: string; instruction: string }> = {
  1: {
    label: 'Level 1 · Guiding question',
    instruction:
      'Pose a gentle, thought-provoking question exposing the gap in reasoning without revealing the missing step.',
  },
  2: {
    label: 'Level 2 · Relevant concept',
    instruction:
      'Explain the relevant algorithmic thinking concept (e.g., precondition validation, loop invariants, base cases, dependency ordering).',
  },
  3: {
    label: 'Level 3 · Pinpoint reasoning gap',
    instruction:
      'Point directly toward the missing, out-of-order, or contradictory reasoning in their plan and what scenario breaks it.',
  },
  4: {
    label: 'Level 4 · Detailed conceptual blueprint',
    instruction:
      'Provide a thorough conceptual explanation of how to restructure or supplement that specific part of the plan while leaving the final wording and authorship to the learner.',
  },
};

/** Dedicated Service #3 — Progressive Pseudocode Hint Generator (isolated per issue). */
export async function generatePseudocodeHint(input: {
  problemStatement: string;
  code: string;
  issue: PseudocodeIssue;
  level: HintLevel;
  previousHints: HintHistoryEntry[];
}): Promise<{ levelLabel: string; title: string; content: string; guidingQuestion: string }> {
  const spec = CODE_LEVEL_SPECS[input.level];
  const prevText =
    input.previousHints.length === 0
      ? 'None yet.'
      : input.previousHints.map((h) => `Level ${h.level}: ${h.content}`).join('\n');

  const systemInstruction = `You are the LogicLab Progressive Pseudocode Hint Coach.
Stay strictly inside the requested hint level (${spec.label}): ${spec.instruction}
Never automatically rewrite the user's full pseudocode. Build progressively on earlier hints without repeating them verbatim.`;

  const prompt = `Problem Statement: ${input.problemStatement || 'Not provided.'}

Issue to hint on ONLY:
- Category: ${input.issue.category} (${input.issue.severity})
- Line: ${input.issue.line ?? 'General'}
- Description: ${input.issue.description}
- Why it is a problem: ${input.issue.whyProblem}
- Expected: ${input.issue.expectedBehavior}
- Actual: ${input.issue.actualBehavior}

Earlier hints already viewed by the learner for this issue:
${prevText}

Current Pseudocode:
${input.code}

Generate Hint Level ${input.level} as strict JSON.`;

  const raw = await generateStructuredJson({
    systemInstruction,
    contents: prompt,
    responseSchema: HINT_SCHEMA,
  });
  const parsed = HintPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AiServiceError('AI pseudocode hint response failed schema validation.', 502);
  }
  return { levelLabel: spec.label, ...parsed.data };
}

/** Dedicated Service #4 — Progressive Logic Hint Generator (isolated per logic issue). */
export async function generateLogicHint(input: {
  problemStatement: string;
  steps: LogicStep[];
  freeFormText: string;
  issue: LogicIssue;
  level: HintLevel;
  previousHints: HintHistoryEntry[];
}): Promise<{ levelLabel: string; title: string; content: string; guidingQuestion: string }> {
  const spec = LOGIC_LEVEL_SPECS[input.level];
  const prevText =
    input.previousHints.length === 0
      ? 'None yet.'
      : input.previousHints.map((h) => `Level ${h.level}: ${h.content}`).join('\n');

  const stepsText = input.steps
    .map((s) => `${s.order}. [${s.stepType}] ${s.title} — ${s.explanation}`)
    .join('\n');

  const systemInstruction = `You are the LogicLab Progressive Logic-Building Coach.
Stay strictly inside the requested hint level (${spec.label}): ${spec.instruction}
Do NOT write pseudocode or rewrite the learner's entire logic plan. Help them strengthen their reasoning independently.`;

  const prompt = `Problem Statement: ${input.problemStatement || 'Not provided.'}

Logic Issue to hint on ONLY:
- Related Step: ${input.issue.relatedStepOrder ? `Step ${input.issue.relatedStepOrder} (${input.issue.relatedStepTitle})` : input.issue.relatedStepTitle}
- Category: ${input.issue.category} (${input.issue.severity})
- Explanation: ${input.issue.explanation}
- Why reasoning may be incorrect: ${input.issue.whyIncorrect}
- Consequences: ${input.issue.consequences}

Earlier logic hints already viewed for this issue:
${prevText}

Current Plan Steps:
${stepsText || '(None)'}

Free-form notes:
${input.freeFormText || '(None)'}

Generate Logic Hint Level ${input.level} as strict JSON.`;

  const raw = await generateStructuredJson({
    systemInstruction,
    contents: prompt,
    responseSchema: HINT_SCHEMA,
  });
  const parsed = HintPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AiServiceError('AI logic hint response failed schema validation.', 502);
  }
  return { levelLabel: spec.label, ...parsed.data };
}
