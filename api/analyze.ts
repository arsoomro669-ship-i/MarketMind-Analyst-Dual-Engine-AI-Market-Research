// Self-contained Vercel Serverless Function for POST /api/analyze
// Zero relative imports so Vercel Node.js ESM never throws ERR_MODULE_NOT_FOUND.

type EngineGate = 'GATE_A_PAKISTAN' | 'GATE_B_GLOBAL';

interface CompetitorProfile {
  name: string;
  marketShare: string;
  coreStrength: string;
  vulnerability: string;
}

interface FrictionPoint {
  title: string;
  category: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  description: string;
  macroImpact: string;
}

interface VerifiedSource {
  title: string;
  url: string;
  snippet?: string;
}

interface MarketDossier {
  title: string;
  targetMarket: string;
  gateUsed: EngineGate;
  modelIdentifier: string;
  executionTimeMs: number;
  timestamp: string;
  executiveSummary: string;
  competitors: CompetitorProfile[];
  operationalFrictionPoints: FrictionPoint[];
  strategicUnfairAdvantage: {
    coreMoat: string;
    defensibilityFactors: string[];
    unitEconomicsHedge: string;
    executionVector: string;
  };
  metrics: {
    tamPkrOrUsd: string;
    projectedCagr: string;
    settlementCycleDays: string;
    marginVulnerabilityIndex: string;
  };
  verifiedSources?: VerifiedSource[];
  liveSearchUsed?: boolean;
  searchNotice?: string;
  isFallback?: boolean;
  notice?: string;
  rawMarkdown: string;
}

interface TavilySearchItem {
  title?: string;
  url?: string;
  content?: string;
}

interface TavilySearchResponse {
  query?: string;
  answer?: string;
  results?: TavilySearchItem[];
}

interface TavilyResearchResult {
  contextBlock: string;
  sources: VerifiedSource[];
  liveSearchUsed: boolean;
  searchNotice?: string;
}

const TAVILY_ENDPOINT = 'https://api.tavily.com/search';
const TAVILY_TIMEOUT_MS = 12000;

const PREFERRED_MODEL_ORDER = [
  'openai/gpt-oss-120b',
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-20b',
  'qwen/qwen3-32b',
  'llama-3.1-8b-instant'
];

const NON_CHAT_MODEL_PATTERN = /(whisper|orpheus|tts|guard|safeguard|embed|vision|prompt-guard|compound)/i;
const VALID_SEVERITIES = new Set<FrictionPoint['severity']>(['CRITICAL', 'HIGH', 'MEDIUM']);

let cachedModels: { keyHash: string; models: string[]; fetchedAt: number } | null = null;
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;

function sanitizeHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function buildTavilyQueries(topic: string): [string, string] {
  const cleanTopic = topic.trim().replace(/\s+/g, ' ').slice(0, 260);
  return [
    `${cleanTopic} market size TAM CAGR report 2025 2026`,
    `${cleanTopic} top competitors startups companies pricing`
  ];
}

function formatResearchContext(
  responses: Array<{ query: string; data: TavilySearchResponse }>
): { contextBlock: string; sources: VerifiedSource[] } {
  const seenUrls = new Set<string>();
  const sources: VerifiedSource[] = [];
  const sections: string[] = [];

  for (const { query, data } of responses) {
    const lines: string[] = [`### Search Query: ${query}`];

    if (typeof data.answer === 'string' && data.answer.trim()) {
      lines.push(`**Synthesized Answer:** ${data.answer.trim()}`);
    }

    const items = Array.isArray(data.results) ? data.results.slice(0, 5) : [];
    for (const item of items) {
      const safeUrl = sanitizeHttpUrl(item.url);
      if (!safeUrl) continue;

      const title =
        typeof item.title === 'string' && item.title.trim() ? item.title.trim() : safeUrl;
      const snippet =
        typeof item.content === 'string' && item.content.trim()
          ? item.content.trim().replace(/\s+/g, ' ').slice(0, 480)
          : '';

      if (!seenUrls.has(safeUrl)) {
        seenUrls.add(safeUrl);
        sources.push({
          title,
          url: safeUrl,
          ...(snippet ? { snippet } : {})
        });
      }

      lines.push(
        `- **Source:** ${title}\n  - URL: ${safeUrl}${snippet ? `\n  - Snippet: ${snippet}` : ''}`
      );
    }

    if (lines.length > 1) {
      sections.push(lines.join('\n'));
    }
  }

  return {
    contextBlock: sections.join('\n\n'),
    sources
  };
}

