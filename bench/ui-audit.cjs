// بنشمارك الواجهة: بيفتح كل شاشة على مقاس موبايل ويقيس:
//   • الزراير اللي أصغر من 44×44 (الحد الأدنى المريح للصباع، Apple HIG / Material 48dp)
//   • الزراير المدوّرة بالكامل (كبسولة/دايرة)، واللي زواياها مدورة ≥ 12px
//   • وقت فتح الشاشة (ms)، وعدد عناصر الصفحة، وأخطاء الـ console
// تشغيل: node bench/ui-audit.cjs http://localhost:5173 [--json]
const { chromium } = require('playwright');
const URL_ = process.argv[2] || 'http://localhost:5173';
const VIEWS = ['today', 'tasks', 'workout', 'more', 'money', 'goals', 'azkar', 'sleep', 'review', 'content', 'settings'];
const now = Date.now();
const seed = { settings: { onboarded: true, name: 'بهاء' }, items: [
  { id: 'a1', type: 'task', text: 'أكلم أحمد بخصوص العرض', due: new Date(now + 3 * 3600e3).toISOString(), hasTime: true, createdAt: new Date(now).toISOString(), star: true },
  { id: 'a2', type: 'task', text: 'أبعت الفاتورة للعميل', createdAt: new Date(now).toISOString() },
  { id: 'a5', type: 'task', text: 'أجدد اشتراك الدومين', due: new Date(now - 26 * 3600e3).toISOString(), hasTime: true, createdAt: new Date(now - 30 * 3600e3).toISOString() },
  { id: 'a3', type: 'idea', text: 'فيديو عن تسعير التصميم', createdAt: new Date(now).toISOString() },
  { id: 'a4', type: 'expense', text: 'بنزين', amount: 200, category: 'مواصلات', createdAt: new Date(now).toISOString() } ],
  goals: [{ id: 'g1', title: 'لابتوب جديد', horizon: 'short', target: 30000, saved: [{ id: 's', amount: 5000, at: new Date(now).toISOString() }] }] };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript((s) => { if (!localStorage.getItem('lifeos.v1')) localStorage.setItem('lifeos.v1', JSON.stringify(s)); }, seed);
  await p.goto(URL_); await p.waitForTimeout(900);
  const out = { views: {}, totals: { interactive: 0, small: 0, pill: 0, rounded12: 0 } };
  const audit = () => {
    const els = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button]')]
      .filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('.hidden'); });
    let small = 0, pill = 0, r12 = 0; const smallList = [];
    for (const e of els) {
      const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
      const rad = parseFloat(cs.borderTopLeftRadius) || 0;
      if (Math.min(r.width, r.height) < 43.5) { small++; smallList.push((e.className || e.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
      if (rad >= Math.min(r.width, r.height) / 2 - 1) pill++;
      if (rad >= 12 || rad >= Math.min(r.width, r.height) / 2 - 1) r12++;
    }
    return { interactive: els.length, small, pill, rounded12: r12, dom: document.getElementsByTagName('*').length, smallList: [...new Set(smallList)].slice(0, 8) };
  };
  const times = [];
  for (const v of VIEWS) {
    const t = await p.evaluate((v) => { const t0 = performance.now(); window.__lifeos.go(v); return performance.now() - t0; }, v);
    times.push(t);
    await p.waitForTimeout(450);
    const a = await p.evaluate(audit);
    out.views[v] = { ...a, renderMs: Math.round(t * 10) / 10 };
    for (const k of ['interactive', 'small', 'pill', 'rounded12']) out.totals[k] += a[k];
  }
  // شاشة التسجيل بالصوت (على المتصفح بنحاكي Web Speech عشان الشاشة تفتح)
  await p.evaluate(() => { window.__lifeos.go('today'); });
  const T = out.totals;
  out.summary = {
    interactive: T.interactive,
    smallTargetsPct: Math.round((T.small / T.interactive) * 1000) / 10,
    pillPct: Math.round((T.pill / T.interactive) * 1000) / 10,
    rounded12Pct: Math.round((T.rounded12 / T.interactive) * 1000) / 10,
    avgRenderMs: Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10,
    maxRenderMs: Math.round(Math.max(...times) * 10) / 10,
    consoleErrors: errors.length,
  };
  if (process.argv.includes('--json')) console.log(JSON.stringify(out.summary));
  else { for (const [v, a] of Object.entries(out.views)) console.log(v.padEnd(9), `عناصر ${a.interactive} · صغيرة ${a.small} · كبسولة ${a.pill} · ${a.renderMs}ms`, a.smallList.join(' | ')); console.log(JSON.stringify(out.summary, null, 2)); console.log(errors.slice(0, 5)); }
  await b.close();
})();
