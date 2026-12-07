// بيبني جدول التذكيرات (Pure) — نفس الجدول بيتعرض في "خطة اليوم" وبيتبعت للإشعارات.
import { arabicPrayerName, fmtTime } from './parser.js';

export const SLOT = {
  fajr: 10, dhuhr: 11, asr: 12, maghrib: 13, isha: 14,
  azkarM: 20, azkarE: 21, plan: 22, review: 23,
  workout: 30, nap: 31, windDown: 32, sleep: 33,
  water: 40, // 40..59
};

function dayNumber(d) {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

/** ID ثابت لكل تذكير (نفس اليوم + نفس النوع = نفس الرقم) عشان إعادة الجدولة ما تكررش */
export function notifId(date, slot) {
  return 1000 + (dayNumber(date) % 900) * 100 + slot; // < 100000
}

export function parseHM(s, base) {
  const [h, m] = String(s || '0:0').split(':').map((x) => parseInt(x, 10) || 0);
  const d = new Date(base); d.setHours(h, m, 0, 0); return d;
}

const addMin = (d, m) => new Date(d.getTime() + m * 60000);

/**
 * يرجع أحداث يوم واحد.
 * كل حدث: { id, kind, at: Date, title, body, channel, actionType?, anchor }
 */
export function buildDay(date, settings, prayers) {
  const s = settings;
  const n = s.notify || {};
  const ev = [];
  const push = (slot, kind, at, title, body, channel, extra = {}) =>
    ev.push({ id: notifId(date, slot), kind, at, title, body, channel, ...extra });

  // الصلاة
  for (const k of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
    push(SLOT[k], 'prayer', prayers[k], `حان الآن موعد صلاة ${arabicPrayerName(k)}`,
      k === 'fajr' ? 'الصلاة خير من النوم 🤍 قوم اتوضى وابدأ يومك بدري' : 'سيب اللي في إيدك دقايق وصلي', 'prayer',
      { enabled: n.prayer !== false, prayer: k });
  }
  // الأذكار
  push(SLOT.azkarM, 'azkar', addMin(prayers.fajr, s.azkarMorningAfterFajr ?? 20), 'أذكار الصباح ☀️',
    'خمس دقايق تحصّن بيها يومك', 'habits', { enabled: n.azkar !== false, open: 'azkar:morning' });
  push(SLOT.azkarE, 'azkar', addMin(prayers.asr, s.azkarEveningAfterAsr ?? 20), 'أذكار المساء 🌙',
    'خمس دقايق قبل المغرب', 'habits', { enabled: n.azkar !== false, open: 'azkar:evening' });
  // التخطيط والمراجعة
  push(SLOT.plan, 'plan', addMin(prayers.fajr, s.planAfterFajr ?? 40), 'خطّط يومك 🎯',
    'اختار أهم 3 حاجات النهارده. لو عملتهم بس، يومك ناجح.', 'habits', { enabled: n.plan !== false, open: 'today' });
  push(SLOT.review, 'review', addMin(parseHM(s.sleepTime, date), -60), 'راجع يومك ✍️',
    'إيه اللي خلص؟ إيه اللي يتنقل لبكرة؟ وسجّل مصاريف النهارده.', 'habits', { enabled: n.review !== false, open: 'inbox' });

  // التمرين
  const workoutAt = s.workoutTime && s.workoutTime !== 'asr' ? parseHM(s.workoutTime, date) : addMin(prayers.asr, 40);
  push(SLOT.workout, 'workout', workoutAt, 'وقت التمرين 💪', 'تمرين النهارده جاهز. ابدأ بالإحماء بس والباقي هييجي لوحده.',
    'habits', { enabled: n.workout !== false, open: 'workout' });

  // القيلولة
  if (s.napEnabled !== false) {
    push(SLOT.nap, 'nap', addMin(prayers.dhuhr, s.napAfterDhuhr ?? 30), 'قيلولة قصيرة 😴',
      `${s.napMinutes ?? 30} دقيقة بس، اظبط منبه. هتفرق في تركيزك باقي اليوم.`, 'habits', { enabled: n.nap !== false });
  }

  // النوم
  const sleepAt = parseHM(s.sleepTime || '22:00', date);
  push(SLOT.windDown, 'sleep', addMin(sleepAt, -(s.windDownMinutes ?? 45)), 'ابدأ تهدّي 🌙',
    'اقفل الشغل، نوّر خافت، جهّز هدومك لبكرة. النوم بدري = فجر بدري.', 'habits', { enabled: n.sleep !== false });
  push(SLOT.sleep, 'sleep', addMin(sleepAt, -15), 'الموبايل برّه السرير 📵',
    `نومك ${fmtTime(sleepAt)}. الفجر مستنيك.`, 'habits', { enabled: n.sleep !== false });

  // المية
  if (n.water !== false) {
    const start = parseHM(s.waterStart || '07:00', date);
    const end = parseHM(s.waterEnd || '20:00', date);
    const every = Math.max(30, s.waterEveryMinutes || 120);
    let i = 0;
    for (let t = new Date(start); t <= end && i < 20; t = addMin(t, every), i++) {
      push(SLOT.water + i, 'water', new Date(t), 'اشرب مية 💧', 'كوباية دلوقتي. جسمك وتركيزك هيشكروك.', 'habits',
        { enabled: true, actionType: 'WATER' });
    }
  }

  return ev.filter((e) => e.enabled !== false).sort((a, b) => a.at - b.at);
}

/** أحداث من دلوقتي لعدد أيام قدام */
export function buildUpcoming(now, settings, prayerFn, days = 3) {
  const out = [];
  for (let d = 0; d < days; d++) {
    const date = new Date(now); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() + d);
    out.push(...buildDay(date, settings, prayerFn(date)));
  }
  return out.filter((e) => e.at > now);
}

/** ID ثابت للمهام */
export function taskNotifId(item) {
  let h = 0;
  for (const c of String(item.id)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return 200000 + (Math.abs(h) % 700000);
}
