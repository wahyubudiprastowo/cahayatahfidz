# Audit akses Free, pengacakan kartu, apresiasi, dan dashboard

Rilis: `27cca18e-e5f5-45d4-a2d9-cb016c308916`.
Bundle: `/assets/index-yt3aKkE7.js`.

## Akses yang sebelumnya bocor

AyahPuzzle membaca `StorageService.getAccountTier()`, yang masih menerima
cache legacy paket/entitlement PRO. App utama menggunakan tier yang terikat
identitas Clerk. Pemain dan Beranda sekarang memakai `getVerifiedAccountTier`
dengan `isLoaded`, `isSignedIn`, `userId`, `serverTier`, dan
`serverEntitlementUserId` yang cocok. Cache lama/akun lain tidak lagi mempromosikan
Free menjadi PRO. Perubahan tier selama bermain memuat ulang konteks yang sah;
surah yang kini terkunci tidak bisa melanjutkan pemberian poin.

- Tamu: Al-Fatihah + 112–114 = **4 surah**.
- Free login: Al-Fatihah + 93–114 = **23 surah** (22 dari Juz 30).
- PRO terverifikasi: **114 surah**.

JSON Al-Qur’an untuk Tilawah tetap materi publik. Perbaikan ini mengatur akses
permainan Susun Ayat, tidak membuat teks Al-Qur’an menjadi data rahasia.
Verifikasi API server tetap menggunakan otorisasi server yang sudah ada.

## Acak kartu, bukan urutan surah/ayat

Checkbox “Acak urutan ayat” dihapus. Antrean ayat selalu urut menurut surah.
`wordChoices()` selalu mengacak kartu pilihan saat mulai dan setelah kata
benar, tanpa opsi tambahan. Flag random pada bookmark lama diabaikan, sementara
kata yang sudah disusun masih bisa dilanjutkan. Resume berada pada ayat yang
belum selesai; tidak mengacak urutan mushaf.

## Apresiasi yang langsung terlihat

Saat ayat selesai, muncul popover hadiah selama 2,6 detik: lencana bila baru
terbuka, XP santri sesuai receipt aktual, dan XP pet bila benar-benar diberikan.
Efek masuk, delapan partikel CSS, dan pulse angka XP terlihat tanpa menggulir
tray hasil. Popover tidak menangkap sentuhan. Mode Reduce Motion tetap
menampilkan apresiasi dengan gerakan dinonaktifkan. Hasil statis tetap tersedia
setelah efek selesai. Replay ayat yang sudah diberi XP atau batas GAME harian
100 XP tidak menampilkan angka palsu: “Latihan tercatat”, bukan +5 atau +0.
Bonus pet tiga ayat berbeda/hari dan laporan mingguan tetap terpisah dari
penilaian hafalan/bacaan.

## Dashboard login dirapatkan

Aksi utama muncul pada posisi yang sama untuk login dan tamu. Hero login besar
diganti kartu sapaan ringkas di kolom konten, statistik berupa chip, gap antar
kartu disamakan. Rincian promosi PRO Free ditutup dalam details secara default.
Pada fixture 393 px: dua kartu aksi masing-masing **82 px**, kartu Susun Ayat
**102,5 px**, sama untuk login Free dan tamu. Sapaan login **102 px**, ringkasan
paket tertutup **70 px**. Tidak ada luapan lebar pada pengukuran ini.

## Bukti dan batas pengujian

`auditPuzzleAccessAndDashboard.mjs` menggunakan fixture React/Vite terpisah:

- Guest dengan cache Pro → 4 pilihan.
- Free dengan plan legacy Pro/lifetime → 23 pilihan, An-Naba tidak tersedia.
- Free dengan cache server Pro milik pengguna lain → 23 pilihan.
- Pro dengan identitas cocok → 114 pilihan; downgrade langsung → 23 dan
  materi An-Naba diganti dengan surah yang diizinkan.
- Urutan ayat naik, kartu tanpa checkbox, ayat berikutnya benar-benar ayat 2.
- Penyelesaian ayat memberi +5 XP, popover/animasi benar-benar dirender,
  opacity mencapai >0,95, tidak menghalangi tombol, dan hilang otomatis.
- Cap GAME yang sudah terpakai menghasilkan apresiasi tanpa XP palsu.
- Reduce Motion dan kepadatan dashboard login/tamu diuji di browser.

Fixture berada di `tools/ui-audit/`, hanya dipakai lewat Vite lokal dan tidak
menjadi entry build produksi. Provider konteks mengemulasikan keadaan auth;
tidak membuat pengguna Clerk, sesi, pembayaran, atau mengubah paket server.
Ini pengujian jalur UI/identitas, bukan bukti login langsung setiap akun nyata.

Uji Android fisik via ADB pada paket audit `com.cahayatahfidz.audit.gpu`:
cache Pro lama tidak membuka semua surah saat belum login (tetap 4), satu ayat
disusun lewat sentuhan, popover/hasil pet diambil melalui screencap tanpa
emulasi ukuran. Data QA dipulihkan dan Activity dibuka kembali pada ukuran
layar fisik. Patch UI tersaji lewat website; konfigurasi alarm APK tidak diubah.

Unit `verifyAyahPuzzle.ts` lulus untuk 6.236 ayat lengkap, shuffle pilihan,
XP/heart/journal/dedup, bonus pet, laporan dan batas tier. Typecheck, routing SW,
graph import grafik tertunda, dan whitespace lulus. Jejak/pet tetap lokal per
perangkat; perubahan ini tidak menambahkan sinkronisasi cloud.

Artefak: `puzzle-access-dashboard-audit.json`, `dashboard-free-density.png`,
`dashboard-guest-density.png`, `puzzle-xp-animation.png`,
`physical-puzzle-success.png` di `artifacts/android/`.
