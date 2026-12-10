import { store, todayKey } from './store.js';
import { parseCapture, classify, TYPE_META, fmtTime, dayLabel, arabicPrayerName, normalize, expenseCategory } from './parser.js';
import { prayerTimesFor, nextPrayer, PRAYER_KEYS, CITIES, METHODS } from './prayer.js';
import { buildDay } from './schedule.js';
import { initNotifications, syncNotifications, onNotificationAction, requestPermission, permissionState, exactAlarmState, testNotification, isNative } from './notify.js';
import { startDictation, voiceAvailable, speak, stopSpeaking, ttsAvailable } from './voice.js';
import { azkarFor } from './data/azkar.js';
import { CATEGORIES, EXERCISES, PROGRAMS, programById, targetLabel, sessionMinutes, programDayFor } from './data/workout.js';
import { QUESTIONS, QUESTION_CATEGORIES } from './data/questions.js';
import { showExercise, exerciseThumb } from './media.js';
import { hasPhoto, PHOTO_SOURCE } from './data/photos.js';
import { ICON } from './icons.js';

export const VERSION = '2.1.0';

// ———————————————————————— أدوات ————————————————————————
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtMoney = (n) => (n == null || isNaN(n) ? '—' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const vibrate = (p) => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch {} };
const ctx = () => ({ now: new Date(), prayerTimesFor: (d) => prayerTimesFor(d, store.settings()) });
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const parseTime = (hm) => { const [h, m] = (hm || '22:00').split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return d; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pct = (a, b) => (b ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
const plural = (n, one, two, many) => (n === 1 ? one : n === 2 ? two : `${n} ${many}`);

const ui = {
  view: 'today', filter: 'all', search: '', showDone: false,
  azkarTab: null, wTab: 'today', libCat: 'posture',
  contentCat: 'all', qIndex: null,
  rec: null, review: null, player: null, sheetStop: null, moneyTab: 'out',
};
const SUBVIEWS = ['azkar', 'goals', 'review', 'money', 'sleep', 'content', 'settings'];

// ———————————————————————— التنقل ————————————————————————
let enterTimer;
function go(view) {
  ui.view = view;
  closeSheet();
  const app = $('#app');
  app.classList.remove('enter');
  render();
  void app.offsetWidth; // يعيد تشغيل أنيميشن الدخول
  app.classList.add('enter');
  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => app.classList.remove('enter'), 1100);
  window.scrollTo({ top: 0 });
}

function renderNav() {
  const labels = { today: 'اليوم', tasks: 'المهام', workout: 'التمرين', more: 'المزيد' };
  const active = SUBVIEWS.includes(ui.view) ? 'more' : ui.view;
  document.querySelectorAll('[data-nav]').forEach((b) => {
    const v = b.dataset.nav;
    b.innerHTML = ICON[v] + `<span>${labels[v]}</span>`;
    b.classList.toggle('on', active === v);
    b.setAttribute('aria-current', active === v ? 'page' : 'false');
  });
  $('.nav .fab').innerHTML = ICON.mic;
  // النقطة السايلة ورا التاب المختار (الفاب في النص رقم 2)
  const inner = $('.nav-inner');
  let blob = inner.querySelector('.nav-blob');
  if (!blob) { blob = document.createElement('i'); blob.className = 'nav-blob'; inner.prepend(blob); }
  const idx = { today: 0, tasks: 1, workout: 3, more: 4 }[active] ?? 0;
  if (inner.style.getPropertyValue('--i') !== String(idx)) {
    if (inner.style.getPropertyValue('--i') !== '') { inner.classList.add('moving'); setTimeout(() => inner.classList.remove('moving'), 180); }
    inner.style.setProperty('--i', idx);
  }
}

function render() {
  const v = ui.view;
  const views = { today: viewToday, tasks: viewTasks, workout: viewWorkout, more: viewMore, azkar: viewAzkar, goals: viewGoals, review: viewReview, money: viewMoney, sleep: viewSleep, content: viewContent, settings: viewSettings };
  $('#app').innerHTML = (views[v] || viewToday)();
  renderNav();
  if (v === 'settings') hydrateSettings();
}

const head = (title, sub = '', btn = '') => `<header class="head"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${btn}</header>`;
const backBtn = (to = 'more') => `<button class="icon-btn" data-nav-to="${to}" aria-label="رجوع">${ICON.back}</button>`;
const secTitle = (t, aside = '') => `<div class="sec-title"><h2>${t}</h2>${aside ? `<span class="aside">${aside}</span>` : ''}</div>`;

// ———————————————————————— حسابات ————————————————————————
function greeting(now) {
  const h = now.getHours();
  if (h < 4) return 'نام بدري، بكرة أحلى';
  if (h < 12) return 'صباح الخير';
  if (h < 17) return 'نهارك سعيد';
  return 'مساء الخير';
}
function hijri(d) {
  try { return new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', { day: 'numeric', month: 'long' }).format(d); } catch { return ''; }
}
function countdown(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60), mm = m % 60;
  if (h === 0) return `بعد ${mm} دقيقة`;
  return `بعد ${h} س${mm ? ' و' + mm + ' د' : ''}`;
}
function dayScore(day, s) {
  const prayers = PRAYER_KEYS.filter((k) => day.prayers?.[k]).length;
  const foodN = Object.values(day.food || {}).filter(Boolean).length;
  const parts = [prayers / 5, Math.min(1, (day.water || 0) / (s.waterGoal || 8)), day.azkarM ? 1 : 0, day.azkarE ? 1 : 0, day.workout ? 1 : 0, Math.min(1, foodN / 3)];
  const weights = [3, 1, 1, 1, 1.5, 1];
  const total = parts.reduce((a, p, i) => a + p * weights[i], 0);
  return Math.round((total / weights.reduce((a, b) => a + b, 0)) * 100);
}
/** عدد الأيام المتتالية اللي الشرط اتحقق فيها (النهارده بيتحسب لو اتحقق، وإلا بنبدأ من امبارح) */
function streak(pred) {
  const days = store.get().days;
  let d = new Date(), n = 0;
  if (!pred(days[todayKey(d)] || {})) d = addDays(d, -1);
  while (n < 3650 && pred(days[todayKey(d)] || {})) { n++; d = addDays(d, -1); }
  return n;
}
const PRED = {
  prayers: (d) => PRAYER_KEYS.every((k) => d.prayers?.[k]),
  workout: (d) => !!d.workout,
  azkar: (d) => !!(d.azkarM && d.azkarE),
  water: (d) => (d.water || 0) >= (store.settings().waterGoal || 8),
};
function tasksForToday(items, now) {
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  return items.filter((i) => i.type === 'task' && !i.done && (!i.due || new Date(i.due) <= end))
    .sort((a, b) => (a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity));
}
function currentWorkout() {
  const s = store.settings();
  const program = programById(s.programId);
  const n = programDayFor(s.programStart, todayKey(), program);
  const session = program.session(n);
  return { program, n, session, minutes: sessionMinutes(session) };
}
// ——— النوم ———
const minsFromNoon = (d) => (d.getHours() * 60 + d.getMinutes() - 720 + 1440) % 1440;
function sleepOpen() { const l = store.get().sleep; const last = l[l.length - 1]; return last && !last.wake ? last : null; }
function sleepNights(n = 7) { return store.get().sleep.filter((x) => x.wake).slice(-n).reverse(); }
function sleepHours(x) { return (new Date(x.wake) - new Date(x.bed)) / 3600000; }
function onTime(x) { return minsFromNoon(new Date(x.bed)) <= minsFromNoon(parseTime(store.settings().sleepTime)) + 15; }
const fmtHours = (h) => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return `${hh}:${String(mm).padStart(2, '0')}`; };

// ———————————————————————— اليوم ————————————————————————
/** أهم خطوة جاية دلوقتي: حاجة واحدة بس، بزرار واحد */
function nextAction(now, s, day, pt, items) {
  const open = sleepOpen();
  if (open && now.getHours() >= 3 && now.getHours() < 12) return { icon: ICON.sunrise, label: 'صباح الخير', title: 'صحيت؟ سجّل الصحيان', action: 'wake' };
  // صلاة دخل وقتها ولسه ما اتعلّمتش (خلال ساعتين)
  const due = PRAYER_KEYS.filter((k) => pt[k] <= now && now - pt[k] < 2 * 3600000 && !day.prayers?.[k]).pop();
  if (due) return { icon: ICON.beads, label: `وقت ${arabicPrayerName(due)}`, title: `صليت ${arabicPrayerName(due)}؟`, action: 'toggle-prayer', k: due };
  const overdue = items.filter((i) => i.type === 'task' && !i.done && i.due && new Date(i.due) < now && !sameDay(new Date(i.due), now));
  if (overdue.length) return { icon: ICON.tasks, label: 'متأخر', title: overdue.length === 1 ? 'مهمة متأخرة، انقلها للنهارده' : `${plural(overdue.length, '', 'مهمتين متأخرين', 'مهام متأخرة')}، انقلهم للنهارده`, action: 'roll-overdue' };
  const soon = items.filter((i) => i.type === 'task' && !i.done && i.due && i.hasTime !== false && new Date(i.due) > now && new Date(i.due) - now < 3 * 3600000)
    .sort((a, b) => new Date(a.due) - new Date(b.due))[0];
  if (soon) return { icon: ICON.timer, label: `${fmtTime(new Date(soon.due))} · ${countdown(new Date(soon.due) - now)}`, title: soon.text, action: 'edit', id: soon.id };
  if (now >= addMinutes(pt.fajr, 10) && now.getHours() < 12 && !day.azkarM) return { icon: ICON.sunrise, label: 'خمس دقايق', title: 'أذكار الصباح', action: 'open-azkar', tab: 'morning' };
  if (now >= addMinutes(pt.asr, 10) && now < pt.isha && !day.azkarE) return { icon: ICON.moon, label: 'قبل المغرب', title: 'أذكار المساء', action: 'open-azkar', tab: 'evening' };
  const wAt = s.workoutTime && s.workoutTime !== 'asr' ? parseTime(s.workoutTime) : addMinutes(pt.asr, 40);
  if (!day.workout && now >= wAt && now.getHours() < 22 && !currentWorkout().session.rest) return { icon: ICON.workout, label: `${currentWorkout().minutes} دقيقة`, title: 'تمرين النهارده جاهز', action: 'player-start' };
  const goal = s.waterGoal || 8;
  const [ws, we] = [parseTime(s.waterStart || '07:00'), parseTime(s.waterEnd || '20:00')];
  const expected = now < ws ? 0 : Math.min(goal, Math.ceil(((Math.min(now, we) - ws) / Math.max(1, we - ws)) * goal));
  if ((day.water || 0) < expected - 1) return { icon: ICON.water, label: `${day.water || 0} من ${goal}`, title: 'اشرب كوباية مية', action: 'water-add' };
  return null;
}
const addMinutes = (d, m) => new Date(d.getTime() + m * 60000);

function viewToday() {
  const now = new Date();
  const s = store.settings();
  const day = store.day();
  const pt = prayerTimesFor(now, s);
  const np = nextPrayer(now, s);
  const items = store.get().items;
  const todays = tasksForToday(items, now);
  const top = items.filter((i) => i.type === 'task' && !i.done && i.star).slice(0, 3);
  const rest = todays.filter((i) => !i.star);
  const overdueN = todays.filter((i) => i.due && new Date(i.due) < now && !sameDay(new Date(i.due), now)).length;
  const score = dayScore(day, s);
  const name = s.name ? '، ' + esc(s.name) : '';
  const dateLine = now.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }) + ' · ' + hijri(now);
  const na = nextAction(now, s, day, pt, items);

  // التايملاين
  const ev = buildDay(now, s, pt).filter((e) => e.kind !== 'water' && e.kind !== 'prayer');
  const timedTasks = items.filter((i) => i.type === 'task' && !i.done && i.due && i.hasTime !== false && sameDay(new Date(i.due), now))
    .map((i) => ({ kind: 'task', at: new Date(i.due), title: i.text }));
  const tl = [...ev.map((e) => ({ kind: e.kind, at: e.at, title: e.title.replace(/[\s]*[^\s؀-ۿ\w.…]+$/u, '') })), ...timedTasks].sort((a, b) => a.at - b.at);
  let nowMarked = false;
  let nextTl = null;
  const tlHtml = tl.map((e) => {
    const past = e.at < now;
    let cls = past ? 'past' : '';
    if (!past && !nowMarked) { cls = 'now'; nowMarked = true; nextTl = e; }
    return `<div class="tl-item ${cls} k-${e.kind}"><span class="tm">${fmtTime(e.at)}</span><i class="dot"></i><span class="ev">${esc(e.title)}</span></div>`;
  }).join('');

  const waterGoal = s.waterGoal || 8;
  const water = day.water || 0;
  const w = currentWorkout();
  const food = day.food || {};
  const FOOD = [['breakfast', 'فطار صحي'], ['protein', 'بروتين'], ['veg', 'خضار وفاكهة'], ['noSugar', 'من غير سكريات'], ['earlyDinner', 'عشا خفيف بدري']];
  const open = sleepOpen();
  const last = sleepNights(1)[0];

  const streaks = [['prayers', 'الصلاة كاملة'], ['workout', 'تمرين'], ['azkar', 'الأذكار'], ['water', 'المية']]
    .map(([k, l]) => [streak(PRED[k]), l]).filter(([n]) => n > 0);
  const naAttrs = na ? Object.entries({ k: na.k, id: na.id, tab: na.tab }).filter(([, v]) => v).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ') : '';

  return `
  ${head(`${greeting(now)}${name}`, dateLine, `<button class="icon-btn" data-nav-to="settings" aria-label="الإعدادات">${ICON.gear}</button>`)}

  ${na ? `<button class="now-card" data-action="${na.action}" ${naAttrs}>
    <span class="nc-ic">${na.icon}</span>
    <span><span class="nc-l">${esc(na.label)}</span><span class="nc-t">${esc(na.title)}</span></span>
    <span class="nc-go">${ICON.back}</span></button>` : ''}

  <section class="prayer">
    <div class="prayer-top">
      <div><div class="lbl">الصلاة الجاية</div><div class="name">${arabicPrayerName(np.key)}</div></div>
      <div class="when"><div class="time">${fmtTime(np.at)}</div><div class="count" data-countdown="${np.at.getTime()}">${countdown(np.at - now)}</div></div>
    </div>
    <div class="prayers">
      ${PRAYER_KEYS.map((k) => `<button class="pr ${day.prayers?.[k] ? 'done' : ''} ${np.key === k && sameDay(np.at, now) ? 'next' : ''}" data-action="toggle-prayer" data-k="${k}" aria-pressed="${!!day.prayers?.[k]}" aria-label="صليت ${arabicPrayerName(k)}">
        <span class="n">${arabicPrayerName(k)}</span><span class="t">${fmtTime(pt[k]).replace(/ [صم]$/, '')}</span><span class="box">${ICON.check}</span></button>`).join('')}
    </div>
  </section>

  <form class="capture" data-form="quick">
    <input name="q" autocomplete="off" placeholder="اكتب: مهمة، فكرة، صرفت 50…" enterkeyhint="send" aria-label="سجّل بسرعة" />
    <button type="button" class="mic" data-action="capture-voice" aria-label="سجّل بصوتك">${ICON.mic}</button>
  </form>

  <section class="sec">
    ${secTitle('النهارده', overdueN ? `<button class="link" data-action="roll-overdue">انقل ${overdueN} متأخر للنهارده</button>` : top.length ? `<span>★ ${top.length} من 3</span>` : '')}
    ${top.map(rowHtml).join('')}
    ${rest.slice(0, 7).map(rowHtml).join('')}
    ${rest.length > 7 ? `<div style="margin-top:8px"><button class="link" data-nav-to="tasks">كل المهام (${rest.length})</button></div>` : ''}
    ${!top.length && !rest.length ? `<div class="empty"><b>مفيش مهام النهارده</b>دوس المايك وقول اللي في دماغك، وأنا أرتبه.</div>`
      : !top.length ? `<p class="faint small" style="margin:8px 4px 0">علّم ★ على أهم 3. لو خلصتهم بس، يبقى يومك نجح.</p>` : ''}
  </section>

  <section class="sec">
    ${secTitle('عاداتك')}
    <div class="habits">
      <button class="habit ${water >= waterGoal ? 'ok' : ''}" data-action="water-add" aria-label="شربت كوباية مية">
        <span class="hl">${ICON.water} المية</span><span class="hv num">${water}<small> من ${waterGoal}</small></span>
        <span class="drops">${Array.from({ length: waterGoal }, (_, i) => `<i class="${i < water ? 'on' : ''}"></i>`).join('')}</span>
      </button>
      <button class="habit ${day.workout ? 'ok' : ''}" data-nav-to="workout">
        <span class="hl">${ICON.workout} التمرين</span><span class="hv">${day.workout ? 'خلص' : w.session.rest ? 'راحة' : `${w.minutes}<small> دقيقة</small>`}</span>
        <span class="faint small">${esc(w.program.short)} · يوم ${w.n}${w.program.days ? ' من ' + w.program.days : ''}</span>
      </button>
      <button class="habit ${day.azkarM ? 'ok' : ''}" data-action="open-azkar" data-tab="morning">
        <span class="hl">${ICON.sunrise} أذكار الصباح</span><span class="hv">${day.azkarM ? 'تمت' : 'ابدأ'}</span>
      </button>
      <button class="habit ${day.azkarE ? 'ok' : ''}" data-action="open-azkar" data-tab="evening">
        <span class="hl">${ICON.moon} أذكار المساء</span><span class="hv">${day.azkarE ? 'تمت' : 'ابدأ'}</span>
      </button>
      <button class="habit ${last && !open && onTime(last) ? 'ok' : ''}" data-action="${open ? 'wake' : 'bed'}">
        <span class="hl">${open ? ICON.sunrise : ICON.bed} ${open ? 'صحيت؟' : 'النوم'}</span>
        <span class="hv">${open ? 'سجّل' : last ? `${fmtHours(sleepHours(last))}<small> ساعة</small>` : 'رايح أنام'}</span>
        <span class="faint small">${open ? `نمت ${fmtTime(new Date(open.bed))}` : `دوس قبل ما تنام · معادك ${fmtTime(parseTime(s.sleepTime))}`}</span>
      </button>
      <button class="habit" data-nav-to="sleep">
        <span class="hl">${ICON.chart} نومك</span><span class="hv">${last ? (onTime(last) ? 'في معادك' : 'متأخر') : '—'}</span>
        <span class="faint small">آخر 7 ليالي</span>
      </button>
    </div>
    <div class="faint small" style="margin:16px 4px 8px">الأكل النهارده</div>
    <div class="chips">${FOOD.map(([k, l]) => `<button class="chip ${food[k] ? 'on ok' : ''}" data-action="toggle-food" data-k="${k}" aria-pressed="${!!food[k]}">${food[k] ? '✓ ' : ''}${l}</button>`).join('')}</div>
  </section>

  <section class="sec band">
    <div class="score-line">
      <div class="ring" style="--p:${score}"><span>${score}<small>%</small></span></div>
      <div style="flex:1"><b>${score >= 80 ? 'يوم ممتاز' : score >= 50 ? 'ماشي كويس، كمّل' : 'لسه بدري، يلا بينا'}</b>
      <div class="faint small">الصلاة، والمية، والأذكار، والتمرين، والأكل</div></div>
    </div>
    ${streaks.length ? `<div class="streaks" style="margin-top:14px">${streaks.map(([n, l]) => `<div class="streak">${ICON.flame}<b>${n}</b><span>${n === 1 ? 'يوم' : 'أيام'} ${l}</span></div>`).join('')}</div>` : ''}
  </section>

  <details class="sec plan" ${ui.planOpen ? 'open' : ''}>
    <summary data-action="plan-toggle">${secTitle('خطة اليوم', `${nextTl ? `<span>الجاي: ${esc(nextTl.title)} ${fmtTime(nextTl.at)}</span>` : ''}<span class="chev-d">${ICON.back}</span>`)}</summary>
    <div>${tlHtml}</div>
  </details>`;
}

