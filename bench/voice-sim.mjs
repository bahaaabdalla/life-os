// بنشمارك الصوت: بيحاكي محرك الكلام بتاع أندرويد بالظبط زي ما بيتصرف على الموبايل،
// ويشغّل عليه طبقة voice.js، ويقيس: هل "خلصت" بترجع؟ في قد إيه؟ والنص صح ولا فيه تكرار/ضياع؟
//
// تشغيل:  node bench/voice-sim.mjs                     (الكود الحالي مع إضافة LifeVoice)
//         node bench/voice-sim.mjs --mock broken       (محرك بايظ: stop ما بتردش ومفيش أحداث)
//         node bench/voice-sim.mjs --module <old.mjs> --mock community   (الكود القديم مع الإضافة القديمة)
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const MODULE = arg('--module', new URL('../www/js/voice.js', import.meta.url).pathname);
const MOCK = arg('--mock', 'lifevoice');
const N = Number(arg('--n', 60));
const U = 4; // مللي ثانية لكل "وحدة" زمنية في المحاكاة
const HANG_MS = 6000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ——— عشوائي ثابت عشان النتايج تتكرر ———
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const WORDS = ['لازم', 'اكلم', 'احمد', 'بكرة', 'الساعة', '5', 'وصرفت', '200', 'على', 'بنزين', 'فكرة', 'فيديو', 'عن', 'التسعير', 'ابعت', 'الفاتورة'];
function scenario() {
  const kinds = ['continuous', 'pauses', 'long-silence', 'stop-mid-word', 'nothing'];
  const kind = kinds[Math.floor(rnd() * kinds.length)];
  const phrases = [];
  const n = kind === 'nothing' ? 0 : kind === 'continuous' ? 1 : 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const len = 2 + Math.floor(rnd() * 4);
    phrases.push({ words: Array.from({ length: len }, () => WORDS[Math.floor(rnd() * WORDS.length)]), pauseAfter: kind === 'long-silence' && i === 0 ? 140 : kind === 'pauses' ? 30 + Math.floor(rnd() * 20) : 6 });
  }
  return { kind, phrases, stopMidWord: kind === 'stop-mid-word' };
}

// ——— محرك وهمي: "المتكلم" بيتكلم على خط زمني، والمحرك بيسمع لو شغال ———
function makeEngine(mode) {
  const listeners = {};
  const emit = (evt, d) => (listeners[evt] || []).slice().forEach((f) => f(d));
  const st = { listening: false, segWords: [], committed: [], processing: null, idleSince: 0, active: false, pendingStop: null, gen: 0, totalListeners: () => Object.values(listeners).reduce((a, l) => a + l.length, 0) };
  const addListener = async (evt, fn) => { (listeners[evt] ||= []).push(fn); return { remove: async () => { listeners[evt] = (listeners[evt] || []).filter((f) => f !== fn); } }; };

  // الكلمة اللي اتقالت: لو المحرك سامع تتسجل
  function hear(word) {
    if (!st.listening) return;
    st.idleSince = Date.now();
    st.segWords.push(word);
    const seg = st.segWords.join(' ');
    if (mode === 'community') emit('partialResults', { matches: [seg] });
    else if (mode !== 'broken-silent') emit('partial', { text: [...st.committed, seg].join(' ') });
  }
  // سكوت طويل بعد كلام: المحرك بيقفل الجزء ده
  function endOfSegment() {
    if (!st.listening || !st.segWords.length) return;
    const fin = st.segWords.join(' ');
    st.listening = false;
    const gen = st.gen;
    if (mode === 'community') {
      emit('listeningState', { status: 'stopped' }); // onEndOfSpeech
      setTimeout(() => { if (gen === st.gen) { emit('partialResults', { matches: [fin] }); } }, 3 * U); // onResults بييجي بعده
      st.segWords = [];
      return;
    }
    if (mode === 'broken' || mode === 'broken-silent') { st.segWords = []; return; } // بايظ: يقف ومحدش يعرف
    setTimeout(() => {
      if (gen !== st.gen) return;
      st.committed.push(fin); st.segWords = [];
      emit('partial', { text: st.committed.join(' ') });
      if (st.pendingStop) return finishStop();
      if (st.active) setTimeout(() => { if (gen === st.gen && st.active) { st.listening = true; st.idleSince = Date.now(); } }, 1.2 * U);
    }, 3 * U);
  }
  // سكوت من غير كلام خالص: خطأ "مسمعتش"
  function silenceTimeout() {
    if (!st.listening || st.segWords.length) return;
    if (Date.now() - st.idleSince < 60 * U) return;
    st.listening = false;
    if (mode === 'community') return; // onError: stopListening + reject لنداء خلص خلاص = مفيش أي حدث
    if (mode.startsWith('broken')) return;
    if (st.active) setTimeout(() => { if (st.active) { st.listening = true; st.idleSince = Date.now(); } }, 1.2 * U);
  }
  function finishStop() {
    const text = [...st.committed, ...(st.segWords.length ? [st.segWords.join(' ')] : [])].join(' ');
    st.listening = false; st.segWords = [];
    const r = st.pendingStop; st.pendingStop = null;
    r({ text, reason: 'stop' });
  }

  const plugin = {
    async available() { return { available: true }; },
    async isAvailable() { return { available: true }; },
    async checkPermissions() { return { speechRecognition: 'granted' }; },
    async requestPermissions() { return { speechRecognition: 'granted' }; },
    addListener,
    async start() {
      st.gen++;
      if (mode === 'community') { st.segWords = []; } else { st.committed = []; st.segWords = []; }
      st.listening = true; st.active = true; st.idleSince = Date.now();
    },
    stop() {
      if (mode === 'community') { // الإضافة القديمة: بتوقف المحرك وما بتردش على النداء أبداً
        if (st.listening && st.segWords.length) { const fin = st.segWords.join(' '); const g = st.gen; setTimeout(() => { if (g === st.gen) emit('partialResults', { matches: [fin] }); }, 3 * U); }
        st.listening = false; st.segWords = [];
        return new Promise(() => {});
      }
      st.active = false;
      if (mode.startsWith('broken')) return new Promise(() => {});
      return new Promise((r) => {
        st.pendingStop = r;
        if (st.listening && st.segWords.length) { const fin = st.segWords.join(' '); setTimeout(() => { st.committed.push(fin); st.segWords = []; if (st.pendingStop) finishStop(); }, 3 * U); }
        else finishStop();
      });
    },
    async cancel() { st.active = false; st.listening = false; st.gen++; },
  };
  return { plugin, hear, endOfSegment, silenceTimeout, st };
}

