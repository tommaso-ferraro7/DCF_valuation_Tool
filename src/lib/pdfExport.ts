import type { DCFInputs } from "./dcf";
import type { DCFResult, OperatingRow } from "./dcf";
import { formatCurrency, formatNumber, formatPercent, formatMillions } from "./formatters";
import { currencyMismatchWarning } from "./currency";

// Everything exported (PDF and clipboard) is in English on purpose, whatever the UI language.

export const modelName = (r: DCFResult): string => (r.valuationMode === "fcff" ? "Operating (FCFF)" : "Simple FCF");

// Rows of the "Input" table. unitM is the money unit label, e.g. "USD M".
export const inputRows = (inputs: DCFInputs, r: DCFResult, unitM: string): string[][] => {
  const cashFlowInputs =
    r.valuationMode === "fcff"
      ? [
          [`Base-Year Revenue (${unitM})`, formatNumber(inputs.baseRevenue, 0)],
          ["Revenue Growth Y1 -> Y5 (%)", `${formatPercent(inputs.revenueGrowthStart)} -> ${formatPercent(inputs.revenueGrowthEnd)}`],
          ["EBIT Margin Y1 -> Y5 (%)", `${formatPercent(inputs.ebitMarginStart)} -> ${formatPercent(inputs.ebitMarginEnd)}`],
          ["D&A (% of revenue)", formatPercent(inputs.daPctRevenue)],
          ["Capex (% of revenue)", formatPercent(inputs.capexPctRevenue)],
          ["NWC (% of revenue)", formatPercent(inputs.nwcPctRevenue)],
          ["Tax Rate (%)", formatPercent(inputs.taxRate)],
        ]
      : [
          [`Base FCF (${unitM})`, formatNumber(inputs.baseFCF, 0)],
          ["FCF Growth (%)", formatPercent(inputs.fcfGrowthRate)],
        ];
  return [
    ["Model", modelName(r)],
    ...cashFlowInputs,
    ["WACC (%)", formatPercent(inputs.wacc)],
    ["Terminal Growth (%)", formatPercent(inputs.terminalGrowthRate)],
    [`Net Debt (${unitM})`, formatNumber(inputs.netDebt, 0)],
    ["Shares Outstanding (M)", formatNumber(inputs.sharesOutstanding, 0)],
    ["Convention", inputs.useMidYear ? "Mid-year" : "End-of-year"],
  ];
};

// Operating build-up (FCFF mode): one row per line item, years as columns. Empty in simple mode.
export const operatingRows = (r: DCFResult): string[][] => {
  if (!r.operating) return [];
  const line = (label: string, f: (o: OperatingRow) => string) => [label, ...r.operating!.map(f)];
  return [
    line("Revenue", (o) => formatNumber(o.revenue, 0)),
    line("Growth (%)", (o) => formatNumber(o.revenueGrowth, 1)),
    line("EBIT", (o) => formatNumber(o.ebit, 0)),
    line("EBIT margin (%)", (o) => formatNumber(o.ebitMargin, 1)),
    line("Taxes", (o) => formatNumber(-o.taxes, 0)),
    line("NOPAT", (o) => formatNumber(o.nopat, 0)),
    line("+ D&A", (o) => formatNumber(o.da, 0)),
    line("- Capex", (o) => formatNumber(-o.capex, 0)),
    line("- Change in NWC", (o) => formatNumber(-o.deltaNwc, 0)),
    line("= FCFF", (o) => formatNumber(o.fcff, 0)),
  ];
};

export const TAX_NOTE = "Taxes only on positive EBIT, no loss carry-forward (simplification).";

const tvShareText = (r: DCFResult) => formatPercent(r.tvShareOfEV, 1);
const multipleText = (r: DCFResult) => (r.impliedTvMultiple === null ? "n/a" : `${formatNumber(r.impliedTvMultiple, 1)}x`);

// Rows of the "Summary" table. millions formats an amount, e.g. "USD 1,234M".
export const summaryRows = (r: DCFResult, millions: (n: number) => string): string[][] => [
  ["Sum of PV (Y1–5)", millions(r.sumPV)],
  ["Terminal Value", millions(r.terminalValue)],
  ["PV of Terminal Value", millions(r.pvTerminalValue)],
  ["Enterprise Value", millions(r.enterpriseValue)],
  ["Net Debt", millions(r.netDebt)],
  ["Equity Value", millions(r.equityValue)],
  ["TV Share of EV", tvShareText(r)],
  ...(r.valuationMode === "fcff" ? [["Implied TV / EBITDA Y5", multipleText(r)]] : []),
];

