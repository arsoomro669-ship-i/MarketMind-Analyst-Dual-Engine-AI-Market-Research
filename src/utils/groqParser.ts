import { CompetitorProfile, FrictionPoint, MarketDossier, VerifiedSource } from '../types/index';
import { generateMarkdownDossier } from '../data/pakistanMarketData';

const VALID_SEVERITIES = new Set<FrictionPoint['severity']>(['CRITICAL', 'HIGH', 'MEDIUM']);

export interface ParsedSearchContext {
  sources: VerifiedSource[];
  liveSearchUsed: boolean;
  searchNotice?: string;
}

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

function normalizeCategory(value: unknown): string {
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/\s+/g, ' ');
    if (cleaned.length > 0) {
      return cleaned.slice(0, 48);
    }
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
 * Only verified Tavily URLs passed via searchContext are attached as verifiedSources
 * so the LLM cannot fabricate URLs.
 */
export function parseGroqJsonDossier(
  rawContent: string,
  prompt: string,
  modelId: string,
  executionTimeMs: number,
  searchContext?: ParsedSearchContext
): MarketDossier | null {
  const data = extractJsonObject(rawContent);
  if (!data) return null;

  const rawCompetitors = Array.isArray(data.competitors) ? data.competitors : [];
  const competitors: CompetitorProfile[] = rawCompetitors
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .slice(0, 5)
    .map((c) => ({
      name: asNonEmptyString(c.name, 'Unnamed Competitor'),
      marketShare: asNonEmptyString(c.marketShare, 'Unspecified (Industry Estimate)'),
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

  const verifiedSources = (searchContext?.sources || []).filter(
    (s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
  );
  const liveSearchUsed = Boolean(searchContext?.liveSearchUsed && verifiedSources.length > 0);
  const modelLabel = liveSearchUsed
    ? `Groq API: ${modelId} + Tavily Live Search`
    : `Groq API: ${modelId} (Live, no web search)`;

  const dossier: MarketDossier = {
    title: asNonEmptyString(data.title, `Market Research: ${prompt.trim().slice(0, 70)}`),
    targetMarket: asNonEmptyString(data.targetMarket, 'Global Market'),
    gateUsed: 'GATE_B_GLOBAL',
    modelIdentifier: modelLabel,
    executionTimeMs,
    timestamp: new Date().toISOString(),
    executiveSummary,
    competitors,
    operationalFrictionPoints,
    strategicUnfairAdvantage: {
      coreMoat: asNonEmptyString(
        rawAdvantage.coreMoat,
        'Recommended positioning: build focused differentiation tailored to underserved users in this space.'
      ),
      defensibilityFactors:
        rawFactors.length > 0
          ? rawFactors
          : ['Focus on deep domain specialization aligned directly with target user workflows.'],
      unitEconomicsHedge: asNonEmptyString(
        rawAdvantage.unitEconomicsHedge,
        'Maintain a disciplined cost structure aligned with user acquisition and retention (Industry Estimate).'
      ),
      executionVector: asNonEmptyString(
        rawAdvantage.executionVector,
        'Launch a focused pilot with the core target audience to validate adoption and willingness to pay.'
      )
    },
    metrics: {
      tamPkrOrUsd: asNonEmptyString(rawMetrics.tamPkrOrUsd, 'Not specified (Industry Estimate)'),
      projectedCagr: asNonEmptyString(rawMetrics.projectedCagr, 'Not specified (Industry Estimate)'),
      settlementCycleDays: asNonEmptyString(rawMetrics.settlementCycleDays, 'Depends on rollout'),
      marginVulnerabilityIndex: asNonEmptyString(rawMetrics.marginVulnerabilityIndex, 'Moderate (Industry Estimate)')
    },
    verifiedSources,
    liveSearchUsed,
    ...(searchContext?.searchNotice ? { searchNotice: searchContext.searchNotice } : {}),
    isFallback: false,
    rawMarkdown: ''
  };

  dossier.rawMarkdown = generateMarkdownDossier(dossier);
  return dossier;
}
