# Menjalankan migration Neon

File [`001_initial_schema.sql`](./001_initial_schema.sql) adalah migration pertama. Jalankan di database development terlebih dahulu, lalu ulangi pada database production setelah hasil uji disetujui.

## Cara aman

1. Buat project di Neon dan salin connection string melalui dashboard Neon.
2. Simpan connection string sebagai secret lokal/server bernama `DATABASE_URL`. Jangan masukkan nilainya ke Git, Vite client, atau `VITE_*`.
3. Buka SQL Editor Neon, tempel isi `001_initial_schema.sql`, lalu jalankan sekali.
4. Pastikan tabel berikut muncul: `users`, `children`, `learning_progress`, `subscriptions`, `payments`, `affiliate_partners`, `affiliate_leads`, `recordings`, dan `admin_audit_logs`.
5. Uji dengan satu akun Clerk development. Jangan membuat akun admin atau data pembayaran palsu sebagai seed.

Setelah env tersedia, verifikasi dari root project:

```bash
npm run db:migrate
curl http://localhost:3000/api/health
```

Health check harus mengembalikan `{"ok":true,"database":"ok"}`. Jangan menjalankan migration memakai URL pooled jika Neon juga menyediakan `DATABASE_URL_UNPOOLED`; runner otomatis memilih URL direct tersebut.

## Jika memakai CLI lokal

Dengan PostgreSQL client terpasang, jalankan dari root project:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/001_initial_schema.sql
```

Sebelum menjalankan perintah, pastikan `DATABASE_URL` hanya ada di environment shell/secret manager. Setelah migration selesai, lanjutkan ke checklist Step 2 dan Step 3.

## Catatan migration

Migration ini aman untuk instalasi pertama, tetapi pembuatan enum dilakukan satu kali. Untuk perubahan berikutnya, buat file baru berurutan, misalnya `002_add_x.sql`; jangan mengedit migration yang sudah dijalankan di production.
