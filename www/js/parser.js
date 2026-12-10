// محلل الكلام: بياخد كلام متفرّغ (صوت أو كتابة) ويقسمه لعناصر:
// مهمة / فكرة / مصروف / دخل / ملاحظة + يطلع المعاد والمبلغ.
// كله محلي 100% ومن غير إنترنت. Pure functions عشان تتختبر في Node.

const DIACRITICS = /[ً-ٰٟۖ-ۭـ]/g;

export function toLatinDigits(s) {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/** تطبيع عربي: نشيل التشكيل ونوحّد الألف والتاء المربوطة والياء */
export function normalize(s) {
  return toLatinDigits(String(s || ''))
    .replace(DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[،؛]/g, ',')
    .replace(/؟/g, '?')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const NUMBER_WORDS = {
  'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'تلات': 3,
  'اربعه': 4, 'اربع': 4, 'خمسه': 5, 'خمس': 5, 'سته': 6, 'ست': 6, 'سبعه': 7, 'سبع': 7,
  'تمانيه': 8, 'ثمانيه': 8, 'تمن': 8, 'تسعه': 9, 'تسع': 9, 'عشره': 10, 'عشر': 10,
  'حداشر': 11, 'احداشر': 11, 'اتناشر': 12, 'اثناشر': 12,
};

// ———————————————————————— التقسيم ————————————————————————

// كلمات بتبدأ عنصر جديد
const CONNECTORS = new Set(['وكمان', 'كمان', 'وبعدين', 'بعدين', 'وبرضو', 'برضو', 'وايضا', 'كذلك']);
const ORDINAL_STARTS = /^(?:و?(?:اول|تاني|ثاني|تالت|ثالث|رابع|خامس|اخر) ?(?:حاجه|حاجة|نقطه|مهمه))$/;

// أفعال لو جت بعد "و" يبقى غالباً عنصر جديد ("اكلم احمد وابعت الفاتوره")
const SPLIT_VERBS = [
  'اكلم', 'كلم', 'اتصل', 'ابعت', 'اعمل', 'اروح', 'روح', 'اشتري', 'ادفع', 'اخلص', 'اراجع', 'اجهز',
  'اكتب', 'افتكر', 'اصلح', 'اقابل', 'اجيب', 'صرفت', 'دفعت', 'اشتريت', 'قبضت', 'استلمت', 'فكره', 'فكرة',
  'لازم', 'متنساش', 'ماتنساش', 'فكرني', 'ذكرني', 'انزل', 'اسجل', 'اصور', 'احجز', 'اذاكر', 'اتعلم',
];

/** يقسم الكلام الطويل لعناصر منفصلة */
export function splitSegments(raw) {
  const firstPass = String(raw || '')
    .split(/[\n.!?؟؛]+|,(?=\s*\S+\s+\S+)/) // الفاصلة تقسم بس لو بعدها جملة
    .map((s) => s.trim())
    .filter(Boolean);

  const out = [];
  for (const chunk of firstPass) {
    const words = chunk.split(/\s+/);
    let cur = [];
    const flush = () => {
      const text = cleanSegment(cur.join(' '));
      if (text) out.push(text);
      cur = [];
    };
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const n = normalize(w);
      const two = normalize(w + ' ' + (words[i + 1] || ''));
      if (CONNECTORS.has(n)) { flush(); continue; }
      if (ORDINAL_STARTS.test(two)) { flush(); i++; continue; }
      if (n.startsWith('و') && n.length > 3 && SPLIT_VERBS.includes(n.slice(1)) && cur.length >= 2) {
        flush();
        cur.push(w.replace(/^و/, ''));
        continue;
      }
      cur.push(w);
    }
    flush();
  }
  return out;
}

const LEADING_FILLERS = /^(?:(?:يا ?سيدي|بص|طيب|اه|ايوه|خلاص|ان|اني|انا|عايز|محتاج)\s+)+/;
function cleanSegment(s) {
  let t = s.trim().replace(/^[,،\s]+|[,،\s]+$/g, '');
  // نشيل الحشو من الأول بس لو الجملة هتفضل مفهومة
  const n = normalize(t);
  const m = n.match(LEADING_FILLERS);
  if (m && n.length - m[0].length > 6 && !/^(?:عايز|محتاج)/.test(n)) {
    t = t.split(/\s+/).slice(m[0].trim().split(/\s+/).length).join(' ');
  }
  return t.trim();
}

// ———————————————————————— التصنيف ————————————————————————

const RX = {
  income: /(قبضت|استلمت|اخدت فلوس|جالي فلوس|جالي تحويل|حولي|حوللي|العميل دفع|عميل دفع|دفعلي|دفعولي|دخلي|اتحولي|ارباح)/,
  expense: /(صرفت|دفعت|اشتريت|حاسبت|اتصرف|دفعنا|اشترينا|جبت .{0,25}ب ?\d|كلفني|كلفتني)/,
  money: /(\d+(?:\.\d+)?\s*(?:جنيه|ج(?=\s|$)|ج\.م|egp|le|pound|دولار|\$|الف|الاف|ريال))|(?:بـ?\s*\d{2,})/,
  idea: /(فكره|فكرة|محتوي|فيديو|ريل|ريلز|بوست|هوك|سكريبت|كورس|كاروسيل|بودكاست|ستوري|اتكلم عن|اعمل محتوي|نزل محتوي|تريند|سلسله|كونتنت|content|reel)/,
  task: /(لازم|محتاج|افتكر|فكرني|ذكرني|متنساش|ماتنساش|كلم|اكلم|اتصل|ابعت|اعمل|اروح|روح|اشتري|ادفع|اخلص|خلص|راجع|اراجع|جهز|اجهز|اكتب|صلح|اصلح|قابل|اقابل|اجيب|هات|مهمه|ميعاد|معاد|احجز|اسلم|اذاكر|انزل|اسجل|اصور|اتعلم|اشحن|ميتنج|meeting|call)/,
  // كلام عن حاجة حصلت (مش مهمة): "نمت متأخر"، "كنت تعبان"
  past: /(?:^|\s)(نمت|صحيت|كنت|حاسس|حسيت|روحت|رحت|قريت|شفت|اكلت)(?=\s|$)/,
  // فعل في الأول: "اصور الريل"، "اكتب الكابشن" = شغل لازم يتعمل
  leadVerb: /^(?:لازم\s+|محتاج\s+)?(اصور|اكتب|انزل|انشر|اسجل|ابعت|اسلم|اخلص|اجهز|اعدل|اراجع)(?=\s|$)/,
};

const EXPENSE_CATEGORIES = [
  ['اكل وشرب', /(اكل|غدا|غداء|عشا|عشاء|فطار|فطور|مطعم|كافيه|قهوه|شاي|سوبر ?ماركت|خضار|فاكهه|عيش|لحمه|فراخ|بقاله|حلويات|ديليفري|طلبات|talabat)/],
  ['مواصلات', /(مواصلات|بنزين|تاكسي|اوبر|uber|كريم|ميكروباص|توكتوك|عربيه|قطر|اتوبيس|ركنه|جراج|سولار)/],
  ['فواتير وبيت', /(كهربا|كهرباء|ميه|مياه|نت|انترنت|فاتوره|رصيد|باقه|ايجار|غاز|صيانه|سباك|كهربائي)/],
  ['شغل وأدوات', /(اشتراك|سيرفر|دومين|domain|hosting|استضافه|chatgpt|claude|كلود|ميدجورني|اداه|subscription|كورس|لابتوب|مايك|كاميرا|اعلان|اعلانات|ads)/],
  ['صحة ورياضة', /(جيم|دكتور|دوا|دواء|صيدليه|علاج|تحاليل|مكملات|بروتين)/],
  ['شخصي', /(هدوم|لبس|جزمه|حلاقه|هديه|خروجه|سينما)/],
];

/** يطلع المبلغ من الكلام */
export function extractAmount(textNorm) {
  const t = textNorm;
  // "2 الف" / "الفين" / "الف و500"
  let m = t.match(/(\d+(?:\.\d+)?)\s*(?:الف|الاف|k)(?=\s|$)/);
  if (m) {
    let v = parseFloat(m[1]) * 1000;
    const rest = t.slice(m.index + m[0].length).match(/^\s*و\s*(\d{1,3})/);
    if (rest) v += parseInt(rest[1], 10);
    return v;
  }
  if (/(?:^|\s)الفين(?:\s|$)/.test(t)) return 2000;
  m = t.match(/(?:^|\s)(?:الف)(?:\s*و\s*(\d{1,3}))?(?:\s|$)/);
  if (m) return 1000 + (m[1] ? parseInt(m[1], 10) : 0);
  // رقم جنبه عملة
  m = t.match(/(\d+(?:\.\d+)?)\s*(?:جنيه|ج(?=\s|$)|ج\.م|egp|le|pound|دولار|\$|ريال)/);
  if (m) return parseFloat(m[1]);
  m = t.match(/(?:ب|بـ)\s*(\d+(?:\.\d+)?)/);
  if (m) return parseFloat(m[1]);
  // أي رقم مش جزء من معاد
  const cleaned = t.replace(/(?:الساعه|ساعه)\s*\d+(?::\d+)?/g, '').replace(/بعد\s*\d+\s*(?:دقيقه|دقايق|دقائق|ساعه|ساعات)/g, '');
  m = cleaned.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

export function expenseCategory(textNorm) {
  for (const [name, rx] of EXPENSE_CATEGORIES) if (rx.test(textNorm)) return name;
  return 'متفرقات';
}

// ———————————————————————— المواعيد ————————————————————————

const PRAYER_WORDS = [
  ['fajr', /(الفجر)/],
  ['dhuhr', /(الضهر|الظهر)/],
  ['asr', /(العصر)/],
  ['maghrib', /(المغرب)/],
  ['isha', /(العشا|العشاء)/],
];

const WEEKDAYS = [
  [0, /(الحد|الاحد)/], [1, /(الاتنين|الاثنين)/], [2, /(التلات|الثلاث|الثلاثاء|التلاتاء)/],
  [3, /(الاربع|الاربعاء)/], [4, /(الخميس)/], [5, /(الجمعه)/], [6, /(السبت)/],
];

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

function readNumberToken(tok) {
  if (tok == null) return null;
  if (/^\d+$/.test(tok)) return parseInt(tok, 10);
  return NUMBER_WORDS[tok] ?? null;
}

/**
 * يطلع المعاد من الكلام.
 * ctx.now: Date
 * ctx.prayerTimesFor(date): { fajr, dhuhr, asr, maghrib, isha } كـ Date (اختياري)
 * يرجع { due: Date|null, hasTime: boolean, label: string|null }
 */
export function extractDue(textNorm, ctx = {}) {
  const now = ctx.now ? new Date(ctx.now) : new Date();
  const t = ' ' + textNorm + ' ';

  // 1) نسبي: بعد X دقيقة/ساعة
  let m = t.match(/بعد\s+(نص|ربع|\d+|[؀-ۿ]+)?\s*(ساعه|ساعتين|ساعات|دقيقه|دقايق|دقائق|دقيقتين)/);
  if (m) {
    const unit = m[2];
    let qty = m[1] === 'نص' ? 0.5 : m[1] === 'ربع' ? 0.25 : readNumberToken(m[1]);
    if (unit === 'ساعتين' || unit === 'دقيقتين') qty = 2;
    if (qty == null) qty = 1;
    const mins = unit.startsWith('ساع') ? qty * 60 : qty;
    const due = new Date(now.getTime() + mins * 60000);
    return { due, hasTime: true, label: 'بعد ' + (mins >= 60 ? (mins / 60) + ' ساعة' : mins + ' دقيقة') };
  }

  // 2) اليوم
  let dayOffset = null;
  if (/\sبعد\s?بكره\s/.test(t)) dayOffset = 2;
  else if (/\s(?:بكره|بكرا)\s/.test(t)) dayOffset = 1; // "غدا" في المصري = الأكل، مش بكرة
  else if (/\s(?:النهارده|انهارده|النهاردا|اليوم)\s/.test(t)) dayOffset = 0;
  else {
    for (const [wd, rx] of WEEKDAYS) {
      if (new RegExp('(?:يوم\\s+)' + rx.source).test(t)) {
        const diff = (wd - now.getDay() + 7) % 7;
        dayOffset = diff === 0 ? 7 : diff;
        break;
      }
    }
  }
  const baseDay = addDays(startOfDay(now), dayOffset ?? 0);

  // 3) بعد/قبل صلاة
  for (const [key, rx] of PRAYER_WORDS) {
    const rel = t.match(new RegExp('(بعد|قبل)\\s+(?:صلاه\\s+)?' + rx.source));
    if (rel && ctx.prayerTimesFor) {
      let pt = ctx.prayerTimesFor(baseDay)[key];
      if (pt) {
        let due = new Date(pt.getTime() + (rel[1] === 'بعد' ? 20 : -30) * 60000);
        if (dayOffset == null && due < now) {
          pt = ctx.prayerTimesFor(addDays(baseDay, 1))[key];
          due = new Date(pt.getTime() + (rel[1] === 'بعد' ? 20 : -30) * 60000);
        }
        return { due, hasTime: true, label: rel[1] + ' ' + arabicPrayerName(key) };
      }
    }
  }

  // 4) الساعة X
  m = t.match(/(?:الساعه|ساعه)\s+(\d{1,2}|[؀-ۿ]+)(?:[:.](\d{2}))?(\s+و\s?(?:نص|ربع|ثلث|\d{1,2}))?(\s+الا\s?(?:ربع|ثلث))?/);
  if (m) {
    let h = readNumberToken(m[1]);
    if (h != null && h >= 0 && h <= 24) {
      let min = m[2] ? parseInt(m[2], 10) : 0;
      if (m[3]) {
        if (/نص/.test(m[3])) min = 30;
        else if (/ربع/.test(m[3])) min = 15;
        else if (/ثلث/.test(m[3])) min = 20;
        else { const n = parseInt(m[3].replace(/\D/g, ''), 10); if (!isNaN(n)) min = n; }
      }
      if (m[4]) { h -= 1; min = /ربع/.test(m[4]) ? 45 : 40; }
      const after = t.slice(m.index + m[0].length, m.index + m[0].length + 20);
      const am = /(الصبح|صباحا|الفجر|بدري)/.test(after) || /\sص\s/.test(after);
      const pm = /(العصر|المغرب|بالليل|بليل|مساء|مساءا|العشا|الضهر|الظهر|بعد الضهر)/.test(after) || /\sم\s/.test(after);
      if (h < 12) {
        if (pm && !(h === 12)) h += (/(الضهر|الظهر)/.test(after) && h >= 11) ? 0 : 12;
        else if (!am && !pm) {
          // من غير قرينة: 1-6 غالباً بعد الضهر، 7-11 الصبح لو لسه مجاش وإلا بالليل
          if (h >= 1 && h <= 6) h += 12;
          else if ((dayOffset ?? 0) === 0) {
            const cand = new Date(baseDay); cand.setHours(h, min, 0, 0);
            if (cand < now) h += 12;
          }
        }
      }
      if (h === 24) h = 0;
      let due = new Date(baseDay); due.setHours(h, min, 0, 0);
      if (dayOffset == null && due < now) due = addDays(due, 1);
      return { due, hasTime: true, label: dayLabel(due, now) + ' ' + fmtTime(due) };
    }
  }

  // 5) وقت عام في اليوم
  const PART = [[/(الصبح|صباحا|بدري)/, 9, 0], [/(الضهريه|الضهر|الظهر)/, 13, 0], [/(بالليل|بليل|مساء)/, 20, 0]];
  for (const [rx, h, mi] of PART) {
    if (rx.test(t)) {
      let due = new Date(baseDay); due.setHours(h, mi, 0, 0);
      if (dayOffset == null && due < now) due = addDays(due, 1);
      return { due, hasTime: true, label: dayLabel(due, now) + ' ' + fmtTime(due) };
    }
  }

  if (dayOffset != null) {
    const due = new Date(baseDay); due.setHours(10, 0, 0, 0);
    return { due, hasTime: false, label: dayLabel(due, now) };
  }
  return { due: null, hasTime: false, label: null };
}

export function arabicPrayerName(k) {
  return { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الضهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشا' }[k] || k;
}

export function fmtTime(d) {
  let h = d.getHours();
  const m = d.getMinutes();
  const suffix = h < 12 ? 'ص' : 'م';
  h = h % 12; if (h === 0) h = 12;
  return `${h}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function dayLabel(d, now = new Date()) {
  const diff = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
  if (diff === 0) return 'النهارده';
  if (diff === 1) return 'بكرة';
  if (diff === 2) return 'بعد بكرة';
  if (diff === -1) return 'امبارح';
  return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'short' });
}

// ———————————————————————— الواجهة الرئيسية ————————————————————————

/** يصنف جملة واحدة */
export function classify(text, ctx = {}) {
  const n = normalize(text);
  const amount = extractAmount(n);
  const hasMoney = RX.money.test(n) || amount != null;
  const due = extractDue(n, ctx);

  // مبلغ + حاجة بنصرف عليها من غير فعل: "تاكسي 75"، "الكهربا 600 جنيه"
  const cat = expenseCategory(n);
  const bareExpense = amount != null && cat !== 'متفرقات' && !due.hasTime;

  let type = 'note';
  if (RX.income.test(n) && hasMoney) type = 'income';
  else if (RX.expense.test(n) && hasMoney) type = 'expense';
  else if (RX.idea.test(n) && !RX.leadVerb.test(n) && !due.due) type = 'idea';
  else if (RX.task.test(n) || RX.leadVerb.test(n)) type = 'task';
  else if (bareExpense) type = 'expense';
  else if (RX.idea.test(n)) type = 'idea';
  else if (due.due && !(RX.past.test(n) && !due.hasTime)) type = 'task';

  const item = { type, text: String(text).trim() };
  if (type === 'expense' || type === 'income') {
    item.amount = amount;
    item.category = type === 'expense' ? expenseCategory(n) : 'دخل';
  }
  if (type === 'task' && due.due) {
    item.due = due.due.toISOString();
    item.hasTime = due.hasTime;
    item.dueLabel = due.label;
  }
  return item;
}

/** يحلل كلام كامل (ممكن يكون فيه أكتر من حاجة) */
export function parseCapture(raw, ctx = {}) {
  return splitSegments(raw)
    .filter((s) => normalize(s).length >= 2)
    .map((s) => classify(s, ctx));
}

export const TYPE_META = {
  task: { label: 'مهمة', icon: '✓' },
  idea: { label: 'فكرة محتوى', icon: '✦' },
  expense: { label: 'مصروف', icon: '−' },
  income: { label: 'دخل', icon: '+' },
  note: { label: 'ملاحظة', icon: '•' },
};
