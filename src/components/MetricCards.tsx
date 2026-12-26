import React from 'react';
import { MarketDossier } from '../types/index';

interface MetricCardsProps {
  metrics: MarketDossier['metrics'];
}

function renderMetricValue(text: string): React.ReactNode {
  const parts = text.split(/(https?:\/\/[^\s),;\]"']+)/g);
  if (parts.length === 1) return text;
  return parts.map((part, i) => {
    if (i % 2 === 1) {
      try {
        const parsed = new URL(part);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return (
            <a
              key={i}
              href={parsed.toString()}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#38BDF8] hover:text-sky-300 underline decoration-sky-500/40 underline-offset-2 font-medium break-all"
            >
              {parsed.hostname.replace(/^www\./, '')}
            </a>
          );
        }
      } catch {
        // fallback to plain text
      }
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const MetricCards: React.FC<MetricCardsProps> = ({ metrics }) => {
  const items = [
    {
      label: 'Market size',
      value: metrics.tamPkrOrUsd
    },
    {
      label: 'Annual growth',
      value: metrics.projectedCagr
    },
    {
      label: 'Settlement cycle',
      value: metrics.settlementCycleDays
    },
    {
      label: 'Margin risk',
      value: metrics.marginVulnerabilityIndex
    }
  ];

  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border-y border-slate-800/80 divide-y sm:divide-y-0 sm:gap-y-4 sm:gap-x-6 py-5">
      {items.map((item) => (
        <div key={item.label} className="py-2.5 sm:py-0 first:pt-0 last:pb-0">
          <dt className="text-xs font-medium text-slate-400 mb-1">
            {item.label}
          </dt>
          <dd className="text-sm font-semibold text-slate-100 leading-snug tabular-nums break-words">
            {renderMetricValue(item.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
};
