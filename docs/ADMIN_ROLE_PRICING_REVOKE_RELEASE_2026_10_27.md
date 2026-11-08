# Rilis role, harga paket, dan pencabutan PRO — 27 Oktober 2026

## Perubahan

- Clerk CLI dipakai untuk menemukan sesi admin aktif dan menerbitkan token singkat setiap uji. Tidak ada JWT uji yang dibaca dari `.env` atau disimpan oleh skrip baru.
- Satu-satunya admin aktif production, yang identitasnya cocok dengan akun pemilik di Clerk CLI, dinaikkan menjadi `super_admin` oleh migrasi sekali jalan dan dicatat di audit. Panel Pembagian akses role sekarang memiliki pencarian akun, pilihan role, dan tombol Simpan.
- Admin dapat menetapkan `user`, `affiliate`, `guru`, dan `finance` untuk akun biasa. Hanya super admin dapat mengelola role admin. Akun sendiri serta super admin terakhir dilindungi.
- Harga aktif dan harga coret setiap paket PRO kini dapat diatur di panel admin. Katalog publik dan checkout membaca harga server yang sama. Persentase coret dihitung dari kedua nominal; perubahan harga tidak mengubah invoice lama. Checkout lama yang memegang harga berbeda menerima HTTP 409 dan perlu dimuat ulang.
- Tombol `Set Free` diganti `Cabut PRO`: memerlukan alasan, membatalkan langganan aktif, mengubah tier menjadi Free, dan mencatat audit tanpa menangguhkan akun. Pencabutan ditolak bila masih ada invoice Midtrans pending. Webhook dari invoice yang dibuat sebelum pencabutan tidak dapat menghidupkan PRO kembali; kasusnya tercatat untuk tindak lanjut pembayaran.
- Suspend dan reset password tidak lagi dapat dipakai admin biasa pada akun admin lain; akun sendiri dan super admin aktif terakhir juga dilindungi. Suspend tetap terpisah dari tier PRO/Free.

## Bukti uji

- `npm run lint`, `npm run build`, `git diff --check`, `scripts/verifyAdminAccessPolicy.ts`, `scripts/verifyAdminNavigation.ts`: lulus.
- Migrasi `032_subscription_plan_prices.sql`, `033_bootstrap_sole_super_admin.sql`, dan `034_pro_revocation_boundary.sql` diuji pada cabang Neon schema-only sebelum dipasang di production. Cabang uji kemudian dihapus.
- `scripts/verifyAdminMutationsIsolated.ts` menggunakan token yang diterbitkan Clerk CLI dan Worker asli terhadap cabang Neon terisolasi. Uji perubahan role, harga valid/tidak valid, pencabutan PRO, audit, serta webhook pembayaran lama: lulus. Tidak ada akun production yang diubah untuk uji ini.
- Production Worker versi `acc6440f-37f4-47d1-a6dd-2a6b76e675e5`; `/api/health` 200, database `ok`; `/api/pricing/plans` 200 dengan empat paket; aset `index-DQXOB9We.js` identik dengan build lokal.
- Clerk CLI production: PRO `/api/me/entitlements` 200; `/api/admin/me` 200 `super_admin`; `/api/admin/users` dan `/api/admin/subscriptions` 200. Akun Free dengan sesi Clerk aktif: entitlement 200 `free`, `/api/admin/me` 403.

## Batas verifikasi

- Klik langsung pada formulir admin dalam browser production belum diuji dengan sesi browser admin; uji aksi tulis dilakukan pada Worker asli di cabang database terisolasi. Harga production sengaja tidak diubah untuk pengujian.
- Checkout Midtrans berbayar dan perubahan role/revoke pada akun nyata production tidak dipicu untuk menghindari transaksi atau perubahan akses yang tidak diinginkan.
- Workspace ini juga memuat perubahan lama yang belum di-commit; deployment memublikasikan build workspace saat ini. Regresi menyeluruh seluruh aplikasi tidak dibuktikan oleh smoke test ini.

## Pemeriksaan lanjutan setelah laporan pengguna

- Masalah yang benar-benar ditemukan: tombol `Cabut PRO` pada baris akun super admin sendiri masih dinonaktifkan. Kebijakan dan UI kini mengizinkan super admin mencabut PRO miliknya setelah mengisi alasan, sambil mempertahankan role admin dan status akun aktif.
- Di bawah pilihan kategori admin tersedia tiga jalan pintas yang menggulir ke form role, harga paket/harga coret, dan daftar pengguna. Ini membuat pengaturan yang sebelumnya berada jauh di halaman panjang mudah ditemukan.
- Clerk CLI menerbitkan token baru untuk smoke 13 endpoint GET admin; semuanya HTTP 200. Tidak memakai `CLERK_TEST_BEARER_TOKEN*` dari `.env`.
- Worker asli pada cabang Neon terisolasi berhasil menjalankan perubahan role, harga, pencabutan PRO biasa, pencabutan PRO akun super admin sendiri, dan webhook pembayaran lama. Cabang uji telah dihapus.
- Production Worker versi `15151f4e-0aac-43f5-b8be-686dceaa858f`. Health dan daftar empat harga HTTP 200. Aset utama `index-8NFwvGnC.js` identik dengan build lokal; aset admin production memuat ketiga tombol jalan pintas dan konfirmasi pencabutan akun sendiri.
- Uji validasi endpoint production dengan token baru dari Clerk CLI: perubahan role akun sendiri, harga coret yang lebih rendah dari harga aktif, serta pencabutan tanpa alasan memadai semuanya ditolak HTTP 400. Sesudah uji, akses akun tetap PRO. Uji ini membuktikan route aksi tulis terjangkau tanpa mengubah data production.
- Klik UI dengan sesi browser admin production tetap belum dilakukan; bukti antarmuka berupa inspeksi aset production dan uji handler asli di cabang terisolasi. Harga dan akses akun production tidak diubah untuk uji aksi tulis.
