# Cahaya Tahfiz — Checklist Migrasi sampai Live

Dokumen ini adalah checklist kerja untuk memindahkan aplikasi dari prototype `localStorage` + Express lokal menjadi aplikasi production dengan Cloudflare Pages, Pages Functions/Workers, Neon, Clerk, Resend, R2, dan Durable Objects.

## Status legenda

- [ ] Belum dikerjakan
- [x] Selesai dan diverifikasi
- [~] Sebagian / masih prototype

## Status user dan login saat ini

| Tipe | Cara masuk | Sumber kebenaran | Status |
|---|---|---|---|
| Guest | Tanpa login | Sesi/browser lokal untuk preview | Aktif; endpoint data terlindungi menolak request tanpa Clerk (`401`) |
| Free Login | Clerk Google/email | Baris `users` Neon dengan `tier = free` setelah `/api/me/sync` | Aktif secara API; batas fitur frontend dan migrasi progres lama masih perlu diselesaikan |
| Pro | Clerk + pembayaran Midtrans tervalidasi | `subscriptions`, `payments`, dan `users.tier = pro` di Neon | Endpoint webhook tersedia; transaksi sandbox end-to-end belum dibuktikan |

Catatan: presence secret di Cloudflare belum membuktikan webhook sudah mengirim event. Login, pembayaran, dan webhook harus diuji dengan transaksi/user nyata di environment yang sesuai.

## Target arsitektur

```text
Cloudflare Pages       React/Vite frontend
Pages Functions        HTTP API, auth guard, webhook
Neon                   PostgreSQL sebagai sumber kebenaran
Clerk                  Login dan session
Resend                 Email transaksi dan follow-up
R2                     Rekaman suara dan bukti pembayaran
Worker + Durable Object WebSocket duel realtime
Payment Gateway        Midtrans/Xendit/Stripe
```

## Step 0 — Baseline dan keamanan repository

- [x] `.env` dipisahkan dari `.env.example`.
- [x] Kredensial admin default dihapus dari UI dan kode.
- [x] Portal admin tidak tampil di menu user.
- [x] Guest tidak lagi memakai profil/progres seed Aisyah atau akun demo; workspace awal dimulai kosong dengan profil sementara.
- [ ] Pastikan `.env` dan secret production tidak pernah di-commit.
- [ ] Buat branch/tag backup sebelum migrasi besar.
- [~] Domain production `cahayatahfidz.brightacademy.sch.id` aktif di Cloudflare dan frontend merespons HTTP 200; API Worker sudah berada di domain yang sama, tetapi secret Neon/Clerk/Midtrans belum lengkap.

## Step 1 — Neon dan database inti

- [x] Draft schema awal tersedia di [`db/001_initial_schema.sql`](../db/001_initial_schema.sql).
- [x] Panduan menjalankan migration tersedia di [`db/README.md`](../db/README.md).
- [ ] Buat project Neon production.
- [x] Runner migration tersedia melalui `npm run db:migrate` dan schema berhasil diterapkan ke branch Neon `production`.
- [x] `DATABASE_URL` dan `DATABASE_URL_UNPOOLED` tersedia di `.env` lokal dan tidak masuk Git.
- [ ] Tambahkan seed plan/feature tanpa seed user admin.
- [~] Query koneksi dan tabel inti sudah diverifikasi; insert data bisnis nyata menunggu Clerk/payment flow.

## Step 2 — Clerk authentication

- [x] Clerk application development tertaut ke project.
- [ ] Aktifkan Google dan email verification.
- [x] Tambahkan Clerk Provider pada React.
- [~] Tombol sign-in/sign-up dan UserButton Clerk sudah tersedia; `AuthModal` custom masih dipertahankan sebagai fallback.
- [~] Route webhook Clerk `/api/webhooks/clerk` sudah dibuat dan signing secret sudah tersimpan di Cloudflare; pendaftaran endpoint/event di Dashboard masih perlu dibuktikan dengan delivery `2xx`.
- [x] Endpoint `/api/me/sync` menyinkronkan `clerk_user_id` ke tabel `users`.
- [x] API user/progress memverifikasi Clerk Bearer token jika `CLERK_SECRET_KEY` tersedia.

