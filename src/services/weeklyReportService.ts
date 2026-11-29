import { readPuzzleJourney, puzzleDay } from './puzzleJourney';
import { StorageService } from './storageService';
import {
  DailyProgressPoint,
  WeeklyReportData,
  WeeklyDistributionItem,
  WeeklySurahBreakdown,
} from '../types/weeklyReport';
import { SURAHS_METADATA } from '../data/surahsMetadata';
import { ChildAyahProgress } from '../types';

export class WeeklyReportService {
  /**
   * Generates or fetches a comprehensive weekly progress report for the specified child.
   * @param childId The ID of the child
   * @param weekOffset 0 for current week, -1 for previous week, etc.
   */
  static getWeeklyReport(childId: string, weekOffset: number = 0): WeeklyReportData {
    const children = StorageService.getChildren();
    const child = children.find((c) => c.id === childId) || StorageService.getActiveChild();
    const ayahProgress = StorageService.getAyahProgress(child.id);
    const blockProgress = StorageService.getBlockProgress(child.id);
    const ledger = StorageService.getLedger(child.id);
    const recordings = StorageService.getRecordings(child.id);
    const puzzle = readPuzzleJourney(child.id);

    // Calculate dates for Monday-Sunday of the target week
    const now = new Date();
    // Current day of week: Sunday = 0, Monday = 1, ..., Saturday = 6
    const currentDayOfWeek = now.getDay();
    // Distance from Monday (1)
    const distanceToMonday = (currentDayOfWeek + 6) % 7;

    const monday = new Date(now);
    monday.setDate(now.getDate() - distanceToMonday + weekOffset * 7);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    const dayNames = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
      'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
    ];

    const todayStr = puzzleDay(now);

    // Generate 7 days data
    const dailyData: DailyProgressPoint[] = [];

    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(monday);
      dayDate.setDate(monday.getDate() + i);
      const dayKey = puzzleDay(dayDate);
      const isToday = dayKey === todayStr;
      const isPastOrToday = dayDate <= now;

      // Filter ledger entries for this specific day
      const dayEntries = ledger.filter((entry) => {
        const entryDate = puzzleDay(new Date(entry.createdAt));
        return entryDate === dayKey;
      });

      // Filter recordings for this day
      const dayRecordings = recordings.filter((r) => {
        const recDate = puzzleDay(new Date(r.createdAt));
        return recDate === dayKey;
      });

      // Baseline values if this day is within child active streak/history
      let hafalCount = 0;
      let murojaahCount = 0;
      let menit = 0;
      let skorTotal = 0;
      let skorCount = 0;
      let bintang = 0;
      let xp = 0;

      if (dayEntries.length > 0) {
        dayEntries.forEach((e) => {
          bintang += e.stars;
          xp += e.points;
          if ((e.eventType === 'PRACTICE_AYAH' && e.referenceType !== 'daily_quest') || e.eventType === 'COMPLETE_BLOCK' || e.eventType === 'MEMORIZE_BLOCK') {
            hafalCount += 1;
          } else if (e.eventType === 'MUROJAAH') {
            murojaahCount += 1;
          } else if (e.eventType === 'HAFALAN_TEST') {
            // The ledger does not carry a score. Do not invent one for a
            // report; the recording score below is the authoritative source.
          }
        });
      }

      if (dayRecordings.length > 0) {
        dayRecordings.forEach((r) => {
          if (r.scoreStatus === 'observed') {
            skorTotal += r.score;
            skorCount++;
          }
          menit += Math.max(0, Math.round(Number(r.durationSeconds || 0) / 60));
        });
      }

      const avgSkor = skorCount > 0 ? Math.round(skorTotal / skorCount) : 0;
      const totalAyat = hafalCount + murojaahCount;
      const targetAyat = 6;
      let statusTarget: DailyProgressPoint['statusTarget'] = 'rest';

      if (totalAyat >= targetAyat) {
        statusTarget = 'achieved';
      } else if (totalAyat > 0) {
        statusTarget = 'partial';
      }

