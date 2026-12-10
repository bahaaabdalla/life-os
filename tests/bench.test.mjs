// البنشماركات كاختبارات: لو دقة فهم الكلام نزلت عن الحد، الاختبار يفشل.
process.env.TZ = 'Africa/Cairo';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { score, corpus } = await import('../bench/parser-bench.mjs');

test('فهم الكلام: مجموعة التطوير ≥ 95% صح بالكامل', () => {
  const r = score(corpus.dev);
  assert.ok(r.pct.fully >= 95, JSON.stringify(r.fails, null, 1));
});

test('فهم الكلام: الجمل اللي ما اتلمستش (holdout) ≥ 88% صح بالكامل', () => {
  const r = score(corpus.holdout);
  assert.ok(r.pct.fully >= 88, JSON.stringify(r.fails, null, 1));
});
