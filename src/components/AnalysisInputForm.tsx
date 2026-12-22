import React, { useMemo } from 'react';
import { ArrowRight, Loader2, Database, Globe } from 'lucide-react';
import { determineEngineGate, PAKISTANI_KEYWORDS } from '../utils/engineRouting';
import { EngineGate } from '../types/index';

interface AnalysisInputFormProps {
  prompt: string;
  onPromptChange: (newPrompt: string) => void;
  onSubmit: () => void;
  isAnalyzing: boolean;
}

export const AnalysisInputForm: React.FC<AnalysisInputFormProps> = ({
  prompt,
  onPromptChange,
  onSubmit,
  isAnalyzing
}) => {
  const detectedGate: EngineGate = useMemo(() => determineEngineGate(prompt), [prompt]);

  const matchedKeywords = useMemo(() => {
    if (!prompt.trim()) return [];
    const normalized = prompt.toLowerCase();
    return PAKISTANI_KEYWORDS.filter((kw) => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      return regex.test(normalized);
    }).slice(0, 3);
  }, [prompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (prompt.trim() && !isAnalyzing) {
      onSubmit();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (prompt.trim() && !isAnalyzing) {
        onSubmit();
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="prompt-input" className="font-display text-sm font-semibold text-slate-100">
          Your business idea
        </label>
        {prompt.trim().length > 0 && (
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => onPromptChange('')}
            className="text-xs text-slate-400 hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
          >
            Clear
          </button>
        )}
      </div>

      <textarea
        id="prompt-input"
        value={prompt}
        onChange={(e) => onPromptChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={isAnalyzing}
        rows={5}
        placeholder="Describe a business idea, market, or problem you want to research..."
        className="w-full bg-[#0B0F19] border border-slate-800 focus:border-[#38BDF8] focus:ring-1 focus:ring-[#38BDF8] rounded-xl p-3.5 text-sm text-slate-100 placeholder:text-slate-500 resize-y leading-relaxed outline-none transition-colors duration-150 disabled:opacity-60"
      />

      {/* Quiet, unboxed mode summary */}
      <div className="flex items-start justify-between gap-3 text-xs text-slate-400">
        {detectedGate === 'GATE_A_PAKISTAN' ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-400">
            <Database className="w-3.5 h-3.5 shrink-0" />
            <span>
              Pakistan dataset · Instant
              {matchedKeywords.length > 0 ? ` (${matchedKeywords.join(', ')})` : ''}
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-sky-400">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>Global AI · Live research</span>
          </span>
        )}
        <span className="hidden sm:inline text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
          Ctrl + Enter
        </span>
      </div>

      <button
        type="submit"
        disabled={!prompt.trim() || isAnalyzing}
        data-testid="btn-run-analysis"
        className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#38BDF8] hover:bg-sky-300 disabled:bg-slate-800 disabled:text-slate-500 text-[#0B0F19] text-sm font-semibold transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111625]"
      >
        {isAnalyzing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>Analyzing market...</span>
          </>
        ) : (
          <>
            <span>Run Multi-Agent Analysis</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </>
        )}
      </button>
    </form>
  );
};
