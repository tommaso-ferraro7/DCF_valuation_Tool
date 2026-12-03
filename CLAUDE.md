# DCF Valuation Suite — istruzioni per Claude Code

## Scopo del progetto
- Progetto da portfolio, linkato nel CV: deve essere corretto, testato, documentato e ordinato. Non è un prodotto per altri utenti.
- Priorità, in quest'ordine: 1) correttezza e test, 2) repo pulito e README, 3) una funzione di punta: modulo FCFF (flusso di cassa dal conto economico).
- Fuori scopo finché non lo chiedo: nuovi utenti o login, pagamenti, nuove fonti di dati, redesign grafico.

## Come lavorare con me
- Rispondi in ITALIANO, semplice, un passo alla volta. Codice, commenti, nomi di file e messaggi di commit in inglese.
- Spiega ogni comando in una riga.
- Prima di modificare file: dimmi QUALI file cambi e perché, e aspetta il mio OK. Un "OK" vale solo per il passo appena discusso.
- Comandi di sola lettura (cat, ls, git status, git --no-pager diff, test, tsc, lint) puoi lanciarli senza chiedere.
- Non cambiare oltre quanto chiedo: se vedi un miglioramento, dimmelo in una riga e chiedi.
- Leggi il codice prima di modificarlo. Diagnostica con output veri, non indovinare.
- Se qualcosa è incerto o non provato, dillo chiaramente.
- Avvisami quando la conversazione sta diventando lunga.

## Regole sulla finanza (importante)
- Non cambiare le formule in src/lib/dcf.ts senza chiedermelo prima.
- Ogni formula nuova o modificata ha un test con valori calcolati a mano, con il calcolo scritto nel commento. Riferimento: WACC di default = 0.7 × 8.55 + 0.3 × 2.625 = 6.7725%.
- Convenzioni da non cambiare in silenzio: sconto mid-year (t = anno − 0.5), valore terminale Gordon Growth scontato con lo stesso esponente, matrice WACC × TGR 5×5.
- Dati di test: solo numeri inventati e dichiarati tali, oppure bilanci pubblici (report annuali). MAI dati dalle slide del corso (Bloomberg, "uso aziendale").

## Verifica dopo ogni modifica
- npx tsc --noEmit -p tsconfig.app.json
- npm run build
- npm run lint
- npm test
- Riporta l'esito di tutti e quattro. Se uno fallisce, dimmelo prima di andare avanti.

## Sicurezza
- NON leggere, stampare o citare il contenuto di .env. Se un comando stamperebbe variabili d'ambiente (env, printenv), non lanciarlo.
- Lavora solo sul branch miglioramenti-dcf, mai direttamente su main. Un commit per ogni correzione.
- Commit e push solo col mio OK. Prima di ogni commit: git status e controlla che non ci siano .env, node_modules, dist.
- Merge su main solo con git merge --ff-only e solo col mio OK. Se Vercel è collegato al repo, un push su main aggiorna il sito linkato nel CV: verifica prima come è configurato.
- Non installare né rimuovere dipendenze senza dirmelo.
- L'edge function fetch-live-data usa endpoint non ufficiali di Yahoo: non aggiungere altre fonti di dati senza il mio OK.

## Scorciatoie
- "controllo!" -> lancia i 4 comandi di verifica e riassumi in 3 righe.
- "passo!" -> aggiorna la sezione STATO (mostrami prima la modifica).
- "vai" = sì a tutte le proposte che hai appena elencato (non vale come OK a cambiare file).

