import { getStoredPrayerLocation, getTodayPrayerTimes } from './prayerTimeService';

/**
 * Notification Service for Cahaya Tahfiz
 * Local browser (PWA) push notifications for daily murojaah reminders
 */

export interface ReminderSchedule {
  id: string;
  name: string;
  time: string; // HH:MM in 24h format
  title: string;
  body: string;
  enabled: boolean;
  sound: boolean;
  tag: string;
  kind?: 'murojaah' | 'sholat';
  alertMode?: 'vibrate' | 'adzan';
}

export interface PrayerReminderSettings {
  enabled: boolean;
  minutesBefore: number;
  mode: 'vibrate' | 'adzan';
  prayers: Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', boolean>;
}

const STORAGE_KEYS = {
  REMINDER_SETTINGS: 'cahaya_tahfiz_reminder_settings',
  LAST_TRIGGERED_LOG: 'cahaya_tahfiz_reminder_last_triggered',
  IN_APP_TOAST_LISTENER: 'cahaya_tahfiz_reminder_toast',
  PRAYER_REMINDER_SETTINGS: 'cahaya_tahfiz_prayer_reminder_settings',
  PRAYER_SCHEDULE: 'cahaya_tahfiz_prayer_schedule',
  PRAYER_SCHEDULE_CONTEXT: 'cahaya_tahfiz_prayer_schedule_context',
  PRAYER_SCHEDULE_DATE: 'cahaya_tahfiz_prayer_schedule_date',
};

export const DEFAULT_PRAYER_REMINDER_SETTINGS: PrayerReminderSettings = {
  enabled: false,
  minutesBefore: 10,
  mode: 'vibrate',
  prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true },
};

export const DEFAULT_REMINDERS: ReminderSchedule[] = [
  {
    id: 'subuh',
    name: 'Murojaah Ba\'da Shubuh (Golden Hour)',
    time: '05:30',
    title: '🌅 Waktu Emas Murojaah Subuh!',
    body: 'Assalamu\'alaikum! Pikiran masih segar dan tenang. Yuk murojaah 1 surah bersama Lumi sekarang ✨',
    enabled: true,
    sound: true,
    tag: 'reminder-subuh',
  },
  {
    id: 'ashar',
    name: 'Murojaah Sore Ba\'da Ashar',
    time: '16:00',
    title: '☀️ Semangat Sore Hafiz Cilik!',
    body: 'Yuk luangkan 10 menit untuk setor hafalan dan raih bintang baru hari ini ⭐',
    enabled: true,
    sound: true,
    tag: 'reminder-ashar',
  },
  {
    id: 'maghrib',
    name: 'Murojaah Ba\'da Maghrib (Keluarga)',
    time: '18:30',
    title: '🌙 Murojaah Ba\'da Maghrib Berkah',
    body: 'Waktu terbaik mengulang hafalan bersama ayah & bunda. Buka Al-Qur\'an dan dengarkan bacaanmu 📖',
    enabled: true,
    sound: true,
    tag: 'reminder-maghrib',
  },
];

export type InAppNotificationCallback = (reminder: ReminderSchedule) => void;

export type NotificationCapability = 'native' | 'android-bridge' | 'in-app-only';

interface AndroidNotificationBridge {
  getNotificationPermission?: () => string;
  getFcmToken?: () => string;
  canScheduleExactAlarms?: () => boolean;
  openExactAlarmSettings?: () => void;
  scheduleNotifications?: (settings: string) => boolean;
  scheduleTestNotification?: () => boolean;
  requestNotificationPermission?: () => boolean | Promise<boolean>;
  showNotificationWithMode?: (title: string, body: string, targetUrl: string, tag: string, sound: boolean) => boolean | Promise<boolean>;
  showNotification?: (
    title: string,
    body: string,
    targetUrl: string,
    tag?: string,
  ) => boolean | Promise<boolean>;
}

class NotificationServiceManager {
  private triggeredLog: Record<string, string> = {};
  private inAppListeners: InAppNotificationCallback[] = [];
  private checkInterval: NodeJS.Timeout | null = null;

  constructor() {
    this.initWatcher();
  }

  // Check if browser supports notifications
  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  public getCapability(): NotificationCapability {
    if (this.getAndroidBridge()?.showNotification) return 'android-bridge';
    if (this.isSupported()) return 'native';
    return 'in-app-only';
  }

