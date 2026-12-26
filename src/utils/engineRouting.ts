import { EngineGate, MarketDossier } from '../types/index';
import {
  PAKISTAN_LOGISTICS_CASE,
  PAKISTAN_FINTECH_CASE,
  buildDynamicPakistanDossier,
  generateMarkdownDossier
} from '../data/pakistanMarketData';

export const PAKISTANI_KEYWORDS = [
  'pakistan',
  'pakistani',
  'pkr',
  'careem',
  'daraz',
  'sadapay',
  'nayapay',
  'bykea',
  'karachi',
  'lahore',
  'islamabad',
  'rawalpindi',
  'faisalabad',
  'peshawar',
  'multan',
  'postex',
  'trax',
  'tcs',
  'leopards courier',
  'leopards',
  'easypaisa',
  'jazzcash',
  'call courier',
  'raast',
  'fbr',
  'srb',
  'pra',
  'kibor',
  'sbp',
  'cash on delivery',
  'cod'
];

/**
 * Evaluates whether input prompt triggers Gate A (Pakistan Local Cache)
 * or Gate B (Live Groq LLaMA-3 Global Engine).
 */
export function determineEngineGate(prompt: string): EngineGate {
  if (!prompt || typeof prompt !== 'string') {
    return 'GATE_B_GLOBAL';
  }

  const normalized = prompt.toLowerCase();

  // Check if matches preset case prompts exactly or closely
  if (
    normalized.includes('logistics') && (normalized.includes('cod') || normalized.includes('pakistan')) ||
    normalized.includes('fintech') && (normalized.includes('raast') || normalized.includes('pakistan'))
  ) {
    return 'GATE_A_PAKISTAN';
  }

  // Check Pakistani keywords with strict word boundaries so words like "code" or "practice" never trigger Gate A
  const hasKeyword = PAKISTANI_KEYWORDS.some((kw) => {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    return regex.test(normalized);
  });

  if (hasKeyword) {
    return 'GATE_A_PAKISTAN';
  }

  return 'GATE_B_GLOBAL';
}

/**
 * Fetches Gate A dossier instantly from local static memory.
 */
export function getLocalPakistanDossier(prompt: string): MarketDossier {
  const normalized = prompt.toLowerCase();

  if (normalized.includes('logistics') || normalized.includes('courier') || normalized.includes('delivery')) {
    return {
      ...PAKISTAN_LOGISTICS_CASE.dossier,
      timestamp: new Date().toISOString()
    };
  }

  if (normalized.includes('fintech') || normalized.includes('invoice') || normalized.includes('banking') || normalized.includes('raast')) {
    return {
      ...PAKISTAN_FINTECH_CASE.dossier,
      timestamp: new Date().toISOString()
    };
  }

  return buildDynamicPakistanDossier(prompt);
}

/**
 * Builds an honest offline outline for Global queries (Gate B)
 * when the live Groq API is unavailable or unconfigured.
 */
export function buildGlobalFallbackDossier(
  prompt: string,
  executionTimeMs = 1250,
  notice?: string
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
    executiveSummary: `This is an offline placeholder outline for "${topic}". Connect a valid GROQ_API_KEY in your server environment and redeploy to generate real, idea-specific market research, named competitors, regulatory risks, and strategy directly tailored to your concept.`,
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
    isFallback: true,
    notice:
      notice ||
      'Live AI is currently unavailable. Showing an offline placeholder outline instead of live research.',
    rawMarkdown: ''
  };

  dossier.rawMarkdown = generateMarkdownDossier(dossier);
  return dossier;
}

/**
 * Bundles raw canvas markdown text into a downloadable .md file using the Blob constructor
 */
export function downloadMarkdownDossier(markdownContent: string, title: string = 'MarketMind_Dossier'): void {
  const cleanTitle = title.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  const filename = `${cleanTitle}_${Date.now()}.md`;
  const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