async function runOne(mod, mode, sc) {
  const eng = makeEngine(mode);
  globalThis.window = {
    Capacitor: { isNativePlatform: () => true, registerPlugin: () => eng.plugin },
    capacitorSpeechRecognition: { SpeechRecognition: eng.plugin },
  };
  if (mod.__setNativePlugin) mod.__setNativePlugin(eng.plugin);
  const shown = { text: '' };
  const session = await mod.startDictation({ onText: (t) => { shown.text = t; } });
  const ticker = setInterval(() => eng.silenceTimeout(), 5 * U);
  const expected = [];
  for (let pi = 0; pi < sc.phrases.length; pi++) {
    const ph = sc.phrases[pi];
    for (let wi = 0; wi < ph.words.length; wi++) {
      await sleep(2 * U);
      const heard = eng.st.listening;
      eng.hear(ph.words[wi]);
      if (heard) expected.push(ph.words[wi]);
      if (sc.stopMidWord && pi === sc.phrases.length - 1 && wi === ph.words.length - 2) break;
    }
    if (sc.stopMidWord && pi === sc.phrases.length - 1) break;
    await sleep(Math.min(ph.pauseAfter, 20) * U);
    if (ph.pauseAfter >= 20) { eng.endOfSegment(); await sleep((ph.pauseAfter - 20) * U); }
  }
  if (!sc.phrases.length) await sleep(80 * U);
  // المستخدم دايماً بيقصد يسجل كل اللي قاله: أي كلمة قالها والمحرك "ميت" تبقى ضايعة
  const spoken = sc.phrases.flatMap((p, pi) => (sc.stopMidWord && pi === sc.phrases.length - 1 ? p.words.slice(0, -1) : p.words));
  const t0 = Date.now();
  const res = await Promise.race([session.stop().then((t) => ({ t })), sleep(HANG_MS).then(() => ({ hang: true }))]);
  const latency = Date.now() - t0;
  clearInterval(ticker);
  await sleep(10 * U);
  const got = (res.t || '').replace(/\s+/g, ' ').trim();
  const want = spoken.join(' ');
  const gw = got ? got.split(' ') : [];
  const dup = gw.length > spoken.length;
  return { kind: sc.kind, hang: !!res.hang, latency: res.hang ? null : latency, exact: !res.hang && got === want, dup, lost: !res.hang && gw.length < spoken.length, leaked: eng.st.totalListeners() };
}

const mod = await import(pathToFileURL(resolve(MODULE)).href);
seed = 7;
const rows = [];
for (let i = 0; i < N; i++) rows.push(await runOne(mod, MOCK, scenario()));
const pc = (n) => Math.round((n / rows.length) * 1000) / 10;
const lat = rows.filter((r) => r.latency != null).map((r) => r.latency).sort((a, b) => a - b);
const q = (p) => (lat.length ? lat[Math.min(lat.length - 1, Math.floor(p * lat.length))] : null);
const summary = {
  module: MODULE.split('/').slice(-2).join('/'), mock: MOCK, sessions: rows.length,
  hangPct: pc(rows.filter((r) => r.hang).length),
  exactTextPct: pc(rows.filter((r) => r.exact).length),
  duplicatedPct: pc(rows.filter((r) => r.dup).length),
  lostWordsPct: pc(rows.filter((r) => r.lost).length),
  stopLatencyMs: { p50: q(0.5), p95: q(0.95), max: lat[lat.length - 1] ?? null },
  leakedListenersAfter: rows.reduce((a, r) => a + r.leaked, 0),
  byKind: Object.fromEntries([...new Set(rows.map((r) => r.kind))].map((k) => { const rs = rows.filter((r) => r.kind === k); return [k, { n: rs.length, hang: rs.filter((r) => r.hang).length, exact: rs.filter((r) => r.exact).length }]; })),
};
console.log(JSON.stringify(summary, null, process.argv.includes('--json') ? 0 : 2));
process.exit(0);
