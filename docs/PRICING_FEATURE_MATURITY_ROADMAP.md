# Roadmap Harga, Paket, dan Kematangan Fitur

Dokumen ini menjadi urutan patch yang aman. Setiap patch harus lulus lint, build,
smoke test, dan pemeriksaan regresi sebelum patch berikutnya dimulai.

## Katalog harga aktif

Sumber harga transaksi baru: `src/config/pricing.ts`.

| Paket | Harga | Kuota AI server | Keterangan |
|---|---:|---:|---|
| Free | Rp0 | 1 analisis/hari | Fitur belajar dasar dan observasi lokal |
| PRO 1 bulan | Rp49.000 | 20 analisis/hari | Paket berlangganan |
| PRO 3 bulan | Rp99.000 | 20 analisis/hari | Paket hemat |
| PRO 1 tahun | Rp299.000 | 20 analisis/hari | Paket utama |
| PRO lifetime | Rp1.199.000 | Mengikuti kebijakan kuota aktif | Sekali bayar, bukan unlimited compute |

Harga pada transaksi lama tidak diubah. Nilai historis harus tetap sama untuk
audit dan rekonsiliasi; hanya checkout baru yang memakai katalog aktif.

## Prioritas P0 — integritas dan keamanan nilai

### P0.1 Satu sumber harga

Status: selesai pada patch ini.

- Server dan checkout memakai katalog yang sama.
- Nominal lifetime lama tidak lagi dipakai untuk transaksi baru; transaksi baru memakai katalog server Rp1.199.000.
- Tidak mengubah transaksi historis.

Kriteria selesai:

- harga yang dikirim ke Midtrans berasal dari server;
- UI hanya menampilkan harga katalog;
- tidak ada perbedaan harga antara checkout, admin assignment, dan laporan;
- perubahan harga berikutnya dilakukan melalui satu file/migrasi terkontrol.

### P0.2 Payment entitlement server-authoritative

Status: server-authoritative untuk akun Clerk yang sudah tersinkron; legacy/demo
fallback masih dipertahankan untuk kompatibilitas offline.

- Aktivasi PRO hanya dari webhook Midtrans terverifikasi, voucher valid, atau
  assignment admin ber-role sesuai.
- UI/localStorage tidak boleh mengaktifkan entitlement production.
- Semua status expired, cancelled, failed, dan paid harus berasal dari Neon.
- UI sekarang menyimpan `serverTier` sebagai cache tampilan dan memprioritaskannya
  setelah sinkronisasi `/api/me/entitlements`.
- Riwayat pembayaran lokal tidak lagi otomatis meng-upgrade akun; aktivasi PRO
  menunggu status server/webhook.

Catatan sisa: jalur admin legacy dan akun demo masih dapat memproyeksikan tier
lokal untuk kompatibilitas UI; seluruh endpoint production tetap memvalidasi role
dan tier di server.

### P0.3 Diskon admin dan biaya transaksi

Status diskon admin: selesai pada patch ini.

- Admin atau super admin dapat membuat kode diskon server-side.
- Diskon dapat berlaku untuk semua paket PRO atau satu paket tertentu.
- Persentase dibatasi 1-90%.
- Kode memiliki batas pemakaian dan tanggal kedaluwarsa.
- Checkout mencadangkan kuota; invoice gagal/expired melepaskan cadangan.
- Kuota baru dihitung lunas setelah webhook Midtrans berstatus paid.
- Semua pembuatan kode dicatat dalam audit log.

Status biaya transaksi dan komisi: perlu verifikasi sandbox per channel.

Status: perlu verifikasi sandbox per channel.

- Harga paket, diskon, biaya transaksi, dan komisi affiliate ditampilkan terpisah.
- Biaya transaksi dibebankan kepada pembayar sesuai konfigurasi bisnis.
- Nilai net affiliate dihitung dari pembayaran yang benar-benar settled.
- Tidak ada komisi dari invoice pending, failed, expired, atau dummy.

### P0.4 AI scoring tidak menipu pengguna

Status: selesai untuk jalur observasi aktif; skor fonetik tetap ditunda.

