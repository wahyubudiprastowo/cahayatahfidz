# Audit menu dan tombol — 26 Oktober 2026

## Cakupan dan cara uji

- Build lokal: `npm run lint`, `npm run build`, dan `git diff --check` lulus.
- Browser desktop Chrome dalam emulasi mobile: 12 rute utama pada 320 dan 390 px di build lokal, serta 12 rute pada 390 px di production. Semua rute publik termuat tanpa exception JavaScript atau gulir horizontal pada lebar dokumen.
- Klik nyata yang dicoba: navigasi Tahfiz → Dengar, Latihan, Hafalan; Al-Qur'an → Iqra; tab Adab di Ibadah; filter Asbabun Nuzul; pilihan hukum Tajwid; Kalender buka/tutup; menu Orang Tua buka/tutup; Dasbor Wali buka/tutup; pilihan suara Iqra pada build lokal dengan dua suara Arab simulasi; daftar ayat yang perlu diulang; CTA WhatsApp.
- Production `/api/health`: 200, database `ok`. Token uji Free dan PRO masing-masing memperoleh 200 dari `/api/me/entitlements` dengan tier sesuai. Token API tidak membuktikan sesi login browser.
- Semua tombol bersyarat **belum** dapat disertifikasi: tidak ada sesi browser admin/guru/PRO atau perangkat audio fisik dalam audit ini. Pembayaran, tindakan admin, perekaman mikrofon, dan push notification tidak dijalankan hanya untuk audit UI.

## Status per area

| Area | Yang terbukti | Yang belum matang atau belum teruji |
| --- | --- | --- |
| Beranda & navigasi | Rute utama, Kalender buka/tutup, menu Orang Tua buka/tutup | Beberapa target sentuh di Beranda lebih kecil dari 44 px; sejumlah kartu klik memakai `div` tanpa dukungan keyboard. |
| Tahfiz | Dengar, Latihan, Hafalan membuka rute yang tepat. Badge ayat dapat mengarah ke Murojaah pada ayat tujuan di build lokal. | Tombol Kalender/target di kartu Tahfiz 25–28 px; audio dan hasil Hafalan belum diuji pada perangkat manusia. Patch badge belum ada di production. |
| Al-Qur'an/Iqra | Keenam jilid memakai komponen yang sama; panel bawah lokal muat pada 320–390 px; suara simulasi perempuan/laki-laki memilih voice object sesuai. | Production masih menampilkan pemilih suara lama; suara nyata dan kualitas pelafalan di iPhone/Android belum divalidasi. Tab jilid Iqra sekitar 34–35 px. |
| Tilawah Coach | Daftar surah dan mushaf publik termuat; token API Free/PRO valid. | Rekaman PRO, audio streaming, hasil ASR, reconnect, dan akurasi belum dibuktikan dalam sesi browser terautentikasi. Patch status Clerk lokal belum ada di production. |
| Tajwid, Bahasa Qur'an, Tafsir, Asbab | Semua rute termuat. Pilihan Idgham mengubah isi; filter Asbab dapat diklik. | Tombol Tajwid `Dengar` sekitar 25 px, tab 32 px; beberapa kontrol Bahasa Qur'an 35–40 px. Pemutaran audio belum diuji di perangkat nyata. |
| Ibadah & Game | Tab Adab membuka daftar misi; kedua rute termuat. | Tab Ibadah sekitar 28 px dan tombol `Drill` di Game sekitar 23 px; notifikasi, mini-game, dan semua aksi misi belum diuji penuh. |
| Akun & Wali | Dasbor Wali membuka PIN dan tombol tutupnya bekerja; 2FA diarahkan ke profil Clerk pada source. | CTA WhatsApp menjanjikan OTP yang tidak tersedia. PIN hanya kunci tampilan lokal. Tab PRO, histori rekaman, masa langganan, dan 2FA belum diuji dalam browser dengan akun sebenarnya. |
| Admin & Guru | Source memiliki pemeriksaan role server dan tombol tutup modal. | Tanpa sesi role admin/guru, tombol di modal bertingkat belum terbukti dapat diklik; beberapa ikon tutup admin berupa `p-1` tanpa label aksesibel. |
| Langganan & AI | Gate AI scoring tetap tertutup; modal token mengaku “Segera hadir”. | Kartu saldo/token tetap memberi kesan layanan aktif; checkout dan perubahan paket tidak diuji. Jalur top-up lama belum layak diaktifkan. |

## Temuan prioritas

### P0 — production tertinggal dari patch lokal

