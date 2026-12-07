// التسجيل الصوتي → كلام مكتوب.
// أندرويد: محرك التعرف على الكلام بتاع جوجل على الموبايل نفسه (يشتغل أوفلاين لو حزمة العربي متنزلة).
// المتصفح: Web Speech API (كروم).
// بيكمّل التسجيل لوحده لو المحرك وقف بسبب سكوت، لحد ما إنت تدوس "خلصت".

const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const SR = () => window.capacitorSpeechRecognition && window.capacitorSpeechRecognition.SpeechRecognition;

export async function voiceAvailable() {
  if (isNative()) { try { return (await SR().available()).available; } catch { return false; } }
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * يبدأ جلسة تسجيل.
 * onText(fullText, isFinal) بيتنادى مع كل تحديث.
 * يرجع { stop(): Promise<string> , cancel() }
 */
export async function startDictation({ lang = 'ar-EG', onText = () => {}, onState = () => {} } = {}) {
  if (isNative()) return startNative({ lang, onText, onState });
  return startWeb({ lang, onText, onState });
}

async function startNative({ lang, onText, onState }) {
  const sr = SR();
  const perm = await sr.checkPermissions();
  if (perm.speechRecognition !== 'granted') {
    const r = await sr.requestPermissions();
    if (r.speechRecognition !== 'granted') throw new Error('محتاج إذن المايك عشان أسمعك');
  }
  let committed = '';
  let partial = '';
  let active = true;
  const emit = () => onText((committed + ' ' + partial).trim(), false);

  const h1 = await sr.addListener('partialResults', (d) => {
    if (d && d.matches && d.matches[0] != null) { partial = d.matches[0]; emit(); }
  });
  const h2 = await sr.addListener('listeningState', async (d) => {
    onState(d.status);
    if (d.status === 'stopped') {
      if (partial) { committed = (committed + ' ' + partial).trim(); partial = ''; }
      if (active) { // وقف بسبب سكوت: نكمّل
        try { await sr.start({ language: lang, partialResults: true, popup: false, maxResults: 1 }); } catch (e) { console.warn(e); }
      }
    }
  });
  await sr.start({ language: lang, partialResults: true, popup: false, maxResults: 1 });

  const cleanup = async () => { active = false; try { await sr.stop(); } catch {} try { await h1.remove(); await h2.remove(); } catch {} };
  return {
    async stop() {
      active = false;
      try { await sr.stop(); } catch {}
      await new Promise((r) => setTimeout(r, 450)); // نستنى آخر نتيجة
      const text = (committed + ' ' + partial).trim();
      await cleanup();
      return text;
    },
    cancel: cleanup,
  };
}

function startWeb({ lang, onText, onState }) {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) return Promise.reject(new Error('المتصفح ده مش بيدعم التسجيل الصوتي. جرّب كروم أو اكتب.'));
  return new Promise((resolve, reject) => {
    const rec = new Ctor();
    rec.lang = lang; rec.continuous = true; rec.interimResults = true;
    let committed = '';
    let interim = '';
    let active = true;
    let started = false;
    let stopResolver = null;
    rec.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) committed = (committed + ' ' + r[0].transcript).trim();
        else interim += r[0].transcript;
      }
      onText((committed + ' ' + interim).trim(), false);
    };
    rec.onerror = (e) => {
      if (!started && (e.error === 'not-allowed' || e.error === 'service-not-allowed')) { active = false; reject(new Error('محتاج إذن المايك عشان أسمعك')); }
    };
    rec.onstart = () => { onState('started'); if (!started) { started = true; resolve(api); } };
    rec.onend = () => {
      onState('stopped');
      if (active) { try { rec.start(); } catch {} return; }
      if (stopResolver) stopResolver((committed + ' ' + interim).trim());
    };
    const api = {
      stop() { active = false; return new Promise((r) => { stopResolver = r; try { rec.stop(); } catch { r((committed + ' ' + interim).trim()); } setTimeout(() => r((committed + ' ' + interim).trim()), 1500); }); },
      cancel() { active = false; try { rec.abort(); } catch {} },
    };
    try { rec.start(); } catch (e) { reject(e); }
  });
}
