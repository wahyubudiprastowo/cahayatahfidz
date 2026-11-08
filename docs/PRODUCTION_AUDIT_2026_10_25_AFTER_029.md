# Audit production — 25 Oktober 2026, P0 + P1 realtime release gate

## Release yang diverifikasi

- Worker: `cahayatahfidz`
- Version ID terakhir: `65080c19-affb-45ca-a39a-4926eb737235`
- R2 binding: `AUDIO_BUCKET` → `bucket-cahayatahfidz`
- Database migration: `029_tilawah_chunk_idempotency_queue.sql` berhasil diterapkan ke Neon.
- Asset aktif: `index-BSEmEjJg.js` dan `index-D33BFr5V.css`.

## Lulus

- `/api/health` production → `200`, database `ok`.
- Smoke unauthenticated production lulus: route terlindungi menolak tanpa Clerk, signature webhook palsu ditolak.
- AI scoring tetap tertutup secara sengaja: `503`, `AI_SCORING_COMING_SOON`, `scoreStatus: not_scored`.
- Lint, build, pricing, ASR transport/alignment regression, dan scoring regression lulus.
- Chunk Tilawah sekarang memiliki content fingerprint dan klaim lease atomik sebelum ASR.
- Retry chunk yang sama tidak mengulang ASR jika sudah `observed`, `reviewed`, atau `finalized`.
- Audio R2 ditulis setelah chunk berhasil diklaim; overwrite hanya terjadi pada object key dan fingerprint yang sama.
- Lease stale direkonsiliasi oleh cron 15 menit sehingga worker yang mati tidak mengunci chunk selamanya.
- Job `failed` dengan audio R2 sekarang dicoba ulang oleh cron maksimal 3 kali dengan backoff 15 menit; retry membaca object yang sama dan tidak membuat job baru.
- State review dipisahkan: `uploaded` → `queued`/`processing` → `observed` → `reviewed`/`finalized`; hasil observasi tidak membuat reward/mastery.
- Chunk tanpa transkrip ASR tidak lagi menyimpan alignment confidence `0`; chunk tersebut tetap observasi/gagal dan tidak dapat difinalisasi sebagai selaras.
- Jalur Setoran Hafalan PRO sekarang membuat sesi Tilawah Coach terpisah dari gate AI scoring, mengunggah satu blob rekaman utuh setelah Stop, dan memakai `Idempotency-Key` untuk chunk `0`.
- Setoran Hafalan PRO menampilkan status observed/ready-for-review, transkrip, kecocokan ayat, confidence, event alignment, kata yang perlu diperiksa, dan timestamp kata.
- Finalisasi setoran Hafalan hanya menandai sesi siap review guru; tidak ada `ayah_completed`, reward, atau mastery dari observasi client.
- Live marker Tilawah Coach sekarang tidak lagi memakai `SpeechRecognition` browser. Recorder membuat jendela PCM WAV mandiri sekitar 2 detik dan mengirimkannya berurutan ke ASR/alignment server; hasil marker server memperbarui transcript, event, confidence, dan highlight kata.
- Setoran Hafalan PRO memakai jalur PCM live yang sama; bila browser tidak menyediakan audio graph atau seluruh window gagal, blob rekaman utuh tetap dipakai sebagai fallback analisis.
- Lifecycle session diperketat: navigasi/switch ayat saat merekam dikunci, session dibatalkan saat permission/recorder/cancel/unmount gagal, dan token session dipertahankan untuk cleanup.
- Retry cron sekarang menerapkan page mismatch dan menulis sequence observation dengan source `server_alignment_retry` agar hasil retry konsisten dengan request normal.
- Upload live/fallback sekarang mencoba ulang maksimal tiga kali untuk error jaringan/5xx/429 dengan idempotency key yang sama; retry aman jika respons pertama hilang setelah server menyimpan chunk.
- Finalisasi sekarang menolak sesi tanpa chunk, chunk yang masih `uploaded/queued/processing`, atau chunk `failed`; sesi harus benar-benar siap sebelum masuk `ready_for_review`.
- Endpoint review resmi sekarang hanya menerima guru/admin yang ditugaskan, sesi completed yang `ready_for_review`/`rejected`, dan seluruh chunk sudah selesai; pemilik sesi tidak dapat mengesahkan rekamannya sendiri.
- Audit Neon pascadeploy: 8 sesi, 1 chunk, 1 job; 0 job failed, 0 processing, 0 active session, 0 mismatch lease/status.
- Runtime production pascadeploy sebelum release diagnosis kata: health `200`, database `ok`, asset lama `index-5cOK06TQ.js`, AI gate tetap `503 AI_SCORING_COMING_SOON`, review endpoint tanpa auth `401`.
- Sliding context point 1 aktif: setiap PCM live window tetap dikirim sekitar 2 detik, Worker mengambil maksimal tiga window live sebelumnya dari R2, menggabungkannya menjadi konteks maksimal 8 detik, lalu mengirimkannya ke ASR.
- Timestamp ASR sekarang dikonversi ke waktu absolut sesi; `lastProcessedAudioMs` disimpan di `tilawah_sessions.metadata.tilawahAudioContext`, sehingga kata lama tidak dianalisis ulang pada window berikutnya.
- Metadata observasi menyimpan `audioWindowStartMs`, `audioWindowEndMs`, `contextChunkCount`, `contextDurationMs`, dan apakah hasil incremental berbasis timestamp tersedia.
- Retry job server menggunakan sliding context yang sama; merge WAV hanya dilakukan untuk PCM mono/16-bit yang formatnya kompatibel, dan fallback aman ke chunk tunggal bila konteks tidak dapat digabung.
- Unit regression untuk merge WAV dan pemilihan kata incremental lulus; production runtime pascadeploy tetap health `200`, chunk tanpa auth `401`, dan AI gate `503`.
- Point 2 aktif: alignment sekarang memiliki mode `tracking` lokal dan mode `search` recovery setelah tiga low-confidence berturut-turut.
- Search recovery mengevaluasi kandidat segment ayat, menjaga posisi global, dan mengembalikan `skip_ayah`, `backward_reading`, `wrong_ayah`, atau `word_mismatch` bila buktinya cukup.
- UI Coach menampilkan mode `tracking lokal` atau `recovery search` serta jumlah ayat yang terdeteksi dilewati.
- Point 3 aktif: setiap hasil alignment server menyimpan `wordDiagnostics` per operasi kata: `matched`, `missing`, `extra`, `repeated`, atau `substitution`, lengkap dengan kata target, kata yang terdengar, ayat, indeks global, dan similarity tekstual.
- Diagnosis kata ikut dipersist ke `alignment_state`, dikembalikan oleh endpoint chunk yang sama termasuk retry, dan ditampilkan di Tilawah Coach serta Setoran Hafalan PRO sebagai bukti observasi teks; diagnosis ini tidak menjadi skor tajwid, makhraj, reward, atau mastery.
- Regresi lokal untuk bacaan tepat, pengulangan, substitusi, sliding context, ASR quality, scoring boundary, pricing, lint, dan build lulus.
- Runtime production setelah release diagnosis kata: health `200`, database `ok`, asset `index-BLaRjA_r.js`, AI gate tetap `503 AI_SCORING_COMING_SOON`, dan endpoint sesi tanpa auth tetap `401`.
- Search recovery sekarang memakai inverted index token Quran untuk kandidat exact-token, lalu fallback ke kandidat ayah/halaman bila ASR tidak memiliki token kanonik; strategi dikembalikan sebagai `quran_indexed` atau `page_fallback` agar dapat diaudit.
- Alignment sekarang mengembalikan daftar `skippedAyahs`, bukan hanya jumlahnya. Daftar tersebut dipersist pada `alignment_state` dan frontend menggabungkan lintas chunk untuk memberi highlight amber pada seluruh ayat yang dilewati.
- Diagnosis kata digabung lintas chunk, menampilkan ringkasan benar/hilang/tambahan/pengulangan/substitusi serta highlight kata kanonik yang punya bukti alignment.
- Runtime production setelah release Quran-aware recovery: health `200`, database `ok`, asset `index-B0uLRVK-.js`, AI gate tetap `503 AI_SCORING_COMING_SOON`, dan endpoint sesi tanpa auth tetap `401`.
- P0 wrong-ayah sekarang mengembalikan `wrongAyahs` dan UI memberi highlight merah pada ayat yang terbaca tetapi berbeda dari target; skipped ayah tetap highlight amber.
- ASR dan alignment confidence dipisahkan: alignment memiliki `confidence`, sedangkan ASR memiliki `asrConfidence` eksplisit `null` bila provider tidak mengeluarkan confidence terkalibrasi, plus `asrQuality` berisi no-speech probability, average log probability, compression ratio, dan jumlah segment.
- Test transcript P0 sekarang mencakup bacaan benar, satu kata salah, pengulangan, loncat ayat, membaca mundur, waqaf satu-window, transcript terlalu pendek, dan transcript kosong.
- Runtime production setelah P0 release gate: health `200`, database `ok`, asset `index-BpslrARZ.js`, AI gate tetap `503 AI_SCORING_COMING_SOON`, dan endpoint sesi tanpa auth tetap `401`.
- Sliding context sekarang membatasi audio PCM hasil merge secara fisik ke maksimal 8 detik terakhir, bukan hanya membatasi angka metadata; `audioWindowStartMs` dihitung ulang dari durasi audio aktual.
- Runtime production setelah bounded sliding-context patch: health `200`, database `ok`, AI gate tetap `503 AI_SCORING_COMING_SOON`, dan endpoint sesi tanpa auth tetap `401`; R2 binding tetap tersedia saat deploy.
- P1 WebSocket gateway aktif di `/api/tilawah/sessions/:id/realtime`; frame pertama wajib `auth` dengan token Clerk melalui koneksi terenkripsi, bukan query string.
- P1 memiliki sequence berurutan dan `sequence_ack`; server membaca sequence terakhir dari Neon saat reconnect, replay chunk yang tertinggal, dan memakai idempotency HTTP yang sama sebagai fallback.
- Event realtime tersedia: `word_update`, `sequence_alert`, `position_recovered`, `processing_lag`, dan `session_state`; `word_update` dikirim sebelum `sequence_ack` agar hasil tidak hilang saat stop.
- Client realtime mempunyai reconnect/backoff, pending-window queue, external acknowledgement saat fallback HTTP berhasil, flush sebelum finalisasi, dan close setelah pending event selesai.
- Sequence server sekarang hanya maju pada chunk yang benar-benar `observed/reviewed/finalized`; chunk `failed/processing` tidak dapat melompati gap.
- Fallback HTTP mengirim `position_sync` ke socket yang masih hidup; kegagalan ASR memiliki retry terbatas, lalu promise ditolak agar uploader HTTP mengambil alih tanpa menggantung sesi.
- Handshake production lulus: WebSocket dengan auth invalid menerima `session_state/auth_failed`; request non-WebSocket ke gateway menerima `426`; health, AI gate, unauthenticated boundary, smoke, lint, build, dan regression tests tetap lulus.

