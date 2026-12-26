/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { FileText } from 'lucide-react';
import { HeaderHUD } from './components/HeaderHUD';
import { QuickSandbox } from './components/QuickSandbox';
import { AnalysisInputForm } from './components/AnalysisInputForm';
import { AgentPipeline } from './components/AgentPipeline';
import { DossierCanvas, DossierSkeleton } from './components/DossierCanvas';
import {
  determineEngineGate,
  getLocalPakistanDossier,
  buildGlobalFallbackDossier,
  downloadMarkdownDossier
} from './utils/engineRouting';
import { PAKISTAN_LOGISTICS_CASE } from './data/pakistanMarketData';
import { AgentStep, MarketDossier } from './types/index';

const INITIAL_PIPELINE_STEPS: AgentStep[] = [
  {
    id: 'agent-1',
    agentNumber: 1,
    name: 'Market Scanner',
    role: 'Web Researcher',
    status: 'PENDING',
    actionText: 'Searching live web sources for TAM, CAGR, and reports...',
    logMessages: []
  },
  {
    id: 'agent-2',
    agentNumber: 2,
    name: 'Competitor Matrix',
    role: 'Competitor Analyst',
    status: 'PENDING',
    actionText: 'Mapping top 3 competitors and their weaknesses...',
    logMessages: []
  },
  {
    id: 'agent-3',
    agentNumber: 3,
    name: 'SWOT Specialist',
    role: 'Strategy Architect',
    status: 'PENDING',
    actionText: 'Finding market gaps and strategic advantages...',
    logMessages: []
  },
  {
    id: 'agent-4',
    agentNumber: 4,
    name: 'Risk Review',
    role: 'Macro & Policy Check',
    status: 'PENDING',
    actionText: 'Reviewing fuel, payment delay, and compliance risks...',
    logMessages: []
  },
  {
    id: 'agent-5',
    agentNumber: 5,
    name: 'Report Builder',
    role: 'Markdown Compiler',
    status: 'PENDING',
    actionText: 'Putting together your final exportable report...',
    logMessages: []
  }
];

