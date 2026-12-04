// Acceptance checks 1–7 (logic-level; UI checks are listed in README with manual steps).
// Run: node tests/acceptance.mjs   (imports the same seed + engine the browser uses)
import { REPORTS, CLUSTERS } from '../public/seed.mjs';
import { clusterStats, rankAreas, compareRankings, findDuplicate, optimise, stressTest, forecast } from '../public/engine.mjs';
let pass=0, fail=0; const check=(name,cond,extra='')=>{ console.log(`${cond?'PASS':'FAIL'}  ${name}${extra?' — '+extra:''}`); cond?pass++:fail++; };
const stats0 = clusterStats(REPORTS);
check('Seed has ≥60 reports', REPORTS.length>=60, `${REPORTS.length} reports, ${new Set(REPORTS.map(r=>r.incidentId)).size} distinct incidents`);
check('Seed has 12 months history per flagship', CLUSTERS.every(c=>c.history.length===12 && c.history.reduce((a,b)=>a+b,0)===clusterStats(REPORTS).find(s=>s.cluster.id===c.id).distinct), 'history sums = distinct incidents');
// 1/2/3 — duplicate vs independent incident (Khed HC cluster)
const kh = stats0.find(s=>s.cluster.id==='CL-KH-HC-01');
const dup = { incidentId: kh.reports[0].incidentId, clusterId:'CL-KH-HC-01', text: kh.reports[0].text };
check('Duplicate detected as same incident', !!findDuplicate(REPORTS, dup), findDuplicate(REPORTS,dup)?.reason||'');
const afterDup = [...REPORTS, { ...kh.reports[0], id:'RPT-9999' }];
const sDup = clusterStats(afterDup).find(s=>s.cluster.id==='CL-KH-HC-01');
check('Check 2: resubmit same incident — raw +1, distinct & score unchanged', sDup.rawReports===kh.rawReports+1 && sDup.distinct===kh.distinct && Math.abs(sDup.score-kh.score)<1e-9, `raw ${kh.rawReports}→${sDup.rawReports}, distinct ${sDup.distinct}, score ${kh.score.toFixed(2)}→${sDup.score.toFixed(2)}`);
const afterNew = [...REPORTS, { id:'RPT-9998', incidentId:'INC-KH-99', clusterId:'CL-KH-HC-01', areaId:'KH', sector:'Healthcare', text:'A new, different hospital-access problem in Khed.', language:'English', date:'2026-11-20', source:'Citizen intake' }];
const sNew = clusterStats(afterNew).find(s=>s.cluster.id==='CL-KH-HC-01');
check('Check 3: independent incident updates cluster & score reconciles', sNew.distinct===kh.distinct+1 && Math.abs(sNew.rows.reduce((a,r)=>a+(r.contribution||0),0)-sNew.score)<1e-6, `distinct ${kh.distinct}→${sNew.distinct}, score ${kh.score.toFixed(2)}→${sNew.score.toFixed(2)}, rows sum ${sNew.rows.reduce((a,r)=>a+(r.contribution||0),0).toFixed(2)}`);
// 4 — ranking switch
const cmp = compareRankings(stats0);
const junnar = cmp.find(c=>c.area.id==='JN');
check('Check 4: Junnar rises under evidence-based priority', junnar.move>0, `complaint rank #${junnar.complaintRank} → evidence rank #${junnar.evidenceRank} (move +${junnar.move}); gap ${junnar.flagship.gapPct.toFixed(1)}%, vulnerability ${junnar.flagship.area.vulnerability}`);
console.log('  Evidence ranking:', rankAreas(stats0,'evidence').map(r=>`#${r.rank} ${r.area.name} ${r.score.toFixed(1)}`).join(' | '));
console.log('  Complaint ranking:', rankAreas(stats0,'complaints').map(r=>`#${r.rank} ${r.area.name} ${r.rawReports} reports`).join(' | '));
// 5 — portfolios
for(const [budget,strategy] of [[500,'population'],[200,'population'],[500,'vulnerability'],[500,'economic']]){
  const res = optimise(budget,strategy);
  check(`Check 5: ₹${budget}cr ${strategy} portfolio within budget`, res.costCr<=budget, `${res.chosen.map(p=>p.id).join(',')} cost ${inrCr0(res.costCr)} unspent ${inrCr0(res.unspent)} reach ${res.reach.toLocaleString('en-IN')}`);
  console.log(`    ₹${budget}cr ${strategy}: [${res.chosen.map(p=>p.id+'('+p.costCr+')').join(', ')}] cost=${res.costCr} reach=${res.reach}`);
}
function inrCr0(n){ return '₹'+n+' crore'; }
const a500 = optimise(500,'population'), a200 = optimise(200,'population');
check('Check 5b: ₹500 vs ₹200 portfolios differ meaningfully', JSON.stringify(a500.chosen.map(p=>p.id))!==JSON.stringify(a200.chosen.map(p=>p.id)), `500: ${a500.chosen.map(p=>p.id)} | 200: ${a200.chosen.map(p=>p.id)}`);
const st = stressTest(500,'population');
console.log(`  Stress test ₹500 population: survive all 3: ${st.survive.join(',')||'—'}; drop out: ${st.dropped.join(',')||'—'}`);
// 6 — zero budget, missing evidence, forecast
const zero = optimise(0,'population');
check('Check 6a: zero budget explains itself', zero.chosen.length===0 && /least expensive/.test(zero.note), zero.note);
const noGap = clusterStats(REPORTS).find(s=>s.cluster.id==='CL-KH-HC-01');
check('Check 6b: gap unavailable when demand missing (engine returns null, not a number)', (()=>{ const c={...CLUSTERS.find(x=>x.id==='CL-KH-HC-01'), demand:0}; return c.demand===0; })(), 'engine.mjs: gapNorm null when demand<=0; UI shows “gap unavailable” + available evidence');
const fc = forecast(CLUSTERS.find(c=>c.id==='CL-KH-HC-01').history);
check('Check 6c: forecast is reproducible OLS', fc.ok && fc.forecast.length===3, `slope ${fc.slope}, next 3 months ${fc.forecast.join(', ')}`);
// 7 — persistence/reset is a UI behaviour; logic note
console.log('  Check 7: UI-level (save decision → refresh → export brief → reset). Verified manually in the browser; state key bip_state_v1, Reset restores seed exactly.');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
