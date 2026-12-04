// Bharat InfraPulse — reproducible synthetic seed data (Pune district, demo dataset).
// No real citizen data. Every figure on screen is derived from the records below.
// Deterministic: no Math.random, no Date.now() in the seed.
export const AREAS = [
  { id:'KH', name:'Khed', x:330, y:150, pop:412000, vulnerability:72, elderlyPct:11.2, households:98600, note:'Rural taluka north of Pune city; long travel to district hospital.' },
  { id:'MV', name:'Maval', x:210, y:260, pop:385000, vulnerability:58, elderlyPct:9.4, households:92400, note:'Hill / industrial corridor; bus-dependent student travel.' },
  { id:'MU', name:'Mulshi', x:180, y:420, pop:298000, vulnerability:76, elderlyPct:10.1, households:71400, note:'Reservoir-adjacent villages; piped-water coverage is uneven.' },
  { id:'HV', name:'Haveli', x:520, y:330, pop:685000, vulnerability:49, elderlyPct:8.2, households:164400, note:'Peri-urban belt around Pune city; school seats lag housing growth.' },
  { id:'JN', name:'Junnar', x:560, y:110, pop:398000, vulnerability:88, elderlyPct:13.6, households:95500, note:'Remote northern taluka; highest vulnerability in the pilot, low digital reporting.' },
  { id:'BA', name:'Baramati', x:640, y:470, pop:429000, vulnerability:55, elderlyPct:9.8, households:102900, note:'Agricultural taluka; water treatment capacity lags demand.' },
];
export const SECTORS = ['Healthcare','Water','Transport','Education'];
// Service unit per sector — demand and capacity MUST share this basis.
export const SERVICE_UNITS = {
  Healthcare:'estimated healthcare visits needed per month vs visits available per month',
  Water:'households with adequate daily water supply vs households needing it',
  Transport:'bus trips needed per day vs bus trips available per day',
  Education:'school seats needed vs school seats available',
};
// Clusters: one flagship per area + two secondary. gap inputs are explicit raw values.
export const CLUSTERS = [
  { id:'CL-KH-HC-01', areaId:'KH', sector:'Healthcare', title:'Healthcare access — travel to a facility', issueTag:'healthcare-access', affectedPop:42800, econ:68, urgency:82,
    demand:18400, capacity:9200, plannedAdd:3600, plannedProjectId:'PRJ-KH-01', demandUnit:'visits/month',
    history:[0,1,1,1,1,1,1,1,1,1,1,2], // distinct incidents first reported, Dec 2025 – Nov 2026; sums to 12
    evidence:['INV-KH-HC-01','DEM-KH','PRJ-KH-01'], missing:'No travel-time survey for Khed villages; travel time is NOT estimated from reports.',
    bias:'Reporting is concentrated in villages with mobile coverage; remote hamlets are likely under-counted.' },
  { id:'CL-MV-TR-01', areaId:'MV', sector:'Transport', title:'Bus frequency — students and workers', issueTag:'bus-frequency', affectedPop:51400, econ:84, urgency:64,
    demand:12400, capacity:6800, plannedAdd:1400, plannedProjectId:'PRJ-MV-01', demandUnit:'bus trips/day',
    history:[1,0,1,1,0,1,1,1,0,1,1,1], evidence:['INV-MV-TR-01','DEM-MV','PRJ-MV-01'], missing:'No PMPML timetable audit in the seed; frequency is from reports + inventory only.',
    bias:'Student reports dominate; shift-worker travel after 18:00 is under-reported.' },
  { id:'CL-MU-WA-01', areaId:'MU', sector:'Water', title:'Piped water — inadequate daily supply', issueTag:'water-supply', affectedPop:38600, econ:70, urgency:71,
    demand:21400, capacity:11800, plannedAdd:2800, plannedProjectId:'PRJ-MU-01', demandUnit:'households',
    history:[0,1,0,1,1,1,0,1,1,0,1,1], evidence:['INV-MU-WA-01','DEM-MU','PRJ-MU-01'], missing:'No water-quality test results in the seed.',
    bias:'Reports cluster in summer months; winter shortfall may be under-stated.' },
  { id:'CL-HV-ED-01', areaId:'HV', sector:'Education', title:'School seats — peri-urban growth', issueTag:'school-seats', affectedPop:27400, econ:74, urgency:58,
    demand:18200, capacity:12400, plannedAdd:1800, plannedProjectId:'PRJ-HV-01', demandUnit:'school seats',
    history:[0,0,1,1,0,1,1,0,1,1,1,0], evidence:['INV-HV-ED-01','DEM-HV','PRJ-HV-01'], missing:'No classroom-size / teacher-ratio data in the seed.',
    bias:'Reports come mainly from parents near new housing societies.' },
  { id:'CL-JN-HC-01', areaId:'JN', sector:'Healthcare', title:'Healthcare access — remote taluka', issueTag:'healthcare-access', affectedPop:35200, econ:62, urgency:78,
    demand:12600, capacity:4100, plannedAdd:900, plannedProjectId:'PRJ-JN-01', demandUnit:'visits/month',
    history:[0,0,1,0,1,0,1,0,1,0,0,1], evidence:['INV-JN-HC-01','DEM-JN','PRJ-JN-01'], missing:'No facility staffing roster in the seed; capacity is visits/month from inventory only.',
    bias:'FLAG — low digital connectivity: only 6 raw reports, yet inventory shows the largest service gap. Do not rank by complaint count alone.' },
  { id:'CL-BA-WA-01', areaId:'BA', sector:'Water', title:'Water treatment — supply shortfall', issueTag:'water-supply', affectedPop:31900, econ:66, urgency:52,
    demand:19800, capacity:12900, plannedAdd:2100, plannedProjectId:'PRJ-BA-01', demandUnit:'households',
    history:[0,1,0,0,1,1,0,1,0,1,0,1], evidence:['INV-BA-WA-01','DEM-BA','PRJ-BA-01'], missing:'No seasonal (summer peak) demand split in the seed.',
    bias:'Farmer reports dominate; household supply complaints are fewer.' },
  { id:'CL-KH-WA-01', areaId:'KH', sector:'Water', title:'Water supply — Khed villages', issueTag:'water-supply', affectedPop:19800, econ:58, urgency:55,
    demand:14200, capacity:9800, plannedAdd:1200, plannedProjectId:null, demandUnit:'households',
    history:[0,0,1,0,0,1,0,1,0,0,1,0], evidence:['INV-KH-WA-01','DEM-KH'], missing:'No planned project linked to this cluster.',
    bias:'Small cluster; kept for completeness, not a flagship.' },
  { id:'CL-MV-HC-01', areaId:'MV', sector:'Healthcare', title:'Primary care — Maval', issueTag:'healthcare-access', affectedPop:12400, econ:54, urgency:48,
    demand:8600, capacity:5900, plannedAdd:600, plannedProjectId:null, demandUnit:'visits/month',
    history:[0,0,0,1,0,0,1,0,0,1,0,0], evidence:['INV-MV-HC-01','DEM-MV'], missing:'No planned project linked to this cluster.',
    bias:'Small cluster; kept for completeness, not a flagship.' },
];
export const INVENTORY = [
  { id:'INV-KH-HC-01', clusterId:'CL-KH-HC-01', label:'Khed health inventory', detail:'2 PHCs + 1 rural hospital; 9,200 visits/month available against 18,400 needed. Nearest district hospital is a long bus journey for most villages (travel time not measured — see missing evidence).' },
  { id:'INV-MV-TR-01', clusterId:'CL-MV-TR-01', label:'Maval bus inventory', detail:'6,800 bus trips/day available against 12,400 needed; evening service after 18:00 is sparse.' },
  { id:'INV-MU-WA-01', clusterId:'CL-MU-WA-01', label:'Mulshi water inventory', detail:'11,800 households with adequate daily supply against 21,400 needing it.' },
  { id:'INV-HV-ED-01', clusterId:'CL-HV-ED-01', label:'Haveli school inventory', detail:'12,400 school seats available against 18,200 needed in the peri-urban belt.' },
  { id:'INV-JN-HC-01', clusterId:'CL-JN-HC-01', label:'Junnar health inventory', detail:'1 rural hospital + 2 PHCs; 4,100 visits/month available against 12,600 needed — the largest percentage shortfall in the pilot (67.5%).' },
  { id:'INV-BA-WA-01', clusterId:'CL-BA-WA-01', label:'Baramati water inventory', detail:'12,900 households adequately supplied against 19,800 needing supply.' },
  { id:'INV-KH-WA-01', clusterId:'CL-KH-WA-01', label:'Khed water inventory', detail:'9,800 households adequately supplied against 14,200 needing supply.' },
  { id:'INV-MV-HC-01', clusterId:'CL-MV-HC-01', label:'Maval health inventory', detail:'5,900 visits/month available against 8,600 needed.' },
];
export const PROJECTS = [
  { id:'PRJ-KH-01', clusterId:'CL-KH-HC-01', name:'Khed PHC expansion (planned)', status:'Planned', costCr:95, interventionId:'INT-KH-PHC-01', detail:'Adds 3,600 visits/month. Addresses only part of the 9,200 visits/month shortfall — residual gap 5,600 visits/month remains. Same intervention as candidate P01 (INT-KH-PHC-01); capacity is counted once. Planned, not funded.' },
  { id:'PRJ-MV-01', clusterId:'CL-MV-TR-01', name:'Maval bus augmentation (planned)', status:'Planned', costCr:48, detail:'Adds 1,400 bus trips/day; residual gap 4,200 trips/day.' },
  { id:'PRJ-MU-01', clusterId:'CL-MU-WA-01', name:'Mulshi pipeline Phase 1 (planned)', status:'Planned', costCr:72, detail:'Adds supply for 2,800 households; residual gap 6,800 households.' },
  { id:'PRJ-HV-01', clusterId:'CL-HV-ED-01', name:'Haveli classroom block (planned)', status:'Planned', costCr:54, detail:'Adds 1,800 school seats; residual gap 4,000 seats.' },
  { id:'PRJ-JN-01', clusterId:'CL-JN-HC-01', name:'Junnar mobile clinic (planned)', status:'Planned', costCr:18, detail:'Adds 900 visits/month; residual gap 7,600 visits/month.' },
  { id:'PRJ-BA-01', clusterId:'CL-BA-WA-01', name:'Baramati treatment upgrade (planned)', status:'Planned', costCr:61, detail:'Adds supply for 2,100 households; residual gap 4,800 households.' },
];
// Household → people conversion (illustrative assumption, applied ONLY where a
// project is measured in households gaining service). 4.2 people per household.
// The old P04 record claimed 52,000 people for 6,400 households — that implied
// 8.1 people/household and could not be supported by the records, so it was
// corrected to 6,400 × 4.2 = 26,880 people. Same correction for P06
// (4,600 households → 19,320 people, was 31,900).
export const HOUSEHOLD_SIZE = 4.2;
// Candidate investments for the Investment Lab (0/1 knapsack).
// peopleReached is the ONE metric the Population Reach strategy optimises.
// householdsServed is stored separately (null where the project is not
// measured in households) and is never added to peopleReached.
export const CANDIDATES = [
  { id:'P01', clusterId:'CL-KH-HC-01', name:'Khed PHC expansion', areaId:'KH', sector:'Healthcare', costCr:95, peopleReached:42800, householdsServed:null, reach:42800, econ:68, interventionId:'INT-KH-PHC-01', note:'Adds 3,600 visits/month; residual gap 5,600 remains.' },
  { id:'P02', clusterId:'CL-JN-HC-01', name:'Junnar new PHC', areaId:'JN', sector:'Healthcare', costCr:110, peopleReached:35200, householdsServed:null, reach:35200, econ:62, note:'Adds 4,800 visits/month in the most vulnerable taluka.' },
  { id:'P03', clusterId:'CL-MV-TR-01', name:'Maval bus corridor', areaId:'MV', sector:'Transport', costCr:85, peopleReached:51400, householdsServed:null, reach:51400, econ:84, note:'Adds 2,600 bus trips/day, incl. evening service.' },
  { id:'P04', clusterId:'CL-MU-WA-01', name:'Mulshi piped-water scheme', areaId:'MU', sector:'Water', costCr:120, peopleReached:26880, householdsServed:6400, reach:26880, econ:92, note:'Supply for 6,400 households; 6,400 × 4.2 people/household = 26,880 people reached. Unlocks farm + tourism activity.' },
  { id:'P05', clusterId:'CL-HV-ED-01', name:'Haveli school expansion', areaId:'HV', sector:'Education', costCr:65, peopleReached:27400, householdsServed:null, reach:27400, econ:74, note:'Adds 3,200 school seats.' },
  { id:'P06', clusterId:'CL-BA-WA-01', name:'Baramati water treatment', areaId:'BA', sector:'Water', costCr:75, peopleReached:19320, householdsServed:4600, reach:19320, econ:80, note:'Supply for 4,600 households; 4,600 × 4.2 people/household = 19,320 people reached. Supports agro-processing.' },
  { id:'P07', clusterId:'CL-KH-HC-01', name:'Khed mobile health vans (×2)', areaId:'KH', sector:'Healthcare', costCr:38, peopleReached:18400, householdsServed:null, reach:18400, econ:55, interventionId:'INT-KH-VAN-01', note:'Adds 1,900 visits/month, village-doorstep.' },
  { id:'P08', clusterId:'CL-JN-HC-01', name:'Junnar community health workers', areaId:'JN', sector:'Healthcare', costCr:48, peopleReached:22100, householdsServed:null, reach:22100, econ:58, note:'Triage + referral; does not add facility visits.' },
  { id:'P09', clusterId:'CL-MV-TR-01', name:'Maval feeder roads', areaId:'MV', sector:'Transport', costCr:92, peopleReached:44800, householdsServed:null, reach:44800, econ:79, note:'All-weather access to bus stops and PHC.' },
  { id:'P10', clusterId:'CL-MU-WA-01', name:'Mulshi school transport', areaId:'MU', sector:'Transport', costCr:42, peopleReached:16800, householdsServed:null, reach:16800, econ:63, note:'Safe transport for 16,800 students in scattered villages.' },
];
// Interventions: one ID per real intervention, linking the planned-project
// record and the candidate-investment record so capacity is counted once.
export const INTERVENTIONS = [
  { id:'INT-KH-PHC-01', name:'Khed PHC expansion', clusterId:'CL-KH-HC-01', plannedProjectId:'PRJ-KH-01', candidateId:'P01', capacityAdd:3600, capacityUnit:'visits/month', costCr:95,
    funding:'Planned — NOT yet funded. It is a plan on paper, not a commitment. If the examiner selects it in the Investment Lab (P01) it consumes ₹95 crore of the simulated budget; in the manual what-if it is a scenario assumption, not a spend.' },
  { id:'INT-KH-VAN-01', name:'Khed mobile health vans (×2)', clusterId:'CL-KH-HC-01', plannedProjectId:null, candidateId:'P07', capacityAdd:1900, capacityUnit:'visits/month', costCr:38,
    funding:'Proposed — no planned-project record. If selected in the Investment Lab (P07) it consumes ₹38 crore of the simulated budget.' },
];
// --- Reports: generated deterministically from incident definitions ---
// Each incident: {cluster, nReports, firstMonth (0=Dec 2025), texts[] rotated}
// Report counts per cluster: KH-HC 18/12, MV-TR 12/9, MU-WA 10/8, HV-ED 8/7, JN-HC 6/5, BA-WA 7/6, KH-WA 5/4, MV-HC 4/3 = 70 reports, 54 distinct incidents.
const INCIDENT_PLAN = [
  ['CL-KH-HC-01',12,18],['CL-MV-TR-01',9,12],['CL-MU-WA-01',8,10],['CL-HV-ED-01',7,8],
  ['CL-JN-HC-01',5,6],['CL-BA-WA-01',6,7],['CL-KH-WA-01',4,5],['CL-MV-HC-01',3,4],
];
const TEXTS = {
  'healthcare-access':['It takes a very long time to reach the hospital from our village.','Hospital is far; we have to wait for a bus that rarely comes.','आमच्या गावातून हॉस्पिटलला जायला खूप वेळ लागतो.','मेरे गाँव से अस्पताल जाने में बहुत समय लगता है।','Elderly patients cannot travel so far for a check-up.'],
  'bus-frequency':['Bus comes only twice a day and students struggle to reach college.','No bus after 6 pm, so workers cannot return home.','बस दिवसातून फक्त दोन वेळा येते.','शाम को बस नहीं मिलती, कॉलेज से लौटना मुश्किल है।'],
  'water-supply':['We get water only on alternate days, and it is not enough.','पाणी दोन दिवसांतून एकदा येते.','गाँव में पानी की आपूर्ति बहुत कम है।','Tanker water is costly; piped supply is unreliable.'],
  'school-seats':['No school seat nearby; children travel to another area.','शाळेत जागा नाही, मुलांना दूर जावे लागते.','Admission was refused — the school is full.'],
};
const MONTHS = ['2025-12','2026-01','2026-02','2026-03','2026-04','2026-05','2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'];
function buildReports(){
  const reports=[]; let r=0;
  for(const [clusterId, nInc, nRep] of INCIDENT_PLAN){
    const cl = CLUSTERS.find(c=>c.id===clusterId);
    const texts = TEXTS[cl.issueTag];
    // distribute first-report months to match the cluster history array (distinct per month)
    const firstMonths=[]; cl.history.forEach((n,mi)=>{ for(let i=0;i<n;i++) firstMonths.push(mi); });
    for(let inc=0; inc<nInc; inc++){
      const incId = `INC-${clusterId.slice(3,5)}${clusterId.slice(6,8)}-${String(inc+1).padStart(2,'0')}`;
      // reports per incident: first incidents get the extra (duplicate) reports
      const extra = inc < (nRep-nInc) ? 1 : 0;
      const count = 1+extra;
      for(let k=0;k<count;k++){
        r++;
        const lang = texts[(inc+k)%texts.length].match(/[\u0900-\u097F]/) ? (texts[(inc+k)%texts.length].includes('गाँव')||texts[(inc+k)%texts.length].includes('मेरे')||texts[(inc+k)%texts.length].includes('शाम')||texts[(inc+k)%texts.length].includes('पानी') ? 'Hindi':'Marathi') : 'English';
        const monthIdx = k===0 ? firstMonths[inc] : Math.min(11, firstMonths[inc]+1);
        reports.push({ id:`RPT-${String(r).padStart(4,'0')}`, incidentId:incId, clusterId, areaId:cl.areaId, sector:cl.sector,
          text:texts[(inc+k)%texts.length], language:lang, date:MONTHS[monthIdx]+'-'+String(3+((r*7)%24)).padStart(2,'0'),
          source: k===0?'Citizen intake':'Citizen intake (repeat of same incident)', urgencyMentioned: /long time|खूप वेळ|बहुत समय|only twice|दोन वेळा|not enough/i.test(texts[(inc+k)%texts.length]) ? 'frequency / delay mentioned' : 'not stated' });
      }
    }
  }
  return reports;
}
export const REPORTS = buildReports();
export const MONTH_LABELS = ['Dec 25','Jan 26','Feb 26','Mar 26','Apr 26','May 26','Jun 26','Jul 26','Aug 26','Sep 26','Oct 26','Nov 26'];
export const WEIGHTS = { demand:.30, population:.20, gap:.15, vulnerability:.15, economic:.10, urgency:.10 };