## STATO (aggiornare con "passo!", massimo 6 righe)
- Branch: miglioramenti-dcf, unito in main con --ff-only il 2026-12-03 (Fase 3: difetti, design e punto 27; push di tutti e due). Ultimo commit di codice: b5072ce. CI GitHub Actions (.github/workflows/ci.yml): tsc, build, lint, test con Node 24 a ogni push e PR.
- Chiusi: punti 1–7, 9–13, 15, 17, 18, 19, 22, 24, 27 (Fasi 1, 2 e 3 chiuse). Solo npm, Node 24 come Vercel. .env fuori da git. Edge function v9 (2026-12-03): codice identico al repo (download + diff), aggiunge total_revenue, operating_margin, da_pct_revenue (stima); la v8 non è mai stata vista, causa non verificata.
- Verifiche: tsc ✅, build ✅, lint ✅ (0 errori, 3 avvisi react-refresh), npm test ✅ (166 test: dcf, formatters, i18n, currency, capitalStructure, waccWarnings, liveData, noResult, inputs, plausibility, waterfall, scenarioView, pdfExport, sensitivityColor, pvSplit, edge function parse.ts).
- Fase 3 (2026-12-03): scritte IT/DE rimaste tradotte; soglia TV unica da VALIDATION (85%); testi FCF/FCFF secondo la modalità; Fetch arrotondato (prezzo 2 decimali, 4 sotto 1, pence arrotondati prima della conversione; azioni 3; importi 0,1 M; beta e % 2); matrice con colore proporzionale allo scostamento (sensitivityColor.ts); grafico PV con barra unica flussi/TV (pvSplit.ts) e barre per anno; valori sul waterfall; WACC Builder sotto il tasso di sconto. Punto 27: il Fetch compila ricavi, margine EBIT (Y1 = Y5) e D&A stimata (margine EBITDA − EBIT, avviso "da verificare"), solo in FCFF gli avvisi. Provato da lei in locale: chiaro/scuro, IT/DE, telefono, AAPL (478,834 / 33.01 / 2.8), JPM senza D&A.
- Prossimo: da scegliere tra 20, 21, 23, 25, 26, 28 (README per ultimo).

## IN SOSPESO (uno alla volta)
8. README completo: RIMANDATO, si fa per ultimo, dopo i miglioramenti al sito, insieme agli screenshot. In inglese. Struttura approvata:
   1) Titolo + una riga, link al sito, badge essenziali. 2) Screenshot in docs/screenshots/ (li fa lei). 3) What it does: input manuali o live, WACC CAPM o manuale, EV/equity/valore per azione/upside (±5%), matrice 5×5, grafici, scenari, PDF e appunti, EN/DE/IT, tema chiaro/scuro, dati nel browser. 4) The model: FCF a 5 anni, mid-year (t − 0.5), Gordon scontato con lo stesso esponente, EV → equity → per azione, formula WACC con esempio 6.7725%, unità (milioni, percento), casi senza risultato. 5) Testing: test su dcf.ts + tsc/build/lint. 6) Getting started: Node 24, npm install, .env.example (solo nomi), npm run dev (verificare cosa funziona senza Supabase). 7) Architecture: file principali. 8) Live data & limitations: Yahoo non ufficiale, punti 17/18/19, non è consulenza finanziaria. 9) Roadmap: FCFF, messaggi tradotti. 10) Tech stack.
   Già deciso: link https://dcf-valuation-tool-cdo4-tau.vercel.app; licenza MIT, "Tommaso Ferraro 2026"; sezione sui limiti sì; dati di default = "illustrative figures, not real data"; valori dei test = "computed independently of the app code".
14. Vulnerabilità npm audit: jspdf + jspdf-autotable fatti. Restano 8: react-router e strumenti di sviluppo (vite, vitest e dipendenze), rimandati.
20. Soglia warnFCF (100.000 M) uguale per tutte le valute: con JPY scatta per quasi ogni grande azienda.
21. ADR: rapporto tra quota americana e azione vera, sharesOutstanding potrebbe non corrispondere al prezzo.
23. Edge function aperta a tutti (verify_jwt spento): valutare di attivarlo, il client supabase.functions.invoke manda già la chiave publishable.
25. CI: type-check dell'edge function (deno check con setup-deno nella GitHub Action) e aggiornare actions/checkout e actions/setup-node alla versione che usa Node 24 (avviso di GitHub: Node 20 deprecato).
26. Edge function, al prossimo deploy: se Yahoo non manda il settore, mandare un valore vuoto invece di "Industrials" (parse.ts), così il sito può elencarlo tra i campi non arrivati (punto 24).
28. Società finanziarie (settore Financial Services, es. JPM): avviso che FCFF/WACC non sono adatti alle banche, con rimando a un modello a dividendi (DDM). Per JPM Yahoo non manda né FCF né D&A stimata (verificato 2026-12-03).

