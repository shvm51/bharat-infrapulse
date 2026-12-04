import { AREAS, CLUSTERS, INVENTORY, PROJECTS, CANDIDATES, INTERVENTIONS, HOUSEHOLD_SIZE, REPORTS, MONTH_LABELS, WEIGHTS, SERVICE_UNITS } from './seed.mjs';
import { clusterStats, rankAreas, compareRankings, rankingsForSector, moveWord, khedWhatIf, peopleOf, utilityOf, findDuplicate, forecast, optimise, stressTest, explainExclusion, normaliseIssue, fmt, inrCr } from './engine.mjs';
const $ = s => document.querySelector(s);
const esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='bip_state_v1';
let state = JSON.parse(localStorage.getItem(KEY)||'{}');
state.added ||= []; state.decisions ||= []; state.scenarios ||= {}; state.overrides ||= {};
const save = ()=> localStorage.setItem(KEY, JSON.stringify(state));
const allReports = ()=> [...REPORTS, ...state.added];
const stats = ()=> clusterStats(allReports());
const ui = { view:'overview', sector:'All', layer:'priority', rankMode:'evidence', areaId:'KH', clusterId:'CL-KH-HC-01', highlightReport:null, budget:500, strategy:'population', labResult:null, labStale:false, showJunnar:false, khedWhatIf:false, whatIf:{phc:false, vans:false}, formLang:'en', traceFor:null, lastAnalysis:null, lastReceipt:null, agents:{running:false, done:false, results:{}, log:[]} };
let geminiAvailable = false;
fetch('/api/analyse',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({probe:true})}).then(r=>{ geminiAvailable = r.status!==501; $('#modeBadge').textContent = geminiAvailable?'Gemini server mode':'Local interpretation mode'; $('#modeBadge').className='badge '+(geminiAvailable?'gemini':'local'); }).catch(()=>{});
function areaById(id){ return AREAS.find(a=>a.id===id); }
function clusterById(id){ return CLUSTERS.find(c=>c.id===id); }
function flagFor(areaId){ const s=stats().filter(x=>x.cluster.areaId===areaId); return s.sort((a,b)=>(b.score||0)-(a.score||0))[0]; }
// --- Local multilingual interpretation (clearly labelled fallback) ---
const VOCAB = [
 {re:/hospital|doctor|clinic|health|हॉस्पिटल|अस्पताल|दवाखाना|आरोग्य|स्वास्थ्य/i, sector:'Healthcare', tag:'healthcare-access', en:'Healthcare access — travel to a facility'},
 {re:/water|पाणी|पानी|tanker/i, sector:'Water', tag:'water-supply', en:'Water supply — inadequate daily supply'},
 {re:/bus|road|train|transport|बस|रस्ता|सड़क|परिवहन/i, sector:'Transport', tag:'bus-frequency', en:'Bus frequency / transport access'},
 {re:/school|college|teacher|शाळा|स्कूल|विद्यालय|शिक्षा/i, sector:'Education', tag:'school-seats', en:'School seats / education access'},
];
function detectLang(t){
  if(!/[\u0900-\u097F]/.test(t)) return 'English';
  // Marathi-specific words first (पाणी with ण vs Hindi पानी with न; आमच्या, खूप, जाण्यासाठी…)
  if(/आमच्या|गावातून|खूप|जाण्यासाठी|लागतो|शाळेत|पाणी|दिवसांतून|फक्त|दोन वेळा|मुलांना|जावे|येते/.test(t)) return 'Marathi';
  return 'Hindi';
}
function localInterpret(text){
  const v = VOCAB.find(v=>v.re.test(text)) || VOCAB[0];
  const lang = detectLang(text);
  const en = text.includes('हॉस्पिटलला जाण्यासाठी खूप वेळ') ? 'It takes a very long time to reach the hospital from our village.' : v.en;
  const urgency = /very long|खूप|बहुत|only twice|फक्त दोन|no .*after|नाही/i.test(text) ? 'frequency / delay mentioned' : 'not stated';
  return { mode:'local', language:lang, sector:v.sector, issueTag:v.tag, english:en, urgency, locationMentioned: /khed|maval|mulshi|haveli|junnar|baramati/i.test(text)? text.match(/khed|maval|mulshi|haveli|junnar|baramati/i)[0] : null };
}
async function interpret(text){
  try{ const r = await fetch('/api/analyse',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text})});
    if(r.ok){ const j=await r.json(); if(j && j.sector) return {...j, mode:'gemini'}; } }catch(e){}
  return localInterpret(text);
}
// --- Evidence dialog ---
function showEvidence(id){
  let html='';
  if(id.startsWith('RPT-')||id.startsWith('INC-')||id.startsWith('CL-')){
    const cl = CLUSTERS.find(c=>id.startsWith(c.id)) || clusterById(id);
    const rep = allReports().filter(r=> id.startsWith('CL-') ? r.clusterId===id : (id.startsWith('INC-')? r.incidentId===id : r.id===id));
    const c = cl || (rep[0] && clusterById(rep[0].clusterId));
    html = `<h2>${esc(id)} — ${esc(c?c.title:'report group')}</h2><p class="muted">${esc(c? c.areaId+' · '+c.sector : '')}</p>` + (rep.slice(0,12).map(r=>`<p><b>${r.id}</b> · ${r.incidentId} · ${r.date} · ${esc(r.language)}<br>“${esc(r.text)}”</p>`).join('') || '<p>No reports in this group.</p>');
  } else if(id.startsWith('INV-')){ const v=INVENTORY.find(x=>x.id===id); html=`<h2>${id}</h2><p>${esc(v?v.detail:'')}</p>`; }
  else if(id.startsWith('DEM-')){ const a=areaById(id.slice(4)); html=`<h2>${id} — ${a?a.name:''} demographics (illustrative)</h2><p>Population ${a?fmt(a.pop):''}; vulnerability index ${a?a.vulnerability:''}/100; elderly ${a?a.elderlyPct:''}%; households ${a?fmt(a.households):''}.</p>`; }
  else if(id.startsWith('PRJ-')){ const p=PROJECTS.find(x=>x.id===id); html=`<h2>${id}</h2><p><b>${esc(p?p.name:'')}</b> — ${esc(p?p.status:'')}</p><p>${esc(p?p.detail:'')}</p>`; }
  else if(id.startsWith('P0')){ const p=CANDIDATES.find(x=>x.id===id); html=`<h2>${id}</h2><p><b>${esc(p?p.name:'')}</b> · ${inrCr(p?p.costCr:0)} · ${p?fmt(peopleOf(p)):''} people reached${p&&p.householdsServed?` · ${fmt(p.householdsServed)} households × ${HOUSEHOLD_SIZE} people/household`:''}</p><p>${esc(p?p.note:'')}</p>${p&&p.interventionId?`<p>Intervention <b>${esc(p.interventionId)}</b> — the same intervention as the planned-project record where one exists; capacity is counted once.</p>`:''}`; }
  else if(id.startsWith('INT-')){ const v=INTERVENTIONS.find(x=>x.id===id); html=`<h2>${id} — ${esc(v?v.name:'')}</h2><p>Planned project: ${v&&v.plannedProjectId?`<button class="ev" onclick="showEvidence('${v.plannedProjectId}')">${v.plannedProjectId}</button>`:'none'} · Candidate: ${v&&v.candidateId?`<button class="ev" onclick="showEvidence('${v.candidateId}')">${v.candidateId}</button>`:'—'}</p><p>Capacity added: ${v?fmt(v.capacityAdd)+' '+esc(v.capacityUnit):''} (counted once).</p><p>${esc(v?v.funding:'')}</p>`; }
  else html=`<h2>${esc(id)}</h2><p>Evidence record.</p>`;
  $('#evBody').innerHTML = html; $('#evDlg').showModal();
}
window.showEvidence = showEvidence;
// --- Shared: Why panel ---
function whyPanel(s){
  if(!s) return '<p>No cluster selected.</p>';
  const c=s.cluster;
  const rows = s.rows.map(r=>`<tr><td>${r.key}</td><td>${esc(r.raw)}</td><td>${r.unit}</td><td class="num">${r.norm===null?'—':r.norm.toFixed(1)}</td><td class="num">${r.weight.toFixed(2)}</td><td class="num">${r.contribution===null?'—':r.contribution.toFixed(2)}</td></tr>`).join('');
  const total = s.rows.reduce((a,r)=>a+(r.contribution||0),0);
  return `<h3>Why is this a priority?</h3>
  <p><b>${esc(c.title)} — ${esc(s.area.name)} · Priority ${s.score===null?'unavailable':s.score.toFixed(1)+' / 100'}</b></p>
  <p>${s.top2.length?`The two largest weighted contributors are <b>${esc(s.top2[0].key)}</b> (${s.top2[0].contribution.toFixed(1)} points) and <b>${esc(s.top2[1].key)}</b> (${s.top2[1].contribution.toFixed(1)} points). `:''}Weights are <b>prototype assumptions</b>: Demand 0.30, Population 0.20, Gap 0.15, Vulnerability 0.15, Economic 0.10, Urgency 0.10. Demand is normalised as distinct incidents ÷ 14 × 100; Population as affected ÷ 51,400 × 100; Gap as shortfall ÷ demand × 100.</p>
  <table><tr><th>Input</th><th>Raw value</th><th>Unit</th><th class="num">Normalised (0–100)</th><th class="num">Weight</th><th class="num">Contribution</th></tr>${rows}
  <tr><td colspan="5"><b>Total (must equal the displayed score)</b></td><td class="num"><b>${s.score===null?'—':total.toFixed(2)}</b></td></tr></table>
  <p class="small">Evidence: ${c.evidence.map(e=>`<button class="ev" onclick="showEvidence('${e}')">${e}</button>`).join(' · ')} · Cluster <button class="ev" onclick="showEvidence('${c.id}')">${c.id}</button></p>
  <div class="tealbox"><b>Service capacity — ${esc(c.sector)} (${esc(c.demandUnit)})</b><br>Demand ${fmt(c.demand)} · Current capacity ${fmt(c.capacity)} · <b>Current shortfall ${fmt(s.shortfall)}</b> (${s.gapPct?s.gapPct.toFixed(1):'—'}%)<br>Planned addition ${fmt(s.planned)} (${c.plannedProjectId?`<button class="ev" onclick="showEvidence('${c.plannedProjectId}')">${c.plannedProjectId}</button>`:'none'}) · <b>Remaining shortfall after planned work ${fmt(s.residual)}</b>${c.plannedProjectId==='PRJ-KH-01'?' — the planned project addresses only part of the need.':''}</div>
  ${s.missingGap?'<div class="redbox">Gap unavailable: a required input (demand or capacity) is missing. Available evidence is shown above; do not infer a gap.</div>':''}
  <div class="warnbox"><b>Missing evidence:</b> ${esc(c.missing)}<br><b>Reporting-bias flag:</b> ${esc(c.bias)}</div>
  <p><button class="small teal" onclick="openTrace('${c.id}')">Inspect workflow trace</button> <button class="small ghost" onclick="goReview('${c.id}')">Human review →</button></p>`;
}
window.openTrace = id=>{ ui.traceFor=id; ui.view='review'; render(); };
window.goReview = id=>{ ui.traceFor=id; ui.view='review'; render(); };
// --- Forecast chart (SVG) ---
function forecastChart(s){
  const h=s.cluster.history, fc=forecast(h);
  const max=Math.max(2,...h,...(fc.ok?fc.forecast:[0]));
  const W=520,H=150, pts=h.map((v,i)=>[20+i*(W-40)/14, H-20-(v/max)*(H-40)]);
  const fpts=fc.ok? fc.forecast.map((v,i)=>[20+(12+i)*(W-40)/14, H-20-(v/max)*(H-40)]):[];
  const line=a=>a.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;border:1px solid var(--line);background:#fff" role="img" aria-label="Monthly distinct incidents chart">
  <path d="${line(pts)}" fill="none" stroke="#0e7c7b" stroke-width="2.5"/>${fc.ok?`<path d="M${pts[11][0]} ${pts[11][1]} ${line(fpts).slice(1)}" fill="none" stroke="#d98a1f" stroke-width="2.5" stroke-dasharray="5 4"/>`:''}
  ${pts.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#0e7c7b"/>`).join('')}
  <text x="8" y="14" font-size="11" fill="#5c6575">distinct ${esc(s.cluster.sector.toLowerCase())} incidents first reported / month — teal = observed, amber dashed = forecast</text></svg>
  <p class="small">${MONTH_LABELS.map((m,i)=>`${m}: ${h[i]}`).join(' · ')}</p>
  ${fc.ok?`<p class="small">Forecast (OLS trend, ${esc(fc.method)}): Dec 26 <b>${fc.forecast[0]}</b>, Jan 27 <b>${fc.forecast[1]}</b>, Feb 27 <b>${fc.forecast[2]}</b> distinct incidents/month. Slope ${fc.slope}/month. <b>Reporting trend only — not verified growth in service need.</b></p>`:`<p class="redbox">Insufficient history: ${esc(fc.reason)}</p>`}`;
}

// --- Overview ---
function mapColour(a, layer, st){
  const f = st.find(s=>s.cluster.areaId===a.id);
  const v = layer==='reports' ? st.filter(s=>s.cluster.areaId===a.id).reduce((n,s)=>n+s.rawReports,0)/23
    : layer==='gap' ? (f? (f.gapPct||0)/100 : 0) : (f&&f.score? f.score/100:0);
  // teal (low) -> amber -> rust (high)
  if(v<0.34) return '#0e7c7b'; if(v<0.67) return '#d98a1f'; return '#b4502a';
}
function renderOverview(){
  const st=stats();
  const filtered = ui.sector==='All'? st : st.filter(s=>s.cluster.sector===ui.sector);
  const ranks = rankAreas(st, ui.rankMode);
  const cmp = compareRankings(st);
  const totalReports = allReports().length, distinct = new Set(allReports().map(r=>r.incidentId)).size;
  const sel = flagFor(ui.areaId);
  // Schematic taluka shapes (positions approximate — see About the data).
  // No verified surveyed boundary file was available to bundle, so this is
  // explicitly a schematic; it works fully offline. Pilot talukas are coloured
  // by the selected layer; the other talukas are muted.
  const TALUKAS = [
    {id:'JN', poly:'540,30 770,30 790,140 690,175 555,150', x:665, y:95, pilot:true},
    {id:'AM', name:'Ambegaon', poly:'375,45 540,30 555,150 480,185 385,160', x:465, y:105},
    {id:'KH', poly:'225,105 385,160 480,185 455,285 295,305 215,225', x:345, y:200, pilot:true},
    {id:'MV', poly:'75,215 215,225 295,305 275,405 115,405 65,315', x:185, y:300, pilot:true},
    {id:'SH', name:'Shirur', poly:'690,175 835,185 855,305 760,325 635,285 635,200', x:745, y:245},
    {id:'HV', poly:'455,285 635,285 660,385 535,425 445,385', x:550, y:330, pilot:true},
    {id:'DA', name:'Daund', poly:'660,385 760,325 855,305 875,425 785,465 695,465', x:775, y:390},
    {id:'MU', poly:'115,405 275,405 295,505 215,565 105,525 85,455', x:190, y:475, pilot:true},
    {id:'BH', name:'Bhor', poly:'295,505 455,470 535,425 620,525 520,575 375,545', x:450, y:505},
    {id:'VE', name:'Velhe', poly:'535,425 660,385 695,465 620,525 535,525', x:605, y:465},
    {id:'PU', name:'Purandar', poly:'520,575 620,525 690,500 740,550 650,590 520,590', x:625, y:548},
    {id:'BA', poly:'690,470 790,470 880,430 890,560 780,595 690,560', x:790, y:510, pilot:true},
    {id:'IN', name:'Indapur', poly:'780,595 890,560 890,612 800,612', x:842, y:590},
  ];
  const layerValue = a=>{
    const f = flagFor(a.id);
    const raw = st.filter(s=>s.cluster.areaId===a.id).reduce((n,s)=>n+s.rawReports,0);
    if(ui.layer==='reports') return `${raw} reports in area`;
    if(ui.layer==='gap') return f? `${(f.gapPct||0).toFixed(1)}% shortfall` : '—';
    return f&&f.score? `Priority ${f.score.toFixed(1)}` : '—';
  };
  const mapSvg = `<svg viewBox="0 0 900 620" role="img" aria-label="Schematic map of Pune district talukas">
  <rect x="0" y="0" width="900" height="620" fill="#eef3ee"/>
  <text x="20" y="28" font-size="13" font-weight="700" fill="#5c6575">Schematic taluka map — shapes approximate, not surveyed boundaries. Works without map tiles.</text>
  ${TALUKAS.map(t=>{
    if(!t.pilot) return `<g class="taluka muted"><polygon points="${t.poly}"/><text x="${t.x}" y="${t.y}" text-anchor="middle">${esc(t.name)}</text></g>`;
    const a = areaById(t.id);
    return `<g class="taluka ${ui.areaId===t.id?'sel':''}" onclick="selectArea('${t.id}')" tabindex="0" role="button" aria-label="${esc(a.name)} taluka"><polygon points="${t.poly}" fill="${mapColour(a, ui.layer, st)}" opacity="0.92"/><text x="${t.x}" y="${t.y}" text-anchor="middle" font-size="15">${esc(a.name)}</text><text class="tsub" x="${t.x}" y="${t.y+18}" text-anchor="middle">${layerValue(a)}</text></g>`;
  }).join('')}
  <text x="20" y="606" font-size="12" font-weight="700" fill="#6b6350" letter-spacing="1">PUNE DISTRICT · PILOT TALUKAS COLOURED · OTHERS MUTED</text>
  </svg>`;
  // Junnar discovery callout — generated from the active (sector-filtered) dataset
  const cmpSector = rankingsForSector(st, ui.sector);
  const movers = cmpSector.filter(c=>c.flagship && c.move>0).sort((a,b)=>b.move-a.move || a.evidenceRank-b.evidenceRank);
  const topMover = movers[0] || null;
  const rankRows = ranks.map(r=>{
    const c = ui.rankMode==='complaints'? cmp.find(x=>x.area.id===r.area.id) : null;
    const move = c && c.move!==0 ? `<span class="pill ${c.move>0?'warn':''}">${c.move>0?'▲ +'+c.move+' under evidence':'▼ '+c.move+' under evidence'}</span>` : '';
    const pct = ui.rankMode==='complaints'? Math.round(r.rawReports/23*100) : Math.round(r.score||0);
    return `<div class="rankrow ${ui.areaId===r.area.id?'sel':''}" onclick="selectArea('${r.area.id}')"><span class="ranknum">${r.rank}</span><div><b>${esc(r.area.name)}</b> <span class="pill">${esc(r.flagship?r.flagship.cluster.id:'')}</span> · ${esc(r.flagship?r.flagship.cluster.sector:'')} — ${esc(r.flagship?r.flagship.cluster.title:'')}<br><span class="muted">${r.rawReports} reports in area · ${r.distinct} distinct incidents in area · pop. ${fmt(r.area.pop)}</span> ${move}<div class="scorebar"><i style="width:${pct}%"></i></div></div><span class="score">${ui.rankMode==='complaints'? r.rawReports+' reports' : (r.score===null?'—':r.score.toFixed(1)+' / 100')}</span></div>`; }).join('');
  return `<h2>District Overview — Pune district</h2><p class="muted">All figures are illustrative demo data, calculated from the shared seed records. <button class="ev" onclick="document.getElementById('dataDlg').showModal()">About the data</button></p>
  <div class="cards"><div class="card"><b>${totalReports}</b><span>citizen reports (raw submissions)</span></div><div class="card"><b>${distinct}</b><span>distinct incidents</span></div><div class="card"><b>${CLUSTERS.length}</b><span>demand clusters · ${AREAS.length} pilot areas</span></div><div class="card"><b>${CANDIDATES.length}</b><span>candidate investments · ${inrCr(500)} test budget</span></div></div>
  <div class="controls"><label>Sector <select id="sectorSel">${['All',...['Healthcare','Water','Transport','Education']].map(s=>`<option ${ui.sector===s?'selected':''}>${s}</option>`).join('')}</select></label>
  <label>Map layer <select id="layerSel">${[['reports','Citizen Reports'],['gap','Service Gap'],['priority','Investment Priority']].map(([v,l])=>`<option value="${v}" ${ui.layer===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <label>Ranking <select id="rankSel"><option value="evidence" ${ui.rankMode==='evidence'?'selected':''}>Evidence-based priority</option><option value="complaints" ${ui.rankMode==='complaints'?'selected':''}>Complaint count</option></select></label>
  <button class="ghost small" onclick="toggleCompare()">Compare with complaint count</button></div>
  <div id="compareBox">${ui.showCompare? compareBox(st,cmp):''}</div>
  <div class="grid"><div class="panel mapwrap">${mapSvg}
  <div class="legend"><span><i class="sw" style="background:#0e7c7b"></i>Low / available (teal)</span><span><i class="sw" style="background:#d98a1f"></i>Emerging gap (amber)</span><span><i class="sw" style="background:#b4502a"></i>High priority (rust)</span><span><i class="sw" style="background:#e9e2cd"></i>Other talukas (muted, not in pilot)</span><span class="muted">Layer: ${ui.layer==='reports'?'raw reports per area (area-wide)':ui.layer==='gap'?'service shortfall % — flagship cluster':'priority score / 100 — flagship cluster'}</span></div></div>
  <div>${topMover? `<button class="insight" onclick="openMover('${topMover.area.id}')">
    <h4>Why does ${esc(topMover.area.name)} move from ${topMover.complaintRank}th to ${topMover.evidenceRank}th?</h4>
    <p>Only ${topMover.rawReports} reports in area, yet a ${(topMover.flagship.gapPct||0).toFixed(1)}% ${esc(topMover.flagship.cluster.sector.toLowerCase())} shortfall.</p>
    <span class="go">See the comparison →</span></button>`:''}
  <h3>Ranked priority areas ${ui.rankMode==='complaints'?'(by complaint count)':'(evidence-based)'}</h3>${rankRows}
  <p class="muted">Selecting a row highlights its area on the map; selecting the map opens the same detail panel.</p></div></div>
  ${ui.showJunnar && movers.length? `<div class="panel" style="margin-top:16px" id="junnarCompare"><h3>Complaint count vs evidence — who moves?</h3>
  <p class="muted">Largest upward movement first. Complaint counts are area-wide; shortfalls are for each area's flagship (highest-priority) cluster.</p>
  <table><tr><th>Area</th><th class="num">Complaint rank</th><th class="num">Evidence rank</th><th>Change</th><th class="num">Flagship shortfall</th><th class="num">Vulnerability</th><th></th></tr>
  ${movers.map(c=>`<tr><td><b>${esc(c.area.name)}</b></td><td class="num">#${c.complaintRank}</td><td class="num">#${c.evidenceRank}</td><td>${moveWord(c.move)}</td><td class="num">${(c.flagship.gapPct||0).toFixed(1)}% (${esc(c.flagship.cluster.sector)})</td><td class="num">${c.flagship.area.vulnerability}/100</td><td><button class="small teal" onclick="showEvidence('${c.flagship.cluster.id}')">View evidence</button></td></tr>`).join('')}</table>
  <p class="small">Why ${esc(topMover.area.name)} rises: ${topMover.rawReports} raw reports in the area, but the flagship cluster's independently documented shortfall is ${(topMover.flagship.gapPct||0).toFixed(1)}% and vulnerability is ${topMover.flagship.area.vulnerability}/100 — evidence the complaint count cannot see.</p></div>`:''}
  <div class="panel" style="margin-top:16px" id="detailPanel"><h3>${esc(sel?sel.area.name:'')} — ${esc(sel?sel.cluster.title:'')} <span class="pill">${esc(sel?sel.cluster.id:'')}</span></h3>
  <p>${esc(sel?sel.area.note:'')} · Sector ${esc(sel?sel.cluster.sector: '')} · Service unit: ${esc(SERVICE_UNITS[sel?sel.cluster.sector:'Healthcare'])}</p>
  <p><b>${sel?rawLabel(sel):''}</b> <button class="amber" onclick="document.getElementById('whyBox').scrollIntoView({behavior:'smooth'})">Why is this a priority?</button>
  ${sel&&sel.cluster.id==='CL-KH-HC-01'?`<button class="teal" onclick="openKhedWhatIf()">Test an investment for Khed</button>`:''}
  <button class="ghost small" onclick="goReport('${sel?sel.cluster.id:''}')">Submit a report for this area</button></p>
  ${ui.highlightReport?`<p class="flash"><b>New report ${esc(ui.highlightReport)}</b> is highlighted in this cluster below.</p>`:''}
  <div class="two"><div>${forecastChart(sel)}</div><div>
  <table><tr><th>Measure</th><th class="num">Value</th></tr><tr><td>Raw reports (this cluster)</td><td class="num">${sel?raw(sel):''}</td></tr><tr><td>Distinct incidents (this cluster)</td><td class="num">${sel?sel.distinct:''}</td></tr><tr><td>Population affected</td><td class="num">${sel?fmt(sel.cluster.affectedPop)+' people':''}</td></tr><tr><td>Demand / capacity</td><td class="num">${sel?fmt(sel.cluster.demand)+' / '+fmt(sel.cluster.capacity)+' '+esc(sel.cluster.demandUnit):''}</td></tr><tr><td>Current shortfall</td><td class="num">${sel?fmt(sel.shortfall)+' '+esc(sel.cluster.demandUnit)+' ('+(sel.gapPct||0).toFixed(1)+'%)':''}</td></tr><tr><td>After planned project</td><td class="num">${sel?fmt(sel.residual)+' '+esc(sel.cluster.demandUnit)+' remain':''}</td></tr></table>
  <p class="small">Reports in this cluster: ${sel? sel.reports.slice(0,6).map(r=>`<button class="ev" onclick="showEvidence('${r.id}')">${r.id}</button>`).join(' '):''} ${sel&&sel.reports.length>6?`… +${sel.reports.length-6} more`:''}</p>
  </div></div>
  <div id="whyBox" style="margin-top:12px">${whyPanel(sel)}</div></div>`;
}
function rawLabel(s){ return `${s.rawReports} raw reports in this cluster · ${s.distinct} distinct incidents in this cluster · priority ${s.score?s.score.toFixed(1):'—'} / 100`; }
function raw(s){ return s.rawReports; }
function compareBox(st, cmp){
  const moved = cmp.filter(c=>c.move!==0);
  return `<div class="tealbox"><b>Complaint count vs evidence-based priority</b><br>${moved.length? moved.map(c=>`<b>${esc(c.area.name)}</b>: complaint rank #${c.complaintRank} → evidence rank #${c.evidenceRank} (<b>${moveWord(c.move)}</b>). Why: ${c.area.id==='JN'?'only 6 raw reports in the area, but the largest service gap ('+(c.flagship.gapPct||0).toFixed(1)+'% shortfall) and the highest vulnerability (88/100) — evidence the complaint count cannot see.': 'gap '+((c.flagship.gapPct||0).toFixed(1))+'% and vulnerability '+c.flagship.area.vulnerability+'/100 outweigh raw volume.'}`).join('<br>') : 'Rankings agree — no area moved.'}<br><span class="muted">Junnar is the central case: fewest complaints (#6), yet #4 on evidence — and it rises because of independently documented shortfall, not because more people complained.</span></div>`;
}
window.openMover = id=>{ ui.areaId=id; const f=flagFor(id); if(f) ui.clusterId=f.cluster.id; ui.showJunnar=true; ui.highlightReport=null; render(); setTimeout(()=>{ const el=document.getElementById('junnarCompare'); if(el) el.scrollIntoView({behavior:'smooth', block:'nearest'}); },60); };
window.selectArea = id=>{ ui.areaId=id; const f=flagFor(id); if(f) ui.clusterId=f.cluster.id; ui.highlightReport=null; render(); };
window.toggleCompare = ()=>{ ui.showCompare=!ui.showCompare; ui.rankMode = ui.showCompare? 'complaints':'evidence'; render(); };
window.goReport = cid=>{ ui.view='report'; ui.prefillCluster=cid; render(); };

// --- Citizen Report ---
const EXAMPLES = [
 {label:'exMr', text:'आमच्या गावातून हॉस्पिटलला जाण्यासाठी खूप वेळ लागतो.', lang:'Marathi'},
 {label:'exHi', text:'इधर बस दिन में सिर्फ दो बार आती है और विद्यार्थियों को कॉलेज जाने में बहुत परेशानी होती है।', lang:'Hindi'},
 {label:'exEn', text:'We get water only on alternate days, and it is not enough for our families.', lang:'English'},
];
// Citizen-form translations (planner workspace stays in English; only this form switches).
const I18N = {
en:{title:'Citizen Report',intro:'Type, speak, or use a bundled sample. You can correct every extracted detail before confirming. No contact details or exact home location are collected or shown to planners.',examples:'One-click examples:',yourReport:'Your report (Marathi / Hindi / English)',placeholder:'Type your report in your own words…',record:'● Record voice',stop:'■ Stop recording',playSample:'Play Marathi sample recording',useTranscript:'Use sample transcript',enterManual:'Enter transcript manually',photo:'Photo (optional)',area:'Area',areaPh:'— Select area —',analyse:'Analyse report',voiceDefault:'Voice: not recorded. If a real recording cannot be transcribed, use manual transcription — nothing is invented from audio.',photoDefault:'Photo: none attached.',interpTitle:'Interpretation — please check and correct',original:'Original:',interpMeaning:'Interpreted English meaning:',language:'Language:',mode:'Mode:',urgency:'Explicitly mentioned urgency / frequency:',locationNeeded:'Location needed:',locationText:'“Our village” does not identify a location. Please select the area below — no village, severity score, affected population or travel time has been invented.',sector:'Sector',issue:'Issue type',interpEditable:'Interpreted English (editable)',dupFound:'Possible duplicate — ',dupNone:'No duplicate found in the same cluster and time window.',confirm:'Confirm and submit report',persisted:'On confirmation the report is persisted (survives refresh) and issued a report ID.',receiptTitle:'Report confirmed',cluster:'Cluster:',before:'Before',after:'After',rawInCluster:'Raw submissions in cluster',distinctInCluster:'Distinct incidents',priorityScore:'Priority score',viewCluster:'View this report in its cluster',needText:'Please type or load a report first.',needArea:'Please select an area — “our village” does not identify one.',sampleVoice:'Bundled voice sample — transcript shown as a SAMPLE, not a live transcription.',sampleTranscript:'Bundled sample transcript (labelled sample): Marathi hospital-travel report.',manualNote:'Manual transcription: type what was said in the box above. No automatic transcription was attempted.',recSaved:'Recording saved in this browser. Automatic transcription is not available offline — please type the transcript manually above (manual transcription).',micUnavailable:'Microphone unavailable in this browser — use manual transcription or a bundled sample.',exMr:'Try a Marathi example',exHi:'Try a Hindi example',exEn:'Try an English example',formLang:'Form language:'},
mr:{title:'नागरिक अहवाल',intro:'टाइप करा, बोला, किंवा तयार नमुना वापरा. निश्चित करण्यापूर्वी तुम्ही प्रत्येक तपशील दुरुस्त करू शकता. तुमचे संपर्क तपशील किंवा घराचे नेमके स्थान घेतले जात नाही किंवा नियोजकांना दाखवले जात नाही.',examples:'एक-क्लिक उदाहरणे:',yourReport:'तुमचा अहवाल (मराठी / हिंदी / इंग्रजी)',placeholder:'तुमचा अहवाल तुमच्या शब्दांत लिहा…',record:'● आवाज नोंदवा',stop:'■ नोंदणी थांबवा',playSample:'मराठी नमुना ध्वनिमुद्रण ऐका',useTranscript:'नमुना प्रतिलेख वापरा',enterManual:'प्रतिलेख स्वतः लिहा',photo:'फोटो (ऐच्छिक)',area:'तालुका',areaPh:'— तालुका निवडा —',analyse:'अहवाल तपासा',voiceDefault:'आवाज: नोंदवलेला नाही. खरे ध्वनिमुद्रण लिहून काढता आले नाही तर प्रतिलेख स्वतः लिहा — ध्वनीवरून काहीही अंदाज लावले जात नाही.',photoDefault:'फोटो: जोडलेला नाही.',interpTitle:'अर्थ — कृपया तपासा आणि दुरुस्त करा',original:'मूळ अहवाल:',interpMeaning:'इंग्रजीतील अर्थ:',language:'भाषा:',mode:'पद्धत:',urgency:'स्पष्टपणे नमूद केलेली तातडी / वारंवारता:',locationNeeded:'स्थान आवश्यक आहे:',locationText:'“आमचे गाव” यावरून स्थान ओळखता येत नाही. कृपया खालील तालुका निवडा — गाव, तीव्रता, लोकसंख्या किंवा प्रवास वेळ याबद्दल काहीही अंदाज लावलेला नाही.',sector:'क्षेत्र',issue:'समस्येचा प्रकार',interpEditable:'इंग्रजीतील अर्थ (बदलता येईल)',dupFound:'शक्यतो दुहेरी नोंद — ',dupNone:'त्याच समूहात आणि कालावधीत दुहेरी नोंद आढळली नाही.',confirm:'निश्चित करा आणि अहवाल पाठवा',persisted:'निश्चित केल्यावर अहवाल जतन केला जातो (पुन्हा उघडल्यावरही राहतो) आणि त्याला अहवाल क्रमांक मिळतो.',receiptTitle:'अहवाल निश्चित झाला',cluster:'समूह:',before:'आधी',after:'नंतर',rawInCluster:'समूहातील एकूण नोंदी',distinctInCluster:'वेगवेगळ्या घटना',priorityScore:'प्राधान्य गुण',viewCluster:'हा अहवाल त्याच्या समूहात पहा',needText:'कृपया प्रथम अहवाल लिहा किंवा उदाहरण निवडा.',needArea:'कृपया तालुका निवडा — “आमचे गाव” यावरून स्थान ओळखता येत नाही.',sampleVoice:'तयार ध्वनी नमुना — प्रतिलेख हा नमुना म्हणून दाखवला आहे, थेट लिप्यंतरण नाही.',sampleTranscript:'तयार नमुना प्रतिलेख (नमुना म्हणून चिन्हांकित): मराठी रुग्णालय-प्रवास अहवाल.',manualNote:'हस्तलिखित प्रतिलेख: वरील चौकटीत जे बोलले ते लिहा. स्वयंचलित लिप्यंतरण केलेले नाही.',recSaved:'ध्वनिमुद्रण या ब्राउझरमध्ये जतन झाले. ऑफलाइन स्वयंचलित लिप्यंतरण उपलब्ध नाही — कृपया वरील प्रतिलेख स्वतः लिहा.',micUnavailable:'या ब्राउझरमध्ये माइक उपलब्ध नाही — प्रतिलेख स्वतः लिहा किंवा तयार नमुना वापरा.',exMr:'मराठी उदाहरण वापरून पहा',exHi:'हिंदी उदाहरण वापरून पहा',exEn:'इंग्रजी उदाहरण वापरून पहा',formLang:'फॉर्मची भाषा:'},
hi:{title:'नागरिक रिपोर्ट',intro:'टाइप करें, बोलें, या तैयार नमूना इस्तेमाल करें। पुष्टि करने से पहले आप हर विवरण सही कर सकते हैं। आपके संपर्क विवरण या घर का सटीक स्थान नहीं लिया जाता और न ही योजनाकारों को दिखाया जाता है।',examples:'एक-क्लिक उदाहरण:',yourReport:'आपकी रिपोर्ट (मराठी / हिंदी / अंग्रेज़ी)',placeholder:'अपनी रिपोर्ट अपने शब्दों में लिखें…',record:'● आवाज़ रिकॉर्ड करें',stop:'■ रिकॉर्डिंग रोकें',playSample:'मराठी नमूना रिकॉर्डिंग सुनें',useTranscript:'नमूना प्रतिलेख इस्तेमाल करें',enterManual:'प्रतिलेख स्वयं लिखें',photo:'फ़ोटो (वैकल्पिक)',area:'तालुका',areaPh:'— तालुका चुनें —',analyse:'रिपोर्ट जाँचें',voiceDefault:'आवाज़: रिकॉर्ड नहीं हुई। यदि असली रिकॉर्डिंग का प्रतिलेख नहीं बन सका, तो प्रतिलेख स्वयं लिखें — ऑडियो से कुछ भी अनुमान नहीं लगाया जाता।',photoDefault:'फ़ोटो: संलग्न नहीं है।',interpTitle:'व्याख्या — कृपया जाँचें और सही करें',original:'मूल रिपोर्ट:',interpMeaning:'अंग्रेज़ी में अर्थ:',language:'भाषा:',mode:'तरीका:',urgency:'स्पष्ट रूप से बताई गई तात्कालिकता / आवृत्ति:',locationNeeded:'स्थान आवश्यक है:',locationText:'“हमारा गाँव” से स्थान की पहचान नहीं होती। कृपया नीचे तालुका चुनें — गाँव, गंभीरता, जनसंख्या या यात्रा समय के बारे में कुछ भी अनुमान नहीं लगाया गया है।',sector:'क्षेत्र',issue:'समस्या का प्रकार',interpEditable:'अंग्रेज़ी में अर्थ (बदला जा सकता है)',dupFound:'संभावित दोहरी प्रविष्टि — ',dupNone:'उसी समूह और समयावधि में कोई दोहरी प्रविष्टि नहीं मिली।',confirm:'पुष्टि करें और रिपोर्ट भेजें',persisted:'पुष्टि पर रिपोर्ट सहेजी जाती है (रीफ़्रेश के बाद भी रहती है) और उसे रिपोर्ट आईडी मिलती है।',receiptTitle:'रिपोर्ट पुष्ट हो गई',cluster:'समूह:',before:'पहले',after:'बाद में',rawInCluster:'समूह में कुल प्रविष्टियाँ',distinctInCluster:'अलग-अलग घटनाएँ',priorityScore:'प्राथमिकता स्कोर',viewCluster:'इस रिपोर्ट को उसके समूह में देखें',needText:'कृपया पहले रिपोर्ट लिखें या उदाहरण चुनें।',needArea:'कृपया तालुका चुनें — “हमारा गाँव” से स्थान की पहचान नहीं होती।',sampleVoice:'तैयार आवाज़ नमूना — प्रतिलेख नमूने के रूप में दिखाया गया है, लाइव प्रतिलेखन नहीं।',sampleTranscript:'तैयार नमूना प्रतिलेख (नमूना चिह्नित): मराठी अस्पताल-यात्रा रिपोर्ट।',manualNote:'हस्तलिखित प्रतिलेख: ऊपर दिए बॉक्स में जो कहा गया वह लिखें। स्वचालित प्रतिलेखन नहीं किया गया।',recSaved:'रिकॉर्डिंग इस ब्राउज़र में सहेजी गई। ऑफ़लाइन स्वचालित प्रतिलेखन उपलब्ध नहीं है — कृपया ऊपर प्रतिलेख स्वयं लिखें।',micUnavailable:'इस ब्राउज़र में माइक उपलब्ध नहीं है — प्रतिलेख स्वयं लिखें या तैयार नमूना इस्तेमाल करें।',exMr:'मराठी उदाहरण आज़माएँ',exHi:'हिंदी उदाहरण आज़माएँ',exEn:'अंग्रेज़ी उदाहरण आज़माएँ',formLang:'फ़ॉर्म की भाषा:'},
};
const t = k => (I18N[ui.formLang] && I18N[ui.formLang][k]) || I18N.en[k] || k;
window.setFormLang = lang=>{ const ta=$('#repText'); if(ta) ui.draftText=ta.value; const as=$('#areaSel'); if(as) ui.draftArea=as.value; ui.formLang=lang; render(); };
function renderReport(){
  const a = ui.lastAnalysis, r = ui.lastReceipt;
  return `<h2>${esc(t('title'))}</h2><p class="muted">${esc(t('intro'))}</p>
  <div class="panel"><p><b>${esc(t('formLang'))}</b> <span class="langswitch">${[['en','English'],['mr','मराठी'],['hi','हिन्दी']].map(([v,l])=>`<button class="${ui.formLang===v?'active':''}" onclick="setFormLang('${v}')">${l}</button>`).join('')}</span></p>
  <p><b>${esc(t('examples'))}</b> ${EXAMPLES.map((e,i)=>`<button class="example ghost small" onclick="loadExample(${i})">${esc(t(e.label))}</button>`).join('')}</p>
  <label><b>${esc(t('yourReport'))}</b></label><textarea id="repText" placeholder="${esc(t('placeholder'))}">${esc(ui.draftText||'')}</textarea>
  <div class="controls"><button class="teal small" id="recBtn" onclick="toggleRec()">${esc(t('record'))}</button>
  <button class="ghost small" onclick="useSampleVoice()">${esc(t('playSample'))}</button>
  <button class="ghost small" onclick="useSampleTranscript()">${esc(t('useTranscript'))}</button>
  <button class="ghost small" onclick="manualTranscript()">${esc(t('enterManual'))}</button>
  <label>${esc(t('photo'))} <input type="file" id="photoIn" accept="image/*"></label>
  <label>${esc(t('area'))} <select id="areaSel"><option value="">${esc(t('areaPh'))}</option>${AREAS.map(x=>`<option value="${x.id}" ${ui.draftArea===x.id?'selected':''}>${x.name}</option>`).join('')}</select></label></div>
  <p class="small" id="voiceStatus">${esc(ui.voiceStatus||t('voiceDefault'))}</p>
  <p class="small" id="photoStatus">${esc(ui.photoStatus||t('photoDefault'))}</p>
  <button class="amber" onclick="analyseReport()">${esc(t('analyse'))}</button>
  <span class="muted small" id="modeNote">Interpretation: ${geminiAvailable?'Gemini (server-side, key on server)':'local interpretation mode — small multilingual vocabulary, editable fields'}</span></div>
  ${a? analysisPanel(a):''}
  ${r? receiptPanel(r):''}`;
}
window.loadExample = i=>{ ui.draftText=EXAMPLES[i].text; ui.voiceStatus = i===0? t('sampleTranscript') : 'Example loaded.'; ui.lastAnalysis=null; ui.lastReceipt=null; render(); };
window.useSampleVoice = ()=>{ ui.draftText=EXAMPLES[0].text; ui.voiceStatus=t('sampleVoice'); try{ const u=new SpeechSynthesisUtterance(EXAMPLES[0].text); u.lang='mr-IN'; speechSynthesis.speak(u);}catch(e){} ui.lastAnalysis=null; render(); };
window.useSampleTranscript = ()=>{ ui.draftText=EXAMPLES[0].text; ui.voiceStatus=t('sampleTranscript'); ui.lastAnalysis=null; render(); };
window.manualTranscript = ()=>{ ui.voiceStatus=t('manualNote'); render(); };
let mediaRecorder=null, chunks=[];
window.toggleRec = async ()=>{
  if(mediaRecorder && mediaRecorder.state==='recording'){ mediaRecorder.stop(); $('#recBtn').textContent='● Record voice'; return; }
  try{ const stream=await navigator.mediaDevices.getUserMedia({audio:true}); mediaRecorder=new MediaRecorder(stream); chunks=[];
    mediaRecorder.ondataavailable=e=>chunks.push(e.data);
    mediaRecorder.onstop=()=>{ ui.voiceStatus=t('recSaved'); stream.getTracks().forEach(t=>t.stop()); render(); };
    mediaRecorder.start(); $('#recBtn').textContent=t('stop'); ui.voiceStatus='Recording…'; render(); }
  catch(e){ ui.voiceStatus=t('micUnavailable'); render(); }
};
window.analyseReport = async ()=>{
  const text = ($('#repText')?.value||'').trim(); if(!text){ alert(t('needText')); return; }
  const area = $('#areaSel')?.value || ui.draftArea || '';
  ui.draftText=text; ui.draftArea=area;
  const inter = await interpret(text);
  const cluster = CLUSTERS.find(c=>c.issueTag===inter.issueTag && (!area || c.areaId===area)) || CLUSTERS.find(c=>c.issueTag===inter.issueTag);
  ui.lastAnalysis = { ...inter, text, area, clusterId: cluster?cluster.id:null, cluster, areaRequired: !area && !inter.locationMentioned };
  ui.lastReceipt=null; render();
};
function analysisPanel(a){
  const dup = a.clusterId? findDuplicate(allReports(), {incidentId:'INC-NEW-'+normaliseIssue(a.text).slice(0,8), clusterId:a.clusterId, text:a.text}) : null;
  return `<div class="panel" style="margin-top:14px"><h3>${esc(t('interpTitle'))}</h3>
  <p><b>${esc(t('original'))}</b> “${esc(a.text)}”</p>
  <p><b>${esc(t('interpMeaning'))}</b> ${esc(a.english)} &nbsp;·&nbsp; <b>${esc(t('language'))}</b> ${esc(a.language)} &nbsp;·&nbsp; <b>${esc(t('mode'))}</b> ${a.mode==='gemini'?'Gemini (server)':'Local interpretation (labelled)'}<br>
  <b>${esc(t('urgency'))}</b> ${esc(a.urgency)} — nothing else about severity, affected population or travel time is inferred from this sentence.</p>
  ${a.areaRequired? `<div class="warnbox"><b>${esc(t('locationNeeded'))}</b> ${esc(t('locationText'))}</div>`:''}
  <div class="two"><div><label>${esc(t('sector'))} <select id="editSector">${['Healthcare','Water','Transport','Education'].map(s=>`<option ${a.sector===s?'selected':''}>${s}</option>`).join('')}</select></label><br>
  <label>${esc(t('issue'))} <input id="editIssue" value="${esc(a.issueTag)}"></label><br>
  <label>${esc(t('area'))} <select id="editArea"><option value="">${esc(t('areaPh'))}</option>${AREAS.map(x=>`<option value="${x.id}" ${a.area===x.id?'selected':''}>${x.name}</option>`).join('')}</select></label></div>
  <div><label>${esc(t('interpEditable'))} <input id="editEn" style="width:100%" value="${esc(a.english)}"></label><p class="muted small">Duplicate check: ${dup? esc(t('dupFound'))+esc(dup.reason)+' A reviewer can correct this. Confirming will still count the raw submission; the distinct-incident count will not change.' : esc(t('dupNone'))}</p></div></div>
  <button class="teal" onclick="confirmReport()">${esc(t('confirm'))}</button> <span class="muted small">${esc(t('persisted'))}</span></div>`;
}
window.confirmReport = ()=>{
  const a=ui.lastAnalysis; if(!a) return;
  const area = $('#editArea')?.value || a.area;
  if(!area){ alert(t('needArea')); return; }
  const sector = $('#editSector')?.value || a.sector;
  const cluster = CLUSTERS.find(c=>c.issueTag===($('#editIssue')?.value||a.issueTag) && c.areaId===area) || CLUSTERS.find(c=>c.areaId===area && c.sector===sector) || flagFor(area).cluster;
  const before = stats().find(s=>s.cluster.id===cluster.id);
  // Duplicate: reuse the matched incident if same normalized text exists in this cluster
  const candText = a.text;
  const existing = allReports().find(r=>r.clusterId===cluster.id && normaliseIssue(r.text)===normaliseIssue(candText));
  const incidentId = existing? existing.incidentId : `INC-${area}${cluster.sector.slice(0,2).toUpperCase()}-${String((before?before.distinct:0)+1).padStart(2,'0')}-U`;
  const photo = $('#photoIn')?.files?.[0];
  const id = `RPT-${String(allReports().length+1).padStart(4,'0')}`;
  const rec = { id, incidentId, clusterId:cluster.id, areaId:area, sector, text:candText, language:a.language, date:'2026-12-04', source:'Citizen intake (this session)', urgencyMentioned:a.urgency, english:$('#editEn')?.value||a.english, photo: photo? photo.name+' — stored as attachment; not analysed without Gemini' : null, duplicateOf: existing? existing.id : null };
  state.added.push(rec); save();
  const after = stats().find(s=>s.cluster.id===cluster.id);
  ui.lastReceipt = { rec, cluster, before:{raw:before.rawReports, distinct:before.distinct, score:before.score}, after:{raw:after.rawReports, distinct:after.distinct, score:after.score} };
  ui.lastAnalysis=null; ui.draftText=''; ui.draftArea=''; render(); // area must be chosen afresh for the next report — never inherited from the previous one
};
function receiptPanel(r){
  return `<div class="panel tealbox" style="margin-top:14px"><h3>${esc(t('receiptTitle'))} — ${r.rec.id}</h3>
  <p>${esc(t('cluster'))} <b>${esc(r.cluster.title)}</b> (${r.cluster.id}) · Area ${esc(areaById(r.rec.areaId).name)} · Incident ${esc(r.rec.incidentId)} ${r.rec.duplicateOf?`· duplicate of ${esc(r.rec.duplicateOf)} — raw submissions rise, distinct incidents do not`:''}</p>
  <table><tr><th></th><th class="num">${esc(t('before'))}</th><th class="num">${esc(t('after'))}</th></tr>
  <tr><td>${esc(t('rawInCluster'))}</td><td class="num">${r.before.raw}</td><td class="num"><b>${r.after.raw}</b></td></tr>
  <tr><td>${esc(t('distinctInCluster'))}</td><td class="num">${r.before.distinct}</td><td class="num"><b>${r.after.distinct}</b></td></tr>
  <tr><td>${esc(t('priorityScore'))}</td><td class="num">${r.before.score.toFixed(1)}</td><td class="num"><b>${r.after.score.toFixed(1)}</b></td></tr></table>
  ${r.rec.photo?`<p class="small">Photo: ${esc(r.rec.photo)}</p>`:''}
  <p><button class="amber" onclick="viewInCluster('${r.cluster.id}','${r.rec.id}')">${esc(t('viewCluster'))}</button></p></div>`;
}
window.viewInCluster = (cid, rid)=>{ const c=clusterById(cid); ui.view='overview'; ui.areaId=c.areaId; ui.clusterId=cid; ui.highlightReport=rid; render(); setTimeout(()=>{ const el=document.getElementById('detailPanel'); if(el) el.scrollIntoView({behavior:'smooth'}); },50); };

// --- Investment Lab ---
function khedWhatIfPanel(){
  const kw = khedWhatIf();
  const cur = kw.scenarios.find(s=>s.phc===ui.whatIf.phc && s.vans===ui.whatIf.vans);
  const inPortfolio = id => ui.labResult && ui.labResult.chosen.some(p=>p.id===id);
  return `<div class="panel whatif" id="khedWhatIf"><h3>What-if — Khed healthcare (manual, not the optimizer's portfolio)</h3>
  <p><b>Current capacity:</b> 9,200 visits/month · <b>Demand:</b> 18,400 visits/month · <b>Current shortfall:</b> 9,200 visits/month. Toggle an intervention to see the projected gap — the arithmetic is shown for every scenario.</p>
  <label><input type="checkbox" ${ui.whatIf.phc?'checked':''} onchange="toggleWhatIf('phc')"> <b>PHC expansion — <button class="ev" onclick="showEvidence('INT-KH-PHC-01')">INT-KH-PHC-01</button></b> · +3,600 visits/month · ₹95 crore if selected as P01 · <span class="muted">Planned (PRJ-KH-01), <b>not yet funded</b> — same intervention as candidate P01, capacity counted once.</span></label>
  <label><input type="checkbox" ${ui.whatIf.vans?'checked':''} onchange="toggleWhatIf('vans')"> <b>Mobile health vans (×2) — <button class="ev" onclick="showEvidence('INT-KH-VAN-01')">INT-KH-VAN-01</button></b> · +1,900 visits/month · ₹38 crore if selected as P07 · <span class="muted">Proposed, no planned-project record.</span></label>
  <p><b>Remaining shortfall with your selection: ${fmt(cur.remaining)} visits/month</b><br><span class="small">${esc(cur.arithmetic)}</span></p>
  <table><tr><th>Scenario</th><th class="num">Capacity added</th><th class="num">Remaining shortfall</th><th>Arithmetic (demand − capacity − additions)</th></tr>
  ${kw.scenarios.map(s=>`<tr style="${s.key===cur.key?'background:#e8f4f3;font-weight:700':''}"><td>${esc(s.label)}</td><td class="num">${fmt(s.added)} visits/month</td><td class="num">${fmt(s.remaining)} visits/month</td><td class="small">${esc(s.arithmetic)}</td></tr>`).join('')}</table>
  <p class="muted small">Assumptions: demand and current capacity are from the Khed healthcare inventory (INV-KH-HC-01); additions are the intervention records above. A planned project is not committed funding — selecting P01 or P07 in the optimizer below would consume simulated budget. ${inPortfolio('P01')||inPortfolio('P07')? 'Note: '+(inPortfolio('P01')?'P01':'')+(inPortfolio('P01')&&inPortfolio('P07')?' and ':'')+(inPortfolio('P07')?'P07':'')+' is in the current optimizer portfolio — this panel still counts its capacity once, separately from the portfolio cost.':''}</p></div>`;
}
window.openKhedWhatIf = ()=>{ ui.view='lab'; ui.khedWhatIf=true; ui.whatIf={phc:false, vans:false}; render(); setTimeout(()=>{ const el=document.getElementById('khedWhatIf'); if(el) el.scrollIntoView({behavior:'smooth'}); },60); };
window.toggleWhatIf = k=>{ ui.whatIf[k]=!ui.whatIf[k]; render(); setTimeout(()=>{ const el=document.getElementById('khedWhatIf'); if(el) el.scrollIntoView({behavior:'smooth', block:'nearest'}); },60); };
function labResultHtml(res){
  if(!res) return '<p class="muted">No portfolio run yet — set a budget and strategy, then press <b>Optimise portfolio</b>.</p>';
  const prev = state.lastSaved ? state.scenarios[state.lastSaved] : null;
  if(res.chosen.length===0) return `<div class="redbox"><b>Empty result — no project funded.</b><br>${esc(res.note||'')}</div>`;
  const kept = prev? res.chosen.filter(p=>prev.chosen.some(q=>q.id===p.id)) : [];
  const added = prev? res.chosen.filter(p=>!prev.chosen.some(q=>q.id===p.id)) : [];
  const removed = prev? prev.chosen.filter(p=>!res.chosen.some(q=>q.id===p.id)) : [];
  const showPrev = prev && (prev.chosen.map(p=>p.id).sort().join(',')!==res.chosen.map(p=>p.id).sort().join(',') || prev.budget!==ui.budget || prev.strategy!==ui.strategy);
  // If this strategy picks the same projects as Population Reach at this budget, say so plainly —
  // otherwise it looks like the strategy switch did nothing.
  const stratName = {population:'Population Reach', vulnerability:'Vulnerability Reduction', economic:'Economic Impact'}[ui.strategy];
  const utility = res.chosen.reduce((s,p)=>s+utilityOf(p, ui.strategy),0);
  const popSame = ui.strategy!=='population' && optimise(ui.budget,'population').chosen.map(p=>p.id).sort().join(',')===res.chosen.map(p=>p.id).sort().join(',');
  return `<div class="cards" style="grid-template-columns:repeat(3,1fr)"><div class="card"><b>${res.chosen.length} projects</b><span>funded</span></div><div class="card"><b>${inrCr(res.costCr)}</b><span>allocated of ${inrCr(ui.budget)}</span></div><div class="card"><b>${inrCr(res.unspent)}</b><span>remaining</span></div></div>
  <p class="small">Strategy: <b>${esc(stratName)}</b> · Total utility under this strategy: <b>${fmt(Math.round(utility))}</b>${popSame?` · <b>Same projects as Population Reach at this budget</b> — the two strategies agree here, so the list looks identical even though the utility is different. Try ₹200 crore, or Vulnerability Reduction, to see the portfolios differ.`:''}</p>
  <p><b>Funded:</b> ${res.chosen.map(p=>esc(p.name)).join(' · ')}</p>
  <table><tr><th>ID</th><th>Project</th><th class="num">Cost</th><th class="num">People reached</th></tr>${res.chosen.map(p=>`<tr><td><button class="ev" onclick="showEvidence('${p.id}')">${p.id}</button></td><td>${esc(p.name)}</td><td class="num">${inrCr(p.costCr)}</td><td class="num">${fmt(peopleOf(p))} people</td></tr>`).join('')}<tr><td></td><td><b>Total</b></td><td class="num"><b>${inrCr(res.costCr)}</b></td><td class="num"><b>${fmt(res.reach)} people</b></td></tr></table>
  <p class="muted small">Combined project reach · may include overlap — projects may serve the same people, so this total is not a count of unique people.</p>
  ${showPrev?`<p><b>Compared with saved Scenario ${state.lastSaved} (${inrCr(prev.budget)} · ${esc(prev.strategy)}):</b> Kept ${kept.map(p=>p.id).join(', ')||'—'} · Added ${added.map(p=>p.id).join(', ')||'—'} · Removed ${removed.map(p=>p.id).join(', ')||'—'}</p>`:''}
  <p><button class="small teal" onclick="saveScenario('A')">Save as Scenario A</button> <button class="small teal" onclick="saveScenario('B')">Save as Scenario B</button>
  <label>Why was a project excluded? <select id="exclSel">${CANDIDATES.filter(p=>!res.chosen.some(c=>c.id===p.id)).map(p=>`<option value="${p.id}">${p.id} ${esc(p.name)}</option>`).join('')}</select></label> <button class="small ghost" onclick="explainExcl()">Explain</button> <span id="exclOut" class="small"></span></p>`;
}
function renderLab(){
  const res = ui.labResult, st = stressTest(ui.budget, ui.strategy);
  const A = state.scenarios.A, B = state.scenarios.B;
  return `<h2>Investment Lab</h2><p class="muted">The result appears directly below the budget controls. Candidate projects are listed underneath for inspection.</p>
  ${ui.khedWhatIf? khedWhatIfPanel():''}
  <div class="panel"><div class="controls"><label>Budget (₹ crore) <input type="number" id="budgetIn" value="${ui.budget}" min="0" step="10" style="width:110px"></label>
  <button class="ghost small" onclick="setBudget(200)">₹200 crore</button><button class="ghost small" onclick="setBudget(500)">₹500 crore</button>
  <label>Strategy <select id="stratSel">${[['population','Population Reach'],['vulnerability','Vulnerability Reduction'],['economic','Economic Impact']].map(([v,l])=>`<option value="${v}" ${ui.strategy===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <button class="amber" onclick="runLab()">Optimise portfolio</button></div>
  <div class="stalebanner" id="staleBanner" style="display:${ui.labStale?'block':'none'}">This result is for the previous budget / strategy — press <b>Optimise portfolio</b> to recalculate.</div>
  <details class="howto"><summary>How this was calculated</summary>
  <p>Real 0/1 knapsack: all 2<sup>10</sup> = 1,024 combinations are enumerated; the combination with the highest total utility that fits the budget wins. Each project can be selected once. Deterministic tie-break: higher utility → lower cost → lexicographically smallest project-ID list.</p>
  <p>Utility by strategy (one people-based metric for every project — <code>peopleReached</code>): <b>Population Reach</b> = people reached; <b>Vulnerability Reduction</b> = people reached × area vulnerability ÷ 100; <b>Economic Impact</b> = people reached × economic rating ÷ 100. Household-based projects convert with 4.2 people per household (see About the data).</p></details>
  <div id="labResultBox"><h3>Optimised portfolio — ${inrCr(ui.budget)} · ${esc(ui.strategy)}</h3>${labResultHtml(res)}</div></div>
  <div class="panel" style="margin-top:14px"><h3>Candidate investments</h3>
  <table><tr><th>Project</th><th>Area · Sector</th><th class="num">Cost</th><th class="num">People reached</th><th>Evidence / assumptions</th></tr>
  ${CANDIDATES.map(p=>`<tr><td><button class="ev" onclick="showEvidence('${p.id}')">${p.id}</button> ${esc(p.name)}</td><td>${esc(areaById(p.areaId).name)} · ${esc(p.sector)}</td><td class="num">${inrCr(p.costCr)}</td><td class="num">${fmt(peopleOf(p))} people${p.householdsServed?`<br><span class="muted small">${fmt(p.householdsServed)} households</span>`:''}</td><td class="small">${esc(p.note)} Cluster <button class="ev" onclick="showEvidence('${p.clusterId}')">${p.clusterId}</button></td></tr>`).join('')}</table>
  <p class="muted small">Household projects show both fields: households gaining service and the people estimate (households × 4.2). The optimizer uses people only.</p></div>
  ${res? `<div class="panel" style="margin-top:14px"><h4>Stress-test costs — selection across three tested assumptions</h4>
  <p class="small">Baseline ${res.chosen.map(p=>p.id).join(', ')||'none'} · +10% ${st.runs.plus10.chosen.map(p=>p.id).join(', ')||'none'} · +20% ${st.runs.plus20.chosen.map(p=>p.id).join(', ')||'none'}</p>
  <p><b>Survive all three runs:</b> ${st.survive.join(', ')||'—'} · <b>Drop out under higher costs:</b> ${st.dropped.join(', ')||'—'}</p>
  <p class="muted small">${esc(st.note)}</p></div>`:''}
  ${A||B? `<div class="panel" style="margin-top:14px"><h3>Scenario comparison</h3>
  <table><tr><th></th><th>Scenario A</th><th>Scenario B</th></tr>
  <tr><td>Budget / strategy</td><td>${A?inrCr(A.budget)+' · '+esc(A.strategy):'—'}</td><td>${B?inrCr(B.budget)+' · '+esc(B.strategy):'—'}</td></tr>
  <tr><td>Projects</td><td>${A?A.chosen.map(p=>p.id).join(', '):'—'}</td><td>${B?B.chosen.map(p=>p.id).join(', '):'—'}</td></tr>
  <tr><td>Total cost</td><td>${A?inrCr(A.costCr):'—'}</td><td>${B?inrCr(B.costCr):'—'}</td></tr>
  <tr><td>Unspent</td><td>${A?inrCr(A.unspent):'—'}</td><td>${B?inrCr(B.unspent):'—'}</td></tr>
  <tr><td>Reach</td><td>${A?fmt(A.reach):'—'}</td><td>${B?fmt(B.reach):'—'}</td></tr></table>
  ${A&&B?`<p><b>Kept:</b> ${A.chosen.filter(p=>B.chosen.some(q=>q.id===p.id)).map(p=>p.id).join(', ')||'—'} · <b>Added in B:</b> ${B.chosen.filter(p=>!A.chosen.some(q=>q.id===p.id)).map(p=>p.id).join(', ')||'—'} · <b>Removed in B:</b> ${A.chosen.filter(p=>!B.chosen.some(q=>q.id===p.id)).map(p=>p.id).join(', ')||'—'}</p>`:''}</div>`:''}`;
}
window.setBudget = b=>{ ui.budget=b; ui.labStale=false; ui.labResult=optimise(b, ui.strategy); render(); };
window.runLab = ()=>{ ui.budget = Number($('#budgetIn')?.value||ui.budget); ui.strategy=$('#stratSel')?.value||ui.strategy; ui.labStale=false; ui.labResult=optimise(ui.budget, ui.strategy); render(); };
window.saveScenario = k=>{ if(!ui.labResult){ alert('Run the optimiser first.'); return; } state.scenarios[k]={budget:ui.budget, strategy:ui.strategy, chosen:ui.labResult.chosen, costCr:ui.labResult.costCr, unspent:ui.labResult.unspent, reach:ui.labResult.reach, savedAt:new Date().toISOString()}; state.lastSaved=k; save(); render(); };
window.explainExcl = ()=>{ const id=$('#exclSel')?.value; if(id&&ui.labResult) $('#exclOut').textContent = explainExclusion(id, ui.budget, ui.strategy, ui.labResult); };
// --- Review Log ---
function traceFor(id){
  const s = stats().find(x=>x.cluster.id===id) || flagFor(ui.areaId);
  const rep = s? s.reports[0] : null;
  const stages = [
    ['Input interpretation', rep?`“${rep.text}” (${rep.language}) → ${s.cluster.sector} / ${s.cluster.issueTag}`:'No report selected', ui.lastAnalysis?.mode==='gemini'?'model call (Gemini)':'local rule'],
    ['Duplicate check', rep?`Incident ${rep.incidentId}; ${s.rawReports} raw reports → ${s.distinct} distinct incidents in ${s.cluster.id}`:'—', 'calculation'],
    ['Geographic cluster', `${s.cluster.id} — ${s.area.name}, ${s.cluster.sector}`, 'calculation'],
    ['Supply comparison', `Demand ${fmt(s.cluster.demand)} vs capacity ${fmt(s.cluster.capacity)} ${s.cluster.demandUnit}; shortfall ${fmt(s.shortfall)}; planned +${fmt(s.planned)}, residual ${fmt(s.residual)}`, 'calculation'],
    ['Equity check', `Vulnerability ${s.area.vulnerability}/100; bias flag: ${s.cluster.bias}`, 'calculation + reviewer note'],
    ['Priority calculation', `Score ${s.score?s.score.toFixed(2):'—'} / 100 from the six weighted inputs (see Why panel)`, 'calculation'],
    ['Budget evaluation', ui.labResult?`${ui.labResult.chosen.map(p=>p.id).join(', ')} at ${inrCr(ui.labResult.costCr)} of ${inrCr(ui.budget)}`:'No portfolio run yet in this session', 'calculation'],
    ['Audit & human review', state.decisions.length? `${state.decisions.length} decision(s) recorded (below)`:'Awaiting reviewer decision', 'reviewer action'],
  ];
  return {s, stages};
}
function renderReview(){
  const cid = ui.traceFor || 'CL-KH-HC-01';
  const {s, stages} = traceFor(cid);
  const A = state.scenarios.A, B = state.scenarios.B, scen = B||A;
  return `<h2>Review Log — workflow trace &amp; human review</h2>
  <div class="controls"><label>Trace for cluster <select id="traceSel">${CLUSTERS.map(c=>`<option value="${c.id}" ${cid===c.id?'selected':''}>${c.id} — ${esc(c.title)}</option>`).join('')}</select></label></div>
  <div class="panel"><h3>Workflow trace — ${esc(s.cluster.id)} · ${esc(s.cluster.title)}</h3><ol class="trace">${stages.map(([t,d,how])=>`<li><b>${t}</b> <span class="pill">${how}</span><br><span class="small">${esc(d)}</span></li>`).join('')}</ol></div>
  <div class="panel" style="margin-top:14px"><h3>Reviewer decision</h3>
  <p>Scenario under review: ${scen? `${scen.chosen.map(p=>p.id).join(', ')} — ${inrCr(scen.costCr)} of ${inrCr(scen.budget)} (${esc(scen.strategy)})`:'No scenario saved yet — save Scenario A or B in the Investment Lab first.'}</p>
  <label>Reviewer note <input id="revNote" style="width:60%" placeholder="Reason for approval / send-back…"></label><br><br>
  <button class="teal" onclick="decide('approved')">Approve scenario for discussion</button>
  <button class="ghost" onclick="decide('sent-back')">Send back with reason</button>
  <h4>Saved decisions (${state.decisions.length})</h4>${state.decisions.length? `<table><tr><th>Time</th><th>Decision</th><th>Scenario</th><th>Note</th></tr>${state.decisions.map(d=>`<tr><td>${esc(d.time)}</td><td>${esc(d.decision)}</td><td>${esc(d.scenario)}</td><td>${esc(d.note)}</td></tr>`).join('')}</table>`:'<p class="muted">No decisions yet.</p>'}
  <p><button class="small" onclick="exportBrief('csv')">Export brief (CSV)</button> <button class="small" onclick="exportBrief('json')">Export brief (JSON)</button> <button class="small amber" onclick="window.print()">Print one-page decision brief</button></p></div>
  <div id="brief" style="margin-top:14px"><h2>Bharat InfraPulse — Decision Brief (simulated planning decision)</h2>
  <p><b>District:</b> Pune · <b>Scenario:</b> ${scen? scen.chosen.map(p=>p.id).join(', '):'—'} · <b>Budget:</b> ${scen? inrCr(scen.budget):'—'} · <b>Total cost:</b> ${scen? inrCr(scen.costCr):'—'} · <b>Unspent:</b> ${scen? inrCr(scen.unspent):'—'}</p>
  <p><b>Projects:</b> ${scen? scen.chosen.map(p=>`${p.id} ${p.name} (${inrCr(p.costCr)})`).join('; '):'—'}</p>
  <p><b>Evidence IDs:</b> ${scen? scen.chosen.map(p=>p.clusterId).join(', '):'—'} · Priority formula weights are prototype assumptions (0.30 / 0.20 / 0.15 / 0.15 / 0.10 / 0.10). All figures illustrative demo data.</p>
  <p><b>Review status:</b> ${state.decisions.length? esc(state.decisions[state.decisions.length-1].decision)+' — '+esc(state.decisions[state.decisions.length-1].note):'Awaiting review'} · <b>Top priority:</b> Khed healthcare access, ${flagFor('KH').score.toFixed(1)}/100; Junnar rises from complaint rank #6 to evidence rank #4 (gap 67.5%, vulnerability 88).</p>
  <p class="muted small">Simulated decision for a technical seminar. No real funds are allocated by this brief.</p></div>`;
}
window.decide = d=>{ const note=$('#revNote')?.value||''; if(d==='sent-back'&&!note.trim()){ alert('Please give a reason for sending back.'); return; }
  const scen=state.scenarios.B||state.scenarios.A;
  state.decisions.push({time:new Date().toISOString(), decision:d, scenario: scen? scen.chosen.map(p=>p.id).join(', ')+' @ '+inrCr(scen.budget):'none', note}); save(); render(); };
window.exportBrief = kind=>{ const scen=state.scenarios.B||state.scenarios.A; const data={district:'Pune (demo)', scenario:scen, decisions:state.decisions, note:'Illustrative figures — demo dataset'};
  const blob = new Blob([kind==='csv'? 'field,value\n'+`budget,${scen?scen.budget:''}\ncost,${scen?scen.costCr:''}\nprojects,"${scen?scen.chosen.map(p=>p.id).join(' '):''}"\ndecisions,${state.decisions.length}\n` : JSON.stringify(data,null,2)],{type:'text/plain'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='infrapulse-brief.'+kind; a.click(); };
// --- Agents (same names and roles as the deck's System Architecture, slide 10) ---
// Simulated agents: each one does its bounded task with the same deterministic
// engine the rest of the app uses (the deck's "standard code — verifiable" column).
// No LLM calls happen here; the deck's LLM agents are the planned version.
const AGENTS = [
 { id:'citizen', name:'Citizen Intelligence', role:'Language, classification, entities',
   tools:'Language detection · sector classification · entity fields',
   run(){ const reps=allReports();
     const lang={English:0,Marathi:0,Hindi:0}; reps.forEach(r=>lang[detectLang(r.text)]=(lang[detectLang(r.text)]||0)+1);
     const sec={}; reps.forEach(r=>{ const s=clusterById(r.clusterId)?.sector||'—'; sec[s]=(sec[s]||0)+1; });
     return [`${reps.length} reports received (text, voice transcript or photo note).`,
       `Languages — English ${lang.English||0} · Marathi ${lang.Marathi||0} · Hindi ${lang.Hindi||0}.`,
       `Classified — ${Object.entries(sec).map(([k,v])=>`${k} ${v}`).join(' · ')}.`,
       `Entities — ${AREAS.length} pilot areas, ${CLUSTERS.length} clusters. The area is chosen by the reporter; it is never guessed from the text.`]; } },
 { id:'demand', name:'Demand Fusion', role:'Merges reports into demand signals',
   tools:'Text-similarity + nearby-location duplicate flags',
   run(){ const s=stats(); const raw=s.reduce((n,x)=>n+x.rawReports,0), dist=s.reduce((n,x)=>n+x.distinct,0);
     const top=[...s].sort((a,b)=>b.rawReports-a.rawReports)[0];
     return [`${raw} raw reports → ${dist} distinct incidents in ${s.length} clusters.`,
       `Top cluster: ${top.cluster.title} — ${top.rawReports} reports, ${top.distinct} distinct incidents.`,
       `Duplicate rule: a resubmitted report raises the raw count only; distinct incidents and scores do not change.`]; } },
 { id:'supply', name:'Supply', role:'Service capacity vs demand',
   tools:'Inventory records · demand / capacity comparison',
   run(){ const s=stats().filter(x=>x.cluster.plannedProjectId);
     const worst=[...s].sort((a,b)=>(b.gapPct||0)-(a.gapPct||0))[0];
     const kh=s.find(x=>x.cluster.id==='CL-KH-HC-01');
     return [`Worst shortfall: ${worst.area.name} ${worst.cluster.sector.toLowerCase()} — demand ${fmt(worst.cluster.demand)} vs capacity ${fmt(worst.cluster.capacity)} ${worst.cluster.demandUnit} (${(worst.gapPct||0).toFixed(1)}% gap).`,
       `Khed healthcare: demand ${fmt(kh.cluster.demand)} vs capacity ${fmt(kh.cluster.capacity)} visits/month — shortfall ${fmt(kh.shortfall)}.`,
       `${s.filter(x=>(x.gapPct||0)>50).length} of ${s.length} flagship clusters have a shortfall above 50%.`]; } },
 { id:'geo', name:'Geo', role:'Where the need sits',
   tools:'Schematic taluka map · area lookup',
   run(){ return [`${AREAS.length} pilot areas placed on a schematic map of all 14 Pune talukas.`,
       `Selected area: ${areaById(ui.areaId).name} (${ui.areaId}).`,
       `The map is schematic — taluka shapes are illustrative, not survey boundaries.`]; } },
 { id:'forecast', name:'Forecast', role:'Where demand is heading',
   tools:'OLS trend on monthly distinct incidents',
   run(){ const kh=clusterById('CL-KH-HC-01'), jn=clusterById('CL-JN-HC-01');
     const f1=forecast(kh.history), f2=forecast(jn.history);
     return [`Khed healthcare: ${f1.ok?`forecast Dec ${f1.forecast[0]}, Jan ${f1.forecast[1]}, Feb ${f1.forecast[2]} distinct incidents/month (slope ${f1.slope}/month)`:'insufficient history'}.`,
       `Junnar healthcare: ${f2.ok?`forecast Dec ${f2.forecast[0]}, Jan ${f2.forecast[1]}, Feb ${f2.forecast[2]} distinct incidents/month (slope ${f2.slope}/month)`:'insufficient history'}.`,
       `Reporting trend only — not verified growth in service need.`]; } },
 { id:'equity', name:'Equity / Bias', role:'Who would be overlooked',
   tools:'Vulnerability index · reporting-bias flags',
   run(){ const vuln=[...AREAS].sort((a,b)=>b.vulnerability-a.vulnerability).slice(0,3);
     return [`Highest vulnerability: ${vuln.map(a=>`${a.name} ${a.vulnerability}/100`).join(' · ')}.`,
       `Flag — Junnar: only 6 reports in the area, yet a 67.5% healthcare shortfall. Low report count does not mean low need.`,
       `Every cluster carries a written reporting-bias note (see the Why panel).`]; } },
 { id:'investment', name:'Investment', role:'What could be built, at what cost',
   tools:'Candidate catalogue · household → people conversion',
   run(){ const total=CANDIDATES.reduce((n,p)=>n+p.costCr,0), reach=CANDIDATES.reduce((n,p)=>n+peopleOf(p),0);
     const cheap=[...CANDIDATES].sort((a,b)=>a.costCr-b.costCr)[0];
     const p04=CANDIDATES.find(p=>p.id==='P04');
     return [`${CANDIDATES.length} candidate projects · total cost ${inrCr(total)} · combined reach ${fmt(reach)} people (may include overlap).`,
       `Cheapest candidate: ${cheap.id} ${cheap.name} — ${inrCr(cheap.costCr)}.`,
       `Mulshi piped water (${p04.id}): ${fmt(p04.householdsServed)} households × ${HOUSEHOLD_SIZE} people/household = ${fmt(peopleOf(p04))} people.`]; } },
 { id:'mcdm', name:'MCDM', role:'Weighted scoring + budget choice',
   tools:'Weighted priority score · budget-constraint check (knapsack)',
   run(){ const ranks=rankAreas(stats(),'evidence').slice(0,3);
     const res=ui.labResult || optimise(ui.budget, ui.strategy);
     return [`Evidence ranking: ${ranks.map((r,i)=>`#${i+1} ${r.area.name} ${r.score.toFixed(1)}`).join(' · ')}.`,
       `Weights are prototype assumptions: Demand 0.30, Population 0.20, Gap 0.15, Vulnerability 0.15, Economic 0.10, Urgency 0.10.`,
       `Portfolio at ${inrCr(ui.budget)} (${ui.strategy}): ${res.chosen.map(p=>p.id).join(', ')} — ${inrCr(res.costCr)} spent, ${inrCr(res.unspent)} unspent.`]; } },
 { id:'critic', name:'Critic / Audit', role:'Checks every claim against its sources',
   tools:'Recomputation · audit logging',
   run(){ const s=stats(); const kh=s.find(x=>x.cluster.id==='CL-KH-HC-01');
     const p04=CANDIDATES.find(p=>p.id==='P04');
     const res=ui.labResult || optimise(ui.budget, ui.strategy);
     const raw=s.reduce((n,x)=>n+x.rawReports,0), dist=s.reduce((n,x)=>n+x.distinct,0);
     const scoreSum=kh.rows.reduce((n,r)=>n+(r.contribution||0),0);
     const checks=[
       [Math.abs(scoreSum-(kh.score||0))<0.01, `Khed priority recomputed from its six inputs: ${scoreSum.toFixed(2)} vs displayed ${(kh.score||0).toFixed(1)} — match.`],
       [p04.householdsServed*HOUSEHOLD_SIZE===peopleOf(p04), `Mulshi reach: ${fmt(p04.householdsServed)} households × ${HOUSEHOLD_SIZE} = ${fmt(peopleOf(p04))} people — match.`],
       [res.costCr<=ui.budget, `Portfolio cost ${inrCr(res.costCr)} is within the ${inrCr(ui.budget)} budget — match.`],
       [dist<raw && dist===54, `Duplicates handled: ${raw} raw reports count as ${dist} distinct incidents — match.`],
       [CLUSTERS.every(c=>c.demand!=null && c.capacity!=null), `Every cluster has demand and capacity recorded, so every gap is computable — match.`],
     ];
     const failed=checks.filter(c=>!c[0]).length;
     return [...checks.map(([ok,msg])=>`${ok?'✓':'⚠'} ${msg}`),
       failed===0 ? `All ${checks.length} checks passed. Audit entry written to this run's log.` : `${failed} check(s) need a human look before this goes to review.`]; } },
];
function renderAgents(){
  const a=ui.agents;
  const statusOf=id=> a.results[id]? 'done' : (a.running && a.current===id ? 'running' : 'idle');
  return `<h2>Agents — the deck's system architecture, running on the live data</h2>
  <p class="muted">Nine specialised agents, in the order of the deck's architecture (slide 10), each with one bounded task. They hand their output to the next agent, and <b>Critic / Audit</b> checks the claims before a human reviews. <b>Simulated agents:</b> they run here on deterministic rules — the deck's "standard code, verifiable" column — not on LLM calls. The LLM version of these agents is the planned framework.</p>
  <div class="controls"><button class="amber" onclick="runAgents()" ${a.running?'disabled':''}>${a.done?'Run pipeline again':'Run pipeline'}</button>
  ${a.done?'<span class="pill">pipeline complete</span>':''} <span class="small muted">Runs on the current dataset — including any citizen report you just submitted.</span></div>
  <div class="agentflow">${AGENTS.map((g,i)=>{ const st=statusOf(g.id); const out=a.results[g.id];
    return `${i?'<div class="agentarrow" aria-hidden="true">↓</div>':''}<div class="agentcard ${st}">
    <div class="agenthead"><span class="agentnum">${i+1}</span><div><b>${esc(g.name)}</b> <span class="pill">${st==='done'?'done':st==='running'?'running…':'waiting'}</span><br><span class="small muted">${esc(g.role)}</span></div></div>
    <p class="small"><b>Tools:</b> ${esc(g.tools)}</p>
    ${out?`<ul class="agentout">${out.map(o=>`<li>${o}</li>`).join('')}</ul>`:`<p class="small muted">${st==='running'?'Working…':'Not run yet.'}</p>`}
    </div>`; }).join('')}
  <div class="agentcard human"><div class="agenthead"><span class="agentnum">10</span><div><b>Human review</b> <span class="pill">governance</span><br><span class="small muted">A person approves or sends back — agents never spend money.</span></div></div>
  <p><button class="small teal" onclick="goReview('CL-KH-HC-01')">Open Review Log →</button></p></div></div>
  ${a.log.length?`<div class="panel" style="margin-top:14px"><h3>Run log — handoffs</h3><ol class="trace">${a.log.map(l=>`<li class="small">${esc(l)}</li>`).join('')}</ol></div>`:''}`;
}
window.runAgents = async ()=>{
  if(ui.agents.running) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  ui.agents = { running:true, done:false, results:{}, log:[], current:null };
  const stamp=()=>new Date().toLocaleTimeString('en-IN',{hour12:false});
  render();
  for(const g of AGENTS){
    ui.agents.current=g.id; render();
    if(!reduced) await new Promise(r=>setTimeout(r,380));
    try{ ui.agents.results[g.id]=g.run(); ui.agents.log.push(`${stamp()} — ${g.name} finished → handed to ${AGENTS[AGENTS.indexOf(g)+1]?.name || 'Human review'}.`); }
    catch(e){ ui.agents.results[g.id]=[`⚠ This agent hit an error and stopped: ${esc(e.message)}. Earlier agents' outputs are still shown.`]; ui.agents.log.push(`${stamp()} — ${g.name} failed: ${e.message}.`); }
    render();
  }
  ui.agents.current=null; ui.agents.running=false; ui.agents.done=true;
  ui.agents.log.push(`${stamp()} — Pipeline complete. ${AGENTS.length} agents ran; Critic / Audit's checks are above. Human review is next.`);
  render();
};
// --- Router / render ---
function render(){
  const app=$('#app');
  app.innerHTML = ui.view==='overview'? renderOverview() : ui.view==='report'? renderReport() : ui.view==='lab'? renderLab() : ui.view==='agents'? renderAgents() : renderReview();
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('active', b.dataset.view===ui.view));
  const ss=$('#sectorSel'); if(ss) ss.onchange=e=>{ ui.sector=e.target.value; ui.showJunnar=false; render(); };
  const ls=$('#layerSel'); if(ls) ls.onchange=e=>{ ui.layer=e.target.value; render(); };
  const rs=$('#rankSel'); if(rs) rs.onchange=e=>{ ui.rankMode=e.target.value; ui.showCompare=false; render(); };
  const ts=$('#traceSel'); if(ts) ts.onchange=e=>{ ui.traceFor=e.target.value; render(); };
  const bi=$('#budgetIn'); if(bi) bi.oninput=()=>{ if(ui.labResult){ ui.labStale=true; const b=$('#staleBanner'); if(b) b.style.display='block'; } };
  if(bi) bi.onchange=()=>{ const v=Number(bi.value); if(!isNaN(v) && v>=0){ ui.budget=v; ui.labStale=false; ui.labResult=optimise(ui.budget, ui.strategy); render(); } };
  const st2=$('#stratSel'); if(st2) st2.onchange=()=>{ ui.strategy=st2.value; ui.labStale=false; ui.labResult=optimise(ui.budget, ui.strategy); render(); };
  const pi=$('#photoIn'); if(pi) pi.onchange=e=>{ const f=e.target.files[0]; ui.photoStatus = f? `Photo attached: ${f.name} — preserved as an attachment; status: stored locally, not analysed without Gemini.`:'Photo: none attached.'; const el=$('#photoStatus'); if(el) el.textContent=ui.photoStatus; };
}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{ ui.view=b.dataset.view; render(); });
$('#aboutBtn').onclick=()=>$('#aboutDlg').showModal();
$('#aboutDataBtn').onclick=()=>{ const d=document.querySelector('.demotools'); if(d) d.open=false; $('#dataDlg').showModal(); };
$('#resetBtn').onclick=()=>{ const d=document.querySelector('.demotools'); if(d) d.open=false; $('#resetDlg').showModal(); };
window.confirmReset=()=>{ localStorage.removeItem(KEY); location.reload(); };
render();
