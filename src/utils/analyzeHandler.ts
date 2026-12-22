import { determineEngineGate, getLocalPakistanDossier, buildGlobalFallbackDossier } from './engineRouting';
import { parseGroqJsonDossier } from './groqParser';
import { MarketDossier, EngineGate } from '../types/index';

export interface AnalyzeResult {
  success: boolean;
  gate: EngineGate;
  dossier: MarketDossier;
  source: string;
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

function buildSystemPrompt(): string {
  return `You are MarketMind Analyst, a sharp, domain-specific market research analyst.
Interpret the user's business, product, or website idea directly—even if it contains typos or shorthand (for example, "vounting" means "voting", "foreig" means "foreign / overseas citizens").
Your entire analysis MUST be specific to the exact idea, industry, and audience described by the user. NEVER output generic B2B SaaS filler about "token caching", "ad saturation", "Stripe / SEPA / FedNow", or "Incumbent Category Leaders" unless the user explicitly asked about SaaS, ads, or payments.

Respond with a single valid JSON object (no markdown outside the JSON) matching this exact schema:
{
  "title": "Concise, specific report title for the user's exact idea",
  "targetMarket": "Specific geography and target user segment (e.g., 'Global diaspora & overseas citizens')",
  "executiveSummary": "3-4 crisp sentences analyzing the real opportunity, audience need, and key challenge specifically for this idea.",
  "metrics": {
    "tamPkrOrUsd": "Realistic estimated market size or addressable user base with units",
    "projectedCagr": "Estimated growth rate or adoption trend with timeframe",
    "settlementCycleDays": "Most relevant rollout, transaction, or operational cycle for this domain (e.g., 'Election cycle / instant identity check' or '1-2 day payout')",
    "marginVulnerabilityIndex": "Short risk level with the specific main driver (e.g., 'High (trust & regulation)')"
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

  // GATE B: Live Global Mode (Groq Cloud API with dynamic model discovery)
  const groqApiKey = process.env.GROQ_API_KEY?.trim();
  let lastErrorReason = '';

  if (!groqApiKey) {
    lastErrorReason = 'GROQ_API_KEY is not configured in environment variables.';
  } else {
    const candidateModels = await resolveGroqCandidateModels(groqApiKey);

    for (const model of candidateModels) {
      try {
        let groqResponse = await callGroqChat(groqApiKey, model, prompt, true);

        // If model rejects response_format, retry once without strict JSON mode
        if (groqResponse.status === 400) {
          const firstErr = await groqResponse.text();
          if (/response_format|json_object|json/i.test(firstErr)) {
            groqResponse = await callGroqChat(groqApiKey, model, prompt, false);
          } else {
            lastErrorReason = summarizeApiError(400, firstErr);
            console.warn(`[MarketMind] Groq model ${model} rejected request: ${lastErrorReason}`);
            // Try next model if decommissioned / unavailable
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
            return {
              success: true,
              gate: 'GATE_B_GLOBAL',
              source: 'groq_live_api',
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

        // Stop early on auth errors — trying other models won't fix an invalid key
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

  return {
    success: true,
    gate: 'GATE_B_GLOBAL',
    source: groqApiKey ? 'groq_resilience_fallback' : 'structural_simulation',
    notice,
    dossier: fallbackDossier
  };
}
