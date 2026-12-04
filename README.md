# Bharat InfraPulse — Citizen Demand & Infrastructure Investment Intelligence

**Tagline:** From citizen voice to national action.
**Pilot:** Pune district, Maharashtra (Khed, Maval, Mulshi, Haveli, Junnar, Baramati) · **Demo dataset — all figures illustrative, no real citizen data.**

Pimpri Chinchwad University, Department of Computer Science & Engineering — Group 10: Nikhil Choudhary, Meet Patil, Krishna Nagpure, Shivam Aghera. Guide: Prof. Ganesh R. Arbad. A.Y. 2026–27, Semester V.

## Live

- **App (Vercel, production): https://bharat-infrapulse.vercel.app**
- **Source (GitHub): https://github.com/shvm51/bharat-infrapulse**
- Local: http://localhost:5173 (`npm start`)

Vercel serves `public/` as a static site plus the `api/analyse` serverless function (returns 501 without a Gemini key, so the live site runs in the labelled local interpretation mode). To enable Gemini on Vercel, set `GEMINI_API_KEY` in the Vercel project settings and redeploy. Redeploy after a push: `npx vercel deploy --prod --yes` from this folder (project already linked; first deploy needed `vercel.json` with `"framework": null, "outputDirectory": "public"` — without it Vercel treated the repo as a Node server and failed looking for an entrypoint).

## Run it (exact steps)

```bash
cd bharat-infrapulse
npm start            # or: node server.js
# open http://localhost:5173
```

No dependencies, no build step, no API key required. The server is Node stdlib only; the app also works as static files (`python3 -m http.server 5173 --directory public`), except the Gemini proxy (see below).

**Reset demo data:** header **Demo tools → Reset demo data** → confirm. This clears everything added in this browser (localStorage key `bip_state_v1`) and restores the seed exactly: 70 reports, 54 distinct incidents.

## What runs locally vs through Gemini

| Feature | Without a key (default) | With a key |
|---|---|---|
| Multilingual interpretation, duplicate check, clustering, priority arithmetic, forecast, optimiser, stress test, review log | **Local, fully working** — labelled “Local interpretation mode”, small multilingual vocabulary, editable fields | Same calculations (never delegated to the model) |
| Report interpretation wording | Local rules | Gemini 2.5 Flash, server-side via `POST /api/analyse` |
| Photo interpretation | Photo preserved as an attachment with status “stored locally, not analysed without Gemini” | Gemini vision text via the same server endpoint (photo is sent only when a key is configured) |

To enable Gemini: `GEMINI_API_KEY=… npm start`. The key stays on the server (environment variable); it is never written into the browser bundle. No key is bundled in this repo.

## Structure

```
public/index.html   workspace shell (4 destinations, About, Reset)
public/styles.css   navy / ivory / teal / amber-rust theme, 1366×768 legible
public/seed.mjs     reproducible synthetic seed — the ONLY source of figures
public/engine.mjs   priority, gap, forecast (OLS), duplicate detection, 0/1 knapsack
public/app.js       interface (map, intake, lab, review) — calls engine.mjs only
server.js           static server + Gemini proxy (stdlib only)
tests/acceptance.mjs  acceptance checks 1–6 (logic) — `npm test`
WALKTHROUGH.md      3-minute examiner walkthrough
```

## Seeded records used for the walkthrough