function rowHtml(it) {
  const now = new Date();
  const meta = [];
  if (it.type === 'task' && it.due) {
    const d = new Date(it.due);
    const over = !it.done && d < now && !(it.hasTime === false && sameDay(d, now));
    meta.push(`<span class="${over ? 'overdue' : ''}">${dayLabel(d, now)}${it.hasTime !== false ? ' ' + fmtTime(d) : ''}</span>`);
  }
  if (it.type !== 'task') meta.push(`<span class="tag ${it.type}">${TYPE_META[it.type].label}</span>`);
  if (it.goalId) { const g = store.get().goals.find((x) => x.id === it.goalId); if (g) meta.push(`<span>${ICON.target.replace('<svg', '<svg width="13" height="13" style="display:inline;vertical-align:-2px"')} ${esc(g.title)}</span>`); }
  if (it.question) meta.push(`<span>جواب: ${esc(it.question.slice(0, 44))}${it.question.length > 44 ? '…' : ''}</span>`);
  if (it.category && (it.type === 'expense' || it.type === 'income')) meta.push(`<span>${esc(it.category)}</span>`);
  if (it.source === 'voice') meta.push('<span>بالصوت</span>');
  const lead = it.type === 'task' ? `<button class="check ${it.done ? 'on' : ''}" data-action="toggle-done" data-id="${it.id}" aria-label="خلصت" aria-pressed="${!!it.done}">${ICON.check}</button>` : '';
  const trail = (it.type === 'expense' || it.type === 'income')
    ? `<span class="amt" style="color:var(--${it.type === 'expense' ? 'red-ink' : 'ok'})">${it.type === 'expense' ? '−' : '+'}${fmtMoney(it.amount)}</span>`
    : it.type === 'task' && !it.done ? `<button class="star ${it.star ? 'on' : ''}" data-action="star" data-id="${it.id}" aria-label="من أهم 3" aria-pressed="${!!it.star}">${it.star ? '★' : '☆'}</button>` : '';
  return `<div class="row ${it.done ? 'done' : ''}">${lead}
    <div class="body" data-action="edit" data-id="${it.id}" role="button" tabindex="0"><div class="txt">${esc(it.text)}</div>${meta.length ? `<div class="meta">${meta.join('')}</div>` : ''}</div>${trail}</div>`;
}

