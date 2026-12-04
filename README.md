# DCF Valuation Suite

A browser-based discounted cash flow (DCF) tool: value a listed company from manual inputs or live market data, with two forecasting models, a CAPM-based WACC and plausibility checks on the result.

**Live app:** https://dcf-valuation-tool-cdo4-tau.vercel.app

[![CI](https://github.com/tommaso-ferraro7/DCF_valuation_Tool/actions/workflows/ci.yml/badge.svg)](https://github.com/tommaso-ferraro7/DCF_valuation_Tool/actions/workflows/ci.yml)
![Node 24](https://img.shields.io/badge/node-24-339933)
![TypeScript](https://img.shields.io/badge/TypeScript-React%2018-3178C6)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

| Inputs | Results | Charts |
|---|---|---|
| ![Inputs](docs/screenshots/inputs.png) | ![Results](docs/screenshots/results.png) | ![Charts](docs/screenshots/charts.png) |

*Screenshots use the app's default inputs (illustrative figures, not real data) with the operating model (FCFF) turned on and the share price set to 240.*

## What it does

- **Two valuation models.** *Simple*: a base free cash flow growing at a constant rate. *Operating (FCFF)*: free cash flow to the firm built from revenue, EBIT margin, D&A, capex and working capital, with a year-by-year build-up table.
- **Manual or live inputs.** Type every value, or enter a ticker to fetch price, shares outstanding, free cash flow, debt and cash, beta, revenue, operating margin and industry from Yahoo Finance.
- **Currency handling.** Prices quoted in minor units (GBp, ZAc, ILA) are converted to the main unit; a warning appears when the financial statements are in a different currency from the share price.
- **Net debt from market data.** Net debt = total debt − total cash, filled only when both are known (cash is never silently set to zero).
- **WACC builder (CAPM)**, or a WACC typed by hand. Equity and debt weights come from market values (market cap vs. gross debt) when live data allows it; optional Blume-adjusted beta.
- **Results:** enterprise value, equity value, intrinsic value per share, upside/downside and a verdict (undervalued / fairly valued / overvalued, ±5% band).
- **Plausibility checks:** share of EV coming from the terminal value (warning above 85%) and, in FCFF mode, the implied terminal multiple TV / EBITDA of year 5.
- **Warnings** on the inputs: beta out of range or negative, cost of equity below the risk-free rate, the euro-default risk-free rate used with another currency, zero or negative cash flows, banks and insurers (FCFF and WACC do not fit them), missing fields after a fetch, unusual WACC, growth or terminal growth.
- **Sensitivity matrix:** intrinsic value per share for 5 WACC × 5 terminal growth combinations, colored by the gap to the current price.
- **Charts:** EV waterfall, present value split between explicit flows and terminal value.
- **Scenarios:** save, reload and compare valuations side by side.
- **Export:** PDF report and plain-text copy to the clipboard (both in English).
- **English, German and Italian** interface, light and dark theme.
- **No account, no server-side storage:** inputs, scenarios and preferences stay in the browser (`localStorage`).

## The model

All amounts are in **millions** of the company's currency; rates are entered as percentages. The explicit forecast is 5 years.

### Cash flows, years 1–5

**Simple mode**

```
FCF_t = FCF_0 × (1 + g)^t
```

**Operating mode (FCFF)**

Revenue growth and EBIT margin move on a straight line from year 1 to year 5.

```
Revenue_t = Revenue_(t−1) × (1 + growth_t)
EBIT_t    = Revenue_t × margin_t
NOPAT_t   = EBIT_t − max(0, EBIT_t) × tax rate
FCFF_t    = NOPAT_t + D&A_t − Capex_t − ΔNWC_t
            D&A_t = D&A% × Revenue_t,  Capex_t = Capex% × Revenue_t
            ΔNWC_t = NWC% × (Revenue_t − Revenue_(t−1))
```

### Discounting and value

```
PV_t        = FCF_t / (1 + WACC)^(t − 0.5)                  mid-year convention (on by default)
TV          = FCF_5 × (1 + g_T) / (WACC − g_T)              Gordon growth
PV(TV)      = TV / (1 + WACC)^(5 − 0.5)                     same exponent as year 5
EV          = Σ PV_t + PV(TV)
Equity      = EV − net debt
Value/share = Equity / shares outstanding
Upside      = Value/share / price − 1
```

With the mid-year convention off, the exponents are `t` and `5`. The verdict is *undervalued* above +5% upside, *overvalued* below −5%, *fairly valued* in between.

**No result** when terminal growth ≥ WACC, shares or price are not positive, or (FCFF mode) base revenue is not positive. **No verdict** ("not meaningful") when the base FCF is ≤ 0 in simple mode, or FCFF of year 5 is ≤ 0 in FCFF mode, because the terminal value is then negative.

### WACC

```
Cost of equity  Re = Rf + β × ERP          (optional Blume beta: 0.67 × β + 0.33)
Cost of debt       = Rd × (1 − tax rate)
WACC               = E/V × Re + D/V × Rd × (1 − tax rate)
```

With the default inputs (Rf 2.5%, β 1.1, ERP 5.5%, Rd 3.5%, tax 25%, E/V 70%):

```
Re   = 2.5 + 1.1 × 5.5           = 8.55%
Rd'  = 3.5 × (1 − 0.25)          = 2.625%
WACC = 0.7 × 8.55 + 0.3 × 2.625  = 6.7725%
```

### Worked example (FCFF mode, made-up numbers)

Inputs: base revenue 1,000; revenue growth 10% and EBIT margin 20% in every year; tax 25%; D&A 5%, capex 7%, NWC 10% of revenue; WACC 10%; terminal growth 2%; end-of-year discounting; no net debt; 10 shares.

```
Year 1   Revenue 1,100   EBIT 220   NOPAT 165
         FCFF = 165 + 55 − 77 − 10 = 133
Years    every line scales with revenue, so FCFF grows 10% a year
         FCFF_5 = 133 × 1.1^4 = 194.7253
PV       growth = WACC, so each PV = 133 / 1.1 = 120.9091;  Σ PV = 604.5455
TV       194.7253 × 1.02 / (0.10 − 0.02) = 2,482.7476
PV(TV)   2,482.7476 / 1.1^5 = 1,541.5909
EV       604.5455 + 1,541.5909 = 2,146.1364   →   214.61 per share
Checks   TV share of EV 71.83%;  EBITDA_5 = 25% × 1,610.51 = 402.6275;  TV / EBITDA_5 = 6.17×
```

This is test case C1 in `src/lib/dcf.test.ts`.

## Testing

- **195 tests** (Vitest) on the valuation engine, WACC, currency handling, live-data mapping, warnings, charts data, PDF/clipboard export, translations and the edge function's parser.
- Expected values in the engine tests are **computed independently of the app code**, with the calculation written in the test comments (as in the example above).
- **CI** (GitHub Actions) runs type-check, build, lint and tests on every push and pull request.

```bash
npm test                                   # all tests
npx tsc --noEmit -p tsconfig.app.json      # type-check
npm run lint
npm run build
```

## Getting started

Requires Node 24 (see `.nvmrc`) and npm.

```bash
npm install
npm run dev               # http://localhost:8080
```

Without a `.env` file the app runs with manual inputs only: live data is turned off and a notice explains why.

Live data needs a Supabase project with the `fetch-live-data` edge function deployed (`supabase/functions/fetch-live-data`). Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` of that project.

## Architecture

| Path | Role |
|---|---|
| `src/lib/dcf.ts` | Valuation engine: cash flows (both modes), discounting, terminal value, WACC, sensitivity grid. Pure functions, no React. |
| `src/lib/liveData.ts`, `currency.ts`, `capitalStructure.ts`, `industryMapper.ts` | Mapping of fetched data into the inputs: rounding, placeholders for missing fields, minor-unit prices, market-value weights, industry. |
| `src/lib/plausibility.ts`, `waccWarnings.ts`, `noResult.ts` | Warnings and "no result" reasons. |
| `src/lib/pdfExport.ts` | PDF report and clipboard text. |
| `src/lib/i18n.ts` | EN / DE / IT dictionaries and tooltips. |
| `src/pages/Index.tsx` | App state, persisted in `localStorage`. |
| `src/components/` | Input, Results, Charts and Scenarios sections. |
| `supabase/functions/fetch-live-data/` | Deno edge function: Yahoo Finance request (`index.ts`) and field mapping (`parse.ts`). |

## Live data and limitations

- **Unofficial data source.** Live data comes from Yahoo Finance endpoints that are not an official API: they can change or stop working without notice, and figures are not checked against filings.
- **Public endpoint.** The live-data endpoint is public by design: the publishable key is visible in the browser; no rate limiting, acceptable for a demo.
- **No currency conversion.** When statements and price are in different currencies, the app warns but does not convert.
- **Default risk-free rate 2.5%**, meant for the euro: replace it with the 10-year government bond yield of the cash-flow currency (the app warns otherwise).
- **Taxes:** applied only to positive EBIT, with no loss carry-forward.
- **Banks and insurers:** FCFF and WACC are not suitable; a dividend discount model would be, and it is not included.
- **ADRs:** shares outstanding may not match the quoted ADR, whose ratio to the underlying share is not applied.
- **Not financial advice.** This is an educational and portfolio project.

## Roadmap

- Dividend discount model for banks and insurers
- FX conversion when statements and price differ

## Tech stack

React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix), Recharts, jsPDF, Vitest, Supabase Edge Functions (Deno), deployed on Vercel.

## License

[MIT](LICENSE) © 2026 Tommaso Ferraro