## Architettura, comandi e gotchas

### Project

Single-page DCF (Discounted Cash Flow) valuation tool: React 18 + Vite + TypeScript + Tailwind + shadcn/ui, deployed on Vercel (SPA rewrite in `vercel.json`). Optional live market data comes from a Supabase Edge Function that scrapes Yahoo Finance. Node version is pinned in `.nvmrc` (24, same as Vercel).

### Commands

```bash
npm run dev            # Vite dev server on http://localhost:8080
npm run build          # type-check src/ (tsconfig.app.json) and config files (tsconfig.node.json), then vite build
npm run preview
npm run lint           # eslint . (see note below)
npm test                                    # all tests (vitest run)
npm test -- src/path/to/file.test.ts        # single file
npm test -- -t "test name"                  # single test by name
npx tsc --noEmit -p tsconfig.app.json       # real type-check of src/
```

- **Type-checking gotcha:** root `tsconfig.json` has `"files": []` with project references, so a plain `tsc` checks nothing; always pass `-p tsconfig.app.json` for `src/` and `-p tsconfig.node.json` for `vite.config.ts` / `vitest.config.ts` (both run in `npm run build`). TS is non-strict (`strict: false`, `noImplicitAny: false`).
- ESLint 9 flat config (`eslint.config.js`), lints every `.ts/.tsx` including `supabase/functions/`. `npm run lint` passes with 0 errors; 3 `react-refresh/only-export-components` warnings (`ui/badge`, `ui/button`, `ui/sonner`) are left as is.
- Tests: Vitest with jsdom, globals on, setup in `src/test/setup.ts` (jest-dom + `matchMedia` stub). Test files match `src/**/*.{test,spec}.{ts,tsx}`. Unit tests for the DCF engine are in `src/lib/dcf.test.ts` (expected values computed independently, with the calculation in comments).
- npm is the only package manager (`package-lock.json`); bun lockfiles were removed.
- `.env` is not tracked: copy `.env.example` to `.env` and fill in the values locally. On Vercel, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set for Production and Preview (verified 2026-12-02).
- **Edge function deploy is manual:** pushing to GitHub or deploying on Vercel does NOT update it. From the repo root: `supabase functions deploy fetch-live-data --project-ref rvjpxkxpjahuzlltoeqj --no-verify-jwt --use-api` (Supabase project "DCF valuation tool", the one in `VITE_SUPABASE_URL`; CLI already logged in). It changes the function used by the live CV site immediately, so only additive changes, and only with OK. Check afterwards with `supabase functions list --project-ref rvjpxkxpjahuzlltoeqj` (v5 = 2026-12-03, adds `financial_currency`; v7 = 2026-12-03, parsing moved to `parse.ts`, adds `total_debt` / `total_cash`, `net_debt` = debt − cash; v9 = 2026-12-03, live now, adds `total_revenue`, `operating_margin`, `da_pct_revenue`; v8 was never seen, cause not verified). Deploying ANY other function in the project (e.g. a temporary check function) also bumps the version number of `fetch-live-data` (v6 on 2026-12-03 with identical code): to check what is really live, download it to a scratch folder with `supabase functions download fetch-live-data --project-ref rvjpxkxpjahuzlltoeqj --use-api --workdir <scratch>` and diff it with the repo. The old Lovable project `lryxqkzrnaqhmeylypwn` is not accessible (403).
- Path alias `@/` → `src/`.

### Architecture

**State lives in `src/pages/Index.tsx`.** It owns `inputs: DCFInputs`, `scenarios`, `lang`, `theme`, `liveMode` and the active section. Each is persisted to `localStorage` under the keys in `STORAGE` (`src/lib/constants.ts`). Saved inputs and scenario inputs go through `withDefaults` (`src/lib/inputs.ts`) on load, so data saved before a field existed gets the default (missing `valuationMode` = simple). The DCF result is derived with `useMemo(calculateDCF(inputs))` and passed down. There is no router-level navigation between sections: `Sidebar` switches `active`, and `Index` conditionally renders `InputSection` / `ResultsSection` / `ChartsSection` / `ScenariosSection`. All of them receive `lang` as a prop.

