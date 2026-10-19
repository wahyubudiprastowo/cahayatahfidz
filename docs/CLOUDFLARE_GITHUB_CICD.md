# Cloudflare Full-Stack + GitHub Auto Deploy

## Status repository saat ini

Remote yang sedang dipakai:

```text
https://github.com/wahyubudiprastowo/Qur-an-Learning-Adventure-Platform.git
```

Belum ada remote repository baru dan belum ada project Cloudflare yang terhubung.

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
3. Pilih repository `Qur-an-Learning-Adventure-Platform` atau repository baru yang sudah dibuat.
4. Production branch: `main`.
5. Build command: `npm run build`.
6. Output directory: `dist`.
7. Masukkan environment variable frontend di Settings → Environment variables.
8. Deploy.

Setiap push ke `main` akan membuat build production baru. Branch lain dapat menghasilkan preview deployment.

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