// ———————————————————————— المهام ————————————————————————
function viewTasks() {
  const all = store.get().items;
  const f = ui.filter;
  const q = normalize(ui.search);
  const isMoney = (i) => i.type === 'expense' || i.type === 'income';
  const filters = [['all', 'الكل'], ['task', 'المهام'], ['idea', 'الأفكار'], ['money', 'الفلوس'], ['note', 'ملاحظات']];
  const match = (i, k) => (k === 'all' ? true : k === 'money' ? isMoney(i) : i.type === k);
  const count = (k) => all.filter((i) => match(i, k) && !i.done).length;
  let items = all.filter((i) => match(i, f));
  if (q) items = items.filter((i) => normalize(i.text + ' ' + (i.question || '')).includes(q));

  let body = '';
  if (!items.length) {
    body = `<div class="pad"><div class="empty"><b>${q ? 'مفيش نتايج' : 'فاضي'}</b>${q ? 'جرّب كلمة تانية.' : 'أي حاجة تسجلها هتنزل هنا متصنفة لوحدها.'}</div></div>`;
  } else if (f === 'task' || f === 'all') {
    const now = new Date();
    const end = new Date(now); end.setHours(23, 59, 59, 999);
    const tasks = items.filter((i) => i.type === 'task');
    const groups = [
      ['متأخرة', tasks.filter((i) => !i.done && i.due && new Date(i.due) < now && !sameDay(new Date(i.due), now))],
      ['النهارده', tasks.filter((i) => !i.done && i.due && sameDay(new Date(i.due), now))],
      ['جاية', tasks.filter((i) => !i.done && i.due && new Date(i.due) > end).sort((a, b) => new Date(a.due) - new Date(b.due))],
      ['من غير معاد', tasks.filter((i) => !i.done && !i.due)],
    ];
    for (const [label, list] of groups) if (list.length) body += `<div class="group-label">${label} · ${list.length}</div><div class="pad">${list.map(rowHtml).join('')}</div>`;
    if (f === 'all') {
      const others = items.filter((i) => i.type !== 'task');
      if (others.length) body += `<div class="group-label">أفكار وفلوس وملاحظات · ${others.length}</div><div class="pad">${others.slice(0, 80).map(rowHtml).join('')}</div>`;
    }
    const done = tasks.filter((i) => i.done);
    if (done.length) {
      body += `<div class="pad" style="margin-top:12px"><button class="link" data-action="toggle-show-done">${ui.showDone ? 'اخفي' : 'اعرض'} اللي خلص (${done.length})</button></div>`;
      if (ui.showDone) body += `<div class="pad">${done.slice(0, 60).map(rowHtml).join('')}</div>`;
    }
  } else {
    if (f === 'money') body += `<div class="pad" style="padding-top:12px"><button class="link" data-nav-to="money">ملخص الشهر والميزانية</button></div>`;
    body += `<div class="pad">${items.slice(0, 200).map(rowHtml).join('')}</div>`;
  }

  return `
  ${head('المهام والأفكار', 'كل اللي سجلته، متصنف لوحده')}
  <div class="capture" style="padding-top:0"><input type="search" data-input="search" placeholder="دوّر…" value="${esc(ui.search)}" aria-label="بحث" /></div>
  <div class="seg">${filters.map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-action="filter" data-k="${k}">${l}${count(k) ? ' ' + count(k) : ''}</button>`).join('')}</div>
  ${body}`;
}

// ———————————————————————— التمرين ————————————————————————
function viewWorkout() {
  const tab = ui.wTab;
  const seg = `<div class="seg">${[['today', 'النهارده'], ['lib', 'المكتبة'], ['programs', 'البرامج']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-action="w-tab" data-k="${k}">${l}</button>`).join('')}</div>`;
  const body = tab === 'lib' ? workoutLibrary() : tab === 'programs' ? workoutPrograms() : workoutToday();
  return `${head('التمرين', `${Object.keys(EXERCISES).length} تمرين · ${PROGRAMS.length} برامج · من البيت`)}${seg}${body}`;
}

function workoutToday() {
  const s = store.settings();
  const { program, n, session, minutes } = currentWorkout();
  const day = store.day();
  const doneMap = day.workoutDone || {};
  const doneCount = session.blocks.filter((_, i) => doneMap[i]).length;
  const days = store.get().days;
  let bar;
  if (program.days) {
    const start = new Date(s.programStart + 'T00:00:00');
    bar = `<div class="days" style="grid-template-columns:repeat(${program.days},1fr)">${Array.from({ length: program.days }, (_, i) => {
      const dd = days[todayKey(addDays(start, i))];
      return `<i class="${dd && dd.workout ? 'done' : ''} ${i + 1 === n ? 'today' : ''}"></i>`;
    }).join('')}</div>`;
  } else {
    bar = `<div class="days" style="grid-template-columns:repeat(7,1fr)">${Array.from({ length: 7 }, (_, i) => {
      const k = todayKey(addDays(new Date(), i - 6)); const dd = days[k];
      return `<i class="${dd && dd.workout ? 'done' : ''} ${i === 6 ? 'today' : ''}"></i>`;
    }).join('')}</div><div class="faint tiny" style="margin-top:4px">آخر 7 أيام</div>`;
  }
  return `
  <section class="sec band prog-head" style="margin-top:0">
    <div class="faint small">${esc(program.name)}</div>
    <div class="big">يوم ${n}${program.days ? ' من ' + program.days : ''} · ${esc(session.title)}</div>
    <div class="muted small">حوالي ${minutes} دقيقة · ${session.blocks.length} تمارين${doneCount ? ` · خلصت ${doneCount}` : ''}</div>
    ${bar}
    <div class="btn-row" style="margin-top:16px">
      <button class="btn primary" data-action="player-start">${ICON.play} ${day.workout ? 'اعمله تاني' : doneCount ? 'كمّل التمرين' : 'ابدأ التمرين'}</button>
    </div>
  </section>
  <section class="sec">
    ${secTitle('تمارين النهارده', 'دوس على أي تمرين تشوفه')}
    ${session.blocks.map((bl, i) => {
      const ex = EXERCISES[bl.id];
      return `<div class="ex-row">
        <button class="ex-thumb" data-action="ex-info" data-id="${bl.id}" aria-label="${esc(ex.name)}">${exerciseThumb(bl.id, ex)}</button>
        <button style="text-align:start" data-action="ex-info" data-id="${bl.id}"><span class="ex-name">${esc(ex.name)}</span><span class="ex-target">${targetLabel(bl)}</span></button>
        <button class="check ${doneMap[i] ? 'on' : ''}" data-action="ex-done" data-i="${i}" aria-label="خلصت التمرين ده" aria-pressed="${!!doneMap[i]}">${ICON.check}</button>
      </div>`;
    }).join('')}
    <div class="btn-row" style="margin-top:18px"><button class="btn ${day.workout ? 'sky' : ''}" data-action="workout-done">${day.workout ? `${ICON.check} اتسجل إنك اتمرنت` : 'علّم إنه خلص'}</button></div>
    <p class="faint small" style="margin-top:14px">لو حسيت بألم حاد أو تنميل في إيدك، وقف واستشير أخصائي علاج طبيعي.</p>
  </section>`;
}

function workoutLibrary() {
  const cat = ui.libCat;
  const list = Object.entries(EXERCISES).filter(([, e]) => e.cat === cat);
  const c = CATEGORIES.find((x) => x.id === cat);
  return `
  <div class="scroller" style="padding-top:14px">${CATEGORIES.map((x) => `<button class="chip ${x.id === cat ? 'on' : ''}" data-action="lib-cat" data-k="${x.id}">${x.name}</button>`).join('')}</div>
  <section class="sec" style="border-top:0;padding-top:10px">
    ${secTitle(esc(c.name), `${list.length} تمارين · ${esc(c.hint)}`)}
    <div class="lib">${list.map(([id, e]) => `<button data-action="ex-info" data-id="${id}"><span class="ex-thumb">${exerciseThumb(id, e)}</span><span>${esc(e.name)}</span></button>`).join('')}</div>
  </section>`;
}

function workoutPrograms() {
  const s = store.settings();
  return `<section class="sec" style="border-top:0">
    ${secTitle('اختار برنامجك', 'بيبدأ من النهارده')}
    <div class="prog-list">${PROGRAMS.map((p) => `<button class="${p.id === s.programId ? 'on' : ''}" data-action="pick-program" data-id="${p.id}">
      <span><span class="pn">${esc(p.name)}</span><span class="pd">${esc(p.desc)}</span></span>
      ${p.id === s.programId ? '<span class="badge">شغال</span>' : `<span class="faint small">${p.days ? p.days + ' يوم' : 'يومي'}</span>`}</button>`).join('')}</div>
    <p class="faint small" style="margin-top:14px">البرامج القصيرة (الصبح، بريك المكتب، قبل النوم) ينفع تعملها من المكتبة في أي وقت حتى لو برنامجك التاني شغال.</p>
  </section>`;
}

function exerciseSheet(id) {
  const ex = EXERCISES[id];
  if (!ex) return;
  const kindTxt = ex.kind === 'hold' ? 'ثبات' : ex.kind === 'minutes' ? 'بالدقايق' : 'عدّات';
  openSheet(`
    <div class="player-top"><button class="icon-btn" data-action="close-sheet" aria-label="قفل">${ICON.close}</button><span class="faint small">${esc(ex.en)}</span></div>
    <div class="stage"><div class="anim" id="ex-anim"></div></div>
    ${hasPhoto(id) ? `<div class="seg media-seg" role="group" aria-label="طريقة العرض"><button class="on" data-action="ex-mode" data-id="${id}" data-mode="photo" aria-pressed="true">صورة حقيقية</button><button data-action="ex-mode" data-id="${id}" data-mode="draw" aria-pressed="false">رسم بالعضلات</button></div>` : ''}
    <div class="p-name">${esc(ex.name)}</div>
    <div class="p-sub">${kindTxt}${ex.perSide ? ' · لكل جنب' : ''} · ${esc((CATEGORIES.find((c) => c.id === ex.cat) || {}).name || '')}</div>
    <div class="how">
      <b>إزاي</b><ol>${ex.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ol>
      ${ex.mistakes?.length ? `<b>غلطات شائعة</b><ul class="bad">${ex.mistakes.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      <b>ليه</b><p class="muted" style="margin:4px 0 0">${esc(ex.why)}</p>
    </div>
    <div class="btn-row" style="margin-top:18px"><button class="btn primary" data-action="try-ex" data-id="${id}">${ICON.play} جرّبه دلوقتي</button></div>`, { full: true });
  ui.sheetStop = showExercise($('#ex-anim'), id, ex);
}

// ——— مشغّل التمرين ———
const workSeconds = (bl, ex) => (ex.kind === 'hold' ? bl.target * (ex.perSide ? 2 : 1) : ex.kind === 'minutes' ? bl.target * 60 : null);
const fmtClock = (sec) => (sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : String(sec));

function startPlayer({ single = null } = {}) {
  let blocks, startIdx = 0;
  if (single) {
    const ex = EXERCISES[single];
    blocks = [{ id: single, sets: 2, target: ex.kind === 'hold' ? 30 : ex.kind === 'minutes' ? 3 : 10, rest: 20 }];
  } else {
    blocks = currentWorkout().session.blocks;
    const done = store.day().workoutDone || {};
    const first = blocks.findIndex((_, i) => !done[i]);
    startIdx = first < 0 ? 0 : first;
  }
  ui.player = { blocks, single, i: startIdx, set: 1, phase: 'work', left: null, paused: false, restNext: false, started: Date.now(), tick: null, lock: null, how: false, voice: store.settings().coachVoice !== false };
  enterWork();
  try { navigator.wakeLock?.request('screen').then((l) => { if (ui.player) ui.player.lock = l; else l.release(); }).catch(() => {}); } catch {}
  renderPlayer();
  ui.player.tick = setInterval(playerTick, 1000);
}

// المدرب الصوتي: بينطق اسم التمرين، والعد، والراحة، عشان متبصش في الموبايل وإنت بتتمرن
const SAY_NUM = { 3: 'تلاتة', 2: 'اتنين', 1: 'واحد' };
function coach(text, flush = true) { if (ui.player && ui.player.voice && text) speak(text, { flush, rate: 1.05 }); }

function enterWork() {
  const p = ui.player;
  const bl = p.blocks[p.i];
  const ex = EXERCISES[bl.id];
  if (ex.kind === 'reps') { p.phase = 'work'; p.left = null; } else { p.phase = 'ready'; p.left = 3; }
  const setTxt = bl.sets > 1 ? `المجموعة ${p.set} من ${bl.sets}. ` : '';
  coach(`${ex.name}. ${setTxt}${targetLabel(bl)}${ex.kind === 'reps' ? '' : '. استعد'}`);
}

function playerNext() {
  const p = ui.player;
  const bl = p.blocks[p.i];
  const ex = EXERCISES[bl.id];
  if (p.phase === 'ready') { p.phase = 'work'; p.left = workSeconds(bl, ex); coach(ex.kind === 'hold' ? 'ابدأ. اثبت واتنفس' : 'ابدأ'); return; }
  if (p.phase === 'work') {
    if (p.set < bl.sets) { p.phase = 'rest'; p.left = bl.rest || 15; p.restNext = false; coach(`راحة ${p.left} ثانية`); return; }
    if (!p.single) store.updateDay({ workoutDone: { [p.i]: true } });
    if (p.i + 1 >= p.blocks.length) return playerFinish();
    p.phase = 'rest'; p.left = Math.min(30, Math.max(10, bl.rest || 0)); p.restNext = true;
    coach(`برافو. راحة ${p.left} ثانية. الجاي: ${EXERCISES[p.blocks[p.i + 1].id].name}`); return;
  }
  if (p.phase === 'rest') {
    if (p.restNext) { p.i++; p.set = 1; } else p.set++;
    p.restNext = false;
    enterWork();
  }
}

function playerTick() {
  const p = ui.player;
  if (!p || p.paused || p.done || p.left == null) return;
  p.left--;
  const bl = p.blocks[p.i]; const ex = EXERCISES[bl.id];
  if (p.phase === 'work' && ex.kind === 'hold' && ex.perSide && p.left === bl.target) { vibrate([120, 80, 120]); coach('غيّر الجنب'); return renderPlayer(); }
  if (p.left > 0 && p.left <= 3) { vibrate(30); if (p.phase !== 'ready') coach(SAY_NUM[p.left]); }
  if (p.left <= 0) { vibrate(220); playerNext(); return renderPlayer(); }
  const c = $('#p-count'); if (c) c.innerHTML = fmtClock(p.left);
}

function playerFinish() {
  const p = ui.player;
  p.done = true;
  coach(p.single ? 'برافو' : 'عاش، التمرين خلص. اشرب مية');
  const minutes = Math.max(1, Math.round((Date.now() - p.started) / 60000));
  if (!p.single) {
    const { program, n } = currentWorkout();
    store.updateDay({ workout: true, workoutLog: { program: program.id, day: n, minutes } });
    resyncSoon();
  }
  p.minutes = minutes;
}

function renderPlayer() {
  const p = ui.player;
  if (!p) return;
  if (ui.sheetStop) { ui.sheetStop(); ui.sheetStop = null; }
  if (p.done) {
    const st = streak(PRED.workout);
    openSheet(`<div class="player" style="justify-content:center;text-align:center">
      <div style="width:72px;height:72px;margin:0 auto 14px;background:var(--sky);color:#fff;display:grid;place-items:center;border-radius:50%">${ICON.check.replace('<svg', '<svg width="40" height="40"')}</div>
      <div class="p-name">${p.single ? 'برافو' : 'عاش، التمرين خلص'}</div>
      <p class="muted">${p.minutes} دقيقة${!p.single && st ? ` · ${st} ${st === 1 ? 'يوم' : 'أيام'} ورا بعض` : ''}</p>
      <p class="faint small">اشرب مية واتمشى دقيقتين قبل ما تقعد.</p>
      <div style="margin-top:auto"><button class="btn primary block" data-action="player-close">تمام</button></div></div>`, { full: true });
    return;
  }
  const showI = p.phase === 'rest' && p.restNext ? p.i + 1 : p.i;
  const bl = p.blocks[showI];
  const shownId = bl.id;
  const ex = EXERCISES[bl.id];
  const curBl = p.blocks[p.i]; const curEx = EXERCISES[curBl.id];
  let count, phase, main;
  if (p.phase === 'ready') { count = p.left; phase = 'استعد…'; main = 'ابدأ دلوقتي'; }
  else if (p.phase === 'rest') { count = p.left; phase = p.restNext ? 'راحة · الجاي' : `راحة قبل المجموعة ${p.set + 1}`; main = 'تخطّي الراحة'; }
  else if (curEx.kind === 'reps') { count = `${curBl.target}<small> عدّة${curEx.perSide ? ' لكل جنب' : ''}</small>`; phase = 'على راحتك، وبالتحكم'; main = `${ICON.check} خلصت المجموعة`; }
  else {
    count = fmtClock(p.left);
    phase = curEx.kind === 'hold' ? (curEx.perSide ? (p.left > curBl.target ? 'الجنب الأول' : 'الجنب التاني') : 'اثبت واتنفس') : 'كمّل بنفس الريتم';
    main = p.paused ? `${ICON.play} كمّل` : `${ICON.pause} وقفة`;
  }
  const segs = p.blocks.map((_, i) => `<i class="${i < showI ? 'done' : i === showI ? 'cur' : ''}"></i>`).join('');
  openSheet(`<div class="player">
    <div class="player-top">
      <button class="icon-btn" data-action="player-close" aria-label="اقفل التمرين">${ICON.close}</button>
      <span class="small muted num">${p.single ? 'تجربة' : `تمرين ${p.i + 1} من ${p.blocks.length}`}</span>
      <span class="pt-mid"><button class="icon-btn" data-action="player-voice" aria-label="${p.voice ? 'اسكّت المدرب' : 'شغّل صوت المدرب'}" aria-pressed="${p.voice}">${p.voice ? ICON.sound : ICON.mute}</button>
      <button class="icon-btn" data-action="player-how" aria-label="إزاي">${ICON.info}</button></span>
    </div>
    <div class="segs">${segs}</div>
    <div class="stage"><div class="anim" id="p-anim"></div></div>
    <div class="p-name">${esc(ex.name)}</div>
    <div class="p-sub">${p.phase === 'rest' && p.restNext ? targetLabel(bl) : `المجموعة ${p.set} من ${curBl.sets} · ${targetLabel(curBl)}`}</div>
    <div class="p-count" id="p-count">${count}</div>
    <div class="p-phase ${p.phase === 'rest' ? 'rest' : ''}">${phase}</div>
    <div class="how ${p.how ? '' : 'hidden'}"><ol>${ex.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ol>${ex.mistakes?.length ? `<ul class="bad">${ex.mistakes.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}</div>
    <div class="p-actions">
      <button class="icon-btn" data-action="player-prev" aria-label="التمرين اللي فات">${ICON.prev}</button>
      <button class="btn ${p.phase === 'work' && curEx.kind === 'reps' ? 'primary' : p.phase === 'work' ? 'sky' : ''}" data-action="player-main">${main}</button>
      <button class="icon-btn" data-action="player-skip" aria-label="التمرين الجاي">${ICON.next}</button>
    </div></div>`, { full: true });
  ui.sheetStop = showExercise($('#p-anim'), shownId, ex, { paused: p.paused });
}

function stopPlayer() {
  const p = ui.player;
  if (!p) return;
  clearInterval(p.tick);
  try { p.lock && p.lock.release(); } catch {}
  if (p.voice) stopSpeaking();
  ui.player = null;
}

// ———————————————————————— المزيد ————————————————————————
function viewMore() {
  const day = store.day();
  const goals = store.get().goals.filter((g) => !g.done).length;
  const items = [
    ['azkar', ICON.beads, 'الأذكار', day.azkarM && day.azkarE ? 'الصباح والمساء تموا النهارده' : 'الصباح والمساء بالعدّاد'],
    ['goals', ICON.target, 'الأهداف', goals ? `${goals} أهداف شغالة · قريب وطويل المدى` : 'هدف قريب وهدف بعيد، حوّش وسجّل إنجازاتك'],
    ['review', ICON.chart, 'مراجعة الأسبوع', 'أرقامك + 3 أسئلة كل جمعة'],
    ['money', ICON.wallet, 'الفلوس', 'الخارج والداخل واللي معاك'],
    ['sleep', ICON.bed, 'النوم', 'معاد نومك وعدد الساعات'],
    ['content', ICON.spark, 'جلسة محتوى', 'سؤال، جاوب بصوتك، يتحفظ فكرة'],
    ['settings', ICON.gear, 'الإعدادات', 'الصلاة، الإشعارات، المواعيد'],
  ];
  return `${head('المزيد')}<div class="menu">${items.map(([v, ic, t, d]) => `<button data-nav-to="${v}"><span class="mi">${ic}</span><span><span class="mt">${t}</span><span class="md">${d}</span></span><span class="chev">${ICON.back}</span></button>`).join('')}</div>
  <p class="faint small pad" style="margin-top:22px">Life OS v${VERSION} · مفتوح المصدر · كل بياناتك على الموبايل ده بس.</p>
  <p class="faint small pad" style="margin-top:6px">صور التمارين: ${PHOTO_SOURCE.name} (${PHOTO_SOURCE.license}).</p>`;
}

// ——— الأذكار ———
function defaultAzkarTab() {
  const now = new Date();
  const pt = prayerTimesFor(now, store.settings());
  return now >= pt.asr || now < pt.fajr ? 'evening' : 'morning';
}
function viewAzkar() {
  const period = ui.azkarTab || defaultAzkarTab();
  ui.azkarTab = period;
  const list = azkarFor(period);
  const day = store.day();
  const counts = (day.azkar && day.azkar[period]) || {};
  const totalReq = list.reduce((a, z) => a + z.count, 0);
  const done = list.reduce((a, z) => a + Math.min(z.count, counts[z.id] || 0), 0);
  const p = pct(done, totalReq);
  return `${head('الأذكار', 'دوس على الذكر بعد ما تقوله', backBtn())}
  <div class="seg">${[['morning', 'الصباح'], ['evening', 'المساء']].map(([k, l]) => `<button class="${period === k ? 'on' : ''}" data-action="azkar-tab" data-k="${k}">${l}</button>`).join('')}</div>
  <div class="pad" style="padding-top:14px;padding-bottom:6px"><div class="sec-title" style="margin-bottom:8px"><h2>${p === 100 ? 'تقبّل الله' : 'التقدّم'}</h2><span class="aside num">${p}%</span></div><div class="meter"><i style="width:${p}%"></i></div></div>
  ${list.map((z) => {
    const c = Math.min(z.count, counts[z.id] || 0);
    const left = z.count - c;
    return `<button class="zikr ${left === 0 ? 'done' : ''}" data-action="zikr" data-period="${period}" data-id="${z.id}" data-max="${z.count}">
      <span class="zt"><span>${esc(z.title)}</span><span class="zc">${left === 0 ? ICON.check.replace('<svg', '<svg width="16" height="16"') : left}</span></span>
      <span class="zx">${esc(z.text)}</span></button>`;
  }).join('')}
  <div class="pad" style="text-align:center;margin:16px 0"><button class="link" data-action="reset-azkar" data-period="${period}">ابدأ من الأول</button></div>`;
}

// ——— الأهداف ———
const sumAmt = (arr) => (arr || []).reduce((a, x) => a + (Number(x.amount) || 0), 0);
const shortDate = (iso) => new Date(iso).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
function goalStats(g) {
  const tasks = store.get().items.filter((i) => i.type === 'task' && i.goalId === g.id);
  const saved = sumAmt(g.saved);
  const target = Number(g.target) || 0;
  return { tasks, done: tasks.filter((t) => t.done).length, saved, target, wins: (g.wins || []).length };
}
function goalProgress(g, st) {
  if (g.done) return 100;
  if (st.target) return pct(st.saved, st.target);
  return pct(st.done, st.tasks.length);
}
function viewGoals() {
  const goals = store.get().goals;
  const active = goals.filter((g) => !g.done), done = goals.filter((g) => g.done);
  const near = active.filter((g) => (g.horizon || 'short') === 'short');
  const far = active.filter((g) => g.horizon === 'long');
  const totalSaved = goals.reduce((a, g) => a + sumAmt(g.saved), 0);
  const now = new Date();
  const allWins = goals.flatMap((g) => (g.wins || []).map((w) => ({ ...w, goal: g.title, gid: g.id }))).sort((a, b) => new Date(b.at) - new Date(a.at));
  const monthWins = allWins.filter((w) => new Date(w.at).getMonth() === now.getMonth() && new Date(w.at).getFullYear() === now.getFullYear()).length;
  const cur = esc(store.settings().currency);
  const row = (g) => {
    const st = goalStats(g);
    const p = goalProgress(g, st);
    const parts = [];
    if (st.target) parts.push(`حوّشت <b class="ltr">${fmtMoney(st.saved)}</b> من <span class="ltr">${fmtMoney(st.target)}</span>`);
    else if (st.saved) parts.push(`حوّشت <b class="ltr">${fmtMoney(st.saved)}</b>`);
    if (st.tasks.length) parts.push(`${st.done} من ${st.tasks.length} مهام`);
    if (st.wins) parts.push(`${plural(st.wins, 'إنجاز', 'إنجازين', 'إنجازات')}`);
    return `<button class="goal" data-action="goal-open" data-id="${g.id}">
      <span class="g-head"><span class="gt">${esc(g.title)}</span><span class="gp num">${p}%</span></span>
      <span class="gw">${g.why ? esc(g.why) : ''}${g.due ? `${g.why ? ' · ' : ''}لحد ${new Date(g.due + 'T00:00:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</span>
      <span class="meter ${g.horizon === 'long' ? 'long' : ''}"><i style="width:${p}%"></i></span>
      <span class="faint small" style="display:block;margin-top:6px">${parts.length ? parts.join(' · ') : 'ابدأ: حوّش أول مبلغ أو سجّل أول خطوة'}</span></button>`;
  };
  const block = (title, hint, list, emptyTxt) => `<section class="sec">
    ${secTitle(title, list.length ? String(list.length) : '')}
    <p class="faint small" style="margin:-6px 0 4px">${hint}</p>
    ${list.length ? list.map(row).join('') : `<div class="empty">${emptyTxt}</div>`}
  </section>`;
  return `${head('الأهداف', 'قريب وبعيد · حوّشت إيه وحققت إيه', backBtn())}
  <section class="sec band" style="padding-top:18px;border-top:0">
    <div class="money-top">
      <div><div class="l">شغالين</div><div class="v">${active.length}</div></div>
      <div><div class="l">حوّشت للأهداف</div><div class="v" style="color:var(--sky-ink)">${fmtMoney(totalSaved)}</div></div>
      <div><div class="l">إنجازات الشهر</div><div class="v" style="color:var(--ok)">${monthWins}</div></div>
    </div>
    <button class="btn primary block" style="margin-top:16px" data-action="goal-new">${ICON.plus} هدف جديد</button>
  </section>
  ${block('هدف قريب', 'خلال الشهور الجاية، حاجة تقدر تلمسها قريب', near, '<b>مفيش هدف قريب</b>مثلاً: "أجيب لابتوب جديد" أو "3 عملاء ثابتين قبل آخر الشهر".')}
  ${block('طويل المدى', 'سنة وأكتر، اللي بتبني عليه', far, '<b>مفيش هدف طويل لسه</b>مثلاً: "شقة" أو "وكالة صغيرة باسمي".')}
  ${allWins.length ? `<section class="sec">${secTitle('سجل الإنجازات', String(allWins.length))}
    <ul class="wins">${allWins.slice(0, 8).map((w) => `<li><button data-action="goal-open" data-id="${w.gid}"><span>${esc(w.text)}</span><span class="faint small">${esc(w.goal)} · ${shortDate(w.at)}</span></button></li>`).join('')}</ul></section>` : ''}
  ${done.length ? `<section class="sec">${secTitle('اتحققت', String(done.length))}${done.map(row).join('')}</section>` : ''}
  <p class="faint small pad" style="text-align:center">المبالغ بـ ${cur}. التحويش هنا تجنيب، الفلوس بتفضل في حسابك وبتظهر في "معايا".</p>`;
}
function goalSheet(id, opts = {}) {
  const g = id ? store.get().goals.find((x) => x.id === id) : { title: '', why: '', due: '', horizon: opts.horizon || 'short', target: '' };
  if (!g) return;
  const st = id ? goalStats(g) : { tasks: [], saved: 0, target: 0 };
  const hz = g.horizon || 'short';
  const saved = [...(g.saved || [])].reverse();
  const wins = [...(g.wins || [])].reverse();
  const xBtn = (act, eid) => `<button type="button" class="x" data-action="${act}" data-id="${id}" data-e="${eid}" aria-label="مسح">${ICON.trash}</button>`;
  openSheet(`<h3>${id ? 'الهدف' : 'هدف جديد'}</h3>
    <form data-form="goal" data-id="${id || ''}">
      <div class="seg" style="padding-inline:0;margin-bottom:12px">${[['short', 'قريب'], ['long', 'طويل المدى']].map(([k, l]) => `<button type="button" class="${hz === k ? 'on' : ''}" data-action="goal-horizon" data-k="${k}">${l}</button>`).join('')}</div>
      <input type="hidden" name="horizon" value="${hz}" />
      <div class="field"><label>الهدف</label><input name="title" value="${esc(g.title)}" placeholder="${hz === 'long' ? 'شقة باسمي' : 'لابتوب جديد للشغل'}" required /></div>
      <div class="field"><label>ليه مهم ليك؟</label><input name="why" value="${esc(g.why || '')}" placeholder="عشان أشتغل أسرع وآخد مشاريع أكبر" /></div>
      <div class="two">
        <div class="field"><label>المبلغ المطلوب (لو فيه)</label><input name="target" type="number" step="1" min="0" inputmode="decimal" value="${g.target || ''}" placeholder="0" /></div>
        <div class="field"><label>لحد إمتى؟</label><input name="due" type="date" value="${esc(g.due || '')}" /></div>
      </div>
      ${id ? `
      <div class="goal-box">
        <div class="gb-h"><b>حوّشت إيه</b><span class="num"><span class="ltr">${fmtMoney(st.saved)}</span>${st.target ? ` <span class="faint">من <span class="ltr">${fmtMoney(st.target)}</span></span>` : ''}</span></div>
        ${st.target ? `<div class="meter"><i style="width:${pct(st.saved, st.target)}%"></i></div>${st.saved < st.target && g.due ? `<p class="faint small" style="margin:6px 0 0">${perMonthHint(st.target - st.saved, g.due)}</p>` : ''}` : ''}
        <div class="inline-add"><input name="saveAmt" type="number" step="1" inputmode="decimal" placeholder="المبلغ" /><input name="saveNote" placeholder="منين؟ (اختياري)" /><button type="button" class="btn" data-action="goal-save" data-id="${id}">حوّش</button></div>
        ${saved.length ? `<ul class="log">${saved.slice(0, 12).map((x) => `<li><span class="ltr num ${x.amount < 0 ? 'overdue' : ''}">${x.amount < 0 ? '−' : '+'}${fmtMoney(Math.abs(x.amount))}</span><span class="muted">${esc(x.note || '')}</span><span class="faint small">${shortDate(x.at)}</span>${xBtn('goal-save-del', x.id)}</li>`).join('')}</ul>` : ''}
        <p class="faint small" style="margin:6px 0 0">سحبت منه؟ اكتب المبلغ بالسالب، مثلاً -500</p>
      </div>
      <div class="goal-box">
        <div class="gb-h"><b>حققت إيه</b><span class="num">${wins.length}</span></div>
        <div class="inline-add"><input name="winText" placeholder="مثلاً: قفلت أول عميل" /><button type="button" class="btn" data-action="goal-win" data-id="${id}">سجّل</button></div>
        ${wins.length ? `<ul class="log">${wins.slice(0, 20).map((w) => `<li><span class="ok-dot"></span><span>${esc(w.text)}</span><span class="faint small">${shortDate(w.at)}</span>${xBtn('goal-win-del', w.id)}</li>`).join('')}</ul>` : ''}
      </div>
      <div class="field"><label>المهام المربوطة (${st.tasks.length})</label>${st.tasks.length ? st.tasks.map(rowHtml).join('') : '<p class="faint small" style="margin:0">من شاشة تعديل أي مهمة، اختار الهدف ده.</p>'}</div>
      <div class="field"><label>مهمة جديدة للهدف ده</label><input name="newTask" placeholder="مثلاً: ابعت عرض لـ 5 محلات" /></div>` : ''}
      <div class="btn-row">${id ? `<button type="button" class="btn danger" data-action="goal-del" data-id="${id}">${ICON.trash}</button><button type="button" class="btn" data-action="goal-toggle" data-id="${id}">${g.done ? 'رجّعه شغال' : 'اتحقق'}</button>` : ''}<button class="btn primary">حفظ</button></div>
    </form>`, { full: !!id });
}
function perMonthHint(left, due) {
  const end = new Date(due + 'T00:00:00');
  const months = (end.getFullYear() - new Date().getFullYear()) * 12 + end.getMonth() - new Date().getMonth();
  if (end < new Date()) return `المعاد عدّى. فاضل ${fmtMoney(left)}`;
  const m = Math.max(1, months);
  return `عشان توصل في المعاد: حوالي <span class="ltr">${fmtMoney(Math.ceil(left / m))}</span> كل شهر (${plural(m, 'شهر', 'شهرين', 'شهور')})`;
}

// ——— مراجعة الأسبوع ———
function weekKey(d = new Date()) { return todayKey(addDays(d, -((d.getDay() + 1) % 7))); } // الأسبوع بيبدأ السبت
function viewReview() {
  const s = store.settings();
  const days = store.get().days;
  const now = new Date();
  const keys = Array.from({ length: 7 }, (_, i) => todayKey(addDays(now, -i)));
  const ds = keys.map((k) => days[k] || {});
  const prayers = ds.reduce((a, d) => a + PRAYER_KEYS.filter((k) => d.prayers?.[k]).length, 0);
  const workouts = ds.filter((d) => d.workout).length;
  const azkar = ds.reduce((a, d) => a + (d.azkarM ? 1 : 0) + (d.azkarE ? 1 : 0), 0);
  const water = ds.reduce((a, d) => a + (d.water || 0), 0);
  const from = addDays(now, -6); from.setHours(0, 0, 0, 0);
  const items = store.get().items;
  const doneTasks = items.filter((i) => i.type === 'task' && i.done && i.doneAt && new Date(i.doneAt) >= from).length;
  const captured = items.filter((i) => new Date(i.createdAt) >= from).length;
  const ideas = items.filter((i) => i.type === 'idea' && new Date(i.createdAt) >= from).length;
  const spent = items.filter((i) => i.type === 'expense' && new Date(i.createdAt) >= from).reduce((a, i) => a + (Number(i.amount) || 0), 0);
  const nights = store.get().sleep.filter((x) => x.wake && new Date(x.wake) >= from);
  const avgSleep = nights.length ? nights.reduce((a, x) => a + sleepHours(x), 0) / nights.length : null;
  const onTimeN = nights.filter(onTime).length;
  const wk = weekKey();
  const r = store.get().reviews[wk] || {};
  const stat = (v, l, sub = '') => `<div class="habit" style="min-height:84px"><span class="hl">${l}</span><span class="hv num">${v}</span>${sub ? `<span class="faint small">${sub}</span>` : ''}</div>`;
  const Q = [['good', 'إيه اللي مشي كويس الأسبوع ده؟'], ['bad', 'إيه اللي عطّلك؟ وهتعمل إيه فيه؟'], ['next', 'أهم 3 حاجات الأسبوع الجاي (كل واحدة في سطر)']];
  return `${head('مراجعة الأسبوع', 'آخر 7 أيام', backBtn())}
  <section class="sec" style="border-top:0;padding-top:4px">
    <div class="habits">
      ${stat(`${prayers}<small> من 35</small>`, 'صلوات', pct(prayers, 35) + '%')}
      ${stat(`${workouts}<small> من 7</small>`, 'أيام تمرين')}
      ${stat(`${azkar}<small> من 14</small>`, 'أذكار')}
      ${stat(`${Math.round(water / 7 * 10) / 10}<small> من ${s.waterGoal}</small>`, 'مية في اليوم')}
      ${stat(doneTasks, 'مهام خلصت', `${captured} حاجة اتسجلت`)}
      ${stat(ideas, 'أفكار محتوى')}
      ${stat(avgSleep ? fmtHours(avgSleep) : '—', 'متوسط النوم', nights.length ? `${onTimeN} من ${nights.length} في المعاد` : '')}
      ${stat(`<span class="ltr">${fmtMoney(spent)}</span>`, 'صرفت', esc(s.currency))}
    </div>
  </section>
  <section class="sec">
    ${secTitle('3 أسئلة', r.savedAt ? 'اتحفظت' : '')}
    <form data-form="review" data-week="${wk}">
      ${Q.map(([k, q]) => `<div class="field"><label>${q}</label><textarea name="${k}">${esc(r[k] || '')}</textarea></div>`).join('')}
      <div class="btn-row"><button type="button" class="btn" data-action="review-to-tasks">حوّل الـ 3 لمهام</button><button class="btn primary">حفظ</button></div>
    </form>
  </section>`;
}

// ——— الفلوس ———
const isMoney = (i) => i.type === 'expense' || i.type === 'income';
function accounts() {
  const a = store.get().accounts;
  return a && a.length ? a : [{ id: 'cash', name: 'كاش', opening: 0 }];
}
function accountBalances() {
  const accs = accounts();
  const firstId = accs[0].id;
  const bal = Object.fromEntries(accs.map((a) => [a.id, Number(a.opening) || 0]));
  store.get().items.filter(isMoney).forEach((i) => {
    const id = bal[i.accountId] != null ? i.accountId : firstId;
    bal[id] += (i.type === 'income' ? 1 : -1) * (Number(i.amount) || 0);
  });
  return accs.map((a) => ({ ...a, balance: bal[a.id] }));
}
function monthItems(offset = 0) {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + offset);
  return store.get().items.filter((i) => isMoney(i) && new Date(i.createdAt).getMonth() === d.getMonth() && new Date(i.createdAt).getFullYear() === d.getFullYear());
}
function catBars(list, emptyTxt) {
  const by = {};
  list.forEach((i) => { const c = i.category || (i.type === 'income' ? 'دخل' : 'متفرقات'); by[c] = (by[c] || 0) + (Number(i.amount) || 0); });
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]);
  const max = cats[0]?.[1] || 1;
  return cats.length ? cats.map(([c, v]) => `<div class="cat-bar"><span>${esc(c)}</span><span class="ltr num">${fmtMoney(v)}</span><div class="meter"><i style="width:${pct(v, max)}%"></i></div></div>`).join('') : `<p class="muted small" style="margin:0">${emptyTxt}</p>`;
}
function viewMoney() {
  const s = store.settings();
  const tab = ui.moneyTab || 'out';
  const now = new Date();
  const month = monthItems(0), last = monthItems(-1);
  const outs = month.filter((i) => i.type === 'expense'), ins = month.filter((i) => i.type === 'income');
  const spent = sumAmt(outs), income = sumAmt(ins);
  const net = income - spent;
  const seg = `<div class="seg">${[['out', 'الخارج'], ['in', 'الداخل'], ['have', 'معايا']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-action="money-tab" data-k="${k}">${l}</button>`).join('')}</div>`;
  const top = `<section class="sec band" style="padding-top:18px">
    <div class="money-top">
      <div><div class="l">الخارج</div><div class="v" style="color:var(--red-ink)">${fmtMoney(spent)}</div></div>
      <div><div class="l">الداخل</div><div class="v" style="color:var(--ok)">${fmtMoney(income)}</div></div>
      <div><div class="l">الفرق</div><div class="v" style="color:var(--${net < 0 ? 'red-ink' : 'sky-ink'})">${net < 0 ? '−' : ''}${fmtMoney(Math.abs(net))}</div></div>
    </div>
    <div class="btn-row" style="margin-top:14px"><button class="btn" data-action="money-add" data-k="income">${ICON.plus} دخل</button><button class="btn primary" data-action="money-add" data-k="expense">${ICON.plus} مصروف</button></div>
  </section>`;
  let body = '';
  if (tab === 'out') {
    const today = sumAmt(outs.filter((i) => sameDay(new Date(i.createdAt), now)));
    const lastSpent = sumAmt(last.filter((i) => i.type === 'expense'));
    const budget = Number(s.budget) || 0;
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const left = budget - spent;
    const perDay = budget ? left / Math.max(1, daysInMonth - now.getDate() + 1) : 0;
    body = `<section class="sec">
      ${secTitle('الميزانية', `<button class="link" data-action="set-budget">${budget ? 'غيّر' : 'حط ميزانية'}</button>`)}
      ${budget ? `<div class="cat-bar"><span>${fmtMoney(spent)} من ${fmtMoney(budget)}</span><span class="${left < 0 ? 'overdue' : 'muted'}">${left < 0 ? 'عدّيت بـ ' + fmtMoney(-left) : 'فاضل ' + fmtMoney(left)}</span><div class="meter ${spent > budget ? 'red' : ''}"><i style="width:${pct(spent, budget)}%"></i></div></div>
        ${left > 0 ? `<p class="faint small" style="margin:0">تقدر تصرف حوالي <span class="ltr">${fmtMoney(Math.floor(perDay))}</span> في اليوم لآخر الشهر</p>` : ''}`
        : '<p class="muted small" style="margin:0">حط سقف للشهر، والتطبيق يقولك تصرف كام في اليوم.</p>'}
      <p class="faint small" style="margin:10px 0 0">النهارده: <span class="ltr">${fmtMoney(today)}</span>${lastSpent ? ` · الشهر اللي فات كله: <span class="ltr">${fmtMoney(lastSpent)}</span>` : ''}</p>
    </section>
    <section class="sec">${secTitle('على إيه')}${catBars(outs, 'قول "صرفت 50 على أكل" من المايك، أو دوس "مصروف" فوق.')}</section>
    ${outs.length ? `<section class="sec">${secTitle('المصاريف', String(outs.length))}${outs.slice(0, 80).map(rowHtml).join('')}</section>` : ''}`;
  } else if (tab === 'in') {
    const lastIn = sumAmt(last.filter((i) => i.type === 'income'));
    const saveRate = income ? Math.round((net / income) * 100) : null;
    body = `<section class="sec">
      ${secTitle('الشهر ده')}
      <div class="habits">
        <div class="habit" style="min-height:84px"><span class="hl">دخل الشهر</span><span class="hv num ltr">${fmtMoney(income)}</span>${lastIn ? `<span class="faint small">الشهر اللي فات ${fmtMoney(lastIn)}</span>` : ''}</div>
        <div class="habit" style="min-height:84px"><span class="hl">فضل منه</span><span class="hv num">${saveRate == null ? '—' : saveRate + '%'}</span><span class="faint small">${saveRate == null ? 'سجّل دخلك الأول' : saveRate >= 20 ? 'ممتاز، كمّل' : saveRate >= 0 ? 'حاول توصل 20%' : 'صرفت أكتر من دخلك'}</span></div>
      </div>
    </section>
    <section class="sec">${secTitle('منين')}${catBars(ins, 'قول "قبضت 3000 من عميل" من المايك، أو دوس "دخل" فوق.')}</section>
    ${ins.length ? `<section class="sec">${secTitle('الدخل', String(ins.length))}${ins.slice(0, 80).map(rowHtml).join('')}</section>` : ''}`;
  } else {
    const accs = accountBalances();
    const total = accs.reduce((a, x) => a + x.balance, 0);
    const goals = store.get().goals.filter((g) => !g.done);
    const earmarked = goals.reduce((a, g) => a + sumAmt(g.saved), 0);
    const free = total - earmarked;
    body = `<section class="sec">
      <div class="have-total"><span class="l">معاك كله</span><span class="v ltr num">${fmtMoney(total)}</span><span class="faint small">${esc(s.currency)}</span></div>
      ${earmarked ? `<div class="cat-bar" style="margin-top:12px"><span>محوّش للأهداف</span><span class="ltr num">${fmtMoney(earmarked)}</span><div class="meter"><i style="width:${pct(Math.max(0, earmarked), Math.max(total, earmarked, 1))}%"></i></div></div>
      <div class="cat-bar"><span><b>متاح تصرف منه</b></span><span class="ltr num ${free < 0 ? 'overdue' : ''}"><b>${fmtMoney(free)}</b></span></div>` : ''}
    </section>
    <section class="sec">
      ${secTitle('فين الفلوس', `<button class="link" data-action="acc-new">+ مكان</button>`)}
      ${accs.map((a) => `<button class="acc" data-action="acc-open" data-id="${a.id}"><span>${esc(a.name)}</span><span class="ltr num ${a.balance < 0 ? 'overdue' : ''}">${a.balance < 0 ? '−' : ''}${fmtMoney(Math.abs(a.balance))}</span></button>`).join('')}
      <p class="faint small" style="margin:10px 0 0">الرصيد = اللي بدأت بيه + الداخل − الخارج. لو مش مظبوط، افتح المكان واكتب الرصيد الحقيقي.</p>
    </section>
    ${goals.length ? `<section class="sec">${secTitle('التحويش للأهداف')}${goals.map((g) => { const st = goalStats(g); return `<button class="cat-bar" style="width:100%;text-align:start" data-action="goal-open" data-id="${g.id}"><span>${esc(g.title)} <span class="faint small">${g.horizon === 'long' ? 'طويل' : 'قريب'}</span></span><span class="ltr num">${fmtMoney(st.saved)}${st.target ? ' / ' + fmtMoney(st.target) : ''}</span>${st.target ? `<div class="meter"><i style="width:${pct(st.saved, st.target)}%"></i></div>` : ''}</button>`; }).join('')}</section>` : ''}`;
  }
  return `${head('الفلوس', now.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' }) + ' · ' + esc(s.currency), backBtn())}
  ${seg}${top}${body}`;
}
function moneySheet(type) {
  const accs = accounts();
  const isOut = type === 'expense';
  const cats = isOut ? ['أكل', 'مواصلات', 'بيت', 'فواتير', 'شغل', 'صحة', 'خروج', 'متفرقات'] : ['شغل', 'عميل', 'مرتب', 'هدية', 'متفرقات'];
  openSheet(`<h3>${isOut ? 'مصروف' : 'دخل'}</h3>
    <form data-form="money" data-type="${type}">
      <div class="field"><label>المبلغ</label><input name="amount" type="number" step="0.01" min="0" inputmode="decimal" required autofocus /></div>
      <div class="field"><label>${isOut ? 'على إيه؟' : 'منين؟'}</label><input name="text" placeholder="${isOut ? 'غدا مع الشغل' : 'دفعة من عميل'}" /></div>
      <div class="field"><label>التصنيف</label><div class="chips">${cats.map((c, i) => `<button type="button" class="chip ${i === 0 ? 'on' : ''}" data-action="pick-chip" data-k="${c}">${c}</button>`).join('')}</div><input type="hidden" name="category" value="${cats[0]}" /></div>
      ${accs.length > 1 ? `<div class="field"><label>${isOut ? 'دفعت من' : 'دخل على'}</label><select name="accountId">${accs.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>اليوم</label><input name="date" type="date" value="${todayKey()}" /></div>
      <div class="btn-row"><button class="btn primary">حفظ</button></div>
    </form>`);
}
function accountSheet(id) {
  const a = id ? accountBalances().find((x) => x.id === id) : { name: '', opening: 0, balance: 0 };
  if (!a) return;
  openSheet(`<h3>${id ? esc(a.name) : 'مكان جديد للفلوس'}</h3>
    <form data-form="account" data-id="${id || ''}">
      <div class="field"><label>الاسم</label><input name="name" value="${esc(a.name)}" placeholder="محفظة، بنك، فودافون كاش" required /></div>
      <div class="field"><label>${id ? 'الرصيد الحقيقي دلوقتي' : 'فيه كام دلوقتي؟'}</label><input name="balance" type="number" step="0.01" inputmode="decimal" value="${id ? a.balance : ''}" /></div>
      <div class="btn-row">${id && accounts().length > 1 ? `<button type="button" class="btn danger" data-action="acc-del" data-id="${id}">${ICON.trash}</button>` : ''}<button class="btn primary">حفظ</button></div>
    </form>`);
}
function budgetSheet() {
  openSheet(`<h3>ميزانية الشهر</h3>
    <form data-form="budget">
      <div class="field"><label>أقصى حاجة تصرفها في الشهر (${esc(store.settings().currency)})</label><input name="budget" type="number" step="1" min="0" inputmode="decimal" value="${store.settings().budget || ''}" autofocus /></div>
      <p class="faint small">سيبها فاضية لو مش عايز ميزانية.</p>
      <div class="btn-row"><button class="btn primary">حفظ</button></div>
    </form>`);
}

// ——— النوم ———
function viewSleep() {
  const s = store.settings();
  const open = sleepOpen();
  const nights = sleepNights(14);
  const week = nights.slice(0, 7);
  const avg = week.length ? week.reduce((a, x) => a + sleepHours(x), 0) / week.length : null;
  const onN = week.filter(onTime).length;
  const maxH = 10;
  return `${head('النوم', `معادك ${fmtTime(parseTime(s.sleepTime))} · الصحيان مع الفجر`, backBtn())}
  <section class="sec band" style="padding-top:18px">
    ${open ? `<p style="margin:0 0 12px">نمت الساعة <b>${fmtTime(new Date(open.bed))}</b>. صباح الخير!</p><button class="btn primary block" data-action="wake">${ICON.sunrise} صحيت</button>`
      : `<p class="muted small" style="margin:0 0 12px">دوس قبل ما تنام على طول، ولما تصحى دوس "صحيت". التطبيق يحسب الباقي.</p><button class="btn primary block" data-action="bed">${ICON.moon} رايح أنام</button>`}
  </section>
  <section class="sec">
    ${secTitle('آخر 7 ليالي', avg ? `متوسط ${fmtHours(avg)} · ${onN} في المعاد` : '')}
    ${week.length ? week.map((x) => {
      const h = sleepHours(x);
      return `<div class="cat-bar"><span>${new Date(x.wake).toLocaleDateString('ar-EG', { weekday: 'long' })} <span class="faint small">${fmtTime(new Date(x.bed))} ← ${fmtTime(new Date(x.wake))}</span></span><span class="num ${onTime(x) ? '' : 'overdue'}">${fmtHours(h)}</span><div class="meter ${onTime(x) ? '' : 'red'}"><i style="width:${pct(Math.min(h, maxH), maxH)}%"></i></div></div>`;
    }).join('') : '<p class="muted small" style="margin:0">لسه مفيش ليالي متسجلة.</p>'}
    ${week.length ? `<button class="link" data-action="sleep-undo" style="margin-top:8px">امسح آخر تسجيل</button>` : ''}
  </section>
  <section class="sec">
    ${secTitle('عشان تنام بدري')}
    <ol class="muted" style="margin:0;padding-inline-start:20px;line-height:1.9">
      <li>الموبايل بعيد عن السرير من معاد التهدية.</li><li>آخر قهوة أو شاي قبل العصر.</li><li>عشا خفيف قبل النوم بـ 3 ساعات.</li><li>القيلولة متعدّيش ساعة، وقبل العصر.</li><li>اعمل برنامج "تهدية قبل النوم" 8 دقايق من التمرين.</li>
    </ol>
  </section>`;
}

// ——— المحتوى ———
function questionPool() {
  const custom = (store.get().customQuestions || []).map((q, i) => ({ id: 'c' + i, cat: 'custom', q }));
  const all = [...QUESTIONS, ...custom];
  return ui.contentCat === 'all' ? all : all.filter((q) => q.cat === ui.contentCat);
}
const answeredIds = () => new Set(store.get().items.filter((i) => i.questionId).map((i) => i.questionId));
function pickQuestion() {
  const pool = questionPool();
  const answered = answeredIds();
  const fresh = pool.filter((q) => !answered.has(q.id));
  const src = fresh.length ? fresh : pool;
  ui.qIndex = src.length ? src[Math.floor(Math.random() * src.length)].id : null;
}
function viewContent() {
  const pool = questionPool();
  if (!ui.qIndex || !pool.find((q) => q.id === ui.qIndex)) pickQuestion();
  const q = pool.find((x) => x.id === ui.qIndex);
  const answered = answeredIds();
  const ideas = store.get().items.filter((i) => i.type === 'idea');
  const catLabel = (id) => (QUESTION_CATEGORIES.find((c) => c.id === id) || { label: 'أسئلتك' }).label;
  const cats = [['all', 'الكل'], ...QUESTION_CATEGORIES.map((c) => [c.id, c.label])];
  if ((store.get().customQuestions || []).length) cats.push(['custom', 'أسئلتك']);
  return `${head('جلسة محتوى', 'جاوب كأنك بترد على عميل. كل إجابة فكرة.', backBtn())}
  <div class="scroller">${cats.map(([k, l]) => `<button class="chip ${ui.contentCat === k ? 'on' : ''}" data-action="content-cat" data-k="${k}">${l}</button>`).join('')}</div>
  ${q ? `<section class="sec band" style="margin-top:14px">
    <div class="faint small">${esc(catLabel(q.cat))} · اتجاوب ${[...answered].filter((id) => pool.some((p) => p.id === id)).length} من ${pool.length}</div>
    <p style="font-size:21px;font-weight:700;line-height:1.55;margin:8px 0 18px">${esc(q.q)}</p>
    <div class="btn-row"><button class="btn primary" data-action="answer-voice">${ICON.mic} جاوب بصوتك</button><button class="btn" data-action="answer-text">اكتب</button></div>
    <div style="text-align:center;margin-top:12px"><button class="link" data-action="next-q">سؤال تاني</button></div>
  </section>` : `<div class="pad"><div class="empty"><b>مفيش أسئلة هنا</b>زوّد أسئلتك من تحت.</div></div>`}
  <section class="sec">
    ${secTitle('أفكارك', `${ideas.length} · <button class="link" data-action="export-ideas">صدّرهم</button>`)}
    ${ideas.length ? ideas.slice(0, 100).map(rowHtml).join('') : '<div class="empty"><b>لسه مفيش أفكار</b>أول إجابة هتنزل هنا. وأي حاجة تقول فيها "فكرة" أو "فيديو" من المايك هتتحط هنا برضو.</div>'}
  </section>
  <section class="sec">
    ${secTitle('أسئلتك الخاصة')}
    <div class="field"><textarea data-set="customQuestions" placeholder="سؤال في كل سطر. مثلاً: إزاي أسعّر خدمة التصميم؟">${esc((store.get().customQuestions || []).join('\n'))}</textarea></div>
  </section>`;
}

// ——— الإعدادات ———
function viewSettings() {
  const s = store.settings();
  const sw = (path, label, hint = '') => {
    const val = path.split('.').reduce((o, k) => o?.[k], s);
    return `<div class="sw-row"><div><div>${label}</div>${hint ? `<div class="faint small">${hint}</div>` : ''}</div><button class="switch ${val !== false ? 'on' : ''}" data-switch="${path}" aria-pressed="${val !== false}" aria-label="${label}"></button></div>`;
  };
  return `${head('الإعدادات', `Life OS v${VERSION}`, backBtn())}
  <section class="sec" style="border-top:0" id="perm-box"><div class="muted small">بفحص…</div></section>

  <section class="sec">${secTitle('إنت')}
    <div class="two"><div class="field"><label>اسمك</label><input data-set="name" value="${esc(s.name)}" placeholder="اختياري" /></div>
    <div class="field"><label>العملة</label><input data-set="currency" value="${esc(s.currency)}" /></div></div>
    <div class="field"><label>ميزانية الشهر</label><input data-set="budget" type="number" min="0" step="100" value="${s.budget || ''}" placeholder="0 = من غير ميزانية" /></div>
  </section>

  <section class="sec">${secTitle('المكان ومواقيت الصلاة')}
    <div class="field"><label>المدينة</label><select data-set="cityId">${CITIES.map((c) => `<option value="${c.id}" ${s.cityId === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}<option value="custom" ${s.cityId === 'custom' ? 'selected' : ''}>مكان تاني (إحداثيات)</option></select></div>
    <div class="two ${s.cityId === 'custom' ? '' : 'hidden'}" id="coords">
      <div class="field"><label>خط العرض</label><input data-set="lat" type="number" step="0.0001" value="${s.lat}" /></div>
      <div class="field"><label>خط الطول</label><input data-set="lng" type="number" step="0.0001" value="${s.lng}" /></div>
    </div>
    <button class="btn block" data-action="locate" style="margin-bottom:14px">استخدم مكاني الحالي</button>
    <div class="field"><label>طريقة الحساب</label><select data-set="method">${METHODS.map((m) => `<option value="${m.id}" ${s.method === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}</select></div>
    ${sw('asrHanafi', 'العصر على المذهب الحنفي', 'الافتراضي: الجمهور')}
  </section>

  <section class="sec">${secTitle('النوم واليوم')}
    <div class="two">
      <div class="field"><label>معاد النوم</label><input data-set="sleepTime" type="time" value="${s.sleepTime}" /></div>
      <div class="field"><label>التهدية قبلها (دقيقة)</label><input data-set="windDownMinutes" type="number" min="0" max="180" value="${s.windDownMinutes}" /></div>
    </div>
    ${sw('napEnabled', 'قيلولة بعد الضهر')}
    <div class="two" style="margin-top:12px">
      <div class="field"><label>بعد الضهر بـ (دقيقة)</label><input data-set="napAfterDhuhr" type="number" min="0" max="240" value="${s.napAfterDhuhr}" /></div>
      <div class="field"><label>مدتها (دقيقة)</label><input data-set="napMinutes" type="number" min="10" max="90" value="${s.napMinutes}" /></div>
    </div>
    <div class="field"><label>معاد التمرين</label><select data-set="workoutTime">
      <option value="asr" ${s.workoutTime === 'asr' ? 'selected' : ''}>بعد العصر بـ 40 دقيقة</option>
      ${['06:00', '07:00', '08:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00'].map((t) => `<option value="${t}" ${s.workoutTime === t ? 'selected' : ''}>${fmtTime(parseTime(t))}</option>`).join('')}
    </select></div>
  </section>

  <section class="sec">${secTitle('المية')}
    <div class="two">
      <div class="field"><label>الهدف (كوباية)</label><input data-set="waterGoal" type="number" min="1" max="20" value="${s.waterGoal}" /></div>
      <div class="field"><label>كل (دقيقة)</label><input data-set="waterEveryMinutes" type="number" min="30" max="300" step="15" value="${s.waterEveryMinutes}" /></div>
    </div>
    <div class="two">
      <div class="field"><label>من</label><input data-set="waterStart" type="time" value="${s.waterStart}" /></div>
      <div class="field"><label>لحد</label><input data-set="waterEnd" type="time" value="${s.waterEnd}" /></div>
    </div>
  </section>

  <section class="sec">${secTitle('الإشعارات')}
    ${sw('quickCapture', 'إشعار التسجيل السريع الثابت', 'زرار "سجّل" دايماً في شريط الإشعارات')}
    ${sw('notify.prayer', 'مواقيت الصلاة')}
    ${sw('notify.azkar', 'أذكار الصباح والمساء')}
    ${sw('notify.plan', 'خطّط يومك (بعد الفجر)')}
    ${sw('notify.water', 'شرب المية')}
    ${sw('notify.workout', 'التمرين')}
    ${sw('notify.nap', 'القيلولة')}
    ${sw('notify.sleep', 'التهدية والنوم')}
    ${sw('notify.review', 'مراجعة اليوم بالليل')}
    ${sw('notify.tasks', 'مواعيد المهام')}
    ${sw('reviewVoice', 'راجع اللي سجلته بالصوت قبل الحفظ', 'لو قفلتها، بيتحفظ على طول')}
    ${sw('coachVoice', 'المدرب يتكلم في التمرين', 'بيقولك اسم التمرين والعد والراحة')}
    <button class="btn block" data-action="test-tts" style="margin-top:12px">${ICON.sound} جرّب صوت المدرب</button>
    <button class="btn block" data-action="test-notif" style="margin-top:12px">جرّب إشعار</button>
  </section>

  <section class="sec">${secTitle('بياناتك')}
    <div class="btn-row" style="margin-bottom:10px"><button class="btn" data-action="export">صدّر نسخة</button><button class="btn" data-action="import">استرجع</button></div>
    <input type="file" id="import-file" accept="application/json,.json,text/plain" class="hidden" />
    <button class="btn danger block" data-action="reset">${ICON.trash} امسح كل البيانات</button>
    <p class="faint small">مفيش أي بيانات بتطلع من موبايلك.</p>
  </section>
  <p class="faint small pad" style="text-align:center">Life OS · مفتوح المصدر (MIT) · اتعمل في دمياط</p>`;
}

async function hydrateSettings() {
  const box = $('#perm-box');
  if (!box) return;
  const p = await permissionState();
  const ex = await exactAlarmState();
  const mic = await voiceAvailable();
  const tts = await ttsAvailable();
  const dot = (ok) => `<span class="dot-s ${ok ? 'ok' : 'bad'}"></span>`;
  box.innerHTML = `${secTitle('الإذونات')}
    <div class="sw-row"><div>${dot(p === 'granted')}الإشعارات</div>${p === 'granted' ? '<span class="muted small">شغالة</span>' : '<button class="btn primary" data-action="perm">فعّل</button>'}</div>
    ${isNative() ? `<div class="sw-row"><div>${dot(ex === 'granted')}المنبهات الدقيقة<div class="faint small">عشان الصلاة تيجي في معادها بالظبط</div></div>${ex === 'granted' ? '<span class="muted small">شغالة</span>' : '<button class="btn" data-action="perm">فعّل</button>'}</div>` : ''}
    <div class="sw-row"><div>${dot(mic)}التسجيل الصوتي${isNative() ? '<div class="faint small">للشغل من غير نت: نزّل "العربية" من إعدادات Google ← التعرف على الكلام بلا إنترنت</div>' : ''}</div><span class="muted small">${mic ? 'متاح' : 'مش متاح هنا'}</span></div>
    <div class="sw-row"><div>${dot(tts)}صوت المدرب (النطق)${isNative() ? '<div class="faint small">لو مش شغال: إعدادات الموبايل ← تحويل النص لكلام ← نزّل العربي</div>' : ''}</div><span class="muted small">${tts ? 'متاح' : 'مش متاح'}</span></div>
    ${!isNative() ? '<p class="faint small" style="margin:10px 0 0">على المتصفح، التذكيرات بتشتغل طول ما الصفحة مفتوحة بس. نسخة الأندرويد بتشتغل والتطبيق مقفول.</p>' : ''}`;
}

// ———————————————————————— الشيتات ————————————————————————
function openSheet(html, { full = false } = {}) {
  if (ui.sheetStop) { ui.sheetStop(); ui.sheetStop = null; }
  const sh = $('#sheet');
  sh.classList.toggle('full', full);
  sh.innerHTML = '<div class="grab"></div>' + html;
  sh.classList.add('open');
  $('#backdrop').classList.add('open');
}
function closeSheet() {
  if (ui.rec) { clearInterval(ui.rec.timer); try { ui.rec.session && ui.rec.session.cancel(); } catch {} ui.rec = null; }
  if (ui.sheetStop) { ui.sheetStop(); ui.sheetStop = null; }
  stopPlayer();
  const sh = $('#sheet');
  sh.classList.remove('open');
  $('#backdrop').classList.remove('open');
  setTimeout(() => { if (!sh.classList.contains('open')) sh.classList.remove('full'); }, 250);
}
const sheetOpen = () => $('#sheet').classList.contains('open');

// ——— التسجيل ———
// الشاشة: دايرة بتتنفس مع صوتك، وعدّاد، والكلام بيظهر وإنت بتتكلم.
// "خلصت" دايماً بترجع (أقصى حاجة 2.5 ثانية) حتى لو محرك الكلام علّق.
const fmtSec = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
function recSheetHtml(question) {
  return `<div class="rec" id="rec">${question ? `<div class="q">${esc(question.q)}</div>` : ''}
    <div class="rec-top"><i class="dot-live"></i><span id="rec-state">بجهّز المايك…</span><span class="timer" id="rec-timer">0:00</span></div>
    <div class="orb-wrap"><i class="halo h2"></i><i class="halo"></i><div class="orb">${ICON.mic}</div></div>
    <div class="live" id="live"></div>
    <div class="rec-actions">
      <button class="round" data-action="rec-cancel" aria-label="إلغاء">${ICON.close}</button>
      <button class="btn primary done-btn" data-action="rec-stop" id="rec-done">${ICON.check} خلصت</button>
      <button class="round" data-action="rec-type" aria-label="اكتب بدل الصوت">${ICON.keyboard}</button>
    </div>
    <div class="hint" id="rec-hint">لو سكتّ شوية هفضل سامعك. دوس "خلصت" لما تخلص.</div></div>`;
}
const REC_STATE = { listening: 'بسمعك…', speaking: 'بسمعك…', processing: 'بسمعك…', restarting: 'لسه سامعك…', stopped: 'وقف' };
async function startCapture({ question = null, prefix = '' } = {}) {
  if (ui.rec) return;
  stopSpeaking();
  if (!(await voiceAvailable())) return openTextCapture(question, 'التسجيل الصوتي مش متاح هنا، اكتب بدل كده.', prefix);
  openSheet(recSheetHtml(question));
  const rec = ui.rec = { question, prefix, session: null, text: prefix, startedAt: Date.now(), ended: false, timer: null, stopping: false };
  const setLive = (t) => { const l = $('#live'); if (l) { l.textContent = t; l.scrollTop = l.scrollHeight; } };
  if (prefix) setLive(prefix);
  rec.timer = setInterval(() => {
    if (ui.rec !== rec) return clearInterval(rec.timer);
    const el = $('#rec-timer'); if (el && !rec.ended) el.textContent = fmtSec(Math.floor((Date.now() - rec.startedAt) / 1000));
  }, 500);
  let levelFrame = 0;
  try {
    const session = await startDictation({
      onText: (t) => { if (ui.rec !== rec) return; rec.text = (prefix + ' ' + t).trim(); setLive(rec.text); },
      onState: (st) => { if (ui.rec !== rec || rec.stopping) return; const el = $('#rec-state'); if (el && REC_STATE[st]) el.textContent = REC_STATE[st]; },
      onLevel: (v) => {
        if (ui.rec !== rec) return;
        cancelAnimationFrame(levelFrame);
        levelFrame = requestAnimationFrame(() => { const r = $('#rec'); if (r) { r.classList.add('has-level'); r.style.setProperty('--lv', v.toFixed(2)); } });
      },
      onError: ({ message }) => { if (ui.rec === rec) { const h = $('#rec-hint'); if (h) h.textContent = message; } },
      onEnded: ({ text, reason }) => {
        if (ui.rec !== rec || rec.stopping) return;
        rec.ended = true;
        if (text) { rec.text = (prefix + ' ' + text).trim(); setLive(rec.text); }
        const r = $('#rec'); if (r) r.classList.add('ended');
        const el = $('#rec-state'); if (el) el.textContent = reason === 'background' ? 'وقف لما خرجت من التطبيق' : reason === 'max' ? 'وقف بعد 10 دقايق' : 'المايك وقف';
        const d = $('#rec-done'); if (d) d.innerHTML = `${ICON.check} ${rec.text ? 'احفظ' : 'قفل'}`;
        const h = $('#rec-hint'); if (h && reason !== 'error') h.textContent = 'تقدر تحفظ اللي اتقال، أو تقفل وتسجل تاني.';
      },
    });
    if (ui.rec !== rec) { session.cancel(); return; }
    rec.session = session;
  } catch (e) {
    clearInterval(rec.timer);
    if (ui.rec !== rec) return; // المستخدم قفل الشاشة قبل ما المايك يشتغل
    ui.rec = null;
    openTextCapture(question, e.message || 'حصلت مشكلة في المايك', prefix);
  }
}
async function stopCapture() {
  const rec = ui.rec;
  if (!rec || rec.stopping) return;
  rec.stopping = true;
  const st = $('#rec-state'); if (st) st.textContent = 'بكتب…';
  const d = $('#rec-done'); if (d) { d.disabled = true; d.style.opacity = '.6'; }
  let text = rec.text;
  try { if (rec.session && !rec.ended) { const t = await rec.session.stop(); if (t) text = (rec.prefix + ' ' + t).trim(); } } catch {}
  clearInterval(rec.timer);
  if (ui.rec !== rec) return; // اتقفلت من مكان تاني
  ui.rec = null;
  text = (text || '').trim();
  if (!text) { closeSheet(); toast('ما سمعتش حاجة. قرّب الموبايل وجرّب تاني.'); return; }
  handleCapturedText(text, { source: 'voice', question: rec.question });
}
function openTextCapture(question = null, note = '', prefill = '') {
  openSheet(`<h3>${question ? 'جاوب' : 'سجّل'}</h3>
    ${note ? `<p class="muted small">${esc(note)}</p>` : ''}
    ${question ? `<div class="q-quote">${esc(question.q)}</div>` : ''}
    <form data-form="text-capture">
      <div class="field"><textarea name="t" placeholder="${question ? 'اكتب إجابتك براحتك…' : 'اكتب أي حاجة، ولو أكتر من حاجة افصل بينهم بسطر جديد'}">${esc(prefill)}</textarea></div>
      <button class="btn primary block">حفظ</button>
    </form>`);
  ui.textQuestion = question;
  setTimeout(() => $('#sheet textarea')?.focus(), 250);
}
function handleCapturedText(text, { source = 'text', question = null, direct = false } = {}) {
  if (question) {
    store.addItems([{ type: 'idea', text, question: question.q, questionId: question.id, source }]);
    closeSheet();
    toast('اتحفظت الإجابة كفكرة محتوى');
    pickQuestion();
    render();
    return;
  }
  const items = parseCapture(text, ctx()).map((i) => ({ ...i, source }));
  if (!items.length) { closeSheet(); return; }
  if (direct || (items.length === 1 && source === 'text') || (source === 'voice' && store.settings().reviewVoice === false)) { saveParsed(items); return; }
  ui.review = items;
  ui.reviewRaw = text;
  renderReview();
}
function renderReview() {
  const items = ui.review;
  openSheet(`<h3>اتسجل ${plural(items.length, 'حاجة واحدة', 'حاجتين', 'حاجات')}</h3>
    <p class="muted small" style="margin-top:-6px">دوس على النوع تغيّره، أو عدّل الكلام لو المايك غلط.</p>
    ${items.map((it, i) => `<div class="ri">
      <div class="ri-top"><button class="tag ${it.type}" data-action="review-type" data-i="${i}">${TYPE_META[it.type].label}</button>
      <button class="icon-btn sm" data-action="review-del" data-i="${i}" aria-label="شيل">${ICON.close}</button></div>
      <textarea data-review-text="${i}" rows="2">${esc(it.text)}</textarea>
      <div class="ri-meta">${it.dueLabel ? `<span>${esc(it.dueLabel)}</span>` : ''}${it.amount != null ? `<span>${fmtMoney(it.amount)} · ${esc(it.category || '')}</span>` : ''}</div>
    </div>`).join('')}
    <div class="btn-row" style="margin-top:14px"><button class="btn" data-action="review-more">${ICON.mic} كمّل</button><button class="btn primary" data-action="review-save">${ICON.check} حفظ${items.length > 1 ? ' الكل' : ''}</button></div>
    <div style="text-align:center;margin-top:8px"><button class="link plain" data-action="review-cancel">إلغاء</button></div>
    <details style="margin-top:12px"><summary class="faint small">الكلام الأصلي</summary><p class="muted small">${esc(ui.reviewRaw)}</p></details>`);
}
function saveParsed(items) {
  const created = store.addItems(items);
  closeSheet();
  const c = created[0];
  const summary = created.length === 1 ? `اتسجلت ${TYPE_META[c.type].label}${c.dueLabel ? ' · ' + c.dueLabel : ''}${c.amount != null ? ' · ' + fmtMoney(c.amount) : ''}` : `اتسجل ${plural(created.length, 'حاجة', 'حاجتين', 'حاجات')}`;
  toast(summary, () => { created.forEach((x) => store.removeItem(x.id)); render(); resync(); });
  render();
  resync();
}

// ——— تعديل عنصر ———
function openEdit(id) {
  const it = store.item(id);
  if (!it) return;
  const dueVal = it.due ? toLocalInput(new Date(it.due)) : '';
  const money = it.type === 'expense' || it.type === 'income';
  const goals = store.get().goals.filter((g) => !g.done || g.id === it.goalId);
  openSheet(`<h3>تعديل</h3>
  <form data-form="edit" data-id="${id}">
    <div class="seg">${Object.entries(TYPE_META).map(([k, m]) => `<button type="button" class="${it.type === k ? 'on' : ''}" data-action="edit-type" data-k="${k}">${m.label}</button>`).join('')}</div>
    <input type="hidden" name="type" value="${it.type}" />
    <div class="field"><label>الكلام</label><textarea name="text">${esc(it.text)}</textarea></div>
    ${it.question ? `<div class="field"><label>السؤال</label><div class="muted small">${esc(it.question)}</div></div>` : ''}
    <div class="${it.type === 'task' ? '' : 'hidden'}" data-show="task">
      <div class="field"><label>المعاد</label><input type="datetime-local" name="due" value="${dueVal}" /></div>
      <div class="field"><label>الهدف</label><select name="goalId"><option value="">من غير هدف</option>${goals.map((g) => `<option value="${g.id}" ${it.goalId === g.id ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></div>
    </div>
    <div class="two ${money ? '' : 'hidden'}" data-show="money">
      <div class="field"><label>المبلغ</label><input type="number" step="0.01" name="amount" value="${it.amount ?? ''}" /></div>
      <div class="field"><label>التصنيف</label><input name="category" value="${esc(it.category || '')}" /></div>
      ${accounts().length > 1 ? `<div class="field" style="grid-column:1/-1"><label>الحساب</label><select name="accountId">${accounts().map((a) => `<option value="${a.id}" ${(it.accountId || accounts()[0].id) === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>` : ''}
    </div>
    <div class="btn-row"><button type="button" class="btn danger" data-action="delete" data-id="${id}">${ICON.trash} مسح</button><button class="btn primary">حفظ</button></div>
    <p class="faint small" style="text-align:center">اتسجلت ${new Date(it.createdAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })}</p>
  </form>`);
}
function toLocalInput(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ——— توست ———
let toastTimer;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button data-action="undo">تراجع</button>' : ''}`;
  t._undo = undo;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), undo ? 5000 : 2600);
}

// ———————————————————————— الأحداث ————————————————————————
async function resync() { try { await syncNotifications(store.get()); } catch (e) { console.error(e); } }
let resyncTimer;
function resyncSoon() { clearTimeout(resyncTimer); resyncTimer = setTimeout(resync, 800); }
const keepScroll = (fn) => { const y = window.scrollY; fn(); window.scrollTo(0, y); };

const actions = {
  'capture-voice': () => startCapture(),
  'rec-stop': () => stopCapture(),
  'rec-cancel': () => closeSheet(),
  'rec-type': () => { const rec = ui.rec; const t = rec ? rec.text : ''; const q = rec ? rec.question : null; closeSheet(); setTimeout(() => openTextCapture(q, '', t), 260); },
  'review-more': () => { syncReviewText(); const raw = ui.reviewRaw || ''; ui.review = null; closeSheet(); setTimeout(() => startCapture({ prefix: raw }), 260); },
  'roll-overdue': () => {
    const now = new Date();
    const list = store.get().items.filter((i) => i.type === 'task' && !i.done && i.due && new Date(i.due) < now && !sameDay(new Date(i.due), now));
    if (!list.length) return;
    const before = list.map((i) => ({ id: i.id, due: i.due, hasTime: i.hasTime, dueLabel: i.dueLabel }));
    list.forEach((i) => store.updateItem(i.id, { due: new Date(new Date().setHours(23, 0, 0, 0)).toISOString(), hasTime: false, dueLabel: 'النهارده' }));
    keepScroll(render); resyncSoon();
    toast(`اتنقل ${plural(list.length, 'مهمة', 'مهمتين', 'مهام')} للنهارده`, () => { before.forEach((b) => store.updateItem(b.id, { due: b.due, hasTime: b.hasTime, dueLabel: b.dueLabel })); keepScroll(render); resyncSoon(); });
  },
  'plan-toggle': (el) => { ui.planOpen = !ui.planOpen; const d = el.closest('details'); if (d) d.open = ui.planOpen; },
  'close-sheet': () => closeSheet(),
  'toggle-prayer': (el) => { const k = el.dataset.k; const d = store.day(); store.updateDay({ prayers: { [k]: !d.prayers?.[k] } }); if (!d.prayers?.[k]) vibrate(15); keepScroll(render); },
  'water-add': () => {
    const d = store.day(); const n = (d.water || 0) + 1;
    store.updateDay({ water: n }); vibrate(10); keepScroll(render);
    toast(n === store.settings().waterGoal ? 'خلصت هدف المية النهارده' : `كوباية رقم ${n}`, () => { store.updateDay({ water: Math.max(0, store.day().water - 1) }); keepScroll(render); });
  },
  'toggle-food': (el) => { const k = el.dataset.k; const d = store.day(); store.updateDay({ food: { [k]: !d.food?.[k] } }); keepScroll(render); },
  'open-azkar': (el) => { ui.azkarTab = el.dataset.tab; go('azkar'); },
  'azkar-tab': (el) => { ui.azkarTab = el.dataset.k; render(); },
  'toggle-done': (el) => {
    const it = store.item(el.dataset.id);
    if (!it) return;
    store.updateItem(it.id, { done: !it.done, doneAt: !it.done ? new Date().toISOString() : null, star: it.done ? it.star : false });
    keepScroll(render); resyncSoon();
    if (!it.done) { vibrate(20); toast('برافو، خلصت', () => { store.updateItem(it.id, { done: false, doneAt: null, star: it.star }); keepScroll(render); }); }
    if (sheetOpen() && $('#sheet form[data-form="goal"]')) goalSheet($('#sheet form').dataset.id);
  },
  'star': (el) => {
    const it = store.item(el.dataset.id);
    if (!it) return;
    if (!it.star && store.get().items.filter((i) => i.type === 'task' && !i.done && i.star).length >= 3) { toast('خليهم 3 بس عشان تركز. شيل نجمة الأول.'); return; }
    store.updateItem(it.id, { star: !it.star }); keepScroll(render);
  },
  'edit': (el) => openEdit(el.dataset.id),
  'edit-type': (el) => {
    const form = el.closest('form'); form.type.value = el.dataset.k;
    form.querySelectorAll('[data-action="edit-type"]').forEach((b) => b.classList.toggle('on', b === el));
    form.querySelector('[data-show="task"]').classList.toggle('hidden', el.dataset.k !== 'task');
    form.querySelector('[data-show="money"]').classList.toggle('hidden', !['expense', 'income'].includes(el.dataset.k));
  },
  'delete': (el) => { const it = store.item(el.dataset.id); if (!it) return closeSheet(); store.removeItem(it.id); closeSheet(); render(); resyncSoon(); toast('اتمسحت', () => { store.restoreItem(it); render(); resyncSoon(); }); },
  'filter': (el) => { ui.filter = el.dataset.k; render(); },
  'toggle-show-done': () => { ui.showDone = !ui.showDone; keepScroll(render); },
  'review-type': (el) => {
    const i = +el.dataset.i; const order = ['task', 'idea', 'expense', 'income', 'note']; const it = ui.review[i];
    syncReviewText();
    it.type = order[(order.indexOf(it.type) + 1) % order.length];
    if ((it.type === 'expense' || it.type === 'income') && it.amount == null) { const re = classify(it.text, ctx()); it.amount = re.amount ?? null; it.category = it.type === 'expense' ? expenseCategory(normalize(it.text)) : 'دخل'; }
    if (it.type === 'task' && !it.due) { const t = classify('مهمه ' + it.text, ctx()); if (t.due) { it.due = t.due; it.hasTime = t.hasTime; it.dueLabel = t.dueLabel; } }
    renderReview();
  },
  'review-del': (el) => { syncReviewText(); ui.review.splice(+el.dataset.i, 1); if (!ui.review.length) closeSheet(); else renderReview(); },
  'review-cancel': () => { ui.review = null; closeSheet(); },
  'review-save': () => { syncReviewText(); const items = ui.review.filter((i) => i.text.trim()); ui.review = null; saveParsed(items); },
  'undo': () => { const t = $('#toast'); if (t._undo) t._undo(); t._undo = null; t.classList.remove('show'); },
  // التمرين
  'w-tab': (el) => { ui.wTab = el.dataset.k; render(); },
  'lib-cat': (el) => { ui.libCat = el.dataset.k; keepScroll(render); },
  'ex-info': (el) => exerciseSheet(el.dataset.id),
  'ex-mode': (el) => {
    const id = el.dataset.id; const ex = EXERCISES[id]; const box = $('#ex-anim');
    if (!ex || !box) return;
    if (ui.sheetStop) ui.sheetStop();
    ui.sheetStop = showExercise(box, id, ex, { mode: el.dataset.mode });
    el.parentElement.querySelectorAll('button').forEach((b) => { const on = b === el; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  },
  'try-ex': (el) => { const id = el.dataset.id; closeSheet(); setTimeout(() => startPlayer({ single: id }), 60); },
  'ex-done': (el) => { const i = el.dataset.i; const d = store.day(); store.updateDay({ workoutDone: { [i]: !d.workoutDone?.[i] } }); keepScroll(render); },
  'workout-done': () => { const d = store.day(); store.updateDay({ workout: !d.workout }); keepScroll(render); resyncSoon(); if (!d.workout) toast('عاش، يوم كمان في البرنامج'); },
  'pick-program': (el) => {
    const p = programById(el.dataset.id);
    if (p.id === store.settings().programId) return;
    if (!confirm(`تبدأ "${p.name}" من النهارده؟`)) return;
    store.updateSettings({ programId: p.id, programStart: todayKey() });
    ui.wTab = 'today'; render(); toast('البرنامج اتغيّر');
  },
  'player-start': () => startPlayer(),
  'player-close': () => { const p = ui.player; const finished = p && p.done; closeSheet(); render(); if (p && !finished && !p.single) toast('اللي خلصته اتحفظ. كمّل وقت ما تحب.'); },
  'player-main': () => {
    const p = ui.player; if (!p) return;
    const ex = EXERCISES[p.blocks[p.i].id];
    if (p.phase === 'work' && ex.kind !== 'reps') { p.paused = !p.paused; return renderPlayer(); }
    vibrate(20); playerNext(); renderPlayer();
  },
  'player-skip': () => {
    const p = ui.player; if (!p) return;
    if (p.phase === 'rest' && p.restNext) { playerNext(); return renderPlayer(); }
    if (p.i + 1 >= p.blocks.length) { playerFinish(); return renderPlayer(); }
    p.i++; p.set = 1; p.paused = false; enterWork(); renderPlayer();
  },
  'player-prev': () => { const p = ui.player; if (!p) return; p.i = Math.max(0, p.phase === 'rest' || p.set > 1 ? p.i : p.i - 1); p.set = 1; p.paused = false; p.restNext = false; enterWork(); renderPlayer(); },
  'player-voice': () => {
    const p = ui.player; if (!p) return;
    p.voice = !p.voice; store.updateSettings({ coachVoice: p.voice });
    if (!p.voice) stopSpeaking(); else coach('المدرب معاك');
    renderPlayer();
  },
  'test-tts': async () => {
    if (!(await ttsAvailable())) return toast('النطق مش متاح. نزّل صوت عربي من إعدادات "تحويل النص لكلام"');
    speak('أهلاً. أنا المدرب بتاعك. يلا نبدأ');
  },
  'player-how': () => { const p = ui.player; if (!p) return; p.how = !p.how; $('#sheet .how')?.classList.toggle('hidden', !p.how); },
  // النوم
  'bed': () => { store.mutate((s) => { s.sleep.push({ bed: new Date().toISOString(), wake: null }); if (s.sleep.length > 400) s.sleep.splice(0, s.sleep.length - 400); }); keepScroll(render); toast('تصبح على خير. الموبايل بعيد عن السرير'); },
  'wake': () => {
    const o = sleepOpen(); if (!o) return;
    const h = (Date.now() - new Date(o.bed)) / 3600000;
    store.mutate((s) => { const last = s.sleep[s.sleep.length - 1]; if (h > 16 || h < 0.5) s.sleep.pop(); else last.wake = new Date().toISOString(); });
    keepScroll(render);
    toast(h > 16 || h < 0.5 ? 'التسجيل ده مش منطقي، اتشال' : `نمت ${fmtHours(h)} ساعة. صباح الخير`);
  },
  'sleep-undo': () => { if (!confirm('تمسح آخر ليلة متسجلة؟')) return; store.mutate((s) => { s.sleep.pop(); }); render(); },
  // الأهداف
  'goal-new': () => goalSheet(null),
  'goal-horizon': (el) => {
    const f = el.closest('form'); f.horizon.value = el.dataset.k;
    el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === el));
  },
  'goal-save': (el) => {
    const f = el.closest('form'); const n = Number(f.saveAmt.value);
    if (!n) return toast('اكتب المبلغ');
    const note = f.saveNote.value.trim();
    store.mutate((s) => { const g = s.goals.find((x) => x.id === el.dataset.id); (g.saved ||= []).push({ id: uid(), amount: n, note, at: new Date().toISOString() }); });
    goalSheet(el.dataset.id); render(); toast(n > 0 ? `حوّشت ${fmtMoney(n)}` : `سحبت ${fmtMoney(-n)}`);
  },
  'goal-win': (el) => {
    const f = el.closest('form'); const text = f.winText.value.trim();
    if (!text) return toast('اكتب حققت إيه');
    store.mutate((s) => { const g = s.goals.find((x) => x.id === el.dataset.id); (g.wins ||= []).push({ id: uid(), text, at: new Date().toISOString() }); });
    goalSheet(el.dataset.id); render(); toast('برافو! اتسجل');
  },
  'goal-save-del': (el) => { store.mutate((s) => { const g = s.goals.find((x) => x.id === el.dataset.id); g.saved = (g.saved || []).filter((x) => x.id !== el.dataset.e); }); goalSheet(el.dataset.id); render(); },
  'goal-win-del': (el) => { store.mutate((s) => { const g = s.goals.find((x) => x.id === el.dataset.id); g.wins = (g.wins || []).filter((x) => x.id !== el.dataset.e); }); goalSheet(el.dataset.id); render(); },
  'goal-open': (el) => goalSheet(el.dataset.id),
  'goal-toggle': (el) => { store.mutate((s) => { const g = s.goals.find((x) => x.id === el.dataset.id); if (g) g.done = !g.done; }); closeSheet(); render(); toast('اتحدّث الهدف'); },
  'goal-del': (el) => {
    const id = el.dataset.id; const g = store.get().goals.find((x) => x.id === id);
    store.mutate((s) => { s.goals = s.goals.filter((x) => x.id !== id); });
    closeSheet(); render();
    toast('الهدف اتمسح (المهام فضلت)', () => { store.mutate((s) => { s.goals.push(g); }); render(); });
  },
  // المراجعة والفلوس
  'review-to-tasks': () => {
    const f = $('form[data-form="review"]'); if (!f) return;
    const lines = f.next.value.split('\n').map((x) => x.replace(/^[\s\d.\-–•*]+/, '').trim()).filter(Boolean).slice(0, 5);
    if (!lines.length) return toast('اكتب أهم 3 حاجات الأول');
    saveReviewForm(f);
    store.addItems(lines.map((text) => ({ type: 'task', text, star: false, source: 'review' })));
    render(); toast(`اتعمل ${plural(lines.length, 'مهمة', 'مهمتين', 'مهام')}`);
  },
  'set-budget': () => budgetSheet(),
  'money-tab': (el) => { ui.moneyTab = el.dataset.k; render(); },
  'money-add': (el) => moneySheet(el.dataset.k),
  'pick-chip': (el) => {
    const box = el.parentElement; box.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === el));
    box.parentElement.querySelector('input[name="category"]').value = el.dataset.k;
  },
  'acc-new': () => accountSheet(null),
  'acc-open': (el) => accountSheet(el.dataset.id),
  'acc-del': (el) => {
    const id = el.dataset.id; const accs = accounts();
    if (accs.length < 2) return;
    const to = accs.find((a) => a.id !== id);
    if (!confirm(`تمسح المكان ده؟ حركاته هتتنقل لـ "${to.name}".`)) return;
    store.mutate((s) => { s.accounts = accs.filter((a) => a.id !== id); s.items.forEach((i) => { if (i.accountId === id) i.accountId = to.id; }); });
    closeSheet(); render(); toast('اتمسح');
  },
  // المحتوى
  'content-cat': (el) => { ui.contentCat = el.dataset.k; ui.qIndex = null; render(); },
  'next-q': () => { pickQuestion(); render(); },
  'answer-voice': () => startCapture({ question: questionPool().find((q) => q.id === ui.qIndex) }),
  'answer-text': () => openTextCapture(questionPool().find((q) => q.id === ui.qIndex)),
  'export-ideas': () => exportIdeas(),
  // الأذكار
  'zikr': (el) => {
    const { period, id } = el.dataset; const max = +el.dataset.max;
    const d = store.day(); const cur = (d.azkar?.[period]?.[id]) || 0;
    if (cur >= max) return;
    const next = cur + 1;
    store.updateDay({ azkar: { [period]: { [id]: next } } });
    vibrate(next === max ? 40 : 8);
    const all = store.day().azkar?.[period] || {};
    if (azkarFor(period).every((z) => (all[z.id] || 0) >= z.count)) {
      store.updateDay({ [period === 'morning' ? 'azkarM' : 'azkarE']: true });
      toast(period === 'morning' ? 'تقبّل الله. أذكار الصباح تمت' : 'تقبّل الله. أذكار المساء تمت');
    }
    keepScroll(render);
  },
  'reset-azkar': (el) => { const p = el.dataset.period; store.updateDay({ azkar: { [p]: Object.fromEntries(azkarFor(p).map((z) => [z.id, 0])) }, [p === 'morning' ? 'azkarM' : 'azkarE']: false }); render(); },
  // الإعدادات
  'perm': async () => { await requestPermission(); await resync(); hydrateSettings(); },
  'test-notif': async () => { const p = await permissionState(); if (p !== 'granted') await requestPermission(); const ok = await testNotification(); toast(ok ? 'هيوصلك إشعار تجربة خلال ثواني' : 'لازم تفعّل الإشعارات الأول'); },
  'locate': () => {
    if (!navigator.geolocation) return toast('تحديد المكان مش متاح');
    toast('بحدد مكانك…');
    navigator.geolocation.getCurrentPosition((pos) => {
      store.updateSettings({ cityId: 'custom', lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4) });
      render(); resyncSoon(); toast('اتحدد مكانك');
    }, () => toast('مقدرتش أحدد المكان. اختار المدينة من القايمة.'), { timeout: 15000 });
  },
  'export': () => shareText('نسخة Life OS', store.exportJSON(), `life-os-${todayKey()}.json`),
  'import': () => $('#import-file').click(),
  'reset': () => { if (confirm('هتمسح كل المهام والأفكار والعادات والإعدادات من الموبايل ده. متأكد؟')) { store.resetAll(); go('today'); resync(); toast('اتمسح كل حاجة'); } },
  'onboard-done': async () => {
    const f = $('#sheet form');
    const city = CITIES.find((c) => c.id === f.city.value) || CITIES[0];
    store.updateSettings({ name: f.name.value.trim(), cityId: city.id, lat: city.lat, lng: city.lng, sleepTime: f.sleep.value || '22:00', onboarded: true, programStart: todayKey() });
    closeSheet(); render();
    await requestPermission();
    await resync();
    toast('جاهز. دوس المايك وقول أول حاجة في دماغك');
  },
};

function syncReviewText() {
  document.querySelectorAll('[data-review-text]').forEach((ta) => { const i = +ta.dataset.reviewText; if (ui.review && ui.review[i]) ui.review[i].text = ta.value; });
}
function saveReviewForm(f) {
  const wk = f.dataset.week;
  store.mutate((s) => { s.reviews[wk] = { good: f.good.value.trim(), bad: f.bad.value.trim(), next: f.next.value.trim(), savedAt: new Date().toISOString() }; });
}

async function shareText(title, text, filename) {
  const Share = window.capacitorShare && window.capacitorShare.Share;
  if (isNative() && Share) { try { await Share.share({ title, text, dialogTitle: title }); return; } catch (e) { console.warn(e); } }
  const blob = new Blob([text], { type: filename.endsWith('.json') ? 'application/json' : 'text/markdown' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function exportIdeas() {
  const ideas = store.get().items.filter((i) => i.type === 'idea');
  if (!ideas.length) return toast('لسه مفيش أفكار');
  const md = ['# أفكار المحتوى — Life OS', `اتصدّرت ${new Date().toLocaleString('ar-EG')}`, '']
    .concat(ideas.map((i, n) => `## ${n + 1}. ${i.question ? i.question : i.text.slice(0, 60)}\n\n${i.text}\n`)).join('\n');
  shareText('أفكار المحتوى', md, `content-ideas-${todayKey()}.md`);
}

function onboarding() {
  const s = store.settings();
  openSheet(`<h3>أهلاً بيك في Life OS</h3>
  <p class="muted small" style="margin-top:-4px">3 حاجات بس وتبدأ. كل بياناتك هتفضل على الموبايل ده.</p>
  <form onsubmit="return false">
    <div class="field"><label>اسمك (اختياري)</label><input name="name" value="${esc(s.name)}" /></div>
    <div class="field"><label>مدينتك (لمواقيت الصلاة)</label><select name="city">${CITIES.map((c) => `<option value="${c.id}" ${c.id === s.cityId ? 'selected' : ''}>${c.name}</option>`).join('')}</select></div>
    <div class="field"><label>عايز تنام الساعة كام؟</label><input name="sleep" type="time" value="${s.sleepTime}" /></div>
    <button type="button" class="btn primary block" data-action="onboard-done">يلا نبدأ</button>
  </form>`);
}

// ——— ربط الأحداث ———
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav],[data-nav-to]');
  if (nav) { go(nav.dataset.nav || nav.dataset.navTo); return; }
  const sw = e.target.closest('[data-switch]');
  if (sw) {
    const path = sw.dataset.switch.split('.');
    const cur = path.reduce((o, k) => o?.[k], store.settings());
    const patch = {}; let o = patch;
    path.forEach((k, i) => { if (i === path.length - 1) o[k] = cur === false; else { o[k] = {}; o = o[k]; } });
    store.updateSettings(patch);
    sw.classList.toggle('on', cur === false);
    sw.setAttribute('aria-pressed', String(cur === false));
    resyncSoon();
    return;
  }
  const a = e.target.closest('[data-action]');
  if (a && actions[a.dataset.action]) { e.preventDefault(); actions[a.dataset.action](a, e); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('[data-action="edit"]')) actions.edit(e.target);
  if (e.key === 'Enter' && e.target.matches('input[name="saveAmt"],input[name="saveNote"],input[name="winText"]')) {
    e.preventDefault();
    const btn = e.target.closest('.inline-add').querySelector('button');
    actions[btn.dataset.action](btn);
  }
});
$('#backdrop').addEventListener('click', () => { if (ui.player && !ui.player.done) return; ui.review = null; closeSheet(); if (ui.view === 'workout') render(); });

document.addEventListener('submit', (e) => {
  const f = e.target;
  e.preventDefault();
  const kind = f.dataset.form;
  if (kind === 'quick') {
    const v = f.q.value.trim(); if (!v) return;
    f.q.value = '';
    handleCapturedText(v, { source: 'text' });
  } else if (kind === 'text-capture') {
    const v = f.t.value.trim(); if (!v) return;
    const q = ui.textQuestion; ui.textQuestion = null;
    handleCapturedText(v, { source: 'text', question: q });
  } else if (kind === 'edit') {
    const id = f.dataset.id;
    const type = f.type.value;
    const patch = { type, text: f.text.value.trim() };
    if (type === 'task') {
      patch.due = f.due.value ? new Date(f.due.value).toISOString() : null;
      patch.hasTime = !!f.due.value;
      patch.dueLabel = f.due.value ? dayLabel(new Date(f.due.value)) + ' ' + fmtTime(new Date(f.due.value)) : null;
      patch.goalId = f.goalId.value || null;
    }
    if (type === 'expense' || type === 'income') {
      patch.amount = f.amount.value === '' ? null : Number(f.amount.value);
      patch.category = f.category.value.trim() || (type === 'expense' ? expenseCategory(normalize(patch.text)) : 'دخل');
      if (f.accountId) patch.accountId = f.accountId.value;
    }
    store.updateItem(id, patch);
    closeSheet(); render(); resyncSoon(); toast('اتعدّل');
  } else if (kind === 'money') {
    const amount = Number(f.amount.value); if (!amount || amount < 0) return toast('اكتب مبلغ صحيح');
    const type = f.dataset.type;
    const category = f.category.value || 'متفرقات';
    const it = { type, amount, category, text: f.text.value.trim() || category, source: 'form' };
    if (f.accountId) it.accountId = f.accountId.value;
    const [made] = store.addItems([it]);
    if (f.date.value && f.date.value !== todayKey()) {
      const d = new Date(f.date.value + 'T12:00:00');
      store.updateItem(made.id, { createdAt: d.toISOString() });
    }
    ui.moneyTab = type === 'income' ? 'in' : 'out';
    closeSheet(); render(); toast(type === 'income' ? 'الدخل اتسجل' : 'المصروف اتسجل', () => { store.removeItem(made.id); render(); });
  } else if (kind === 'account') {
    const name = f.name.value.trim(); if (!name) return;
    const id = f.dataset.id;
    const want = f.balance.value === '' ? null : Number(f.balance.value);
    store.mutate((s) => {
      if (!s.accounts || !s.accounts.length) s.accounts = accounts();
      if (id) {
        const a = s.accounts.find((x) => x.id === id); a.name = name;
        if (want != null) { const cur = accountBalances().find((x) => x.id === id).balance; a.opening = (Number(a.opening) || 0) + (want - cur); }
      } else s.accounts.push({ id: uid(), name, opening: want || 0 });
    });
    ui.moneyTab = 'have'; closeSheet(); render(); toast('اتحفظ');
  } else if (kind === 'budget') {
    const n = Number(f.budget.value);
    store.updateSettings({ budget: isNaN(n) || n < 0 ? 0 : n });
    closeSheet(); render(); toast('الميزانية اتحفظت');
  } else if (kind === 'goal') {
    const title = f.title.value.trim(); if (!title) return;
    const id = f.dataset.id;
    const data = { title, why: f.why.value.trim(), due: f.due.value || '', horizon: f.horizon.value === 'long' ? 'long' : 'short', target: Number(f.target.value) || 0 };
    let gid = id;
    store.mutate((s) => {
      if (id) Object.assign(s.goals.find((x) => x.id === id), data);
      else { gid = uid(); s.goals.unshift({ id: gid, createdAt: new Date().toISOString(), done: false, ...data }); }
    });
    const nt = f.newTask?.value.trim();
    if (nt) { store.addItems([{ type: 'task', text: nt, goalId: gid }]); goalSheet(gid); render(); toast('اتضافت المهمة للهدف'); return; }
    closeSheet(); render(); toast(id ? 'اتحفظ' : 'الهدف اتضاف. اربط بيه مهامك');
  } else if (kind === 'review') {
    saveReviewForm(f); render(); toast('المراجعة اتحفظت');
  }
});

document.addEventListener('input', (e) => {
  if (e.target.matches('[data-input="search"]')) {
    ui.search = e.target.value;
    const pos = e.target.selectionStart;
    render();
    const s = $('[data-input="search"]'); s.focus(); try { s.setSelectionRange(pos, pos); } catch {}
  }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 'import-file') {
    const file = el.files[0]; if (!file) return;
    file.text().then((t) => { store.importJSON(t); go('today'); resync(); toast('اترجعت البيانات'); }).catch((err) => toast(err.message || 'الملف ده مش سليم'));
    el.value = '';
    return;
  }
  const key = el.dataset.set; if (!key) return;
  let val = el.value;
  if (key === 'customQuestions') { store.mutate((s) => { s.customQuestions = val.split('\n').map((x) => x.trim()).filter(Boolean); }); return; }
  if (el.type === 'number') { val = val === '' ? 0 : Number(val); if (isNaN(val)) return; }
  if (key === 'cityId') {
    const c = CITIES.find((x) => x.id === val);
    store.updateSettings(c ? { cityId: c.id, lat: c.lat, lng: c.lng } : { cityId: 'custom' });
    $('#coords')?.classList.toggle('hidden', val !== 'custom');
  } else store.updateSettings({ [key]: val });
  resyncSoon();
});

// ——— الإشعارات والروابط ———
function handleLaunchUrl(url) {
  if (!url) return;
  if (/capture\/voice|action=voice/.test(url)) { go('today'); setTimeout(() => startCapture(), 350); }
  else if (/capture\/text|action=text/.test(url)) { go('today'); setTimeout(() => openTextCapture(), 350); }
  else if (/view=(inbox|tasks)/.test(url)) go('tasks');
  else if (/view=content/.test(url)) go('content');
  else if (/view=workout/.test(url)) go('workout');
}

onNotificationAction((e) => {
  const extra = (e.notification && e.notification.extra) || {};
  const id = e.actionId;
  if (id === 'voice') { go('today'); setTimeout(() => startCapture(), 400); return; }
  if (id === 'type') {
    const v = (e.inputValue || '').trim();
    if (v) handleCapturedText(v, { source: 'text', direct: true });
    else { go('today'); setTimeout(() => openTextCapture(), 400); }
    return;
  }
  if (id === 'drank') { const d = store.day(); store.updateDay({ water: (d.water || 0) + 1 }); render(); toast('كوباية مية زيادة'); return; }
  if (id === 'done' && extra.itemId) { store.updateItem(extra.itemId, { done: true, doneAt: new Date().toISOString() }); render(); resyncSoon(); toast('برافو، خلصت'); return; }
  if (id === 'snooze' && extra.itemId) { const d = new Date(Date.now() + 3600000); store.updateItem(extra.itemId, { due: d.toISOString(), hasTime: true, dueLabel: dayLabel(d) + ' ' + fmtTime(d) }); render(); resyncSoon(); toast('اتأجلت ساعة'); return; }
  if (extra.kind === 'quick') { go('today'); setTimeout(() => startCapture(), 400); return; }
  if (extra.open && extra.open.startsWith('azkar:')) { ui.azkarTab = extra.open.split(':')[1]; go('azkar'); return; }
  if (extra.open === 'workout' || extra.kind === 'workout') { ui.wTab = 'today'; go('workout'); return; }
  if (extra.kind === 'sleep' || extra.kind === 'windDown') { go('sleep'); return; }
  if (extra.open === 'inbox') { go('tasks'); return; }
  if (extra.kind === 'task' && extra.itemId) { go('tasks'); setTimeout(() => openEdit(extra.itemId), 300); return; }
  go('today');
});

async function boot() {
  render();
  await initNotifications();
  const App = window.capacitorApp && window.capacitorApp.App;
  if (isNative() && App) {
    App.addListener('appUrlOpen', (d) => handleLaunchUrl(d.url));
    App.addListener('resume', () => { if (!sheetOpen()) render(); resync(); });
    App.addListener('backButton', () => {
      if (sheetOpen()) { ui.review = null; closeSheet(); if (ui.view === 'workout') render(); }
      else if (SUBVIEWS.includes(ui.view)) go('more');
      else if (ui.view !== 'today') go('today');
      else App.minimizeApp ? App.minimizeApp() : App.exitApp();
    });
    try { const l = await App.getLaunchUrl(); if (l && l.url) handleLaunchUrl(l.url); } catch {}
  } else {
    handleLaunchUrl(location.search);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheetOpen()) render(); });
  }
  if (!store.settings().onboarded) onboarding();
  resync();
  let lastDay = todayKey();
  setInterval(() => {
    const k = todayKey();
    if (k !== lastDay) { lastDay = k; if (!sheetOpen()) render(); resync(); return; }
    const c = $('[data-countdown]');
    if (c) {
      const ms = +c.dataset.countdown - Date.now();
      if (ms <= 0 && !sheetOpen() && ui.view === 'today') keepScroll(render); else c.textContent = countdown(ms);
    }
  }, 30000);
}

window.__lifeos = { store, render, go, VERSION, ui };
boot();
