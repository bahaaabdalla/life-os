// الإشعارات: على أندرويد بتتجدول في النظام نفسه (بتشتغل والتطبيق مقفول).
// على المتصفح: بتشتغل طول ما الصفحة مفتوحة بس.
import { buildUpcoming, taskNotifId } from './schedule.js';
import { prayerTimesFor } from './prayer.js';

export const QUICK_ID = 1;
const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const LN = () => window.capacitorLocalNotifications && window.capacitorLocalNotifications.LocalNotifications;

let webTimers = [];
let actionHandler = () => {};

export function onNotificationAction(fn) { actionHandler = fn; }

export async function initNotifications() {
  if (!isNative()) return;
  const ln = LN();
  try {
    await ln.createChannel({ id: 'prayer', name: 'الصلاة', description: 'تنبيه وقت كل صلاة', importance: 5, visibility: 1, vibration: true });
    await ln.createChannel({ id: 'habits', name: 'العادات والتذكيرات', description: 'أذكار، مية، تمرين، نوم', importance: 4, visibility: 1, vibration: true });
    await ln.createChannel({ id: 'tasks', name: 'المهام', description: 'مواعيد المهام اللي سجلتها', importance: 4, visibility: 1, vibration: true });
    await ln.createChannel({ id: 'quick', name: 'التسجيل السريع', description: 'إشعار ثابت فيه زرار تسجيل فكرة', importance: 2, visibility: 1, vibration: false });
    await ln.registerActionTypes({
      types: [
        { id: 'QUICK', actions: [
          { id: 'voice', title: '🎙 سجّل بصوتك' },
          { id: 'type', title: '✍️ اكتب', input: true, inputButtonTitle: 'حفظ', inputPlaceholder: 'فكرة، مهمة، مصروف…' },
        ] },
        { id: 'TASK', actions: [{ id: 'done', title: '✓ خلصت' }, { id: 'snooze', title: '⏰ بعد ساعة' }] },
        { id: 'WATER', actions: [{ id: 'drank', title: '💧 شربت' }] },
      ],
    });
    await ln.addListener('localNotificationActionPerformed', (e) => actionHandler(e));
  } catch (e) { console.error('notif init', e); }
}

export async function permissionState() {
  if (isNative()) {
    try { return (await LN().checkPermissions()).display; } catch { return 'denied'; }
  }
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission === 'default' ? 'prompt' : Notification.permission;
}

export async function requestPermission() {
  if (isNative()) {
    const r = await LN().requestPermissions();
    try {
      const ex = await LN().checkExactNotificationSetting();
      if (ex && ex.exact_alarm && ex.exact_alarm !== 'granted') await LN().changeExactNotificationSetting();
    } catch {}
    return r.display;
  }
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

export async function exactAlarmState() {
  if (!isNative()) return 'n/a';
  try { return (await LN().checkExactNotificationSetting()).exact_alarm; } catch { return 'unknown'; }
}

/** يبني كل الإشعارات الجاية (عادات + مهام) */
export function collectNotifications(state, now = new Date()) {
  const s = state.settings;
  const list = buildUpcoming(now, s, (d) => prayerTimesFor(d, s), 3).map((e) => ({
    id: e.id, title: e.title, body: e.body, at: e.at, channelId: e.channel,
    actionTypeId: e.actionType, extra: { kind: e.kind, open: e.open || null },
  }));
  if (s.notify.tasks !== false) {
    for (const it of state.items) {
      if (it.type !== 'task' || it.done || !it.due) continue;
      const at = new Date(it.due);
      if (at <= now) continue;
      if (at - now > 30 * 86400000) continue;
      list.push({ id: taskNotifId(it), title: '⏰ ' + it.text, body: 'معاد المهمة دي جه', at, channelId: 'tasks', actionTypeId: 'TASK', extra: { kind: 'task', itemId: it.id } });
    }
  }
  return list.sort((a, b) => a.at - b.at).slice(0, 120);
}

/** يعيد جدولة كل حاجة (بيتنادى عند فتح التطبيق وعند أي تعديل) */
export async function syncNotifications(state) {
  const list = collectNotifications(state);
  if (isNative()) {
    const ln = LN();
    try {
      const perm = await ln.checkPermissions();
      if (perm.display !== 'granted') return { scheduled: 0, reason: 'no-permission' };
      const pending = await ln.getPending();
      const cancel = pending.notifications.filter((n) => n.id !== QUICK_ID).map((n) => ({ id: n.id }));
      if (cancel.length) await ln.cancel({ notifications: cancel });
      if (list.length) {
        await ln.schedule({
          notifications: list.map((n) => ({
            id: n.id, title: n.title, body: n.body, channelId: n.channelId,
            actionTypeId: n.actionTypeId, extra: n.extra, smallIcon: 'ic_stat_lifeos',
            schedule: { at: n.at, allowWhileIdle: true },
          })),
        });
      }
      await ensureQuickCapture(state);
      return { scheduled: list.length };
    } catch (e) { console.error('sync', e); return { scheduled: 0, reason: String(e) }; }
  }
  // المتصفح: تايمرات للـ 12 ساعة الجاية طول ما الصفحة مفتوحة
  webTimers.forEach(clearTimeout); webTimers = [];
  if (!('Notification' in window) || Notification.permission !== 'granted') return { scheduled: 0, reason: 'web-no-permission' };
  const now = Date.now();
  for (const n of list) {
    const ms = n.at - now;
    if (ms > 0 && ms < 12 * 3600000) webTimers.push(setTimeout(() => showWeb(n.title, n.body, n.extra), ms));
  }
  return { scheduled: webTimers.length, web: true };
}

async function showWeb(title, body, extra) {
  try {
    const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
    if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', dir: 'rtl', lang: 'ar', data: extra, tag: title });
    else new Notification(title, { body, dir: 'rtl', lang: 'ar' });
  } catch (e) { console.error(e); }
}

/** الإشعار الثابت اللي فيه زرار التسجيل السريع */
export async function ensureQuickCapture(state) {
  if (!isNative()) return;
  const ln = LN();
  const enabled = state.settings.quickCapture !== false;
  const delivered = (await ln.getDeliveredNotifications()).notifications || [];
  const shown = delivered.some((n) => n.id === QUICK_ID);
  if (!enabled) { if (shown) await ln.removeDeliveredNotifications({ notifications: [{ id: QUICK_ID }] }); return; }
  if (shown) return;
  await ln.schedule({
    notifications: [{
      id: QUICK_ID, title: 'Life OS — سجّل أي حاجة', body: 'فكرة، مهمة، مصروف… قبل ما تطير من دماغك',
      channelId: 'quick', ongoing: true, autoCancel: false, actionTypeId: 'QUICK', smallIcon: 'ic_stat_lifeos',
      extra: { kind: 'quick' }, schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true },
    }],
  });
}

export async function testNotification() {
  if (isNative()) {
    await LN().schedule({ notifications: [{ id: 99, title: 'تجربة ✅', body: 'الإشعارات شغالة تمام', channelId: 'habits', smallIcon: 'ic_stat_lifeos', schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true } }] });
    return true;
  }
  if (Notification.permission !== 'granted') return false;
  setTimeout(() => showWeb('تجربة ✅', 'الإشعارات شغالة تمام', {}), 1500);
  return true;
}

export async function snoozeTask(item, minutes = 60) {
  const at = new Date(Date.now() + minutes * 60000);
  return at.toISOString();
}

export { isNative };