Production masih memakai `assets/index-C2dIcZPz.js` saat audit. Build lokal terbaru menghasilkan asset lain. Di production, tombol `Ustadz` dan `Ustadzah` di Iqra sama-sama aktif pada browser uji, sedangkan patch lokal membatasi pilihan berdasarkan suara Arab yang tersedia. Perbaikan badge Tahfiz dan batas akun Clerk dari patch lokal juga belum dibuktikan live. Workspace saat ini memuat banyak perubahan Worker/database/admin di luar patch UI, sehingga deploy penuh tidak dapat dianggap sebagai rilis UI saja.

### P1 — label WhatsApp OTP tidak sesuai alur

`AkunHome.tsx` menampilkan tombol **“Daftar via WhatsApp (OTP)”**. Klik membuka `AuthModal` dengan pilihan Google/Email; WhatsApp hanya dikumpulkan sebagai nomor kontak wali dan bukan metode OTP. Ini dapat membuat orang tua mengira mereka akan masuk lewat WhatsApp. Bukti source: `src/components/akun/AkunHome.tsx:316`, `src/components/auth/AuthModal.tsx:32`, `src/components/auth/AuthModal.tsx:73`.

### P1 — aksesibilitas tombol dan kartu

Pada 320–390 px, beberapa kontrol di Beranda, Tahfiz, Iqra, Tajwid, Bahasa Qur'an, Ibadah, dan Game berukuran kurang dari target sentuh 44 px. Beberapa kartu navigasi memakai `<div onClick>` tanpa `tabIndex`/aktivasi keyboard, misalnya `src/components/akun/AkunHome.tsx:353`, `src/components/beranda/BerandaHome.tsx:488`, dan brand di `src/components/common/Header.tsx:105`. Tombol tutup Kalender berukuran 36 px tanpa nama aksesibel (`src/components/calendar/SantriProgressCalendarModal.tsx:870`); beberapa modal Admin memakai ikon X dengan `p-1` (`src/components/admin/AdminDashboard.tsx:4837`). Audit publik tidak membuktikan modal Admin rusak, hanya menunjukkan risiko aksesibilitas dan kebutuhan uji role admin.

### P1 — pesan dan akses fitur berbayar

Token Clerk Free/PRO valid untuk API, tetapi sesi browser yang memperlihatkan PRO tetap harus diuji. Badge PRO dari cache lokal bisa membingungkan bila browser telah keluar; perbaikan lokal sudah membatasi UI pada sesi dan entitlement pengguna yang sama, namun belum dirilis. Kartu “Saldo & Token Koreksi AI Guru” di Akun perlu lebih jelas menyebut AI scoring belum aktif, karena `USTADZ_AI_SCORING_ENABLED=false` dan modal top-up hanya menampilkan “Segera hadir”.

**Gate top-up harus tetap tertutup:** bila flag AI kelak diaktifkan begitu saja, `handleBuyTokens` pada `src/components/subscription/AiTokenTopupModal.tsx:89` menambahkan token lewat `StorageService.addAiTokens` setelah timer, tanpa konfirmasi pembayaran server. Ini jalur lama yang sekarang tidak terjangkau karena gate `false`, tetapi wajib diganti sebelum rilis fitur.

### P2 — performa mobile dan pengujian perangkat

Build lokal masih menghasilkan `index` sekitar 1,139 KB mentah / 308 KB gzip, `quranData` 979 KB / 122 KB gzip, dan chunk Admin 293 KB / 61 KB gzip. Tidak ada pengukuran waktu muat pada jaringan mobile nyata. Kualitas suara Iqra, tombol Stop saat mikrofon aktif, safe area/keyboard fisik, push notification, dan hasil ASR dari bacaan manusia belum teruji dalam audit ini.

## Urutan perbaikan yang disarankan

1. Isolasi dan rilis patch UI/auth yang sudah diuji; verifikasi asset production serta klik Iqra, Tahfiz, dan Tilawah setelah rilis.
2. Ganti label WhatsApp OTP sesuai alur yang benar atau bangun OTP sungguhan.
3. Rapikan target sentuh dan ubah kartu klik menjadi elemen tombol/link yang bisa diakses keyboard.
4. Jalankan E2E browser Free/PRO, wali, guru, admin, dan checkout pada lingkungan yang tepat; rekam hasil tiap tombol bersyarat.
5. Uji audio/mikrofon di perangkat fisik dan ukur waktu muat mobile serta kualitas hasil Coach sebelum menyebutnya matang.
