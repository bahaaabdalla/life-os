// مواقيت الصلاة محلياً بمكتبة adhan (من غير إنترنت).
import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from '../vendor/adhan.esm.js';

export const CITIES = [
  { id: 'damietta', name: 'دمياط', lat: 31.4175, lng: 31.8144 },
  { id: 'new_damietta', name: 'دمياط الجديدة', lat: 31.4416, lng: 31.6655 },
  { id: 'mansoura', name: 'المنصورة', lat: 31.0409, lng: 31.3785 },
  { id: 'cairo', name: 'القاهرة', lat: 30.0444, lng: 31.2357 },
  { id: 'giza', name: 'الجيزة', lat: 30.0131, lng: 31.2089 },
  { id: 'alex', name: 'الإسكندرية', lat: 31.2001, lng: 29.9187 },
  { id: 'portsaid', name: 'بورسعيد', lat: 31.2653, lng: 32.3019 },
  { id: 'tanta', name: 'طنطا', lat: 30.7865, lng: 31.0004 },
  { id: 'zagazig', name: 'الزقازيق', lat: 30.5877, lng: 31.502 },
  { id: 'ismailia', name: 'الإسماعيلية', lat: 30.5965, lng: 32.2715 },
  { id: 'suez', name: 'السويس', lat: 29.9668, lng: 32.5498 },
  { id: 'assiut', name: 'أسيوط', lat: 27.1783, lng: 31.1859 },
  { id: 'luxor', name: 'الأقصر', lat: 25.6872, lng: 32.6396 },
  { id: 'aswan', name: 'أسوان', lat: 24.0889, lng: 32.8998 },
  { id: 'riyadh', name: 'الرياض', lat: 24.7136, lng: 46.6753 },
  { id: 'jeddah', name: 'جدة', lat: 21.4858, lng: 39.1925 },
  { id: 'dubai', name: 'دبي', lat: 25.2048, lng: 55.2708 },
  { id: 'kuwait', name: 'الكويت', lat: 29.3759, lng: 47.9774 },
];

export const METHODS = [
  { id: 'Egyptian', name: 'الهيئة المصرية العامة للمساحة' },
  { id: 'UmmAlQura', name: 'أم القرى (السعودية)' },
  { id: 'MuslimWorldLeague', name: 'رابطة العالم الإسلامي' },
  { id: 'Dubai', name: 'دبي' },
  { id: 'Kuwait', name: 'الكويت' },
  { id: 'Qatar', name: 'قطر' },
  { id: 'Karachi', name: 'كراتشي' },
  { id: 'NorthAmerica', name: 'أمريكا الشمالية (ISNA)' },
];

const cache = new Map();

/** يرجع مواقيت يوم معين كـ Date */
export function prayerTimesFor(date, settings) {
  const d = new Date(date); d.setHours(12, 0, 0, 0);
  const key = `${d.toDateString()}|${settings.lat}|${settings.lng}|${settings.method}|${settings.asrHanafi}`;
  if (cache.has(key)) return cache.get(key);
  const params = (CalculationMethod[settings.method] || CalculationMethod.Egyptian)();
  if (settings.asrHanafi) params.madhab = Madhab.Hanafi;
  const pt = new PrayerTimes(new Coordinates(settings.lat, settings.lng), d, params);
  const res = { fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha };
  if (cache.size > 60) cache.clear();
  cache.set(key, res);
  return res;
}

export const PRAYER_KEYS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** الصلاة الجاية */
export function nextPrayer(now, settings) {
  const today = prayerTimesFor(now, settings);
  for (const k of PRAYER_KEYS) if (today[k] > now) return { key: k, at: today[k] };
  const tmr = new Date(now); tmr.setDate(tmr.getDate() + 1);
  return { key: 'fajr', at: prayerTimesFor(tmr, settings).fajr };
}
