import test from 'node:test';
import assert from 'node:assert/strict';
import { determineEngineGate, getLocalPakistanDossier, buildGlobalFallbackDossier } from './engineRouting';
import { PAKISTANI_KEYWORDS } from './engineRouting';

test('determineEngineGate accurately routes Pakistan logistics prompts to Gate A', () => {
  const prompt = 'Develop an AI-driven last-mile delivery and 24-hour instant Cash-on-Delivery (COD) reconciliation engine for e-commerce in Pakistan';
  const gate = determineEngineGate(prompt);
  assert.equal(gate, 'GATE_A_PAKISTAN');
});

test('determineEngineGate routes prompt containing Pakistan keywords to Gate A', () => {
  assert.equal(determineEngineGate('FinTech wallet like SadaPay with Raast integration'), 'GATE_A_PAKISTAN');
  assert.equal(determineEngineGate('E-commerce marketplace competitor to Daraz in Karachi'), 'GATE_A_PAKISTAN');
  assert.equal(determineEngineGate('Last-mile fleet tracking in Lahore with fuel price surges'), 'GATE_A_PAKISTAN');
  assert.equal(determineEngineGate('PostEx competitor with automated invoice reconciliation'), 'GATE_A_PAKISTAN');
});

test('determineEngineGate routes global concepts to Gate B', () => {
  assert.equal(determineEngineGate('AI Copilot for Dental Clinics in Germany'), 'GATE_B_GLOBAL');
  assert.equal(determineEngineGate('Autonomous Freight Drone network across California'), 'GATE_B_GLOBAL');
  assert.equal(determineEngineGate('Cybersecurity SOC analyst assistant for UK banks'), 'GATE_B_GLOBAL');
});

test('getLocalPakistanDossier contains required Pakistan structural friction points', () => {
  const dossier = getLocalPakistanDossier('Logistics delivery and COD delays');
  assert.equal(dossier.gateUsed, 'GATE_A_PAKISTAN');
  assert.ok(dossier.operationalFrictionPoints.length >= 3);

  const categories = dossier.operationalFrictionPoints.map(p => p.category);
  assert.ok(categories.includes('Fuel Inflation'), 'Must cover Fuel Inflation');
  assert.ok(categories.includes('COD Settlement'), 'Must cover COD Settlement');
  assert.ok(categories.includes('Invoice Errors'), 'Must cover Invoice Errors');

  // Verify markdown output contains required explicit headers
  const md = dossier.rawMarkdown;
  assert.ok(md.includes('## Identified Competitors'), 'Markdown must include ## Identified Competitors');
  assert.ok(md.includes('## Operational Friction Points'), 'Markdown must include ## Operational Friction Points');
  assert.ok(md.includes('## Strategic Unfair Advantage'), 'Markdown must include ## Strategic Unfair Advantage');
});

test('buildGlobalFallbackDossier generates honest offline outline with required headers', () => {
  const dossier = buildGlobalFallbackDossier('Autonomous AI Agents for Healthcare Billing');
  assert.equal(dossier.gateUsed, 'GATE_B_GLOBAL');
  assert.equal(dossier.isFallback, true);
  assert.ok(dossier.notice && dossier.notice.length > 0);
  assert.ok(dossier.rawMarkdown.includes('## Identified Competitors'));
  assert.ok(dossier.rawMarkdown.includes('## Operational Friction Points'));
  assert.ok(dossier.rawMarkdown.includes('## Strategic Unfair Advantage'));
  assert.ok(!dossier.rawMarkdown.includes('token caching'), 'Fallback should not inject unrelated SaaS filler');
  assert.ok(dossier.competitors.length >= 3);
});

test('determineEngineGate does not false-match substrings like code or practice', () => {
  assert.equal(determineEngineGate('A website for voting specially for overseas citizens'), 'GATE_B_GLOBAL');
  assert.equal(determineEngineGate('A coding practice platform for students in Canada'), 'GATE_B_GLOBAL');
  assert.equal(determineEngineGate('Instant barcode scanner for retail shops in Germany'), 'GATE_B_GLOBAL');
});

test('parseGroqJsonDossier maps live JSON directly into UI fields and Markdown', async () => {
  const { parseGroqJsonDossier } = await import('./groqParser');
  const sampleJson = JSON.stringify({
    title: 'Overseas Citizen Online Voting Platform',
    targetMarket: 'Global diaspora & expatriate voters',
    executiveSummary: 'Enables verified citizens living abroad to participate securely in national elections.',
    metrics: {
      tamPkrOrUsd: '280M+ eligible diaspora voters',
      projectedCagr: '12% annual civic-tech adoption',
      settlementCycleDays: 'Election cycle / instant ID check',
      marginVulnerabilityIndex: 'High (regulatory & trust)'
    },
    competitors: [
      {
        name: 'Voatz',
        marketShare: 'Early pilot provider',
        coreStrength: 'Mobile biometric verification experience',
        vulnerability: 'Security audit concerns from election researchers'
      }
    ],
    operationalFrictionPoints: [
      {
        title: 'Ballot Secrecy & Tamper Proofing',
        category: 'Security',
        severity: 'CRITICAL',
        description: 'Voters must verify identity without linking ballot choices to their identity.',
        macroImpact: 'Without independent cryptographic audits, governments will not approve rollout.'
      }
    ],
    strategicUnfairAdvantage: {
      coreMoat: 'End-to-end verifiable ballots with open public audits.',
      defensibilityFactors: ['Independent cryptographic verification', 'Embassy partner integrations'],
      unitEconomicsHedge: 'Per-election government SaaS licensing.',
      executionVector: 'Pilot with non-binding diaspora association elections first.'
    }
  });

  const parsed = parseGroqJsonDossier(`\`\`\`json\n${sampleJson}\n\`\`\``, 'voting abroad', 'openai/gpt-oss-120b', 840);
  assert.ok(parsed);
  assert.equal(parsed.isFallback, false);
  assert.equal(parsed.title, 'Overseas Citizen Online Voting Platform');
  assert.equal(parsed.competitors[0].name, 'Voatz');
  assert.equal(parsed.operationalFrictionPoints[0].category, 'Regulatory');
  assert.ok(parsed.rawMarkdown.includes('Voatz'));
  assert.ok(parsed.rawMarkdown.includes('Ballot Secrecy & Tamper Proofing'));
  assert.ok(parsed.rawMarkdown.includes('## Identified Competitors'));
  assert.ok(parsed.rawMarkdown.includes('## Operational Friction Points'));
  assert.ok(parsed.rawMarkdown.includes('## Strategic Unfair Advantage'));
});
