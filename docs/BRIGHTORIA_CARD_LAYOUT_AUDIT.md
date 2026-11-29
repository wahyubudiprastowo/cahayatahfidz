# Perbaikan proporsi kartu Pulau Hijaiyah

29 November 2026, Asia/Jakarta. Kartu intro, bantuan, target, pesan, dan kartu huruf 3D dirapikan pada ketujuh pulau.

- Intro dibatasi 360 px, margin layar minimal 16 px, dengan padding 16 px. Ukuran nyata pada viewport 392×726: 360×341,14 px.
- Tutorial panjang dipindahkan ke panel “Cara bermain” yang tertutup secara default. Membuka panel tidak memulai permainan; panel dapat digulir pada landscape.
- Contoh huruf dipisahkan dari petunjuk panjang. Kartu tingkat hanya menampilkan jenjang, nama, dan bintang; keterangan panjang tidak diulang pada setiap kartu.
- Tombol utama “Mulai petualangan” dan “Lanjutkan” memiliki tinggi minimal 44 px. Dialog jeda bisa dilanjutkan lewat sentuhan, tanpa keyboard P.
- Pesan awal tingkat menjadi satu baris, memakai ukuran 12 px dan batas lebar 320 px. Pesan tidak memblokir sentuhan.
- Kartu huruf dalam dunia menggunakan 68% ukuran sebelumnya pada mobile; kartu tetap Syaddah 80%, desktop 86%. Lokasi objek dan area interaksi tetap mengikuti game semula.
- Target memakai huruf 28–36 px dan tulisan pendamping 10–12 px. Target dipindahkan ke baris y=56 px, terpisah dari progress bar y=44–48 px; label Misi yang menduplikasi skor disembunyikan.
- Renderer, DPR, batas 30 FPS mobile, pause/hidden guard, resolusi tekstur, rumus arah joystick, kecepatan, dan grip karakter dipertahankan.

## Validasi

`node scripts/auditBrightoriaV2.mjs` lulus pada tujuh game dan viewport 320×568, 392×726, 726×392, 1280×720. Pengujian mencakup tombol mulai, bantuan yang dapat dilipat, pause/resume lewat sentuhan, batas horizontal kartu/tombol, pemisahan target dan progress bar, tiga kemenangan bertingkat Dhammah, penyimpanan bintang, dan pemisahan profil. Tidak ada error JavaScript yang tertangkap.

`npm run lint`, pemeriksaan integritas runtime, deferred chart, dan service worker lulus.

ADB Mi A1 / Android 14 / WebView 157, paket audit GPU yang sudah terpasang, sampling render tiga detik per game:

| Game | FPS |
|---|---:|
| pulau-fathah | 29.9 |
| pulau-kasrah | 29.9 |
| pulau-dhammah | 29.9 |
| pulau-sukun | 30.1 |
| pulau-syaddah | 29.9 |
| lintasan-mad | 29.6 |
| kota-al | 30.2 |

Seluruh pengujian: DPR satu, tidak ada renderer tambahan, tidak ada konteks WebGL hilang, dan nol render tambahan ketika pause. Ini sampel singkat satu perangkat, bukan uji durasi panjang.

Bukti: `artifacts/android/brightoria-layout-speed.json`, `artifacts/android/brightoria-layout-touch.json`, `artifacts/android/brightoria-layout-pause.png`, serta screenshot browser di `artifacts/brightoria-v2/`.

## Produksi dan GitHub

Rilis proporsi kartu: `380f25da-f8af-4e09-94ef-5b17a9f40b94`, URL game memakai versi `20261129-5`.

Catatan sebelum sinkronisasi: GitHub belum memuat perubahan sesi ini. Pemeriksaan `git ls-remote` mendapatkan branch remote `dev` dan `tarteelimp` masih pada `dc156e8771b446f2c28527b70475f925fa8a084b`; remote `main` pada `318c0e3136645f2bd374b0e4dbd064d4956cd6d5`. Branch lokal aktif `tarteelimp` masih mempunyai perubahan tracked dan file baru yang belum di-commit/push. Deploy produksi melalui Wrangler tidak mengunggah kode ke GitHub. Catatan ini direkam sebelum permintaan sinkronisasi GitHub. Perubahan sumber kemudian disiapkan untuk commit sinkronisasi ke branch `tarteelimp`; riwayat branch menjadi acuan status terbaru.