      dailyData.push({
        dayKey,
        ayatSusun: new Set((puzzle.practice[dayKey] || []).map(key => key.split(':').slice(0, 2).join(':'))).size,
        dayName: dayNames[i],
        shortDate: `${dayDate.getDate()} ${monthNames[dayDate.getMonth()]}`,
        ayatHafal: isPastOrToday ? hafalCount : 0,
        ayatMurojaah: isPastOrToday ? murojaahCount : 0,
        totalAyat: isPastOrToday ? totalAyat : 0,
        menitBelajar: isPastOrToday ? menit : 0,
        skorKelancaran: isPastOrToday ? avgSkor : 0,
        bintang: isPastOrToday ? bintang : 0,
        xp: isPastOrToday ? xp : 0,
        targetAyat,
        isToday,
      });
    }

    // Totals
    const totalAyatHafalBaru = dailyData.reduce((acc, d) => acc + d.ayatHafal, 0);
    const totalAyatMurojaah = dailyData.reduce((acc, d) => acc + d.ayatMurojaah, 0);
    const totalAyatDisentuh = totalAyatHafalBaru + totalAyatMurojaah;
    const totalMenitBelajar = dailyData.reduce((acc, d) => acc + d.menitBelajar, 0);
    const validScores = dailyData.filter((d) => d.skorKelancaran > 0);
    const rataRataSkor = validScores.length > 0
      ? Math.round(validScores.reduce((acc, d) => acc + d.skorKelancaran, 0) / validScores.length)
      : 0;
    const hariAktif = dailyData.filter((d) => d.totalAyat > 0 || d.ayatSusun > 0).length;
    const totalBintangMingguan = dailyData.reduce((acc, d) => acc + d.bintang, 0);
    const totalXpMingguan = dailyData.reduce((acc, d) => acc + d.xp, 0);

    // Distribution of memorization mastery
    const memorizedAyahs = ayahProgress.filter((a) => a.memorized && !a.needsReview).length;
    const reviewAyahs = ayahProgress.filter((a) => a.needsReview).length;
    const learningAyahs = ayahProgress.filter((a) => !a.memorized && !a.needsReview).length;

    const distributionData: WeeklyDistributionItem[] = [
      {
        name: 'Mutqin (Sangat Lancar)',
        value: memorizedAyahs,
        color: '#10B981', // Emerald
        description: 'Ayat dengan akurasi pengujian >= 90% tanpa ragu',
        icon: '💎',
      },
      {
        name: 'Murojaah Aktif',
        value: totalAyatMurojaah,
        color: '#08B9EF', // Sky/Cyan
        description: 'Ayat yang diulang secara berkala dalam sepekan',
        icon: '🔄',
      },
      {
        name: 'Sedang Dihafal (Ziadah)',
        value: learningAyahs,
        color: '#F59E0B', // Amber
        description: 'Blok baru yang sedang dilatih per kata & per ayat',
        icon: '🌱',
      },
      {
        name: 'Perlu Penguatan',
        value: reviewAyahs,
        color: '#F43F5E', // Rose
        description: 'Ayat yang memerlukan repetisi tambahan atau bimbingan orang tua',
        icon: '⚠️',
      },
    ];

    // Surah breakdown comes only from actual ayah progress records.
    const surahMap = new Map<number, ChildAyahProgress[] | undefined>();
    ayahProgress.forEach((progress) => {
      const existing = surahMap.get(progress.surahNumber) || [];
      existing.push(progress);
      surahMap.set(progress.surahNumber, existing);
    });
    const surahBreakdown: WeeklySurahBreakdown[] = Array.from(surahMap.entries()).map(([surahNumber, progressRows]) => {
      const meta = SURAHS_METADATA.find((item) => item.number === surahNumber);
      const rows = progressRows || [];
      const memorized = rows.filter((row) => row.memorized && !row.needsReview).length;
      const percentage = meta ? Math.round((memorized / meta.ayahCount) * 100) : 0;
      return {
        surahNumber,
        surahName: meta?.nameLatin || `Surah ${surahNumber}`,
        nameArabic: meta?.nameArabic || '',
        ayatDihafal: memorized,
        totalAyat: meta?.ayahCount || rows.length,
        persentase: percentage,
        status: (rows.some((row) => row.needsReview) ? 'perlu_review' : percentage >= 100 ? 'mutqin' : 'sedang_berjalan') as WeeklySurahBreakdown['status'],
      };
    }).sort((a, b) => b.ayatDihafal - a.ayatDihafal);

    // Week labels
    const formatRange = `${monday.getDate()} ${monthNames[monday.getMonth()]} - ${sunday.getDate()} ${monthNames[sunday.getMonth()]} ${sunday.getFullYear()}`;
    const weekLabel = weekOffset === 0
      ? `Minggu Ini (${formatRange})`
      : weekOffset === -1
      ? `Minggu Lalu (${formatRange})`
      : `Pekan ${formatRange}`;

    // Title badge & praise based on performance
    let titleBadge = hariAktif > 0 ? '🌱 Sedang Bertumbuh' : '📖 Belum Ada Aktivitas';
    let badgeIcon = hariAktif > 0 ? '🌱' : '📖';
    let encouragementMessage = hariAktif > 0
      ? `${child.name} memiliki ${hariAktif} hari aktivitas belajar yang tercatat pada periode ini.`
      : `Belum ada aktivitas belajar yang tercatat pada periode ini.`;

    if (hariAktif >= 6) {
      titleBadge = '🏆 Bintang Istiqomah Sepekan';
      badgeIcon = '🌟';
      encouragementMessage = `Luar biasa istiqomah! ${child.name} aktif belajar selama ${hariAktif} hari dengan konsistensi tinggi.`;
    } else if (rataRataSkor >= 95 && validScores.length > 0) {
      titleBadge = '💎 Hafiz Mutqin Mumtaz';
      badgeIcon = '✨';
      encouragementMessage = `Observasi kecocokan bacaan ${child.name} mencapai ${rataRataSkor}%! Bacaan terlihat lancar; tajwid dan makhraj tetap perlu ditinjau guru.`;
    } else if (totalAyatHafalBaru >= 15) {
      titleBadge = '🚀 Penjelajah Hafalan Cepat';
      badgeIcon = '🌱';
      encouragementMessage = `${child.name} berhasil menambah ${totalAyatHafalBaru} ayat baru dalam sepekan! Pertahankan semangatnya.`;
    }

    const parentReviewNote = hariAktif > 0
      ? `Data aktual mencatat ${totalMenitBelajar} menit belajar dalam ${hariAktif} hari aktif. Gunakan detail sesi untuk menentukan pendampingan berikutnya.`
      : 'Belum ada data aktual yang cukup untuk membuat catatan evaluasi.';

    const strengths = [
      ...(validScores.length > 0 ? [`Akurasi pelafalan dan kelancaran ayat mencapai rata-rata ${rataRataSkor}%.`] : []),
      ...(totalAyatDisentuh > 0 ? [`Menuntaskan ${totalAyatDisentuh} ayat dalam sepekan (kombinasi ${totalAyatHafalBaru} Ziadah & ${totalAyatMurojaah} Murojaah).`] : []),
      ...(hariAktif > 0 ? [`Aktif belajar ${hariAktif} hari dengan ${totalMenitBelajar} menit durasi rekaman yang tercatat.`] : []),
      ...(totalBintangMingguan > 0 || totalXpMingguan > 0 ? [`Mengumpulkan ${totalBintangMingguan} bintang kebaikan dan ${totalXpMingguan} XP motivasi.`] : []),
    ];

    const recommendations = [
      hariAktif > 0
        ? `Pertahankan jadwal belajar ${child.name} berdasarkan ${hariAktif} hari aktivitas yang benar-benar tercatat.`
        : `Mulai satu sesi pendek bersama ${child.name}, lalu cek kembali laporan setelah aktivitas tersimpan.`,
      reviewAyahs > 0
        ? `Lakukan murojaah santai 5 menit bersama Ayah/Bunda untuk ayat yang ditandai butuh penyegaran.`
        : `Gunakan sesi Tilawah atau Hafalan dan pastikan rekaman selesai agar evaluasi dapat masuk ke laporan.`,
      `Jaga suasana belajar tetap menyenangkan tanpa paksaan agar rasa cinta Al-Qur'an terus bertumbuh subur.`,
    ];

    return {
      childId: child.id,
      childName: child.name,
      avatar: child.avatar,
      weekOffset,
      weekLabel,
      periodRange: formatRange,
      startDate: monday.toISOString(),
      endDate: sunday.toISOString(),

      totalAyatHafalBaru,
      totalAyatSusun: dailyData.reduce((sum, day) => sum + day.ayatSusun, 0),
      totalAyatMurojaah,
      totalAyatDisentuh,
      totalMenitBelajar,
      rataRataSkor,
      hariAktif,
      totalBintangMingguan,
      totalXpMingguan,
      // A comparative percentage requires a second real period. Until that
      // data is calculated, expose zero instead of presenting a fabricated
      // growth number.
      persenKenaikanVsMingguLalu: 0,

      dailyData,
      distributionData,
      surahBreakdown,

      titleBadge,
      badgeIcon,
      encouragementMessage,
      parentReviewNote,
      strengths,
      recommendations,
    };
  }

  /**
   * Generates a neat formatted text summary suitable for sharing to WhatsApp or saving.
   */
  static generateShareableSummary(report: WeeklyReportData): string {
    return `📊 *RAPOR PROGRESS TAHFIZ MINGGUAN*\n` +
      `👤 Santri: ${report.avatar} *${report.childName}*\n` +
      `📅 Periode: ${report.weekLabel}\n` +
      `🎖️ Predikat: ${report.badgeIcon} ${report.titleBadge}\n\n` +
      `📈 *Pencapaian Pekan Ini:*\n` +
      `• Ayat Baru (Ziadah): *${report.totalAyatHafalBaru} Ayat*\n` +
      `• Ayat Murojaah: *${report.totalAyatMurojaah} Ayat*\n` +
      `• Total Waktu: *${report.totalMenitBelajar} Menit* (${report.hariAktif}/7 Hari Aktif)\n` +
      `• Skor Kelancaran: *${report.rataRataSkor}% (Mumtaz)*\n` +
      `• Bintang Didapat: *⭐ ${report.totalBintangMingguan} Bintang*\n\n` +
      `💬 *Catatan Evaluasi:*\n` +
      `"${report.encouragementMessage}"\n\n` +
      `✨ _Aplikasi Cahaya Tahfiz Anak - Belajar Al-Qur'an dengan Cinta & Istiqomah_`;
  }
}
