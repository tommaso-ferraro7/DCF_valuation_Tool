import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Clipboard, FileDown } from "lucide-react";
import type { DCFInputs, DCFResult, OperatingRow } from "@/lib/dcf";
import { formatCurrency, formatMillions, formatNumber, formatPercent } from "@/lib/formatters";
import { t, tc, type Lang } from "@/lib/i18n";
import { exportPDF, exportResultsToClipboard } from "@/lib/pdfExport";
import { currencyMismatchWarning } from "@/lib/currency";
import { noResultMessage } from "@/lib/noResult";
import { plausibilityWarnings, sectorWarnings } from "@/lib/plausibility";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface Props {
  inputs: DCFInputs;
  result: DCFResult | null;
  lang: Lang;
}

export const ResultsSection = ({ inputs, result, lang }: Props) => {
  if (!result) {
    return (
      <div className="text-sm text-muted-foreground p-8 text-center border border-dashed border-border rounded-sm">
        {noResultMessage(lang, inputs)}
      </div>
    );
  }
  const upPositive = result.upsideDownside >= 0;
  const mismatch = currencyMismatchWarning(lang, inputs.currency, inputs.financialCurrency);
  const fcffMode = result.valuationMode === "fcff";
  const plausibility = [...plausibilityWarnings(lang, result), ...sectorWarnings(lang, inputs.industry)];
  const verdictMap = { UNDERVALUED: "v_under", OVERVALUED: "v_over", FAIRLY_VALUED: "v_fair", NOT_MEANINGFUL: "v_notMeaningful" } as const;
  const verdictColor =
    result.verdict === "UNDERVALUED"
      ? "bg-success text-success-foreground"
      : result.verdict === "OVERVALUED"
      ? "bg-destructive text-destructive-foreground"
      : "bg-muted text-muted-foreground";

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm text-muted-foreground">
            {inputs.companyName} • {inputs.industry} • {inputs.useMidYear ? t(lang, "conventionMid") : t(lang, "conventionEnd")} {t(lang, "convention")}
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-sm"
            onClick={async () => {
              try {
                await exportResultsToClipboard(inputs, result);
                toast.success(t(lang, "copiedToClipboard"));
              } catch {
                toast.error(t(lang, "copyFailed"));
              }
            }}
          >
            <Clipboard strokeWidth={1.5} className="h-4 w-4 mr-1.5" />
            {t(lang, "exportClipboard")}
          </Button>
          <Button
            size="sm"
            className="rounded-sm"
            onClick={async () => {
              try {
                await exportPDF(inputs, result);
              } catch {
                toast.error(t(lang, "pdfExportFailed"));
              }
            }}
          >
            <FileDown strokeWidth={1.5} className="h-4 w-4 mr-1.5" />
            {t(lang, "exportPDF")}
          </Button>
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label={t(lang, "intrinsicValue")} value={formatCurrency(result.intrinsicValuePerShare, 2, inputs.currency)} />
        <MetricCard label={t(lang, "marketPrice")} value={formatCurrency(inputs.currentPrice, 2, inputs.currency)} />
        <MetricCard
          label={t(lang, "upsideDownside")}
          value={(upPositive ? "+" : "") + formatPercent(result.upsideDownside, 2)}
          valueClass={upPositive ? "text-success" : "text-destructive"}
        />
        <Card className="rounded-sm">
          <CardContent className="p-4">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-2">{t(lang, "verdict")}</div>
            <Badge className={cn("rounded-sm text-sm font-semibold px-3 py-1", verdictColor)}>
              {t(lang, verdictMap[result.verdict])}
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Simple: base FCF <= 0; FCFF: FCFF of year 5 <= 0. No meaningful verdict. */}
      {result.verdict === "NOT_MEANINGFUL" && (
        <div className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-4 py-2 flex items-center gap-2 text-amber-700 dark:text-amber-400">
          <AlertTriangle strokeWidth={1.5} className="h-4 w-4 shrink-0" />
          <span className="text-xs">{t(lang, fcffMode ? "warnFcff5NonPositive" : "warnFcfNonPositive")}</span>
        </div>
      )}

      {/* Terminal value share of EV above 85% / 100%; financial sector (banks, insurers) */}
      {plausibility.map((w) => (
        <div key={w} className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-4 py-2 flex items-center gap-2 text-amber-700 dark:text-amber-400">
          <AlertTriangle strokeWidth={1.5} className="h-4 w-4 shrink-0" />
          <span className="text-xs">{w}</span>
        </div>
      ))}

      {/* Price and statements in different currencies: upside and verdict are not reliable */}
      {mismatch && (
        <div className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-4 py-2 flex items-center gap-2 text-amber-700 dark:text-amber-400">
          <AlertTriangle strokeWidth={1.5} className="h-4 w-4 shrink-0" />
          <span className="text-xs">{mismatch}</span>
        </div>
      )}

      {/* Operating build-up (FCFF mode): years as columns */}
      {result.operating && (
        <Card className="rounded-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold uppercase tracking-wide">{tc(lang, "buildUp", inputs.currency)}</CardTitle>
            <div className="text-[10px] text-muted-foreground">{t(lang, "fcffTaxNote")}</div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs font-mono-fin">
              <thead>
                <tr className="border-y border-border bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="text-left px-4 py-2 font-medium"></th>
                  {result.operating.map((r) => (
                    <th key={r.year} className="text-right px-4 py-2 font-medium">Y{r.year}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {([
                  [t(lang, "revenueShort"), (r) => formatNumber(r.revenue, 0), false],
                  [t(lang, "growthPct"), (r) => formatNumber(r.revenueGrowth, 1), true],
                  ["EBIT", (r) => formatNumber(r.ebit, 0), false],
                  [t(lang, "ebitMarginPct"), (r) => formatNumber(r.ebitMargin, 1), true],
                  [t(lang, "taxes"), (r) => formatNumber(-r.taxes, 0), false],
                  ["NOPAT", (r) => formatNumber(r.nopat, 0), false],
                  [t(lang, "plusDA"), (r) => formatNumber(r.da, 0), false],
                  [t(lang, "minusCapex"), (r) => formatNumber(-r.capex, 0), false],
                  [t(lang, "minusNwc"), (r) => formatNumber(-r.deltaNwc, 0), false],
                ] as [string, (r: OperatingRow) => string, boolean][]).map(([label, cell, muted]) => (
                  <tr key={label} className={cn("border-b border-border", muted && "text-muted-foreground")}>
                    <td className="px-4 py-1.5">{label}</td>
                    {result.operating!.map((r) => (
                      <td key={r.year} className="px-4 py-1.5 text-right">{cell(r)}</td>
                    ))}
                  </tr>
                ))}
                <tr className="bg-muted font-semibold">
                  <td className="px-4 py-2">= FCFF</td>
                  {result.operating.map((r) => (
                    <td key={r.year} className="px-4 py-2 text-right">{formatNumber(r.fcff, 0)}</td>
                  ))}
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Breakdown table */}
      <Card className="rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "breakdown")}</CardTitle>
          <div className="text-[10px] text-muted-foreground">
            {inputs.useMidYear ? t(lang, "discountingMid") : t(lang, "discountingEnd")}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-xs font-mono-fin">
            <thead>
              <tr className="border-y border-border bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="text-left px-4 py-2 font-medium">{t(lang, "year")}</th>
                <th className="text-right px-4 py-2 font-medium">{tc(lang, fcffMode ? "fcffCol" : "fcf", inputs.currency)}</th>
                <th className="text-right px-4 py-2 font-medium">{t(lang, "df")}</th>
                <th className="text-right px-4 py-2 font-medium">{tc(lang, "pv", inputs.currency).replace("{flow}", fcffMode ? "FCFF" : "FCF")}</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r) => (
                <tr key={r.year} className="border-b border-border hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-2">Y{r.year}</td>
                  <td className="px-4 py-2 text-right">{formatNumber(r.fcf, 0)}</td>
                  <td className="px-4 py-2 text-right">{formatNumber(r.discountFactor, 4)}</td>
                  <td className="px-4 py-2 text-right">{formatNumber(r.pvFCF, 0)}</td>
                </tr>
              ))}
              <tr className="border-b border-border">
                <td className="px-4 py-2 text-muted-foreground">TV</td>
                <td className="px-4 py-2 text-right text-muted-foreground">{formatNumber(result.terminalValue, 0)}</td>
                <td className="px-4 py-2"></td>
                <td className="px-4 py-2 text-right">{formatNumber(result.pvTerminalValue, 0)}</td>
              </tr>
              <tr className="bg-muted font-semibold">
                <td className="px-4 py-2" colSpan={3}>{t(lang, "totalEV")}</td>
                <td className="px-4 py-2 text-right">{formatNumber(result.enterpriseValue, 0)}</td>
              </tr>
              <tr className="bg-primary/5 text-base font-bold">
                <td className="px-4 py-3" colSpan={3}>{t(lang, "ivps")}</td>
                <td className="px-4 py-3 text-right">{formatCurrency(result.intrinsicValuePerShare, 2, inputs.currency)}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Summary stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <SummaryCard label={t(lang, "sumPV")} value={formatMillions(result.sumPV, 0, inputs.currency)} />
        <SummaryCard label={t(lang, "tv")} value={formatMillions(result.terminalValue, 0, inputs.currency)} />
        <SummaryCard label={t(lang, "pvTVShort")} value={formatMillions(result.pvTerminalValue, 0, inputs.currency)} />
        <SummaryCard label={t(lang, "ev")} value={formatMillions(result.enterpriseValue, 0, inputs.currency)} />
        <SummaryCard label={tc(lang, "netDebt", inputs.currency)} value={formatMillions(result.netDebt, 0, inputs.currency)} valueClass="text-destructive" />
        <SummaryCard label={t(lang, "equityValue")} value={formatMillions(result.equityValue, 0, inputs.currency)} bold />
        <SummaryCard label={t(lang, "tvShare")} value={formatPercent(result.tvShareOfEV, 1)} />
        {fcffMode && (
          <SummaryCard
            label={t(lang, "impliedMultiple")}
            value={result.impliedTvMultiple === null ? "—" : `${formatNumber(result.impliedTvMultiple, 1)}x`}
          />
        )}
      </div>
    </div>
  );
};

const MetricCard = ({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) => (
  <Card className="rounded-sm">
    <CardContent className="p-4">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-2">{label}</div>
      <div className={cn("text-2xl font-bold font-mono-fin", valueClass)}>{value}</div>
    </CardContent>
  </Card>
);

const SummaryCard = ({ label, value, valueClass, bold }: { label: string; value: string; valueClass?: string; bold?: boolean }) => (
  <Card className={cn("rounded-sm", bold && "border-t-2 border-t-primary")}>
    <CardContent className="p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mb-1">{label}</div>
      <div className={cn("text-base font-mono-fin", bold && "font-bold text-lg", valueClass)}>{value}</div>
    </CardContent>
  </Card>
);
