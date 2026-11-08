# Audit menu admin — 27 Oktober 2026

## Cakupan dan batas bukti

Audit ini mencocokkan sembilan tab `AdminDashboard` dengan handler UI, endpoint `worker.ts`, dan respons baca production. Sesi production diperoleh melalui Clerk CLI pada akun super admin; tidak ada JWT statis dari `.env` yang digunakan. Uji dilakukan tanpa membuat pembayaran, mengubah akses, mengirim pesan, atau mereset sandi pengguna production.

Hasil: `/api/health` menyatakan database `ok`; `/api/me/entitlements`, `/api/admin/me`, 14 endpoint baca admin (`users`, `payments`, `subscriptions`, `reports`, `audit`, `affiliate/payouts`, `affiliate/stats`, `promo-codes`, `discount-codes`, `alerts`, `children`, `broadcasts`, `daily-encouragements`, `teacher-assignments`), dan `/api/pricing/plans` semuanya HTTP 200. `npm run lint` dan `scripts/verifyAdminNavigation.ts` lulus. HTTP 200 membuktikan endpoint bisa dibaca oleh satu sesi super admin, bukan bahwa tiap tombol, peran lain, data, atau pengiriman eksternal berhasil. Temuan perilaku di bawah adalah hasil inspeksi source saat ini; interaksi browser production per tab belum diuji otomatis.

## Hasil per menu

| Menu | Yang berjalan / sumber data | Temuan yang belum matang | Prioritas |
| --- | --- | --- | --- |
| Pendaftaran & Pengguna | Daftar pengguna dari Neon, role, harga aktif/harga coret, dan cabut PRO memakai endpoint server. Server menegakkan aturan perubahan role dan alasan pencabutan. | Daftar dibatasi 500 pengguna; pencarian role hanya terhadap data yang sudah dimuat, lalu maksimal 100 opsi. Uji klik penuh tiap aksi belum dilakukan pada browser production. | P1 |
| Tracking Pembayaran | Daftar transaksi dan tindakan review/bulk tersedia dari server; transaksi Midtrans punya alur webhook. | `Verifikasi 1-Klik` memanggil endpoint yang dapat mengubah pembayaran mana pun menjadi `paid` lalu mengaktifkan PRO tanpa membatasi provider/status atau membuktikan settlement. Filter struk `valid/asli/mencurigakan` bergantung pada `fraudAnalysis`, tetapi mapper pembayaran server tidak mengisi field itu. | P0 |
| Deteksi Transfer Palsu | Alert heuristik duplikasi invoice, IP, dan RRN/hash tersedia dari server. | `bankMutations` selalu `[]` dan tidak pernah diisi; pengecekan RRN selalu menjawab “tidak ditemukan”, tetapi UI menyebut mutasi riil bank dan AI visual. Belum ada verifikasi transaksi bank/keaslian gambar. Alert IP yang diarsipkan dapat muncul lagi karena status arsip tidak dibaca saat membangun alert tersebut. | P0 |
| Keamanan Akun & Password | Reset password dan suspend memakai endpoint server; riwayat login berasal dari event server. | `toCachedUser` mengosongkan PIN lalu UI menampilkan `2026` sebagai “PIN saat ini” di beberapa tempat. Checkbox “wajib ganti password”, catatan reset, dan teks WhatsApp tidak dipakai oleh handler reset; WhatsApp hanya membuka tautan berisi password baru. Label ini memberi kesan tindakan keamanan yang tidak terjadi. | P0 |
| Subscription Aktif | Daftar subscription aktif dari Neon, dengan pengecekan masa berlaku. | Filter tahunan/bulanan mencari kata `tahun`/`bulan`, sedangkan `plan_key` server adalah `1_year`, `1_month`, dan `3_months`: filter dan kartu ringkasan tidak menghitung benar. Daftar juga dibatasi 500 row terbaru sebelum filter. | P1 |
| Afiliasi Sahabat Syiar | Statistik/payout dari Neon; pencairan manual dan pengiriman Iris punya endpoint. | Editor slug tautan menggunakan `StorageService.updateCustomAffiliateCode` lokal, bukan endpoint mitra server; perubahan tidak menjadi sumber data bersama. Tombol “Tandai dibayar manual” hanya mengubah status, belum membuktikan transfer bank. | P1 |
| Log Audit Admin | Log server tersedia hingga 500 entri. | Opsi filter UI memakai nama lama (`verify_payment`, `change_password`, `suspend_user`, dll.), sedangkan server menulis `payment_verify`, `user_reset_password`, `user_suspend`, dll. Filter itu mengembalikan kosong; metadata aksi tidak disajikan sebagai rincian audit. | P1 |
| Broadcast & Pengumuman | Buat/arsip pengumuman dan kelola kutipan harian tersimpan di server. | `sendAsPush` menyimpan flag broadcast lalu membuat `Notification` hanya di browser admin; “kirim ulang push” juga hanya notifikasi lokal namun menampilkan pesan seolah terkirim ke pengguna. Endpoint penyemangat menulis broadcast, tanpa fan-out Web Push di handler/scheduled Worker yang diaudit. Dua preset video masih memakai URL contoh yang sama. | P0/P1 |
| Laporan Data & Raport Santri | Agregat dan data santri dari Neon; CSV serta detail raport tersedia sebagai aksi UI/API. | Angka PRO laporan memakai `users.tier`, bukan subscription efektif pada saat ini. Tren pendaftaran historis memakai tier pengguna saat ini. “Omset” menjumlah semua pembayaran `paid`, termasuk transaksi admin manual, sehingga tidak setara kas masuk. Kartu “Blok Hafalan Selesai” menjumlah *mastery states* (bukan selesai), sedangkan “Ujian Lulus” dipatok nol meski endpoint santri memiliki `passed_exam_count`. Ringkasan keuangan lokal baru diisi setelah tombol refresh pembayaran ditekan. | P1 |

