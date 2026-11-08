# Audit Tilawah Coach — 26 Oktober 2026

## Release yang diaudit

- Worker production: `cahayatahfidz`
- Version ID: `7a01288e-0b9b-4fee-802d-2534c3893a3e`
- Asset aktif: `index-Sw6ys5tN.js`, `index-D33BFr5V.css`
- R2: `AUDIO_BUCKET` → `bucket-cahayatahfidz`
- Database: health production `ok`

## P0 — status implementasi

P0 sudah diimplementasikan pada source dan regression test:

- tracking lokal dan recovery search;
- sliding context fisik maksimal 8 detik;
- candidate search berbasis indeks kata Quran dan fallback halaman;
- diagnosis kata `matched`, `substitution`, `missing`, `extra`, dan `repeated`;
- highlight ayat dilewati amber dan ayat berbeda merah;
- alignment confidence dipisahkan dari `asrConfidence` dan metadata kualitas ASR;
- transcript test untuk bacaan benar, substitusi, pengulangan, ayat terlewat, mundur,
  waqaf, transcript pendek, dan transcript kosong.

P0 belum bisa disebut tervalidasi penuh secara produksi karena belum ada sesi audio
authenticated Free/PRO dengan rekaman nyata. Regression test masih menggunakan data
teks dan mock transport, bukan bukti akurasi Qur'an pada suara manusia.

## P1 — status implementasi

P1 sudah dirilis:

- WebSocket `/api/tilawah/sessions/:id/realtime`;
- auth frame pertama dengan token Clerk, bukan query string;
- ordered sequence dan `sequence_ack`;
- reconnect dengan replay dari chunk committed di Neon;
- `position_sync` setelah fallback HTTP;
- retry processing terbatas dan fallback aman;
- event `word_update`, `sequence_alert`, `position_recovered`,
  `processing_lag`, dan `session_state`;
- flush sebelum finalisasi.
- audio live client sekarang dikirim sebagai binary frame `tilawah-binary-v1`:
  4-byte header length, JSON metadata, lalu raw audio bytes; JSON/base64 hanya
  dipertahankan untuk fallback/kompatibilitas.
- parser Worker menerima ArrayBuffer, typed array, cross-realm buffer, dan Blob.
- live context realtime sekarang dipertahankan sementara di gateway dan dikirim
  ke processor internal agar setiap window tidak membaca ulang tiga objek R2;
  job/chunk/session updates penting digabung untuk menekan subrequest Cloudflare.
- batas subrequest kini dikembalikan sebagai error `TILAWAH_SUBREQUEST_LIMIT`
  yang retryable, bukan pesan runtime Cloudflare mentah.
- panel Coach production sekarang memakai bahasa pengguna: status bacaan,
  kecocokan, kualitas audio, ayat yang perlu diperiksa, dan perhatian dipisahkan
  dari detail teknis; `0%` tidak lagi ditampilkan sebagai skor yang menyesatkan
  ketika data belum cukup.
- timestamp ASR yang terbalik atau tidak monoton dinormalisasi sebelum masuk ke
  timeline agar replay tidak menampilkan rentang waktu terbalik.
- legacy browser `SpeechRecognition` sekarang menyimpan transcript final secara
  kumulatif, membatasi satu alternatif, membersihkan timer/lifecycle, dan tidak
  menganggap timer tanpa transcript sebagai setoran berhasil.

Production yang sudah terbukti:

- health/database `200/ok`;
- request non-WebSocket `426`;
- auth WebSocket invalid menghasilkan `session_state/auth_failed`;
- endpoint session tanpa auth `401`;
- AI scoring tetap `503 AI_SCORING_COMING_SOON` dan `not_scored`.

Yang belum terbukti:

- audio window authenticated PRO sungguhan;
- reconnect saat jaringan benar-benar putus;
- replay `word_update` dari sesi aktif;
- latency aktual p50/p95 dan target 1–2 detik;
- finalisasi dan review guru setelah realtime reconnect.

Ditambahkan `npm run test:production:tilawah` untuk membuat sesi PRO sementara,
mengirim binary WAV, memverifikasi `sequence_ack`, menutup koneksi, memverifikasi
`position_recovered`, mengirim sequence berikutnya, lalu membatalkan sesi. Test
ini memakai silence sintetis untuk menguji transport/recovery saja; bukan bukti
akurasi ASR suara manusia. Saat audit ini dijalankan, test berhenti di 401 karena
token PRO lokal tidak cocok dengan production Clerk.

## P2 — yang sudah diperbaiki

### 1. Benchmark Groq audio nyata

Ditambahkan `scripts/benchmarkTilawahAsr.ts` dan command:

```bash
npm run benchmark:asr -- ./tmp/tilawah-audio.json --provider groq --out ./tmp/groq-result.json
```

