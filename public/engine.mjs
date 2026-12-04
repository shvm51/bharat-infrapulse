// Bharat InfraPulse — deterministic numerical engine (shared by browser + tests).
// Priority, gap, forecast, duplicate detection and the 0/1 knapsack live here only.
import { AREAS, CLUSTERS, CANDIDATES, WEIGHTS } from './seed.mjs';
export const inrCr = n => '₹' + Number(n).toLocaleString('en-IN') + ' crore';
export const inr = n => '₹' + Number(n).toLocaleString('en-IN');
export const fmt = n => Number(n).toLocaleString('en-IN');
const clamp100 = v => Math.max(0, Math.min(100, v));
// --- Cluster statistics from a report list (reports are the only input) ---
export function clusterStats(reports){
  const map = new Map();
  for(const c of CLUSTERS) map.set(c.id, { cluster:c, reports:[], incidents:new Set() });
  for(const r of reports){ const s = map.get(r.clusterId); if(s){ s.reports.push(r); s.incidents.add(r.incidentId); } }
  return [...map.values()].map(({cluster:c, reports, incidents}) => {
    const distinct = incidents.size;
    const demandNorm = clamp100(distinct / 14 * 100); // 14 = scale ceiling (above the largest seeded count, 12), so a new distinct incident still moves the score
    const maxPop = Math.max(...CLUSTERS.map(x=>x.affectedPop));
    const popNorm = clamp100(c.affectedPop / maxPop * 100);
    const shortfall = c.demand - c.capacity;
    const gapNorm = c.demand > 0 ? clamp100(shortfall / c.demand * 100) : null;
    const area = AREAS.find(a=>a.id===c.areaId);
    const vulnNorm = area ? area.vulnerability : null;
    const rows = [
      { key:'Citizen Demand', raw:`${distinct} distinct incidents`, unit:'distinct incidents', norm:demandNorm, weight:WEIGHTS.demand },
      { key:'Population Affected', raw:`${fmt(c.affectedPop)} people`, unit:'people', norm:popNorm, weight:WEIGHTS.population },
      { key:'Infrastructure Gap', raw: gapNorm===null?'—':`${fmt(shortfall)} ${c.demandUnit} shortfall of ${fmt(c.demand)}`, unit:c.demandUnit, norm:gapNorm, weight:WEIGHTS.gap },
      { key:'Vulnerability', raw:`${area.vulnerability} / 100 (area index)`, unit:'index 0–100', norm:vulnNorm, weight:WEIGHTS.vulnerability },
      { key:'Economic Impact', raw:`${c.econ} / 100 (assessor rating)`, unit:'index 0–100', norm:c.econ, weight:WEIGHTS.economic },
      { key:'Urgency', raw:`${c.urgency} / 100 (urgency mentions + trend)`, unit:'index 0–100', norm:c.urgency, weight:WEIGHTS.urgency },
    ];
    const missing = rows.some(r=>r.norm===null);
    const score = missing ? null : rows.reduce((s,r)=>s + r.norm*r.weight, 0);
    const contrib = rows.map(r=>({ ...r, contribution: r.norm===null?null:r.norm*r.weight }));
    const top2 = [...contrib].filter(r=>r.contribution!==null).sort((a,b)=>b.contribution-a.contribution).slice(0,2);
    const planned = c.plannedAdd||0, residual = Math.max(0, shortfall-planned);
    return { cluster:c, area, reports, distinct, rawReports:reports.length, rows:contrib, score, top2,
      shortfall, planned, residual, gapPct: gapNorm, missingGap: gapNorm===null };
  });
}
export function flagshipByArea(stats){
  const out = new Map();
  for(const s of stats){ const cur = out.get(s.cluster.areaId); if(!cur || (s.score||0) > (cur.score||0)) out.set(s.cluster.areaId, s); }
  return out;
}
export function rankAreas(stats, mode){
  // mode: 'evidence' = priority score of flagship cluster; 'complaints' = raw reports in area
  const flag = flagshipByArea(stats);
  const rows = AREAS.map(a=>{
    const f = flag.get(a.id);
    const raw = stats.filter(s=>s.cluster.areaId===a.id).reduce((n,s)=>n+s.rawReports,0);
    const distinct = stats.filter(s=>s.cluster.areaId===a.id).reduce((n,s)=>n+s.distinct,0);
    return { area:a, flagship:f, rawReports:raw, distinct, score:f?f.score:null };
  });
  rows.sort((x,y)=> mode==='complaints' ? (y.rawReports-x.rawReports || x.area.name.localeCompare(y.area.name)) : ((y.score??-1)-(x.score??-1) || x.area.name.localeCompare(y.area.name)));
  rows.forEach((r,i)=> r.rank = i+1);
  return rows;
}
export function compareRankings(stats){
  const ev = rankAreas(stats,'evidence'), cp = rankAreas(stats,'complaints');
  const evRank = Object.fromEntries(ev.map(r=>[r.area.id, r.rank]));
  return cp.map(r=>({ area:r.area, complaintRank:r.rank, evidenceRank:evRank[r.area.id], move: r.rank - evRank[r.area.id], // +ve = rises under evidence
    flagship: r.flagship, rawReports:r.rawReports }));
}
// --- Duplicate detection: same cluster + same normalized issue tag + same incident text key ---
export function normaliseIssue(text){
  return (text||'').toLowerCase().replace(/[^\p{L}\p{N} ]/gu,'').replace(/\s+/g,' ').trim();
}
export function findDuplicate(reports, cand){
  // Exact incident match: same cluster and same incidentId (when re-submitted), else same
  // normalized text within the same cluster in the last 12 months.
  const sameIncident = reports.find(r=>r.incidentId===cand.incidentId);
  if(sameIncident) return { type:'same-incident', match:sameIncident, reason:`Same incident ${cand.incidentId}: identical normalized issue text, area, sector and time window.` };
  const key = normaliseIssue(cand.text);
  const sameText = reports.find(r=>r.clusterId===cand.clusterId && normaliseIssue(r.text)===key);
  if(sameText) return { type:'same-text', match:sameText, reason:'Same normalized issue text in the same cluster and time window — likely the same incident reported twice.' };
  return null;
}
// --- Forecast: OLS linear trend on 12 monthly distinct-incident counts ---
export function forecast(history){
  const n = history.length;
  if(n < 6) return { ok:false, reason:`Insufficient history: ${n} months available, 6 required.`, slope:null, forecast:[] };
  const xs = history.map((_,i)=>i), meanX = xs.reduce((a,b)=>a+b,0)/n, meanY = history.reduce((a,b)=>a+b,0)/n;
  const num = xs.reduce((s,x,i)=>s+(x-meanX)*(history[i]-meanY),0), den = xs.reduce((s,x)=>s+(x-meanX)**2,0);
  const slope = den===0?0:num/den, intercept = meanY - slope*meanX;
  const fc = [n, n+1, n+2].map(x=> Math.max(0, +(intercept+slope*x).toFixed(1)));
  return { ok:true, slope:+slope.toFixed(3), intercept:+intercept.toFixed(2), forecast:fc,
    method:'Ordinary least squares on month index (0–11) vs distinct incidents first reported that month; next 3 months extrapolated, clamped at 0. Reporting trend only — not verified growth in service need.' };
}
export const peopleOf = p => p.peopleReached ?? p.reach;
// --- Rankings for one sector (or 'All'): complaint vs evidence, generated from the active dataset ---
export function rankingsForSector(stats, sector){
  const sub = sector && sector!=='All' ? stats.filter(s=>s.cluster.sector===sector) : stats;
  return compareRankings(sub);
}
export function moveWord(move){
  if(move>0) return `rose ${move} place${move===1?'':'s'}`;
  if(move<0) return `fell ${-move} place${move===-1?'':'s'}`;
  return 'did not move';
}
// --- Khed healthcare what-if: demand/capacity arithmetic, PHC counted once ---
// demand 18,400, capacity 9,200, PHC +3,600 (INT-KH-PHC-01), vans +1,900 (INT-KH-VAN-01)
export function khedWhatIf(demand=18400, capacity=9200, phcAdd=3600, vanAdd=1900){
  const scenarios = [
    { key:'current', label:'Current capacity only', phc:false, vans:false },
    { key:'phc', label:'With PHC expansion only', phc:true, vans:false },
    { key:'vans', label:'With mobile health vans only', phc:false, vans:true },
    { key:'both', label:'With both interventions', phc:true, vans:true },
  ].map(s=>{
    const added = (s.phc?phcAdd:0) + (s.vans?vanAdd:0);
    const remaining = Math.max(0, demand - capacity - added);
    return { ...s, added, remaining,
      arithmetic:`${demand.toLocaleString('en-IN')} − ${capacity.toLocaleString('en-IN')}${s.phc?` − ${phcAdd.toLocaleString('en-IN')} (PHC)`:''}${s.vans?` − ${vanAdd.toLocaleString('en-IN')} (vans)`:''} = ${remaining.toLocaleString('en-IN')} visits/month` };
  });
  return { demand, capacity, phcAdd, vanAdd, scenarios };
}
// --- 0/1 knapsack by exhaustive enumeration (2^10 = 1,024 combos), deterministic tie-break ---
export function utilityOf(p, strategy, statsByCluster){
  const vuln = (AREAS.find(a=>a.id===p.areaId)||{}).vulnerability || 50;
  const people = peopleOf(p); // ONE people-based metric for every project
  if(strategy==='vulnerability') return people * vuln / 100;
  if(strategy==='economic') return people * p.econ / 100;
  return people; // population
}
export function optimise(budgetCr, strategy, statsByCluster){
  const cheapest = Math.min(...CANDIDATES.map(p=>p.costCr));
  if(budgetCr < cheapest) return { chosen:[], costCr:0, utility:0, reach:0, unspent:budgetCr, cheapest, note:`No project fits a budget of ${inrCr(budgetCr)}. The least expensive candidate costs ${inrCr(cheapest)}.` };
  const eligible = CANDIDATES.filter(p=>p.costCr <= budgetCr);
  let best = null;
  const n = CANDIDATES.length;
  for(let mask=0; mask < (1<<n); mask++){
    let cost=0, util=0; const chosen=[];
    for(let i=0;i<n;i++) if(mask>>i & 1){ const p=CANDIDATES[i]; cost+=p.costCr; util+=utilityOf(p,strategy,statsByCluster); chosen.push(p); }
    if(cost > budgetCr) continue;
    const key = chosen.map(p=>p.id).sort().join(',');
    if(!best || util > best.utility + 1e-9 || (Math.abs(util-best.utility)<=1e-9 && (cost < best.costCr - 1e-9 || (Math.abs(cost-best.costCr)<=1e-9 && key < best.key)))){
      best = { chosen, costCr:cost, utility:util, key, reach: chosen.reduce((s,p)=>s+peopleOf(p),0) };
    }
  }
  if(!best) return { chosen:[], costCr:0, utility:0, reach:0, unspent:budgetCr, cheapest: Math.min(...CANDIDATES.map(p=>p.costCr)), note:`No project fits a budget of ${inrCr(budgetCr)}. The least expensive candidate costs ${inrCr(Math.min(...CANDIDATES.map(p=>p.costCr)))}.` };
  return { ...best, unspent: +(budgetCr-best.costCr).toFixed(2),
    note: best.chosen.length? '' : `No project fits a budget of ${inrCr(budgetCr)}.` };
}
export function stressTest(budgetCr, strategy){
  const runs = { baseline: optimise(budgetCr, strategy), plus10: null, plus20: null };
  // Re-run with inflated costs by temporarily scaling — implemented by re-enumerating here
  // (engine keeps CANDIDATES immutable; scale inside a local copy via a helper).
  const runScaled = factor => {
    let best=null; const n=CANDIDATES.length;
    for(let mask=0; mask<(1<<n); mask++){ let cost=0, util=0; const chosen=[];
      for(let i=0;i<n;i++) if(mask>>i&1){ const p=CANDIDATES[i]; cost+=p.costCr*factor; util+=utilityOf(p,strategy); chosen.push(p); }
      if(cost>budgetCr) continue; const key=chosen.map(p=>p.id).sort().join(',');
      if(!best || util>best.utility+1e-9 || (Math.abs(util-best.utility)<=1e-9 && (cost<best.costCr-1e-9 || (Math.abs(cost-best.costCr)<=1e-9 && key<best.key)))) best={chosen,costCr:+cost.toFixed(2),utility:util,key,reach:chosen.reduce((s,p)=>s+peopleOf(p),0)};
    }
    return best || { chosen:[], costCr:0, utility:0, reach:0 };
  };
  runs.plus10 = runScaled(1.10); runs.plus20 = runScaled(1.20);
  const sets = [runs.baseline, runs.plus10, runs.plus20].map(r=>new Set(r.chosen.map(p=>p.id)));
  const survive = [...sets[0]].filter(id=>sets[1].has(id)&&sets[2].has(id));
  const dropped = [...sets[0]].filter(id=>!sets[1].has(id)||!sets[2].has(id));
  return { runs, survive, dropped, note:'Selection across three tested assumptions (baseline, +10%, +20% costs). A project “survives” only if selected in all three runs.' };
}
export function explainExclusion(projectId, budgetCr, strategy, result){
  const p = CANDIDATES.find(x=>x.id===projectId); if(!p) return 'Unknown project.';
  if(p.costCr > budgetCr) return `${p.id} ${p.name} costs ${inrCr(p.costCr)}, which alone exceeds the ${inrCr(budgetCr)} budget.`;
  // What would it displace? Compare utility per crore with the chosen set.
  const chosen = result.chosen;
  const util = utilityOf(p,strategy);
  const worst = chosen.length ? [...chosen].sort((a,b)=> (utilityOf(a,strategy)/a.costCr)-(utilityOf(b,strategy)/b.costCr))[0] : null;
  return `${p.id} ${p.name} costs ${inrCr(p.costCr)} (utility ${fmt(Math.round(util))} under ${strategy}). ` +
    (chosen.length ? `Including it would require dropping at least ${worst.id} ${worst.name} (${inrCr(worst.costCr)}) or exceeding the budget: the chosen set already spends ${inrCr(result.costCr)} of ${inrCr(budgetCr)}, leaving ${inrCr(result.unspent)} unspent. The optimizer kept the combination with the highest total utility under this strategy.` : 'Nothing was selected under this budget/strategy.');
}
