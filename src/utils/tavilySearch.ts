import { VerifiedSource } from '../types/index';

export interface TavilySearchItem {
  title?: string;
  url?: string;
  content?: string;
  score?: number;
}

export interface TavilySearchResponse {
  query?: string;
  answer?: string;
  results?: TavilySearchItem[];
}

export interface TavilyResearchResult {
  contextBlock: string;
  sources: VerifiedSource[];
  liveSearchUsed: boolean;
  searchNotice?: string;
}

const TAVILY_ENDPOINT = 'https://api.tavily.com/search';
const TAVILY_TIMEOUT_MS = 12000;

export function buildTavilyQueries(topic: string): [string, string] {
  const cleanTopic = topic.trim().replace(/\s+/g, ' ').slice(0, 260);
  return [
    `${cleanTopic} market size TAM CAGR report 2025 2026`,
    `${cleanTopic} top competitors startups companies pricing`
  ];
}

export function sanitizeHttpUrl(rawUrl: unknown): string | null {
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

export function formatResearchContext(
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
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : safeUrl;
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

      lines.push(`- **Source:** ${title}\n  - URL: ${safeUrl}${snippet ? `\n  - Snippet: ${snippet}` : ''}`);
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
  apiKey: string,
  fetchImpl: typeof fetch
): Promise<{ query: string; data: TavilySearchResponse }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TAVILY_TIMEOUT_MS);

  try {
    const response = await fetchImpl(TAVILY_ENDPOINT, {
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

export async function fetchTavilyResearch(
  topic: string,
  apiKey?: string,
  fetchImpl: typeof fetch = fetch
): Promise<TavilyResearchResult> {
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
    queries.map((query) => runSingleTavilySearch(query, trimmedKey, fetchImpl))
  );

  const succeeded: Array<{ query: string; data: TavilySearchResponse }> = [];
  const errors: string[] = [];

  for (const result of settled) {
    if (result.status === 'fulfilled') {
      succeeded.push(result.value);
    } else {
      const msg = result.reason instanceof Error ? result.reason.message : 'Tavily search failed';
      errors.push(msg);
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
