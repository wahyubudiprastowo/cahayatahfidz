# Audit dan patch UI/UX mobile — 26 Oktober 2026

## Cakupan

Patch ini menyasar header, berbagi, keterbacaan dan area sentuh, aksi per ayat, ringkasan Coach, serta modal orang tua. Uji visual dilakukan terhadap build lokal dengan emulasi sentuh Chrome pada 320 × 700, 390 × 844, 430 × 932, dan 667 × 375 piksel. Uji 320 × 420 piksel dipakai untuk mensimulasikan ruang layar yang berkurang ketika keyboard terbuka.

## Perubahan dan hasil

| Area | Sebelum | Setelah / bukti |
| --- | --- | --- |
| Header | Dokumen melebar menjadi 361–371 px pada viewport 320 px dan 763 px pada landscape 667 px. | Header memisahkan judul dan aksi di layar kecil; lebar dokumen sama dengan viewport pada ukuran yang diuji. Tombol utama minimal 44 px tinggi. |
| Berbagi | Panel media sosial tetap terbuka dan menutupi isi halaman pada mobile. | Satu tombol Bagikan ditempatkan dalam alur halaman pada lebar <768 px. Panel mengambang hanya tampil di desktop. Share modal dapat dibuka dan ditutup pada 320 px. |
| Zoom dan pencarian | Pinch zoom diblokir; kolom pencarian memakai teks 14 px. | Batas zoom dihapus; kolom pencarian memakai 16 px. Kategori surah membungkus ke baris berikutnya sehingga semua pilihan terlihat. |
| Mushaf | Tombol Favorit terpisah ke baris sendiri pada 320 px. | Tiga aksi per ayat tetap satu baris; tombol audio dan aksi utama minimal 44 px. Favorit diuji: `aria-pressed` berubah menjadi `true` dan pemberitahuan penyimpanan muncul. |
| Coach PRO | Bukti kata dan istilah ASR tampil padat di hasil utama. | Hasil utama menampilkan posisi bacaan, temuan, dan langkah berikutnya. Bukti kata, transkrip, confidence, serta timestamp berada di panel detail yang dapat dibuka. |
| Modal dan safe area | Tinggi modal memakai `vh`; tombol tutup dan navigasi belum memperhitungkan area aman. | Modal memakai `dvh` dan ruang aman; tombol tutup minimal 44 px. Pada simulasi 320 × 420 px, kolom PIN dan tombol masuk bisa dicapai dengan menggulir, dan tombol tutup tetap bekerja. Navigasi serta bilah Stop memakai inset bawah. |
| Kartu Beranda | Tombol Bintang dan level terpotong di 320 px. | Header kartu membungkus aksi ke baris berikutnya; konten tidak terpotong pada uji ulang. |

Pemeriksaan `npm run lint`, `npm run build`, dan `git diff --check` lulus. Build masih melaporkan peringatan lama tentang ukuran bundle dan konfigurasi Vite; itu bukan kegagalan patch UI.

## Batas verifikasi

- Emulasi Chrome menguji geometri dan interaksi sentuh, tetapi tidak membuktikan perilaku Safari iOS atau area aman perangkat fisik. CSS inset aman sudah disiapkan; uji iPhone PWA tetap diperlukan.
- Ringkasan Coach PRO diperiksa dari source dan layout PRO dengan akun fixture lokal. Sesi ASR nyata, tombol Stop selama rekaman asli, serta hasil server tidak diuji dalam audit UI ini.
- Modal orang tua diuji sampai gerbang PIN. Seluruh tab dashboard setelah autentikasi belum diuji pada perangkat fisik.
- Pengukuran belum mencakup pembaca layar dan pembesaran teks sistem.
- Perubahan belum dideploy ke production; audit browser menggunakan build lokal.

## Temuan lanjutan

Beberapa halaman di luar alur yang ditambal masih memakai teks 10–11 px dan tombol kecil. Modal dashboard orang tua masih memiliki beberapa area gulir bertingkat. Audit aksesibilitas menyeluruh dan uji perangkat nyata perlu dijalankan sebelum menyebut seluruh aplikasi mobile matang.
