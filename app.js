// 미우(구 Snap Lyrics): 가사 사진을 읽어 한 줄씩 해설을 보여 준다
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STEPS = ['단어 뜻과 발음', '끊어 읽기', '문장 형식과 문법', '직역', '의역', '전체 발음 듣기'];
const KEY = 'snaplyrics.songs.v1';

// ---------- 사전 ----------
const DICT = {};
for (const row of window.SL_DICT_TEXT.trim().split('\n')) {
  const [w, p, m] = row.split('|');
  if (w) DICT[w.trim()] = [p, m];
}
const SHORT = window.SL_SHORT;
const PP = new Set(['found','lost','known','given','broken','forgiven','born','done','gone','seen','made','taught','redeemed','saved','blessed','called','loved','risen','held','led','brought','told','set','bound','sent','heard','left','thought']);

function lookup(raw) {
  let w = raw.toLowerCase().replace(/[’‘]/g, "'").replace(/^'(?!twas|cause)/, '').replace(/'$/, '');
  if (SHORT[w]) return { p: SHORT[w][0], m: SHORT[w][1], short: true };
  if (DICT[w]) return { p: DICT[w][0], m: DICT[w][1] };
  if (w.endsWith("'s") && DICT[w.slice(0, -2)]) { const d = DICT[w.slice(0, -2)]; return { p: d[0] + '스', m: d[1] + '의' }; }
  const tries = [
    [/ies$/, 'y', '즈', ' (여럿)'], [/es$/, '', '즈', ' (여럿 / 3인칭)'], [/s$/, '', '즈', ' (여럿 / 3인칭)'],
    [/ied$/, 'y', '드', ' (과거)'], [/ed$/, 'e', '드', ' (과거)'], [/ed$/, '', '드', ' (과거)'], [/d$/, '', '드', ' (과거)'],
    [/ing$/, 'e', '잉', ' (~하는 중)'], [/ing$/, '', '잉', ' (~하는 중)'], [/([a-z])\1ing$/, '$1', '잉', ' (~하는 중)'],
    [/ly$/, '', '리', ' (~하게)'], [/er$/, '', '어', ' (더 ~한)'], [/est$/, '', '이스트', ' (가장 ~한)']
  ];
  for (const [re, rep, sp, sm] of tries) {
    if (!re.test(w)) continue;
    const base = w.replace(re, rep);
    if (base !== w && DICT[base]) return { p: DICT[base][0] + sp, m: DICT[base][1] + sm };
  }
  return null;
}

// 한 줄을 낱말로 나눈다
const words = line => line.match(/[A-Za-z’'][A-Za-z’'\-]*/g) || [];

// ---------- 자동 해설 (AI 해설이 없을 때) ----------
const BREAK = new Set(['and','but','or','so','because',"'cause",'cause','when','while','if','that','who','which','where','till','until','as','in','on','at','from','with','without','for','into','through','over','under','upon','above','beyond','by','before','after','around','across','toward','to','like']);
const BE = new Set(['am','is','are','was','were','be','been','being']);
const HAVE = new Set(['have','has','had']);
const MODAL = { can:'~할 수 있다', could:'~할 수 있었다', may:'~일지도 모른다, ~하기를', might:'~일지도 모른다', must:'~해야 한다', should:'~해야 한다', would:'~할 것이다', will:'~할 것이다', shall:'~할 것이다' };
const IMPER = new Set(['let','come','lift','sing','praise','give','take','open','bless','hold','lead','show','teach','raise','shout','rejoice','worship','behold','hear','look','stay','wait','call','turn','be','go','remember','fill','pour','breathe','speak','draw','keep','make','help','love','save']);
const NOTVERB = new Set(['the','a','an','my','your','his','her','our','their','its','me','you','him','us','them','this','that','these','those','heaven','earth','god','jesus','lord','be']);