## Step 3 — API Worker / Pages Functions

- [x] Route `/api/health`, `/api/me`, `/api/me/sync`, `/api/me/entitlements`, dan endpoint progres sudah tersedia; endpoint terlindungi terbukti mengembalikan `401` tanpa Clerk dan health production mengembalikan database `ok`.
- [ ] Pindahkan API tafsir dan TTS.
- [ ] Pindahkan AI correction dengan API key server-side.
- [~] Endpoint Neon untuk progress dan CRUD profil anak sudah tersedia; migrasi otomatis data lama dari `localStorage` masih perlu dijalankan per akun.
- [ ] Hapus operasi production yang menulis data bisnis ke `localStorage`.
- [ ] Tambahkan validasi input, rate limit, CORS, dan error response standar.

## Step 4 — Guest, Free, dan Pro entitlement

- [~] Guest memiliki preview dan data sementara; guard server untuk konten/fitur Guest belum lengkap.
- [x] Aktivitas publik dipisahkan dari progres pribadi dan diberi label simulasi harian; tidak dihitung sebagai user nyata.
- [x] UX Guest → Free → Pro diperhalus: preview terbatas, daftar Free untuk menyimpan progres, lalu upgrade Pro untuk konten penuh.
- [x] Selector surah dan materi di Tahfiz/Al-Qur'an memakai policy tier yang sama; item premium tetap terlihat sebagai terkunci dan Guest/Free diarahkan ke CTA tier yang sesuai.
- [x] Tilawah dan Tafsir adalah area baca terbuka untuk Guest/Free; lock tier hanya berlaku pada fitur hafalan/progres premium.
- [x] Tilawah menyimpan riwayat surat/ayat terakhir secara lokal agar sesi Free dapat dilanjutkan; sinkronisasi riwayat ke API Neon tetap menjadi pekerjaan production berikutnya.
- [~] Free Login dapat menyimpan progres melalui endpoint Neon; seluruh UI belum memakai API sebagai sumber kebenaran tunggal.
- [~] Pro ditentukan oleh subscription/webhook server; matrix entitlement server sudah diperjelas, tetapi transaksi sandbox end-to-end belum diuji.
- [x] Harga CTA diselaraskan dengan checkout dan Worker: Pro mulai Rp49.000/bulan.
- [ ] Frontend hanya menampilkan hasil entitlement dari API.
- [ ] Semua endpoint sensitif memeriksa feature access di server.
- [ ] Uji akses langsung ke URL/endpoint terkunci.
- [x] Kartu Guest menampilkan CTA edukatif Bright Academy; harga aplikasi dan program pendampingan dipisahkan agar tidak menyesatkan.

## Step 5 — Affiliate dan lead follow-up

- [~] Aplikasi menangkap `/reff/:code`, `/aff/:code`, dan `?ref=:code`, lalu mengirim klik ke `/api/affiliate/click`; cookie/session server 30 hari belum diterapkan.
- [ ] Simpan attribution dalam cookie/session 30 hari.
- [~] `/api/me/sync` membuat lead `registered_free` saat referral tersedia; validasi alur user nyata belum selesai.
- [ ] Simpan status `clicked`, `registered_free`, `checkout_started`, `pro_active`, `expired`.
- [ ] Kirim email follow-up melalui Resend dengan consent yang sesuai.
- [ ] Hitung komisi hanya dari pembayaran tervalidasi webhook.
- [ ] Sediakan dashboard affiliate dan admin berbasis data Neon.

## Step 6 — Payment gateway

