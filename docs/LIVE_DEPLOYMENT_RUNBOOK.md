# Cahaya Tahfiz — Runbook Production sampai Live

Panduan khusus frontend/backend Cloudflare dan auto-deploy GitHub tersedia di [`CLOUDFLARE_GITHUB_CICD.md`](./CLOUDFLARE_GITHUB_CICD.md).

## Kondisi saat ini

- Frontend production sudah aktif di Cloudflare pada `cahayatahfidz.brightacademy.sch.id`.
- Cloudflare Worker `cahayatahfidz` melayani production dari `main`; workflow development terpisah memakai `cahayatahfidz-dev` dari `develop` melalui `wrangler.dev.jsonc`.
- Smoke test `/api/health` production sudah mengembalikan `200 database:ok` setelah secret database dipasang di Worker.
- `server.ts` tetap dipakai untuk development/local; Worker menjadi entry point production.
- URL Midtrans baru boleh didaftarkan setelah secret Midtrans dipasang dan endpoint webhook diuji.
- Affiliate payout otomatis hanya boleh diaktifkan setelah Midtrans Iris di-onboard, API key creator/approver tersedia, dan payout sandbox diuji. Tanpa `MIDTRANS_IRIS_API_KEY`, tombol admin tetap menunjukkan payout manual/requested.

## Urutan wajib

### 1. Buat deployment frontend Cloudflare Pages

Di Cloudflare Dashboard:

1. Workers & Pages → Create application → Pages → Connect to Git.
2. Pilih repository GitHub Cahaya Tahfiz.
3. Production branch: `main`.
4. Build command: `npm run build`.
5. Build output directory: `dist`.
6. Tambahkan environment variable frontend:
   - `VITE_CLERK_PUBLISHABLE_KEY`
   - `VITE_ADMIN_ROUTE`

`VITE_ADMIN_ROUTE` adalah path rahasia untuk discoverability saja, bukan pengganti autentikasi. Contoh `VITE_ADMIN_ROUTE="panel-rahasia-7f3k"` membuat akses UI menjadi `https://domain-anda/#/panel-rahasia-7f3k`; akses tetap wajib melewati sesi Clerk dan role `finance`, `admin`, atau `super_admin` di Neon. Setelah mengganti nilai ini, jalankan build dan deploy ulang.
7. Deploy dan catat alamat `*.pages.dev`.

### 2. Hubungkan domain frontend

Di project Pages → Custom domains, tambahkan:

```text
cahayatahfidz.brightacademy.sch.id
```

Jika DNS tidak dikelola Cloudflare, buat CNAME:

```text
cahayatahfidz  CNAME  <project>.pages.dev
```

Domain harus lebih dulu ditambahkan dari menu Custom domains sebelum CNAME dibuat.

### 3. Deploy backend API

`server.ts` belum dapat dijalankan hanya dengan Cloudflare Pages. Pilih salah satu:

- Deploy Express ke host Node.js seperti Railway, Render, Fly.io, atau VPS.
- Migrasikan semua route Express ke Cloudflare Worker/Pages Functions.

Untuk go-live tercepat, gunakan host Node.js terlebih dahulu dan buat:

```text
api.cahayatahfidz.brightacademy.sch.id
```

Backend wajib memiliki environment production:

```env
APP_URL=https://cahayatahfidz.brightacademy.sch.id
DATABASE_URL=...
DATABASE_URL_UNPOOLED=...
CLERK_SECRET_KEY=...
CLERK_WEBHOOK_SIGNING_SECRET=...
MIDTRANS_SERVER_KEY=...
MIDTRANS_CLIENT_KEY=...
MIDTRANS_IS_PRODUCTION=false
MIDTRANS_IRIS_API_KEY=...
MIDTRANS_IRIS_BASE_URL=https://app.sandbox.midtrans.com/iris/api/v1
```

### 4. Uji backend publik

```text
https://api.cahayatahfidz.brightacademy.sch.id/api/health
```

Respons yang diharapkan:

```json
{"ok":true,"database":"ok"}
```

### 5. Daftarkan webhook Clerk

Clerk Dashboard → Webhooks → Add endpoint:

```text
https://api.cahayatahfidz.brightacademy.sch.id/api/webhooks/clerk
```

Salin signing secret ke `CLERK_WEBHOOK_SIGNING_SECRET` pada environment backend.

### 6. Daftarkan notification Midtrans

Midtrans Dashboard → Settings → Configuration/Payment → Payment Notification URL:

```text
https://api.cahayatahfidz.brightacademy.sch.id/api/webhooks/midtrans
```

Jangan memakai URL frontend Pages untuk webhook jika route API belum dipindahkan ke Pages Functions.

### 7. Uji sandbox

1. Buat akun Clerk.
2. Buat checkout paket PRO.
3. Selesaikan transaksi Sandbox.
4. Pastikan Midtrans mengirim webhook.
5. Pastikan subscription Neon berubah menjadi aktif dan tier user menjadi `pro`.
6. Periksa notification history di Midtrans.

### 8. Baru pindah ke production

- Ganti Midtrans ke Production dan gunakan key Production baru.
- Perbarui `MIDTRANS_IS_PRODUCTION=true`.
- Pastikan Clerk instance production dan domain production sudah aktif.
- Jalankan migration Neon production.
- Ulangi smoke test Guest → Free → Pro.

### 9. Web Push dan audio R2

VAPID production sudah dipasang sebagai secret Worker: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, dan `VAPID_SUBJECT`.

Untuk audio lintas perangkat, aktifkan R2 terlebih dahulu pada akun Cloudflare. Setelah R2 aktif, jalankan:

```bash
npx wrangler r2 bucket create cahayatahfidz-audio-production
```

Lalu tambahkan binding `AUDIO_BUCKET` pada `wrangler.jsonc`:

```jsonc
"r2_buckets": [
  { "binding": "AUDIO_BUCKET", "bucket_name": "cahayatahfidz-audio-production" }
]
```

Deploy ulang setelah binding berhasil. Tanpa binding tersebut, aplikasi sengaja menyimpan metadata rekaman saja dan tidak mengklaim audio sudah tersedia lintas perangkat.

## Status selesai

Deployment belum dianggap live sebelum frontend domain, backend API, Clerk webhook, Midtrans webhook, dan transaksi sandbox berhasil diuji end-to-end.
