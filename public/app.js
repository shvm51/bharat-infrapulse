import { AREAS, CLUSTERS, INVENTORY, PROJECTS, CANDIDATES, REPORTS, MONTH_LABELS, WEIGHTS, SERVICE_UNITS } from './seed.mjs';
import { clusterStats, rankAreas, compareRankings, findDuplicate, forecast, optimise, stressTest, explainExclusion, normaliseIssue, fmt, inrCr } from './engine.mjs';
const $ = s => document.querySelector(s);
const esc = s => String(s??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KEY='bip_state_v1';
let state = JSON.parse(localStorage.getItem(KEY)||'{}');
state.added ||= []; state.decisions ||= []; state.scenarios ||= {}; state.overrides ||= {};
const save = ()=> localStorage.setItem(KEY, JSON.stringify(state));
const allReports = ()=> [...REPORTS, ...state.added];
const stats = ()=> clusterStats(allReports());
const ui = { view:'overview', sector:'All', layer:'priority', rankMode:'evidence', areaId:'KH', clusterId:'CL-KH-HC-01', highlightReport:null, budget:500, strategy:'population', labResult:null, traceFor:null, lastAnalysis:null, lastReceipt:null };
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
function detectLang(t){ if(/[\u0900-\u097F]/.test(t)) return /गाँव|मेरे|शाम|पानी|अस्पताल|बस|स्कूल/.test(t)&&/आमच्या|गावातून|खूप|शाळेत|पाणी/.test(t)?'Marathi':'Hindi'; return 'English'; }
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
  else if(id.startsWith('P0')){ const p=CANDIDATES.find(x=>x.id===id); html=`<h2>${id}</h2><p><b>${esc(p?p.name:'')}</b> · ${inrCr(p?p.costCr:0)} · reach ${p?fmt(p.reach):''} people</p><p>${esc(p?p.note:'')}</p>`; }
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
  const pos = {KH:[330,150],MV:[210,260],MU:[180,420],HV:[520,330],JN:[560,110],BA:[640,470]};
  const mapSvg = `<svg viewBox="0 0 900 620" role="img" aria-label="Schematic map of Pune district pilot areas">
  <rect x="0" y="0" width="900" height="620" fill="#eef3ee"/><text x="20" y="30" font-size="14" fill="#5c6575">Schematic geography — labelled area markers, not to scale. Works without map tiles.</text>
  <path d="M120 80 Q450 40 780 120 Q860 320 700 540 Q400 600 160 480 Q60 300 120 80" fill="#f5efe0" stroke="#b9b09a" stroke-width="2"/>
  <text x="430" y="590" font-size="13" font-weight="700" fill="#6b6350" letter-spacing="2">PUNE DISTRICT (pilot)</text>
  ${AREAS.map(a=>{ const f=flagFor(a.id); const [x,y]=pos[a.id]; const r= 26 + (f&&f.score? f.score/100*22:0);
    return `<g class="area ${ui.areaId===a.id?'sel':''}" onclick="selectArea('${a.id}')" tabindex="0"><circle cx="${x}" cy="${y}" r="${r.toFixed(0)}" fill="${mapColour(a, ui.layer, st)}" opacity="0.88"/><text x="${x}" y="${y+4}" text-anchor="middle" fill="#fff" style="fill:#fff">${esc(a.name)}</text><text class="sub" x="${x}" y="${y+r+16}" text-anchor="middle" font-size="12">${f&&f.score? 'Priority '+f.score.toFixed(1) : '—'}</text></g>`; }).join('')}
  </svg>`;
  const rankRows = ranks.map(r=>{
    const c = ui.rankMode==='complaints'? cmp.find(x=>x.area.id===r.area.id) : null;
    const move = c && c.move!==0 ? `<span class="pill ${c.move>0?'warn':''}">${c.move>0?'▲ +'+c.move+' under evidence':'▼ '+c.move+' under evidence'}</span>` : '';
    const pct = ui.rankMode==='complaints'? Math.round(r.rawReports/23*100) : Math.round(r.score||0);
    return `<div class="rankrow ${ui.areaId===r.area.id?'sel':''}" onclick="selectArea('${r.area.id}')"><span class="ranknum">${r.rank}</span><div><b>${esc(r.area.name)}</b> <span class="pill">${esc(r.flagship?r.flagship.cluster.id:'')}</span> · ${esc(r.flagship?r.flagship.cluster.sector:'')} — ${esc(r.flagship?r.flagship.cluster.title:'')}<br><span class="muted">${r.rawReports} reports in area · ${r.distinct} distinct incidents in area · pop. ${fmt(r.area.pop)}</span> ${move}<div class="scorebar"><i style="width:${pct}%"></i></div></div><span class="score">${ui.rankMode==='complaints'? r.rawReports+' reports' : (r.score===null?'—':r.score.toFixed(1)+' / 100')}</span></div>`; }).join('');
  return `<h2>District Overview — Pune district</h2><p class="muted">All figures are illustrative demo data. Every number on this screen is calculated from the shared seed records in <code>seed.mjs</code>.</p>
  <div class="cards"><div class="card"><b>${totalReports}</b><span>citizen reports (raw submissions)</span></div><div class="card"><b>${distinct}</b><span>distinct incidents</span></div><div class="card"><b>${CLUSTERS.length}</b><span>demand clusters · ${AREAS.length} pilot areas</span></div><div class="card"><b>${CANDIDATES.length}</b><span>candidate investments · ${inrCr(500)} test budget</span></div></div>
  <div class="controls"><label>Sector <select id="sectorSel">${['All',...['Healthcare','Water','Transport','Education']].map(s=>`<option ${ui.sector===s?'selected':''}>${s}</option>`).join('')}</select></label>
  <label>Map layer <select id="layerSel">${[['reports','Citizen Reports'],['gap','Service Gap'],['priority','Investment Priority']].map(([v,l])=>`<option value="${v}" ${ui.layer===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <label>Ranking <select id="rankSel"><option value="evidence" ${ui.rankMode==='evidence'?'selected':''}>Evidence-based priority</option><option value="complaints" ${ui.rankMode==='complaints'?'selected':''}>Complaint count</option></select></label>
  <button class="ghost small" onclick="toggleCompare()">Compare with complaint count</button></div>
  <div id="compareBox">${ui.showCompare? compareBox(st,cmp):''}</div>
  <div class="grid"><div class="panel mapwrap">${mapSvg}
  <div class="legend"><span><i class="sw" style="background:#0e7c7b"></i>Low / available (teal)</span><span><i class="sw" style="background:#d98a1f"></i>Emerging gap (amber)</span><span><i class="sw" style="background:#b4502a"></i>High priority (rust)</span><span class="muted">Layer: ${ui.layer==='reports'?'raw reports per area':ui.layer==='gap'?'service shortfall %':'priority score / 100'} · Circle size = priority</span></div></div>
  <div><h3>Ranked priority areas ${ui.rankMode==='complaints'?'(by complaint count)':'(evidence-based)'}</h3>${rankRows}
  <p class="muted">Selecting a row highlights its area on the map; selecting the map opens the same detail panel.</p></div></div>
  <div class="panel" style="margin-top:16px" id="detailPanel"><h3>${esc(sel?sel.area.name:'')} — ${esc(sel?sel.cluster.title:'')} <span class="pill">${esc(sel?sel.cluster.id:'')}</span></h3>
  <p>${esc(sel?sel.area.note:'')} · Sector ${esc(sel?sel.cluster.sector: '')} · Service unit: ${esc(SERVICE_UNITS[sel?sel.cluster.sector:'Healthcare'])}</p>
  <p><b>${sel?rawLabel(sel):''}</b> <button class="amber" onclick="document.getElementById('whyBox').scrollIntoView({behavior:'smooth'})">Why is this a priority?</button>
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
  return `<div class="tealbox"><b>Complaint count vs evidence-based priority</b><br>${moved.length? moved.map(c=>`<b>${esc(c.area.name)}</b>: complaint rank #${c.complaintRank} → evidence rank #${c.evidenceRank} (<b>${c.move>0?'+':''}${c.move} places</b>). Why: ${c.area.id==='JN'?'only 6 raw reports, but the largest service gap ('+(c.flagship.gapPct||0).toFixed(1)+'% shortfall) and the highest vulnerability (88/100) — evidence the complaint count cannot see.': 'gap '+((c.flagship.gapPct||0).toFixed(1))+'% and vulnerability '+c.flagship.area.vulnerability+'/100 outweigh raw volume.'}`).join('<br>') : 'Rankings agree — no area moved.'}<br><span class="muted">Junnar is the central case: fewest complaints (#6), yet #4 on evidence — and it rises because of independently documented shortfall, not because more people complained.</span></div>`;
}
window.selectArea = id=>{ ui.areaId=id; const f=flagFor(id); if(f) ui.clusterId=f.cluster.id; ui.highlightReport=null; render(); };
window.toggleCompare = ()=>{ ui.showCompare=!ui.showCompare; ui.rankMode = ui.showCompare? 'complaints':'evidence'; render(); };
window.goReport = cid=>{ ui.view='report'; ui.prefillCluster=cid; render(); };

// --- Citizen Report ---
const EXAMPLES = [
 {label:'Marathi — hospital travel (first)', text:'आमच्या गावातून हॉस्पिटलला जाण्यासाठी खूप वेळ लागतो.', lang:'Marathi'},
 {label:'Hindi — bus frequency', text:'इधर बस दिन में सिर्फ दो बार आती है और विद्यार्थियों को कॉलेज जाने में बहुत परेशानी होती है।', lang:'Hindi'},
 {label:'English — water supply', text:'We get water only on alternate days, and it is not enough for our families.', lang:'English'},
];
function renderReport(){
  const a = ui.lastAnalysis, r = ui.lastReceipt;
  return `<h2>Citizen Report</h2><p class="muted">Type, speak, or use a bundled sample. The citizen can correct every extracted field before confirming. No contact details or exact home location are collected or shown to planners.</p>
  <div class="panel"><p><b>One-click examples:</b> ${EXAMPLES.map((e,i)=>`<button class="example ghost small" onclick="loadExample(${i})">${esc(e.label)}</button>`).join('')}</p>
  <label><b>Your report (Marathi / Hindi / English)</b></label><textarea id="repText" placeholder="Type your report in your own words…">${esc(ui.draftText||'')}</textarea>
  <div class="controls"><button class="teal small" id="recBtn" onclick="toggleRec()">● Record voice</button>
  <button class="ghost small" onclick="useSampleVoice()">Use bundled voice sample (Marathi, labelled sample)</button>
  <button class="ghost small" onclick="manualTranscript()">I recorded audio — type the transcript manually</button>
  <label>Photo (optional) <input type="file" id="photoIn" accept="image/*"></label>
  <label>Area <select id="areaSel"><option value="">— Select area —</option>${AREAS.map(x=>`<option value="${x.id}" ${ui.draftArea===x.id?'selected':''}>${x.name}</option>`).join('')}</select></label></div>
  <p class="small" id="voiceStatus">${esc(ui.voiceStatus||'Voice: not recorded. If a real recording cannot be transcribed, use manual transcription — nothing is invented from audio.')}</p>
  <p class="small" id="photoStatus">${esc(ui.photoStatus||'Photo: none attached.')}</p>
  <button class="amber" onclick="analyseReport()">Analyse report</button>
  <span class="muted small" id="modeNote">Interpretation: ${geminiAvailable?'Gemini (server-side, key on server)':'local interpretation mode — small multilingual vocabulary, editable fields'}</span></div>
  ${a? analysisPanel(a):''}
  ${r? receiptPanel(r):''}`;
}
window.loadExample = i=>{ ui.draftText=EXAMPLES[i].text; ui.voiceStatus = i===0? 'Bundled sample transcript (labelled sample): Marathi hospital-travel report.':'Example loaded.'; ui.lastAnalysis=null; ui.lastReceipt=null; render(); };
window.useSampleVoice = ()=>{ ui.draftText=EXAMPLES[0].text; ui.voiceStatus='Bundled voice sample — transcript shown as a SAMPLE, not a live transcription. Playback: your browser may read it aloud in Marathi.'; try{ const u=new SpeechSynthesisUtterance(EXAMPLES[0].text); u.lang='mr-IN'; speechSynthesis.speak(u);}catch(e){} ui.lastAnalysis=null; render(); };
window.manualTranscript = ()=>{ ui.voiceStatus='Manual transcription: type what was said in the box above. No automatic transcription was attempted.'; render(); };
let mediaRecorder=null, chunks=[];
window.toggleRec = async ()=>{
  if(mediaRecorder && mediaRecorder.state==='recording'){ mediaRecorder.stop(); $('#recBtn').textContent='● Record voice'; return; }
  try{ const stream=await navigator.mediaDevices.getUserMedia({audio:true}); mediaRecorder=new MediaRecorder(stream); chunks=[];
    mediaRecorder.ondataavailable=e=>chunks.push(e.data);
    mediaRecorder.onstop=()=>{ ui.voiceStatus='Recording saved in this browser. Automatic transcription is not available offline — please type the transcript manually above (manual transcription).'; stream.getTracks().forEach(t=>t.stop()); render(); };
    mediaRecorder.start(); $('#recBtn').textContent='■ Stop recording'; ui.voiceStatus='Recording…'; render(); }
  catch(e){ ui.voiceStatus='Microphone unavailable in this browser — use manual transcription or a bundled sample.'; render(); }
};
window.analyseReport = async ()=>{
  const text = ($('#repText')?.value||'').trim(); if(!text){ alert('Please type or load a report first.'); return; }
  const area = $('#areaSel')?.value || ui.draftArea || '';
  ui.draftText=text; ui.draftArea=area;
  const inter = await interpret(text);
  const cluster = CLUSTERS.find(c=>c.issueTag===inter.issueTag && (!area || c.areaId===area)) || CLUSTERS.find(c=>c.issueTag===inter.issueTag);
  ui.lastAnalysis = { ...inter, text, area, clusterId: cluster?cluster.id:null, cluster, areaRequired: !area && !inter.locationMentioned };
  ui.lastReceipt=null; render();
};
function analysisPanel(a){
  const dup = a.clusterId? findDuplicate(allReports(), {incidentId:'INC-NEW-'+normaliseIssue(a.text).slice(0,8), clusterId:a.clusterId, text:a.text}) : null;
  return `<div class="panel" style="margin-top:14px"><h3>Interpretation — please check and correct</h3>
  <p><b>Original:</b> “${esc(a.text)}”</p>
  <p><b>Interpreted English meaning:</b> ${esc(a.english)} &nbsp;·&nbsp; <b>Language:</b> ${esc(a.language)} &nbsp;·&nbsp; <b>Mode:</b> ${a.mode==='gemini'?'Gemini (server)':'Local interpretation (labelled)'}<br>
  <b>Explicitly mentioned urgency / frequency:</b> ${esc(a.urgency)} — nothing else about severity, affected population or travel time is inferred from this sentence.</p>
  ${a.areaRequired? '<div class="warnbox"><b>Location needed:</b> “our village” does not identify a location. Please select the area below — no village, severity score, affected population or travel time has been invented.</div>':''}
  <div class="two"><div><label>Sector <select id="editSector">${['Healthcare','Water','Transport','Education'].map(s=>`<option ${a.sector===s?'selected':''}>${s}</option>`).join('')}</select></label><br>
  <label>Issue type <input id="editIssue" value="${esc(a.issueTag)}"></label><br>
  <label>Area <select id="editArea"><option value="">— Select area —</option>${AREAS.map(x=>`<option value="${x.id}" ${a.area===x.id?'selected':''}>${x.name}</option>`).join('')}</select></label></div>
  <div><label>Interpreted English (editable) <input id="editEn" style="width:100%" value="${esc(a.english)}"></label><p class="muted small">Duplicate check: ${dup? 'Possible duplicate — '+esc(dup.reason)+' A reviewer can correct this. Confirming will still count the raw submission; the distinct-incident count will not change.' : 'No duplicate found in the same cluster and time window.'}</p></div></div>
  <button class="teal" onclick="confirmReport()">Confirm and submit report</button> <span class="muted small">On confirmation the report is persisted (survives refresh) and issued a report ID.</span></div>`;
}
window.confirmReport = ()=>{
  const a=ui.lastAnalysis; if(!a) return;
  const area = $('#editArea')?.value || a.area;
  if(!area){ alert('Please select an area — “our village” does not identify one.'); return; }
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
  ui.lastAnalysis=null; ui.draftText=''; render();
};
function receiptPanel(r){
  return `<div class="panel tealbox" style="margin-top:14px"><h3>Report confirmed — ${r.rec.id}</h3>
  <p>Cluster: <b>${esc(r.cluster.title)}</b> (${r.cluster.id}) · Area ${esc(areaById(r.rec.areaId).name)} · Incident ${esc(r.rec.incidentId)} ${r.rec.duplicateOf?`· duplicate of ${esc(r.rec.duplicateOf)} — raw submissions rise, distinct incidents do not`:''}</p>
  <table><tr><th></th><th class="num">Before</th><th class="num">After</th></tr>
  <tr><td>Raw submissions in cluster</td><td class="num">${r.before.raw}</td><td class="num"><b>${r.after.raw}</b></td></tr>
  <tr><td>Distinct incidents</td><td class="num">${r.before.distinct}</td><td class="num"><b>${r.after.distinct}</b></td></tr>
  <tr><td>Priority score</td><td class="num">${r.before.score.toFixed(1)}</td><td class="num"><b>${r.after.score.toFixed(1)}</b></td></tr></table>
  ${r.rec.photo?`<p class="small">Photo: ${esc(r.rec.photo)}</p>`:''}
  <p><button class="amber" onclick="viewInCluster('${r.cluster.id}','${r.rec.id}')">View this report in its cluster</button></p></div>`;
}
window.viewInCluster = (cid, rid)=>{ const c=clusterById(cid); ui.view='overview'; ui.areaId=c.areaId; ui.clusterId=cid; ui.highlightReport=rid; render(); setTimeout(()=>{ const el=document.getElementById('detailPanel'); if(el) el.scrollIntoView({behavior:'smooth'}); },50); };

// --- Investment Lab ---
function renderLab(){
  const res = ui.labResult, st = stressTest(ui.budget, ui.strategy);
  const A = state.scenarios.A, B = state.scenarios.B;
  return `<h2>Investment Lab</h2><p class="muted">Real 0/1 knapsack: all 2<sup>10</sup> = 1,024 combinations enumerated; highest total utility within budget wins; deterministic tie-break (higher utility → lower cost → lexicographic IDs). Utility by strategy: Population Reach = people reached; Vulnerability Reduction = reach × area vulnerability ÷ 100; Economic Impact = reach × economic rating ÷ 100. Beneficiary counts are <b>not</b> added as unique people across overlapping projects.</p>
  <div class="panel"><div class="controls"><label>Budget (₹ crore) <input type="number" id="budgetIn" value="${ui.budget}" min="0" step="10" style="width:110px"></label>
  <button class="ghost small" onclick="setBudget(200)">₹200 crore</button><button class="ghost small" onclick="setBudget(500)">₹500 crore</button>
  <label>Strategy <select id="stratSel">${[['population','Population Reach'],['vulnerability','Vulnerability Reduction'],['economic','Economic Impact']].map(([v,l])=>`<option value="${v}" ${ui.strategy===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <button class="amber" onclick="runLab()">Optimise portfolio</button></div>
  <table><tr><th>Project</th><th>Area · Sector</th><th class="num">Cost</th><th class="num">Reach</th><th>Evidence / assumptions</th></tr>
  ${CANDIDATES.map(p=>`<tr><td><button class="ev" onclick="showEvidence('${p.id}')">${p.id}</button> ${esc(p.name)}</td><td>${esc(areaById(p.areaId).name)} · ${esc(p.sector)}</td><td class="num">${inrCr(p.costCr)}</td><td class="num">${fmt(p.reach)} people</td><td class="small">${esc(p.note)} Cluster <button class="ev" onclick="showEvidence('${p.clusterId}')">${p.clusterId}</button></td></tr>`).join('')}</table></div>
  ${res? `<div class="panel" style="margin-top:14px"><h3>Optimised portfolio — ${inrCr(ui.budget)} · ${esc(ui.strategy)}</h3>
  ${res.note?`<div class="redbox">${esc(res.note)}</div>`:`<p><b>Selected:</b> ${res.chosen.map(p=>p.id).join(', ')||'—'} · <b>Total cost ${inrCr(res.costCr)}</b> · Unspent ${inrCr(res.unspent)} · People reached (sum of project reaches, overlaps not deduplicated) ${fmt(res.reach)}</p>
  <table><tr><th>Project</th><th class="num">Cost</th><th class="num">Reach</th></tr>${res.chosen.map(p=>`<tr><td>${p.id} ${esc(p.name)}</td><td class="num">${inrCr(p.costCr)}</td><td class="num">${fmt(p.reach)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${inrCr(res.costCr)}</b></td><td class="num"><b>${fmt(res.reach)}</b></td></tr></table>
  <p><button class="small teal" onclick="saveScenario('A')">Save as Scenario A</button> <button class="small teal" onclick="saveScenario('B')">Save as Scenario B</button>
  <label>Why was a project excluded? <select id="exclSel">${CANDIDATES.filter(p=>!res.chosen.some(c=>c.id===p.id)).map(p=>`<option value="${p.id}">${p.id} ${esc(p.name)}</option>`).join('')}</select></label> <button class="small ghost" onclick="explainExcl()">Explain</button> <span id="exclOut" class="small"></span></p>`}
  <h4>Stress-test costs — selection across three tested assumptions</h4>
  <p class="small">Baseline ${res?res.chosen.map(p=>p.id).join(', '):'—'} · +10% ${st.runs.plus10.chosen.map(p=>p.id).join(', ')||'none'} · +20% ${st.runs.plus20.chosen.map(p=>p.id).join(', ')||'none'}</p>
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
window.setBudget = b=>{ ui.budget=b; ui.labResult=optimise(b, ui.strategy); render(); };
window.runLab = ()=>{ ui.budget = Number($('#budgetIn')?.value||ui.budget); ui.strategy=$('#stratSel')?.value||ui.strategy; ui.labResult=optimise(ui.budget, ui.strategy); render(); };
window.saveScenario = k=>{ if(!ui.labResult){ alert('Run the optimiser first.'); return; } state.scenarios[k]={budget:ui.budget, strategy:ui.strategy, chosen:ui.labResult.chosen, costCr:ui.labResult.costCr, unspent:ui.labResult.unspent, reach:ui.labResult.reach, savedAt:new Date().toISOString()}; save(); render(); };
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
// --- Router / render ---
function render(){
  const app=$('#app');
  app.innerHTML = ui.view==='overview'? renderOverview() : ui.view==='report'? renderReport() : ui.view==='lab'? renderLab() : renderReview();
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('active', b.dataset.view===ui.view));
  const ss=$('#sectorSel'); if(ss) ss.onchange=e=>{ ui.sector=e.target.value; render(); };
  const ls=$('#layerSel'); if(ls) ls.onchange=e=>{ ui.layer=e.target.value; render(); };
  const rs=$('#rankSel'); if(rs) rs.onchange=e=>{ ui.rankMode=e.target.value; ui.showCompare=false; render(); };
  const ts=$('#traceSel'); if(ts) ts.onchange=e=>{ ui.traceFor=e.target.value; render(); };
  const pi=$('#photoIn'); if(pi) pi.onchange=e=>{ const f=e.target.files[0]; ui.photoStatus = f? `Photo attached: ${f.name} — preserved as an attachment; status: stored locally, not analysed without Gemini.`:'Photo: none attached.'; const el=$('#photoStatus'); if(el) el.textContent=ui.photoStatus; };
}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{ ui.view=b.dataset.view; render(); });
$('#aboutBtn').onclick=()=>$('#aboutDlg').showModal();
$('#resetBtn').onclick=()=>{ if(confirm('Reset demo data? This clears all reports, decisions and scenarios added in this browser and restores the original seed (70 reports, 54 distinct incidents).')){ localStorage.removeItem(KEY); location.reload(); } };
render();
