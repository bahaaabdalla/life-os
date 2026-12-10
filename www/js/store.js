// التخزين: كل البيانات على الجهاز بس (localStorage). مفيش سيرفر ومفيش حساب.
const KEY = 'lifeos.v1';

export function todayKey(d = new Date()) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const DEFAULT_SETTINGS = {
  name: '',
  cityId: 'damietta', lat: 31.4175, lng: 31.8144, method: 'Egyptian', asrHanafi: false,
  sleepTime: '22:00', windDownMinutes: 45,
  napEnabled: true, napAfterDhuhr: 30, napMinutes: 30,
  azkarMorningAfterFajr: 20, azkarEveningAfterAsr: 20, planAfterFajr: 40,
  waterGoal: 8, waterStart: '07:00', waterEnd: '20:00', waterEveryMinutes: 120,
  workoutTime: 'asr', programId: 'posture14', programStart: todayKey(),
  budget: 0,
  quickCapture: true, reviewVoice: true, coachVoice: true,
  currency: 'ج.م',
  notify: { prayer: true, azkar: true, plan: true, review: true, workout: true, nap: true, sleep: true, water: true, tasks: true },
  onboarded: false,
};

function fresh() {
  return { version: 1, settings: structuredClone(DEFAULT_SETTINGS), items: [], days: {}, customQuestions: [], goals: [], sleep: [], reviews: {}, accounts: [{ id: 'cash', name: 'كاش', opening: 0 }] };
}

function deepMerge(base, extra) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object' && !Array.isArray(base[k])) out[k] = deepMerge(base[k], v);
    else out[k] = v;
  }
  return out;
}

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const parsed = JSON.parse(raw);
    const f = fresh();
    return { ...f, ...parsed, settings: deepMerge(f.settings, parsed.settings), items: parsed.items || [], days: parsed.days || {}, goals: parsed.goals || [], sleep: parsed.sleep || [], reviews: parsed.reviews || {}, accounts: parsed.accounts?.length ? parsed.accounts : f.accounts };
  } catch (e) {
    console.error('load failed', e);
    // نحتفظ بنسخة من البيانات البايظة بدل ما نمسحها
    try { localStorage.setItem(KEY + '.corrupt.' + Date.now(), localStorage.getItem(KEY)); } catch {}
    return fresh();
  }
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { console.error('save failed', e); alert('مش قادر أحفظ: مساحة التخزين ممكن تكون مليانة.'); }
  for (const fn of listeners) fn(state);
}

export const store = {
  get: () => state,
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  /** تعديل حر على الحالة ثم حفظ (للأهداف والنوم والمراجعات) */
  mutate(fn) { fn(state); save(); },

  settings: () => state.settings,
  updateSettings(patch) { state.settings = deepMerge(state.settings, patch); save(); },

  // ——— العناصر ———
  addItems(items) {
    const now = new Date().toISOString();
    const created = items.map((it, i) => ({
      id: Date.now().toString(36) + i + Math.random().toString(36).slice(2, 6),
      createdAt: now, done: false, ...it,
    }));
    state.items = [...created, ...state.items];
    save();
    return created;
  },
  updateItem(id, patch) {
    state.items = state.items.map((it) => (it.id === id ? { ...it, ...patch, updatedAt: new Date().toISOString() } : it));
    save();
  },
  removeItem(id) { state.items = state.items.filter((it) => it.id !== id); save(); },
  restoreItem(item) { state.items = [item, ...state.items]; save(); },
  item: (id) => state.items.find((i) => i.id === id),

  // ——— الأيام (العادات) ———
  day(key = todayKey()) {
    return state.days[key] || { water: 0, workout: false, workoutDone: {}, azkar: {}, azkarM: false, azkarE: false, prayers: {}, food: {}, sleptOnTime: null, top3: [] };
  },
  updateDay(patch, key = todayKey()) {
    state.days[key] = deepMerge(store.day(key), patch);
    save();
  },

  // ——— النسخ الاحتياطي ———
  exportJSON() { return JSON.stringify({ app: 'life-os', exportedAt: new Date().toISOString(), ...state }, null, 2); },
  importJSON(text) {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.items) || typeof data.settings !== 'object') throw new Error('الملف ده مش نسخة احتياطية من Life OS');
    const f = fresh();
    state = { ...f, ...data, settings: deepMerge(f.settings, data.settings) };
    delete state.app; delete state.exportedAt;
    save();
  },
  resetAll() { state = fresh(); save(); },
};
