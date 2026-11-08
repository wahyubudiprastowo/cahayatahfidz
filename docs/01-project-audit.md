# 01 — Project audit

Tanggal audit: 28 Oktober 2026  
Branch kerja: `tarteelimp`  
Production: tidak diubah.

## Ringkasan

Cahaya Tahfidz adalah SPA React/TypeScript/Vite dengan Worker Cloudflare sebagai API, Neon Postgres, Clerk untuk autentikasi, dan R2 untuk audio. Fitur Quran dan Tilawah sudah dipisah cukup baik dari fitur Tahfiz, admin, parent, dan subscription. Worktree memang sudah memiliki banyak perubahan lokal sebelum audit ini; audit tidak melakukan reset, checkout, atau penghapusan perubahan.

## Verified baseline

- `npm run lint`: lulus.
- `npm run build`: lulus. Build memberi warning chunk besar; `quranData` sekitar 122 KB gzip, `AdminDashboard` sekitar 63 KB gzip, dan entry sekitar 313 KB gzip.
- `npm run audit:quran`: lulus structural checks: 114 surah, 6.236 ayat. Script sendiri menyatakan ini bukan sertifikasi penuh terhadap sumber resmi.
- `npm run test:scoring`: lulus; audio kosong/pendek/non-Arabic tetap `not_scored`.
- `npm run test:asr`: lulus untuk alignment/transport sintetis; script menyatakan akurasi audio nyata belum diukur.
- `scripts/verifySurahSelection.ts`: lulus untuk pencarian surah dan scope ayah/full-surah.
- `scripts/verifyIqraVoice.ts`: lulus untuk routing voice Iqra.
- `npm run test:pricing`: lulus untuk katalog dan batas konfigurasi.

## Architecture inventory

| Area | Lokasi utama | Status audit |
|---|---|---|
| Quran content | `src/data/quranData.ts`, `public/data/quran.json`, `src/data/surahsMetadata.ts` | Ada; validasi struktural, bukan sertifikasi editorial penuh |
| Tilawah UI | `src/components/alQuran/TilawahModule.tsx` | Ada; target ayah dan full-surah tersedia di source |
| Alignment | `src/services/tilawahAlignment.ts`, `src/services/recitationAlignment.ts` | Ada; tracking/search text-token, bukan Quran ASR model |
| Audio window | `src/services/audioWindow.ts` | Ada sliding PCM/WAV window dan incremental timestamps |
| Realtime | `src/services/tilawahRealtime.ts`, `worker.ts` | Ada binary frame, ack, sequence, reconnect/recovery |
| Durable processing | `db/029_tilawah_chunk_idempotency_queue.sql`, `worker.ts` | Ada boundary idempotency/queue; beban production belum diukur |
| Review boundary | `db/024–026`, `worker.ts` | Observed/reviewed/finalized dipisah; AI official scoring tetap gate |
| Parent | `src/components/akun/ParentDashboardModal.tsx` | Ada; rekaman keluarga default tanpa review guru |
| Admin | `src/components/admin/AdminDashboard.tsx` | Ada; luas dan masih perlu UI/action E2E matrix |
| Auth | `src/components/auth/*`, Clerk | Ada; authenticated production evidence perlu token/sesi valid |
| Android | Tidak ada project Android native di source yang diaudit | Target Android belum menjadi artefak build tersendiri |

## Poin 1 patch — Quran-specific ASR contract

Adapter `src/services/quranAsr.ts` sekarang menolak respons yang tidak memiliki `modelVersion`, dan bila Worker mengirim `QURAN_ASR_ENGINE_MODEL`, nilainya harus sama persis dengan model yang dikembalikan provider. Ini mencegah endpoint ASR umum salah dilabeli sebagai Quran-specific. Regression `npm run test:asr` mencakup respons valid, respons tanpa timestamp, dan model mismatch.

Service GPU memiliki checkpoint pinned `Abdou/quran-asr-small@5d36fbd`, bearer token, `/health`, `/ready`, dan `/transcribe`. `docker compose config` dapat divalidasi, tetapi service belum dijalankan karena host ini bukan GPU host dan model files belum tersedia secara lokal.

## Critical findings

1. Quran text integrity adalah P0. Structural checks lulus, tetapi provenance dan editorial certification masih perlu bukti sumber per rasm/qira’ah.
2. “Realtime” saat ini berarti transport dan observasi realtime; bukan bukti akurasi ASR Quran-specific.
3. Alignment yang ada aman sebagai observasi karena tidak menulis reward/mastery dan `tajwid/makhraj` tetap `not_scored`.
4. APK Tarteel tidak boleh dipakai sebagai sumber kode/assets. JDK 21 dan `jadx-headless-mcp-0.7.1-all.jar` sudah dipasang serta dikonfigurasi lokal; proses MCP yang sedang berjalan perlu direstart sebelum inspeksi Android aktif.
5. Tidak ada perangkat ADB terhubung, sehingga safe-area, microphone, lifecycle Android, dan latency audio nyata belum dapat diuji.

## Baseline limitations

- Worktree dirty dan berisi perubahan pra-audit; tidak ada klaim bahwa seluruh perubahan itu berasal dari audit ini.
- Tidak ada dataset audio berizin di workspace untuk WER/CER.
- Tidak ada benchmark p50/p95 production pada sesi manusia authenticated.
- Tidak ada deployment pada branch ini.
- Poin 1 belum dapat disebut live sampai endpoint GPU yang dapat dijangkau Worker mengembalikan `/ready` dan satu transkripsi audio berizin berhasil melalui jalur Worker.
