# Audit dan integrasi Brightoria ZIP (2)

29 November 2026, Asia/Jakarta. Pembaruan gameplay v11 sudah digabungkan ke tujuh game Cahaya Tahfidz. Runtime Three.js, metadata aset, matematika arah joystick, kecepatan gerak, dan grip kontrol versi terpasang dipertahankan. Tidak ada perubahan APK, pengaturan GPU Android, atau World3DExplorer React dalam pekerjaan ini.

## Sumber dan batas integrasi

- Arsip: `~/Downloads/Brightoria-Pulau-Hijaiyah-3D (2).zip`, 3.630.866 byte, 28 entri.
- SHA-256: `cc62088ef7396d12e54d46125200ee3985cd0c364928dc2a1c4ed557241ace06`.
- README menyebut v11: peta belajar, tiga tingkat per pulau, bintang, kartu huruf, musuh dan halangan mulai tingkat dua.
- Kedua script runtime/metadata awal setiap game tetap identik dengan snapshot sebelum pembaruan. Hash lengkap dan fungsi input yang dilindungi ada di `BRIGHTORIA_V2_PROTECTED_RUNTIME.json`.
- Shell HTML Indonesia dan CSP offline versi terpasang dipertahankan. Teks antarmuka memakai Cahaya Tahfidz/Lumi; atribusi DSH Game Studio tetap ada.

## Perubahan yang diterapkan

Taman Fathah, Pulau Kasrah, Langit Dhammah, Gua Sukun & Tanwin, Kebun Syaddah, Lintasan Mad, dan Kota Al mendapat tiga jenjang dengan target, tempo, kumpulan huruf, bintang, serta musuh khas. Lobi menampilkan peta tujuh pulau, 63 bintang maksimum, pembukaan pulau berikutnya setelah tingkat pertama selesai, dan tombol Mode Bebas.

Lobi ekspor 2.054.684 byte diringkas menjadi 59.959 byte dengan mengeluarkan HTML tujuh game dan runtime duplikat. Sampul menggunakan file lokal. Ketika dibuka dari aplikasi, lobi meminta host membuka URL game yang masuk allowlist; tidak membuat iframe permainan kedua. Profil santri diteruskan melalui parameter `profile` dan semua kunci progres/best score baru dipisahkan per profil. Kunci lama yang tidak memiliki identitas profil tetap disimpan dan tidak otomatis dianggap milik santri tertentu.

Bug ekspor yang diperbaiki:

1. Kondisi pulau sempurna mensyaratkan `unlocked > 3`, padahal batasnya tiga. Sekarang memeriksa tiga nilai bintang secara langsung.
2. Peta tidak menyegarkan progres ketika host mengganti iframe. Lobi membaca penyimpanan per pulau saat dibuka kembali/fokus berubah.
3. Reset peta hanya menghapus ringkasan. Sekarang menghapus bintang per pulau untuk profil aktif, tanpa menghapus progres profil lain.
4. Kartu dalam grup yang sudah dilepas tetap terdaftar sebagai billboard. Pembuangan grup sekarang juga menghapus registrasinya.
5. Cache tekstur saat font diperbarui tidak dibuang, dan jalur pembaruan font memicu thumbnail renderer. Tekstur lama dibuang; seluruh pemicu thumbnail otomatis dibatasi untuk studio editor.
6. Spawn musuh gagal meninggalkan mesh yang tidak dipakai. Mesh dibuang sebelum keluar.
7. Pembaruan font Kota Al mengakses `crate` yang tidak didefinisikan dalam callback. Sekarang menggunakan `peek.crate`.
8. HUD Syaddah menggunakan target tetap enam pasangan. Sekarang mengikuti target tingkat aktif. Pemilihan kartu baru ditahan selama dua kartu yang salah sedang ditutup.
9. Generator contoh mad menggabungkan vokal menjadi `bai/bau`; contoh kini memakai `bii/buu`, beserta harakat pada kartu dan petunjuknya.
10. Kotak intro ekspor terlalu lebar setelah padding ditambahkan. Box sizing, lebar, tinggi maksimal, scroll landscape, teks, tombol tingkat, dan toast dibuat ringkas. Tombol terkunci juga memakai atribut disabled.

## Perlindungan performa

Perubahan ekspor berikut sengaja tidak diaktifkan pada mobile:

- Antialias selalu aktif → tetap mengikuti `!mobileQuality`.
- DPR hingga dua → tetap DPR satu pada mobile.
- Bayangan aktif → tetap mati pada mobile; Dhammah tetap tanpa shadow map.
- Loop render tanpa batas → tetap batas 30 FPS mobile, berhenti ketika hidden/pause, dan mereset waktu/input ketika visibilitas berubah.
- Renderer thumbnail otomatis → tetap hanya untuk `studioPreview === true`.
- Hitung mundur baru sekitar 2,4 detik → dihilangkan agar sentuhan mulai langsung memulai ronde.

Tekstur kartu baru memakai separuh resolusi backing canvas pada mobile (320×320, atau 450×253 untuk kartu lebar) dengan koordinat gambar tetap sama. Tekstur dibagi melalui cache; tidak dibuat ulang setiap frame. Kecepatan dan grip karakter yang sudah dioptimalkan tidak diganti oleh patch.

## Hasil perangkat Android

Perangkat ADB `43f2a2750704`, Xiaomi Mi A1, Android 14, WebView 157; paket pengujian GPU yang sudah terpasang `com.cahayatahfidz.audit.gpu`. Tidak ada pemasangan ulang atau pengubahan flag GPU. Ukuran drawing buffer pengujian langsung 392×670, DPR satu.