Benchmark menerima `audioPath`, reference Arab, dan tag kondisi. Output berisi
status provider, WER, exact match, latency p50/p95, dan kualitas ASR. Transkrip
mentah tidak ditulis ke hasil benchmark. Mode `--dry-run` memvalidasi dataset tanpa
memanggil provider.

Benchmark sekarang memakai schema `quran-asr-benchmark-v1` yang mewajibkan
`dataOwner`, `retentionPolicy`, consent terdokumentasi, dan reference yang telah
ditinjau manusia. Output menambahkan CER dan status `not_evaluated` untuk kondisi
tanpa sampel; tidak ada angka nol palsu untuk kondisi yang belum diuji.

### 2. Adapter ASR Quran/GPU

Ditambahkan:

- `src/services/quranAsr.ts`;
- `QURAN_ASR_ENGINE_URL`;
- `QURAN_ASR_ENGINE_TOKEN`;
- `QURAN_ASR_ENGINE_MODEL`;
- `QURAN_ASR_ENGINE_MODE=disabled|prefer|only`;
- reference service `services/quran-asr-gpu/` sekarang berbasis
  `sherpa-onnx` dengan checkpoint pinned `Abdou/quran-asr-small@5d36fbd`;
  service mengembalikan token timestamp dan tidak memalsukan confidence ketika
  metrik CTC seperti no-speech/compression tidak tersedia.
- model manifest dan `docker-compose.yml` menegaskan checkpoint, revision,
  provider CUDA, readiness gate, dan syarat benchmark lokal.

Mode production tetap `disabled` karena benchmark berlabel dan deployment GPU
belum tervalidasi. Checkpoint Quran-specific sudah dipin secara teknis, tetapi
belum dibuktikan pada dataset aplikasi. `prefer` dapat fallback
ke Groq; `only` fail-closed dan tidak boleh diaktifkan sebelum benchmark lulus.

### 3. Boundary tajwid/makhraj

Tetap terkunci:

- `USTADZ_AI_SCORING_ENABLED = false`;
- `PHONETIC_SCORING_VALIDATED = false`;
- `/api/ai-correction` → `503`, `AI_SCORING_COMING_SOON`;
- tajwid dan makhraj tetap `not_scored`;
- tidak ada reward/mastery resmi dari ASR/alignment observasi.

## P2 — yang masih belum matang

1. Belum ada dataset rekaman Qur'an berizin yang dikirim ke benchmark; repository
   hanya berisi manifest contoh tanpa audio.
2. Belum ada angka WER/latency nyata untuk suara anak, aksen, noise, tempo lambat,
   waqaf panjang, pengulangan, dan network retry.
3. Reference GPU service belum dideploy ke host GPU eksternal. Kode dan image
   build sudah siap serta checkpoint sudah dipin, tetapi workspace ini tidak
   memiliki GPU host, registry, endpoint, atau credential deployment.
4. Jalur default production masih Groq Whisper general-purpose karena mode
   Quran-specific sengaja tetap `disabled`; word alignment Quran-aware belum
   boleh dianggap akurasi terverifikasi sebelum benchmark lokal.
5. Belum ada label guru untuk false positive/false negative dan threshold abstention.
6. Tajwid/makhraj belum memiliki model fonetik dan validasi guru.
7. Authenticated audio E2E masih tertahan token Clerk lokal:
   `CLERK_TEST_BEARER_TOKEN_FREE` bukan JWT dan `CLERK_TEST_BEARER_TOKEN_PRO`
   expired. Karena itu P0/P1 belum memperoleh bukti audio production lengkap.
   `SMOKE_STRICT_AUTH=true` sekarang tersedia agar CI/audit gagal keras ketika
   token invalid/expired, bukan hanya melewati test.

## Kesimpulan release

- P0: implementasi kode lengkap, bukti production authenticated belum lengkap.
- P1: gateway realtime dan recovery sudah dirilis, tetapi latency/reconnect audio
  nyata belum tervalidasi.
- P2: fondasi benchmark dan adapter GPU sudah tersedia, tetapi akurasi model belum
  dapat dinyatakan matang tanpa dataset dan review guru. Checkpoint Quran-specific
  sudah diadopsi secara teknis, tetapi belum tervalidasi pada data aplikasi dan
  belum diaktifkan di production.
- AI Koreksi Tahfiz, reward berbasis AI, mastery berbasis AI, tajwid, dan makhraj
  tetap dikunci.

Release belum boleh disebut setara Tarteel atau membuka AI scoring. Gate berikutnya
adalah dataset berizin → benchmark Groq/GPU → authenticated E2E Free/PRO → review
guru → evaluasi threshold. Baru setelah seluruh bukti itu lulus, perubahan model atau
scoring dapat dipertimbangkan.

