# Data & Field Pendaftaran Google Play Console — Cahaya Tahfidz

Semua aset grafis, screenshot, dan isian form Google Play Console telah disiapkan di folder `docs/play-store/`.

---

## 1. Informasi Dasar Aplikasi (App Details)
- **App name (Nama Aplikasi, maks. 30 karakter):** `Cahaya Tahfidz`
- **Default language (Bahasa Utama):** `Indonesian (id-ID)`
- **App or game:** `App`
- **Free or paid:** `Free` (dengan opsi fitur PRO / pembelian dalam aplikasi)

---

## 2. Store Listing (Tampilan Google Play Store)
- **App name:** `Cahaya Tahfidz`
- **Short description (Deskripsi Singkat, maks. 80 karakter):**
  `Belajar Iqra, Tajwid, dan Hafalan Al-Qur'an Anak dengan Latihan & Game Edukatif` *(79 karakter)*
- **Full description (Deskripsi Lengkap, maks. 4000 karakter):**
```text
Cahaya Tahfidz adalah aplikasi pendamping belajar dan menghafal Al-Qur'an interaktif untuk anak, santri, dan keluarga. Dirancang dengan antarmuka ramah anak, metode bertahap, serta dukungan pengingat murojaah harian.

FITUR UTAMA CAHAYA TAHFIDZ:
1. Metode Tahfiz 3 Langkah (Dengar, Latihan, Hafalan)
   - Dengar: Menyimak bacaan tartil per ayat dengan tampilan teks Arab yang jelas.
   - Latihan (Ziadah & Murojaah): Pengulangan bertahap, bantu ingat ayat, dan evaluasi kelancaran.
   - Hafalan Mandiri: Uji hafalan dan simpan capaian setoran santri.

2. Modul Al-Qur'an Lengkap
   - Belajar Iqra interaktif dari dasar hingga lancar membaca.
   - Panduan Tajwid praktis untuk memperbaiki makhraj dan hukum bacaan.
   - Bahasa Qur'an, Tafsir ringkas, dan Asbab Nuzul untuk memahami makna ayat.

3. Pembiasaan Ibadah & Adab Harian
   - Pengingat jadwal murojaah, doa harian anak, tasbih digital, dan checklist adab Islami.

4. Dunia Game Edukatif & Sahabat Belajar
   - Arena kuis, tebak ayat, peringkat santri, dan kebun belajar interaktif untuk menjaga semangat anak.

5. Dasbor Orang Tua / Wali
   - Pantau progres hafalan anak, atur izin rekaman suara keluarga, kelola multi-profil santri, serta sinkronisasi lintas perangkat menggunakan akun Google.

Aman untuk keluarga, bebas iklan pihak ketiga, dan mendukung belajar Al-Qur'an di rumah maupun lembaga tahfidz.
```

- **App category (Kategori):** `Education`
- **Tags (Tag):** `Education`, `Quran`, `Islam`, `Kids Learning`

---

## 3. Aset Grafis & Screenshot (Sudah Tersedia)
- **App icon (512 × 512 px PNG):** `docs/play-store/app-icon-512x512.png`
- **Feature graphic (1024 × 500 px PNG):** `docs/play-store/feature-graphic-1024x500.png`
- **Phone screenshots (1080 × 1920 px PNG, min. 2, tersedia 6):**
  1. `docs/play-store/screenshots/screenshot-1-beranda.png`
  2. `docs/play-store/screenshots/screenshot-2-tahfiz.png`
  3. `docs/play-store/screenshots/screenshot-3-alquran.png`
  4. `docs/play-store/screenshots/screenshot-4-ibadah.png`
  5. `docs/play-store/screenshots/screenshot-5-game.png`
  6. `docs/play-store/screenshots/screenshot-6-akun.png`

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

## 6. Yang Masih Perlu Disiapkan untuk Upload Rilis (.aab)
1. **Release Keystore (`.jks`)** + **Android App Bundle (`.aab`)** — Google Play Console mewajibkan format `.aab` (bukan `.apk` debug) yang ditandatangani dengan release keystore, serta **Package Name final** (disarankan `id.sch.brightacademy.cahayatahfidz` atau `com.cahayatahfidz.app` — hindari `.audit.gpu` untuk rilis publik).
2. **Chrome Remote Debugging + Login Google Play Console** agar pengisian form di `https://play.google.com/console` dapat dijalankan langsung via browser.