- **70 citizen reports, 54 distinct incidents**, Dec 2025 – Nov 2026, across 8 clusters (6 flagship + 2 secondary). Stable IDs: reports `RPT-0001…`, incidents `INC-…`, clusters `CL-…`, inventory `INV-…`, projects `PRJ-…`, candidates `P01…P10`.
- **Khed healthcare-access cluster `CL-KH-HC-01`:** 18 reports, 12 distinct incidents, 42,800 people affected. Demand 18,400 vs capacity 9,200 visits/month → shortfall 9,200 (50.0%). Planned `PRJ-KH-01` (Khed PHC expansion) adds 3,600 → **residual gap 5,600 visits/month** — the planned project addresses only part of the need.
- **Junnar healthcare-access cluster `CL-JN-HC-01` (the underserved case):** only 6 reports, 5 distinct incidents, but demand 12,600 vs capacity 4,100 visits/month → shortfall 8,500 (**67.5%**, largest in the pilot), vulnerability 88/100 (highest).
- **Priority formula (prototype assumptions):** Priority = 0.30×Citizen Demand + 0.20×Population Affected + 0.15×Infrastructure Gap + 0.15×Vulnerability + 0.10×Economic Impact + 0.10×Urgency, each input normalised 0–100. Demand = distinct incidents ÷ 14 × 100; Population = affected ÷ 51,400 × 100; Gap = shortfall ÷ demand × 100.
- **Seeded rankings (verified by `npm test`):**
  - Evidence-based: #1 Khed 75.7, #2 Maval 69.6, #3 Mulshi 64.4, **#4 Junnar 61.7**, #5 Haveli 51.0, #6 Baramati 50.5.
  - Complaint count: #1 Khed 23 reports, #2 Maval 16, #3 Mulshi 10, #4 Haveli 8, #5 Baramati 7, **#6 Junnar 6**. Junnar moves **+2 places** under evidence.
- **Forecast:** OLS linear trend on 12 monthly distinct-incident counts (Dec 25–Nov 26), next 3 months extrapolated, clamped at 0. Khed HC slope +0.077/month → Dec 26: 1.5, Jan 27: 1.6, Feb 27: 1.7 distinct incidents/month. Labelled “reporting trend only — not verified growth in service need”.

## Expected before / after (Marathi walkthrough)

Submit the Marathi example *“आमच्या गावातून हॉस्पिटलला जाण्यासाठी खूप वेळ लागतो.”* with **Khed** selected → receipt `RPT-0071`, cluster `CL-KH-HC-01`, new incident `INC-KHHE-13-U`:

| Khed HC cluster | Before | After |
|---|---|---|
| Raw submissions | 18 | **19** |
| Distinct incidents | 12 | **13** |
| Priority score | 75.7 | **77.8** (rows in the Why panel sum to 77.81) |

Resubmit the exact same report → raw 19 → **20**, distinct stays **13**, score stays **77.8**. “Our village” never invents a location: with no area selected the form asks the user to select one.

## Expected portfolios (Population Reach strategy, verified by `npm test`)

- **₹500 crore:** P01, P03, P05, P06, P07, P08, P09 — cost **₹498 crore**, unspent ₹2 crore, combined reach 2,26,220 people (may include overlap).
- **₹200 crore:** P03, P05, P08 — cost **₹198 crore**, unspent ₹2 crore, combined reach 1,00,900 people (may include overlap).
- **₹500 crore, other strategies (genuine trade-off):** Vulnerability Reduction → P01, P02, P03, P05, P07, P08, P10 (₹483 crore, reach 2,14,100); Economic Impact at ₹500 crore coincides with Population Reach (P01, P03, P05, P06, P07, P08, P09) but differs at ₹200 crore (P03, P09).
- **Stress test (₹500 crore, Population Reach):** survive all three cost assumptions (baseline, +10%, +20%) — P01, P03, P07, P08, P09; drop out — P05, P06.
- **Zero budget:** no project selected; message names the least expensive candidate (₹38 crore, P07).

## Examiner improvements (2026-12-04, v2)

