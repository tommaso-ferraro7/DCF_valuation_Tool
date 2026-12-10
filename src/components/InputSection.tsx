import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle, Wifi, WifiOff, Search, Info, ChevronDown, RotateCcw, Calculator } from "lucide-react";
import { NumInput, TextInput } from "@/components/NumInput";
import { HelpHint } from "@/components/HelpHint";
import { calculateWACC, projectOperating, projectCashFlows } from "@/lib/dcf";
import type { DCFInputs } from "@/lib/dcf";
import { DEFAULT_INPUTS, INDUSTRY_KEYS, VALIDATION } from "@/lib/constants";
import { TOOLTIPS, t, tc, type Lang, type TooltipEntry } from "@/lib/i18n";
import { formatMillions, formatNumber, formatPercent } from "@/lib/formatters";
import { currencyMismatchWarning } from "@/lib/currency";
import { marketWeightWarning } from "@/lib/capitalStructure";
import { waccWarnings } from "@/lib/waccWarnings";
import { fcfYieldWarnings, sectorWarnings } from "@/lib/plausibility";
import { blockingErrorKey } from "@/lib/noResult";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { applyLiveData, fcffFetchReminder, missingNotices, ttmReceived, withoutEdited, type MissingField } from "@/lib/liveData";

interface Props {
  inputs: DCFInputs;
  setInputs: (i: DCFInputs) => void;
  lang: Lang;
  liveMode: boolean;
  setLiveMode: (b: boolean) => void;
  onCalculate: () => void;
}
const WaccManualInput = ({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled?: boolean }) => {
  const [raw, setRaw] = useState(String(value));
  useEffect(() => {
    if (parseFloat(raw) !== value) setRaw(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Input
      type="text"
      inputMode="decimal"
      value={raw}
      onChange={(e) => {
        const v = e.target.value;
        if (/^-?\d*\.?\d*$/.test(v)) {
          setRaw(v);
          const parsed = parseFloat(v);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }
      }}
      onBlur={() => setRaw(String(value))}
      disabled={disabled}
      className="rounded-sm font-mono-fin text-right h-9 disabled:opacity-70"
    />
  );
};
// Two inputs for a value that moves in a straight line from year 1 to year 5.
const RangePair = ({ label, tooltip, start, end, onStart, onEnd }: {
  label: string;
  tooltip?: TooltipEntry;
  start: number;
  end: number;
  onStart: (v: number) => void;
  onEnd: (v: number) => void;
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{label}</Label>
      <HelpHint entry={tooltip} />
    </div>
    <div className="grid grid-cols-2 gap-2">
      <NumInput label="Y1 (%)" value={start} onChange={onStart} />
      <NumInput label="Y5 (%)" value={end} onChange={onEnd} />
    </div>
  </div>
);
export const InputSection = ({ inputs, setInputs, lang, liveMode, setLiveMode, onCalculate }: Props) => {
  const tt = TOOLTIPS[lang];
  const set = <K extends keyof DCFInputs>(k: K, v: DCFInputs[K]) => setInputs({ ...inputs, [k]: v });
  // A field edited by hand leaves the list of fields missing from the last fetch.
  const edit = <K extends keyof DCFInputs>(k: K, v: DCFInputs[K]) => {
    set(k, v);
    setMissingFields((m) => withoutEdited(m, k));
  };

  const [ticker, setTicker] = useState("");
  const [fetching, setFetching] = useState(false);
  const [lastFetched, setLastFetched] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  // Up to 2 stocks suggested by the edge function when the ticker was not found.
  const [suggestions, setSuggestions] = useState<{ symbol: string; name: string; exchange?: string }[]>([]);
  // Fields the last fetch did not receive. Shown only on this page, not saved.
  const [missingFields, setMissingFields] = useState<MissingField[]>([]);
  const [howOpen, setHowOpen] = useState(false);
  // After a fetch the FCFF operating inputs still belong to the previous company:
  // remind the user until one of them is edited.
  const [fcffStale, setFcffStale] = useState(false);
  // Whether the last fetch filled revenue and EBIT margin (decided at fetch time, not after edits).
  const [ttmFetched, setTtmFetched] = useState(false);
  const editOperating = <K extends keyof DCFInputs>(k: K, v: DCFInputs[K]) => {
    set(k, v);
    setFcffStale(false);
  };
  const fcffMode = inputs.valuationMode === "fcff";
  // Without Supabase settings (.env) there is no live data: the app runs on manual inputs only.
  const liveAvailable = supabase !== null;
  const live = liveMode && liveAvailable;

  // Auto-recompute WACC when CAPM components change
  useEffect(() => {
    if (!inputs.useWaccDecomposition) return;
    const w = calculateWACC(inputs);
    if (Math.abs(w.wacc - inputs.wacc) > 0.0001) set("wacc", parseFloat(w.wacc.toFixed(4)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputs.useWaccDecomposition, inputs.riskFreeRate, inputs.beta, inputs.equityRiskPremium, inputs.costOfDebt, inputs.taxRate, inputs.equityWeight, inputs.useAdjustedBeta]);

  const waccComp = useMemo(() => calculateWACC(inputs), [inputs]);

  const fcfPreview = useMemo(() => projectCashFlows(inputs).map((fcf, k) => ({ year: k + 1, fcf })), [inputs]);
  const operatingPreview = useMemo(() => (fcffMode ? projectOperating(inputs) : []), [fcffMode, inputs]);

  const errorKey = blockingErrorKey(inputs);
  const blockingError = errorKey !== null;
  const warnings: string[] = [];
  if (inputs.wacc < VALIDATION.WACC_LOW) warnings.push(t(lang, "warnWaccLow"));
  if (inputs.wacc > VALIDATION.WACC_HIGH) warnings.push(t(lang, "warnWaccHigh"));
  if (fcffMode) {
    if (Math.max(inputs.revenueGrowthStart, inputs.revenueGrowthEnd) > VALIDATION.GROWTH_HIGH) warnings.push(t(lang, "warnGrowth"));
  } else if (inputs.fcfGrowthRate > VALIDATION.GROWTH_HIGH) warnings.push(t(lang, "warnGrowth"));
  if (inputs.terminalGrowthRate > VALIDATION.TGR_HIGH) warnings.push(t(lang, "warnTGR"));
  if (fcffMode) {
    if (inputs.baseRevenue > 0 && fcfPreview[4].fcf <= 0) warnings.push(t(lang, "warnFcff5NonPositive"));
  } else {
    if (inputs.baseFCF <= 0) warnings.push(t(lang, "warnFcfNonPositive"));
  }
  warnings.push(...fcfYieldWarnings(lang, inputs));
  const mismatch = currencyMismatchWarning(lang, inputs.currency, inputs.financialCurrency);
  if (mismatch) warnings.push(mismatch);
  if (inputs.useWaccDecomposition) {
    const weightNote = marketWeightWarning(lang, inputs.currency, inputs.financialCurrency);
    if (weightNote) warnings.push(weightNote);
  }
  warnings.push(...waccWarnings(lang, inputs));
  warnings.push(...sectorWarnings(lang, inputs.industry));

  // symbol: a clicked suggestion; otherwise the ticker typed in the box.
  const fetchTicker = async (symbol?: string) => {
    const sym = (symbol ?? ticker).trim().toUpperCase();
    if (!supabase || !sym) return;
    setFetching(true);
    setFetchError(null);
    setSuggestions([]);
    setMissingFields([]);
    setFcffStale(false);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-live-data", {
        body: { ticker: sym },
      });
      if (error) throw error;
      // The technical detail (from Supabase or Yahoo, in English) is shown under the translated message.
      if (!data?.success) {
        const list: unknown[] = Array.isArray(data?.suggestions) ? data.suggestions : [];
        setSuggestions(
          list
            .filter((s): s is { symbol: string; name: string; exchange?: string } =>
              typeof (s as { symbol?: unknown })?.symbol === "string" && typeof (s as { name?: unknown })?.name === "string")
            .slice(0, 2),
        );
        throw new Error(data?.error || "");
      }
      const { inputs: next, missing } = applyLiveData(inputs, data);
      setInputs(next);
      setMissingFields(missing);
      setTtmFetched(ttmReceived(missing));
      setFcffStale(true);
      setLastFetched(sym);
      toast.success(`${t(lang, "fetchedFor")} ${sym}`);
    } catch (e) {
      setFetchError(e instanceof Error ? e.message : "");
      toast.error(t(lang, "fetchError"));
    } finally {
      setFetching(false);
    }
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Mode toggle */}
      <Card className="rounded-sm border-dashed">
        <CardContent className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            {live ? (
              <Wifi strokeWidth={1.5} className="h-5 w-5 text-success" />
            ) : (
              <WifiOff strokeWidth={1.5} className="h-5 w-5 text-muted-foreground" />
            )}
            <div>
              <div className="text-sm font-medium">{live ? t(lang, "liveMode") : t(lang, "manualMode")}</div>
              <div className="text-xs text-muted-foreground">{live ? t(lang, "liveModeDesc") : t(lang, "manualModeDesc")}</div>
              {!liveAvailable && (
                <div className="text-xs text-amber-700 dark:text-amber-400 mt-1">{t(lang, "liveUnavailable")}</div>
              )}
            </div>
          </div>
          <Switch checked={live} onCheckedChange={setLiveMode} disabled={!liveAvailable} />
        </CardContent>
      </Card>

      {live && (
        <Card className="rounded-sm">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">{t(lang, "ticker")}</Label>
              <HelpHint entry={tt.ticker} />
            </div>
            <div className="flex gap-2">
              <Input
                value={ticker}
                onChange={(e) => setTicker(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === "Enter" && fetchTicker()}
                placeholder="AAPL"
                className="rounded-sm font-mono-fin uppercase"
              />
              <Button onClick={() => fetchTicker()} disabled={fetching || !ticker.trim()} className="rounded-sm">
                <Search strokeWidth={1.5} className="h-4 w-4 mr-1.5" />
                {t(lang, "fetch")}
              </Button>
            </div>
            {lastFetched && fetchError === null && (
              <div className="text-xs text-success font-mono-fin">✓ {t(lang, "fetchedFor")} {lastFetched}</div>
            )}
            {fetchError !== null && (
              <div className="text-xs text-destructive">
                {t(lang, "fetchError")}
                {fetchError && <div className="text-[10px] opacity-80 font-mono-fin mt-0.5">{fetchError}</div>}
              </div>
            )}
            {fetchError !== null && suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-muted-foreground">{t(lang, "didYouMean")}</span>
                {suggestions.map((s) => (
                  <Button
                    key={s.symbol}
                    variant="outline"
                    size="sm"
                    className="rounded-sm h-auto py-1"
                    disabled={fetching}
                    onClick={() => {
                      setTicker(s.symbol);
                      fetchTicker(s.symbol);
                    }}
                  >
                    <span className="font-mono-fin font-medium">{s.symbol}</span>
                    <span className="ml-1.5 text-muted-foreground">
                      {s.name}
                      {s.exchange ? ` · ${s.exchange}` : ""}
                    </span>
                  </Button>
                ))}
              </div>
            )}
            {fetchError === null &&
              missingNotices(lang, missingFields, inputs.currency, fcffMode).map((n) =>
                n.level === "danger" ? (
                  <div key={n.key} className="rounded-sm border border-destructive bg-destructive/10 px-3 py-2 flex items-center gap-2 text-destructive">
                    <AlertTriangle strokeWidth={1.5} className="h-4 w-4 shrink-0" />
                    <span className="text-sm font-medium">{n.text}</span>
                  </div>
                ) : (
                  <div key={n.key} className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <AlertTriangle strokeWidth={1.5} className="h-4 w-4 shrink-0" />
                    <span className="text-xs">{n.text}</span>
                  </div>
                ),
              )}
            {fetchError === null && fcffMode && fcffStale && lastFetched && (
              <div className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <AlertTriangle strokeWidth={1.5} className="h-4 w-4 shrink-0" />
                <span className="text-xs">{fcffFetchReminder(lang, lastFetched, ttmFetched)}</span>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* How DCF works */}
      <Collapsible open={howOpen} onOpenChange={setHowOpen}>
        <Card className="rounded-sm">
          <CollapsibleTrigger asChild>
            <button className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-2">
                <Info strokeWidth={1.5} className="h-4 w-4 text-ai" />
                <span className="text-sm font-medium">{t(lang, "howDcfWorks")}</span>
              </div>
              <ChevronDown strokeWidth={1.5} className={`h-4 w-4 transition-transform ${howOpen ? "rotate-180" : ""}`} />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="pt-0 space-y-3 text-sm">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="border-l-2 border-primary/30 pl-3">
                  <div className="font-medium text-xs">{t(lang, `step${n}Title`)}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{t(lang, `step${n}`)}</div>
                </div>
              ))}
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      {/* 3-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 lg:items-start gap-4">
        {/* Company */}
        <Card className="rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "cardCompany")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <TextInput label={t(lang, "companyName")} value={inputs.companyName} onChange={(v) => set("companyName", v)} tooltip={tt.companyName} />
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{t(lang, "industry")}</Label>
                <HelpHint entry={tt.industry} />
              </div>
              <Select value={inputs.industry} onValueChange={(v) => edit("industry", v)}>
                <SelectTrigger className="rounded-sm h-9"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-sm">
                  {INDUSTRY_KEYS.map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <NumInput label={tc(lang, "currentPrice", inputs.currency)} value={inputs.currentPrice} onChange={(v) => edit("currentPrice", v)} step={0.01} tooltip={tt.currentPrice} />
            <NumInput label={t(lang, "sharesOutstanding")} value={inputs.sharesOutstanding} onChange={(v) => edit("sharesOutstanding", v)} tooltip={tt.sharesOutstanding} />
            <NumInput label={tc(lang, "netDebt", inputs.currency)} value={inputs.netDebt} onChange={(v) => edit("netDebt", v)} tooltip={tt.netDebt} helper={t(lang, "netDebtHelp")} />
          </CardContent>
        </Card>

        {/* FCF */}
        <Card className="rounded-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "cardFCF")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Label className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{t(lang, "fcffMode")}</Label>
                  <HelpHint entry={tt.valuationMode} />
                </div>
                <Switch checked={fcffMode} onCheckedChange={(v) => set("valuationMode", v ? "fcff" : "simple")} />
              </div>
              <p className="text-[10px] text-muted-foreground">{fcffMode ? t(lang, "fcffModeOn") : t(lang, "fcffModeOff")}</p>
            </div>
            {fcffMode ? (
              <>
                <NumInput label={tc(lang, "baseRevenue", inputs.currency)} value={inputs.baseRevenue} onChange={(v) => editOperating("baseRevenue", v)} tooltip={tt.baseRevenue} />
                <RangePair
                  label={t(lang, "revenueGrowth")}
                  tooltip={tt.revenueGrowth}
                  start={inputs.revenueGrowthStart}
                  end={inputs.revenueGrowthEnd}
                  onStart={(v) => editOperating("revenueGrowthStart", v)}
                  onEnd={(v) => editOperating("revenueGrowthEnd", v)}
                />
                <RangePair
                  label={t(lang, "ebitMargin")}
                  tooltip={tt.ebitMargin}
                  start={inputs.ebitMarginStart}
                  end={inputs.ebitMarginEnd}
                  onStart={(v) => editOperating("ebitMarginStart", v)}
                  onEnd={(v) => editOperating("ebitMarginEnd", v)}
                />
                <NumInput label={t(lang, "daPct")} value={inputs.daPctRevenue} onChange={(v) => editOperating("daPctRevenue", v)} tooltip={tt.daPct} />
                <NumInput label={t(lang, "capexPct")} value={inputs.capexPctRevenue} onChange={(v) => editOperating("capexPctRevenue", v)} tooltip={tt.capexPct} />
                <NumInput label={t(lang, "nwcPct")} value={inputs.nwcPctRevenue} onChange={(v) => editOperating("nwcPctRevenue", v)} tooltip={tt.nwcPct} />
                <NumInput label={t(lang, "taxRate")} value={inputs.taxRate} onChange={(v) => set("taxRate", v)} tooltip={tt.taxRate} helper={t(lang, "fcffTaxHelp")} />
                <p className="text-[10px] text-muted-foreground">{t(lang, "fcffTaxNote")}</p>
                <div className="border border-border rounded-sm overflow-hidden">
                  <div className="bg-muted/50 px-3 py-1.5 text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
                    {tc(lang, "fcffPreview", inputs.currency)}
                  </div>
                  <table className="w-full text-xs font-mono-fin">
                    <thead>
                      <tr className="text-[10px] text-muted-foreground">
                        <th className="px-3 py-1 text-left font-medium"></th>
                        <th className="px-2 py-1 text-right font-medium">{t(lang, "revenueShort")}</th>
                        <th className="px-2 py-1 text-right font-medium">EBIT</th>
                        <th className="px-3 py-1 text-right font-medium">FCFF</th>
                      </tr>
                    </thead>
                    <tbody>
                      {operatingPreview.map((r) => (
                        <tr key={r.year} className="border-t border-border">
                          <td className="px-3 py-1.5 text-muted-foreground">Y{r.year}</td>
                          <td className="px-2 py-1.5 text-right">{formatNumber(r.revenue, 0)}</td>
                          <td className="px-2 py-1.5 text-right">{formatNumber(r.ebit, 0)}</td>
                          <td className="px-3 py-1.5 text-right">{formatNumber(r.fcff, 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                <NumInput label={tc(lang, "baseFCF", inputs.currency)} value={inputs.baseFCF} onChange={(v) => edit("baseFCF", v)} tooltip={tt.baseFCF} />
                <NumInput label={t(lang, "fcfGrowthRate")} value={inputs.fcfGrowthRate} onChange={(v) => set("fcfGrowthRate", v)} step={0.1} tooltip={tt.fcfGrowthRate} />
                <div className="border border-border rounded-sm overflow-hidden">
                  <div className="bg-muted/50 px-3 py-1.5 text-[10px] uppercase tracking-wide text-muted-foreground font-medium">
                    {tc(lang, "fcfPreview", inputs.currency)}
                  </div>
                  <table className="w-full text-xs font-mono-fin">
                    <tbody>
                      {fcfPreview.map((r) => (
                        <tr key={r.year} className="border-t border-border">
                          <td className="px-3 py-1.5 text-muted-foreground">Y{r.year}</td>
                          <td className="px-3 py-1.5 text-right">{formatMillions(r.fcf, 0, inputs.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Discount + WACC Builder: same column, so the WACC input sits next to its builder */}
        <div className="space-y-4">
          {/* Discount */}
          <Card className="rounded-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "cardDiscount")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{t(lang, "wacc")}</Label>
                  <HelpHint entry={tt.wacc} />
                </div>
                <WaccManualInput
                  value={inputs.wacc}
                  onChange={(v) => set("wacc", v)}
                  disabled={inputs.useWaccDecomposition}
                />              
                <p className="text-[10px] text-muted-foreground">{t(lang, "waccHelp")}</p>
              </div>
              <NumInput label={t(lang, "tgr")} value={inputs.terminalGrowthRate} onChange={(v) => set("terminalGrowthRate", v)} step={0.1} tooltip={tt.terminalGrowthRate} helper={t(lang, "tgrHelp")} />
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Label className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{t(lang, "midYear")}</Label>
                    <HelpHint entry={tt.useMidYear} />
                  </div>
                  <Switch checked={inputs.useMidYear} onCheckedChange={(v) => set("useMidYear", v)} />
                </div>
                <p className="text-[10px] text-muted-foreground">{inputs.useMidYear ? t(lang, "midYearOn") : t(lang, "midYearOff")}</p>
              </div>
            </CardContent>
          </Card>

          {/* WACC Builder */}
          <Card className="rounded-sm">
            <CardHeader className="pb-3 flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "cardWACC")}</CardTitle>
                <CardDescription className="text-xs mt-1">{t(lang, "waccDecomposition")}</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{inputs.useWaccDecomposition ? t(lang, "waccAuto") : t(lang, "waccManual")}</span>
                <Switch checked={inputs.useWaccDecomposition} onCheckedChange={(v) => set("useWaccDecomposition", v)} />
              </div>
            </CardHeader>
            <CardContent>
              {!inputs.useWaccDecomposition ? (
                <div className="text-xs text-muted-foreground py-4 text-center">{t(lang, "waccOff")}</div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-1 gap-4">
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold border-b border-border pb-1">{t(lang, "costOfEquity")}</div>
                      <NumInput label={t(lang, "rf")} value={inputs.riskFreeRate} onChange={(v) => set("riskFreeRate", v)} step={0.01} tooltip={tt.riskFreeRate} helper={t(lang, "rfHelp")} />
                      <NumInput label={t(lang, "beta")} value={inputs.beta} onChange={(v) => edit("beta", v)} step={0.01} tooltip={tt.beta} />
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <Label className="text-xs uppercase tracking-wide text-muted-foreground font-medium">{t(lang, "adjustedBeta")}</Label>
                          <HelpHint entry={tt.adjustedBeta} />
                        </div>
                        <Switch checked={!!inputs.useAdjustedBeta} onCheckedChange={(v) => set("useAdjustedBeta", v)} />
                      </div>
                      <NumInput label={t(lang, "erp")} value={inputs.equityRiskPremium} onChange={(v) => set("equityRiskPremium", v)} step={0.01} tooltip={tt.equityRiskPremium} helper={t(lang, "erpHelp")} />
                    </div>
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold border-b border-border pb-1">{t(lang, "costOfDebt")}</div>
                      <NumInput label={t(lang, "rd")} value={inputs.costOfDebt} onChange={(v) => set("costOfDebt", v)} step={0.01} tooltip={tt.costOfDebt} />
                      <NumInput label={t(lang, "taxRate")} value={inputs.taxRate} onChange={(v) => set("taxRate", v)} step={0.1} tooltip={tt.taxRate} />
                    </div>
                    <div className="space-y-2">
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold border-b border-border pb-1">{t(lang, "capitalStructure")}</div>
                      <NumInput
                        label={t(lang, "equityWeight")}
                        value={inputs.equityWeight}
                        onChange={(v) => edit("equityWeight", v)}
                        step={1}
                        tooltip={tt.equityWeight}
                        helper={`${t(lang, "debtWeightHelp")}${Number((100 - inputs.equityWeight).toFixed(1))}%`}
                      />
                    </div>
                  </div>

                  <div className="bg-primary/5 border border-border rounded-sm p-4 space-y-2">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">{t(lang, "waccBreakdown")}</div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs">{t(lang, "re")} = Rf + β × ERP</span>
                      <span className="font-mono-fin text-sm text-ai">{formatPercent(waccComp.costOfEquity, 2)}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono-fin pl-2">
                      = {formatPercent(inputs.riskFreeRate, 2)} + {waccComp.betaUsed.toFixed(2)} × {formatPercent(inputs.equityRiskPremium, 2)}
                    </div>
                    {inputs.useAdjustedBeta && (
                      <div className="text-[10px] text-muted-foreground font-mono-fin pl-2">
                        β = 0.67 × {inputs.beta.toFixed(2)} + 0.33 = {waccComp.betaUsed.toFixed(2)}
                      </div>
                    )}
                    <div className="flex items-baseline justify-between pt-2">
                      <span className="text-xs">{t(lang, "rdAfterTax")} = Rd × (1−T)</span>
                      <span className="font-mono-fin text-sm text-orange-600 dark:text-orange-400">{formatPercent(waccComp.afterTaxCostOfDebt, 2)}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono-fin pl-2">
                      = {formatPercent(inputs.costOfDebt, 2)} × (1 − {formatPercent(inputs.taxRate, 0)})
                    </div>
                    <div className="flex items-baseline justify-between pt-3 border-t border-border mt-2">
                      <span className="text-sm font-semibold">WACC</span>
                      <span className="font-mono-fin text-2xl font-bold text-primary">{formatPercent(waccComp.wacc, 2)}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono-fin pl-2">
                      = {inputs.equityWeight}% × {formatPercent(waccComp.costOfEquity, 2)} + {Number((100 - inputs.equityWeight).toFixed(1))}% × {formatPercent(waccComp.afterTaxCostOfDebt, 2)}
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Validation */}
      {blockingError && (
        <div className="rounded-sm border border-destructive bg-destructive/10 px-4 py-2.5 flex items-center gap-2 text-destructive">
          <AlertTriangle strokeWidth={1.5} className="h-4 w-4" />
          <span className="text-sm font-medium">
            {errorKey && t(lang, errorKey)}
          </span>
        </div>
      )}
      {warnings.map((w) => (
        <div key={w} className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-4 py-2 flex items-center gap-2 text-amber-700 dark:text-amber-400">
          <AlertTriangle strokeWidth={1.5} className="h-4 w-4" />
          <span className="text-xs">{w}</span>
        </div>
      ))}

      <div className="flex items-center justify-between gap-3 pt-2">
        <Button variant="outline" className="rounded-sm" onClick={() => { setInputs(DEFAULT_INPUTS); setMissingFields([]); setFcffStale(false); }}>
          <RotateCcw strokeWidth={1.5} className="h-4 w-4 mr-1.5" />
          {t(lang, "reset")}
        </Button>
        <Button size="lg" className="rounded-sm flex-1 max-w-md mx-auto" disabled={blockingError} onClick={onCalculate}>
          <Calculator strokeWidth={1.5} className="h-4 w-4 mr-2" />
          {t(lang, "calculate")}
        </Button>
      </div>
    </div>
  );
};
