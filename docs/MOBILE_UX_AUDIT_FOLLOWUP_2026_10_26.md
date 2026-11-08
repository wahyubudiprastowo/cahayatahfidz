# Audit lanjutan UI/UX mobile — 26 Oktober 2026

Laporan ini melanjutkan `MOBILE_UX_PATCH_2026_10_26.md`. Hasil di bawah berasal dari build lokal dan emulasi viewport Chrome dengan sentuhan aktif; nama iPhone, Android, Samsung, dan tablet di sini berarti **kelas ukuran layar**, bukan uji pada perangkat fisik tersebut.

## Patch

- Halaman utama, Tahfiz, Mushaf/Tilawah, game, akun, portal admin/guru, dan modal global dimuat saat dibutuhkan. Semua transisi halaman memiliki status pemuatan; modal global juga memberi status saat berkasnya belum siap. Jika berkas halaman gagal dimuat, aplikasi menampilkan tombol muat ulang alih-alih layar kosong. Berkas JS awal turun dari sekitar 891 KB menjadi sekitar 308 KB gzip. Ukuran ini hanya berkas entry, bukan total unduhan ketika membuka halaman tertentu.
- Header dan navigasi bawah memakai tata letak tablet hingga 1279 px, sehingga navigasi desktop tidak memaksa lebar tablet. Navigasi bawah dan bilah Stop mempertahankan ruang untuk `safe-area-inset-bottom`.
- Dasbor Orang Tua memakai satu area gulir vertikal. Tab ditata dua kolom pada ponsel dan tiga kolom pada layar yang lebih lebar; ketujuh tab terlihat tanpa gulir horizontal. Kartu pembuka Dasbor Wali menjadi tombol semantik yang bisa dijangkau keyboard.
- Pengalih status lokal Tamu/Free/PRO di Akun dan Menu Wali dihapus. Status langganan dan tanggal akhir yang sudah ditampilkan di Akun tetap berasal dari endpoint entitlement ketika akun masuk.
- Tombol pendaftaran, 2FA, afiliasi, salin tautan, aksi target/rapor, tombol kembali daftar surah, dan tautan rujukan Mushaf diperbesar. Kisi kebun mingguan menjadi empat kolom di ponsel agar setiap hari bisa diketuk tanpa target 35 px.

## Bukti uji lokal

`npm run lint`, `npm run build`, dan `git diff --check` lulus. Build masih memberi peringatan bahwa chunk `quranData` berukuran 979 KB mentah (122 KB gzip), serta peringatan konfigurasi Vite `__dirname`.

Matriks otomatis menguji rute Beranda, Tilawah, dan Akun pada 13 viewport: 280×653, 320×700, 360×780, 375×667, 390×844, 412×915, 430×932, 600×960, 667×375 (landscape), 768×1024, 820×1180, 1024×1366, dan 1280×800. Hasil akhir: **39/39** memiliki `documentElement.scrollWidth === innerWidth`, **39/39** menampilkan konten setelah siap, dan navigasi bawah ada pada semua sampel di bawah 1280 px. Sampel pemuatan dingin pertama sempat terbaca kosong pada jeda 1,1 detik; pengulangan setelah 3,5 detik menampilkan halaman, sehingga temuan itu adalah status pemuatan, bukan halaman rusak.

Pada 320×420 (simulasi tinggi layar saat keyboard terbuka), modal PIN dapat digulir sehingga tombol Masuk berpindah dari bawah viewport ke posisi yang terlihat. Pada 320 px, PIN lokal membuka tab Dasbor Orang Tua dan seluruh tab berukuran minimal 44 px tinggi tanpa overflow. Tombol berbagi dan tombol tutupnya, serta tombol tutup Dasbor Orang Tua, berfungsi pada emulasi. Mushaf dapat membuka surah An-Naba' pada 390 px tanpa overflow.

Pengujian ulang pada build akhir mengukur tombol kembali daftar surah dan tautan rujukan Kemenag masing-masing 44 px, serta tombol daftar di Beranda 60 px pada 320 px. Berkas Tilawah sengaja diblokir lewat Chrome DevTools Protocol; aplikasi menampilkan pesan pemulihan dan tombol “Muat ulang halaman” tanpa overflow.

## Yang belum terbukti atau belum matang

1. **Perangkat fisik:** belum ada uji Safari iPhone/PWA, keyboard asli, notch/home indicator, TalkBack Android, VoiceOver iOS, atau variasi browser Samsung Internet. Emulasi ukuran tidak membuktikan perilaku semua tipe perangkat.
2. **Coach PRO nyata:** fixture lokal hanya memeriksa tata letak Mushaf. Tidak ada sesi mikrofon manusia terautentikasi dalam audit ini, sehingga Stop selama rekaman asli, hasil ASR, dan latensi jaringan belum dibuktikan.
3. **Aksesibilitas menyeluruh:** beberapa bagian Beranda dan panel lain masih memakai teks 10–11 px serta sejumlah target kecil di luar alur utama. Perlu audit pembaca layar, fokus keyboard, kontras, dan pembesaran teks 200% pada seluruh modul.
4. **Kinerja:** berkas entry mengecil, tetapi halaman yang memakai data Qur'an masih mengunduh chunk besar. Belum ada pengukuran LCP, INP, atau waktu muat pada jaringan seluler/perangkat kelas bawah.
5. **Rilis:** patch ini belum dideploy. Workspace memuat banyak perubahan server, database, dan fitur lain yang belum dipisah dari patch mobile; deploy penuh akan membawa seluruh perubahan tersebut.

## Uji penerimaan berikutnya pada perangkat nyata

Gunakan setidaknya iPhone Safari/PWA dengan notch dan keyboard terbuka, satu Android kecil, satu Samsung Internet, dan satu tablet. Periksa navigasi, modal PIN, tab Wali, Bagikan, Mushaf, lalu jalankan sesi PRO asli: mulai rekam, putar layar, gulir sampai ayat bawah, tekan Stop dari bilah tetap, lihat hasil, dan ulangi setelah koneksi terputus. Catat model, OS/browser, ukuran layar, dan hasilnya; jangan menyebut fitur real-time tervalidasi sebelum sesi tersebut berhasil.
