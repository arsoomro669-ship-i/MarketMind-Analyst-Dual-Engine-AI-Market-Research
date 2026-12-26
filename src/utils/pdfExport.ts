import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { MarketDossier } from '../types/index';

const PAGE_MARGIN_X = 16;
const PAGE_TOP_Y = 16;
const FOOTER_SAFE_HEIGHT = 16;

// Executive white-paper palette (always light & print-ready)
const COLORS = {
  white: [255, 255, 255] as [number, number, number],
  navy: [15, 23, 42] as [number, number, number],
  ink: [17, 24, 39] as [number, number, number],
  body: [55, 65, 81] as [number, number, number],
  muted: [107, 114, 128] as [number, number, number],
  border: [226, 232, 240] as [number, number, number],
  surface: [248, 250, 252] as [number, number, number],
  accent: [2, 132, 199] as [number, number, number],
  accentLight: [56, 189, 248] as [number, number, number],
  accentTint: [240, 249, 255] as [number, number, number],
  amberBg: [255, 251, 235] as [number, number, number],
  amberBorder: [252, 211, 77] as [number, number, number],
  amberText: [146, 64, 14] as [number, number, number],
  critical: [185, 28, 28] as [number, number, number],
  high: [180, 83, 9] as [number, number, number],
  medium: [3, 105, 161] as [number, number, number]
};

function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Normalizes punctuation and strips unsupported emoji/non-Latin1 glyphs so
 * standard PDF Helvetica renders clean, legible text without garbled boxes.
 */
