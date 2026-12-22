import React from 'react';
import { Truck, CreditCard, Check } from 'lucide-react';
import { PAKISTAN_LOGISTICS_CASE, PAKISTAN_FINTECH_CASE } from '../data/pakistanMarketData';

interface QuickSandboxProps {
  onSelectCase: (prompt: string, caseId?: string) => void;
  activeCaseId?: string | null;
  disabled?: boolean;
}

const EXTRA_EXAMPLES = [
  {
    id: 'pakistan-agri',
    label: 'AgriTech (Pakistan)',
    prompt:
      'B2B Farm-to-Retail AgriTech cold storage supply chain network in Punjab Pakistan with diesel price hedges'
  },
  {
    id: 'global-freight',
    label: 'Freight AI (Global)',
    prompt:
      'Autonomous AI Freight Fleet Dispatcher and dynamic port congestion broker for Transatlantic Shipping'
  },
  {
    id: 'global-legal',
    label: 'Legal Copilot (Global)',
    prompt:
      'Autonomous AI Copilot for B2B Enterprise Legal Contract Compliance and SLA Arbitration in North America & EU'
  }
];

export const QuickSandbox: React.FC<QuickSandboxProps> = ({
  onSelectCase,
  activeCaseId,
  disabled
}) => {
  const isLogisticsActive = activeCaseId === PAKISTAN_LOGISTICS_CASE.id;
  const isFintechActive = activeCaseId === PAKISTAN_FINTECH_CASE.id;

  return (
    <div className="space-y-3">
      <div>
        <h2 className="font-display text-sm font-semibold text-slate-100">
          Try a sample case
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Click a preset to fill the form with local market data.
        </p>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => onSelectCase(PAKISTAN_LOGISTICS_CASE.prompt, PAKISTAN_LOGISTICS_CASE.id)}
          disabled={disabled}
          data-testid="btn-pakistan-logistics"
          aria-pressed={isLogisticsActive}
          className={`w-full text-left p-3.5 min-h-[44px] rounded-xl border transition-colors duration-150 flex items-start gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
            isLogisticsActive
              ? 'bg-[#38BDF8]/10 border-[#38BDF8]/60 text-slate-50'
              : 'bg-[#0B0F19]/60 border-slate-800 hover:border-slate-600 hover:bg-[#0B0F19] text-slate-200'
          }`}
        >
          <Truck
            className={`w-4 h-4 mt-0.5 shrink-0 ${
              isLogisticsActive ? 'text-[#38BDF8]' : 'text-slate-400'
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-100 whitespace-nowrap truncate">
                Load Pakistan Logistics Case
              </span>
              {isLogisticsActive && <Check className="w-4 h-4 text-[#38BDF8] shrink-0" />}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              COD settlement delays, fuel inflation, and courier billing.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectCase(PAKISTAN_FINTECH_CASE.prompt, PAKISTAN_FINTECH_CASE.id)}
          disabled={disabled}
          data-testid="btn-pakistan-fintech"
          aria-pressed={isFintechActive}
          className={`w-full text-left p-3.5 min-h-[44px] rounded-xl border transition-colors duration-150 flex items-start gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
            isFintechActive
              ? 'bg-[#38BDF8]/10 border-[#38BDF8]/60 text-slate-50'
              : 'bg-[#0B0F19]/60 border-slate-800 hover:border-slate-600 hover:bg-[#0B0F19] text-slate-200'
          }`}
        >
          <CreditCard
            className={`w-4 h-4 mt-0.5 shrink-0 ${
              isFintechActive ? 'text-[#38BDF8]' : 'text-slate-400'
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-100 whitespace-nowrap truncate">
                Load Pakistan FinTech Case
              </span>
              {isFintechActive && <Check className="w-4 h-4 text-[#38BDF8] shrink-0" />}
            </div>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              B2B invoicing, Raast instant payments, and tax reconciliation.
            </p>
          </div>
        </button>
      </div>

      {/* Quiet quick links for more examples */}
      <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="text-slate-400">More ideas:</span>
        {EXTRA_EXAMPLES.map((ex) => (
          <button
            key={ex.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectCase(ex.prompt, ex.id)}
            className={`transition-colors duration-150 whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded ${
              activeCaseId === ex.id
                ? 'text-[#38BDF8] font-medium underline underline-offset-4'
                : 'text-slate-400 hover:text-slate-100 underline-offset-4 hover:underline'
            }`}
          >
            {ex.label}
          </button>
        ))}
      </div>
    </div>
  );
};
