import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Bar, BarChart, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell, LabelList } from "recharts";
import { Info } from "lucide-react";
import type { DCFInputs, DCFResult } from "@/lib/dcf";
import { generateSensitivityGrid } from "@/lib/dcf";
import { SENSITIVITY_LEGEND_GRADIENT, sensitivityCellLook } from "@/lib/sensitivityColor";
import { VALIDATION } from "@/lib/constants";
import { formatBillions, formatCurrency, formatNumber, formatPercent } from "@/lib/formatters";
import { t, tc, type Lang } from "@/lib/i18n";
import { noResultMessage } from "@/lib/noResult";
import { waterfallRows, type WaterfallRow } from "@/lib/waterfall";
import { pvSplit } from "@/lib/pvSplit";
import { cn } from "@/lib/utils";

interface Props {
  inputs: DCFInputs;
  result: DCFResult | null;
  lang: Lang;
}

const TICK = { fontSize: 11, fontFamily: "var(--font-mono)" };
const TOOLTIP_STYLE = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: "0.25rem",
  fontFamily: "var(--font-mono)",
  fontSize: "12px",
};

const ChartPurpose = ({ title, desc, insight }: { title: string; desc: string; insight: string }) => (
  <div className="border-l-4 border-primary/50 bg-muted/30 px-3 py-2 rounded-sm mb-3">
    <div className="flex items-center gap-1.5 text-xs font-semibold mb-1">
      <Info strokeWidth={1.5} className="h-3.5 w-3.5 text-ai" />
      {title}
    </div>
    <div className="text-xs text-muted-foreground">{desc}</div>
    <div className="text-xs mt-1 font-mono-fin">{insight}</div>
  </div>
);

