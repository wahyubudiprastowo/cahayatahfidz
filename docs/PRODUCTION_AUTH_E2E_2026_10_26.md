# Authenticated production E2E — 26 Oktober 2026

Skrip smoke kini menerbitkan JWT baru dari sesi Clerk uji yang masih aktif memakai `CLERK_SECRET_KEY`. JWT baru hanya berada di memori proses; `.env` tidak diubah dan token tidak dicetak. Sesi Clerk Free dan PRO diuji terhadap instance production yang sama.

## Lulus

- `SMOKE_STRICT_AUTH=true npm run test:production`: health, database, endpoint tanpa autentikasi, token Free/PRO, tier, child, entitlement, leaderboard, activity, game stats, duel, sequence observation, mastery, dan validasi reward.
- `npm run test:production:tilawah`: sesi PRO, WebSocket biner, urutan dan ack, reconnect serta recovery; audio WAV hening tidak menghasilkan transkrip ASR.
- `npm run test:production:tilawah-review`: Free ditolak membuat sesi PRO; rekaman utuh PRO tersimpan di R2, unggah ulang idempotent, replay, finalisasi, riwayat orang tua, dan review `needs_revision` oleh admin. Pengamatan mesin tidak menghasilkan nilai atau reward. Rekaman dan sesi uji dihapus.
- `npm run test:production:ordinary-pro`: akun Free khusus smoke test dinaikkan menjadi PRO sementara, diuji sebagai role `user` biasa, lalu dikembalikan ke Free. Sesi/objek uji dihapus. PRO biasa tidak bisa memberi review guru (`403`).
- `npm run lint`, `npm run test:asr`, dan `npm run test:scoring` lulus.

## Ditemukan dan diperbaiki

- Klaim chunk sebelumnya dapat meninggalkan job `queued` saat chunk sudah `processing`. Klaim chunk dan job kini satu perintah SQL; diuji pada branch Neon terpisah dan production WebSocket.
- Query finalisasi memiliki parameter ketiga yang tidak digunakan. Neon mengembalikan `500`; parameter dihapus dan alur finalisasi production diuji sampai `ready_for_review`.
- Groq dapat mengarang transkrip dari WAV hening. Gate PCM konservatif menghentikan audio yang hampir nol sebelum ASR. Ini belum menjadi ukuran akurasi audio manusia.

## Batas pembuktian

- Token PRO awal milik akun dengan role `admin`; tes `ordinary-pro` menutup celah representasi role untuk PRO biasa.
- Production belum memiliki akun role `guru` atau penugasan guru. Jalur review admin `needs_revision` dan penolakan review oleh user biasa sudah diuji; review guru yang ditugaskan dan persetujuan nilai resmi belum diuji end to end.
- Audio uji adalah hening sintetis. Akurasi ASR Qur'an pada suara manusia, tajwid, dan makhraj belum tervalidasi.
- Pengujian ini mencakup API dan WebSocket, bukan interaksi mikrofon browser pada perangkat pengguna.
