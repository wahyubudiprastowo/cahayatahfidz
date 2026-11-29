# Audit Android, notifikasi, dashboard, dan Susun Ayat — 29 November 2026

Audit pada Mi A1 Android 14 / WebView 157 melalui ADB dan DevTools. APK yang
DIPERBARUI adalah paket terpisah `com.cahayatahfidz.audit.gpu`. Instalasi `-r`
mempertahankan data paket ini; paket audit lama tidak dihapus. Website produksi
juga diperbarui. Hasil ini tidak menyatakan APK distribusi dengan paket/signer
lain sudah memperoleh bridge native yang sama.

## Rilis yang diperiksa

Website produksi: `83732e40-1d09-443f-b5f7-c410e24629b1`.
Bundle utama: `/assets/index-CmatraHt.js`.
SW: `tahfiz-anak-v9-d7e6ef1ad808ed54`.
APK terpasang dibangun dari `tools/android-audit`, SHA-256
`386e822222a82d3d4a6459765a0ad2c67ff0ae86955564a1ef903a582f114913`.
Satu pengukuran start proses baru dengan aset sudah tersimpan: **2,38 detik**.
Ini bukan waktu instalasi pertama atau benchmark semua perangkat.

## Temuan dan perbaikan

| Bagian | Penyebab/temuan | Perbaikan |
| --- | --- | --- |
| Notifikasi Android | Manifest hanya INTERNET, tidak ada bridge/izin/alarm OS; timer 25 detik berhenti bersama halaman | POST_NOTIFICATIONS, getaran, alarm Android persisten, penjadwalan ulang harian, pemulihan setelah boot/perubahan jam/zona waktu/update APK |
| Status izin | Bridge dianggap siap meskipun izin belum diberikan | Baca izin OS, tunggu hasil dialog izin, perbarui saat kembali dari Settings |
| Ketepatan alarm | Alarm tepat waktu belum diizinkan | Tombol Settings khusus dan status terpisah; tanpa izin, Android dapat menunda |
| Jadwal diedit/dimatikan | Belum ada pembatalan alarm OS | Slot alarm terbatas, cancel sebelum mengganti konfigurasi; mematikan semua menghapus semua alarm |
| Tujuan notifikasi | URL Murojaah lama tidak cocok dengan router; tautan Ibadah tidak ditangani di tab web terbuka | URL `/#/tahfiz/murojaah`, Ibadah dan Kalender; URL eksternal/tidak valid ditolak; tab game terpisah tidak mengambil fokus aplikasi |
| Web Push | Izin browser bukan bukti pendaftaran server berhasil | Hasil pendaftaran ditunggu, ada status gagal/login/berhasil dan tombol hubungkan ulang; tunggu service worker aktif sebelum subscribe |
| Dashboard | Aksi awal tersebar, kartu masuk game belum menunjukkan kelanjutan | Dua kartu aksi setinggi sama, ikon dan hierarki teks konsisten, kartu Susun Ayat ringkas dengan progres, hati, koleksi, dan kata tersimpan |
| Susun Ayat | Hati/jurnal tersimpan tetapi kata parsial hilang saat keluar | Bookmark per profil dengan validasi prefix kanonik; lanjut lintas Beranda/Tahfiz dan reload; hapus saat ayat selesai |
| Penyimpanan penuh | Menyimpan hati bisa melempar exception keluar dari handler jawaban | Pertahankan interaksi dalam sesi dan beri pesan bahwa hati belum tersimpan |
| Dengar | Empat tombol ulang per kolom bertabrakan pada 320 px; transport audio menyusut | Kelompok ulang satu kolom di mobile, grid empat tombol; kontrol transport tidak menyusut |
| Murojaah | Select, prompt dan panel konfirmasi meluap | Select bisa menyusut, prompt membungkus, panel konfirmasi vertikal pada mobile, padding kartu proporsional |
| Iqra | Back native tidak menutup pemilih halaman/lencana | Tutup overlay aktif dahulu, tetap di halaman Iqra |
| Asbab | Kartu klik berupa div tanpa dukungan keyboard | Role, label, fokus dan aktivasi Enter/Space; jalur sentuh tetap berfungsi |
| Submenu belajar | Banyak kontrol 24–40 px | Target 44 px terbatas pada Tahfiz/Al-Qur’an; glyph checkbox tetap kecil dengan label sentuh 44 px |

## Bukti pengujian

- Notifikasi uji terjadwal tiba sekitar **31 detik setelah Home**, terbaca pada
  `dumpsys notification` sebagai notifikasi milik paket audit. Kanal getaran
  memiliki `sound=null`. Percobaan `am kill` masih melaporkan PID; ini bukti
  **latar belakang**, bukan bukti proses benar-benar mati. Tidak memakai
  force-stop sebagai simulasi aplikasi ditutup normal.
- Menonaktifkan seluruh konfigurasi menghasilkan **0 alarm**, mengembalikan
  konfigurasi membuat **3 alarm**. Ketukan pada panel Android membuka
  `#/ibadah`. Izin notifikasi dan alarm diberikan melalui UI Android.
