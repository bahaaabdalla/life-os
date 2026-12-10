// بنشمارك السلاسة: بيبطّأ المعالج 4 مرات (زي موبايل متوسط)، وبيفتح شيت ويعمل سكرول،
// ويعدّ الفريمات. "فريم متقطع" = أطول من 50ms (العين بتحس بيه).
// تشغيل: node bench/smooth.cjs http://localhost:5173 [--json]
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2] || 'http://localhost:5173';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem('lifeos.v1', JSON.stringify({ settings: { onboarded: true }, items: Array.from({ length: 40 }, (_, i) => ({ id: 'i' + i, type: i % 3 ? 'task' : 'idea', text: 'مهمة تجريبية رقم ' + i, createdAt: new Date().toISOString(), due: new Date(Date.now() + i * 3600e3).toISOString(), hasTime: true })) })));
  await p.goto(url); await p.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const measure = (fn) => p.evaluate(async (src) => {
    const frames = []; let last = performance.now(); let run = true;
    const loop = (t) => { frames.push(t - last); last = t; if (run) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    await (new Function('return (' + src + ')()'))();
    run = false; await new Promise((r) => setTimeout(r, 50));
    const f = frames.slice(1);
    return { frames: f.length, avgMs: f.reduce((a, b) => a + b, 0) / f.length, janky: f.filter((x) => x > 50).length, worst: Math.max(...f) };
  }, fn.toString());
  const res = {};
  res.sheet = await measure(async () => { for (let i = 0; i < 3; i++) { document.querySelector('.nav .fab') && window.__lifeos.go('today'); document.querySelector('[data-action="capture-voice"]'); document.querySelector('#sheet').classList.add('open'); document.querySelector('#backdrop').classList.add('open'); await new Promise((r) => setTimeout(r, 450)); document.querySelector('#sheet').classList.remove('open'); document.querySelector('#backdrop').classList.remove('open'); await new Promise((r) => setTimeout(r, 450)); } });
  res.scroll = await measure(async () => { window.__lifeos.go('tasks'); await new Promise((r) => setTimeout(r, 300)); for (let y = 0; y < 2400; y += 60) { window.scrollTo(0, y); await new Promise((r) => requestAnimationFrame(r)); } });
  res.nav = await measure(async () => { for (const v of ['today', 'tasks', 'workout', 'more', 'today']) { window.__lifeos.go(v); await new Promise((r) => setTimeout(r, 500)); } });
  const all = Object.values(res);
  const out = { avgFps: Math.round(1000 / (all.reduce((a, r) => a + r.avgMs, 0) / all.length)), jankyFrames: all.reduce((a, r) => a + r.janky, 0), worstFrameMs: Math.round(Math.max(...all.map((r) => r.worst))), detail: Object.fromEntries(Object.entries(res).map(([k, r]) => [k, { fps: Math.round(1000 / r.avgMs), janky: r.janky, worst: Math.round(r.worst) }])) };
  console.log(JSON.stringify(out));
  await b.close();
})();