Sampel render tiga detik, di foreground. Tingkat tiga menggunakan profil QA terpisah dengan tingkat terbuka yang disiapkan khusus, tujuh detik kontrol autoplay bawaan melalui logika game, lalu sampel render tiga detik. Skor dan posisi karakter tidak diubah secara langsung. Data QA Android dipulihkan setelah pengujian.

| Game | FPS sebelum | FPS sesudah, tingkat 1 | FPS tingkat 3 | Draw call sebelum → sesudah tingkat 1 |
|---|---:|---:|---:|---:|
| pulau-fathah | 29.9 | 29.8 | 30.5 | 104 → 93 |
| pulau-kasrah | 29.9 | 29.9 | 30.1 | 137 → 119 |
| pulau-dhammah | 29.9 | 30.2 | 29.5 | 37 → 38 |
| pulau-sukun | 29.9 | 29.9 | 29.9 | 192 → 177 |
| pulau-syaddah | 29.8 | 30.2 | 29.8 | 184 → 147 |
| lintasan-mad | 29.5 | 29.9 | 29.5 | 54 → 42 |
| kota-al | 29.9 | 29.9 | 30.2 | 79 → 79 |

Pengulangan pada rilis akhir (`artifacts/android/brightoria-v2-release-speed.json`) menghasilkan 29,6–29,9 FPS. Pengujian browser juga diulang pada source akhir dan lulus.

Ketujuh pengujian tingkat satu menunjukkan nol frame tambahan selama pause, nol error JavaScript yang tertangkap, tidak kehilangan konteks WebGL, dan tidak membuat auxiliary renderer. Angka FPS sedikit di atas 30 berasal dari panjang jendela sampling dan pembulatan.

Readiness URL awal bervariasi 0,58–3,42 detik sebelum dan 1,14–1,92 detik pada lintasan sesudah pertama. Ini termasuk unduhan, cache, parsing dan pemuatan font, bukan latensi joystick; angka tersebut tidak membuktikan semua waktu muat menjadi lebih cepat.

Uji host nyata di Android membuktikan URL game membawa profil, hanya satu iframe, tidak ada iframe bersarang, joystick lewat `adb shell input swipe` memindahkan karakter dari x=0 menjadi x=3,85, dan tombol kembali menutup pemain. Bukti: `artifacts/android/brightoria-v2-host.json` dan screenshot terkait.

## Pengujian browser dan pemeriksaan kode

- Tujuh game: parse JavaScript, mulai lewat sentuhan tombol tingkat, tidak ada error runtime; DPR dan renderer budget diperiksa.
- Empat ukuran viewport: 320×568, 392×726, 726×392, 1280×720. Tidak ada horizontal overflow; tiga tombol tingkat tetap di dalam lebar layar dan tingginya minimal 44 px.
- Tujuh game tingkat tiga dijalankan lewat kontrol autoplay bawaan sekitar 14 detik masing-masing untuk memeriksa spawn musuh, skor, dan state permainan. Pengujian ini tidak mengklaim setiap tingkat ketiga dimenangkan.
- Dhammah dimainkan sampai benar-benar menang pada tingkat 1, 2, dan 3 tanpa memalsukan skor. Bintang tersimpan, tingkat selanjutnya terbuka, lobi menandai satu pulau sempurna, dan profil lain tetap mulai pada tingkat satu.
- Registry kartu Dhammah kembali nol setelah ronde selesai; cache tekstur berbagi antar ronde.
- Lintasan Mad diuji bahwa bacaan hasil generator berakhir aa/ii/uu sesuai huruf mad.
- `npm run lint`, `node scripts/verifyBrightoriaV2.mjs`, `node scripts/verifyDeferredProgressBuild.mjs`, dan `node scripts/verifyServiceWorkerCache.mjs` lulus.

Perintah pengulangan browser: `node scripts/auditBrightoriaV2.mjs` dengan Vite lokal di port 5175, atau variabel `AUDIT_BASE_URL`. Perbandingan GPU Android: `/tmp/cahaya-cdp-venv/bin/python scripts/auditMobilePerformance.py 9223 --seconds 3` setelah socket ADB diteruskan.

Import gameplay dapat diulang dengan `python3 scripts/importBrightoriaV2.py <folder-ekspor> <snapshot-html-sebelum-v11>`; importer menolak snapshot yang sudah v11. Lobi: `python3 scripts/importBrightoriaLobbyV2.py <arcade-3d.html-ekspor>`. Pemeriksaan integritas wajib dijalankan setelah import.

## Rilis dan batas bukti

Delapan HTML produksi diambil kembali dari WebView Android dan seluruh SHA-256 cocok dengan file lokal (HTTP 200). Bukti: `artifacts/android/brightoria-v2-production-integrity.json`. Tampilan native sudah dikembalikan ke dashboard tanpa emulasi viewport.

Rilis produksi: `dcffb30f-98cf-487d-9806-3e0363571bb0`. Situs: https://cahayatahfidz.brightacademy.sch.id/.

Ini audit integrasi ZIP/game. Pengingat sholat, login/role, Susun Ayat, dan fitur lain tidak diubah pada pekerjaan ini. Bintang pulau tersimpan lokal per profil, belum merupakan sinkronisasi lintas perangkat atau XP pet/rapor global. Pengujian ini merupakan sampel sesi singkat pada satu perangkat, bukan uji termal/baterai panjang atau jaminan semua ponsel mempertahankan FPS yang sama.
