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
  category: 'Fuel Inflation' | 'COD Settlement' | 'Invoice Errors' | 'Regulatory' | 'Operational';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  description: string;
  macroImpact: string;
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
  isFallback?: boolean;
  notice?: string;
  rawMarkdown: string;
}

const PREFERRED_MODEL_ORDER = [
  'openai/gpt-oss-120b',
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-20b',
  'qwen/qwen3-32b',
  'llama-3.1-8b-instant'
];

const NON_CHAT_MODEL_PATTERN = /(whisper|orpheus|tts|guard|safeguard|embed|vision|prompt-guard|compound)/i;
const VALID_SEVERITIES = new Set<FrictionPoint['severity']>(['CRITICAL', 'HIGH', 'MEDIUM']);
const VALID_CATEGORIES = new Set<FrictionPoint['category']>([
  'Fuel Inflation',
  'COD Settlement',
  'Invoice Errors',
  'Regulatory',
  'Operational'
]);

let cachedModels: { keyHash: string; models: string[]; fetchedAt: number } | null = null;
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;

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
    if (
      lower.includes('reg') ||
      lower.includes('legal') ||
      lower.includes('policy') ||
      lower.includes('compliance') ||
      lower.includes('law') ||
      lower.includes('sec') ||
      lower.includes('privacy')
    ) {
      return 'Regulatory';
    }
    if (lower.includes('fuel') || lower.includes('energy')) return 'Fuel Inflation';
    if (lower.includes('cod') || lower.includes('settlement') || lower.includes('payout')) return 'COD Settlement';
    if (lower.includes('invoice') || lower.includes('billing') || lower.includes('tax')) return 'Invoice Errors';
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

  return `# MARKET INTELLIGENCE DOSSIER: ${data.title.toUpperCase()}
**Engine Routing:** ${data.gateUsed} | **Engine Specification:** ${data.modelIdentifier}
**Target Geography:** ${data.targetMarket} | **Compiled At:** ${data.timestamp}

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

---
*Generated by MarketMind Analyst*
`;
}

function parseGroqJsonDossier(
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

function buildOfflineOutline(prompt: string, executionTimeMs: number, notice: string): MarketDossier {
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
        category: 'Operational',
        severity: 'CRITICAL',
        description: `Users considering "${shortTopic}" need reliable verification, privacy safeguards, and transparent processes before adopting a new platform.`,
        macroImpact: 'Weak trust slows early adoption and increases support overhead.'
      },
      {
        title: 'Legal, Compliance & Cross-Border Rules',
        category: 'Regulatory',
        severity: 'HIGH',
        description: 'Operating across countries introduces differing privacy, identity, and industry-specific legal requirements.',
        macroImpact: 'Compliance reviews and approvals can delay launch timelines.'
      },
      {
        title: 'Distribution & First-Cohort Adoption',
        category: 'Operational',
        severity: 'MEDIUM',
        description: 'Reaching the right initial users requires clear onboarding and partnerships with trusted communities or organizations.',
        macroImpact: 'Without a focused pilot group, customer acquisition takes longer and costs more.'
      }
    ],
    strategicUnfairAdvantage: {
      coreMoat: `Purpose-built experience designed specifically around "${shortTopic}" rather than retrofitted legacy tools.`,
      defensibilityFactors: [
        'Direct focus on the exact underserved user segment described in your concept.',
        'Simpler, more accessible onboarding compared to legacy or manual workflows.',
        'Connect GROQ_API_KEY to replace this outline with tailored strategic advantages.'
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

function buildSystemPrompt(): string {
  return `You are MarketMind Analyst, a sharp, domain-specific market research analyst.
Interpret the user's business, product, or website idea directly—even if it contains typos or shorthand (for example, "vounting" means "voting", "foreig" means "foreign / overseas citizens").
Your entire analysis MUST be specific to the exact idea, industry, and audience described by the user. NEVER output generic B2B SaaS filler about "token caching", "ad saturation", "Stripe / SEPA / FedNow", or "Incumbent Category Leaders" unless the user explicitly asked about SaaS, ads, or payments.

Respond with a single valid JSON object (no markdown outside the JSON) matching this exact schema:
{
  "title": "Concise, specific report title for the user's exact idea",
  "targetMarket": "Specific geography and target user segment",
  "executiveSummary": "3-4 crisp sentences analyzing the real opportunity, audience need, and key challenge specifically for this idea.",
  "metrics": {
    "tamPkrOrUsd": "Realistic estimated market size or addressable user base with units",
    "projectedCagr": "Estimated growth rate or adoption trend with timeframe",
    "settlementCycleDays": "Most relevant rollout, transaction, or operational cycle for this domain",
    "marginVulnerabilityIndex": "Short risk level with the specific main driver"
  },
  "competitors": [
    {
      "name": "Real, named competitor, platform, or direct alternative in THIS exact domain (3 items)",
      "marketShare": "Estimated share, reach, or positioning",
      "coreStrength": "Specific strength relevant to this idea",
      "vulnerability": "Specific gap or weakness the user's idea can solve"
    }
  ],
  "operationalFrictionPoints": [
    {
      "title": "Domain-specific challenge title (3 items)",
      "category": "One of: Regulatory | Operational | Fuel Inflation | COD Settlement | Invoice Errors",
      "severity": "One of: CRITICAL | HIGH | MEDIUM",
      "description": "Concrete explanation tailored directly to the user's idea",
      "macroImpact": "Practical impact on adoption, cost, trust, or legality"
    }
  ],
  "strategicUnfairAdvantage": {
    "coreMoat": "Specific, realistic differentiator for this exact idea",
    "defensibilityFactors": [
      "3 to 4 concrete advantages specific to this domain"
    ],
    "unitEconomicsHedge": "Realistic revenue, funding, or sustainability model for this exact idea",
    "executionVector": "Specific first milestone or pilot group to launch with"
  }
}`;
}

async function callGroqChat(
  apiKey: string,
  model: string,
  prompt: string,
  useJsonFormat: boolean
): Promise<Response> {
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: buildSystemPrompt() },
      {
        role: 'user',
        content: `Analyze this exact idea and produce a tailored market research dossier JSON:\n\n"${prompt}"`
      }
    ],
    temperature: 0.4,
    max_tokens: 2400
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

    const groqApiKey = process.env.GROQ_API_KEY?.trim();
    let lastErrorReason = '';

    if (!groqApiKey) {
      lastErrorReason = 'GROQ_API_KEY is not configured in environment variables.';
    } else {
      const candidateModels = await resolveGroqCandidateModels(groqApiKey);

      for (const model of candidateModels) {
        try {
          let groqResponse = await callGroqChat(groqApiKey, model, prompt, true);

          if (groqResponse.status === 400) {
            const firstErr = await groqResponse.text();
            if (/response_format|json_object|json/i.test(firstErr)) {
              groqResponse = await callGroqChat(groqApiKey, model, prompt, false);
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
            const parsedDossier = parseGroqJsonDossier(rawContent, prompt, model, executionTimeMs);

            if (parsedDossier) {
              res.status(200).json({
                success: true,
                gate: 'GATE_B_GLOBAL',
                source: 'groq_live_api',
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
      notice,
      dossier: buildOfflineOutline(prompt, executionTimeMs, notice)
    });
  } catch (error: any) {
    console.error('[Vercel /api/analyze error]', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: error?.message || 'Failed to process market research request'
    });
  }
}