**Calculation engine: `src/lib/dcf.ts`.** It is pure and has no React.
- `calculateDCF` uses a fixed 5-year explicit forecast plus a Gordon-growth terminal value on the year-5 flow. Mid-year convention shifts discount exponents by 0.5, including the TV exponent. It returns `null` when `terminalGrowthRate >= wacc`, shares or price are not > 0, or (FCFF mode) `baseRevenue` is not > 0, so callers must handle a null result. `blockingErrorKey` (`src/lib/noResult.ts`) mirrors these checks and gives the message key.
- Two valuation modes (`inputs.valuationMode`); only the 5 cash flows depend on it (`projectCashFlows`), discounting / TV / EV / verdict are shared code. `"simple"` (default): `baseFCF` compounding at `fcfGrowthRate`. `"fcff"`: `projectOperating` builds revenue (growth linear from `revenueGrowthStart` in Y1 to `revenueGrowthEnd` in Y5, `linearPath`), EBIT (margin linear the same way), FCFF = NOPAT + D&A − capex − ΔNWC, with D&A, capex and NWC as % of revenue and ΔNWC = NWC% × (revenue_t − revenue_t−1). Tax uses `taxRate` (same as the WACC) only on positive EBIT, no loss carry-forward (declared simplification). The result carries `operating` rows (FCFF only), `tvShareOfEV` (PV of TV / EV in %, null when EV <= 0) and `impliedTvMultiple` (TV / EBITDA Y5, FCFF only, null when EBITDA <= 0).
- Verdict `NOT_MEANINGFUL`: simple mode with `baseFCF <= 0`, FCFF mode with FCFF of year 5 <= 0.
- Units: monetary amounts (`baseFCF`, `netDebt`) are in **millions**, `sharesOutstanding` is in **millions**, and every rate is a **percent number** (9 means 9%) that is divided by 100 internally.
- The verdict threshold is ±5% upside.
- `calculateWACC` is CAPM-based. When `useWaccDecomposition` is on, `InputSection` has an effect that writes the computed WACC back into `inputs.wacc`, so `wacc` is always the single source used by `calculateDCF`.
- `generateSensitivityGrid` produces a 5×5 grid (WACC ±1% by TGR ±0.5%) by re-running `calculateDCF`.

**Validation** sits in `InputSection` (`blockingError` and soft `warnings`), using thresholds from `VALIDATION` in `constants.ts`. Plausibility warnings on the result (`src/lib/plausibility.ts`, shown in `ResultsSection`): TV share of EV above `TV_SHARE_HIGH` (85%), with a different message above 100%; the implied multiple has no threshold.

**i18n: `src/lib/i18n.ts`.** It is a hand-rolled dictionary, not a library. There are three languages (`en`, `de`, `it`), each a flat `Dict`, with a parallel `TOOLTIPS` map of `{title, description, formula?, typical?}` used by `HelpHint`. Look strings up with `t(lang, key)`; a missing key falls back to the key itself. **Any new UI string must be added to all three dictionaries** (and to all three tooltip maps if it has a tooltip). `de` and `it` start as a copy of `en` (`...en`), so a key missing there silently shows English: add new keys to the list in `src/lib/i18n.test.ts` that checks they are translated.

