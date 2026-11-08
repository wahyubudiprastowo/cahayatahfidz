# Audit dan rilis Iqra + portal admin — 27 Oktober 2026

## Temuan dan perbaikan

- Panel kontrol bawah Iqra sebelumnya belum tersaji di production. Panel sekarang dibatasi lebar desktopnya, tombol navigasi/audio dikelompokkan, dan susunan mobile tetap dua baris agar mudah disentuh.
- Dropdown admin role Finance sebelumnya kosong karena setiap grup hanya muncul bila role dapat membuka tab pertama grup. Opsi sekarang disaring per tab; Finance mendapat Pembayaran, Afiliasi, Audit, dan Laporan.
- Tombol Assign PRO Manual sebelumnya tersembunyi pada layar kecil. Sekarang terlihat untuk role admin/super_admin dan tetap tersembunyi untuk Finance.
- Tombol tutup pada sepuluh lapisan admin diberi nama aksesibel dan area sentuh minimal 44 × 44 px. Form modal yang panjang dibatasi tinggi viewport dan isinya dapat digulir tanpa menghilangkan header.

## Verifikasi

- `npm run lint`, `npm run build`, `git diff --check`, `scripts/verifyAdminNavigation.ts`, `scripts/verifyIqraVoice.ts`, dan `scripts/verifyAccountAccess.ts`: lulus.
- Pratinjau Cloudflare Worker `wrangler deploy --dry-run`: lulus.
- Production Worker versi `a66b5e08-6570-4164-bb34-b43c46c00bfe` aktif; aset utama `index-Bhi0ODWO.js` identik byte dengan build lokal (SHA-256 `fd2bf72dda9a3fa035af716fe78672d80685fd267b0bdcc2dbcb99f820193880`).
- `/api/health`: HTTP 200, database `ok`; akses tanpa autentikasi ke `/api/admin/me`: HTTP 401.
- JWT Free dan PRO yang tersimpan sudah kedaluwarsa, tetapi sesi Clerk masih aktif. Helper `clerkSmokeToken()` berhasil menerbitkan token singkat baru tanpa mencetak atau menyimpannya; `/api/me/entitlements` mengembalikan HTTP 200 dengan tier `free` dan `pro` sesuai akun uji.
- Token akun PRO juga memiliki role admin: `/api/admin/me` mengembalikan HTTP 200 (`admin`), sementara akun Free mengembalikan HTTP 403. Dengan token admin segar, 13 endpoint GET portal admin (identitas, pengguna, pembayaran, peringatan, langganan, statistik dan payout afiliasi, audit, broadcast, laporan, anak, promo, diskon) seluruhnya mengembalikan HTTP 200.
- Browser headless production di lebar 320, 390, 667 landscape, dan 1280 px: panel Iqra terlihat dengan susunan baru; lebar dokumen sama dengan viewport, tanpa gulir horizontal.

## Batas bukti

- Sesi Clerk admin tidak dibuka di browser uji headless; klik per tombol pada portal admin terautentikasi belum diuji secara visual. Pemeriksaan admin saat ini mencakup endpoint GET terautentikasi, penelusuran handler, aturan role, serta uji regresi logika menu. Aksi yang menulis data (misalnya assign PRO, suspend, tolak pembayaran) tidak dipicu dalam smoke test.
- Browser headless tidak menyediakan semua suara Arab perangkat, sehingga UI menonaktifkan pilihan Ustadz/Ustadzah dan memakai pilihan Perangkat. Ketersediaan suara tetap bergantung pada OS/browser pengguna.
- Masih ada sejumlah tombol admin lain di luar modal yang memakai teks dan target kecil; audit seluruh interaksi admin nyata memerlukan sesi admin uji yang valid.
- Rilis menggunakan build workspace saat ini yang juga berisi banyak perubahan sebelumnya yang belum di-commit. Smoke test production di atas belum mencakup seluruh alur aplikasi, sehingga regresi di fitur lain belum dapat dikesampingkan.
