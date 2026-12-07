import { STEP_TYPE_LABELS } from '../../lib/format';
import type { LogicStep } from '../../types/domain';

interface LogicFlowCanvasProps {
  steps: Array<Omit<LogicStep, 'projectId' | 'planId' | 'ownerId'>>;
  selectedStepId: string | null;
  onSelectStep: (stepId: string) => void;
}

const NODE_WIDTH = 340;
const NODE_HEIGHT = 74;
const ROW_GAP = 36;
const PAD_X = 70;
const PAD_Y = 28;

/**
 * Real SVG flowchart generated directly from the learner's saved logic steps
 * and explicit dependency references (no decorative filler).
 */
export function LogicFlowCanvas({
  steps,
  selectedStepId,
  onSelectStep,
}: LogicFlowCanvasProps) {
  if (steps.length === 0) {
    return (
      <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-[#263042] rounded-xl">
        Add structured steps to visualize their execution order and dependencies.
      </div>
    );
  }

  const indexMap = new Map(steps.map((s, idx) => [s.id, idx]));
  const totalHeight = PAD_Y * 2 + steps.length * NODE_HEIGHT + Math.max(0, steps.length - 1) * ROW_GAP;
  const totalWidth = PAD_X * 2 + NODE_WIDTH + 90;

  const nodeY = (idx: number) => PAD_Y + idx * (NODE_HEIGHT + ROW_GAP);

  // Collect explicit non-adjacent dependency arcs so they route cleanly on the right rail
  const depArcs: Array<{ from: number; to: number; lane: number }> = [];
  let laneCounter = 0;
  steps.forEach((step, toIdx) => {
    step.dependencies.forEach((depId) => {
      const fromIdx = indexMap.get(depId);
      if (fromIdx === undefined || fromIdx === toIdx - 1) return;
      depArcs.push({ from: fromIdx, to: toIdx, lane: laneCounter % 4 });
      laneCounter += 1;
    });
  });

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#222B3B] bg-white dark:bg-[#0E131B] overflow-x-auto p-4">
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-3 px-1">
        <span>Flow derived live from {steps.length} step{steps.length === 1 ? '' : 's'}</span>
        <span>Solid line: sequence · Dashed arc: explicit dependency</span>
      </div>
      <svg
        width="100%"
        viewBox={`0 0 ${totalWidth} ${totalHeight}`}
        className="max-w-[600px] mx-auto block"
        role="img"
        aria-label="Visual flowchart of structured logic steps"
      >
        <defs>
          <marker
            id="arrow-seq"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,1 L6,4 L0,7 Z" className="fill-slate-400 dark:fill-slate-500" />
          </marker>
          <marker
            id="arrow-dep"
            markerWidth="8"
            markerHeight="8"
            refX="6"
            refY="4"
            orient="auto"
          >
            <path d="M0,1 L6,4 L0,7 Z" className="fill-blue-500" />
          </marker>
        </defs>

        {/* Sequential connectors */}
        {steps.slice(0, -1).map((step, idx) => {
          const x = PAD_X + NODE_WIDTH / 2;
          const y1 = nodeY(idx) + NODE_HEIGHT;
          const y2 = nodeY(idx + 1) - 3;
          return (
            <line
              key={`seq-${step.id}`}
              x1={x}
              y1={y1}
              x2={x}
              y2={y2}
              strokeWidth="1.5"
              markerEnd="url(#arrow-seq)"
              className="stroke-slate-300 dark:stroke-slate-600"
            />
          );
        })}

        {/* Non-adjacent dependency arcs */}
        {depArcs.map((arc, i) => {
          const xStart = PAD_X + NODE_WIDTH;
          const yStart = nodeY(arc.from) + NODE_HEIGHT / 2;
          const yEnd = nodeY(arc.to) + NODE_HEIGHT / 2;
          const railX = xStart + 26 + arc.lane * 18;
          const d = `M ${xStart} ${yStart} H ${railX} V ${yEnd} H ${xStart + 4}`;
          return (
            <path
              key={`dep-${i}`}
              d={d}
              fill="none"
              strokeWidth="1.4"
              strokeDasharray="4 3"
              markerEnd="url(#arrow-dep)"
              className="stroke-blue-500/80"
            />
          );
        })}

        {/* Step nodes */}
        {steps.map((step, idx) => {
          const y = nodeY(idx);
          const isSelected = step.id === selectedStepId;
          const isBranch = step.stepType === 'decision' || step.stepType === 'loop';
          const rx = step.stepType === 'input' || step.stepType === 'output' ? 18 : isBranch ? 4 : 10;

          return (
            <g
              key={step.id}
              onClick={() => onSelectStep(step.id)}
              className="cursor-pointer group"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectStep(step.id);
                }
              }}
            >
              <rect
                x={PAD_X}
                y={y}
                width={NODE_WIDTH}
                height={NODE_HEIGHT}
                rx={rx}
                strokeWidth={isSelected ? 2 : 1.2}
                className={
                  isSelected
                    ? 'fill-blue-50 dark:fill-blue-950/40 stroke-blue-600 dark:stroke-blue-400'
                    : 'fill-slate-50 dark:fill-[#141A25] stroke-slate-300 dark:stroke-[#2A3548] group-hover:stroke-blue-500'
                }
              />

              {/* Loop indicator subtle return arrow on left */}
              {step.stepType === 'loop' && (
                <path
                  d={`M ${PAD_X} ${y + NODE_HEIGHT - 16} H ${PAD_X - 24} V ${y + 16} H ${PAD_X - 4}`}
                  fill="none"
                  strokeWidth="1.4"
                  markerEnd="url(#arrow-dep)"
                  className="stroke-amber-500/80"
                />
              )}

              <text
                x={PAD_X + 16}
                y={y + 24}
                className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
              >
                {`${String(idx + 1).padStart(2, '0')} · ${STEP_TYPE_LABELS[step.stepType]}${
                  step.completed ? ' · Done' : ''
                }`}
              </text>

              <text
                x={PAD_X + 16}
                y={y + 44}
                className="fill-slate-900 dark:fill-slate-100 text-[12.5px] font-semibold"
              >
                {(step.title || `Step ${idx + 1}`).length > 38
                  ? `${(step.title || `Step ${idx + 1}`).slice(0, 37)}…`
                  : step.title || `Step ${idx + 1}`}
              </text>

              <text
                x={PAD_X + 16}
                y={y + 61}
                className="fill-slate-500 dark:fill-slate-400 text-[10.5px]"
              >
                {step.condition
                  ? `If/While: ${step.condition.slice(0, 42)}`
                  : step.expectedOutput
                    ? `Outcome: ${step.expectedOutput.slice(0, 42)}`
                    : (step.explanation || 'Click to edit step details').slice(0, 46)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
