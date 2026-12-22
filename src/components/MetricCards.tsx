import React from 'react';
import { MarketDossier } from '../types/index';

interface MetricCardsProps {
  metrics: MarketDossier['metrics'];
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
          <dd className="text-sm font-semibold text-slate-100 leading-snug tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
};