function auto(en) {
  const ws = words(en);
  const lw = ws.map(w => w.toLowerCase().replace(/[’‘]/g, "'"));
  const info = ws.map(w => lookup(w));
  const out = {
    words: ws.map((w, i) => [w, info[i]?.p || '', info[i]?.m || '']),
    auto: true
  };
  // 끊어 읽기: 쉼표와 이어 주는 말 앞에서 끊는다
  const parts = en.split(/(?<=[,;:!?])\s+/);
  const chunks = [];
  for (const part of parts) {
    let cur = [];
    for (const w of part.split(/\s+/).filter(Boolean)) {
      const k = w.toLowerCase().replace(/[^a-z']/g, '');
      if (BREAK.has(k) && cur.length >= 2) { chunks.push(cur.join(' ')); cur = []; }
      cur.push(w);
    }
    if (cur.length) {
      if (cur.length === 1 && chunks.length) chunks[chunks.length - 1] += ' ' + cur[0];
      else chunks.push(cur.join(' '));
    }
  }
  out.chunks = chunks.map(c => [c, words(c).map(w => firstSense(lookup(w)?.m) || w).join(' ')]);
  // 문법 힌트
  const g = [];
  lw.forEach((w, i) => {
    if (SHORT[w]) g.push(`${ws[i]}은(는) 줄임말이에요. ${SHORT[w][1]}.`);
  });
  for (let i = 0; i < lw.length - 1; i++) {
    const a = lw[i], b = lw[i + 1];
    if (BE.has(a) && b.endsWith('ing')) g.push(`${ws[i]} ${ws[i + 1]}: be동사 + ~ing = "~하고 있다" (진행)이에요.`);
    else if (BE.has(a) && (PP.has(b) || /ed$/.test(b))) g.push(`${ws[i]} ${ws[i + 1]}: be동사 + 과거분사 = "~되다, ~된 상태"예요.`);
    if (HAVE.has(a) && (PP.has(b) || /ed$/.test(b) || b === 'been')) g.push(`${ws[i]} ${ws[i + 1]}: have + 과거분사 = "~해 왔다, ~했다" (완료)예요.`);
    if (MODAL[a]) g.push(`${ws[i]}: ${MODAL[a]}. 뒤에 동사원형 ${ws[i + 1]}이(가) 와요.`);
    if (a === 'to' && !NOTVERB.has(b) && DICT[b] && /다$|다,|다\s/.test(DICT[b][1])) g.push(`to ${ws[i + 1]}: to + 동사 = "~하기 위해, ~하는 것"이에요.`);
  }
  if (lw.some(w => /n't$/.test(w) || w === 'not' || w === 'never')) g.push('not · never · n\'t가 있어서 "~ 않다"라는 부정문이에요.');
  if (IMPER.has(lw[0]) && lw[1] !== 'is' && lw[1] !== 'was') g.push(`${ws[0]}(으)로 시작해요. 주어 없이 동사로 시작하면 "~하라, ~하자"는 명령·바람의 문장이에요.`);
  if (/\?\s*$/.test(en)) g.push('물음표가 있어서 묻는 문장이에요.');
  if ((lw[0] === 'how' || lw[0] === 'what') && !/\?\s*$/.test(en)) g.push(`${ws[0]}(으)로 시작하는 감탄문일 수 있어요. "얼마나 ~한가!"`);
  out.grammar = [...new Set(g)];
  out.literal = out.words.map(([w, , m]) => firstSense(m) || w).join(' ');
  out.pron = out.words.map(([w, p]) => p || w).join(' ');
  return out;
}
const firstSense = m => (m || '').split(/[,(·]/)[0].trim();

function explain(line) {
  const a = auto(line.en);
  if (!line.ai) return a;
  const d = { ...a, ...line.ai, auto: false };
  // AI가 낱말을 빠뜨렸으면 빠진 낱말은 기본 사전 뜻으로 채운다
  const aw = line.ai.words || [];
  if (aw.length < a.words.length) d.words = a.words.map(w => aw.find(x => String(x[0]).toLowerCase() === w[0].toLowerCase()) || w);
  return d;
}

// ---------- 저장 ----------
function loadSongs() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
function saveSongs(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} }
let songs = loadSongs();
const getSong = id => id === window.SL_SAMPLE.id ? window.SL_SAMPLE : songs.find(s => s.id === id);
function putSong(song) {
  if (song.sample) return;
  song.updated = Date.now();
  songs = [song, ...songs.filter(s => s.id !== song.id)].slice(0, 30);
  saveSongs(songs);
}

// ---------- 화면 상태 ----------
let S = { view: 'home', songId: null, line: 0, step: 1, draft: '', title: '' };
let timer = null;

function show(view) {
  S.view = view;
  $('home').hidden = view !== 'home';
  $('learn').hidden = view !== 'learn';
  if (view === 'home') { stopAuto(); renderSongs(); }
  scrollTo(0, 0);
}

function renderSongs() {
  const rows = [window.SL_SAMPLE, ...songs].map(s => `
    <div style="display:flex;align-items:center">
      <button class="song" data-open="${esc(s.id)}">
        <span class="t">${esc(s.title)}<br><span class="m">${s.lines.length}줄${s.lines.some(l => l.ai) ? ' · AI 해설 있음' : ''}</span></span>
        ${s.sample ? '<span class="tag">예시</span>' : ''}
      </button>
      ${s.sample ? '' : `<button class="x" data-del="${esc(s.id)}" aria-label="${esc(s.title)} 지우기">지우기</button>`}
    </div>`).join('');
  $('songs').innerHTML = rows;
}

// ---------- 시작 ----------
function cleanLyrics(text) {
  return text.split(/\r?\n/)
    .map(l => l.replace(/(^|\s)[|l1](?=\s|'|’|$)/g, '$1I').replace(/[|_~•·▶►♪♫]+/g, ' ').replace(/\s+/g, ' ').replace(/^[^A-Za-z'‘’"]+/, '').replace(/\s+([,.!?])/g, '$1')
      .replace(/\bl\b(?=\s|$)/g, 'I').replace(/(^|\s)i(?=\s|')/g, '$1I').trim())
    .filter(l => l && /[A-Za-z]/.test(l) && !/[가-힣]/.test(l) && (l.match(/[A-Za-z]/g) || []).length / l.length > 0.55 && keepLine(l));
}

// 한 낱말뿐인 짧은 줄은 사진 속 다른 글자(메뉴 등)를 잘못 읽은 것일 때가 많다
function keepLine(l) {
  const ws = words(l);
  if (!ws.length) return false;
  if (ws.length === 1) { const w = ws[0].toLowerCase(); return w.length > 2 && (!!lookup(w) || w.length > 5); }
  return true;
}

function tryLesson(text) {
  const t = text.trim();
  if (!t.startsWith('{') && !t.includes('"snaplyrics"')) return null;
  try {
    const o = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
    if (!Array.isArray(o.lines)) return null;
    return { id: 's' + Date.now(), title: String(o.title || '받은 수업').slice(0, 80), lines: o.lines.filter(l => l && l.en).map(l => ({ en: String(l.en), ai: l.ai && typeof l.ai === 'object' ? l.ai : undefined })) };
  } catch { return null; }
}

function startFromBox() {
  const raw = $('lyrics').value;
  let song = tryLesson(raw);
  if (!song) {
    const lines = cleanLyrics(raw);
    if (!lines.length) { setStatus('가사 칸이 비어 있어요. 사진을 올리거나 가사를 붙여 넣어 주세요. 먼저 맛보려면 위의 예시 곡을 누르세요.'); $('lyrics').focus(); return; }
    const title = $('title').value.trim() || lines[0].slice(0, 40);
    song = { id: 's' + Date.now(), title, lines: lines.map(en => ({ en })) };
  }
  putSong(song);
  $('lyrics').value = ''; $('title').value = ''; S.draft = ''; S.title = '';
  openSong(song.id, 0);
}

function openSong(id, line = 0, step = 1) {
  const song = getSong(id);
  if (!song) return show('home');
  S.songId = id; S.line = Math.min(line, song.lines.length - 1); S.step = step;
  show('learn');
  renderLine(false);
  if (useBuiltIn) loadEngine();
  setAIStatus('');
  autoAI(song);
}

// ---------- 한 줄 화면 ----------
function renderLine(animate = true) {
  const song = getSong(S.songId), n = song.lines.length, line = song.lines[S.line];
  $('songTitle').textContent = song.title;
  $('count').textContent = `${S.line + 1} / ${n} 줄`;
  $('en').textContent = line.en;
  $('progBar').style.width = ((S.line + S.step / 6) / n * 100) + '%';
  $('prev').disabled = S.line === 0;
  $('skip').disabled = S.line === n - 1;
  const data = explain(line);
  $('secs').innerHTML = '';
  for (let i = 1; i <= S.step; i++) addSection(data, i, animate && i === S.step);
  updateDock();
}

function updateDock() {
  const song = getSong(S.songId), last = S.line === song.lines.length - 1;
  const doneLine = S.step >= 6;
  $('nextStep').firstChild.textContent = doneLine ? (last ? '처음부터 다시' : '다음 줄 ↓') : '다음 해설 ↓';
  $('stepNo').textContent = doneLine ? (last ? '마지막 줄이에요' : `${S.line + 2}번째 줄`) : `${S.step + 1} / 6 · ${STEPS[S.step]}`;
  $('doneMsg').hidden = !doneLine;
  $('doneMsg').textContent = last ? '마지막 줄까지 다 봤어요.' : '이 줄은 다 봤어요.';
}

function sectionHTML(d, i) {
  const r = (html, k) => `<div class="row" style="--i:${k}">${html}</div>`;
  const autoNote = d.auto ? '<span class="note">자동 · 참고용</span>' : '';
  const needAI = `<p class="empty">AI 해설을 넣으면 보여요.</p><button class="link" data-ai>AI 해설 넣기</button>`;
  let body = '';
  if (i === 1) {
    body = d.words.map(([w, p, m], k) => `<div class="word row" style="--i:${k}"><b lang="en">${esc(w)}</b><span class="p">${esc(p || '·')}</span><span class="k${m ? '' : ' none'}">${esc(m || '사전에 없어요. 듣기로 확인하세요')}</span><button class="say" data-say="${esc(w)}" aria-label="${esc(w)} 듣기">${SPK}</button></div>`).join('');
    return head(i, '') + body + (d.auto ? '<p class="sub">한글 발음은 따라 읽기용이에요. 정확한 소리는 듣기로 확인하세요.</p>' : '');
  }
  if (i === 2) {
    body = (d.chunks || []).map(([c, k2], k) => r(`<div class="chunk"><b lang="en">${esc(c)}</b><span>${esc(k2 || '')}</span></div>`, k)).join('');
    const slashed = (d.chunks || []).map(c => esc(c[0])).join(' <span class="slash">/</span> ');
    return head(i, autoNote) + r(`<p class="big" lang="en" style="margin:0 0 6px">${slashed}</p>`, 0) + body;
  }
  if (i === 3) {
    const g = d.grammar || [];
    body = (d.form ? r(`<span class="form">${esc(d.form)}</span>`, 0) : '') +
      (g.length ? `<ul class="gram">${g.map((x, k) => `<li class="row" style="--i:${k + 1}">${esc(x)}</li>`).join('')}</ul>` : '<p class="empty">이 줄은 자동으로 찾은 문법이 없어요.</p>') +
      (d.auto ? r(`<p class="sub">문장 형식(몇 형식인지)은 AI 해설을 넣으면 보여요.</p><button class="link" data-ai>AI 해설 넣기</button>`, g.length + 1) : '');
    return head(i, autoNote) + body;
  }
  if (i === 4) return head(i, d.auto ? '<span class="note">낱말 뜻을 이은 것</span>' : '') + r(`<p class="big">${esc(d.literal)}</p>`, 0) + (d.auto ? r('<p class="sub">자연스러운 문장이 아니라 낱말 순서대로 뜻을 붙인 거예요.</p>', 1) : '');
  if (i === 5) return head(i, '') + (d.natural ? r(`<p class="big">${esc(d.natural)}</p>`, 0) : r(needAI, 0));
  if (i === 6) return head(i, '') + r(`<p class="pron">${esc(d.pron)}</p>`, 0) + r(`<p class="big" lang="en" style="font-size:17px;color:var(--sub);margin:6px 0 12px">${esc(getSong(S.songId).lines[S.line].en)}</p>`, 1) +
    r(`<div class="listen"><button class="pill" data-saysent="1">${PLAY}보통 속도</button><button class="pill ghost" data-saysent="0.6">천천히</button></div>`, 2) +
    (d.tip ? r(`<p class="sub" style="font-size:15px;color:var(--ink)"><b style="color:var(--blue)">발음 요령</b> ${esc(d.tip)}</p>`, 3) : '');
}
const head = (i, extra) => `<h3><span class="num">0${i}</span>${STEPS[i - 1]}${extra}</h3>`;
const SPK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/></svg>';
const PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';

function addSection(d, i, scroll) {
  const el = document.createElement('section');
  el.className = 'sec';
  if (!scroll) el.style.animation = 'none';
  el.innerHTML = sectionHTML(d, i);
  if (!scroll) el.querySelectorAll('.row').forEach(x => x.style.animation = 'none');
  $('secs').appendChild(el);
  if (scroll) requestAnimationFrame(() => el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
}

function nextStep() {
  const song = getSong(S.songId);
  if (S.step < 6) {
    S.step++;
    addSection(explain(song.lines[S.line]), S.step, true);
    $('progBar').style.width = ((S.line + S.step / 6) / song.lines.length * 100) + '%';
    updateDock();
  } else if (S.line < song.lines.length - 1) goLine(S.line + 1);
  else { stopAuto(); goLine(0); }
}
function goLine(n) {
  S.line = n; S.step = 1;
  stopVoice();
  renderLine(true);
  scrollTo({ top: 0, behavior: 'smooth' });
}

// ---------- 자동 넘기기 ----------
function startAuto() {
  stopAuto();
  timer = setInterval(() => {
    const song = getSong(S.songId);
    if (S.step >= 6 && S.line === song.lines.length - 1) { stopAuto(); toast('마지막 줄까지 다 봤어요.'); return; }
    nextStep();
  }, (+$('gap').value || 8) * 1000);
}
function stopAuto() { clearInterval(timer); timer = null; $('autoOn').checked = false; }

// ---------- 듣기 ----------
let voice = null;
function pickVoice() {
  const vs = speechSynthesis?.getVoices?.() || [];
  voice = vs.find(v => /en[-_]US/i.test(v.lang) && /google|samantha|natural|aria|jenny/i.test(v.name)) || vs.find(v => /en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function stopVoice() { try { window.speechSynthesis?.cancel(); } catch {} try { au.pause(); } catch {} sayId++; }
const hasTTS = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';
let useBuiltIn = !hasTTS; // 폰 브라우저에 읽어 주는 기능이 없으면 앱에 넣은 목소리를 쓴다
function speak(text, rate = 0.95) {
  text = text.replace(/^'Twas\b/i, 'Twas').replace(/[’‘]/g, "'");
  unlockAudio();
  if (useBuiltIn) { speakBuiltIn(text, rate); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; u.rate = rate; if (voice) u.voice = voice;
  let started = false;
  u.onstart = () => { started = true; };
  u.onerror = e => { if (!started && e.error !== 'interrupted' && e.error !== 'canceled') { useBuiltIn = true; speakBuiltIn(text, rate); } };
  speechSynthesis.speak(u);
  // 2.5초 안에 소리가 시작되지 않으면 앱에 넣은 목소리로 바꾼다
  setTimeout(() => { if (!started && !speechSynthesis.speaking) { speechSynthesis.cancel(); useBuiltIn = true; speakBuiltIn(text, rate); } }, 2500);
}

// 앱에 넣은 목소리 (meSpeak): 인터넷 없이 폰 안에서 소리를 만든다
const au = new Audio();
let unlocked = false;
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function unlockAudio() { if (unlocked) return; unlocked = true; au.src = SILENT; au.play().catch(() => {}); }
let engine = null;
function loadEngine() {
  if (engine) return engine;
  engine = (async () => {
    const base = new URL('vendor/mespeak/', location.href).href;
    await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = base + 'mespeak.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); });
    const [cfg, vo] = await Promise.all(['mespeak_config.json', 'en-us.json'].map(f => fetch(base + f).then(r => { if (!r.ok) throw new Error(f); return r.json(); })));
    meSpeak.loadConfig(cfg); meSpeak.loadVoice(vo);
    return meSpeak;
  })();
  engine.catch(() => { engine = null; });
  return engine;
}
let lastUrl = null, sayId = 0;
async function speakBuiltIn(text, rate) {
  const id = ++sayId;
  try {
    if (!window.meSpeak) toast('목소리를 준비하고 있어요. 잠시만요.');
    const m = await loadEngine();
    if (id !== sayId) return;
    const data = m.speak(text, { rawdata: 'array', speed: Math.round(170 * rate), wordgap: rate < 0.8 ? 4 : 0, pitch: 45 });
    if (!data) throw new Error('no audio');
    if (lastUrl) URL.revokeObjectURL(lastUrl);
    lastUrl = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'audio/wav' }));
    au.src = lastUrl;
    await au.play();
  } catch (e) {
    toast('소리를 내지 못했어요. 한 번 더 눌러 주세요.');
  }
}

// ---------- 사진 읽기 ----------
let worker = null;
function setStatus(t, ok) { $('status').textContent = t; $('status').classList.toggle('ok', !!ok); }
function setBar(p) { $('ocrBar').hidden = p == null; $('ocrBar').firstChild.style.width = Math.round((p || 0) * 100) + '%'; }

async function getWorker() {
  if (worker) return worker;
  if (!window.Tesseract) await new Promise((res, rej) => { let n = 0; const t = setInterval(() => { if (window.Tesseract) { clearInterval(t); res(); } else if (++n > 100) { clearInterval(t); rej(new Error('no tesseract')); } }, 100); });
  const base = new URL('vendor/', location.href).href;
  worker = await Tesseract.createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'core', langPath: base + 'lang',
    logger: m => {
      if (m.status === 'recognizing text') { setStatus('글자를 읽고 있어요 ' + Math.round(m.progress * 100) + '%'); setBar(m.progress); }
      else if (/load|initializ/i.test(m.status)) setStatus('읽기 도구를 준비하고 있어요');
    }
  });
  await worker.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' });
  return worker;
}

async function prepImage(file) {
  const img = await createImageBitmap(file);
  const k = Math.min(2.2, Math.max(1, 1800 / img.width));
  const W = Math.round(img.width * k), H = Math.round(img.height * k);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H), px = d.data;
  let sum = 0;
  for (let i = 0; i < px.length; i += 4) { const y = px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114; px[i] = px[i + 1] = px[i + 2] = y; sum += y; }
  const dark = sum / (px.length / 4) < 120; // 어두운 화면 캡처는 뒤집는다
  for (let i = 0; i < px.length; i += 4) { let y = px[i]; if (dark) y = 255 - y; y = Math.max(0, Math.min(255, (y - 128) * 1.6 + 128)); px[i] = px[i + 1] = px[i + 2] = y; }
  g.putImageData(d, 0, 0);
  img.close?.();
  return c;
}

async function readPhoto(file) {
  if (!file || !/^image\//.test(file.type)) { setStatus('사진 파일을 골라 주세요.'); return; }
  const url = URL.createObjectURL(file);
  $('thumb').src = url; $('thumb').hidden = false; $('camIcon').hidden = true;
  $('dropTitle').textContent = '다른 사진 올리기'; $('dropSub').textContent = '사진을 바꾸려면 다시 누르세요';
  $('start').disabled = true;
  setStatus('사진을 읽을 준비를 하고 있어요'); setBar(0);
  try {
    const [w, canvas] = await Promise.all([getWorker(), prepImage(file)]);
    const { data } = await w.recognize(canvas);
    const lines = cleanLyrics(data.text || '');
    setBar(null);
    if (!lines.length) { setStatus('영어 글자를 찾지 못했어요. 가사만 크게 보이게 다시 캡처해 주세요.'); return; }
    $('lyrics').value = lines.join('\n'); S.draft = $('lyrics').value;
    setStatus(`${lines.length}줄을 읽었어요. 틀린 글자는 고친 뒤 학습 시작을 누르세요.`, true);
    $('lyrics').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (e) {
    setBar(null);
    setStatus('사진을 읽지 못했어요. 가사를 직접 붙여 넣어도 돼요.');
  } finally { $('start').disabled = false; }
}

// ---------- AI 해설 ----------
function promptFor(song) {
  return `아래 영어 가사를 한국 학생에게 한 줄씩 가르치려고 해요. 줄마다 해설을 만들어 JSON 배열 하나로만 답해 주세요. 설명 글은 쓰지 마세요.

형식(줄 수와 순서는 가사와 똑같이):
[{"en":"원문 한 줄","words":[["낱말","한글 발음","뜻"]],"chunks":[["끊어 읽는 덩어리","그 뜻"]],"form":"문장 형식 짧게 (예: 3형식 · 감탄문)","grammar":["쉬운 문법 설명 1","쉬운 문법 설명 2"],"literal":"직역","natural":"자연스러운 의역","pron":"전체 문장 한글 발음 (연음 반영)","tip":"발음 요령 한 줄"}]

규칙: 뜻은 이 노래 문맥에 맞게, 설명은 초보자도 알게 쉬운 한국어 존댓말로, 한글 발음은 실제 소리에 가깝게 써 주세요.

가사:
${song.lines.map((l, i) => `${i + 1}. ${l.en}`).join('\n')}`;
}

function applyAI() {
  const song = getSong(S.songId), t = $('aiIn').value;
  const st = (m, ok) => { $('aiStatus').textContent = m; $('aiStatus').classList.toggle('ok', !!ok); };
  let arr;
  try {
    const s = t.indexOf('['), e = t.lastIndexOf(']');
    arr = JSON.parse(t.slice(s, e + 1));
    if (!Array.isArray(arr)) throw 0;
  } catch { st('답을 읽지 못했어요. AI 답을 처음부터 끝까지 빠짐없이 붙여 넣어 주세요.'); return; }
  const target = song.sample ? JSON.parse(JSON.stringify({ ...song, id: 's' + Date.now(), sample: false, title: song.title + ' (내 해설)' })) : song;
  const hit = mergeAI(target, arr);
  if (!hit) { st('가사와 맞는 줄을 찾지 못했어요. 이 곡의 요청문으로 받은 답인지 확인해 주세요.'); return; }
  putSong(target);
  st(`${hit}줄에 해설을 넣었어요.`, true);
  $('aiIn').value = '';
  setTimeout(() => { closeSheets(); openSong(target.id, S.line, S.step); toast(`${hit}줄에 AI 해설을 넣었어요.`); }, 500);
}

// AI가 준 해설을 줄마다 맞춰 넣는다
function mergeAI(target, arr) {
  const norm = x => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
  let hit = 0;
  target.lines.forEach((l, i) => {
    const m = arr.find(a => norm(a.en) === norm(l.en)) || (arr.length === target.lines.length ? arr[i] : null);
    if (!m) return;
    const ai = {};
    if (Array.isArray(m.words)) ai.words = m.words.filter(Array.isArray).map(w => [String(w[0] ?? ''), String(w[1] ?? ''), String(w[2] ?? '')]);
    if (Array.isArray(m.chunks)) ai.chunks = m.chunks.filter(Array.isArray).map(c => [String(c[0] ?? ''), String(c[1] ?? '')]);
    if (Array.isArray(m.grammar)) ai.grammar = m.grammar.map(String);
    for (const k of ['form', 'literal', 'natural', 'pron', 'tip']) if (m[k]) ai[k] = String(m[k]);
    l.ai = ai; hit++;
  });
  return hit;
}

// 인터넷 주소에 올린 앱에서는 제미나이가 해설을 자동으로 만든다
let aiReady = null, aiBusy = false;
async function checkAI() {
  if (aiReady !== null) return aiReady;
  try { const r = await fetch('api/explain', { cache: 'no-store' }); aiReady = r.ok && !!(await r.json()).ready; }
  catch { aiReady = false; }
  return aiReady;
}
function setAIStatus(t) { $('aiAuto').hidden = !t; $('aiAuto').textContent = t || ''; }
async function autoAI(song, force) {
  if (!song || song.sample || aiBusy) return;
  const need = song.lines.filter(l => force || !l.ai);
  if (!need.length || !(await checkAI())) return;
  aiBusy = true;
  setAIStatus('AI가 이 곡의 해설을 만들고 있어요…');
  try {
    const r = await fetch('api/explain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines: need.map(l => l.en) }) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 429) { setAIStatus('오늘 무료 AI 사용량을 다 썼어요. 내일 다시 돼요.'); return; }
    if (!r.ok || !Array.isArray(d.lines)) { setAIStatus('AI 해설을 받지 못했어요. 잠시 뒤 AI 해설 버튼으로 다시 해 보세요.'); return; }
    const part = { lines: need };
    const hit = mergeAI(part, d.lines);
    putSong(song);
    setAIStatus('');
    if (S.view === 'learn' && S.songId === song.id) { renderLine(false); toast(`${hit}줄에 AI 해설이 들어왔어요.`); }
  } catch { setAIStatus('AI 해설을 받지 못했어요. 인터넷 연결을 확인해 주세요.'); }
  finally { aiBusy = false; }
}

async function copyText(text, box) {
  try { await navigator.clipboard.writeText(text); toast('복사했어요.'); box.hidden = true; }
  catch { box.hidden = false; box.value = text; box.focus(); box.select(); toast('글을 길게 눌러 복사하세요.'); }
}

// ---------- 창 ----------
function openSheet(id) { $(id).hidden = false; }
function closeSheets() { document.querySelectorAll('.sheet').forEach(s => s.hidden = true); }
function toast(t) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = t;
  document.body.appendChild(el); setTimeout(() => el.remove(), 2200);
}
function renderLineList() {
  const song = getSong(S.songId);
  $('lineList').innerHTML = song.lines.map((l, i) => `<button data-go="${i}" class="${i === S.line ? 'now' : ''}"><span class="i">${i + 1}</span><span lang="en">${esc(l.en)}</span>${l.ai ? '<span class="ai">해설</span>' : ''}</button>`).join('');
}

// ---------- 이벤트 ----------
$('file').addEventListener('change', e => { readPhoto(e.target.files[0]); e.target.value = ''; });
const drop = $('drop');
['dragover', 'dragenter'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.style.borderColor = 'var(--blue)'; }));
drop.addEventListener('dragleave', () => drop.style.borderColor = '');
drop.addEventListener('drop', e => { e.preventDefault(); drop.style.borderColor = ''; readPhoto(e.dataTransfer.files[0]); });
document.addEventListener('paste', e => {
  if (S.view !== 'home') return;
  const f = [...(e.clipboardData?.files || [])].find(f => /^image\//.test(f.type));
  if (f) { e.preventDefault(); readPhoto(f); }
});
$('lyrics').addEventListener('input', e => S.draft = e.target.value);
$('title').addEventListener('input', e => S.title = e.target.value);
$('start').addEventListener('click', startFromBox);
$('trySample').addEventListener('click', () => openSong(window.SL_SAMPLE.id, 0));
$('back').addEventListener('click', () => show('home'));
$('nextStep').addEventListener('click', () => { if (timer) startAuto(); nextStep(); });
$('skip').addEventListener('click', () => { const n = getSong(S.songId).lines.length; if (S.line < n - 1) goLine(S.line + 1); });
$('prev').addEventListener('click', () => { if (S.line > 0) { S.line--; S.step = 6; stopVoice(); renderLine(false); scrollTo(0, 0); } });
$('say1').addEventListener('click', () => speak(getSong(S.songId).lines[S.line].en, 0.95));
$('say2').addEventListener('click', () => speak(getSong(S.songId).lines[S.line].en, 0.6));
$('autoOn').addEventListener('change', e => { if (e.target.checked) { startAuto(); toast(`${$('gap').value}초마다 다음 해설로 넘어가요.`); } else stopAuto(); });
$('gap').addEventListener('change', () => { if (timer) { startAuto(); $('autoOn').checked = true; } });
$('openLines').addEventListener('click', () => { renderLineList(); openSheet('linesSheet'); });
$('openAI').addEventListener('click', () => { checkAI().then(ok => $('autoBox').hidden = !ok); const q = encodeURIComponent(promptFor(getSong(S.songId))); $('openGPT').href = 'https://chatgpt.com/?q=' + q; $('openClaude').href = 'https://claude.ai/new?q=' + q; $('promptBox').hidden = true; $('lessonBox').hidden = true; $('aiStatus').textContent = ''; openSheet('aiSheet'); });
$('copyPrompt').addEventListener('click', () => copyText(promptFor(getSong(S.songId)), $('promptBox')));
$('copyLesson').addEventListener('click', () => {
  const s = getSong(S.songId);
  copyText(JSON.stringify({ snaplyrics: 1, title: s.title, lines: s.lines }), $('lessonBox'));
});
$('applyAI').addEventListener('click', applyAI);
$('autoBtn').addEventListener('click', () => { closeSheets(); autoAI(getSong(S.songId), true); });
let delId = null;
$('askYes').addEventListener('click', () => { songs = songs.filter(s => s.id !== delId); saveSongs(songs); closeSheets(); renderSongs(); toast('지웠어요.'); });

document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-close]');
  if (!t) { if (e.target.classList.contains('sheet')) closeSheets(); return; }
  if (t.dataset.close !== undefined) closeSheets();
  if (t.dataset.open) openSong(t.dataset.open, 0);
  if (t.dataset.del) { delId = t.dataset.del; $('askText').textContent = `"${getSong(delId)?.title}" 수업과 넣어 둔 해설이 이 폰에서 지워져요.`; openSheet('askSheet'); }
  if (t.dataset.go) { closeSheets(); S.line = +t.dataset.go; S.step = 1; renderLine(false); scrollTo(0, 0); }
  if (t.dataset.say) speak(t.dataset.say, 0.85);
  if (t.dataset.saysent) speak(getSong(S.songId).lines[S.line].en, +t.dataset.saysent);
  if (t.dataset.ai !== undefined) { $('openAI').click(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeSheets();
  if (S.view !== 'learn' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowDown' || e.key === ' ') { e.preventDefault(); nextStep(); }
  if (e.key === 'ArrowRight') $('skip').click();
  if (e.key === 'ArrowLeft') $('prev').click();
});

// ---------- 폰에 설치 (인터넷 주소에서만) ----------
if ('serviceWorker' in navigator && (/^https:/.test(location.protocol) || location.hostname === 'localhost') && !/claude|anthropic/.test(location.hostname)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------- 다시 열 때 이어 보기 ----------
function start(d) {
  S = { ...S, ...(d || {}) };
  $('lyrics').value = S.draft || ''; $('title').value = S.title || '';
  if (S.view === 'learn' && getSong(S.songId)) openSong(S.songId, S.line, S.step);
  else show('home');
}
window.claude?.hot?.snapshot?.(() => ({ view: S.view, songId: S.songId, line: S.line, step: S.step, draft: S.draft, title: S.title }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
