export interface PrayerLocation {
  latitude: number;
  longitude: number;
  label: string;
  source: 'gps' | 'default';
}

export interface PrayerTimes {
  date: string;
  timezone: string;
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

const LOCATION_KEY = 'cahaya_tahfiz_prayer_location';

// Safe fallback for users who decline GPS. It is explicitly labelled as a fallback in the UI.
export const DEFAULT_PRAYER_LOCATION: PrayerLocation = {
  latitude: -6.2088,
  longitude: 106.8456,
  label: 'Jakarta (lokasi default)',
  source: 'default',
};

const toDateKey = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const timezoneOffsetHours = (date: Date): number => -date.getTimezoneOffset() / 60;

const formatMinutes = (minutes: number): string => {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
};

const solarDeclinationAndEquation = (dayOfYear: number) => {
  const gamma = (2 * Math.PI / 365) * (dayOfYear - 1);
  const eqTime = 229.18 * (
    0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma)
  );
  const declination = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma)
    - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma)
    - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  return { eqTime, declination };
};

const hourAngle = (latitude: number, declination: number, zenith: number): number => {
  const lat = latitude * Math.PI / 180;
  const zenithRad = zenith * Math.PI / 180;
  const value = (Math.cos(zenithRad) - Math.sin(lat) * Math.sin(declination))
    / (Math.cos(lat) * Math.cos(declination));
  return Math.acos(Math.max(-1, Math.min(1, value))) * 180 / Math.PI;
};

export function calculatePrayerTimes(date: Date, location: PrayerLocation): PrayerTimes {
  const dayOfYear = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 86400000);
  const { eqTime, declination } = solarDeclinationAndEquation(dayOfYear);
  const tz = timezoneOffsetHours(date);
  const solarNoon = 720 - (4 * location.longitude) - eqTime + (60 * tz);
  const sunriseAngle = hourAngle(location.latitude, declination, 90.833);
  const twilightAngle = hourAngle(location.latitude, declination, 108);
  const latitudeRad = location.latitude * Math.PI / 180;
  const asrAngle = Math.atan(1 / (1 + Math.tan(Math.abs(latitudeRad - declination)))) * 180 / Math.PI;
  const asrHourAngle = hourAngle(location.latitude, declination, 90 - asrAngle);

  return {
    date: toDateKey(date),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local',
    fajr: formatMinutes(solarNoon - 4 * twilightAngle),
    sunrise: formatMinutes(solarNoon - 4 * sunriseAngle),
    dhuhr: formatMinutes(solarNoon),
    asr: formatMinutes(solarNoon + 4 * asrHourAngle),
    maghrib: formatMinutes(solarNoon + 4 * sunriseAngle),
    isha: formatMinutes(solarNoon + 4 * twilightAngle),
  };
}

export const getStoredPrayerLocation = (): PrayerLocation => {
  if (typeof window === 'undefined') return DEFAULT_PRAYER_LOCATION;
  try {
    const raw = localStorage.getItem(LOCATION_KEY);
    if (!raw) return DEFAULT_PRAYER_LOCATION;
    const value = JSON.parse(raw) as PrayerLocation;
    if (!value || !Number.isFinite(value.latitude) || !Number.isFinite(value.longitude)
      || Math.abs(value.latitude) > 90 || Math.abs(value.longitude) > 180
      || typeof value.label !== 'string' || !['gps', 'default'].includes(value.source)) return DEFAULT_PRAYER_LOCATION;
    return value;
  } catch {
    return DEFAULT_PRAYER_LOCATION;
  }
};

export const savePrayerLocation = (location: PrayerLocation): void => {
  if (typeof window !== 'undefined') { localStorage.setItem(LOCATION_KEY, JSON.stringify(location)); window.dispatchEvent(new Event('cahaya:prayer-location')); }
};

export const getTodayPrayerTimes = (location = getStoredPrayerLocation(), date = new Date()): PrayerTimes =>
  calculatePrayerTimes(date, location);

export const requestPrayerLocation = (): Promise<PrayerLocation> => new Promise((resolve, reject) => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    reject(new Error('GPS tidak tersedia di perangkat ini.'));
    return;
  }
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const location: PrayerLocation = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        label: `Lokasi GPS (${position.coords.latitude.toFixed(3)}, ${position.coords.longitude.toFixed(3)})`,
        source: 'gps',
      };
      savePrayerLocation(location);
      resolve(location);
    },
    (error) => reject(new Error(error.code === 1 ? 'Izin lokasi ditolak.' : 'Lokasi belum dapat dibaca.')),
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 15 * 60 * 1000 },
  );
});
