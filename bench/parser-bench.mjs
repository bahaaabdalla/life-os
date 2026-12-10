// بنشمارك فهم الكلام: بيشغّل المحلل على جمل حقيقية ويقارن بالإجابة الصح.
// تشغيل: TZ=Africa/Cairo node bench/parser-bench.mjs
import { readFileSync } from 'node:fs';
import { parseCapture } from '../www/js/parser.js';
import { prayerTimesFor } from '../www/js/prayer.js';

const corpus = JSON.parse(readFileSync(new URL('./corpus.json', import.meta.url), 'utf8'));
const settings = { lat: 31.4175, lng: 31.8144, method: 'Egyptian', asrHanafi: false };
const now = new Date(2026, 11, 10, 10, 0, 0);
const ctx = { now, prayerTimesFor: (d) => prayerTimesFor(d, settings) };
const p2 = (n) => String(n).padStart(2, '0');
const startOf = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

function dueSpec(it) {
  if (!it.due) return null;
  const d = new Date(it.due);
  const off = Math.round((startOf(d) - startOf(now)) / 86400000);
  return it.hasTime === false ? `D+${off}` : `D+${off} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function score(set) {
  const r = { utterances: set.length, fullyRight: 0, segRight: 0, items: 0, typeRight: 0, amt: 0, amtRight: 0, due: 0, dueRight: 0, fails: [] };
  for (const [text, exp] of set) {
    const got = parseCapture(text, ctx);
    let ok = got.length === exp.length;
    if (ok) r.segRight++;
    exp.forEach((e, i) => {
      const g = got[i] || {};
      r.items++;
      if (g.type === e.t) r.typeRight++; else ok = false;
      if (e.amt != null) { r.amt++; if (g.amount === e.amt) r.amtRight++; else ok = false; }
      if (e.due) {
        r.due++;
        const gs = dueSpec(g);
        // "D+0" بدون ساعة: نقبل أي ساعة في نفس اليوم (زي "بعد المغرب")
        const match = e.due.includes(' ') ? gs === e.due : gs && gs.split(' ')[0] === e.due;
        if (match) r.dueRight++; else ok = false;
      }
    });
    if (ok) r.fullyRight++; else r.fails.push({ text, exp: exp.map((e) => e.t + (e.amt ? ':' + e.amt : '') + (e.due ? '@' + e.due : '')).join(' | '), got: got.map((g) => g.type + (g.amount != null ? ':' + g.amount : '') + (g.due ? '@' + dueSpec(g) : '')).join(' | ') });
  }
  const pc = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 100);
  return { ...r, pct: { fully: pc(r.fullyRight, r.utterances), segments: pc(r.segRight, r.utterances), type: pc(r.typeRight, r.items), amount: pc(r.amtRight, r.amt), due: pc(r.dueRight, r.due) } };
}

export { corpus };
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
const out = {};
if (isMain) for (const k of ['dev', 'holdout']) out[k] = score(corpus[k]);
if (!isMain) { /* بيتستورد من الاختبارات */ }
else if (process.argv.includes('--json')) console.log(JSON.stringify({ dev: out.dev.pct, holdout: out.holdout.pct }));
else for (const k of ['dev', 'holdout']) {
  const s = out[k];
  console.log(`\n== ${k} (${s.utterances} جملة) ==`);
  console.log(`صح بالكامل ${s.pct.fully}% · التقسيم ${s.pct.segments}% · النوع ${s.pct.type}% · المبلغ ${s.pct.amount}% · المعاد ${s.pct.due}%`);
  if (process.argv.includes('-v')) s.fails.forEach((f) => console.log(`  ✗ ${f.text}\n      متوقع: ${f.exp}\n      طلع:   ${f.got}`));
}
