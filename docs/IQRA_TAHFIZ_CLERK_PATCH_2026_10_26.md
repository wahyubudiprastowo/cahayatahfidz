# Iqra, badge Tahfiz, dan akses Tilawah PRO — 26 Oktober 2026

## Akar masalah

- Panel bawah Iqra memakai susunan tombol yang terlalu rapat di layar sempit. Pilihan Ustadzah dahulu memanggil `/api/tts`, padahal rute itu hanya ada di server lokal, bukan Worker production. Pilihan suara browser juga dapat jatuh ke suara Arab yang tidak sesuai. Pratinjau setelah mengganti pilihan memakai nilai React lama.
- Angka di navigasi Tahfiz berasal dari `needsReview` pada progres ayat lokal. Halaman Tahfiz belum menjelaskan artinya dan belum memberi jalan langsung ke ayat tersebut.
- Label PRO dapat berasal dari cache `localStorage`, sedangkan rekaman Coach memerlukan sesi Clerk aktif. Karena itu label PRO bisa terlihat bersamaan dengan tombol Daftar dan kegagalan membuat sesi.

## Perbaikan lokal

- Panel Iqra memakai tombol Ulangi Bunyi yang jelas, navigasi Sebelumnya/Lanjut dua kolom, tempo yang dapat membungkus, dan tiga pilihan suara yang muat pada lebar 320 px. Pilihan Ustadz/Ustadzah hanya tersedia jika browser melaporkan suara Arab bernama sesuai; pilihan Perangkat jujur menyatakan jenis suara mengikuti perangkat. Pratinjau selalu memakai pilihan baru. Gagal memutar suara menghentikan alur otomatis.
- Badge Tahfiz diberi nama aksesibel dan daftar ayat yang ditandai. Setiap ayat dapat dibuka langsung di Murojaah pada ayat tersebut. Angka ini bukan jumlah rekaman atau skor Coach.
- Akses PRO yang terlihat di UI kini menuntut sesi Clerk dan tier server yang diikat ke ID pengguna Clerk yang sama. Cache PRO tanpa sesi menjadi Tamu. Tilawah menampilkan ajakan masuk ketika sesi tidak ada. Tombol Masuk ditampilkan pada header mobile.

## Verifikasi

- `npm run lint`, `npm run build`, `scripts/verifyIqraVoice.ts`, dan `scripts/verifyAccountAccess.ts`: lulus.
- Browser lokal: lebar 320, 360, 390, 667 landscape, dan 768 px; tidak ada gulir horizontal pada halaman/panel Iqra. Tombol panel bawah dan pemilihan suara dapat diklik.
- Browser dengan dua suara Arab simulasi: Ustadzah memilih `Arabic Female`, Ustadz memilih `Arabic Male`.
- Browser dengan cache PRO lama tetapi tanpa sesi Clerk: tidak menampilkan akses Coach atau label PRO; membuka mushaf tetap tersedia.
- Fixture dua ayat bertanda: badge `2` membuka daftar latihan; pilihan Al-Fatihah ayat 7 dan Al-Kahf ayat 26 membuka Murojaah di ayat masing-masing.
- Production, pemeriksaan baca saja: `/api/health` mengembalikan 200 dan database `ok`; token uji Free dan PRO masing-masing mendapat 200 dari `/api/me/entitlements` dengan tier yang sesuai.

## Batas bukti dan rilis

- Simulasi suara membuktikan pemilihan voice object, bukan kualitas atau gender suara nyata di tiap Android/iPhone. Suara bawaan perangkat bisa berbeda dan label Ustadz/Ustadzah dinonaktifkan bila voice Arab bernama sesuai tidak tersedia.
- Sesi Clerk browser milik pengguna dan rekaman PRO manusia belum diuji dalam browser ini.
- Patch ini belum dideploy. Workspace memuat perubahan besar lain pada Worker, database, dan admin; deploy Worker dari seluruh workspace akan menerbitkan perubahan di luar patch ini. Asset production yang terlihat saat audit: `index-C2dIcZPz.js`.