export const exportPDF = async (inputs: DCFInputs, result: DCFResult) => {
  // Load jsPDF only when the user exports, to keep it out of the initial bundle.
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF();
  // The PDF shows the ISO code ("USD 12.34", "FCF (USD M)") instead of the symbol:
  // jsPDF's built-in fonts may not contain every currency symbol.
  const code = inputs.currency ?? "";
  const money = (n: number, decimals: number) => (code ? `${code} ` : "") + formatNumber(n, decimals);
  const millions = (n: number) => money(n, 0) + "M";
  const unitM = code ? `${code} M` : "M";
  const date = new Date().toLocaleDateString();

  doc.setFontSize(18);
  doc.text("DCF Valuation Report", 14, 18);
  doc.setFontSize(11);
  doc.setTextColor(100);
  doc.text(`${inputs.companyName} • ${inputs.industry} • ${date}`, 14, 25);
  doc.setTextColor(0);

  // The PDF is in English, so the warning uses the English text.
  const mismatch = currencyMismatchWarning("en", inputs.currency, inputs.financialCurrency);
  let startY = 32;
  if (mismatch) {
    doc.setFontSize(9);
    doc.setTextColor(180, 0, 0);
    const lines = doc.splitTextToSize(mismatch, 182);
    doc.text(lines, 14, 31);
    doc.setTextColor(0);
    startY = 31 + lines.length * 4 + 3;
  }

  autoTable(doc, {
    startY,
    head: [["Key Metric", "Value"]],
    body: [
      ["Intrinsic Value / Share", money(result.intrinsicValuePerShare, 2)],
      ["Current Market Price", money(inputs.currentPrice, 2)],
      ["Upside / Downside", formatPercent(result.upsideDownside)],
      ["Verdict", result.verdict.replace(/_/g, " ")],
    ],
    styles: { font: "courier", fontSize: 10 },
    headStyles: { fillColor: [10, 10, 10] },
  });

  autoTable(doc, {
    head: [["Input", "Value"]],
    body: inputRows(inputs, result, unitM),
    styles: { font: "courier", fontSize: 10 },
    headStyles: { fillColor: [10, 10, 10] },
  });

  if (result.operating) {
    autoTable(doc, {
      head: [[`Operating build-up (${unitM})`, ...result.operating.map((o) => `Y${o.year}`)]],
      body: [
        ...operatingRows(result),
        [{ content: TAX_NOTE, colSpan: 6, styles: { fontSize: 8, textColor: 100 } }],
      ],
      styles: { font: "courier", fontSize: 9, halign: "right" },
      columnStyles: { 0: { halign: "left" } },
      headStyles: { fillColor: [10, 10, 10] },
    });
  }

  autoTable(doc, {
    head: [["Year", `${result.valuationMode === "fcff" ? "FCFF" : "FCF"} (${unitM})`, "Discount Factor", `PV of FCF (${unitM})`]],
    body: [
      ...result.rows.map((r) => [
        String(r.year),
        formatNumber(r.fcf, 0),
        formatNumber(r.discountFactor, 4),
        formatNumber(r.pvFCF, 0),
      ]),
      ["TV", "", "", formatNumber(result.pvTerminalValue, 0)],
      ["EV", "", "", formatNumber(result.enterpriseValue, 0)],
    ],
    styles: { font: "courier", fontSize: 10 },
    headStyles: { fillColor: [10, 10, 10] },
  });

  autoTable(doc, {
    head: [["Summary", "Value"]],
    body: summaryRows(result, millions),
    styles: { font: "courier", fontSize: 10 },
    headStyles: { fillColor: [10, 10, 10] },
  });

  const pageH = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("Generated by DCF Valuation Tool. For informational purposes only.", 14, pageH - 8);

  doc.save(`DCF_${inputs.companyName.replace(/\s+/g, "_")}.pdf`);
};

export const clipboardText = (inputs: DCFInputs, result: DCFResult): string =>
  [
    `DCF Valuation — ${inputs.companyName}`,
    `Model: ${modelName(result)}`,
    `Intrinsic Value/Share: ${formatCurrency(result.intrinsicValuePerShare, 2, inputs.currency)}`,
    `Current Price: ${formatCurrency(inputs.currentPrice, 2, inputs.currency)}`,
    `Upside/Downside: ${formatPercent(result.upsideDownside)}`,
    `Verdict: ${result.verdict.replace(/_/g, " ")}`,
    `Enterprise Value: ${formatMillions(result.enterpriseValue, 0, inputs.currency)}`,
    `Equity Value: ${formatMillions(result.equityValue, 0, inputs.currency)}`,
    `WACC: ${formatPercent(inputs.wacc)} • TGR: ${formatPercent(inputs.terminalGrowthRate)}`,
    `TV Share of EV: ${tvShareText(result)}`,
    ...(result.valuationMode === "fcff" ? [`Implied TV / EBITDA Y5: ${multipleText(result)}`] : []),
  ].join("\n");

export const exportResultsToClipboard = async (inputs: DCFInputs, result: DCFResult) => {
  await navigator.clipboard.writeText(clipboardText(inputs, result));
};
