import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDay, buildUpcoming, notifId, taskNotifId } from '../www/js/schedule.js';
import { prayerTimesFor, nextPrayer } from '../www/js/prayer.js';
import { collectNotifications } from '../www/js/notify.js';
import { PROGRAMS, programById, programDayFor, sessionMinutes, targetLabel, EXERCISES, CATEGORIES } from '../www/js/data/workout.js';
import { azkarFor } from '../www/js/data/azkar.js';
import { QUESTIONS } from '../www/js/data/questions.js';

process.env.TZ = process.env.TZ || 'Africa/Cairo';

const S = {
  lat: 31.4175, lng: 31.8144, method: 'Egyptian', asrHanafi: false,
  sleepTime: '22:00', windDownMinutes: 45, napEnabled: true, napAfterDhuhr: 30, napMinutes: 30,
  waterGoal: 8, waterStart: '07:00', waterEnd: '20:00', waterEveryMinutes: 120, workoutTime: 'asr',
  notify: { prayer: true, azkar: true, plan: true, review: true, workout: true, nap: true, sleep: true, water: true, tasks: true },
};
const DAY = new Date(2026, 11, 7, 12, 0, 0);

test('مواقيت دمياط منطقية (ديسمبر)', () => {
  const p = prayerTimesFor(DAY, S);
  const hm = (d) => d.getHours() + d.getMinutes() / 60;
  assert.ok(hm(p.fajr) > 4.5 && hm(p.fajr) < 5.6, 'fajr ' + p.fajr);
  assert.ok(hm(p.dhuhr) > 11.4 && hm(p.dhuhr) < 12.2, 'dhuhr ' + p.dhuhr);
  assert.ok(hm(p.maghrib) > 16.5 && hm(p.maghrib) < 17.3, 'maghrib ' + p.maghrib);
  assert.ok(p.fajr < p.sunrise && p.sunrise < p.dhuhr && p.dhuhr < p.asr && p.asr < p.maghrib && p.maghrib < p.isha);
});

test('الصلاة الجاية بعد العشا = فجر بكرة', () => {
  const late = new Date(2026, 11, 7, 23, 0);
  const n = nextPrayer(late, S);
  assert.equal(n.key, 'fajr');
  assert.equal(n.at.getDate(), 8);
});

test('جدول يوم كامل: كل الأنواع موجودة ومترتبة', () => {
  const ev = buildDay(DAY, S, prayerTimesFor(DAY, S));
  const kinds = new Set(ev.map((e) => e.kind));
  for (const k of ['prayer', 'azkar', 'plan', 'review', 'workout', 'nap', 'sleep', 'water']) assert.ok(kinds.has(k), k);
  assert.equal(ev.filter((e) => e.kind === 'prayer').length, 5);
  assert.equal(ev.filter((e) => e.kind === 'water').length, 7); // 7,9,11,13,15,17,19
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i - 1].at <= ev[i].at);
  const sleep = ev.filter((e) => e.kind === 'sleep').map((e) => e.at.getHours() * 60 + e.at.getMinutes());
  assert.deepEqual(sleep, [21 * 60 + 15, 21 * 60 + 45]);
});

test('IDs فريدة على 3 أيام وأقل من حد أندرويد', () => {
  const ev = buildUpcoming(new Date(2026, 11, 7, 0, 1), S, (d) => prayerTimesFor(d, S), 3);
  const ids = ev.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => id > 1 && id < 2 ** 31));
});

test('نفس اليوم = نفس الـ ID (إعادة الجدولة ما تكررش)', () => {
  assert.equal(notifId(new Date(2026, 11, 7, 1), 10), notifId(new Date(2026, 11, 7, 23), 10));
  assert.notEqual(notifId(new Date(2026, 11, 7), 10), notifId(new Date(2026, 11, 8), 10));
});

test('قفل نوع إشعار بيشيله من الجدول', () => {
  const ev = buildDay(DAY, { ...S, notify: { ...S.notify, water: false, prayer: false } }, prayerTimesFor(DAY, S));
  assert.equal(ev.filter((e) => e.kind === 'water' || e.kind === 'prayer').length, 0);
});

