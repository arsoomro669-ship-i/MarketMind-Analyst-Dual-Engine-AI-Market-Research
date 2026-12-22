import React from 'react';
import { Download } from 'lucide-react';

interface HeaderHUDProps {
  hasDossier: boolean;
  onDownload?: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export const HeaderHUD: React.FC<HeaderHUDProps> = ({
  hasDossier,
  onDownload,
  onNavigateSection
}) => {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-slate-800/80 bg-[#0B0F19]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          className="font-display text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded"
        >
          MarketMind Analyst
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Report sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400"
        >
          <button
            type="button"
            onClick={() => onNavigateSection('workspace')}
            className="hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded py-1"
          >
            Research
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('identified-competitors')}
            className="hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded py-1"
          >
            Competitors
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('operational-friction-points')}
            className="hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded py-1"
          >
            Challenges
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('strategic-unfair-advantage')}
            className="hover:text-slate-100 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded py-1"
          >
            Advantage
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {hasDossier && onDownload ? (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-[#38BDF8] hover:bg-sky-300 text-[#0B0F19] text-sm font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F19]"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>Export report</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateSection('prompt-input')}
              className="inline-flex items-center px-4 py-2 min-h-[40px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
            >
              New analysis
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
