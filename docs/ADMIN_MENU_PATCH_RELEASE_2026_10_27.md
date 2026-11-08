# Patch menu admin production — 27 Oktober 2026

## Yang diperbaiki

- **Pembayaran:** endpoint admin tidak lagi dapat menetapkan `paid`; hanya webhook provider terverifikasi yang melunasi pembayaran. Tombol “Verifikasi 1-Klik” di daftar/detail transaksi dihapus. Hibah akses PRO admin tidak lagi membuat baris `payments` berstatus lunas; pembuatan subscription, perubahan tier, dan audit berada dalam satu pernyataan SQL. Role finance tidak dapat memakai endpoint hibah akses.
- **Peringatan transaksi:** widget cek RRN dan tabel mutasi bank yang tidak punya sumber data dihapus. Istilah “transfer palsu”, “AI visual”, dan “mutasi riil” diganti dengan peringatan pola dari data aplikasi. Status arsip alert IP kini dibaca dari `admin_alert_states`.
- **Keamanan:** angka `2026` tidak lagi ditampilkan sebagai PIN pengguna. Opsi wajib ganti password yang tidak diimplementasikan dihapus; alasan reset kini diteruskan dan dicatat di audit. Form menunjukkan minimal delapan karakter sesuai validasi server.
- **Broadcast:** aksi “push ulang” yang hanya membuat notifikasi di browser admin dihapus. Pengumuman dan penyemangat baru disimpan dengan `is_push_notification=false`, dan UI menyebut bahwa Web Push belum tersedia.
- **Subscription, audit, laporan:** filter bulanan/tahunan memakai kode paket server; filter log memakai nama aksi server. Ringkasan laporan tidak menghitung hibah admin lama sebagai penerimaan uang, kartu state hafalan dan ujian mengikuti data yang benar, dan ringkasan transaksi diisi saat panel admin memuat data.
- **Afiliasi:** tombol penyunting tautan lokal yang tidak tersimpan di server disembunyikan; tautan mengikuti kode referral server.
- **Pembayaran lama:** baris hibah admin lama ditandai sebagai hibah, tidak diberi tombol cetak kwitansi, dan filter “keaslian struk” yang tidak punya sumber analisis dihapus.
- **Refresh dashboard:** permintaan data admin kini ditangani secara independen; bila satu sumber gagal, sumber lain tetap diperbarui dan UI memberi tahu jumlah sumber yang gagal.

## Bukti

- `npm run lint`, `npm run build`, `git diff --check`, `verifyAdminNavigation.ts`, dan `verifyAdminAccessPolicy.ts` lulus.
- Worker asli diuji dengan sesi sementara Clerk CLI pada cabang Neon schema-only. Uji mencakup role, harga, pencabutan, webhook, penolakan `paid` manual, hibah PRO tanpa pembayaran palsu, alert, laporan, dan broadcast tanpa klaim push. Cabang uji dihapus.
- Worker production versi akhir `cf8a3928-49d8-416d-884e-2fb0167dcb91`; asset utama `index-zPhf-zf8.js`. `/api/health` merespons `200`, database `ok`. Entitlement, `/api/admin/me`, 14 endpoint baca admin, dan katalog harga merespons `200` melalui Clerk CLI. Empat permintaan validasi yang semestinya ditolak, termasuk `POST .../payments/.../verify` dengan `paid` (`409`), ditolak dan entitlement akun tetap PRO.

## Yang masih belum selesai

- Tidak ada integrasi mutasi bank, pemeriksaan visual struk, atau distribusi Web Push; UI kini menyatakannya dengan jujur.
- Pencarian/daftar admin masih terbatasi `limit` backend (pengguna/subscription/audit 500, pembayaran 100) dan belum memiliki pagination server.
- Editor tautan affiliate belum diganti dengan pengaturan slug yang tersimpan di server.
- Penanda waktu per sumber data admin belum tersedia; bila satu sumber gagal, data lamanya tetap tampil dengan pesan jumlah sumber yang gagal.
- Uji klik langsung semua tombol di browser production, E2E per role, penyelesaian transaksi Midtrans nyata, dan Web Push ke perangkat penerima belum dilakukan dalam rilis ini.

Workspace memiliki banyak perubahan terdahulu yang belum di-commit; deploy memublikasikan build dari isi workspace saat ini. Laporan ini tidak mengklaim regresi menyeluruh seluruh aplikasi telah diuji.
