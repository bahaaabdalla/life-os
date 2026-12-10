// الصوت: تحويل الكلام لنص + نطق النص.
//
// أندرويد: إضافة LifeVoice الخاصة بالتطبيق (android/.../LifeVoicePlugin.java).
//   الجلسة بتكمّل لوحدها لو سكتّ، والنص بيتجمع في Java بس (مفيش تكرار).
// المتصفح: Web Speech API (كروم) للتسجيل، وspeechSynthesis للنطق.
//
// الضمانات (عليها اختبارات في tests/voice.test.mjs وبنشمارك في bench/voice-sim.mjs):
//   • stop() بترجع دايماً، وأقصى حاجة STOP_TIMEOUT_MS، حتى لو المحرك اتجنن.
//   • بعد stop() أو cancel() كل الـ listeners بتتشال، فمفيش جلسة قديمة تكتب في الجديدة.
//   • جلسة واحدة بس في نفس الوقت: لو بدأت جديدة، القديمة بتتلغي.

export const STOP_TIMEOUT_MS = 2500;

const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

let nativePlugin = null;
function LV() {
  if (nativePlugin) return nativePlugin;
  const reg = (window.Capacitor && window.Capacitor.registerPlugin) || (window.capacitorExports && window.capacitorExports.registerPlugin);
  if (!reg) return null;
  nativePlugin = reg('LifeVoice');
  return nativePlugin;
}

/** للاختبارات بس */
export function __setNativePlugin(p) { nativePlugin = p; }

const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout')), ms);
  Promise.resolve(promise).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

const WebSR = () => window.SpeechRecognition || window.webkitSpeechRecognition;

export async function voiceAvailable() {
  if (isNative()) {
    try { return !!(await withTimeout(LV().isAvailable(), 3000)).available; } catch { return false; }
  }
  return !!WebSR();
}

let current = null; // الجلسة الشغالة

/**
 * يبدأ تسجيل.
 *   onText(text)   النص كله لحد دلوقتي (بيتنادى مع كل تحديث)
 *   onState(s)     listening | speaking | processing | restarting | stopped
 *   onLevel(v)     علو الصوت من 0 لـ 1 (أندرويد بس)
 *   onEnded({text, reason})   الجلسة وقفت لوحدها (خطأ، التطبيق راح الخلفية، عدّت 10 دقايق)
 *   onError({message})
 * يرجع { stop(): Promise<string>, cancel(): void }
 */
export async function startDictation({ lang = 'ar-EG', onText = () => {}, onState = () => {}, onLevel = () => {}, onEnded = () => {}, onError = () => {} } = {}) {
  if (current) { try { current.cancel(); } catch {} current = null; }
  const session = isNative()
    ? await startNative({ lang, onText, onState, onLevel, onEnded, onError })
    : await startWeb({ lang, onText, onState, onEnded, onError });
  current = session;
  return session;
}

async function startNative({ lang, onText, onState, onLevel, onEnded, onError }) {
  const p = LV();
  if (!p) throw new Error('الصوت مش متاح في النسخة دي');
  let lastText = '';
  let closed = false;
  let api = null;
  const handles = [];
  const guard = (fn) => (d) => { if (!closed) fn(d || {}); };
  const add = async (evt, fn) => { try { handles.push(await p.addListener(evt, guard(fn))); } catch (e) { console.warn('voice listener', evt, e); } };
  await add('partial', (d) => { lastText = d.text || ''; onText(lastText); });
  await add('level', (d) => onLevel(Number(d.value) || 0));
  await add('state', (d) => onState(d.state));
  await add('error', (d) => onError({ message: d.message || 'حصلت مشكلة في المايك' }));
  await add('ended', (d) => { if (d.text) lastText = d.text; onEnded({ text: lastText, reason: d.reason }); });

  const cleanup = () => {
    if (closed) return;
    closed = true;
    for (const h of handles.splice(0)) { try { h.remove(); } catch {} }
    if (current === api) current = null;
  };

  try {
    await p.start({ language: lang });
  } catch (e) {
    cleanup();
    throw new Error((e && e.message) || 'مقدرتش أشغّل المايك');
  }

  api = {
    get text() { return lastText; },
    async stop() {
      if (closed) return lastText;
      let text = lastText;
      try {
        const r = await withTimeout(p.stop(), STOP_TIMEOUT_MS);
        if (r && typeof r.text === 'string' && r.text.trim()) text = r.text;
      } catch {
        // المحرك ما ردّش: نرجّع آخر حاجة اتكتبت ونقفله من غير ما نستنى
        try { p.cancel(); } catch {}
      }
      lastText = text;
      cleanup();
      return text.trim();
    },
    cancel() {
      if (closed) return;
      try { Promise.resolve(p.cancel()).catch(() => {}); } catch {}
      cleanup();
    },
  };
  return api;
}