- `text_accuracy`, `fluency`, dan `audio_phonetic` dipisahkan.
- Fuzzy text tidak boleh menghasilkan angka tajwid/makhraj.
- Fallback offline diberi status observasi, bukan nilai resmi.
- Reward/mastery resmi hanya dari event server tervalidasi atau review guru.

## Prioritas P1 — Tilawah Coach yang dapat dijual dengan aman

### P1.1 Live experience

Status: berjalan sebagai panduan, belum setara Tarteel.

- live marker lokal hanya panduan;
- server-side ASR menjadi sumber analisis final;
- tampilkan kata/ayat benar, salah, terlewat, dan urutan salah;
- tombol stop, status mikrofon, retry, dan koneksi harus selalu terlihat.

### P1.2 Finalisasi sesi

Status: fondasi tersedia.

- `observed` berarti hasil mesin sementara;
- `reviewed` berarti hasil ditinjau manusia;
- `finalized` hanya boleh dipakai untuk hasil yang disahkan;
- hasil `not_scored` tidak boleh ditampilkan sebagai skor tajwid/makhraj.

### P1.3 Histori kesalahan

Status: perlu penyempurnaan UI.

- histori per surah dan ayat;
- rekaman/chunk dapat diputar;
- filter salah kata, terlewat, urutan, dan confidence rendah;
- pengguna dapat menandai false positive tanpa mengubah raw event.

### P1.4 Biaya ASR

Status: kuota dasar tersedia; antrean produksi dan batching masih perlu.

- live marker tidak mengirim audio terus-menerus ke server;
- audio final dikirim satu kali atau dalam batch terbatas;
- analisis server asynchronous;
- kuota transparan per akun;
- retry idempotent agar tidak membuat biaya ganda.

## Prioritas P1 — paket dan monetisasi

### P1.5 Free vs PRO

Status: sebagian selesai; UI dan batas profil/kuota sudah diselaraskan, tetapi verifikasi entitlement end-to-end masih perlu.

Free:

- mushaf dan materi dasar;
- live marker lokal;
- analisis server terbatas;
- progres dasar dan satu profil santri.

PRO:

- seluruh materi;
- kuota analisis server lebih besar;
- histori Coach dan analitik;
- audio cloud sesuai batas penyimpanan;
- lebih banyak profil dan game.

Yang tidak boleh diklaim sebagai PRO sebelum engine tersedia:

- skor tajwid otomatis;
- skor makhraj otomatis;
- diagnosis fonetik yang tervalidasi.

### P1.6 Bintang dan token AI

Status: perlu pengujian production.

- setiap pembelian membuat invoice idempotent;
- bintang hanya ditambahkan setelah webhook paid/settled;
- tidak boleh ditambahkan dari callback browser;
- refund/chargeback harus membuat ledger reversal;
- saldo bintang dan token berasal dari ledger server.

## Prioritas P2 — Private Guru

Status: belum menjadi bagian paket aktif.

- subscription Private Guru terpisah dari PRO Mandiri;
- assignment memakai `teacher_child_assignment`;
- setoran Tahfiz dan Tilawah hanya terlihat guru yang ditugaskan;
- guru dapat review, memberi catatan, dan mengesahkan hasil;
- review guru dapat menghasilkan event mastery/reward server-authoritative;
- Google Meet hanya menyimpan jadwal dan URL;
- pengguna dapat memilih mandiri atau menghubungkan guru.

## Prioritas P2 — operasional dan skala

Status: belum matang penuh.

- Cloudflare Queue untuk analisis asynchronous;
- R2 untuk audio PRO dan lifecycle retention;
- Neon untuk semua event, progres, reward, mastery, dan laporan;
- observability untuk latency, error ASR, retry, dan quota;
- rate limiting per user/session/device;
- benchmark suara anak, noise, aksen, tempo lambat, dan waqaf panjang;
- pengujian 100, 1.000, dan 10.000 sesi bersamaan.

## Aturan pengembangan

1. Jangan mengubah alur yang sudah lulus tanpa regression test.
2. Jangan memakai data sintetis pada dashboard production.
3. Jangan mengubah histori pembayaran untuk memperbaiki katalog harga.
4. Jangan memberi skor fonetik sebelum engine audio tervalidasi.
5. Setiap fitur baru harus memiliki sumber data, status lifecycle, dan batas
   kuota yang jelas.