## Belum dapat dinyatakan lulus

1. Authenticated E2E Free/PRO belum dijalankan. Pada `.env` yang sedang dipakai smoke, `CLERK_TEST_BEARER_TOKEN_FREE` bukan JWT lengkap, sedangkan `CLERK_TEST_BEARER_TOKEN_PRO` masih terbaca expired pada 2024-11-08; smoke sekarang melewati token yang tidak dapat dibaca dan tetap melaporkan hasil unauthenticated. Tidak ada secret yang ditulis ke log.
2. Pembuatan sesi, upload R2, ASR Groq nyata, finalisasi sesi, review guru, sliding context, search recovery, diagnosis kata lintas chunk, dan highlight skipped/wrong ayah belum diverifikasi dengan akun production nyata dalam release ini karena token Free/PRO belum tersedia sebagai session JWT production yang valid.
3. Queue saat ini adalah durable job ledger berbasis Neon dengan lease/reclaim dan retry cron. Worker masih memproses chunk normal secara synchronous pada request; belum menjadi consumer asynchronous Cloudflare Queue untuk semua upload baru.
4. Search engine sudah Quran-aware pada level indeks kanonik dan alignment, tetapi masih text-based. Belum ada model neural Quran-specific terlatih yang terpasang.
5. Sliding context sudah aktif, tetapi live marker masih memakai ASR/alignment server berbasis jendela PCM HTTP berurutan. Ini belum WebSocket/true duplex streaming dan latency tetap bergantung pada durasi window, jaringan, dan waktu respons Groq.
6. `MediaRecorder` tetap dipakai untuk rekaman final; marker live memakai PCM WAV terpisah agar setiap window mandiri dan dapat didekode ASR. Kompatibilitas ScriptProcessor/audio graph belum dibenchmark pada setiap browser/device.
7. Belum ada dataset rekaman berizin dan benchmark nyata untuk suara anak, noise, aksen, tempo lambat, waqaf panjang, pengulangan, dan kata tertukar.
8. Tajwid dan makhraj tetap `not_scored`; engine fonetik belum tervalidasi/licensed/diaktifkan.
9. Confidence belum terkalibrasi per suara berdasarkan label guru; angka yang tampil tetap observasi text-alignment/ASR.
10. AI Koreksi Tahfiz dan reward/mastery berbasis AI tetap belum dibuka.
11. WebSocket realtime belum dapat diuji dengan audio production nyata dan session Clerk valid; yang sudah diverifikasi adalah handshake, auth rejection, sequence recovery code path, protokol statis, fallback, dan boundary tanpa auth.
12. Smoke authenticated belum dapat dijalankan karena token Free/PRO lokal belum valid; data produksi saat audit tidak menunjukkan session aktif, job gagal, atau chunk processing tertinggal.