## Temuan lintas menu yang paling penting

1. **P0 — Pembayaran dan hak PRO.** `worker.ts` pada handler `/api/admin/payments/:id/verify` mengubah status tanpa pembatasan provider dan dapat membuat subscription `admin_verified` untuk invoice yang belum dilunasi. Handler `/api/admin/subscriptions/assign` juga mencatat pembayaran `paid` untuk aktivasi manual tanpa validasi bukti atau transaksi atomik. Perlu pemisahan jelas antara hibah akses dan pembayaran yang benar-benar diterima, validasi provider/status, jejak alasan, dan operasi DB yang konsisten. Jangan menggunakan tombol ini untuk konfirmasi Midtrans tanpa verifikasi settlement.
2. **P0 — Klaim verifikasi struk/bank palsu.** Satu-satunya pencocokan RRN di widget memeriksa state yang tidak pernah diisi. Hasil “tidak ditemukan” bukan bukti struk palsu. Hilangkan klaim mutasi bank/AI visual atau integrasikan sumber bank yang benar, lalu pisahkan status “tidak dapat diverifikasi” dari “terbukti palsu”.
3. **P0 — Informasi keamanan keliru.** Angka `2026` adalah fallback UI, bukan PIN pengguna yang terbaca dari server. Hapus tampilan PIN, dan hubungkan pilihan keamanan reset password ke tindakan server yang benar sebelum menyebutnya aktif.
4. **P0 — Klaim push.** Data broadcast tersimpan, tetapi aksi resend tidak melakukan distribusi ke perangkat penerima. UI harus menyebut “tersimpan sebagai pengumuman” sampai pengiriman Web Push serta metrik penerima/pengiriman terimplementasi.
5. **P1 — Skala dan refresh.** `loadNeonAdminData` memakai satu `Promise.all` untuk 12 permintaan. Satu endpoint gagal membuat seluruh refresh gagal, walau permintaan lain sukses. Tabel users/subscriptions/audit punya limit 500 dan transaksi punya limit terpisah; tidak ada pagination server untuk pencarian menyeluruh.

## Rekomendasi urutan perbaikan

1. Tutup jalur verifikasi pembayaran yang dapat mengaktifkan PRO tanpa settlement; bedakan *grant* admin dari uang diterima, dan uji di cabang database terisolasi.
2. Ubah widget fraud menjadi pemeriksaan heuristik jujur; jangan keluarkan vonis palsu dari daftar mutasi kosong. Perbaiki persistensi status alert IP.
3. Hapus PIN palsu dan opsi reset yang tidak bekerja; perketat alur pemberian password baru.
4. Betulkan klaim push, lalu implementasi fan-out dan bukti delivery bila fitur itu memang dibutuhkan.
5. Betulkan filter subscription, filter audit, editor tautan afiliasi, dan label/angka laporan; tambahkan pagination dan refresh independen.
6. Jalankan E2E per role (super admin, admin, finance, guru), uji dialog/close, dan tulis tes mutasi pada database cabang sebelum deploy perbaikan.

## Referensi kode utama

- `src/components/admin/adminNavigation.ts`: sembilan tab dan visibilitas berdasarkan role.
- `src/components/admin/AdminDashboard.tsx`: pemuatan data (~444), mapper pengguna/pembayaran (~400), verifikasi transaksi (~1046), widget fraud (~1265, ~3440), PIN (~2978, ~3807), filter subscription (~1002), afiliasi (~1302), audit (~4503), laporan (~4650).
- `src/components/admin/BroadcastManagerTab.tsx`: aksi create/resend/penyemangat (~205–300).
- `worker.ts`: daftar dan laporan (~2860–3020), alert (~3174), pembayaran dan bulk (~3263–3340), assign/verify/role/revoke (~3541–3650), scheduled (~4129).
- `scripts/clerkCliProductionSmoke.ts`: uji baca production dengan token sesi sementara Clerk CLI.

Audit ini tidak mengubah data pengguna production. Laporan ini juga bukan bukti bahwa UI yang sedang terpasang di browser identik byte demi byte dengan semua source lokal; pemeriksaan interaksi pada asset production tetap diperlukan untuk menutupnya.
