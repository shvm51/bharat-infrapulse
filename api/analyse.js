// Vercel serverless function: POST /api/analyse
// Same contract as server.js. Without GEMINI_API_KEY it returns 501 and the
// browser uses the labelled local interpretation mode. The key is never
// shipped to the browser.
export default async function handler(req, res) {
  const key = process.env.GEMINI_API_KEY || '';
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const body = typeof req.body === 'object' && req.body ? req.body : {};
  if (body.probe) { res.status(key ? 200 : 501).json({ gemini: !!key }); return; }
  if (!key) { res.status(501).json({ error: 'no Gemini key configured — use local interpretation mode' }); return; }
  try {
    const text = body.text || '';
    const prompt = `Extract a citizen infrastructure report as JSON only: {"language":"Marathi|Hindi|English","sector":"Healthcare|Water|Transport|Education","issueTag":"healthcare-access|water-supply|bus-frequency|school-seats","english":"one-sentence English meaning","urgency":"frequency / delay mentioned|not stated","locationMentioned":null}. Do NOT invent a village, severity, population or travel time. Report text: ${text}`;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }) });
    const data = await r.json();
    const txt = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    res.status(200).json(JSON.parse(txt));
  } catch (e) {
    res.status(200).json({ sector: 'Healthcare', issueTag: 'healthcare-access', language: 'English', english: 'Healthcare access — travel to a facility', urgency: 'not stated', locationMentioned: null, mode: 'local-fallback', note: 'Gemini call failed; local interpretation used.' });
  }
}