  private getAndroidBridge(): AndroidNotificationBridge | null {
    if (typeof window === 'undefined') return null;
    const candidate = (window as unknown as { AndroidCahayaTahfidz?: unknown; AndroidBridge?: unknown; CahayaTahfidzAndroid?: unknown });
    for (const value of [candidate.AndroidCahayaTahfidz, candidate.AndroidBridge, candidate.CahayaTahfidzAndroid]) {
      if (value && typeof value === 'object') return value as AndroidNotificationBridge;
    }
    return null;
  }

  // Get current permission status: 'granted' | 'denied' | 'default' | 'unsupported'
  public getPermissionStatus(): NotificationPermission | 'unsupported' {
    const nativePermission = this.getAndroidBridge()?.getNotificationPermission?.();
    if (nativePermission === 'granted' || nativePermission === 'denied' || nativePermission === 'default') return nativePermission;
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
  }

  // Request browser permission
  public async requestPermission(): Promise<boolean> {
    const bridge = this.getAndroidBridge();
    if (bridge?.requestNotificationPermission) {
      try {
        if (bridge.getNotificationPermission) {
          if (this.getPermissionStatus() === 'granted') { this.syncNativeSchedules(); return true; }
          return await new Promise<boolean>(resolve => {
            const finish = () => { cleanup(); const granted = this.getPermissionStatus() === 'granted'; if (granted) this.syncNativeSchedules(); resolve(granted); };
            const timer = window.setTimeout(finish, 60000);
            const cleanup = () => { clearTimeout(timer); window.removeEventListener('cahaya:native-notification-permission', finish); };
            window.addEventListener('cahaya:native-notification-permission', finish);
            try { const accepted = bridge.requestNotificationPermission!(); if (accepted === false) finish(); } catch { finish(); }
          });
        }
        return Boolean(await bridge.requestNotificationPermission());
      } catch {
        return false;
      }
    }
    if (!this.isSupported()) return false;
    try {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    } catch {
      return false;
    }
  }