## Gate berikutnya

- Pastikan `.env` yang dipakai command berisi session JWT baru dari instance production, lalu jalankan authenticated smoke Free dan PRO. Konfigurasi Clerk/API key saja tidak menggantikan session JWT user.
- Setelah token valid tersedia, jalankan satu sesi PRO dengan jaringan diputus sementara untuk memverifikasi reconnect, replay `word_update`, sequence ack, fallback `position_sync`, latency aktual, finalisasi, dan review guru.
- Jangan lanjut ke P2 sebelum latency realtime dan reconnect diverifikasi menggunakan rekaman nyata.
- Jalankan satu sesi PRO dari menu Hafalan Setoran dengan rekaman berizin, verifikasi R2, ASR, retry duplicate, finalisasi `ready_for_review`, review guru, dan bukti reward/mastery hanya setelah review approved.
- Tambahkan consumer asynchronous yang membaca job durable sebelum mengklaim queue selesai.
- Kumpulkan benchmark berizin dan hasil review guru sebelum mempertimbangkan pembukaan AI scoring.

## Audit Clerk lanjutan

- Smoke terbaru membaca variabel khusus `CLERK_TEST_BEARER_TOKEN_FREE` dan `CLERK_TEST_BEARER_TOKEN_PRO`; variabel generik `CLERK_TEST_BEARER_TOKEN` tidak dipakai sebagai fallback jika salah satu variabel khusus sudah terisi.
- Nilai `CLERK_TEST_BEARER_TOKEN_FREE` yang terbaca saat audit masih bukan JWT lengkap, sedangkan `CLERK_TEST_BEARER_TOKEN_PRO` yang terbaca masih expired pada 2024-11-08. Nilai token tidak dicatat dalam audit.
- Clerk production Cahaya Tahfidz yang terhubung ke `pk_live_*`, secret lokal, dan domain production adalah `ins_3KxaXOU5h3ZxjJBrgo1xmInHmB4`.
- Karena dua token khusus tidak lolos pemeriksaan lokal, `/api/me` authenticated belum dipanggil; smoke hanya membuktikan boundary unauthenticated `401`.
- Clerk production memiliki 8 user; database Neon juga memiliki 8 user yang seluruhnya memiliki `clerk_user_id`.
- Distribusi database: 1 Free, 6 PRO user, 1 PRO admin.
- Smoke harness sekarang menerima `CLERK_TEST_BEARER_TOKEN_FREE` dan `CLERK_TEST_BEARER_TOKEN_PRO`, serta memberi diagnosis `kid/iss` ketika token ditolak.

Token untuk E2E harus berupa session JWT dari `accounts.brightacademy.sch.id`/instance production `ins_3Kxa...`. Token development, token instance lain, dan actor/dashboard token tidak dapat dipakai sebagai bearer token Worker production.