**Live data flow:**
1. `InputSection` calls `supabase.functions.invoke("fetch-live-data", { body: { ticker } })`.
2. The Deno edge function `supabase/functions/fetch-live-data/index.ts` does Yahoo's cookie + crumb handshake (fc.yahoo.com, then getcrumb, then quoteSummary). `index.ts` only does the network part; the field mapping is pure code in `parse.ts` (`parseQuoteSummary`, `netDebtFrom`), unit-tested with Vitest in `parse.test.ts`. It returns snake_case fields (`FetchResult`), amounts in millions: `company_name`, `current_price`, `currency` (price currency, e.g. `GBp`), `financial_currency` (statements currency), `shares_outstanding`, `market_cap`, `free_cash_flow` (`financialData.freeCashflow`, else operating cash flow + capex from the cash-flow statement), `beta`, `industry` (`summaryProfile.industry`, else sector, else the literal "Industrials"). Debt fields come from Yahoo `financialData` (latest quarter): `total_debt` (gross debt), `total_cash`, and `net_debt` = `total_debt` − `total_cash`, sent only when both are known (never with cash silently set to 0). Operating fields (v9, `financialData`, trailing 12 months): `total_revenue` (millions, statements currency), `operating_margin` (percent), `da_pct_revenue` (percent, ESTIMATE = EBITDA margin − operating margin, `daPctFrom`; undefined when a margin is missing or the difference is negative). Any numeric field can be missing (undefined) in the response.
3. The client merges those fields into `inputs` with `applyLiveData` (`src/lib/liveData.ts`, pure, tested in `liveData.test.ts`). Values are rounded (`LIVE_DECIMALS`: price 2 decimals, 4 below 1, rounded in the quoted unit before the pence/cents conversion; shares 3; amounts 1; beta and percents 2). A missing numeric field gets a placeholder (`MISSING_PLACEHOLDERS`: price, shares, FCF, net debt, revenue, D&A = 0, beta = 1; EBIT margin Y1 and Y5 = 0), never the previous company's value, and is returned in `missing`; `missingNotices` turns that list into the messages (red for net debt, one list for the other placeholders, currency, gross debt, "estimated D&A"; revenue/EBIT margin/D&A notices only in FCFF mode), and `withoutEdited` drops a field from the list once it is edited by hand. The fetched EBIT margin fills both Y1 and Y5. `total_debt` is used only for the market equity weight E/(E+D) (`src/lib/capitalStructure.ts`), else the 70% default. `mapYahooIndustry` (`src/lib/industryMapper.ts`) buckets Yahoo's industry string into `INDUSTRY_KEYS` by keyword match. Rule order matters; the fallback is "Industrials". The industry is context only: no calculation uses it.
4. JWT verification is disabled for this function in `supabase/config.toml`.

Supabase client config comes from `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env`. `src/integrations/supabase/types.ts` is the generated DB types file.

**Currency:** `inputs.currency` (set by live fetch) is the single source for symbols: `src/lib/formatters.ts` requires it, i18n labels use a `{cur}` placeholder filled by `tc(lang, key, currency)`, and the PDF shows the ISO code. `src/lib/currency.ts` converts minor-unit quotes (GBp, ZAc, ILA → price / 100) and warns when `inputs.financialCurrency` differs from the price currency (no FX conversion).

**Export:** `src/lib/pdfExport.ts` builds the PDF report (jsPDF + autotable) and the clipboard text export from `inputs` + `result`. Both are in English on purpose, whatever the UI language: do not translate them. Table rows and the clipboard text are pure functions (`inputRows`, `operatingRows`, `summaryRows`, `clipboardText`) tested in `pdfExport.test.ts`; the PDF uses ASCII `->` and `-` because the built-in font may lack the Unicode signs.

**Charts (`ChartsSection`):** the EV waterfall uses `[low, high]` range bars from `waterfallRows` (`src/lib/waterfall.ts`), so negative steps and steps crossing zero are drawn correctly, with the value on each bar. The PV chart has one horizontal bar split flows / TV from `pvSplit` (`src/lib/pvSplit.ts`: shares of EV only when EV > 0 and both parts >= 0, else amounts only and the `pvSplitNA` note), plus one bar per year. Sensitivity matrix colors come from `src/lib/sensitivityColor.ts`: no tint within ±5% of the price (`FAIR_BAND`, same as the verdict), then green/red with opacity growing linearly from 0.12 to 0.55 at a 40% gap; text keeps the theme foreground; `SENSITIVITY_LEGEND_GRADIENT` is the legend strip.

**UI:** `src/components/ui/*` are shadcn-generated primitives (config in `components.json`). Only the components the app actually uses are kept (unused ones and their packages were removed); add new ones via shadcn rather than hand-writing them. Theme colors are HSL CSS variables in `src/index.css` (including custom `--success`), and dark mode is class-based (`.dark` on `<html>`, toggled by `Index`). `font-mono-fin` is a custom utility class used for numeric displays.

Code comments are a mix of English and Italian.
