# Cloudflare Full-Stack + GitHub Auto Deploy

## Status repository saat ini

Remote yang sedang dipakai:

```text
git@github.com:wahyubudiprastowo/cahayatahfidz.git
```

Belum ada remote repository baru dan belum ada project Cloudflare yang terhubung.

## Model branch yang aman

`tarteelimp` dan `main` deploy ke Worker yang berbeda:

```text
tarteelimp ──> cahayatahfidz-dev ──> Neon development branch + sandbox credentials
main    ──> cahayatahfidz     ──> Neon production + production credentials
```

Pull request hanya menjalankan validasi. Production menerima perubahan melalui pull request ke `main` setelah validasi di `tarteelimp` lulus. Worker dev memakai `wrangler.dev.jsonc`, sehingga deploy developer tidak menimpa Worker production.

Secret aplikasi harus terpisah pada kedua Worker: `DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, `RESEND_API_KEY`, dan `MIDTRANS_*`. Worker dev tidak boleh menunjuk ke database production.

## Arsitektur yang disarankan

```text
GitHub main
   ├── Cloudflare Pages / static assets React
   └── Cloudflare Worker API + Durable Object
             └── Neon Postgres
```

Frontend dan backend dapat berada di Cloudflare, tetapi `server.ts` Express tidak dapat langsung dijadikan Worker. Route Express perlu dipindahkan ke handler Fetch Worker/Pages Functions.

## Opsi deployment

### Opsi A — Satu project Pages + Pages Functions

Gunakan satu domain:

```text
https://cahayatahfidz.brightacademy.sch.id
```

API tetap berada di path `/api/*`. Buat folder `/functions` di root repository dan pindahkan route API ke file Functions atau satu `_worker.ts` advanced mode.

Notification Midtrans menjadi:

```text
https://cahayatahfidz.brightacademy.sch.id/api/webhooks/midtrans
```

### Opsi B — Pages frontend + Worker API

Gunakan domain terpisah:

```text
Frontend: https://cahayatahfidz.brightacademy.sch.id
API:      https://api.cahayatahfidz.brightacademy.sch.id
```

Notification Midtrans menjadi:

```text
https://api.cahayatahfidz.brightacademy.sch.id/api/webhooks/midtrans
```

Opsi B lebih mudah untuk migrasi bertahap dari Express dan cocok untuk Durable Object duel.

## Menghubungkan GitHub ke Cloudflare Pages

1. Cloudflare Dashboard → Workers & Pages → Create application → Pages → Connect to Git.
2. Authorize GitHub.
3. Pilih repository `cahayatahfidz`.
4. Production branch: `main`.
5. Build command: `npm run build`.
6. Output directory: `dist`.
7. Masukkan environment variable frontend di Settings → Environment variables.
8. Deploy.

Setiap push ke `main` membuat build production baru. Push ke `tarteelimp` memakai workflow development dan Worker terisolasi; pull request hanya memvalidasi kode.

## Menghubungkan Worker backend ke GitHub

Setelah Worker backend memiliki `wrangler.toml` dan entry point, pilih salah satu:

- Workers Builds di Cloudflare Dashboard → Workers & Pages → Worker → Settings/Builds.
- GitHub Actions menggunakan `cloudflare/wrangler-action`.

GitHub Actions membutuhkan secret repository:

```text
CLOUDFLARE_ACCOUNT_ID
CLOUDFLARE_API_TOKEN
```

Secret aplikasi production seperti `DATABASE_URL`, `CLERK_SECRET_KEY`, dan `MIDTRANS_SERVER_KEY` disimpan sebagai secret/environment variable Cloudflare, bukan di GitHub source code.

Buat GitHub Environments `development` dan `production`. Isi `CLOUDFLARE_ACCOUNT_ID` dan token deploy pada masing-masing environment; token production sebaiknya hanya memiliki izin deploy Worker dan environment `production` diberi required reviewer. Aktifkan branch protection `main`: pull request wajib, status check `Validate / validate` wajib, dan direct push dibatasi.

Migrasi database production tidak dijalankan otomatis oleh workflow deploy. Jalankan migration secara manual setelah review menggunakan `DATABASE_URL_UNPOOLED` production. Database development harus memakai branch Neon terpisah dan migrasinya boleh diuji dari `tarteelimp`.

## Jika ingin memakai repository baru

Setelah repository baru dibuat, ubah remote secara eksplisit:

```bash
git remote set-url origin https://github.com/USERNAME/NAMA-REPOSITORY-BARU.git
git push -u origin main
```

Jangan mengubah remote sebelum URL repository baru dipastikan, agar history dan perubahan lokal tidak salah dikirim.

## Syarat sebelum auto-deploy dianggap siap

- [ ] Repository final sudah dipilih.
- [ ] Pages project sudah terhubung ke repository.
- [ ] Worker/API entry point sudah dibuat.
- [ ] Worker Builds atau GitHub Actions sudah aktif.
- [ ] Production secrets sudah diisi di Cloudflare.
- [ ] Domain custom sudah aktif.
- [ ] `/api/health` berhasil.
- [ ] Clerk webhook berhasil.
- [ ] Midtrans webhook sandbox berhasil.
- [ ] Durable Object duel sudah diuji.
