
export interface PlanFeatureItem {
  id: string;
  category: string;
  name: string;
  description: string;
  freeValue: string;
  proValue: string;
  isProHighlight?: boolean;
}

export const PLAN_LIMITS = {
  GUEST_SURAHS: 4, // Al-Fatihah, Al-Ikhlas, Al-Falaq, An-Nas
  FREE_SURAHS: 22, // 60% Juz 30 (22 Surah: Ad-Duha s/d An-Nas) + Al-Fatihah
  FREE_GAMES: 18, // 8 Pulau 3D Brightoria + 8 game inti + 2 Kartu 3D awal
  IQRA_FREE_PAGES: 32, // Iqra Jilid 1 Penuh (32 Halaman)
  PRO_SURAHS: 114, // 30 Juz Penuh (114 Surah)
  PRO_GAMES: 25, // Semua 8 Pulau 3D, Game Inti & Seluruh Stage Kartu 3D
};

export const PLAN_FEATURES: PlanFeatureItem[] = [
  {
    id: 'iqra_coverage',
    category: "Materi Iqra' & Huruf Hijaiyah",
    name: "Buku Panduan Iqra' 1-6",
    description: "Akses jilid buku Iqra' standar untuk belajar membaca Al-Qur'an dari dasar",
    freeValue: `Iqra' Jilid 1 Penuh (${PLAN_LIMITS.IQRA_FREE_PAGES} Halaman)`,
    proValue: "Iqra' Jilid 1 sampai 6 Lengkap",
    isProHighlight: true,
  },
  {
    id: 'surah_coverage',
    category: "Materi & Hafalan Al-Qur'an",
    name: "Hafalan Tahfiz & Muroja'ah",
    description: 'Jumlah surah dan ayat yang dapat diakses untuk setoran dan hafalan mandiri',
    freeValue: `60% Juz 30 (${PLAN_LIMITS.FREE_SURAHS} Surah: Ad-Duha s/d An-Nas) + Al-Fatihah`,
    proValue: `30 Juz Penuh (${PLAN_LIMITS.PRO_SURAHS} Surah Al-Qur'an)`,
    isProHighlight: true,
  },
  {
    id: 'quran_reading',
    category: "Materi & Hafalan Al-Qur'an",
    name: "Mushaf Al-Qur'an & Tilawah",
    description: "Membaca dan menyimak lantunan tartil ayat suci Al-Qur'an",
    freeValue: `Full 30 Juz (${PLAN_LIMITS.PRO_SURAHS} Surah Lengkap)`,
    proValue: 'Full 30 Juz + Audio HD Berbagai Qari',
  },
  {
    id: 'game_coverage',
    category: 'Arena Belajar & Game Edukasi',
    name: 'Mini-Game Islami Interaktif',
    description: 'Permainan edukatif asah otak hafalan dan makhraj anak',
    freeValue: `8 Pulau 3D + 10 Mini-Game Pilihan`,
    proValue: `Semua Arena Game & Seluruh Stage Kartu 3D Lengkap`,
    isProHighlight: true,
  },
  {
    id: 'ai_voice',
    category: 'Teknologi AI & Interaktif',
    name: 'Penilaian otomatis · sedang divalidasi',
    description: 'Penilaian otomatis belum dibuka pada paket apa pun. Rekaman dan pemutaran setoran tetap tersedia; hasil resmi memerlukan review manual.',
    freeValue: 'Belum aktif di semua paket',
    proValue: 'Belum aktif; bukan manfaat PRO saat ini',
    isProHighlight: false,
  },
  {
    id: 'tamagotchi_characters',
    category: 'Sahabat Belajar',
    name: 'Karakter Sahabat Belajar',
    description: 'Pilihan maskot interaktif yang menemani dan bereaksi terhadap progres anak',
    freeValue: '1 Karakter (Lumi si Kucing Tartil)',
    proValue: 'Semua 5 Karakter (Lumi, Buraq, Fajr, Kibo, Dino Nur)',
    isProHighlight: true,
  },
  {
    id: 'tamagotchi_room',
    category: 'Sahabat Belajar',
    name: 'Dekorasi Kamar & Kostum Langka',
    description: 'Item kustomisasi kamar sahabat dan pakaian bertema islami',
    freeValue: 'Dekorasi Standar Toko',
    proValue: 'Semua Dekorasi VIP & Kostum Emas Eksklusif',
  },
  {
    id: 'multi_child',
    category: 'Profil & Keluarga',
    name: 'Batas Profil Anak per Akun',
    description: 'Jumlah akun profil anak terpisah dalam 1 ponsel / gadget keluarga',
    freeValue: 'Maksimal 1 Profil Anak',
    proValue: 'Hingga 5 Profil Anak Sekaligus',
    isProHighlight: true,
  },
  {
    id: 'weekly_report',
    category: 'Rapor & Analisis Mutqin',
    name: 'Laporan Perkembangan & Ringkasan',
    description: 'Analisis mendalam sepekan untuk orang tua dan guru tahfiz',
    freeValue: 'Grafik Ringkas di Aplikasi',
    proValue: 'Rapor detail per ayat + salin/bagikan ringkasan untuk wali dan guru',
    isProHighlight: true,
  },
  {
    id: 'offline_mode',
    category: 'Konektivitas & Audio',
    name: 'Penyimpanan Rekaman Setoran',
    description: 'Menyimpan, memutar, dan mengunduh rekaman setoran untuk ditinjau kembali',
    freeValue: 'Rekam & putar lokal di perangkat (maks. 3 hari)',
    proValue: 'Penyimpanan rekaman setoran di cloud + unduh audio pribadi; audio qari tetap tersedia untuk belajar',
    isProHighlight: true,
  },
  {
    id: 'ad_free',
    category: 'Kenyamanan',
    name: 'Bebas Iklan & Gangguan',
    description: 'Pengalaman belajar anak yang murni, aman, dan tanpa iklan komersial',
    freeValue: '100% Bebas Iklan',
    proValue: '100% Bebas Iklan + Dukungan Tim Pengembang',
  },
];
