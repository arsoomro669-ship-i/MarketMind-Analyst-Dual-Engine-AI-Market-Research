import { determineEngineGate, getLocalPakistanDossier, buildGlobalFallbackDossier } from './engineRouting';
import { generateMarkdownDossier } from '../data/pakistanMarketData';
import { parseGroqJsonDossier } from './groqParser';
import { fetchTavilyResearch } from './tavilySearch';
import { MarketDossier, EngineGate } from '../types/index';

export interface AnalyzeResult {
  success: boolean;
  gate: EngineGate;
  dossier: MarketDossier;
  source: string;
  liveSearchUsed?: boolean;
  searchNotice?: string;
  notice?: string;
}

const PREFERRED_MODEL_ORDER = [
  'openai/gpt-oss-120b',
  'llama-3.3-70b-versatile',
  'openai/gpt-oss-20b',
  'qwen/qwen3-32b',
  'llama-3.1-8b-instant'
];

const NON_CHAT_MODEL_PATTERN = /(whisper|orpheus|tts|guard|safeguard|embed|vision|prompt-guard|compound)/i;

let cachedModels: { keyHash: string; models: string[]; fetchedAt: number } | null = null;
const MODEL_CACHE_TTL_MS = 10 * 60 * 1000;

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

export async function handleAnalyzeRequest(prompt: string): Promise<AnalyzeResult> {
  const startTime = Date.now();
  const gate = determineEngineGate(prompt);

  // GATE A: Instant Pakistan Local Knowledgebase
  if (gate === 'GATE_A_PAKISTAN') {
    const localDossier = getLocalPakistanDossier(prompt);
    localDossier.executionTimeMs = Date.now() - startTime;
    return {
      success: true,
      gate: 'GATE_A_PAKISTAN',
      dossier: localDossier,
      source: 'local_database'
    };
  }

  // Step 1: Ground research with Tavily Search API (2 parallel queries)
  const tavilyResult = await fetchTavilyResearch(prompt, process.env.TAVILY_API_KEY);
  const searchContext = {
    sources: tavilyResult.sources,
    liveSearchUsed: tavilyResult.liveSearchUsed,
    searchNotice: tavilyResult.searchNotice
  };

  // Step 2: Live Global Mode (Groq Cloud API with dynamic model discovery)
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

        // If model rejects response_format, retry once without strict JSON mode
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
            console.warn(`[MarketMind] Groq model ${model} rejected request: ${lastErrorReason}`);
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
            return {
              success: true,
              gate: 'GATE_B_GLOBAL',
              source: tavilyResult.liveSearchUsed ? 'tavily_groq_live_api' : 'groq_live_api',
              liveSearchUsed: tavilyResult.liveSearchUsed,
              ...(tavilyResult.searchNotice ? { searchNotice: tavilyResult.searchNotice } : {}),
              dossier: parsedDossier
            };
          }

          lastErrorReason = `Model ${model} returned an incomplete or unreadable response.`;
          console.warn(`[MarketMind] ${lastErrorReason}`);
          continue;
        }

        const errorText = await groqResponse.text();
        lastErrorReason = summarizeApiError(groqResponse.status, errorText);
        console.warn(`[MarketMind] Groq model ${model} failed: ${lastErrorReason}`);

        if (groqResponse.status === 401 || groqResponse.status === 403) {
          break;
        }
      } catch (err) {
        lastErrorReason = err instanceof Error ? err.message : 'Network error reaching Groq API.';
        console.warn(`[MarketMind] Failed calling Groq model ${model}:`, lastErrorReason);
      }
    }
  }

  // Honest fallback notice explaining why live AI did not run
  const executionTimeMs = Date.now() - startTime;
  const notice = !groqApiKey
    ? 'Live AI is unavailable because GROQ_API_KEY is not set on the server. Showing an offline placeholder outline instead.'
    : `Live AI could not complete this request (${lastErrorReason}). Showing an offline placeholder outline instead.`;

  const fallbackDossier = buildGlobalFallbackDossier(prompt, executionTimeMs, notice);
  fallbackDossier.verifiedSources = tavilyResult.sources;
  fallbackDossier.liveSearchUsed = tavilyResult.liveSearchUsed;
  if (tavilyResult.searchNotice) {
    fallbackDossier.searchNotice = tavilyResult.searchNotice;
  }
  fallbackDossier.rawMarkdown = generateMarkdownDossier(fallbackDossier);

  return {
    success: true,
    gate: 'GATE_B_GLOBAL',
    source: groqApiKey ? 'groq_resilience_fallback' : 'structural_simulation',
    liveSearchUsed: tavilyResult.liveSearchUsed,
    ...(tavilyResult.searchNotice ? { searchNotice: tavilyResult.searchNotice } : {}),
    notice,
    dossier: fallbackDossier
  };
}
