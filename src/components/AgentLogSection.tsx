import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PauseCircle,
  XCircle,
} from 'lucide-react';
import type { AgentLogStep, ApprovalStatus } from '../shared/types.ts';

interface AgentLogSectionProps {
  steps: AgentLogStep[];
  visibleStepCount: number;
  approvalStatus: ApprovalStatus;
  engineMode: 'vertex-ai-enterprise' | 'deterministic-fallback';
  engineNote: string;
}

export function AgentLogSection({
  steps,
  visibleStepCount,
  approvalStatus,
  engineMode,
  engineNote,
}: AgentLogSectionProps) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    'dataset-segmentation': true,
    'strategy-comparison': true,
    'guardrail-enforcement': true,
    'executive-synthesis': true,
    'human-in-the-loop-gate': true,
  });

  const toggleStep = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getStepVisualStatus = (step: AgentLogStep) => {
    if (step.id === 'human-in-the-loop-gate') {
      if (approvalStatus === 'APPROVED') {
        return {
          label: 'Approved & Launched',
          colorClass: 'text-emerald-700',
          Icon: CheckCircle2,
        };
      }
      if (approvalStatus === 'REJECTED') {
        return {
          label: 'Rejected — Halted',
          colorClass: 'text-red-700',
          Icon: XCircle,
        };
      }
      return {
        label: 'Paused — Human Approval Required',
        colorClass: 'text-amber-700',
        Icon: PauseCircle,
      };
    }
    return {
      label: 'Completed',
      colorClass: 'text-emerald-700',
      Icon: CheckCircle2,
    };
  };

  return (
    <section aria-labelledby="agent-log-heading" className="bg-white border border-slate-200 rounded-xl">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 id="agent-log-heading" className="text-base font-semibold text-slate-900">
            Multi-Step Agent Execution Log
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Transparent step-by-step reasoning across linked datasets, PKR margin math, and merchant guardrails.
          </p>
        </div>
        <div className="text-xs text-slate-500 flex items-center gap-2">
          <span>
            Reasoning Engine:{' '}
            <strong className="font-medium text-slate-800">
              {engineMode === 'vertex-ai-enterprise'
                ? 'Vertex AI Enterprise'
                : 'Deterministic Fallback'}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {Math.min(visibleStepCount, steps.length)}/{steps.length} steps
          </span>
        </div>
      </div>

      <div className="divide-y divide-slate-200">
        {steps.map((step, idx) => {
          const isRevealed = idx < visibleStepCount;
          if (!isRevealed) {
            return (
              <div key={step.id} className="px-6 py-4 bg-slate-50/60">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      0{step.stepNumber}.
                    </span>
                    <span className="text-sm font-medium text-slate-400">{step.title}</span>
                  </div>
                  <span className="text-xs text-slate-400">Queued...</span>
                </div>
              </div>
            );
          }

          const expanded = !!expandedIds[step.id];
          const { label, colorClass, Icon } = getStepVisualStatus(step);

          return (
            <div key={step.id} className="px-6 py-4 transition-opacity duration-200">
              <div className="flex items-start justify-between gap-4">
                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  className="text-left flex-1 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                      0{step.stepNumber}.
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 group-hover:text-emerald-800 transition-colors">
                      {step.title}
                    </h3>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${colorClass}`}>
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed max-w-4xl">
                    {step.reason}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => toggleStep(step.id)}
                  aria-expanded={expanded}
                  aria-label={expanded ? `Collapse step ${step.stepNumber}` : `Expand step ${step.stepNumber}`}
                  className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors shrink-0"
                >
                  {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {expanded && (
                <div className="mt-3.5 pl-7 space-y-3">
                  {step.metrics && step.metrics.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5 px-3.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                      {step.metrics.map((m) => (
                        <div key={m.label} className="flex items-baseline gap-2 text-xs">
                          <span className="text-slate-500">{m.label}:</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {m.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                    {step.details.map((detail, dIdx) => (
                      <li key={dIdx} className="leading-relaxed">
                        {detail}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 rounded-b-xl text-xs text-slate-500">
        {engineNote}
      </div>
    </section>
  );
}
