# Audit kartu dan tipografi mobile — 1 Desember 2026

## Temuan dan patch

Masalah pada screenshot berasal dari persaingan lebar antara judul target, ikon,
kalender, dan tombol Ganti Target. Ini membuat deskripsi menjadi kolom sangat sempit.
Header kartu kini bertumpuk di ponsel, dengan dua aksi pada baris sendiri. Judul dan
keterangan lebih singkat; aksi latihan/jadwal juga memakai grid dua kolom. Callback,
penyimpanan target dan perhitungan hadiah tetap memakai alur yang sama.

| Area | Perbaikan |
| --- | --- |
| Beranda | Header target dan rapor dapat membungkus; judul porsi harian tidak dipotong; CTA kebun memisahkan judul dan hadiah; ikon tidak menyusut. |
| Tahfiz | Header target mengikuti lebar ponsel, dengan kalender di baris terpisah. |
| Al-Qur'an | Ringkasan Iqra bertumpuk; progress tidak menjepit judul; tab jilid tidak menyusut dan dapat digeser. Kartu hub sudah satu kolom di ponsel; rasio ikon/teks dan tinggi fleksibel diperbaiki untuk tablet. |
| Game/peta | Peti bonus minimal 44 px; tombol upgrade/leaderboard minimal 44 px; banner leaderboard membungkus sebelum judul terjepit. |
| Peringkat | Search dan filter bertumpuk sebelum lebar tablet; tombol/filter/pencarian minimal 44 px. |
| Kamar | Dekorasi membungkus, tombol tidak menyusut dan area teks mendapat ruang; panel milestone tetap satu kolom sampai ruang mencukupi. |
| Ibadah | Judul pengingat dan badge dapat membungkus; kontrol dapat pindah baris. |
| Akun | Nama panjang, badge paket, dan metadata dapat membungkus; avatar/panah tidak merebut ruang teks. |
| Kalender/target | Kontrol navigasi dan tutup minimal 44 px; form target ringkas, isian/tombol minimal 44 px dan konten dapat digulir hingga tombol simpan. |

Ukuran minimum berlaku pada kontrol yang diperbaiki, bukan klaim bahwa seluruh
sel tanggal kalender atau setiap interaksi aplikasi telah menjadi 44 px.

## Verifikasi browser

- 17 rute publik × 3 viewport: 320×640, 393×760, 740×360; isi main digulir bertahap.
- 8 tab tambahan (Arena, Peringkat, Kamar, Koleksi; Adab, Pengingat, Doa, Tasbih)
  × 3 viewport.
- Galeri kartu 3D dan 2D dibuka, masing-masing × 3 viewport.
- Total **81 kombinasi halaman/tab dan viewport**, tanpa overflow horizontal,
  judul sempit yang terdeteksi, kontrol terlihat yang terhalang pada titik tengah,
  atau JavaScript pageerror dalam pemeriksaan akhir.
- Iqra diperiksa ulang sesudah koreksi tab jilid pada ketiga viewport.
- Dashboard guest/Free/Pro terisolasi × 4 lebar (320, 360, 393, 740): **12 lulus**;
  lebar area judul, tinggi tombol, posisi aksi dan callback kalender/target diperiksa.
- Menu header, kalender, target, dan pemilih profil dibuka pada tiga viewport.
- Form target: seluruh isian/tombol minimal 44 px setelah animasi selesai; tombol
  submit dapat dicapai melalui scroll, dan tombol tutup bekerja. Tidak menyimpan form.
- `npm run lint`, `npm run build`, `git diff --check` lulus.
- Regression dashboard ditambahkan ke workflow validasi yang sudah menjalankan Vite
  dan Chromium lokal.

Scanner mengecualikan isi `<details>` yang tertutup melalui `checkVisibility()`;
isi kedua galeri diuji dengan membuka detailnya, bukan menganggap kontrol tersembunyi
sebagai tombol yang terhalang. Angka di atas adalah cakupan pemeriksaan, bukan jaminan
bahwa seluruh kemungkinan state bebas bug.

## Menjalankan ulang

Dengan Vite aktif di port 5175:

```sh
node scripts/verifyMobileCardLayout.mjs
node scripts/auditMobileMenus.mjs
AUDIT_SUBMENUS=1 node scripts/auditMobileMenus.mjs
```

Script memakai Chrome lokal di macOS; di Linux memakai Chromium Playwright.
`CHROME_EXECUTABLE` dapat menentukan browser lain. `AUDIT_OUTPUT` menentukan folder
hasil. Scanner keluar dengan status gagal bila menemukan masalah atau pageerror.

## Batas audit

Rute aplikasi penuh diuji sebagai tamu. Dashboard login Free/Pro diuji melalui
fixture React lokal terisolasi, tanpa mengubah entitlement server. Panel admin,
pembayaran, notifikasi terjadwal, dan semua kemungkinan data akun tidak diuji ulang
pada patch tampilan ini. Kode GPU dan runtime permainan tidak disentuh.

Bukti mesin: [browser.json](evidence/mobile-layout-2026-12-01/browser.json).

## Android fisik dan publikasi

Pengujian melalui ADB dan debugging WebView pada **Mi A1 Android 14**, paket audit
`com.cahayatahfidz.audit.gpu`, viewport fisik **392×670 CSS px**. Tanpa emulasi
viewport/density. Ketujuh belas rute publik dibuka kembali pada produksi: tidak
ada overflow horizontal atau route-load error yang terdeteksi. Tombol Ganti target
membuka form dan kedua lapisan dialog bisa ditutup melalui sentuhan. Lebar teks
keenam tab Iqra berada di dalam tombol; tab panjang memakai scroll horizontal.

Screenshot diambil dengan `adb exec-out screencap -p`, bukan emulasi browser.
Pengaturan rotasi dan stay-on sementara dikembalikan ke nilai awal.
APK audit memuat situs produksi sehingga patch web ini langsung tersedia tanpa
perubahan binary Android.

- [Bukti Android](evidence/mobile-layout-2026-12-01/android.json)
- [Kartu target di Mi A1](evidence/mobile-layout-2026-12-01/weekly-goal-android.png)
- [Tab Iqra di Mi A1](evidence/mobile-layout-2026-12-01/iqra-tabs-android.png)

Produksi berhasil diperbarui melalui Wrangler lokal: Worker version
`cceba019-a4a2-4010-8fd4-200cea15b44d`, service worker
`tahfiz-anak-v9-e4547aeae46626d7`.

Workflow Validate pada commit sebelumnya (`9eba437`) berhasil. Workflow deploy
**development** pada commit tersebut gagal karena secret `CLOUDFLARE_API_TOKEN`
belum tersedia di GitHub; ini terpisah dari deployment produksi lokal yang berhasil.
Patch ini tidak mengubah secret atau workflow deployment tersebut.