- **Mulshi data correction.** The old P04 record showed 52,000 people reached for 6,400 households — implying 8.1 people/household, which the records cannot support. Corrected: households and people are now separate fields; people = households × **4.2 people/household** (illustrative assumption, shown on screen and in About the data). P04: 6,400 households → **26,880 people**; P06 (same error): 4,600 households → **19,320 people** (was 31,900). Population Reach now optimises one people-based metric for every project. The correction changed the ₹200 crore portfolio (was P03, P06, P07; now P03, P05, P08) and the ₹500 crore reach (was 2,38,800; now 2,26,220). Portfolio totals are labelled “Combined project reach · may include overlap.”
- **Junnar opening discovery.** A clickable insight beside the map — “Why does Junnar move from 6th to 4th? Only 6 reports in area, yet a 67.5% healthcare shortfall.” — selects Junnar, highlights its ranking row and opens a comparison (largest upward movement first, “rose 2 places”). All names, ranks and counts are generated from the active dataset and respect the sector filter; under Healthcare-only ranking nothing moves, so the callout hides.
- **Map.** Multi-taluka schematic (all 14 Pune talukas drawn, pilot talukas coloured by layer, others muted), explicitly labelled schematic — no verified surveyed boundary file of suitable size was available to bundle (national sub-district GeoJSON runs to hundreds of MB), so no real boundary geometry is claimed. Two-way selection with the ranking list is preserved; the legend and units update per layer. Header is compacted for 1366×768; Reset moved into a “Demo tools” menu (with confirmation); the seed/data note moved into “About the data.”
- **Investment Lab.** The result now sits immediately below the budget/strategy controls: projects funded, amount allocated, amount remaining, funded names with IDs, and a kept/added/removed comparison against the last saved scenario. Changing the budget or strategy marks the previous result stale until Optimise is pressed. ₹0 returns a clear empty result. Knapsack explanation, tie-break and utility formula are behind “How this was calculated.”
- **Khed what-if.** “Test an investment for Khed” on the healthcare detail panel opens the Lab with Khed's context: demand 18,400, capacity 9,200 visits/month. Toggling PHC expansion (+3,600) and mobile vans (+1,900) gives remaining shortfalls **9,200 / 5,600 / 7,300 / 3,700** visits/month, with the arithmetic shown. PHC expansion is one intervention, **INT-KH-PHC-01**, linking planned project PRJ-KH-01 and candidate P01 — capacity counted once. It is planned, **not funded**: selecting P01 in the optimizer consumes ₹95 crore of the simulated budget. Manual what-if selections are visibly distinct from the optimizer's portfolio.
- **Citizen report.** English / मराठी / हिन्दी switch for the form (labels, buttons, help, validation, confirmation, receipt); entered text and selected area survive switching. Natural copy: “Try a Marathi example”, “Play Marathi sample recording”, “Use sample transcript”, “Enter transcript manually”. The original citizen wording stays visible beside the interpretation, and the receipt still links to the correct cluster.

## Acceptance checks — actually run

`npm test` (`tests/acceptance.mjs`, same seed + engine the browser uses): **23 passed, 0 failed** (2026-12-04, after the v2 corrections). The real UI is also exercised end-to-end in a jsdom smoke run (`/tmp/bip-smoke2/smoke.mjs`, not shipped): **32 passed, 0 failed** — Junnar callout click → Junnar selected + comparison panel, sector filter hides the callout, map layer switches, all four Khed what-if scenarios (9,200 / 5,600 / 7,300 / 3,700), ₹500/₹200/₹0 lab runs with totals adding up, stale marking on budget change, Marathi form switch mid-entry preserving text and area → submission → receipt `RPT-0071` → cluster view.

| # | Check | Result |
|---|---|---|
| 1 | Marathi sample + Khed → correct cluster, survives refresh (localStorage) | Pass (UI smoke; persistence = localStorage, Reset restores seed) |
| 2 | Same incident resubmitted → raw +1, distinct & score unchanged | Pass (19→20 raw, 13 distinct, 77.8) |
| 3 | Independent incident → cluster updates, score rows reconcile | Pass (12→13 distinct, 75.67→77.81, rows sum 77.81) |
| 4 | Complaint count → evidence priority: Junnar moves | Pass (#6 → #4, +2; gap 67.5%, vulnerability 88) |
| 5 | ₹500 vs ₹200 portfolios within budget, comparison names changed projects | Pass (see above) |
| 6 | Zero budget / missing evidence / no Gemini key / no map tiles | Pass — zero budget explains itself; gap is `null` (shown as “gap unavailable”, never a number) when demand is missing; no-key mode is the labelled local mode; the map is a bundled schematic SVG, no tiles needed |
| 7 | Save decision → refresh → export brief → reset returns original state | Logic + UI flow verified in smoke run; reset verified by re-running `npm test` on the seed (state is browser-local, so the examiner should do this live: approve in Review Log, refresh, export, Reset) |

**Known limits (honest):** Google Fonts (Barlow Condensed / DM Sans / Noto Sans Devanagari) loads from Google when online and falls back to system fonts offline — Devanagari still renders via system fonts. Voice recording uses the browser microphone; without it, manual transcription or the bundled sample is offered and labelled. The map is schematic (labelled “not to scale”), not geographic tiles — deliberate, so the demo works offline.
