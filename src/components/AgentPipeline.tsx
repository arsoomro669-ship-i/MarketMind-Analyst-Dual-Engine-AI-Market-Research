import React, { useState } from 'react';
import { Check, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { AgentStep } from '../types/index';

interface AgentPipelineProps {
  steps: AgentStep[];
  isComplete: boolean;
  totalTimeMs?: number;
}

export const AgentPipeline: React.FC<AgentPipelineProps> = ({
  steps,
  isComplete,
  totalTimeMs
}) => {
  const [showDetails, setShowDetails] = useState(false);

  const completedCount = steps.filter((s) => s.status === 'COMPLETED').length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-100">
          Research progress
        </h2>
        <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
          {isComplete && totalTimeMs
            ? `Done in ${(totalTimeMs / 1000).toFixed(1)}s`
            : `${completedCount} of ${steps.length}`}
        </span>
      </div>

      {/* Calm, single-level step list */}
      <ol className="space-y-2" data-testid="agent-checklist">
        {steps.map((step) => {
          const isFinished = step.status === 'COMPLETED';
          const isCurrent = step.status === 'RUNNING';

          return (
            <li
              key={step.id}
              className="flex items-start gap-2.5 text-sm leading-snug"
            >
              <span
                className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-[11px] font-medium tabular-nums transition-colors duration-150 ${
                  isFinished
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : isCurrent
                    ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'bg-slate-800/80 text-slate-400'
                }`}
                aria-hidden="true"
              >
                {isFinished ? (
                  <Check className="w-3.5 h-3.5" />
                ) : isCurrent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  step.agentNumber
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-[13px] font-medium ${
                      isCurrent
                        ? 'text-[#38BDF8]'
                        : isFinished
                        ? 'text-slate-200'
                        : 'text-slate-400'
                    }`}
                  >
                    {step.name}
                  </span>
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {isFinished ? 'Completed' : isCurrent ? 'Running' : 'Pending'}
                  </span>
                </div>
                {isCurrent && (
                  <p className="text-xs text-slate-400 mt-0.5">{step.actionText}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Optional details disclosure (collapsed by default) */}
      <button
        type="button"
        onClick={() => setShowDetails(!showDetails)}
        aria-expanded={showDetails}
        className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer pt-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
      >
        <span>{showDetails ? 'Hide step details' : 'Show step details'}</span>
        {showDetails ? (
          <ChevronUp className="w-3.5 h-3.5" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5" />
        )}
      </button>

      {showDetails && (
        <div className="pt-2 border-t border-slate-800/80 space-y-2 text-xs text-slate-400">
          {steps.map((step) => (
            <div key={`${step.id}-detail`}>
              <span className="font-medium text-slate-300">
                {step.agentNumber}. {step.name}:
              </span>{' '}
              <span>{step.actionText}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