function startWeb({ lang, onText, onState, onEnded, onError }) {
  const Ctor = WebSR();
  if (!Ctor) return Promise.reject(new Error('المتصفح ده مش بيدعم التسجيل الصوتي. جرّب كروم أو اكتب.'));
  return new Promise((resolve, reject) => {
    const rec = new Ctor();
    rec.lang = lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    let committed = '';
    let interim = '';
    let active = true;
    let started = false;
    let closed = false;
    let fails = 0;
    let stopResolver = null;
    const full = () => (committed + ' ' + interim).replace(/\s+/g, ' ').trim();

    rec.onresult = (e) => {
      if (closed) return;
      fails = 0;
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) committed = (committed + ' ' + r[0].transcript).trim();
        else interim += r[0].transcript;
      }
      onText(full());
    };
    rec.onspeechstart = () => !closed && onState('speaking');
    rec.onerror = (e) => {
      if (closed) return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
        const msg = e.error === 'audio-capture' ? 'مفيش مايك شغال' : 'محتاج إذن المايك عشان أسمعك';
        if (!started) { active = false; closed = true; reject(new Error(msg)); return; }
        active = false; onError({ message: msg });
        return;
      }
      if (e.error !== 'no-speech' && e.error !== 'aborted') fails++;
      if (fails >= 3) { active = false; onError({ message: e.error === 'network' ? 'التسجيل على المتصفح محتاج نت' : 'حصلت مشكلة في التعرّف على الكلام' }); }
    };
    rec.onstart = () => {
      if (closed) return;
      onState('listening');
      if (!started) { started = true; resolve(api); }
    };
    rec.onend = () => {
      if (closed) return;
      if (interim) { committed = (committed + ' ' + interim).trim(); interim = ''; }
      if (active) { onState('restarting'); try { rec.start(); return; } catch { active = false; } }
      if (stopResolver) { stopResolver(full()); return; }
      // وقف لوحده (خطأ متكرر): نبلّغ الواجهة
      closed = true;
      onState('stopped');
      onEnded({ text: full(), reason: 'error' });
    };

    const finish = () => { closed = true; active = false; if (current === api) current = null; };
    const api = {
      get text() { return full(); },
      stop() {
        if (closed) return Promise.resolve(full());
        active = false;
        return new Promise((r) => {
          let done = false;
          const out = (t) => { if (done) return; done = true; finish(); r((t || full()).trim()); };
          stopResolver = out;
          try { rec.stop(); } catch { out(full()); }
          setTimeout(() => { try { rec.abort(); } catch {} out(full()); }, STOP_TIMEOUT_MS);
        });
      },
      cancel() { if (closed) return; finish(); try { rec.abort(); } catch {} },
    };
    try { rec.start(); } catch (e) { closed = true; reject(e); }
    setTimeout(() => { if (!started && !closed) { closed = true; try { rec.abort(); } catch {} reject(new Error('المايك ما اشتغلش. جرّب تاني.')); } }, 8000);
  });
}

// ═════════════════ النطق ═════════════════

let webVoice;
function pickWebVoice() {
  if (webVoice !== undefined) return webVoice;
  const vs = (window.speechSynthesis && window.speechSynthesis.getVoices()) || [];
  webVoice = vs.find((v) => /^ar[-_]EG/i.test(v.lang)) || vs.find((v) => /^ar/i.test(v.lang)) || null;
  if (!vs.length) webVoice = undefined; // الأصوات لسه ما اتحملتش
  return webVoice || null;
}

export async function ttsAvailable() {
  if (isNative()) { try { return !!(await withTimeout(LV().ttsAvailable(), 3000)).available; } catch { return false; } }
  return !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
}

/** ينطق جملة. بيرجع لما يخلص (أو بعد مهلة). flush=false يحطها في الطابور بعد اللي بيتقال. */
export async function speak(text, { rate = 1, flush = true } = {}) {
  if (!text) return;
  if (isNative()) {
    try { await withTimeout(LV().speak({ text, rate, flush }), 15000); } catch (e) { console.warn('tts', e); }
    return;
  }
  const ss = window.speechSynthesis;
  if (!ss || !window.SpeechSynthesisUtterance) return;
  if (flush) ss.cancel();
  await new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ar-EG'; u.rate = rate;
    const v = pickWebVoice(); if (v) u.voice = v;
    u.onend = u.onerror = () => resolve();
    ss.speak(u);
    setTimeout(resolve, 15000);
  });
}

export function stopSpeaking() {
  if (isNative()) { try { LV().stopSpeaking().catch(() => {}); } catch {} return; }
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch {}
}