export default function App() {
  const [prompt, setPrompt] = useState<string>(PAKISTAN_LOGISTICS_CASE.prompt);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(PAKISTAN_LOGISTICS_CASE.id);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [steps, setSteps] = useState<AgentStep[]>(INITIAL_PIPELINE_STEPS);
  const [dossier, setDossier] = useState<MarketDossier | null>(null);
  const [executionTime, setExecutionTime] = useState<number>(0);

  const outputRef = useRef<HTMLDivElement>(null);

  const handleSelectCase = (newPrompt: string, caseId?: string) => {
    setPrompt(newPrompt);
    setActiveCaseId(caseId || null);
  };

  const handleNavigateSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (sectionId === 'prompt-input') {
        (el as HTMLTextAreaElement).focus();
      }
    }
  };

  const runMultiAgentAnalysis = async (isInitialLoad = false) => {
    if (!prompt.trim() || isAnalyzing) return;

    setIsAnalyzing(true);
    const startTime = performance.now();

    setSteps(
      INITIAL_PIPELINE_STEPS.map((s, idx) => ({
        ...s,
        status: idx === 0 ? 'RUNNING' : 'PENDING',
        executionTimeMs: undefined
      }))
    );

    const gate = determineEngineGate(prompt);

    const executeDataFetch = async (): Promise<MarketDossier> => {
      if (gate === 'GATE_A_PAKISTAN') {
        const localData = getLocalPakistanDossier(prompt);
        return {
          ...localData,
          executionTimeMs: Math.round(performance.now() - startTime)
        };
      }

      let fallbackReason = 'Unable to reach the research server.';
      try {
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, mode: 'live_global' })
        });

        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.includes('application/json')) {
          const result = await response.json();
          if (result.dossier) {
            return {
              ...result.dossier,
              liveSearchUsed: result.dossier.liveSearchUsed ?? result.liveSearchUsed,
              searchNotice: result.searchNotice || result.dossier.searchNotice,
              notice: result.notice || result.dossier.notice
            };
          }
        } else {
          let detail = '';
          if (contentType.includes('application/json')) {
            try {
              const errBody = await response.json();
              detail = errBody?.message || errBody?.error || '';
            } catch {
              // ignore
            }
          }
          fallbackReason = detail
            ? `Server returned HTTP ${response.status}: ${detail}`
            : `Server returned HTTP ${response.status}.`;
        }
      } catch (err) {
        console.warn('Network call to /api/analyze failed, falling back to outline', err);
        fallbackReason =
          err instanceof Error ? err.message : 'Network error calling /api/analyze.';
      }

      return buildGlobalFallbackDossier(
        prompt,
        Math.round(performance.now() - startTime),
        `Live AI could not complete this request (${fallbackReason}). Showing an offline placeholder outline instead.`
      );
    };

    const dataPromise = executeDataFetch();
    const stepDuration = gate === 'GATE_A_PAKISTAN' ? 280 : 520;

    for (let i = 0; i < INITIAL_PIPELINE_STEPS.length; i++) {
      setSteps((prev) =>
        prev.map((step, idx) => {
          if (idx < i) {
            return {
              ...step,
              status: 'COMPLETED',
              executionTimeMs: Math.round(stepDuration * 0.8)
            };
          }
          if (idx === i) return { ...step, status: 'RUNNING' };
          return { ...step, status: 'PENDING' };
        })
      );
      await new Promise((r) => setTimeout(r, stepDuration));
    }

    const finalDossier = await dataPromise;
    const totalElapsed = Math.round(performance.now() - startTime);

    setSteps((prev) =>
      prev.map((step) => ({
        ...step,
        status: 'COMPLETED',
        executionTimeMs: step.executionTimeMs || Math.round(totalElapsed / 5)
      }))
    );

    finalDossier.executionTimeMs = totalElapsed;
    setExecutionTime(totalElapsed);
    setDossier(finalDossier);
    setIsAnalyzing(false);

    if (!isInitialLoad && window.innerWidth < 1024) {
      setTimeout(() => {
        outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }
  };

  useEffect(() => {
    runMultiAgentAnalysis(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div id="top" className="min-h-screen bg-[#0B0F19] text-slate-100 flex flex-col">
      <HeaderHUD
        hasDossier={Boolean(dossier)}
        onDownload={
          dossier
            ? () => downloadMarkdownDossier(dossier.rawMarkdown, dossier.title)
            : undefined
        }
        onNavigateSection={handleNavigateSection}
      />

      <main id="workspace" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        {/* Clean, approachable intro */}
        <div className="mb-8 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-50 leading-tight">
            Market research, simplified.
          </h1>
          <p className="text-[15px] text-slate-400 mt-2.5 leading-relaxed">
            Pick a ready-made Pakistan market case for instant insights, or enter any global business idea to generate a structured report.
          </p>
        </div>

        {/* Clean 2-column workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Panel: Controls & Progress */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-[#111625] border border-slate-800/90 rounded-2xl p-5 sm:p-6 divide-y divide-slate-800/80">
            <div className="pb-6">
              <QuickSandbox
                onSelectCase={handleSelectCase}
                activeCaseId={activeCaseId}
                disabled={isAnalyzing}
              />
            </div>

            <div className="py-6">
              <AnalysisInputForm
                prompt={prompt}
                onPromptChange={(newPrompt) => {
                  setPrompt(newPrompt);
                  setActiveCaseId(null);
                }}
                onSubmit={() => runMultiAgentAnalysis(false)}
                isAnalyzing={isAnalyzing}
              />
            </div>

            <div className="pt-6">
              <AgentPipeline
                steps={steps}
                isComplete={!isAnalyzing && Boolean(dossier)}
                totalTimeMs={executionTime}
              />
            </div>
          </aside>

          {/* Right Panel: Report Canvas */}
          <div ref={outputRef} className="lg:col-span-8 min-w-0 scroll-mt-24">
            {dossier ? (
              <DossierCanvas dossier={dossier} isUpdating={isAnalyzing} />
            ) : isAnalyzing ? (
              <DossierSkeleton />
            ) : (
              <div className="bg-[#111625] border border-slate-800/90 rounded-2xl p-12 text-center space-y-3">
                <FileText className="w-8 h-8 text-slate-500 mx-auto" />
                <h2 className="font-display text-lg font-semibold text-slate-200">
                  Ready when you are
                </h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  Select a sample case or enter your business idea on the left, then click Run Multi-Agent Analysis to generate your report.
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-800/80 mt-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>MarketMind Analyst</span>
          <span>Instant Pakistan market dataset and live global research</span>
        </div>
      </footer>
    </div>
  );
}
