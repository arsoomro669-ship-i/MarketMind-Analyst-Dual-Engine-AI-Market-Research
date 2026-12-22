import { CompetitorProfile, FrictionPoint, MarketDossier } from '../types/index';
import { generateMarkdownDossier } from '../data/pakistanMarketData';

const VALID_SEVERITIES = new Set<FrictionPoint['severity']>(['CRITICAL', 'HIGH', 'MEDIUM']);
const VALID_CATEGORIES = new Set<FrictionPoint['category']>([
  'Fuel Inflation',
  'COD Settlement',
  'Invoice Errors',
  'Regulatory',
  'Operational'
]);

function normalizeSeverity(value: unknown): FrictionPoint['severity'] {
  if (typeof value === 'string') {
    const upper = value.trim().toUpperCase();
    if (VALID_SEVERITIES.has(upper as FrictionPoint['severity'])) {
      return upper as FrictionPoint['severity'];
    }
    if (upper.includes('CRIT') || upper.includes('SEVERE')) return 'CRITICAL';
    if (upper.includes('HIGH')) return 'HIGH';
  }
  return 'MEDIUM';
}

function normalizeCategory(value: unknown): FrictionPoint['category'] {
  if (typeof value === 'string') {
    const raw = value.trim();
    if (VALID_CATEGORIES.has(raw as FrictionPoint['category'])) {
      return raw as FrictionPoint['category'];
    }
    const lower = raw.toLowerCase();
    if (lower.includes('reg') || lower.includes('legal') || lower.includes('policy') || lower.includes('compliance') || lower.includes('law') || lower.includes('sec') || lower.includes('privacy')) {
      return 'Regulatory';
    }
    if (lower.includes('fuel') || lower.includes('energy')) return 'Fuel Inflation';
    if (lower.includes('cod') || lower.includes('settlement') || lower.includes('payout')) return 'COD Settlement';
    if (lower.includes('invoice') || lower.includes('billing') || lower.includes('tax')) return 'Invoice Errors';
  }
  return 'Operational';
}

function asNonEmptyString(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return fallback;
}

/**
 * Strips optional markdown code fences and extracts the first JSON object substring.
 */
export function extractJsonObject(raw: string): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') return null;

  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    cleaned = fenceMatch[1].trim();
  }

  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    // Attempt to slice between first '{' and last '}'
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        return sliced && typeof sliced === 'object' && !Array.isArray(sliced)
          ? (sliced as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Parses a structured JSON response from Groq into a complete MarketDossier
 * with synchronized Markdown generated directly from those exact fields.
 */
export function parseGroqJsonDossier(
  rawContent: string,
  prompt: string,
  modelId: string,
  executionTimeMs: number
): MarketDossier | null {
  const data = extractJsonObject(rawContent);
  if (!data) return null;

  const rawCompetitors = Array.isArray(data.competitors) ? data.competitors : [];
  const competitors: CompetitorProfile[] = rawCompetitors
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .slice(0, 5)
    .map((c) => ({
      name: asNonEmptyString(c.name, 'Regional Competitor'),
      marketShare: asNonEmptyString(c.marketShare, 'Emerging / Unspecified'),
      coreStrength: asNonEmptyString(c.coreStrength, 'Established presence in this category.'),
      vulnerability: asNonEmptyString(c.vulnerability, 'Limited focus on this specific user segment.')
    }));

  const rawFriction = Array.isArray(data.operationalFrictionPoints)
    ? data.operationalFrictionPoints
    : [];
  const operationalFrictionPoints: FrictionPoint[] = rawFriction
    .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
    .slice(0, 5)
    .map((f) => ({
      title: asNonEmptyString(f.title, 'Execution Challenge'),
      category: normalizeCategory(f.category),
      severity: normalizeSeverity(f.severity),
      description: asNonEmptyString(f.description, 'Key operational barrier impacting adoption.'),
      macroImpact: asNonEmptyString(f.macroImpact, 'Requires dedicated operational mitigation.')
    }));

  // Require real tailored core sections before accepting as a live AI dossier
  const executiveSummary = asNonEmptyString(data.executiveSummary, '');
  if (!executiveSummary || competitors.length === 0 || operationalFrictionPoints.length === 0) {
    return null;
  }

  const rawMetrics =
    data.metrics && typeof data.metrics === 'object'
      ? (data.metrics as Record<string, unknown>)
      : {};

  const rawAdvantage =
    data.strategicUnfairAdvantage && typeof data.strategicUnfairAdvantage === 'object'
      ? (data.strategicUnfairAdvantage as Record<string, unknown>)
      : {};

  const rawFactors = Array.isArray(rawAdvantage.defensibilityFactors)
    ? rawAdvantage.defensibilityFactors
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 6)
    : [];

  const dossier: MarketDossier = {
    title: asNonEmptyString(data.title, `Market Research: ${prompt.trim().slice(0, 70)}`),
    targetMarket: asNonEmptyString(data.targetMarket, 'Global Market'),
    gateUsed: 'GATE_B_GLOBAL',
    modelIdentifier: `Groq API: ${modelId} (Live)`,
    executionTimeMs,
    timestamp: new Date().toISOString(),
    executiveSummary,
    competitors,
    operationalFrictionPoints,
    strategicUnfairAdvantage: {
      coreMoat: asNonEmptyString(
        rawAdvantage.coreMoat,
        'Focused product differentiation tailored to underserved users in this space.'
      ),
      defensibilityFactors:
        rawFactors.length > 0
          ? rawFactors
          : ['Deep domain specialization aligned directly with user workflows.'],
      unitEconomicsHedge: asNonEmptyString(
        rawAdvantage.unitEconomicsHedge,
        'Disciplined cost structure aligned with user acquisition and retention.'
      ),
      executionVector: asNonEmptyString(
        rawAdvantage.executionVector,
        'Launch a focused pilot with the core target audience to validate adoption.'
      )
    },
    metrics: {
      tamPkrOrUsd: asNonEmptyString(rawMetrics.tamPkrOrUsd, 'Estimate unavailable'),
      projectedCagr: asNonEmptyString(rawMetrics.projectedCagr, 'Varies by region'),
      settlementCycleDays: asNonEmptyString(rawMetrics.settlementCycleDays, 'Depends on rollout'),
      marginVulnerabilityIndex: asNonEmptyString(rawMetrics.marginVulnerabilityIndex, 'Moderate')
    },
    isFallback: false,
    rawMarkdown: ''
  };

  dossier.rawMarkdown = generateMarkdownDossier(dossier);
  return dossier;
}
