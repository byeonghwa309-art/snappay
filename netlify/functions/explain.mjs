// Snap Lyrics: 가사 해설을 제미나이에게 받아 오는 서버 기능
// 키는 Netlify 환경 변수에만 둔다 (OPENAI_API_KEY 또는 GEMINI_API_KEY). 화면 코드에는 절대 넣지 않는다.
// 둘 다 있으면 OpenAI(GPT)를 먼저 쓴다.
const MODELS = (process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : [])
  .concat(['gemini-2.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-2.5-flash']);

const GPT_MODELS = (process.env.OPENAI_MODEL ? [process.env.OPENAI_MODEL] : []).concat(['gpt-6-luna', 'gpt-6.1-terra']);

const RULES = `너는 한국 학생에게 영어 찬양·팝송 가사를 가르치는 선생님이다.
받은 가사 줄마다 해설을 만들어 JSON 배열 하나로만 답하라. 줄 수와 순서는 받은 그대로.
각 항목 형식: {"en":"원문 한 줄","words":[["낱말","한글 발음","뜻"]],"chunks":[["끊어 읽는 덩어리","그 뜻"]],"form":"문장 형식 짧게 (예: 3형식 · 감탄문)","grammar":["쉬운 문법 설명"],"literal":"직역","natural":"자연스러운 의역","pron":"전체 문장 한글 발음 (연음 반영)","tip":"발음 요령 한 줄"}
규칙: 뜻은 이 노래 문맥에 맞게. 설명은 초보자도 아는 쉬운 한국어 존댓말. 한글 발음은 실제 소리에 가깝게. grammar는 1~3개.`;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export default async (req) => {
  if (req.method === 'GET') return json(200, { ready: !!(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY) });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const key = process.env.GEMINI_API_KEY, okey = process.env.OPENAI_API_KEY;
  if (!key && !okey) return json(503, { error: 'no_key' });
  let lines;
  try { lines = (await req.json()).lines; } catch { return json(400, { error: 'bad_json' }); }
  if (!Array.isArray(lines) || !lines.length) return json(400, { error: 'no_lines' });
  // 남이 마구 쓰지 못하게 한 번에 보낼 수 있는 양을 줄인다
  lines = lines.slice(0, 40).map(l => String(l).replace(/[^\x20-\x7E’‘]/g, '').slice(0, 140)).filter(l => /[A-Za-z]/.test(l));
  if (!lines.length) return json(400, { error: 'no_lines' });
  const body = {
    systemInstruction: { parts: [{ text: RULES }] },
    contents: [{ role: 'user', parts: [{ text: lines.map((l, i) => `${i + 1}. ${l}`).join('\n') }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.3 }
  };
  let last = '';
  const prompt = lines.map((l, i) => `${i + 1}. ${l}`).join('\n');
  if (okey) {
    for (const model of GPT_MODELS) {
      const r = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + okey },
        body: JSON.stringify({ model, response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: RULES + '\n답은 {"lines":[...]} 모양의 JSON 객체로.' }, { role: 'user', content: prompt }] })
      });
      if (r.status === 404 || r.status === 400) { last = 'gpt_' + r.status; continue; }
      if (r.status === 429) return json(429, { error: 'quota' });
      if (r.status === 401) return json(503, { error: 'bad_key' });
      if (!r.ok) { last = 'gpt_' + r.status; continue; }
      const d = await r.json();
      try {
        const o = JSON.parse(d?.choices?.[0]?.message?.content || '');
        const arr = Array.isArray(o) ? o : o.lines;
        if (Array.isArray(arr)) return json(200, { lines: arr, model });
      } catch {}
      last = 'bad_answer';
    }
    if (!key) return json(502, { error: last || 'failed' });
  }
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body)
    });
    if (r.status === 404) { last = 'model_not_found'; continue; }
    if (r.status === 429) return json(429, { error: 'quota' });
    if (!r.ok) { last = 'gemini_' + r.status; continue; }
    const d = await r.json();
    const text = d?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    try {
      const s = text.indexOf('['), e = text.lastIndexOf(']');
      const arr = JSON.parse(text.slice(s, e + 1));
      if (Array.isArray(arr)) return json(200, { lines: arr, model });
    } catch {}
    last = 'bad_answer';
  }
  return json(502, { error: last || 'failed' });
};

export const config = { path: '/api/explain' };