- Java/native dan TypeScript/web cocok pada **12 kasus lokasi/tanggal**: WIB,
  WITA, WIT, pergantian tahun dan DST. Ini menguji konsistensi algoritme,
  bukan validasi jadwal resmi Kemenag.
- Sentuh nyata: ulang 7x Dengar; Iqra halaman berikut/sebelumnya; pemilih
  halaman/lencana ditutup Back native tanpa keluar dari Iqra; kisah Asbab
  dibuka/kembali dalam portrait serta dibuka dalam landscape.
- Susun Ayat: satu kata benar, salah → 4 hati, keluar, pindah Beranda/Tahfiz,
  reload, kata/hati tetap ada; selesai → bookmark dihapus dan **5 XP**.
  Uji storage penuh pada penulisan hati tidak merusak permainan dan menampilkan
  pesan kegagalan. Data profil/XP/jurnal uji dipulihkan setelah pengujian.
- Layout pemain Susun Ayat: **320×640, 392×670, 740×360**, kontrol minimal
  44 px, dalam viewport, tanpa luapan lebar.
- Pemindaian terakhir: **351 posisi/halaman, 0 luapan lebar, 0 temuan kontrol**.
  Mencakup 12 rute belajar pada portrait 320×640 dan landscape 740×360,
  menelusuri posisi scroll sebenarnya. Satu temuan di batas navigasi bawah
  adalah pusat kartu 0,16 px dari border clipping; kartu dapat dibawa ke tengah
  dan dibuka dengan sentuhan. Scanner memberi toleransi border 1 px agar
  bagian di luar area konten tidak disalahartikan sebagai tombol tertutup.
- Verifikasi kanonik **6.236 ayat**, kata berulang, tiga tingkat petunjuk,
  deduplikasi XP, batas GAME 100 XP/hari, lima lencana, isolasi profil,
  bookmark rusak dan pembersihan bookmark lulus.
- Uji handler SW: Murojaah/Kalender/Ibadah, penolakan URL eksternal/tidak valid,
  dan fallback saat hanya tab game terpisah terbuka lulus. Ini tidak mengganti
  uji pengiriman Push dari server ke browser yang benar-benar ditutup.
- Grafik tetap tidak dimuat saat awal Beranda; pemeriksaan graph import bundle
  memastikan tidak ada `charts-vendor`/`progress-charts` di jalur awal.

## Batas yang masih nyata

1. **Pengingat pribadi web saat browser ditutup belum tersedia.** Backend Push
   saat ini mengantre pengumuman, belum jadwal pribadi. Izin notifikasi dan
   subscription bukan pengganti scheduler server. UI sekarang menjelaskan ini.
   Pengiriman Web Push akun nyata belum diuji end-to-end pada sesi tamu ini.
2. **Rekaman adzan penuh belum ada.** Pilihan diberi label Suara, Android
   memakai nada notifikasi perangkat; web memakai fallback suara saat terbuka.
   Getaran mengikuti kanal dan pengaturan Android. Output speaker fisik tidak
   diverifikasi hanya dari `dumpsys`.
3. Lokasi GPS memakai permintaan foreground Android, tanpa pelacakan kontinu.
   Perhitungan menggunakan koordinat tersimpan dan zona waktu perangkat.
   Pembacaan GPS fisik, reboot perangkat, Doze lama dan penundaan vendor belum
   diuji dalam sesi ini; lokasi default tetap Jakarta bila GPS belum didapat.
4. Jurnal, hati dan bookmark Susun Ayat masih tersimpan di perangkat per profil;
   belum sinkron lintas perangkat. Penyusunan tidak mengubah status hafalan.
5. Paket ini diagnostik dengan debugging aktif. Distribusi produksi perlu
   mengintegrasikan bridge pada proyek APK distribusi dan membatasi asal pesan
   native dengan mekanisme origin-scoped. Tidak mengklaim login admin, billing,
   mikrofon atau seluruh peran akun sudah tervalidasi oleh audit tamu ini.

## Menjalankan ulang

```sh
npm run lint
npx tsx scripts/verifyAyahPuzzle.ts
npx tsx scripts/verifyNativePrayerParity.ts
node scripts/verifyDeferredProgressBuild.mjs
node scripts/verifyServiceWorkerCache.mjs
bash tools/android-audit/build.sh /tmp/cahaya-notifications.apk
adb install --no-incremental -r /tmp/cahaya-notifications.apk
# Forward socket WebView PID yang sedang berjalan ke 9223 dahulu.
python scripts/auditLearningMenus.py
python scripts/auditLearningInteractions.py
python scripts/auditPuzzleResume.py
python scripts/auditNativeNotificationRouting.py
python scripts/auditNativeBackgroundNotification.py
```

Script native background menolak notifikasi uji lama yang belum ditutup agar
bukti kedatangan tidak keliru. Alarm uji hanya ke perangkat ini. Tidak ada
broadcast/pesan yang dikirim ke pengguna lain.

Artefak lokal di `artifacts/android/`: `native-background-notification.json`,
`native-notification-routing.json`, `learning-scan.json`, `learning-issues.json`,
`learning-interactions.json`, `puzzle-resume-audit.json`, dan
`dashboard-aligned-cards.png`. Berkas backup QA berisi data sesi tamu dan tidak
untuk dipublikasikan.