test('المهام: المستقبلية بس، ومن غير المخلصة', () => {
  const now = new Date(2026, 11, 7, 10);
  const state = { settings: S, items: [
    { id: 'a', type: 'task', text: 'x', due: new Date(2026, 11, 7, 17).toISOString() },
    { id: 'b', type: 'task', text: 'y', due: new Date(2026, 11, 7, 9).toISOString() },
    { id: 'c', type: 'task', text: 'z', due: new Date(2026, 11, 8, 9).toISOString(), done: true },
    { id: 'd', type: 'idea', text: 'w' },
  ] };
  const list = collectNotifications(state, now);
  const tasks = list.filter((n) => n.extra.kind === 'task');
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].extra.itemId, 'a');
  assert.equal(tasks[0].id, taskNotifId({ id: 'a' }));
  assert.ok(list.length <= 120);
});

test('كل البرامج: كل يوم فيه جلسة وكل التمارين معرفة', () => {
  assert.ok(PROGRAMS.length >= 6);
  for (const p of PROGRAMS) {
    const n = p.days || 7;
    for (let d = 1; d <= n; d++) {
      const s = p.session(d);
      assert.ok(s.title && s.blocks.length, `${p.id} day ${d}`);
      for (const b of s.blocks) { assert.ok(EXERCISES[b.id], `${p.id}: ${b.id}`); assert.ok(b.sets >= 1 && b.target > 0); assert.ok(targetLabel(b)); }
      const m = sessionMinutes(s);
      assert.ok(m >= 3 && m <= 75, `${p.id} day ${d}: ${m} min`);
    }
  }
});

test('مكتبة التمارين: 30+ تمرين، كل واحد ليه أنيميشن وشرح وتصنيف', () => {
  const ids = Object.keys(EXERCISES);
  assert.ok(ids.length >= 30);
  const cats = new Set(CATEGORIES.map((c) => c.id));
  for (const id of ids) {
    const e = EXERCISES[id];
    assert.ok(cats.has(e.cat), id);
    assert.ok(['reps', 'hold', 'minutes'].includes(e.kind), id);
    assert.ok(e.how.length >= 2 && e.why, id);
    assert.ok(e.anim && e.anim.keys.length >= 1, id);
  }
});

test('رقم يوم البرنامج', () => {
  const p = programById('posture14');
  assert.equal(programDayFor('2026-12-07', '2026-12-07', p), 1);
  assert.equal(programDayFor('2026-12-07', '2026-12-20', p), 14);
  assert.equal(programDayFor('2026-12-07', '2026-12-21', p), 8);
  assert.equal(programDayFor('2026-12-07', '2026-12-01', p), 1);
  assert.equal(programDayFor('2026-12-07', '2026-12-30', programById('morning10')), 24);
  assert.equal(programById('nope').id, PROGRAMS[0].id);
});

test('الأذكار: صباح ومساء مختلفين', () => {
  const m = azkarFor('morning'), e = azkarFor('evening');
  assert.ok(m.find((z) => z.id === 'mulk').text.startsWith('أصبحنا'));
  assert.ok(e.find((z) => z.id === 'mulk').text.startsWith('أمسينا'));
  assert.ok(!m.find((z) => z.id === 'kalimat'));
  assert.ok(e.find((z) => z.id === 'kalimat'));
});

test('بنك الأسئلة: IDs فريدة', () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  assert.ok(QUESTIONS.length >= 60);
});

test('صور التمارين الحقيقية: كل صورة ليها تمرين، وملفاتها موجودة وصغيرة', async () => {
  const { PHOTOS } = await import('../www/js/data/photos.js');
  const { EXERCISES } = await import('../www/js/data/workout.js');
  const fs = await import('node:fs');
  const ids = Object.keys(PHOTOS);
  assert.ok(ids.length >= 15);
  for (const id of ids) {
    assert.ok(EXERCISES[id], `تمرين مش موجود: ${id}`);
    for (const i of [0, 1]) {
      const f = new URL(`../www/media/ex/${id}-${i}.webp`, import.meta.url);
      assert.ok(fs.existsSync(f), `ناقص: ${id}-${i}.webp`);
      assert.ok(fs.statSync(f).size < 40000, `كبير: ${id}-${i}.webp`);
    }
  }
});