export function sanitizePdfText(value: string | undefined | null): string {
  if (!value) return '';
  return String(value)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '\u00B7')
    .replace(/\u2192/g, '->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Generates a clean, date-stamped PDF filename from the report title.
 * Example: ai_receptionist_agent_market_dossier_2026-12-26.pdf
 */
export function buildPdfFilename(title: string, timestamp?: string): string {
  const dateObj = timestamp ? new Date(timestamp) : new Date();
  const validDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;
  const datePart = validDate.toISOString().slice(0, 10);

  let slug = sanitizePdfText(title)
    .toLowerCase()
    .replace(/^(offline outline|market research|market intelligence dossier)\s*:\s*/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');

  if (!slug) slug = 'report';
  if (slug.length > 52) {
    slug = slug.slice(0, 52).replace(/_+$/g, '');
  }

  const suffix = slug.endsWith('market_dossier') ? datePart : `market_dossier_${datePart}`;
  return `${slug}_${suffix}.pdf`;
}

function getEngineSearchSummary(dossier: MarketDossier): string {
  if (dossier.gateUsed === 'GATE_A_PAKISTAN') {
    return 'Pakistan Market Dataset (Preloaded Local Cache)';
  }
  if (dossier.isFallback) {
    return dossier.liveSearchUsed
      ? 'Offline Outline + Tavily Web Search'
      : 'Offline Outline (Live AI unavailable)';
  }
  if (dossier.liveSearchUsed) {
    const count = (dossier.verifiedSources || []).filter((s) => isSafeHttpUrl(s.url)).length;
    return `Groq + Tavily Live Search (${count} verified sources)`;
  }
  return 'Groq Live AI (Web search unavailable)';
}

function getSeverityColor(severity: string): [number, number, number] {
  if (severity === 'CRITICAL') return COLORS.critical;
  if (severity === 'HIGH') return COLORS.high;
  return COLORS.medium;
}

/**
 * Exports a MarketDossier as an executive-ready, print-styled A4 white-paper PDF
 * fully on the client side using jsPDF + jspdf-autotable (works reliably on Vercel
 * and avoids Tailwind v4 oklch() stylesheet parsing issues).
 */
export async function exportDossierToPdf(dossier: MarketDossier): Promise<string> {
  // Yield briefly so the UI renders "Generating PDF..." before building the document
  await new Promise((resolve) => setTimeout(resolve, 60));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN_X * 2;
  const maxY = pageHeight - FOOTER_SAFE_HEIGHT;

  let cursorY = 0;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > maxY) {
      doc.addPage();
      cursorY = PAGE_TOP_Y;
    }
  };

  const drawSectionHeading = (title: string, subtitle?: string) => {
    // Keep heading attached to at least ~22mm of following content
    ensureSpace(24);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...COLORS.navy);
    doc.text(sanitizePdfText(title), PAGE_MARGIN_X, cursorY);

    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...COLORS.muted);
      doc.text(sanitizePdfText(subtitle), pageWidth - PAGE_MARGIN_X, cursorY, { align: 'right' });
    }

    cursorY += 2.2;
    doc.setDrawColor(...COLORS.accent);
    doc.setLineWidth(0.5);
    doc.line(PAGE_MARGIN_X, cursorY, PAGE_MARGIN_X + 18, cursorY);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.2);
    doc.line(PAGE_MARGIN_X + 18, cursorY, pageWidth - PAGE_MARGIN_X, cursorY);
    cursorY += 5.5;
  };

  // --- 1. Styled Executive Header Banner ---
  const cleanTitle = sanitizePdfText(dossier.title);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  const titleLines = doc.splitTextToSize(cleanTitle, contentWidth - 4) as string[];
  const titleBlockHeight = titleLines.length * 6.8;

  const formattedDate = new Date(dossier.timestamp).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });
  const engineSummary = sanitizePdfText(getEngineSearchSummary(dossier));
  const targetMarket = sanitizePdfText(dossier.targetMarket);

  const bannerHeight = 28 + titleBlockHeight + 10;

  doc.setFillColor(...COLORS.navy);
  doc.rect(0, 0, pageWidth, bannerHeight, 'F');

  // Subtle accent bar along bottom edge of banner
  doc.setFillColor(...COLORS.accentLight);
  doc.rect(0, bannerHeight - 1.2, pageWidth, 1.2, 'F');

  // Brand eyebrow
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.accentLight);
  doc.text('MARKETMIND-ANALYST  \u00B7  MARKET INTELLIGENCE DOSSIER', PAGE_MARGIN_X, 13);

  // Report title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.white);
  doc.text(titleLines, PAGE_MARGIN_X, 23);

  // Metadata strip inside banner
  const metaY = 23 + titleBlockHeight + 3;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Generated: ${formattedDate}   \u00B7   ${engineSummary}`, PAGE_MARGIN_X, metaY);
  doc.setTextColor(148, 163, 184);
  doc.text(`Target Market: ${targetMarket}`, PAGE_MARGIN_X, metaY + 5);

  cursorY = bannerHeight + 9;

  // Notice callout if fallback or live search unavailable
  const noticeText = dossier.isFallback
    ? dossier.notice
    : dossier.searchNotice;
  if (noticeText) {
    const cleanNotice = sanitizePdfText(noticeText);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const noticeLines = doc.splitTextToSize(cleanNotice, contentWidth - 10) as string[];
    const boxH = noticeLines.length * 4 + 6;
    ensureSpace(boxH + 4);
    doc.setFillColor(...COLORS.amberBg);
    doc.setDrawColor(...COLORS.amberBorder);
    doc.setLineWidth(0.3);
    doc.roundedRect(PAGE_MARGIN_X, cursorY, contentWidth, boxH, 1.5, 1.5, 'FD');
    doc.setTextColor(...COLORS.amberText);
    doc.text(noticeLines, PAGE_MARGIN_X + 5, cursorY + 4.8);
    cursorY += boxH + 7;
  }

  // --- 2. Executive Summary ---
  drawSectionHeading('Executive Summary');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.body);
  const summaryLines = doc.splitTextToSize(sanitizePdfText(dossier.executiveSummary), contentWidth) as string[];
  for (const line of summaryLines) {
    ensureSpace(5);
    doc.text(line, PAGE_MARGIN_X, cursorY);
    cursorY += 4.6;
  }
  cursorY += 6;

  // --- 3. Market Sizing & Key Metrics (2x2 non-splitting card grid) ---
  drawSectionHeading('Market Sizing & Key Metrics');
  const metricGap = 4;
  const metricCardW = (contentWidth - metricGap) / 2;
  const metricItems = [
    { label: 'TOTAL ADDRESSABLE MARKET (TAM)', value: dossier.metrics.tamPkrOrUsd },
    { label: 'PROJECTED GROWTH (CAGR)', value: dossier.metrics.projectedCagr },
    { label: 'OPERATIONAL / SETTLEMENT CYCLE', value: dossier.metrics.settlementCycleDays },
    { label: 'MARGIN VULNERABILITY / RISK', value: dossier.metrics.marginVulnerabilityIndex }
  ];

  const rows: Array<Array<{ label: string; value: string; lines: string[] }>> = [];
  for (let i = 0; i < metricItems.length; i += 2) {
    const pair = metricItems.slice(i, i + 2).map((item) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      const lines = doc.splitTextToSize(sanitizePdfText(item.value), metricCardW - 8) as string[];
      return { ...item, lines };
    });
    rows.push(pair);
  }

  for (const pair of rows) {
    const maxLines = Math.max(...pair.map((p) => p.lines.length));
    const cardH = Math.max(16, 10 + maxLines * 4.2);
    ensureSpace(cardH + 3);

    pair.forEach((item, colIdx) => {
      const x = PAGE_MARGIN_X + colIdx * (metricCardW + metricGap);
      doc.setFillColor(...COLORS.surface);
      doc.setDrawColor(...COLORS.border);
      doc.setLineWidth(0.25);
      doc.roundedRect(x, cursorY, metricCardW, cardH, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...COLORS.muted);
      doc.text(item.label, x + 4, cursorY + 5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...COLORS.ink);
      doc.text(item.lines, x + 4, cursorY + 10);
    });

    cursorY += cardH + metricGap;
  }
  cursorY += 4;

  // --- 4. Competitor Comparison Table ---
  drawSectionHeading('Competitor Comparison Table', `${dossier.competitors.length} key players`);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: PAGE_MARGIN_X, right: PAGE_MARGIN_X, bottom: FOOTER_SAFE_HEIGHT + 2 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    head: [['Competitor', 'Share / Positioning', 'Core Strength', 'Gap / Vulnerability']],
    body: dossier.competitors.map((c) => [
      sanitizePdfText(c.name),
      sanitizePdfText(c.marketShare),
      sanitizePdfText(c.coreStrength),
      sanitizePdfText(c.vulnerability)
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 3.2,
      textColor: COLORS.body,
      lineColor: COLORS.border,
      lineWidth: 0.2,
      overflow: 'linebreak',
      valign: 'top'
    },
    headStyles: {
      fillColor: COLORS.navy,
      textColor: COLORS.white,
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 3.5
    },
    alternateRowStyles: {
      fillColor: COLORS.surface
    },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold', textColor: COLORS.ink },
      1: { cellWidth: 36 },
      2: { cellWidth: 54 },
      3: { cellWidth: 54 }
    }
  });

  const lastTableY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  cursorY = (lastTableY || cursorY) + 9;

  // --- 5. Operational Friction Points (non-splitting cards) ---
  drawSectionHeading('Operational Friction Points', 'Key market challenges');

  for (const item of dossier.operationalFrictionPoints) {
    const cleanTitleText = sanitizePdfText(item.title);
    const cleanCategory = sanitizePdfText(item.category);
    const cleanDesc = sanitizePdfText(item.description);
    const cleanImpact = sanitizePdfText(`Business impact: ${item.macroImpact}`);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const cardTitleLines = doc.splitTextToSize(cleanTitleText, contentWidth - 10) as string[];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const descLines = doc.splitTextToSize(cleanDesc, contentWidth - 10) as string[];
    doc.setFontSize(8);
    const impactLines = doc.splitTextToSize(cleanImpact, contentWidth - 10) as string[];

    const cardH =
      8 +
      cardTitleLines.length * 4.4 +
      1.5 +
      descLines.length * 3.9 +
      2 +
      impactLines.length * 3.7 +
      4;

    ensureSpace(cardH + 3);

    doc.setFillColor(...COLORS.white);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(PAGE_MARGIN_X, cursorY, contentWidth, cardH, 1.5, 1.5, 'FD');

    const sevColor = getSeverityColor(item.severity);
    doc.setFillColor(...sevColor);
    doc.rect(PAGE_MARGIN_X, cursorY + 1.5, 1.2, cardH - 3, 'F');

    let innerY = cursorY + 5.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...sevColor);
    const sevLabel = `${sanitizePdfText(item.severity)} PRIORITY`;
    doc.text(sevLabel, PAGE_MARGIN_X + 5, innerY);

    const sevWidth = doc.getTextWidth(sevLabel);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLORS.muted);
    doc.text(`  \u00B7  ${cleanCategory}`, PAGE_MARGIN_X + 5 + sevWidth, innerY);

    innerY += 4.8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(cardTitleLines, PAGE_MARGIN_X + 5, innerY);
    innerY += cardTitleLines.length * 4.4 + 1;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.body);
    doc.text(descLines, PAGE_MARGIN_X + 5, innerY);
    innerY += descLines.length * 3.9 + 1.8;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.muted);
    doc.text(impactLines, PAGE_MARGIN_X + 5, innerY);

    cursorY += cardH + 3.5;
  }
  cursorY += 4.5;

  // --- 6. Go-to-Market Strategy & Strategic Advantage ---
  drawSectionHeading('Go-to-Market Strategy & Strategic Advantage');

  const moatLines = doc.splitTextToSize(
    sanitizePdfText(dossier.strategicUnfairAdvantage.coreMoat),
    contentWidth - 10
  ) as string[];
  const factorBlocks = dossier.strategicUnfairAdvantage.defensibilityFactors.map((f) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    return doc.splitTextToSize(`- ${sanitizePdfText(f)}`, contentWidth - 12) as string[];
  });
  const halfW = (contentWidth - 16) / 2;
  doc.setFontSize(8.2);
  const unitLines = doc.splitTextToSize(
    sanitizePdfText(dossier.strategicUnfairAdvantage.unitEconomicsHedge),
    halfW
  ) as string[];
  const execLines = doc.splitTextToSize(
    sanitizePdfText(dossier.strategicUnfairAdvantage.executionVector),
    halfW
  ) as string[];

  const factorsHeight = factorBlocks.reduce((sum, lines) => sum + lines.length * 3.9 + 1.2, 0);
  const bottomRowHeight = Math.max(unitLines.length, execLines.length) * 3.8 + 6;
  const strategyBoxH = 10 + moatLines.length * 4.4 + 6 + factorsHeight + 6 + bottomRowHeight + 4;

  ensureSpace(strategyBoxH + 2);

  doc.setFillColor(...COLORS.accentTint);
  doc.setDrawColor(186, 230, 253);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE_MARGIN_X, cursorY, contentWidth, strategyBoxH, 1.5, 1.5, 'FD');

  let sy = cursorY + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.accent);
  doc.text('RECOMMENDED POSITIONING FOR A NEW ENTRANT', PAGE_MARGIN_X + 5, sy);
  sy += 4.8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.navy);
  doc.text(moatLines, PAGE_MARGIN_X + 5, sy);
  sy += moatLines.length * 4.4 + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.muted);
  doc.text('DEFENSIBILITY PILLARS', PAGE_MARGIN_X + 5, sy);
  sy += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.body);
  for (const lines of factorBlocks) {
    doc.text(lines, PAGE_MARGIN_X + 6, sy);
    sy += lines.length * 3.9 + 1.2;
  }

  sy += 2.5;
  doc.setDrawColor(186, 230, 253);
  doc.setLineWidth(0.2);
  doc.line(PAGE_MARGIN_X + 5, sy, pageWidth - PAGE_MARGIN_X - 5, sy);
  sy += 4.5;

  const col2X = PAGE_MARGIN_X + 5 + halfW + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...COLORS.muted);
  doc.text('RECOMMENDED UNIT ECONOMICS', PAGE_MARGIN_X + 5, sy);
  doc.text('RECOMMENDED FIRST STEP', col2X, sy);
  sy += 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.ink);
  doc.text(unitLines, PAGE_MARGIN_X + 5, sy);
  doc.text(execLines, col2X, sy);

  cursorY += strategyBoxH + 8;

  // --- 7. Verified Sources (clickable hyperlinks) ---
  const safeSources = (dossier.verifiedSources || []).filter((s) => s && isSafeHttpUrl(s.url));
  if (safeSources.length > 0 || dossier.gateUsed === 'GATE_B_GLOBAL') {
    drawSectionHeading(
      'Verified Sources',
      safeSources.length > 0 ? `${safeSources.length} verified web sources` : 'No live URLs attached'
    );

    if (safeSources.length > 0) {
      safeSources.forEach((source, idx) => {
        const displayTitle = sanitizePdfText(source.title || source.url);
        const titleWrapped = doc.splitTextToSize(`${idx + 1}. ${displayTitle}`, contentWidth - 4) as string[];
        const urlDisplay = source.url.length > 92 ? `${source.url.slice(0, 89)}...` : source.url;
        const blockH = titleWrapped.length * 4 + 4.5;

        ensureSpace(blockH + 2);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...COLORS.ink);
        doc.text(titleWrapped, PAGE_MARGIN_X, cursorY);
        cursorY += titleWrapped.length * 3.9;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(...COLORS.accent);
        doc.textWithLink(urlDisplay, PAGE_MARGIN_X + 4, cursorY, { url: source.url });
        cursorY += 5.2;
      });
    } else {
      ensureSpace(10);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...COLORS.muted);
      doc.text(
        'Live web search was unavailable for this report, so no external Tavily URLs were attached.',
        PAGE_MARGIN_X,
        cursorY
      );
      cursorY += 6;
    }
  }

  // --- Subtle Page Footers on Every Page ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerLineY = pageHeight - 11.5;
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.2);
    doc.line(PAGE_MARGIN_X, footerLineY, pageWidth - PAGE_MARGIN_X, footerLineY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      'MarketMind-Analyst \u00B7 Confidential Market Dossier',
      PAGE_MARGIN_X,
      pageHeight - 7
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - PAGE_MARGIN_X,
      pageHeight - 7,
      { align: 'right' }
    );
  }

  const filename = buildPdfFilename(dossier.title, dossier.timestamp);
  doc.save(filename);
  return filename;
}
