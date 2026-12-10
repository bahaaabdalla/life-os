import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCapture, classify, splitSegments, extractAmount, normalize, extractDue } from '../www/js/parser.js';

// "الآن" ثابت: الاتنين 7 ديسمبر 2026 الساعة 10 الصبح
const NOW = new Date(2026, 11, 7, 10, 0, 0);
const prayerTimesFor = (d) => {
  const at = (h, m) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
  return { fajr: at(5, 5), dhuhr: at(11, 50), asr: at(14, 40), maghrib: at(17, 0), isha: at(18, 20) };
};
const ctx = { now: NOW, prayerTimesFor };
const hm = (iso) => { const d = new Date(iso); return [d.getDate(), d.getHours(), d.getMinutes()]; };

test('normalize: تشكيل وأرقام هندي وهمزات', () => {
  assert.equal(normalize('أَصْبَحْنَا ٥٠ جنيهًا'), 'اصبحنا 50 جنيها');
  assert.equal(normalize('فكرة'), 'فكره');
});

test('مصروف بمبلغ وتصنيف', () => {
  const it = classify('صرفت 150 جنيه على الغدا', ctx);
  assert.equal(it.type, 'expense');
  assert.equal(it.amount, 150);
  assert.equal(it.category, 'اكل وشرب');
});

test('مصروف بأرقام عربية وبالألف', () => {
  assert.equal(classify('دفعت ٣٠٠ ج بنزين', ctx).amount, 300);
  assert.equal(classify('دفعت ٣٠٠ ج بنزين', ctx).category, 'مواصلات');
  assert.equal(extractAmount(normalize('دفعت 2 الف ايجار')), 2000);
  assert.equal(extractAmount(normalize('دفعت الفين للسيرفر')), 2000);
  assert.equal(extractAmount(normalize('دفعت الف و500')), 1500);
});

test('دخل', () => {
  const it = classify('قبضت 5000 من العميل', ctx);
  assert.equal(it.type, 'income');
  assert.equal(it.amount, 5000);
});

test('اشتري (مستقبل) = مهمة مش مصروف', () => {
  assert.equal(classify('لازم اشتري خضار', ctx).type, 'task');
});

test('فكرة محتوى', () => {
  assert.equal(classify('فكرة فيديو عن الفرق بين الهوية البصرية والبراند', ctx).type, 'idea');
  assert.equal(classify('اعمل ريل عن كلاس اي', ctx).type, 'idea');
});

test('ميعاد تسليم فيديو لعميل = مهمة مش فكرة', () => {
  const it = classify('لازم اسلم فيديو العميل بكره الساعه 3', ctx);
  assert.equal(it.type, 'task');
  assert.deepEqual(hm(it.due), [8, 15, 0]);
});

test('مواعيد: بكرة الساعة 5 العصر', () => {
  const it = classify('كلم احمد بكره الساعه 5 العصر', ctx);
  assert.equal(it.type, 'task');
  assert.deepEqual(hm(it.due), [8, 17, 0]);
});

test('مواعيد: الساعة 9 الصبح بعد ما عدت = بكرة', () => {
  const r = extractDue(normalize('الساعه 9 الصبح'), ctx);
  assert.deepEqual([r.due.getDate(), r.due.getHours()], [8, 9]);
});

test('مواعيد: الساعة 8 من غير قرينة بعد 10 الصبح = 8 بالليل', () => {
  const r = extractDue(normalize('ابعت الفاتوره الساعه 8'), ctx);
  assert.deepEqual([r.due.getDate(), r.due.getHours()], [7, 20]);
});

test('مواعيد: الساعة 4 ونص', () => {
  const r = extractDue(normalize('الساعه 4 ونص'), ctx);
  assert.deepEqual([r.due.getHours(), r.due.getMinutes()], [16, 30]);
});

test('مواعيد: الساعة 7 الا ربع بالليل', () => {
  const r = extractDue(normalize('الساعه 7 الا ربع بالليل'), ctx);
  assert.deepEqual([r.due.getHours(), r.due.getMinutes()], [18, 45]);
});