  public async registerFcmSubscription(authToken: string, fcmTokenOverride?: string): Promise<boolean> {
    if (!authToken) return false;
    try {
      const fcmToken = (fcmTokenOverride || this.getAndroidBridge()?.getFcmToken?.() || '').trim();
      if (!fcmToken || fcmToken.length < 20) return false;
      const response = await fetch('/api/push/fcm-register', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({ token: fcmToken }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  public async registerServerSubscription(token: string): Promise<boolean> {
    if (!token || typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return false;
    try {
      const keyResponse = await fetch('/api/push/public-key');
      if (!keyResponse.ok) return false;
      const { publicKey } = await keyResponse.json() as { publicKey?: string };
      if (!publicKey) return false;
      await navigator.serviceWorker.register('/sw.js');
      const registration = await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: this.decodeBase64Url(publicKey) as unknown as BufferSource });
      const response = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ subscription }) });
      return response.ok;
    } catch (error) {
      console.warn('Server Web Push subscription unavailable:', error);
      return false;
    }
  }

  public async syncServerSubscription(token: string, subscriptionOverride?: unknown): Promise<boolean> {
    if (!token || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    try {
      let subscription: unknown = subscriptionOverride || null;
      if (!subscription) {
        const registration = await navigator.serviceWorker.getRegistration('/sw.js');
        subscription = await registration?.pushManager?.getSubscription();
      }
      if (!subscription) return false;
      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ subscription }),
      });
      return response.ok;
    } catch (error) {
      console.warn('Server Web Push subscription sync unavailable:', error);
      return false;
    }
  }

  public async hasServerSubscription(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    return Boolean(await registration?.pushManager?.getSubscription());
  }

  public async unregisterServerSubscription(token: string): Promise<boolean> {
    if (!token || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration('/sw.js');
    const subscription = await registration?.pushManager?.getSubscription();
    if (!subscription) return true;
    const response = await fetch('/api/push/unsubscribe', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ endpoint: subscription.endpoint }) });
    if (!response.ok) return false;
    return subscription.unsubscribe();
  }

  private decodeBase64Url(value: string): Uint8Array {
    const padding = '='.repeat((4 - (value.length % 4)) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  }

  // Detect whether running inside an installed Android Launcher App (PWA / Standalone / WebAPK)
  public isAndroidLauncher(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const isStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches ||
        (window.navigator as any).standalone === true ||
        (document.referrer && document.referrer.includes('android-app://'));
      return !!isStandalone;
    } catch {
      return false;
    }
  }

  // Get stored reminders or defaults
  public getReminders(): ReminderSchedule[] {
    if (typeof window === 'undefined') return DEFAULT_REMINDERS;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.REMINDER_SETTINGS);
      if (!raw) return DEFAULT_REMINDERS.map(reminder => ({ ...reminder }));
      const value: unknown = JSON.parse(raw);
      if (!Array.isArray(value)) return DEFAULT_REMINDERS.map(reminder => ({ ...reminder }));
      const seen = new Set<string>();
      return value.filter((item): item is ReminderSchedule => {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || seen.has(item.id)
          || typeof item.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)) return false;
        seen.add(item.id); return true;
      }).slice(0, 32).map(item => ({ ...item, enabled: item.enabled === true, sound: item.sound !== false,
        name: typeof item.name === 'string' ? item.name : 'Pengingat belajar',
        title: typeof item.title === 'string' ? item.title : 'Waktunya belajar',
        body: typeof item.body === 'string' ? item.body : '', tag: typeof item.tag === 'string' ? item.tag : `reminder-${item.id}` }));
    } catch {
      return DEFAULT_REMINDERS;
    }
  }

  // Save reminders configuration
  public saveReminders(reminders: ReminderSchedule[]): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.REMINDER_SETTINGS, JSON.stringify(reminders));
    this.syncNativeSchedules();
  }

  public getPrayerReminderSettings(): PrayerReminderSettings {
    if (typeof window === 'undefined') return DEFAULT_PRAYER_REMINDER_SETTINGS;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PRAYER_REMINDER_SETTINGS);
      const value = raw ? JSON.parse(raw) : {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid settings');
      return { enabled: value.enabled === true,
        minutesBefore: typeof value.minutesBefore === 'number' && Number.isFinite(value.minutesBefore) ? Math.max(0, Math.min(60, Math.trunc(value.minutesBefore))) : 10,
        mode: value.mode === 'adzan' ? 'adzan' : 'vibrate',
        prayers: Object.fromEntries(Object.entries(DEFAULT_PRAYER_REMINDER_SETTINGS.prayers).map(([key, fallback]) => [key,
          typeof value.prayers?.[key] === 'boolean' ? value.prayers[key] : fallback])) as PrayerReminderSettings['prayers'] };
    } catch {
      return DEFAULT_PRAYER_REMINDER_SETTINGS;
    }
  }

  public savePrayerReminderSettings(settings: PrayerReminderSettings): void {
    if (typeof window !== 'undefined') { localStorage.setItem(STORAGE_KEYS.PRAYER_REMINDER_SETTINGS, JSON.stringify(settings)); this.syncNativeSchedules(); }
  }

  public savePrayerSchedule(schedule: Record<string, string>): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEYS.PRAYER_SCHEDULE, JSON.stringify(schedule));
      const times = getTodayPrayerTimes();
      localStorage.setItem(STORAGE_KEYS.PRAYER_SCHEDULE_DATE, times.date);
      localStorage.setItem(STORAGE_KEYS.PRAYER_SCHEDULE_CONTEXT, this.prayerScheduleContext(times));
    } catch { /* This is a cache; blocked/full storage must not break the prayer screen. */ }
  }

  /** Native alarms, unlike browser timers, keep working with the WebView closed. */
  public syncNativeSchedules(): boolean {
    const bridge = this.getAndroidBridge();
    if (!bridge?.scheduleNotifications) return false;
    try {
      // Use the same validated configuration as the UI, including legacy storage.
      return bridge.scheduleNotifications(JSON.stringify({ reminders: this.getReminders(),
        prayer: this.getPrayerReminderSettings(), location: getStoredPrayerLocation() }));
    } catch { return false; }
  }

  public hasNativeScheduler(): boolean { return !!this.getAndroidBridge()?.scheduleNotifications; }
  public hasExactNativeAlarms(): boolean { return !!this.getAndroidBridge()?.canScheduleExactAlarms?.(); }
  public openExactAlarmSettings(): void { this.getAndroidBridge()?.openExactAlarmSettings?.(); }
  public scheduleBackgroundTest(): boolean { return !!this.getAndroidBridge()?.scheduleTestNotification?.(); }

  private prayerScheduleContext(times: { date: string; timezone: string }): string {
    const location = getStoredPrayerLocation();
    return JSON.stringify([times.date, times.timezone, new Date().getTimezoneOffset(), location.latitude, location.longitude]);
  }

  private getPrayerSchedule(): Record<string, string> {
    const times = getTodayPrayerTimes();
    const fresh = { fajr: times.fajr, dhuhr: times.dhuhr, asr: times.asr, maghrib: times.maghrib, isha: times.isha };
    // Date alone cannot identify a schedule after a GPS/timezone change. A failed
    // storage write must not suppress this minute's foreground reminder.
    try {
      if (localStorage.getItem(STORAGE_KEYS.PRAYER_SCHEDULE_CONTEXT) !== this.prayerScheduleContext(times)) {
        this.savePrayerSchedule(fresh);
      }
    } catch { /* Fresh solar calculation remains usable without persistent storage. */ }
    return fresh;
  }

  // Toggle single reminder
  public toggleReminder(id: string, enabled: boolean): ReminderSchedule[] {
    const list = this.getReminders();
    const updated = list.map((r) => (r.id === id ? { ...r, enabled } : r));
    this.saveReminders(updated);
    return updated;
  }

  // Update reminder time
  public updateReminderTime(id: string, time: string): ReminderSchedule[] {
    const list = this.getReminders();
    const updated = list.map((r) => (r.id === id ? { ...r, time } : r));
    this.saveReminders(updated);
    return updated;
  }

  // Add custom reminder
  public addReminder(name: string, time: string, title?: string, body?: string): ReminderSchedule[] {
    const list = this.getReminders();
    if (list.length >= 32 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return list;
    name = name.trim().slice(0, 100) || 'Murojaah Pilihan';
    const newReminder: ReminderSchedule = {
      id: `custom-${Date.now()}`,
      name,
      time,
      title: title || `📖 Pengingat Murojaah ${name}`,
      body: body || 'Waktunya menyegarkan hafalan Al-Qur\'an santri agar semakin mutqin! ✨',
      enabled: true,
      sound: true,
      tag: `reminder-custom-${Date.now()}`,
    };
    const updated = [...list, newReminder];
    this.saveReminders(updated);
    return updated;
  }

  // Delete custom reminder
  public deleteReminder(id: string): ReminderSchedule[] {
    const list = this.getReminders();
    const updated = list.filter((r) => r.id !== id);
    this.saveReminders(updated);
    return updated;
  }

  // Play gentle Islamic chime synthesizer using Web Audio API
  public playChimeSound(): void {
    if (typeof window === 'undefined') return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      // A context suspended by autoplay policy may never emit oscillator.onended.
      const closeContext = () => { void ctx.close().catch(() => {}); };
      const cleanupTimer = window.setTimeout(closeContext, 2500);

      // Soft spiritual harmonic chord: C5 (523Hz), E5 (659Hz), G5 (784Hz), C6 (1046Hz)
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        const startTime = ctx.currentTime + index * 0.12;
        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.exponentialRampToValueAtTime(0.18, startTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.2);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startTime);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); if (index === notes.length - 1) { window.clearTimeout(cleanupTimer); closeContext(); } };
        osc.stop(startTime + 1.3);
      });
    } catch {}
  }

  // Trigger notification (Browser native + Service Worker if available + Audio Chime + In-App Callback)
  public async triggerNotification(reminder: ReminderSchedule, isTest = false): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    const bridge = this.getAndroidBridge();
    // Modern native delivery owns its sound channel; don't play a second alert in the WebView.
    if (!bridge?.showNotificationWithMode) {
      if (reminder.kind === 'sholat') {
        this.playPrayerAlert(reminder.alertMode || 'vibrate');
      } else if (reminder.sound) {
        this.playChimeSound();
      }
    }

    // 2. Notify in-app subscribers (active React components)
    this.inAppListeners.forEach((fn) => {
      try {
        fn(reminder);
      } catch {}
    });

    // 3. Dispatch native browser & Android launcher notification
    const title = isTest ? `[Uji Coba] ${reminder.title}` : reminder.title;
    const options: NotificationOptions & {
      renotify?: boolean;
      vibrate?: number[];
      actions?: { action: string; title: string }[];
    } = {
      body: reminder.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: reminder.tag || `reminder-${reminder.id}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200, 100, 200],
      data: {
        url: reminder.kind === 'sholat' ? '/#/ibadah' : reminder.id.includes('calendar') || reminder.id.includes('adab') ? '/#/calendar' : '/#/tahfiz/murojaah',
        reminderId: reminder.id,
      },
      actions: [
        { action: 'open_murojaah', title: '📖 Buka Murojaah' },
        { action: 'view_calendar', title: '📅 Cek Kalender Santri' },
      ],
    };

    const targetUrl = reminder.kind === 'sholat' ? '/#/ibadah' : reminder.id.includes('calendar') || reminder.id.includes('adab') ? '/#/calendar' : '/#/tahfiz/murojaah';
    if (bridge?.showNotification) {
      try {
        const tag = reminder.tag || `reminder-${reminder.id}`;
        const sound = reminder.kind === 'sholat' ? reminder.alertMode === 'adzan' : reminder.sound;
        const delivered = bridge.showNotificationWithMode
          ? await bridge.showNotificationWithMode(title, reminder.body, targetUrl, tag, sound)
          : await bridge.showNotification(title, reminder.body, targetUrl, tag);
        if (delivered) return true;
      } catch (error) {
        console.warn('Android notification bridge unavailable:', error);
      }
    }

    // Try service worker registration first (ensures push arrives when installed on Android Launcher)
    if ('serviceWorker' in navigator) {
      try {
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          reg = await navigator.serviceWorker.register('/sw.js');
        }
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          if ('setAppBadge' in navigator) {
            (navigator as any).setAppBadge(1).catch(() => {});
          }
          return true;
        }
      } catch (err) {
        console.warn('SW notification fallback note:', err);
      }
    }

    // Fallback to standard Notification constructor
    if (this.isSupported() && Notification.permission === 'granted') {
      try {
        const notif = new Notification(title, options);
        notif.onclick = () => {
          window.focus();
          window.location.hash = new URL(targetUrl, window.location.origin).hash;
          notif.close();
        };
        return true;
      } catch {
        return false;
      }
    }

    return false;
  }

  private playPrayerAlert(mode: 'vibrate' | 'adzan'): void {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(mode === 'vibrate' ? [300, 150, 300, 150, 600] : [250, 120, 250]);
    }
    if (mode !== 'adzan' || typeof window === 'undefined') return;
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance('Allahu Akbar, Allahu Akbar. Waktunya persiapan sholat.');
        utterance.lang = 'ar-SA';
        utterance.rate = 0.72;
        utterance.volume = 1;
        window.speechSynthesis.speak(utterance);
      } else {
        this.playChimeSound();
      }
    } catch {
      this.playChimeSound();
    }
  }

  // Explicit Android Launcher Push Notification Trigger
  public async triggerAndroidPushNotification(
    title: string,
    body: string,
    targetUrl: string = '/#/calendar'
  ): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    const bridge = this.getAndroidBridge();
    if (!bridge?.showNotificationWithMode) this.playChimeSound();
    if (bridge?.requestNotificationPermission) {
      try {
        await bridge.requestNotificationPermission();
      } catch {}
    }

    if (bridge?.showNotification) {
      try {
        const tag = `android-launcher-push-${Date.now()}`;
        const delivered = bridge.showNotificationWithMode
          ? await bridge.showNotificationWithMode(title, body, targetUrl, tag, true)
          : await bridge.showNotification(title, body, targetUrl, tag);
        if (delivered) return true;
      } catch (error) {
        console.warn('Android notification bridge unavailable:', error);
      }
    }

    if ('Notification' in window && Notification.permission !== 'granted') {
      try {
        await Notification.requestPermission();
      } catch {}
    }

    const options: any = {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `android-launcher-push-${Date.now()}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [250, 100, 250, 100, 250],
      data: {
        url: targetUrl,
      },
      actions: [
        { action: 'view_calendar', title: '📅 Cek Agenda Santri' },
        { action: 'open_murojaah', title: '📖 Lanjut Murojaah' },
      ],
    };

    if ('serviceWorker' in navigator) {
      try {
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          reg = await navigator.serviceWorker.register('/sw.js');
        }
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, options);
          if ('setAppBadge' in navigator) {
            (navigator as any).setAppBadge(1).catch(() => {});
          }
          return true;
        }
      } catch (e) {
        console.warn('SW push error:', e);
      }
    }

    if (this.isSupported() && Notification.permission === 'granted') {
      try {
        const notif = new Notification(title, options);
        notif.onclick = () => {
          window.focus();
          window.location.hash = targetUrl.replace('/', '');
          notif.close();
        };
        return true;
      } catch {}
    }

    return false;
  }

  // Subscribe to in-app toast alerts
  public onInAppNotification(callback: InAppNotificationCallback): () => void {
    this.inAppListeners.push(callback);
    return () => {
      this.inAppListeners = this.inAppListeners.filter((fn) => fn !== callback);
    };
  }

  // Background watcher: checks current time every 30 seconds
  private initWatcher(): void {
    if (typeof window === 'undefined') return;
    if (this.checkInterval) clearInterval(this.checkInterval);

    this.syncNativeSchedules();
    this.checkScheduledReminders();
    this.checkInterval = setInterval(() => {
      this.checkScheduledReminders();
    }, 25000); // Check every 25 seconds

    const wake = () => { if (document.visibilityState === 'hidden') return; this.syncNativeSchedules(); this.checkScheduledReminders(); };
    window.addEventListener('cahaya:prayer-location', wake);
    window.addEventListener('pageshow', wake);
    window.addEventListener('visibilitychange', wake);
  }

  // Check if any reminder matches current minute
  private checkScheduledReminders(): void {
    // The OS owns scheduled deliveries. Running both paths would duplicate notifications/audio.
    if (this.hasNativeScheduler()) return;
    const now = new Date();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const currentTimeStr = `${hours}:${minutes}`;
    const todayDateStr = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');

    const reminders = this.getReminders();
    let stored: Record<string, string> = {};
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEYS.LAST_TRIGGERED_LOG) || '{}');
      if (value && typeof value === 'object' && !Array.isArray(value)) stored = value;
    } catch { /* Reminders remain available when storage is blocked. */ }
    const oldest = new Date(now); oldest.setDate(oldest.getDate() - 2);
    const cutoff = `${oldest.getFullYear()}-${String(oldest.getMonth()+1).padStart(2,'0')}-${String(oldest.getDate()).padStart(2,'0')}`;
    const log = Object.fromEntries(Object.entries({ ...stored, ...this.triggeredLog }).filter(([key, value]) => key.slice(0, 10) >= cutoff && typeof value === 'string'));
    const markTriggered = (key: string) => {
      log[key] = currentTimeStr;
      this.triggeredLog = log;
      try { localStorage.setItem(STORAGE_KEYS.LAST_TRIGGERED_LOG, JSON.stringify(log)); } catch { /* In-memory dedup prevents repeated alerts this session. */ }
    };

    for (const reminder of reminders) {
      if (!reminder.enabled) continue;
      if (reminder.time === currentTimeStr) {
        const key = `${todayDateStr}_${reminder.id}`;
        // If not already triggered today for this minute
        if (log[key] !== currentTimeStr) {
          markTriggered(key);
          this.triggerNotification(reminder, false);
        }
      }
    }

    const prayerSettings = this.getPrayerReminderSettings();
    if (prayerSettings.enabled) {
      const prayerSchedule = this.getPrayerSchedule();
      for (const [prayer, prayerTime] of Object.entries(prayerSchedule)) {
        if (!prayerSettings.prayers[prayer as keyof PrayerReminderSettings['prayers']] || !/^\d{2}:\d{2}$/.test(prayerTime)) continue;
        const [hour, minute] = prayerTime.split(':').map(Number);
        const reminderDate = new Date(now);
        reminderDate.setHours(hour, minute - prayerSettings.minutesBefore, 0, 0);
        const reminderTime = `${String(reminderDate.getHours()).padStart(2, '0')}:${String(reminderDate.getMinutes()).padStart(2, '0')}`;
        if (reminderTime !== currentTimeStr) continue;
        const id = `prayer-${prayer}`;
        const key = `${todayDateStr}_${id}`;
        if (log[key] === currentTimeStr) continue;
        markTriggered(key);
        this.triggerNotification({
          id,
          name: `Pengingat ${prayer}`,
          time: reminderTime,
          title: `🕌 Persiapan Sholat ${prayer === 'fajr' ? 'Subuh' : prayer === 'dhuhr' ? 'Dzuhur' : prayer === 'asr' ? 'Ashar' : prayer === 'maghrib' ? 'Maghrib' : 'Isya'}`,
          body: `Waktu sholat dimulai sekitar ${prayerTime}. Bersiaplah dengan tenang, ya.`,
          enabled: true,
          sound: prayerSettings.mode === 'adzan',
          tag: id,
          kind: 'sholat',
          alertMode: prayerSettings.mode,
        }, false);
      }
    }
  }
}

export const NotificationService = new NotificationServiceManager();
