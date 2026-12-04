# Bharat InfraPulse — 3-minute examiner walkthrough

Open http://localhost:5173 (already running). It opens directly on **District Overview** — Pune district, schematic map left, ranked areas right.

## 0:00–0:40 — One citizen voice becomes a cluster
Go to **Citizen Report**. Click the first example (Marathi, hospital travel). Select **Khed** — point out that “our village” does not identify a location, so the app asks rather than inventing one. Click **Analyse report**: original Marathi, interpreted English, language, sector Healthcare, urgency “frequency / delay mentioned” — and nothing invented about severity, population or travel time. Click **Confirm and submit report** → receipt `RPT-0071`. Note the before/after table: raw 18→19, distinct 12→13, priority 75.7→77.8. Click **View this report in its cluster** — the overview opens on Khed, the new report highlighted.

## 0:40–1:20 — Why is this a priority?
On Khed, click **“Why is this a priority?”** Read the two largest contributors aloud, then the table: raw values, units, normalised values, weights and contributions that add to 75.7 (77.8 after your new report). Click an evidence ID (`INV-KH-HC-01`, `PRJ-KH-01`) — each opens the actual record. Point at the service box: demand 18,400 vs capacity 9,200 visits/month, planned PHC adds 3,600, **residual gap 5,600 remains** — the planned project only partly meets the need. Mention the missing evidence and the reporting-bias flag underneath.

## 1:20–1:50 — Complaints are not need
Click **Compare with complaint count**. Junnar is #6 by complaints (6 reports) but **#4 on evidence** — because its gap is 67.5% and vulnerability 88/100, documented independently of how many people complained. This is the responsible-AI point: more complaints ≠ greater need.

## 1:50–2:40 — Investment Lab
Open with the **Junnar insight** beside the map (“Why does Junnar move from 6th to 4th?”) and click it — Junnar is selected and the comparison shows it rose 2 places on a 67.5% shortfall and 88/100 vulnerability. Go to **Investment Lab**. Budget **₹500 crore**, strategy Population Reach, **Optimise**: P01, P03, P05, P06, P07, P08, P09 — ₹498 crore, ₹2 crore unspent — the result sits right under the controls. Save as **Scenario A**. Switch to **₹200 crore**, optimise: only P03, P05, P08 (₹198 crore). Save as **Scenario B** and read the comparison: kept / added / removed. Switch strategy to Vulnerability Reduction at ₹500 crore — the portfolio changes (P02 Junnar PHC enters). Run **Stress-test costs**: P01, P03, P07, P08, P09 survive +10% and +20% costs; P05, P06 drop out. Pick an excluded project and click **Explain** — the answer names its cost and what it would displace. From Khed's detail panel, **Test an investment for Khed**: toggle the PHC expansion and the mobile vans to show the shortfall falling 9,200 → 5,600 → 7,300 → 3,700 visits/month.

## 2:40–3:00 — Human review, then close
Go to **Review Log**: the 8-stage trace for the Khed cluster (interpretation → duplicate check → cluster → supply → equity → priority → budget → review), each stage naming whether it was a model call, local rule, calculation or reviewer action. Approve the scenario with a note, then **Print one-page decision brief**. Close with: “Instead of waiting for infrastructure problems to become crises, this helps governments identify where action will matter most — and show their working.”
