# Hotfix dashboard dan skor AI — status rilis

## Pembaruan: sudah dirilis ke production

Setelah pengguna meminta melanjutkan update production untuk versi lokal terbaru, rilis penuh workspace berhasil dijalankan dengan `wrangler deploy --config wrangler.jsonc --keep-vars`. Bagian batas deployment di bawah adalah catatan historis sebelum persetujuan lanjutan, bukan status terkini.

- Versi baru: `a7919e28-b433-4b62-bba6-485f687ac8ab`.
- Versi sebelum rilis: `adc486e6-a50a-4946-8c36-92ce5a08ae02`.
- Domain diverifikasi: `https://cahayatahfidz.brightacademy.sch.id`.
- Asset baru: `/assets/index-BzN5Qks4.js`, SHA-256 `34dcc504d6bdb6ca317364bb5efcea22d5bc1c4c3f3a5e975d7503d09b0a4ea4`.
- Byte asset publik identik dengan build lokal.
- `/api/health`: 200, database ok. Endpoint akun tanpa login: 401.
- `/api/ai-correction`: 503, `AI_SCORING_COMING_SOON`, `not_scored` (dinonaktifkan secara sengaja).
- Service worker: `tahfiz-anak-v4-ai-review`; HTML dan SW memakai `no-cache, must-revalidate`. Cache statis versi lama aplikasi dibersihkan saat aktivasi SW; IndexedDB, rekaman, dan localStorage tidak dihapus oleh perubahan cache ini.
- Tidak menjalankan migrasi atau perubahan secret. Preflight read-only pada DATABASE_URL lokal menemukan 36/36 tabel yang diharapkan dan tidak ada kolom tambahan yang hilang menurut pemeriksaan pola migrasi; ini bukan audit schema lengkap atau bukti kesamaan URL dengan secret production. Health production mengonfirmasi koneksi database Worker.
- Lint, test:pricing, test:scoring, test:asr, audit:quran, build, dan dry-run Worker lolos. Peringatan ukuran bundle masih ada.
- Smoke production tanpa login lolos, termasuk penolakan webhook dengan signature tidak valid. Pengujian authenticated dilewati karena tidak menggunakan token akun pengguna.
- Pemeriksaan akun pengguna/PIN/mikrofon dengan sesi login nyata belum dilakukan. Akurasi ASR tidak diklaim tervalidasi.

Snapshot source dan build tanpa `.env`, `.git`, atau node_modules dibuat di `/tmp/cahaya-production-release-FHm2Xj/source-and-build.tar.gz` (sementara, perlu dipindahkan ke penyimpanan rilis permanen). SHA-256: `b30138aab30e5b66fb632b435f715159382d8e7ef5f123f86cb649c9a559a1db`. Snapshot diambil sebelum pembaruan catatan rilis ini. Tidak melakukan commit atau push atas perubahan pengguna.

## Cakupan yang disetujui

- Dashboard orang tua langsung terbuka dari menu, tetap melalui PIN.
- Label jumlah ayat perlu diulang diperjelas; bukan kuota atau skor.
- Penilaian AI yang belum tervalidasi tidak diterbitkan/ditampilkan.
- Tidak membawa perubahan pembayaran, skema database, atau engine ASR baru.

## Pemeriksaan production

- Worker: `cahayatahfidz`.
- Versi aktif yang diperiksa: `adc486e6-a50a-4946-8c36-92ce5a08ae02`.
- Waktu versi: `2026-10-25T00:40:59.849Z`.
- Asset publik: `/assets/index-BmzSad2p.js`.
- Versi memiliki handler fetch dan scheduled serta binding ASSETS dan AUDIO_BUCKET.
- Versi tidak memiliki tag/pesan yang mengidentifikasi commit sumber.
- HEAD lokal: `1c80231`, tanggal 20 Oktober 2026. Konfigurasi HEAD tidak memiliki cron dan R2 yang sudah digunakan production; HEAD tidak aman dianggap baseline rilis.
- Tidak ditemukan tag, stash, atau snapshot release lokal yang memetakan source ke versi production.
- Remote diperiksa dengan `git ls-remote` dan `git fetch origin main` tanpa merge: `origin/main` berada di `318c0e3` (21 Oktober 2026). Konfigurasinya juga belum memiliki cron/R2 production; remote tidak menyediakan baseline rilis 25 Oktober. Branch dan perubahan kerja pengguna tidak diubah.

## Batas deployment

Belum menjalankan upload/deploy/rollback, migrasi, atau perubahan secret. Akses Cloudflare tersedia; penghalangnya adalah baseline source, bukan autentikasi.

Workspace berisi banyak perubahan lain. Deploy seluruh workspace melanggar cakupan hotfix terbatas. Membangun dari HEAD berpotensi menghilangkan fitur production yang belum tercatat di commit. Jangan menambal bundle minified tanpa baseline dan tes perilaku.

Diperlukan source snapshot dari versi aktif (commit atau arsip saat deploy), atau persetujuan terpisah untuk audit dan rilis penuh workspace. Setelah baseline tersedia: terapkan hanya hotfix, lint/build/tes, preview dashboard/PIN/rekaman, deploy, lalu cocokkan hash asset publik dan perilaku skor. Simpan versi aktif di atas sebagai referensi pemulihan.
