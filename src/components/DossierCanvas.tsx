import React, { useState } from 'react';
import { Download, Copy, Check, AlertCircle, ExternalLink, FileDown, Loader2 } from 'lucide-react';
import { MarketDossier } from '../types/index';
import { downloadMarkdownDossier } from '../utils/engineRouting';
import { exportDossierToPdf } from '../utils/pdfExport';
import { MetricCards } from './MetricCards';

interface DossierCanvasProps {
  dossier: MarketDossier;
  isUpdating?: boolean;
}

const SEVERITY_STYLES: Record<string, { text: string; label: string }> = {
  CRITICAL: { text: 'text-rose-400', label: 'Critical priority' },
  HIGH: { text: 'text-amber-400', label: 'High priority' },
  MEDIUM: { text: 'text-sky-400', label: 'Medium priority' }
};

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function renderTextWithLinks(text: string): React.ReactNode {
  const urlRegex = /(https?:\/\/[^\s),;\]"']+)/g;
  const parts = text.split(urlRegex);
  if (parts.length === 1) return text;

  return parts.map((part, i) => {
    if (i % 2 === 1 && isSafeHttpUrl(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#38BDF8] hover:text-sky-300 underline decoration-sky-500/40 underline-offset-2 break-all"
        >
          {getHostname(part)}
        </a>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const DossierCanvas: React.FC<DossierCanvasProps> = ({ dossier, isUpdating }) => {
  const [activeTab, setActiveTab] = useState<'formatted' | 'matrix' | 'raw'>('formatted');
  const [copied, setCopied] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(dossier.rawMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleDownload = () => {
    downloadMarkdownDossier(dossier.rawMarkdown, dossier.title);
  };

  const handleDownloadPdf = async () => {
    if (isUpdating || isExportingPdf) return;
    setPdfError(null);
    setIsExportingPdf(true);
    try {
      await exportDossierToPdf(dossier);
    } catch (err) {
      console.error('PDF export failed', err);
      setPdfError('Could not generate the PDF in this browser. Please try again or use Export Markdown.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const verifiedSources = (dossier.verifiedSources || []).filter(
    (s) => s && typeof s.url === 'string' && isSafeHttpUrl(s.url)
  );

  const sourceLabel =
    dossier.gateUsed === 'GATE_A_PAKISTAN'
      ? 'Pakistan Market Dataset'
      : dossier.isFallback
      ? 'Offline Placeholder Outline'
      : dossier.liveSearchUsed
      ? 'Groq Live + Tavily Web Search'
      : 'Global AI (Groq Only)';

  return (
    <article
      className={`bg-[#111625] border border-slate-800/90 rounded-2xl overflow-hidden transition-opacity duration-200 ${
        isUpdating ? 'opacity-60' : 'opacity-100'
      }`}
    >
      {/* Clean toolbar: segmented tabs + actions */}
      <div className="px-5 sm:px-8 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Report view"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#0B0F19]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'formatted'}
            onClick={() => setActiveTab('formatted')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
              activeTab === 'formatted'
                ? 'bg-slate-800 text-slate-50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Report
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'matrix'}
            onClick={() => setActiveTab('matrix')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
              activeTab === 'matrix'
                ? 'bg-slate-800 text-slate-50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Comparison
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'raw'}
            onClick={() => setActiveTab('raw')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
              activeTab === 'raw'
                ? 'bg-slate-800 text-slate-50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Markdown
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            data-testid="btn-copy-markdown"
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-slate-700/80 hover:border-slate-600 hover:bg-slate-800/60 text-slate-200 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Copy</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            data-testid="btn-download-dossier"
            disabled={Boolean(isUpdating)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg border border-slate-700/80 hover:border-slate-600 hover:bg-slate-800/60 disabled:opacity-50 disabled:cursor-not-allowed text-slate-100 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <Download className="w-3.5 h-3.5 text-slate-300" />
            <span>Export Markdown</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            data-testid="btn-download-pdf"
            disabled={Boolean(isUpdating) || isExportingPdf}
            aria-busy={isExportingPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#38BDF8] hover:bg-sky-300 disabled:opacity-60 disabled:cursor-not-allowed text-[#0B0F19] text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            {isExportingPdf ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating PDF...</span>
              </>
            ) : (
              <>
                <FileDown className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline error message if PDF export fails */}
      {pdfError && (
        <div
          role="alert"
          className="px-5 sm:px-8 py-2.5 border-b border-rose-500/25 bg-rose-500/10 flex items-start gap-2.5 text-xs text-rose-200 leading-relaxed"
        >
          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
          <span>{pdfError}</span>
        </div>
      )}

      {/* Honest notice when falling back from live AI */}
      {dossier.isFallback && dossier.notice && (
        <div
          role="status"
          className="px-5 sm:px-8 py-3 border-b border-amber-500/25 bg-amber-500/10 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>{dossier.notice}</span>
        </div>
      )}

      {/* Subtle notice when live Tavily web search was unavailable or partial */}
      {!dossier.isFallback && dossier.searchNotice && (
        <div
          role="status"
          className="px-5 sm:px-8 py-2.5 border-b border-slate-800/80 bg-[#0B0F19]/60 flex items-start gap-2.5 text-xs text-slate-400 leading-relaxed"
        >
          <AlertCircle className="w-3.5 h-3.5 text-amber-400/90 shrink-0 mt-0.5" />
          <span>{dossier.searchNotice}</span>
        </div>
      )}

      {/* Report Body */}
      <div className="p-5 sm:p-8 lg:p-10">
        {activeTab === 'formatted' && (
          <div className="space-y-10">
            {/* Title & Unboxed Metadata */}
            <header className="space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
                <span
                  className={
                    dossier.gateUsed === 'GATE_A_PAKISTAN'
                      ? 'text-emerald-400 font-medium'
                      : dossier.isFallback
                      ? 'text-amber-400 font-medium'
                      : 'text-[#38BDF8] font-medium'
                  }
                >
                  {sourceLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{dossier.targetMarket}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {new Date(dossier.timestamp).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })}
                </span>
              </div>

              <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-slate-50 leading-tight">
                {dossier.title}
              </h1>

              <p className="text-[15px] text-slate-300 leading-relaxed max-w-[68ch] pt-1">
                {dossier.executiveSummary}
              </p>
            </header>

            {/* Key Metrics Strip (single hairline top/bottom, no nested boxes) */}
            <MetricCards metrics={dossier.metrics} />

            {/* Section 1: Identified Competitors */}
            <section id="identified-competitors" className="space-y-5 scroll-mt-24">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-slate-50 tracking-tight">
                  Identified Competitors
                </h2>
                <span className="text-xs text-slate-400">
                  {dossier.competitors.length} key players
                </span>
              </div>

              <div className="divide-y divide-slate-800/80 border-t border-slate-800/80">
                {dossier.competitors.map((comp, idx) => (
                  <div key={idx} className="py-5 first:pt-5 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-4 space-y-1">
                      <h3 className="font-display text-[15px] font-semibold text-slate-100">
                        {comp.name}
                      </h3>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {renderTextWithLinks(comp.marketShare)}
                      </p>
                    </div>
                    <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="block text-xs font-medium text-emerald-400 mb-1">
                          Strength
                        </span>
                        <p className="text-slate-300 leading-relaxed">
                          {renderTextWithLinks(comp.coreStrength)}
                        </p>
                      </div>
                      <div>
                        <span className="block text-xs font-medium text-rose-400 mb-1">
                          Gap to exploit
                        </span>
                        <p className="text-slate-300 leading-relaxed">
                          {renderTextWithLinks(comp.vulnerability)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 2: Operational Friction Points */}
            <section id="operational-friction-points" className="space-y-5 pt-2 border-t border-slate-800/80 scroll-mt-24">
              <div className="pt-6 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-xl font-bold text-slate-50 tracking-tight">
                  Operational Friction Points
                </h2>
                <span className="text-xs text-slate-400">
                  Key market challenges
                </span>
              </div>

              <div className="divide-y divide-slate-800/80">
                {dossier.operationalFrictionPoints.map((item, idx) => {
                  const sev = SEVERITY_STYLES[item.severity] || SEVERITY_STYLES.MEDIUM;
                  return (
                    <div key={idx} className="py-5 first:pt-1 last:pb-0 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className={`inline-flex items-center gap-1 font-medium ${sev.text}`}>
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          {sev.label}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-400">{item.category}</span>
                      </div>

                      <h3 className="font-display text-base font-semibold text-slate-100">
                        {item.title}
                      </h3>

                      <p className="text-sm text-slate-300 leading-relaxed max-w-[68ch]">
                        {item.description}
                      </p>

                      <p className="text-xs text-slate-400 leading-relaxed max-w-[68ch] pt-0.5">
                        <span className="text-slate-200 font-medium">Business impact: </span>
                        {item.macroImpact}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section 3: Strategic Unfair Advantage */}
            <section id="strategic-unfair-advantage" className="pt-2 border-t border-slate-800/80 scroll-mt-24">
              <div className="pt-6 space-y-6">
                <h2 className="font-display text-xl font-bold text-slate-50 tracking-tight">
                  Strategic Unfair Advantage
                </h2>

                <div className="rounded-xl bg-[#0B0F19]/80 border border-slate-800 p-6 sm:p-7 space-y-6">
                  <div>
                    <h3 className="text-xs font-medium text-[#38BDF8] mb-1.5">
                      Recommended positioning for a new entrant
                    </h3>
                    <p className="text-base font-medium text-slate-100 leading-relaxed max-w-[68ch]">
                      {dossier.strategicUnfairAdvantage.coreMoat}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-xs font-medium text-slate-400 mb-3">
                      How to build defensibility
                    </h3>
                    <ul className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
                      {dossier.strategicUnfairAdvantage.defensibilityFactors.map((factor, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                          <span>{factor}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-800/80 text-sm">
                    <div>
                      <h4 className="text-xs font-medium text-slate-400 mb-1">
                        Recommended unit economics
                      </h4>
                      <p className="text-slate-200 leading-relaxed">
                        {dossier.strategicUnfairAdvantage.unitEconomicsHedge}
                      </p>
                    </div>
                    <div>
                      <h4 className="text-xs font-medium text-slate-400 mb-1">
                        Recommended first step
                      </h4>
                      <p className="text-slate-200 leading-relaxed">
                        {dossier.strategicUnfairAdvantage.executionVector}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: Verified Sources */}
            {(verifiedSources.length > 0 || dossier.gateUsed === 'GATE_B_GLOBAL') && (
              <section id="verified-sources" className="pt-2 border-t border-slate-800/80 scroll-mt-24">
                <div className="pt-6 space-y-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-xl font-bold text-slate-50 tracking-tight">
                      Verified Sources
                    </h2>
                    <span className="text-xs text-slate-400">
                      {verifiedSources.length > 0
                        ? `${verifiedSources.length} web sources via Tavily`
                        : 'Live web search unavailable'}
                    </span>
                  </div>

                  {verifiedSources.length > 0 ? (
                    <ul className="divide-y divide-slate-800/70 border-t border-slate-800/70">
                      {verifiedSources.map((source, idx) => (
                        <li key={source.url || idx} className="py-3.5 first:pt-3.5 last:pb-0">
                          <a
                            href={source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start justify-between gap-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <span className="block font-medium text-slate-200 group-hover:text-[#38BDF8] transition-colors leading-snug">
                                {source.title || getHostname(source.url)}
                              </span>
                              <span className="block text-xs text-slate-500 truncate">
                                {source.url}
                              </span>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-[#38BDF8] shrink-0 mt-1 transition-colors" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Live web search was unavailable for this report, so no external URLs were attached. Add <code className="font-mono text-slate-300">TAVILY_API_KEY</code> on the server to ground future reports in real-time web results.
                    </p>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Side-by-Side Comparison Tab */}
        {activeTab === 'matrix' && (
          <div className="space-y-10">
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold text-slate-50">
                Competitor Comparison
              </h2>
              <div className="overflow-x-auto -mx-5 sm:mx-0">
                <table className="w-full text-left text-sm min-w-[640px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs font-medium text-slate-400">
                      <th className="py-3 px-5 sm:pl-0 sm:pr-4">Company</th>
                      <th className="py-3 px-4">Market share</th>
                      <th className="py-3 px-4">Main strength</th>
                      <th className="py-3 px-5 sm:pr-0 sm:pl-4">Main weakness</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {dossier.competitors.map((c, idx) => (
                      <tr key={idx} className="hover:bg-[#0B0F19]/40 transition-colors">
                        <td className="py-4 px-5 sm:pl-0 sm:pr-4 font-semibold text-slate-100 align-top">
                          {c.name}
                        </td>
                        <td className="py-4 px-4 text-slate-300 tabular-nums align-top">
                          {c.marketShare}
                        </td>
                        <td className="py-4 px-4 text-slate-300 leading-relaxed align-top">
                          {c.coreStrength}
                        </td>
                        <td className="py-4 px-5 sm:pr-0 sm:pl-4 text-slate-300 leading-relaxed align-top">
                          {c.vulnerability}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="space-y-4 pt-6 border-t border-slate-800/80">
              <h2 className="font-display text-xl font-bold text-slate-50">
                Risk Summary
              </h2>
              <div className="divide-y divide-slate-800/70">
                {dossier.operationalFrictionPoints.map((f, i) => {
                  const sev = SEVERITY_STYLES[f.severity] || SEVERITY_STYLES.MEDIUM;
                  return (
                    <div key={i} className="py-4 first:pt-0 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-4 text-sm">
                      <div className="sm:col-span-3 flex items-center gap-2 text-xs">
                        <span className={`font-medium ${sev.text}`}>{sev.label}</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-400">{f.category}</span>
                      </div>
                      <div className="sm:col-span-9 space-y-1">
                        <div className="font-semibold text-slate-100">{f.title}</div>
                        <p className="text-xs text-slate-400 leading-relaxed">{f.macroImpact}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* Raw Markdown Export Preview */}
        {activeTab === 'raw' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>Raw Markdown ready to download or paste into your docs</span>
              <span className="tabular-nums">
                {(dossier.rawMarkdown.length / 1024).toFixed(1)} KB
              </span>
            </div>
            <pre className="bg-[#0B0F19] border border-slate-800 rounded-xl p-5 font-mono text-[13px] text-slate-300 overflow-x-auto whitespace-pre-wrap leading-relaxed select-all">
              {dossier.rawMarkdown}
            </pre>
          </div>
        )}
      </div>
    </article>
  );
};

export const DossierSkeleton: React.FC = () => (
  <div className="bg-[#111625] border border-slate-800/90 rounded-2xl p-6 sm:p-10 space-y-8 animate-pulse">
    <div className="space-y-3">
      <div className="h-3 w-48 bg-slate-800 rounded" />
      <div className="h-8 w-3/4 bg-slate-800 rounded" />
      <div className="h-4 w-full bg-slate-800/70 rounded" />
      <div className="h-4 w-5/6 bg-slate-800/70 rounded" />
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-5 border-y border-slate-800/80">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="space-y-2">
          <div className="h-3 w-20 bg-slate-800 rounded" />
          <div className="h-5 w-28 bg-slate-800/80 rounded" />
        </div>
      ))}
    </div>
    <div className="space-y-4">
      <div className="h-6 w-52 bg-slate-800 rounded" />
      <div className="h-20 w-full bg-slate-800/50 rounded-lg" />
      <div className="h-20 w-full bg-slate-800/50 rounded-lg" />
    </div>
  </div>
);