- [x] Midtrans dipilih untuk QRIS, e-wallet, Virtual Account, dan kartu Indonesia.
- [~] Endpoint `/api/payments/midtrans/create` membuat checkout Snap dari server dan `MIDTRANS_SERVER_KEY` tersedia; QRIS, VA, e-wallet, dan kartu belum boleh diberi status lulus sebelum matrix sandbox di `MIDTRANS_SANDBOX_TEST_MATRIX.md` dijalankan per channel.
- [x] Invoice `pending` disimpan di Neon sebelum request ke Midtrans.
- [x] Endpoint `/api/webhooks/midtrans` memverifikasi signature SHA-512.
- [~] Subscription diaktifkan hanya setelah status pembayaran valid; belum diuji dengan transaksi sandbox nyata per channel.
- [ ] Midtrans Iris payout affiliate: pasang `MIDTRANS_IRIS_API_KEY`, uji creator/approver sandbox, lalu verifikasi status payout dan rekonsiliasi.
- [ ] Tangani expiry, refund, chargeback, renewal, dan cancellation.

## Step 7 — Resend email

- [ ] Verifikasi domain pengirim.
- [ ] Template welcome, verification, payment pending, payment success, dan follow-up.
- [ ] Simpan event pengiriman dan kegagalan email.
- [ ] Terapkan unsubscribe/consent untuk email marketing.

## Step 8 — R2 file storage

- [ ] Buat bucket private production.
- [ ] Upload melalui presigned URL dari Worker.
- [ ] Simpan object key dan metadata di Neon.
- [ ] Batasi ukuran, MIME type, dan akses berdasarkan user/role.
- [ ] Gunakan lifecycle cleanup untuk file sementara.

## Step 9 — Durable Objects realtime duel

- [ ] Buat Worker `realtime` dan class `DuelRoom`.
- [ ] Satu Durable Object untuk satu `matchId`.
- [ ] Validasi Clerk token sebelum WebSocket upgrade.
- [ ] Implementasikan `join`, `ready`, `answer`, `state_sync`, `leave`.
- [ ] Gunakan WebSocket Hibernation API.
- [ ] Server menjadi sumber kebenaran skor dan timer.
- [ ] Tambahkan reconnect, timeout, dan abuse protection.
- [ ] Uji dua browser dan kondisi disconnect.

## Step 10 — Admin production

- [~] Endpoint admin memeriksa role `finance`/`admin`/`super_admin` dari Neon; role `guru` terpisah dan assignment-scoped melalui endpoint teacher. UI admin masih memiliki fallback data lokal untuk tampilan legacy.
- [ ] Admin route hanya sebagai discoverability, bukan security boundary.
- [~] Operasi audit baru melewati API/RBAC; operasi admin lain belum seluruhnya dipindahkan.
- [x] Audit log server-side tersedia di Neon melalui `/api/admin/audit`.
- [ ] Admin MFA memakai Clerk Pro atau TOTP backend.
- [ ] Tambahkan rate limit dan session timeout.

## Step 11 — Testing dan observability

- [~] Unit/production smoke test entitlement tersedia melalui `npm run test:production`; authenticated test memerlukan `CLERK_TEST_BEARER_TOKEN`.
- [~] Integration smoke test Clerk webhook signature dan Midtrans signature tersedia; delivery/event nyata dan idempotency payment masih perlu diuji.
- [ ] Integration test payment webhook idempotency.
- [ ] Test affiliate attribution lintas browser.
- [ ] Test R2 access control.
- [ ] Test Durable Object duel.
- [x] `npm run lint`, `npm run build`, dan smoke test API dasar berhasil; build masih memberi warning ukuran bundle.
- [ ] Error logging dan alert production.
- [ ] Backup dan restore Neon diuji.

## Step 12 — Deploy live

