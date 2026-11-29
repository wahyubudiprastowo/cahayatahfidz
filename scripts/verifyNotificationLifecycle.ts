import assert from 'node:assert/strict';
// Import before installing a browser: no real timer, permission prompt, or OS notification.
const { NotificationService, DEFAULT_PRAYER_REMINDER_SETTINGS } = await import('../src/services/notificationService');
const { getTodayPrayerTimes, getStoredPrayerLocation, savePrayerLocation } = await import('../src/services/prayerTimeService');
const originalTimezone = process.env.TZ;
const RealDate = Date;
let clock = new RealDate('2026-11-29T12:00:00+07:00').getTime();
class ClockDate extends RealDate {
  constructor(value?: string | number | Date) { super(value === undefined ? clock : value instanceof RealDate ? value.getTime() : value); }
  static now() { return clock; }
}
const data = new Map<string, string>();
let storageFull = false;
const store = { getItem: (key: string) => data.get(key) ?? null, setItem(key: string, value: string) {
  if (storageFull) throw new DOMException('Full', 'QuotaExceededError'); data.set(key, value);
} };
const windowTarget = new EventTarget();
const nativeCalls: unknown[][] = [];
const browser: any = Object.assign(windowTarget, { setTimeout, clearTimeout });
const globals = ['window', 'document', 'localStorage', 'navigator', 'Date'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
const service = NotificationService as any;
const originalTrigger = service.triggerNotification;
try {
  process.env.TZ = 'Asia/Jakarta';
  Object.assign(globalThis, { window: browser, document: { visibilityState: 'visible' }, localStorage: store, Date: ClockDate });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  data.set('cahaya_tahfiz_reminder_settings', 'null');
  assert.equal(NotificationService.getReminders().length, 3);
  data.set('cahaya_tahfiz_reminder_settings', JSON.stringify([{id:'bad',time:'99:99'}, {id:'ok',time:'08:00',enabled:true}, {id:'ok',time:'09:00'}]));
  assert.deepEqual(NotificationService.getReminders().map(r => r.id), ['ok']);
  assert.equal(NotificationService.getReminders()[0].body, '');
  data.set('cahaya_tahfiz_reminder_settings', JSON.stringify(Array.from({length:32},(_,i)=>({id:`limit-${i}`,time:'08:00',enabled:true}))));
  assert.equal(NotificationService.addReminder('Overflow','08:30').length,32,'New reminder must not silently exceed the native slot limit');
  assert.equal(NotificationService.addReminder('Invalid','99:99').length,32);
  data.set('cahaya_tahfiz_prayer_reminder_settings', JSON.stringify({ enabled:true, minutesBefore:999, mode:'bad', prayers:{fajr:false} }));
  const settings = NotificationService.getPrayerReminderSettings();
  assert.equal(settings.minutesBefore, 60); assert.equal(settings.mode, 'vibrate');
  assert.equal(settings.prayers.fajr, false); assert.equal(settings.prayers.isha, true);
  assert.equal(DEFAULT_PRAYER_REMINDER_SETTINGS.prayers.fajr, true);
  data.set('cahaya_tahfiz_prayer_location', 'null'); assert.equal(getStoredPrayerLocation().source, 'default');
  data.set('cahaya_tahfiz_prayer_location', JSON.stringify({latitude:999,longitude:100,label:'bad',source:'gps'}));
  assert.equal(getStoredPrayerLocation().source, 'default');
  savePrayerLocation({ latitude:-6.2088, longitude:106.8456, label:'Jakarta QA', source:'gps' });
  const jakarta = service.getPrayerSchedule();
  savePrayerLocation({ latitude:-5.1477, longitude:119.4327, label:'Makassar QA', source:'gps' });
  const makassar = service.getPrayerSchedule();
  assert.notEqual(makassar.fajr, jakarta.fajr, 'GPS change must affect same-day reminder');
  process.env.TZ = 'Asia/Makassar';
  assert.notEqual(service.getPrayerSchedule().fajr, makassar.fajr, 'Timezone change must affect same-day reminder');
  clock += 86400000;
  const nextDay = service.getPrayerSchedule();
  assert.equal(nextDay.fajr, getTodayPrayerTimes().fajr);
  // A stale cached schedule cannot override fresh location/date calculations.
  data.set('cahaya_tahfiz_prayer_schedule', JSON.stringify({fajr:'00:01'}));
  assert.notEqual(service.getPrayerSchedule().fajr, '00:01');
  const delivered: any[] = [];
  service.triggerNotification = async (reminder: unknown) => { delivered.push(reminder); return true; };
  data.set('cahaya_tahfiz_reminder_settings', '[]');
  data.set('cahaya_tahfiz_reminder_last_triggered', 'null');
  data.set('cahaya_tahfiz_prayer_reminder_settings', JSON.stringify({enabled:true,minutesBefore:10,mode:'vibrate',prayers:{fajr:true,dhuhr:false,asr:false,maghrib:false,isha:false}}));
  const at = new RealDate(clock); const [h,m] = getTodayPrayerTimes().fajr.split(':').map(Number); at.setHours(h,m-10,0,0); clock=at.getTime();
  storageFull = true;
  service.checkScheduledReminders(); service.checkScheduledReminders();
  assert.equal(delivered.length, 1, 'Storage failure must neither suppress nor duplicate a due alert');
  assert.equal(delivered[0].id, 'prayer-fajr');
  assert.equal(delivered[0].alertMode, 'vibrate');
  assert.doesNotThrow(() => service.getPrayerSchedule());
  storageFull = false;
  let nativeConfig: any;
  data.set('cahaya_tahfiz_reminder_settings', 'null');
  browser.AndroidCahayaTahfidz = { scheduleNotifications: (value: string) => { nativeConfig = JSON.parse(value); return true; } };
  assert.equal(NotificationService.syncNativeSchedules(), true);
  assert.equal(nativeConfig.reminders.length, 3);
  assert.equal(nativeConfig.prayer.minutesBefore, 10);
  service.checkScheduledReminders(); assert.equal(delivered.length, 1, 'OS schedule excludes web duplicate');
  service.triggerNotification = originalTrigger;
  browser.AndroidCahayaTahfidz = { showNotification: () => { throw new Error('Legacy path must not be selected'); },
    showNotificationWithMode: (...args: unknown[]) => { nativeCalls.push(args); return true; } };
  let localSounds = 0; browser.AudioContext = class { constructor() { localSounds++; } };
  for (const mode of ['vibrate','adzan'] as const) {
    assert.equal(await NotificationService.triggerNotification({id:'prayer-fajr',name:'Subuh',time:'04:00',title:'Persiapan',body:'QA',enabled:true,sound:mode==='adzan',tag:'qa',kind:'sholat',alertMode:mode}), true);
  }
  assert.deepEqual(nativeCalls.map(args => args.at(-1)), [false,true]);
  assert.equal(localSounds,0,'Native sound channel must not produce a duplicate Web Audio alert');
  console.log('Notification lifecycle passed: malformed settings, GPS/timezone/day refresh, ten-minute alert, storage-failure dedup and native sound modes.');
} finally {
  service.triggerNotification = originalTrigger;
  for (const [key, descriptor] of globals) { if (descriptor) Object.defineProperty(globalThis,key,descriptor); else Reflect.deleteProperty(globalThis,key); }
  if (originalTimezone === undefined) delete process.env.TZ; else process.env.TZ=originalTimezone;
}
