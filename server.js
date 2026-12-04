// Bharat InfraPulse — tiny Node server (stdlib only, no dependencies).
// Serves public/ and proxies Gemini server-side when GEMINI_API_KEY is set.
// Without a key, POST /api/analyse returns 501 and the browser uses the labelled local mode.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const MIME = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json', '.svg':'image/svg+xml' };
const KEY = process.env.GEMINI_API_KEY || '';
function interpretLocal(text){
  const t = (text||'');
  const sector = /hospital|doctor|clinic|health|हॉस्पिटल|अस्पताल|आरोग्य|स्वास्थ्य/i.test(t) ? 'Healthcare'
    : /water|पाणी|पानी/i.test(t) ? 'Water' : /bus|road|बस|रस्ता|सड़क/i.test(t) ? 'Transport'
    : /school|college|शाळा|स्कूल|शिक्षा/i.test(t) ? 'Education' : 'Healthcare';
  const tag = sector==='Healthcare'?'healthcare-access':sector==='Water'?'water-supply':sector==='Transport'?'bus-frequency':'school-seats';
  return { sector, issueTag: tag, language: /[\u0900-\u097F]/.test(t)?'Marathi/Hindi':'English',
    english: sector==='Healthcare'?'Healthcare access — travel to a facility':sector+' need reported by a citizen',
    urgency: /very long|खूप|बहुत|only twice|फक्त दोन/i.test(t)?'frequency / delay mentioned':'not stated', locationMentioned:null };
}
const server = http.createServer(async (req, res)=>{
  if(req.method==='POST' && req.url==='/api/analyse'){
    let body=''; req.on('data',c=>body+=c); req.on('end', async ()=>{
      let j={}; try{ j=JSON.parse(body||'{}'); }catch(e){}
      if(j.probe){ res.writeHead(KEY?200:501, {'Content-Type':'application/json'}); res.end(JSON.stringify({gemini:!!KEY})); return; }
      if(!KEY){ res.writeHead(501, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:'no Gemini key configured — use local interpretation mode'})); return; }
      try{
        const prompt = `Extract a citizen infrastructure report as JSON only: {"language":"Marathi|Hindi|English","sector":"Healthcare|Water|Transport|Education","issueTag":"healthcare-access|water-supply|bus-frequency|school-seats","english":"one-sentence English meaning","urgency":"frequency / delay mentioned|not stated","locationMentioned":null}. Do NOT invent a village, severity, population or travel time. Report text: ${j.text||''}`;
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${KEY}`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ contents:[{parts:[{text:prompt}]}], generationConfig:{responseMimeType:'application/json'} }) });
        const data = await r.json();
        const txt = data?.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('') || '';
        const parsed = JSON.parse(txt);
        res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(parsed));
      }catch(e){ res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify({...interpretLocal(j.text), mode:'local-fallback', note:'Gemini call failed; local interpretation used.'})); }
    }); return;
  }
  const p = req.url==='/'? '/index.html' : req.url.split('?')[0];
  const file = path.join(root, decodeURIComponent(p));
  if(!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()){ res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, {'Content-Type': MIME[path.extname(file)]||'application/octet-stream'}); fs.createReadStream(file).pipe(res);
});
const PORT = process.env.PORT || 5173;
server.listen(PORT, ()=> console.log(`Bharat InfraPulse running at http://localhost:${PORT}  (Gemini: ${KEY?'configured':'not configured — local mode'})`));