test('مواعيد: الساعة خمسة بالكلام', () => {
  const r = extractDue(normalize('الساعه خمسه'), ctx);
  assert.equal(r.due.getHours(), 17);
});

test('مواعيد: بعد نص ساعة / بعد 20 دقيقة / بعد ساعتين', () => {
  assert.equal(extractDue(normalize('بعد نص ساعه'), ctx).due.getTime(), NOW.getTime() + 30 * 60000);
  assert.equal(extractDue(normalize('بعد 20 دقيقه'), ctx).due.getTime(), NOW.getTime() + 20 * 60000);
  assert.equal(extractDue(normalize('بعد ساعتين'), ctx).due.getTime(), NOW.getTime() + 120 * 60000);
});

test('مواعيد: بعد العصر / بعد الفجر (عدّى → بكرة)', () => {
  const a = extractDue(normalize('اروح الجيم بعد العصر'), ctx);
  assert.deepEqual([a.due.getDate(), a.due.getHours(), a.due.getMinutes()], [7, 15, 0]);
  const f = extractDue(normalize('اذاكر بعد الفجر'), ctx);
  assert.deepEqual([f.due.getDate(), f.due.getHours(), f.due.getMinutes()], [8, 5, 25]);
});

test('مواعيد: يوم الخميس', () => {
  const r = extractDue(normalize('اقابل العميل يوم الخميس الساعه 2'), ctx);
  assert.deepEqual([r.due.getDate(), r.due.getHours()], [10, 14]);
});

test('تقسيم كلام طويل لأكتر من عنصر', () => {
  const raw = 'لازم اكلم محمد بكره الساعه 5 وكمان صرفت 200 جنيه مواصلات وكمان فكره فيديو عن ازاي تعمل لاندينج بيدج بالذكاء الاصطناعي';
  const items = parseCapture(raw, ctx);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((i) => i.type), ['task', 'expense', 'idea']);
});

test('تقسيم على "و" + فعل', () => {
  const segs = splitSegments('اكلم احمد على الشغل وابعت الفاتوره للعميل');
  assert.equal(segs.length, 2);
  assert.equal(segs[1], 'ابعت الفاتوره للعميل');
});

test('تقسيم بأول حاجة / تاني حاجة', () => {
  const segs = splitSegments('اول حاجه اخلص التصميم تاني حاجه اروح الجيم');
  assert.deepEqual(segs, ['اخلص التصميم', 'اروح الجيم']);
});

test('ملاحظة عادية', () => {
  assert.equal(classify('النهارده الجو حلو', { now: NOW }).type, 'task'); // فيه "النهارده" = معاد
  assert.equal(classify('الموقع الجديد شكله حلو', { now: NOW }).type, 'note');
});

test('كلام فاضي ما يطلعش عناصر', () => {
  assert.equal(parseCapture('   ', ctx).length, 0);
});

// ——— v2.0 ———
test('v2: مبلغ + حاجة بنصرف عليها من غير فعل = مصروف', () => {
  const a = classify('تاكسي 75', ctx);
  assert.equal(a.type, 'expense'); assert.equal(a.amount, 75);
  assert.equal(classify('المحفظة فيها 500', ctx).type, 'note');
});
test('v2: "غدا" في المصري أكل مش بكرة', () => {
  const a = classify('غدا مع الشغل 180', ctx);
  assert.equal(a.type, 'expense'); assert.equal(a.due, undefined);
});
test('v2: فعل في الأول يخلي "الريل" مهمة مش فكرة', () => {
  assert.equal(classify('اصور الريل بكرة الصبح', ctx).type, 'task');
  assert.equal(classify('ريل عن غلطات المصممين', ctx).type, 'idea');
});
test('v2: حكاية عن اللي حصل النهارده = ملاحظة', () => {
  assert.equal(classify('النهاردة نمت متأخر وحاسس اني تعبان', ctx).type, 'note');
});