export const ChartsSection = ({ inputs, result, lang }: Props) => {
  const currency = inputs.currency;
  // Name of the projected cash flow in the chart texts.
  const flow = result?.valuationMode === "fcff" ? "FCFF" : "FCF";

  // Years only: the TV is shown in the split bar above, so it no longer flattens these bars.
  const pvData = useMemo(
    () => (result ? result.rows.map((r) => ({ name: `Y${r.year}`, value: r.pvFCF })) : []),
    [result]
  );
  const grid = useMemo(() => generateSensitivityGrid(inputs), [inputs]);
  // Label above each bar: signed step for years and TV, plain total for EV.
  const waterfall = useMemo(
    () =>
      result
        ? waterfallRows(result).map((r) => ({
            ...r,
            label: (r.kind !== "ev" && r.value > 0 ? "+" : "") + formatBillions(r.value, 1, inputs.currency),
          }))
        : [],
    [result, inputs.currency]
  );

  if (!result) {
    return (
      <div className="text-sm text-muted-foreground p-8 text-center border border-dashed border-border rounded-sm">
        {noResultMessage(lang, inputs)}
      </div>
    );
  }
  const tvPct = (result.pvTerminalValue / result.enterpriseValue) * 100;
  const split = pvSplit(result);
  const splitParts = [
    { key: "flows", label: t(lang, "legendPvFlows").replace("{flow}", flow), value: split.flows, pct: split.flowsPct, color: "bg-chart-1" },
    { key: "tv", label: t(lang, "legendPvTv"), value: split.tv, pct: split.tvPct, color: "bg-chart-4" },
  ];
  const flatVals = grid.flat().map((c) => c.intrinsicValue).filter((v): v is number => v !== null);
  const minV = flatVals.length ? Math.min(...flatVals) : 0;
  const maxV = flatVals.length ? Math.max(...flatVals) : 0;
  const swing = minV ? ((maxV - minV) / minV) * 100 : 0;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* PV Chart */}
      <Card className="rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "pvChart")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartPurpose
            title={t(lang, "whatChart")}
            desc={t(lang, "pvChartDesc")}
            insight={t(lang, "pvChartInsight")
              .replace("{pct}", tvPct.toFixed(1))
              .replace("{limit}", String(VALIDATION.TV_SHARE_HIGH))}
          />
          {split.flowsPct !== null ? (
            <div
              className="flex h-6 w-full overflow-hidden rounded-sm border border-border"
              role="img"
              aria-label={splitParts.map((p) => `${p.label}: ${formatPercent(p.pct ?? 0, 1)}`).join(", ")}
            >
              {splitParts.map((p) => (
                <div key={p.key} className={p.color} style={{ width: `${p.pct}%` }} />
              ))}
            </div>
          ) : (
            <p className="text-xs text-amber-700 dark:text-amber-400">{t(lang, "pvSplitNA")}</p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs pt-2">
            {splitParts.map((p) => (
              <div key={p.key} className="flex items-center gap-1.5">
                <span className={cn("w-3 h-3 shrink-0", p.color)} />
                <span className="text-muted-foreground">{p.label}</span>
                <span className="ml-auto font-mono-fin">
                  {formatBillions(p.value, 2, currency)}
                  {p.pct !== null && <span className="text-muted-foreground"> · {formatPercent(p.pct, 1)}</span>}
                </span>
              </div>
            ))}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold pt-5 pb-1">
            {t(lang, "pvByYear").replace("{flow}", flow)}
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={pvData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
              <XAxis dataKey="name" tick={TICK} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={TICK} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => formatBillions(v, 1, currency)} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(v: number) => formatBillions(v, 2, currency)}
                cursor={{ fill: "hsl(var(--muted) / 0.3)" }}
              />
              <Bar dataKey="value" radius={[2, 2, 0, 0]} fill="hsl(var(--chart-1))" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Sensitivity Grid */}
      <Card className="rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "sensTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartPurpose
            title={t(lang, "whatChart")}
            desc={t(lang, "sensDesc")}
            insight={tc(lang, "sensInsight", currency)
              .replace("{min}", formatNumber(minV, 2))
              .replace("{max}", formatNumber(maxV, 2))
              .replace("{swing}", swing.toFixed(1))}
          />
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono-fin">
              <thead>
                <tr>
                  <th className="px-2 py-2 text-[10px] text-muted-foreground text-left">{t(lang, "sensAxis")}</th>
                  {grid[0].map((c, i) => (
                    <th key={i} className="px-2 py-2 text-[10px] text-muted-foreground text-center font-medium">
                      {formatPercent(c.tgr, 2)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {grid.map((row, ri) => (
                  <tr key={ri}>
                    <th className="px-2 py-2 text-[10px] text-muted-foreground text-left font-medium">
                      {formatPercent(row[0].wacc, 2)}
                    </th>
                    {row.map((c, ci) => {
                      const look = sensitivityCellLook(c.diffPct);
                      return (
                        <td
                          key={ci}
                          className={cn(
                            "px-2 py-2 text-center text-xs font-medium border border-border/40",
                            look.className,
                            c.isBase && "ring-2 ring-primary ring-inset font-semibold"
                          )}
                          style={look.style}
                          title={c.intrinsicValue === null ? t(lang, "sensNoValue") : undefined}
                        >
                          {c.intrinsicValue !== null ? formatCurrency(c.intrinsicValue, 1, currency) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mx-auto w-full max-w-xs pt-3">
            <div className="h-2.5 rounded-sm border border-border" style={{ background: SENSITIVITY_LEGEND_GRADIENT }} />
            <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
              <span>{t(lang, "legendOver")}</span>
              <span>{t(lang, "legendFair")}</span>
              <span>{t(lang, "legendUnder")}</span>
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground text-center mt-2">
            {tc(lang, "sensNote", currency).replace("{p}", formatNumber(inputs.currentPrice, 2))}
          </div>
        </CardContent>
      </Card>

      {/* Waterfall */}
      <Card className="rounded-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold uppercase tracking-wide">{t(lang, "waterfallTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ChartPurpose
            title={t(lang, "whatChart")}
            desc={t(lang, "waterfallDesc")}
            insight={tc(lang, "waterfallInsight", currency)
              .replace("{ev}", (result.enterpriseValue / 1000).toFixed(2))
              .replace("{flow}", flow)}
          />
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={waterfall} margin={{ top: 24, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} vertical={false} />
              <XAxis dataKey="name" tick={TICK} stroke="hsl(var(--muted-foreground))" />
              <YAxis tick={TICK} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => formatBillions(v, 1, currency)} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                // Bars are [low, high] ranges: the tooltip shows the signed step instead.
                formatter={(_v: unknown, _name: string, item: { payload?: WaterfallRow }) =>
                  [formatBillions(item.payload?.value, 2, currency), t(lang, "pvShort")]}
                cursor={{ fill: "hsl(var(--muted) / 0.3)" }}
              />
              <Bar dataKey="range" radius={[2, 2, 0, 0]}>
                {waterfall.map((d, i) => (
                  <Cell key={i} fill={d.kind === "tv" ? "hsl(var(--chart-4))" : d.kind === "ev" ? "hsl(var(--chart-1))" : "hsl(var(--chart-2))"} />
                ))}
                <LabelList dataKey="label" position="top" style={{ ...TICK, fontSize: 10, fill: "hsl(var(--foreground))" }} />
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
};
