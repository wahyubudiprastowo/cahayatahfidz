# Data & Field Pendaftaran Google Play Console — Cahaya Tahfidz

Semua aset grafis, screenshot, dan isian form Google Play Console telah disiapkan di folder `docs/play-store/`.
**Status listing:** keterangan Bahasa Indonesia dan en-US tersimpan sebagai draft di Play Console pada 14 Desember 2026; belum dikirim untuk review. Screenshot/video Console belum diubah.

---

## 1. Informasi Dasar Aplikasi (App Details)
- **App name (Nama Aplikasi, maks. 30 karakter):** `Cahaya Tahfidz: Iqra & Qur'an`
- **Default language (Bahasa Utama):** `Indonesian (id-ID)`
- **App or game:** `App`
- **Free or paid:** `Free` (dengan opsi fitur PRO / pembelian dalam aplikasi)

---

## 2. Store Listing (Tampilan Google Play Store)
- **App name:** `Cahaya Tahfidz: Iqra & Qur'an` (29/30 karakter)
- **Short description (maks. 80 karakter):**
  `Temani anak belajar Iqra, Al-Qur'an, tajwid & tahfidz dengan progres terarah.` (77 karakter)
- **Full description:** gunakan blok Bahasa Indonesia di `STORE_LISTING_OPTIMIZED.md`, Bagian 3. Itu naskah terbaru yang telah disusun untuk orang tua dan menghindari klaim penilaian bacaan otomatis.

> Jangan gunakan naskah lama di versi riwayat dokumen ini. Sebelum mengirim perubahan untuk ditinjau, cek batas karakter, pratinjau listing, dan konsistensi fitur/paket dengan build yang akan dirilis.

- **App category (Kategori):** `Education`
- **Tags (Tag):** `Education`, `Quran`, `Islam`, `Kids Learning`

---

## 3. Aset Grafis & Screenshot
- **App icon (512 × 512 px PNG):** `docs/play-store/app-icon-512x512.png`
- **Feature graphic (1024 × 500 px PNG):** `docs/play-store/feature-graphic-1024x500.png`
- **Phone screenshots (1080 × 1920 px PNG, native device capture):**
  1. `docs/play-store/screenshots/native-listing/screenshot-1-beranda.png`
  2. `docs/play-store/screenshots/native-listing/screenshot-2-tahfiz.png`
  3. `docs/play-store/screenshots/native-listing/screenshot-3-alquran.png`
  4. `docs/play-store/screenshots/native-listing/screenshot-4-game-hub.png`
  5. `docs/play-store/screenshots/native-listing/screenshot-5-karpet-kartu-playing.png`
  6. `docs/play-store/screenshots/native-listing/screenshot-6-karpet-kartu-result.png`
- Capture mentah 1080 × 2400 dari Vivo 1919 / Android 12 tersimpan di `docs/play-store/screenshots/device-capture/`; hasil menang Karpet Kartu Lumi menunjukkan 3 bintang dan skor 124. Crop listing mempertahankan seluruh layar dan memakai margin warna latar agar tidak memotong UI.
- Layar Ibadah dan Akun tidak dipakai pada set ini karena pada waktu capture menampilkan kegagalan memuat konten; jangan unggah screenshot yang memuat pesan tersebut.
- Rekaman gameplay native 25 detik: `docs/play-store/video-capture/vivo-1919-karpet-kartu-gameplay.mp4`.

---

## 4. Kontak & Tautan Wajib (Store Settings & App Content)
- **Website:** `https://cahayatahfidz.brightacademy.sch.id`
- **Privacy Policy URL:** `https://cahayatahfidz.brightacademy.sch.id/privacy.html`
- **Account Deletion URL (Data Safety):** `https://cahayatahfidz.brightacademy.sch.id/delete-account.html`
- **Support Email / Phone:** *(isi dengan email admin/support resmi pengembang di Play Console)*

---

## 5. App Content (Kepatuhan & Data Safety)
- **Privacy Policy:** `https://cahayatahfidz.brightacademy.sch.id/privacy.html`
- **Ads (Iklan):** `No, my app does not contain ads`
- **App Access:**
  - Aplikasi dapat digunakan langsung sebagai Tamu (Guest), atau login Google OAuth. Jika reviewer Play Store memerlukan akses akun uji, sediakan 1 akun demo Google di bagian *App access instructions*.
- **Target Audience & Content:**
  - Jika menargetkan anak-anak di bawah 13 tahun, pastikan mengikuti *Google Play Families Policy* (tidak ada iklan pihak ketiga, izin mikrofon opsional, kontrol orang tua tersedia di Dasbor Wali).
- **Data Safety (Keamanan Data):**
  - *Does your app collect or share any of the required user data types?* -> **Yes**
  - *Is all of the user data collected by your app encrypted in transit?* -> **Yes** (HTTPS/TLS)
  - *Do you provide a way for users to request that their data is deleted?* -> **Yes** (`https://cahayatahfidz.brightacademy.sch.id/delete-account.html`)
  - **Tipe data yang dikumpulkan (Collected, Not Shared, Optional/Account sync):**
    - `Personal info` -> *Name*, *Email address* (Google Sign-In / sinkronisasi akun)
    - `Audio` -> *Voice or sound recordings* (Opsional, hanya saat pengguna merekam bacaan Al-Qur'an, dengan kontrol orang tua)
    - `App activity` -> *In-app progress / learning history* (progres hafalan & Iqra)
- **Permissions Justification (Izin Sensitif di AndroidManifest):**
  - `POST_NOTIFICATIONS` / `SCHEDULE_EXACT_ALARM`: Pengingat jadwal murojaah dan ibadah.
  - `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`: Hanya untuk fitur jadwal sholat/kiblat (jika tidak dipakai di wrapper native, bisa dilepas agar review lebih cepat).
  - `RECORD_AUDIO` (WebView mic): Latihan dan setoran bacaan Al-Qur'an.

---

## 6. Status AAB dan prasyarat rilis
- **AAB lokal tersedia:** `docs/play-store/cahaya-tahfidz-release.aab` — package `id.sch.brightacademy.cahayatahfidz`, versionName `1.0.6`, versionCode `7`. Bundle ter-validate dengan `bundletool` dan memiliki tanda tangan sertifikat Bright Academy.
- **Belum dipastikan siap diunggah:** cocokkan fingerprint sertifikat AAB dengan upload key yang terdaftar di Play Console. Keystore/kredensial rilis tidak tersedia di environment build saat pemeriksaan, jadi AAB baru jangan dibangun sebelum kredensial yang benar disediakan.
- **APK uji perangkat berbeda dari AAB:** APK yang dipasang di Vivo ditandatangani debug untuk pengujian lokal; jangan unggah APK tersebut sebagai rilis.
- **Console:** perlu login ulang ke `https://play.google.com/console` untuk menerapkan perubahan keterangan sebagai draft. Jangan tekan `Send for review`.
