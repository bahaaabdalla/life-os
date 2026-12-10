// اختبارات طبقة الصوت (www/js/voice.js) بمحرك وهمي.
// أهم حاجة: "خلصت" لازم ترجع دايماً، ومفيش جلسة قديمة تفضل بتكتب.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { Capacitor: { isNativePlatform: () => true } };
const voice = await import('../www/js/voice.js');

function mockPlugin({ stopHangs = false, startFails = false, stopText = 'نص نهائي' } = {}) {
  const listeners = {};
  const p = {
    calls: [],
    emit: (evt, d) => (listeners[evt] || []).slice().forEach((f) => f(d)),
    count: () => Object.values(listeners).reduce((a, l) => a + l.length, 0),
    async addListener(evt, fn) { (listeners[evt] ||= []).push(fn); return { remove: () => { listeners[evt] = listeners[evt].filter((f) => f !== fn); } }; },
    async isAvailable() { return { available: true }; },
    async start() { p.calls.push('start'); if (startFails) throw new Error('محتاج إذن المايك'); },
    stop() { p.calls.push('stop'); return stopHangs ? new Promise(() => {}) : Promise.resolve({ text: stopText, reason: 'stop' }); },
    async cancel() { p.calls.push('cancel'); },
  };
  voice.__setNativePlugin(p);
  return p;
}

test('stop بترجع النص النهائي من المحرك وبتشيل كل الـ listeners', async () => {
  const p = mockPlugin();
  const seen = [];
  const s = await voice.startDictation({ onText: (t) => seen.push(t) });
  p.emit('partial', { text: 'نص' });
  assert.deepEqual(seen, ['نص']);
  assert.equal(await s.stop(), 'نص نهائي');
  assert.equal(p.count(), 0);
});

test('لو المحرك علّق في stop: بترجع بآخر كلام في أقل من 3 ثواني', async () => {
  const p = mockPlugin({ stopHangs: true });
  const s = await voice.startDictation({});
  p.emit('partial', { text: 'لازم اكلم احمد' });
  const t0 = Date.now();
  const text = await s.stop();
  const ms = Date.now() - t0;
  assert.equal(text, 'لازم اكلم احمد');
  assert.ok(ms >= voice.STOP_TIMEOUT_MS - 50 && ms < 3000, `took ${ms}ms`);
  assert.ok(p.calls.includes('cancel'), 'لازم يقفل المحرك');
  assert.equal(p.count(), 0);
});

test('أحداث بعد ما الجلسة تخلص ما بتوصلش للشاشة', async () => {
  const p = mockPlugin();
  const seen = [];
  const s = await voice.startDictation({ onText: (t) => seen.push(t) });
  s.cancel();
  p.emit('partial', { text: 'متأخر' });
  assert.deepEqual(seen, []);
  assert.equal(p.count(), 0);
});

test('جلسة جديدة بتلغي القديمة', async () => {
  const p = mockPlugin();
  const seenA = [];
  await voice.startDictation({ onText: (t) => seenA.push(t) });
  await voice.startDictation({});
  p.emit('partial', { text: 'للجديدة بس' });
  assert.deepEqual(seenA, []);
  assert.ok(p.calls.includes('cancel'));
});

test('لو start فشلت: رسالة واضحة ومفيش listeners متعلقة', async () => {
  const p = mockPlugin({ startFails: true });
  await assert.rejects(() => voice.startDictation({}), /المايك/);
  assert.equal(p.count(), 0);
});

test('الجلسة لو وقفت لوحدها: onEnded بتوصل بالنص، وstop بعدها بترجع على طول', async () => {
  const p = mockPlugin({ stopHangs: true });
  let ended = null;
  const s = await voice.startDictation({ onEnded: (e) => { ended = e; } });
  p.emit('partial', { text: 'كلام' });
  p.emit('ended', { text: 'كلام كامل', reason: 'background' });
  assert.deepEqual(ended, { text: 'كلام كامل', reason: 'background' });
  assert.equal(s.text, 'كلام كامل');
});