async function runSingleTavilySearch(
  query: string,
  apiKey: string
): Promise<{ query: string; data: TavilySearchResponse }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TAVILY_TIMEOUT_MS);

  try {
    const response = await fetch(TAVILY_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        query,
        search_depth: 'advanced',
        include_answer: true,
        max_results: 5
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`Tavily HTTP ${response.status}${body ? `: ${body.slice(0, 120)}` : ''}`);
    }

    const data = (await response.json()) as TavilySearchResponse;
    return { query, data };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchTavilyResearch(topic: string, apiKey?: string): Promise<TavilyResearchResult> {
  const trimmedKey = apiKey?.trim();
  if (!trimmedKey) {
    return {
      contextBlock: '',
      sources: [],
      liveSearchUsed: false,
      searchNotice:
        'Live web search unavailable (TAVILY_API_KEY is not configured). Report generated from Groq model knowledge only.'
    };
  }

  const queries = buildTavilyQueries(topic);
  const settled = await Promise.allSettled(
    queries.map((query) => runSingleTavilySearch(query, trimmedKey))
  );

  const succeeded: Array<{ query: string; data: TavilySearchResponse }> = [];
  const errors: string[] = [];

  for (const result of settled) {
    if (result.status === 'fulfilled') {
      succeeded.push(result.value);
    } else {
      errors.push(result.reason instanceof Error ? result.reason.message : 'Tavily search failed');
    }
  }

  if (succeeded.length === 0) {
    const reason = errors[0] || 'Unable to reach Tavily Search API.';
    return {
      contextBlock: '',
      sources: [],
      liveSearchUsed: false,
      searchNotice: `Live web search unavailable (${reason}). Report generated from Groq model knowledge only.`
    };
  }

  const { contextBlock, sources } = formatResearchContext(succeeded);
  if (!contextBlock || sources.length === 0) {
    return {
      contextBlock: '',
      sources: [],
      liveSearchUsed: false,
      searchNotice:
        'Live web search returned no usable sources for this query. Report generated from Groq model knowledge only.'
    };
  }

  const partialNotice =
    errors.length > 0
      ? `Partial live web search results (${succeeded.length} of 2 Tavily queries succeeded).`
      : undefined;

  return {
    contextBlock,
    sources,
    liveSearchUsed: true,
    ...(partialNotice ? { searchNotice: partialNotice } : {})
  };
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
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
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

function generateMarkdownDossier(data: MarketDossier): string {
  const competitorLines = data.competitors
    .map(
      (c) => `### 🏢 ${c.name}
- **Market Footprint / Share:** ${c.marketShare}
- **Key Strength:** ${c.coreStrength}
- **Core Vulnerability:** ${c.vulnerability}
`
    )
    .join('\n');

  const frictionLines = data.operationalFrictionPoints
    .map(
      (f) => `### ⚠️ [${f.severity}] ${f.title}
- **Domain Category:** ${f.category}
- **Operational Reality:** ${f.description}
- **Macroeconomic & Financial Impact:** ${f.macroImpact}
`
    )
    .join('\n');

  const defensibilityList = data.strategicUnfairAdvantage.defensibilityFactors
    .map((d) => `  - ${d}`)
    .join('\n');

  const webSearchLine = data.liveSearchUsed
    ? `**Web Search:** Live Tavily Search (${data.verifiedSources?.length || 0} verified sources)`
    : `**Web Search:** Unavailable (Groq-only generation)${data.searchNotice ? ` — ${data.searchNotice}` : ''}`;

  const safeSources = (data.verifiedSources || []).filter(
    (s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
  );

  const sourcesSection =
    safeSources.length > 0
      ? `\n---\n\n## Verified Sources\n${safeSources
          .map((s) => `- [${(s.title || s.url).replace(/[\[\]]/g, '')}](${s.url})`)
          .join('\n')}\n`
      : `\n---\n\n## Verified Sources\n- Live web search was unavailable for this report; no external Tavily URLs were attached.\n`;

  return `# MARKET INTELLIGENCE DOSSIER: ${data.title.toUpperCase()}
**Engine Routing:** ${data.gateUsed} | **Engine Specification:** ${data.modelIdentifier}
**Target Geography:** ${data.targetMarket} | **Compiled At:** ${data.timestamp}
${webSearchLine}

---

## 📌 Executive Summary
${data.executiveSummary}

### 📊 Key Telemetry & Market Sizing
- **Total Addressable Market (TAM):** ${data.metrics.tamPkrOrUsd}
- **Projected Sector CAGR:** ${data.metrics.projectedCagr}
- **Settlement Velocity / Cycle:** ${data.metrics.settlementCycleDays}
- **Vulnerability Profile:** ${data.metrics.marginVulnerabilityIndex}

---

## Identified Competitors
${competitorLines}

---

## Operational Friction Points
${frictionLines}

---

## Strategic Unfair Advantage
### 🛡️ Core Moat
${data.strategicUnfairAdvantage.coreMoat}

### 🚀 Defensibility Architecture
${defensibilityList}

### 💡 Unit Economics & Macroeconomic Hedge
${data.strategicUnfairAdvantage.unitEconomicsHedge}

### 🎯 Primary Execution Vector
${data.strategicUnfairAdvantage.executionVector}
${sourcesSection}
---
*Generated by MarketMind Analyst*
`;
}

function parseGroqJsonDossier(
  rawContent: string,
  prompt: string,
  modelId: string,
  executionTimeMs: number,
  searchContext: { sources: VerifiedSource[]; liveSearchUsed: boolean; searchNotice?: string }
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

  const executiveSummary = asNonEmptyString(data.executiveSummary, '');
  if (!executiveSummary || competitors.length === 0 || operationalFrictionPoints.length === 0) {
    return null;
  }

  const rawMetrics =
    data.metrics && typeof data.metrics === 'object' ? (data.metrics as Record<string, unknown>) : {};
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

  const verifiedSources = searchContext.sources.filter(
    (s) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
  );
  const liveSearchUsed = Boolean(searchContext.liveSearchUsed && verifiedSources.length > 0);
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
    ...(searchContext.searchNotice ? { searchNotice: searchContext.searchNotice } : {}),
    isFallback: false,
    rawMarkdown: ''
  };

  dossier.rawMarkdown = generateMarkdownDossier(dossier);
  return dossier;
}

function buildOfflineOutline(
  prompt: string,
  executionTimeMs: number,
  notice: string,
  tavilyResult: TavilyResearchResult
): MarketDossier {
  const topic = prompt.trim() || 'Custom Business Concept';
  const shortTopic = topic.length > 80 ? `${topic.slice(0, 77)}...` : topic;

  const dossier: MarketDossier = {
    title: `Offline Outline: ${shortTopic}`,
    targetMarket: 'Requires live AI to identify exact geography & audience',
    gateUsed: 'GATE_B_GLOBAL',
    modelIdentifier: 'Offline Fallback Outline (Live Groq AI unavailable)',
    executionTimeMs,
    timestamp: new Date().toISOString(),
    executiveSummary: `This is an offline placeholder outline for "${topic}". Connect a valid GROQ_API_KEY in your server environment and redeploy to generate real, idea-specific market research directly tailored to your concept.`,
    competitors: [
      {
        name: 'Established Category Platforms',
        marketShare: 'Live AI required for estimates',
        coreStrength: 'Existing user trust, institutional relationships, and established workflows in this category.',
        vulnerability: 'Often slower to serve specialized or underserved segments described in your idea.'
      },
      {
        name: 'Specialized Niche Alternatives',
        marketShare: 'Live AI required for estimates',
        coreStrength: 'Focused features addressing a narrow subset of the user problem.',
        vulnerability: 'Fragmented user experience that may leave gaps in accessibility or end-to-end reliability.'
      },
      {
        name: 'Manual or Legacy Processes',
        marketShare: 'Live AI required for estimates',
        coreStrength: 'Familiar to users and already accepted by existing institutions.',
        vulnerability: 'Slow, error-prone, and difficult to access remotely or across borders.'
      }
    ],
    operationalFrictionPoints: [
      {
        title: 'User Trust, Security & Verification',
        category: 'Trust & Security',
        severity: 'CRITICAL',
        description: `Users considering "${shortTopic}" need reliable verification, privacy safeguards, and transparent processes before adopting a new platform.`,
        macroImpact: 'Weak trust slows early adoption and increases support overhead.'
      },
      {
        title: 'Legal, Compliance & Cross-Border Rules',
        category: 'Regulatory Compliance',
        severity: 'HIGH',
        description: 'Operating across countries introduces differing privacy, identity, and industry-specific legal requirements.',
        macroImpact: 'Compliance reviews and approvals can delay launch timelines.'
      },
      {
        title: 'Distribution & First-Cohort Adoption',
        category: 'Go-to-Market',
        severity: 'MEDIUM',
        description: 'Reaching the right initial users requires clear onboarding and partnerships with trusted communities or organizations.',
        macroImpact: 'Without a focused pilot group, customer acquisition takes longer and costs more.'
      }
    ],
    strategicUnfairAdvantage: {
      coreMoat: `Recommendation: design a purpose-built experience specifically around "${shortTopic}" rather than retrofitting legacy tools.`,
      defensibilityFactors: [
        'Focus directly on the exact underserved user segment described in your concept.',
        'Simplify onboarding compared to legacy or manual workflows.',
        'Connect GROQ_API_KEY and TAVILY_API_KEY to replace this outline with web-grounded recommendations.'
      ],
      unitEconomicsHedge: 'Validate demand with a low-cost pilot before expanding across multiple regions.',
      executionVector: 'Start with a focused pilot community, gather feedback, and confirm legal requirements before scaling.'
    },
    metrics: {
      tamPkrOrUsd: 'Pending live AI',
      projectedCagr: 'Pending live AI',
      settlementCycleDays: 'Pending live AI',
      marginVulnerabilityIndex: 'Pending live AI'
    },
    verifiedSources: tavilyResult.sources,
    liveSearchUsed: tavilyResult.liveSearchUsed,
    ...(tavilyResult.searchNotice ? { searchNotice: tavilyResult.searchNotice } : {}),
    isFallback: true,
    notice,
    rawMarkdown: ''
  };

  dossier.rawMarkdown = generateMarkdownDossier(dossier);
  return dossier;
}

async function resolveGroqCandidateModels(apiKey: string): Promise<string[]> {
  const envOverride = process.env.GROQ_MODEL?.trim();
  const keyHash = apiKey.slice(-6);

  if (
    cachedModels &&
    cachedModels.keyHash === keyHash &&
    Date.now() - cachedModels.fetchedAt < MODEL_CACHE_TTL_MS
  ) {
    return envOverride
      ? [envOverride, ...cachedModels.models.filter((m) => m !== envOverride)]
      : cachedModels.models;
  }

  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` }
    });

    if (res.ok) {
      const payload = (await res.json()) as { data?: Array<{ id?: string; active?: boolean }> };
      const available = (payload.data || [])
        .filter((m) => m && typeof m.id === 'string' && m.active !== false && !NON_CHAT_MODEL_PATTERN.test(m.id))
        .map((m) => m.id as string);

      if (available.length > 0) {
        const prioritized = PREFERRED_MODEL_ORDER.filter((id) => available.includes(id));
        const remaining = available.filter((id) => !prioritized.includes(id));
        const ordered = [...prioritized, ...remaining].slice(0, 5);
        cachedModels = { keyHash, models: ordered, fetchedAt: Date.now() };
        return envOverride ? [envOverride, ...ordered.filter((m) => m !== envOverride)] : ordered;
      }
    }
  } catch (err) {
    console.warn('[MarketMind] Could not fetch active Groq model list; using defaults.', err);
  }

  return envOverride
    ? [envOverride, ...PREFERRED_MODEL_ORDER.filter((m) => m !== envOverride)]
    : [...PREFERRED_MODEL_ORDER];
}

function buildSystemPrompt(researchContext: string, liveSearchUsed: boolean): string {
  const groundingRules = liveSearchUsed
    ? `STRICT GROUNDING RULES (LIVE WEB RESEARCH PROVIDED BELOW):
1. Use ONLY real competitors, companies, and market size numbers found in RESEARCH_CONTEXT. Do NOT invent fictional startups, placeholder companies, or fake market-share percentages.
2. Include the source URL or publication name directly next to market sizing statistics (TAM/SAM/CAGR) and competitor profiles (for example: "$4.2B by 2026 (Grand View Research, https://example.com)").
3. If exact TAM/SAM, CAGR, or market share numbers are missing from RESEARCH_CONTEXT, explicitly label them as "(Industry Estimate)" rather than stating them as verified facts.
4. Frame the entire "strategicUnfairAdvantage" section as actionable recommendations for a NEW ENTRANT entering this market (for example: "Build...", "Focus on...", "Launch a pilot..."), NOT as claims about an existing company.

<RESEARCH_CONTEXT>
${researchContext}
</RESEARCH_CONTEXT>`
    : `GROUNDING RULES (LIVE WEB SEARCH UNAVAILABLE):
1. Do NOT invent fictional startups or fabricated market-share percentages. Only name well-known real organizations you are confident exist; otherwise say "Established providers (live search unavailable)".
2. Because live web search was unavailable, explicitly label every TAM, SAM, CAGR, and market share figure with "(Industry Estimate)".
3. Do NOT fabricate or guess source URLs.
4. Frame the entire "strategicUnfairAdvantage" section as actionable recommendations for a NEW ENTRANT entering this market, NOT as claims about an existing company.`;

  return `You are MarketMind Analyst, a rigorous, domain-specific market research analyst.
Interpret the user's business, product, or website idea directly—even if it contains typos or shorthand (for example, "vounting" means "voting", "foreig" means "foreign / overseas citizens").
Your entire analysis MUST be specific to the exact idea, industry, and audience described by the user.

${groundingRules}

CATEGORY LABEL RULES:
- For each item in "operationalFrictionPoints", invent a concise 2-3 word domain-appropriate category label that matches the user's exact topic (e.g., "Infrastructure & Compute", "Regulatory Compliance", "Security & Trust", "Data Privacy", "Distribution & Sales").
- Do NOT use unrelated hardcoded logistics labels like "Fuel Inflation", "COD Settlement", or "Invoice Errors" unless the user's topic is actually about fuel, COD, or invoicing.

Respond with a single valid JSON object (no markdown outside the JSON) matching this exact schema:
{
  "title": "Concise, specific report title for the user's exact idea",
  "targetMarket": "Specific geography and target user segment",
  "executiveSummary": "3-4 crisp sentences analyzing the real opportunity, audience need, and key challenge grounded in RESEARCH_CONTEXT (or labeled as estimates if live search was unavailable).",
  "metrics": {
    "tamPkrOrUsd": "Market size/TAM with publication name or source URL from RESEARCH_CONTEXT, or explicitly append '(Industry Estimate)' if missing",
    "projectedCagr": "Projected growth rate/CAGR with timeframe and source URL/publication, or '(Industry Estimate)' if missing",
    "settlementCycleDays": "Most relevant rollout, sales, election, or operational cycle for this domain",
    "marginVulnerabilityIndex": "Short risk level with the specific main driver (e.g., 'High (compliance & security)')"
  },
  "competitors": [
    {
      "name": "Real competitor or platform from RESEARCH_CONTEXT (3 items; include publication/URL in marketShare or description)",
      "marketShare": "Share/pricing/positioning + source URL or publication name, or '(Industry Estimate)' if exact share is unavailable",
      "coreStrength": "Specific strength relevant to this idea with source reference where available",
      "vulnerability": "Specific gap, pricing weakness, or unmet need a new entrant can address"
    }
  ],
  "operationalFrictionPoints": [
    {
      "title": "Domain-specific challenge title (3 items)",
      "category": "Concise topic-matched category label (e.g., 'Infrastructure & Compute', 'Regulatory Compliance')",
      "severity": "One of: CRITICAL | HIGH | MEDIUM",
      "description": "Concrete explanation tailored directly to the user's idea",
      "macroImpact": "Practical impact on adoption, cost, trust, or legality"
    }
  ],
  "strategicUnfairAdvantage": {
    "coreMoat": "Actionable recommendation describing how a new entrant should differentiate in this market",
    "defensibilityFactors": [
      "3 to 4 actionable recommendations for a new entrant to build long-term defensibility"
    ],
    "unitEconomicsHedge": "Recommended pricing, funding, or sustainability model for a new entrant",
    "executionVector": "Recommended first milestone or pilot cohort for a new entrant to launch with"
  }
}`;
}

async function callGroqChat(
  apiKey: string,
  model: string,
  prompt: string,
  researchContext: string,
  liveSearchUsed: boolean,
  useJsonFormat: boolean
): Promise<Response> {
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: buildSystemPrompt(researchContext, liveSearchUsed) },
      {
        role: 'user',
        content: `Analyze this business topic/niche and produce a grounded market research dossier JSON:\n\n"${prompt}"`
      }
    ],
    temperature: 0.3,
    max_tokens: 2800
  };

  if (useJsonFormat) {
    body.response_format = { type: 'json_object' };
  }

  return fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
}

function summarizeApiError(status: number, bodyText: string): string {
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    const msg = parsed.error?.message;
    if (msg) return `HTTP ${status}: ${msg.slice(0, 140)}`;
  } catch {
    // ignore JSON parse failure
  }
  return `HTTP ${status}${bodyText ? `: ${bodyText.slice(0, 120)}` : ''}`;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const startTime = Date.now();

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    const prompt = body?.prompt;
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required' });
      return;
    }

    // Step 1: Ground research with Tavily Search API (2 parallel queries)
    const tavilyResult = await fetchTavilyResearch(prompt, process.env.TAVILY_API_KEY);
    const searchContext = {
      sources: tavilyResult.sources,
      liveSearchUsed: tavilyResult.liveSearchUsed,
      searchNotice: tavilyResult.searchNotice
    };

    // Step 2: Generate structured dossier via Groq Cloud API
    const groqApiKey = process.env.GROQ_API_KEY?.trim();
    let lastErrorReason = '';

    if (!groqApiKey) {
      lastErrorReason = 'GROQ_API_KEY is not configured in environment variables.';
    } else {
      const candidateModels = await resolveGroqCandidateModels(groqApiKey);

      for (const model of candidateModels) {
        try {
          let groqResponse = await callGroqChat(
            groqApiKey,
            model,
            prompt,
            tavilyResult.contextBlock,
            tavilyResult.liveSearchUsed,
            true
          );

          if (groqResponse.status === 400) {
            const firstErr = await groqResponse.text();
            if (/response_format|json_object|json/i.test(firstErr)) {
              groqResponse = await callGroqChat(
                groqApiKey,
                model,
                prompt,
                tavilyResult.contextBlock,
                tavilyResult.liveSearchUsed,
                false
              );
            } else {
              lastErrorReason = summarizeApiError(400, firstErr);
              if (/decommission|not found|does not exist|unsupported|not_found/i.test(firstErr)) {
                continue;
              }
              break;
            }
          }

          if (groqResponse.ok) {
            const data = (await groqResponse.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            const rawContent = data.choices?.[0]?.message?.content || '';
            const executionTimeMs = Date.now() - startTime;
            const parsedDossier = parseGroqJsonDossier(
              rawContent,
              prompt,
              model,
              executionTimeMs,
              searchContext
            );

            if (parsedDossier) {
              res.status(200).json({
                success: true,
                gate: 'GATE_B_GLOBAL',
                source: tavilyResult.liveSearchUsed ? 'tavily_groq_live_api' : 'groq_live_api',
                liveSearchUsed: tavilyResult.liveSearchUsed,
                ...(tavilyResult.searchNotice ? { searchNotice: tavilyResult.searchNotice } : {}),
                dossier: parsedDossier
              });
              return;
            }

            lastErrorReason = `Model ${model} returned an incomplete or unreadable response.`;
            continue;
          }

          const errorText = await groqResponse.text();
          lastErrorReason = summarizeApiError(groqResponse.status, errorText);
          if (groqResponse.status === 401 || groqResponse.status === 403) {
            break;
          }
        } catch (err) {
          lastErrorReason = err instanceof Error ? err.message : 'Network error reaching Groq API.';
        }
      }
    }

    const executionTimeMs = Date.now() - startTime;
    const notice = !groqApiKey
      ? 'Live AI is unavailable because GROQ_API_KEY is not set on the server. Showing an offline placeholder outline instead.'
      : `Live AI could not complete this request (${lastErrorReason}). Showing an offline placeholder outline instead.`;

    res.status(200).json({
      success: true,
      gate: 'GATE_B_GLOBAL',
      source: groqApiKey ? 'groq_resilience_fallback' : 'structural_simulation',
      liveSearchUsed: tavilyResult.liveSearchUsed,
      ...(tavilyResult.searchNotice ? { searchNotice: tavilyResult.searchNotice } : {}),
      notice,
      dossier: buildOfflineOutline(prompt, executionTimeMs, notice, tavilyResult)
    });
  } catch (error: any) {
    console.error('[Vercel /api/analyze error]', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error?.message || 'Failed to process market research request'
    });
  }
}
