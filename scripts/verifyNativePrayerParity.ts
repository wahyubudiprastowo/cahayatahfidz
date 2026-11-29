import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { calculatePrayerTimes } from '../src/services/prayerTimeService';

const sdk = process.env.ANDROID_SDK_ROOT || '/opt/homebrew/share/android-commandlinetools';
const android = join(sdk, 'platforms/android-36/android.jar');
const output = mkdtempSync(join(tmpdir(), 'cahaya-prayer-parity-'));
const previousTimezone = process.env.TZ;
try {
  execFileSync('javac', ['-cp', android, '-d', output, 'tools/android-audit/MainActivity.java', 'tools/android-audit/ReminderReceiver.java', 'scripts/fixtures/PrayerSolarProbe.java'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let count = 0;
  for (const [timezone, latitude, longitude] of [['Asia/Jakarta', -6.2088, 106.8456], ['Asia/Makassar', -5.1477, 119.4327], ['Asia/Jayapura', -2.5333, 140.7], ['America/New_York', 40.7, -74]] as const) {
    for (const day of ['2026-11-29', '2027-01-01', '2026-03-08']) {
      process.env.TZ = timezone;
      const [y, m, d] = day.split('-').map(Number);
      const times = calculatePrayerTimes(new Date(y, m - 1, d, 12), { latitude, longitude, label: 'Test', source: 'gps' });
      const raw = execFileSync('java', ['-cp', output + ':' + android, 'com.cahayatahfidz.audit.gpu.PrayerSolarProbe', timezone, String(latitude), String(longitude), day], { encoding: 'utf8' });
      const native = (JSON.parse(raw) as number[]).map(value => {
        const minutes = ((Math.round(value) % 1440) + 1440) % 1440;
        return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
      });
      assert.deepEqual(native, [times.fajr, times.dhuhr, times.asr, times.maghrib, times.isha], `${timezone} ${day}`);
      count++;
    }
  }
  console.log(`Native/web prayer calculation parity passed for ${count} location/date cases (WIB, WITA, WIT, year boundary and DST). This is algorithm parity, not regional timetable validation.`);
} finally {
  if (previousTimezone === undefined) delete process.env.TZ; else process.env.TZ = previousTimezone;
  rmSync(output, { recursive: true, force: true });
}