- [x] Runbook deployment detail tersedia di [`LIVE_DEPLOYMENT_RUNBOOK.md`](./LIVE_DEPLOYMENT_RUNBOOK.md).
- [x] Panduan Cloudflare frontend/backend dan GitHub auto-deploy tersedia di [`CLOUDFLARE_GITHUB_CICD.md`](./CLOUDFLARE_GITHUB_CICD.md).
- [~] Workflow GitHub sudah disediakan: `develop` deploy ke Worker `cahayatahfidz-dev`, `main` deploy ke Worker production `cahayatahfidz`; environment secrets, branch protection, dan branch remote `develop` masih perlu diaktifkan di GitHub/Cloudflare.
- [x] Tambahkan `wrangler.jsonc` dan Worker entry point `worker.ts`; static assets dan core API Worker sudah dapat dibundle dengan `wrangler deploy --dry-run`.
- [~] Route core (`health`, Clerk sync/me/entitlements, children, progress, affiliate click, Clerk webhook, Midtrans checkout/webhook, admin check, dan AI correction text-alignment) sudah tersedia di Worker; tafsir/TTS, admin audit, dan duel realtime masih perlu dipindahkan/dituntaskan.
- [x] Hubungkan `cahayatahfidz.brightacademy.sch.id` ke deployment Cloudflare Worker; frontend merespons HTTP 200.
- [ ] Pastikan backend memiliki URL publik HTTPS, misalnya `https://api.cahayatahfidz.brightacademy.sch.id`.
- [ ] Setelah backend aktif, gunakan `https://api.cahayatahfidz.brightacademy.sch.id/api/webhooks/midtrans` sebagai Midtrans Payment Notification URL.
- [ ] Deploy database production.
- [ ] Deploy API Worker/Pages Functions preview.
- [ ] Deploy realtime Worker dan Durable Objects preview.
- [ ] Deploy Cloudflare Pages preview.
- [ ] Uji end-to-end Guest → Free → Pro.
- [x] Runtime secrets utama tersedia di Cloudflare (`DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION`) dan `VITE_CLERK_PUBLISHABLE_KEY` tersedia sebagai build variable.
- [ ] Sambungkan custom domain.
- [x] Smoke test frontend production, asset, dan Worker berhasil; `/api/health` mengembalikan `{"ok":true,"database":"ok"}`.
- [ ] Aktifkan dan buktikan payment webhook pada environment Midtrans yang sesuai.
- [ ] Tandai checklist ini selesai setelah monitoring stabil.

## Urutan eksekusi praktis

Kerjakan checklist dari atas ke bawah. Setelah setiap step selesai, ubah hanya kotak yang benar-benar sudah diuji dari `[ ]` menjadi `[x]`; gunakan `[~]` jika baru sebagian.

1. Selesaikan Step 0 dan buat backup branch.
2. Selesaikan Step 1: buat Neon development, jalankan migration, dan uji query dasar.
3. Selesaikan Step 2: pasang Clerk dan sinkronkan user ke Neon.
4. Selesaikan Step 3–4: pindahkan data/proteksi fitur dari `localStorage` ke API server.
5. Selesaikan Step 5–7: affiliate, payment webhook, dan email follow-up.
6. Selesaikan Step 8–9: R2 dan duel realtime Durable Object.
7. Selesaikan Step 10–11: RBAC admin, audit, test, logging, dan backup.
8. Jalankan Step 12: preview deployment, smoke test, secrets production, domain, lalu go-live.

## Definition of Done

Aplikasi dianggap live bila user dapat:

1. membuka aplikasi sebagai Guest;
2. mendaftar melalui Clerk menjadi Free Login;
3. menyimpan progres di Neon;
4. membuka link affiliate dan tercatat sebagai lead;
5. membayar melalui gateway nyata;
6. berubah menjadi Pro hanya setelah webhook valid;
7. menerima email melalui Resend;
8. mengunggah rekaman/bukti ke R2;
9. bermain duel realtime melalui Durable Object;
10. dan seluruh operasi admin tercatat di server.
