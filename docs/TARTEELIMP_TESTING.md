# Tarteelimp — link dan batas pengujian

Tanggal pembaruan: 31 Oktober 2026.

## Link uji frontend

`https://cahayatahfidz-dev.wahyubudiprastowo.workers.dev/#/alquran/tilawah`

Branch sumber: `tarteelimp`.

## Hasil smoke deployment

- Asset frontend: `200 OK`.
- `/api/health`: `200` dengan `database: ok` dan `storage: cloudflare_r2`.
- Quran-ASR khusus: `not_configured`, mode `disabled`.
- Penilaian fonetik: `not_scored`.
- Worker dev berhasil ter-deploy sebagai `cahayatahfidz-dev`.
- Deploy terakhir: `7954b297-089b-43b0-8257-402f4b880064`.

Resource development yang dipakai terpisah dari production:

- Neon schema-only branch `tarteelimp-dev`;
- R2 bucket `bucket-cahayatahfidz-dev`;
- Clerk development instance dan akun uji Free/PRO;
- Groq general-purpose ASR untuk observasi server.

Credential production tidak disalin ke environment dev. Token Clerk uji dibuat sementara melalui CLI dan tidak disimpan di `.env`.

## Patch pada sesi ini

Mode Coach (`follow_along`, `search`, `detection`, `correction`, `test`) dan mode recall (`visible`, `20%`, `30%`, `0%`) kini dikirim ketika sesi difinalisasi. Jejak kata yang dibuka dibatasi 200 item dan disimpan di metadata observasi sesi; data ini tidak mengubah skor, reward, mastery, atau status review guru.

Finalisasi juga membuat `ayahFindings`: ringkasan per ayat berisi jumlah chunk, kata cocok, hilang, tambahan, pengulangan, substitusi, peringatan urutan, dan confidence terakhir. Ringkasan ini tersedia pada histori parent sebagai data observasi.

## Bukti authenticated E2E dev

- Akun Free: entitlement free dan pembuatan sesi Coach ditolak `403`.
- Akun PRO: entitlement pro, sesi `201`, binary audio window tersimpan ke R2, ASR selesai melalui Groq, status tetap `not_scored`, finalisasi `200`, review `observed`.
- WebSocket: binary frame, ACK sequence, word update, disconnect/reconnect, dan `position_recovered` lulus.
- Pengujian dijalankan melalui Clerk CLI; tidak bergantung pada bearer token statis di `.env`.

Pengukuran sintetis terbaru sesudah deploy: p50 `654 ms`, p95 `1467 ms`, maksimum `1653 ms`, lima window, dan reconnect pulih. Ini membuktikan transport/Worker pada sampel WAV sintetis saja; bukan WER/CER, tajwid, makhraj, atau pengalaman perangkat nyata.

## Status yang masih terbuka

- WER/CER belum tersedia karena belum ada dataset audio manusia berizin. Harness benchmark sudah menolak klaim angka jika manifest/audio tidak lengkap.
- Latency p50/p95 pada audio manusia dan perangkat fisik belum tersedia. Browser test tidak menggantikan Android/iPhone fisik.
- PWA tidak dapat menjamin microphone background seperti Android foreground service native.
- Quran-specific ASR belum live karena belum ada endpoint HTTPS, token service, dan checkpoint yang benar-benar terhubung; Worker tetap memakai Groq general-purpose.
- Tajwid, makhraj, dan tashkeel tetap `not_scored` sampai model fonetik dan validasi guru tersedia.
- Health API sekarang membedakan `quranAsrActivation: runtime_candidate_requires_benchmark` dari provider yang benar-benar tervalidasi; status ini tidak berarti Quran-ASR sudah menjadi provider resmi.
- Setiap chunk menyimpan `metadata.asrRouting` dan `metadata.latency` untuk membedakan provider yang dipilih, alasan fallback, waktu ASR, alignment, dan persist.
- Outbox sekarang durable per perangkat di IndexedDB dan retry dengan token Clerk yang diminta saat flush. Sinkronisasi lintas perangkat terjadi setelah upload server berhasil; ini bukan replika audio cloud sebelum sinkronisasi.
- Bundle entry utama turun menjadi sekitar `109 KB` raw / `31 KB gzip`; tidak ada warning chunk >500 KB pada build terakhir. Chart vendor masih sekitar `423 KB` raw / `119 KB gzip` dan dapat dipecah lagi jika halaman grafik menjadi prioritas.

## Validasi lokal terakhir

- `npm run lint` lulus.
- `npm run build` lulus tanpa warning chunk besar.
- `npm run test:asr` lulus.
- `npm run test:tilawah:scenarios` lulus.
- `npm run test:scoring` lulus.
- `git diff --check` lulus.
## Patch lanjutan: hasil sesi per ayat

Tilawah dan Setor Hafalan sekarang membaca kembali `machineReview.ayahFindings` dan `machineReview.nextPractice` dari response finalize server. Dengan begitu, hasil multi-chunk tidak hanya bergantung pada chunk terakhir di browser.

Validasi lokal terakhir:

- `npm run lint`
- `npm run test:coach:guidance`
- `npm run test:asr`
- `npm run test:tilawah:scenarios`
- `npm run build`
- `git diff --check`

Dev health tetap `database: ok`, R2 aktif, Groq aktif, Quran-specific ASR belum dikonfigurasi, dan phonetic scoring tetap `not_scored`.

OAuth dev diperbaiki pada 2026-10-30: origin `https://cahayatahfidz-dev.wahyubudiprastowo.workers.dev` didaftarkan pada Clerk development instance, dan asset dev dibangun dengan `pk_test_...`. Jangan memakai `pk_live_...` untuk build Worker dev karena Google OAuth akan diarahkan ke instance production.

Pada 2026-10-30, Google sign-up di Clerk development tidak lagi mewajibkan nomor telepon Indonesia atau username. Nomor telepon tetap tersedia untuk sign-in dan 2FA. Jika browser masih menampilkan form lama, muat ulang lalu ulangi sign-up dari sesi Clerk development yang baru.

## Mode Coach tambahan

`DETECTION` dan `CORRECTION` sekarang tersedia di Tilawah Coach PRO. Detection memakai indexed recovery untuk mencari posisi bacaan; Correction memakai tracking cursor agar latihan tetap fokus pada bagian yang perlu diperiksa. Worker menerima kedua mode dan menyimpan mode tersebut pada machine review. Keduanya tetap menghasilkan `observed`, bukan skor resmi.

Hasil per-ayat sekarang memiliki aksi `Latih ayat ini lagi`. Pada Tilawah aksi memilih satu ayat dan mode correction; pada Setor Hafalan aksi memindahkan fokus ayat dan sesi berikutnya memakai mode correction. Ini adalah alur latihan ulang, bukan penetapan kelulusan.

Histori Coach di dashboard orang tua sekarang mendukung filter `Semua ayat`, `Perlu diulang`, dan `Temuan terbanyak`; setiap ayat dapat dibuka untuk melihat rincian dan memutar audio Qari sebagai referensi. Dashboard juga menampilkan perbandingan sesi terbaru dengan sesi sebelumnya pada surah yang sama.

Navigasi tersebut sekarang sudah terhubung: tombol `Latih ayat ini lagi` menutup dashboard orang tua, membuka menu Tilawah, memilih surah dan ayat histori, lalu mengaktifkan mode `CORRECTION`. Target ini diteruskan melalui `App` dan divalidasi pada build dev.

## Audit akurasi Coach — 31 Oktober 2026

Patch dev `4d9b11dc-7551-4d1f-8789-1ebd4fa38931` memperbaiki tiga sumber hasil yang sebelumnya tampak seperti Coach tidak berfungsi:

- `search` dan `detection` untuk Setor Hafalan sekarang memakai ruang pencarian satu surah. Sebelumnya sesi selalu dibatasi pada satu ayat, sehingga mode pencarian tidak benar-benar dapat menemukan posisi lain.
- Finalisasi tidak lagi menolak mode `follow_along`, `search`, atau `detection`; kelima mode valid sebagai observasi latihan.
- Diagnostik kata dan jadwal latihan adaptif hanya dibentuk dari chunk yang posisi Qur'annya sudah `positionCommitted`. Transkrip yang belum terkunci tidak boleh berubah menjadi "kata salah" atau tugas murajaah.
- Groq tidak lagi membuang seluruh transkrip hanya karena satu segmen memiliki metrik Whisper rendah akibat waqaf/jeda. Audio yang hampir seluruhnya senyap tetap ditolak; keputusan posisi tetap melewati gate Quran yang terpisah.
- Hasil UI membedakan "kata sudah didengar" dari "posisi ayat sudah cukup yakin", serta menjelaskan rekaman dengan jeda hening tanpa menyatakan bacaan anak salah.

Validasi patch ini bersifat kode dan regresi: `test:asr`, `test:tilawah:scenarios`, `test:coach:guidance`, `test:coach:adaptive`, lint, build, serta health dev lulus. Ini belum membuktikan akurasi pada bacaan manusia.

## UX pencarian posisi dan tab ayat

Deploy `e5cf175e-71f4-4166-9aa5-5d618534cc37` memisahkan mode pencarian dari bantuan hafalan per ayat. Deploy `7954b297-089b-43b0-8257-402f4b880064` kemudian menyempurnakannya sebagai tampilan mushaf mengikuti bacaan:

- `Cari posisi` dan `Temukan ayat` menampilkan konteks ayat mushaf, bukan potongan 20% yang keliru.
- Ketika posisi telah `positionCommitted`, bingkai `Sedang diikuti` berpindah ke ayat hasil alignment. Tidak ada perpindahan sebelum keyakinan melewati gate, sehingga tidak ada highlight palsu.
- Kedua mode mencari pada seluruh surah, sedangkan tab ayat hanya digunakan untuk membuka mushaf/latihan sesudahnya.
- Nomor ayat kini disusun sebagai tab horizontal dalam satu surah; ayat aktif menjadi fokus tampilan dan rekaman, bukan batas pencarian bagi mode search/detection.

## Ketahanan scheduler murajaah

Database development pernah tertinggal migrasi `036_tilawah_adaptive_review_schedule.sql`; itu yang menghasilkan pesan SQL pada tampilan sesi sebelumnya. Pada pengujian Clerk CLI pascadeploy, endpoint jadwal dev sekarang menjawab `availability: ready`. Worker tetap memperlakukan scheduler sebagai fitur tambahan: jika tabel itu belum ada di environment lain, finalisasi sesi, review guru, penghapusan sesi, dan histori tetap berhasil tanpa membocorkan pesan SQL ke pengguna. Endpoint jadwal akan mengembalikan daftar kosong sampai migrasi diterapkan.

Migrasi tersebut tetap wajib diterapkan ke **database Neon development yang terikat pada Worker dev** agar jadwal murajaah lintas sesi benar-benar aktif. Jangan menjalankan URL database lokal yang belum diverifikasi sebagai database development, dan jangan menerapkan migrasi ini ke production dalam pekerjaan branch `tarteelimp`.

## Cari posisi: mushaf mengikuti bacaan

Deploy development `8c6094ec-03f3-4b13-80d4-76e6ba4b42c4` merapikan alur Cari posisi agar tidak tampak sebagai dua pemilih ayat:

- Tab ayat per-surah hanya tampil pada latihan yang memang berfokus pada satu ayat. Pada `Cari posisi` dan `Temukan ayat`, Coach secara eksplisit mencari di seluruh surah.
- Mushaf tetap tampak selama rekaman. Biru berarti kandidat ayat sedang dicocokkan dari transkrip server; kuning berarti posisi sudah `positionCommitted` dan aman untuk diikuti.
- Batas halaman dari ayat terakhir yang dibuka tidak lagi dipakai dalam mode pencarian. Sebelumnya batas ini dapat mengubah kandidat yang benar dari halaman lain menjadi `page_mismatch`.
- Penanda kata muncul hanya pada ayat kuning dengan posisi kata yang sudah dikunci. Kandidat biru tidak diklaim sebagai posisi atau kesalahan bacaan.

Validasi: `lint`, `test:asr`, `test:tilawah:scenarios`, `test:coach:guidance`, build, health dev, dan authenticated E2E Clerk CLI lulus. E2E transport terakhir: lima window, reconnect pulih, p50 `679 ms`, p95 `1107 ms`, maksimum `1360 ms`. Ini tetap bukan pengukuran WER/CER atau bukti akurasi bacaan manusia.

## Cari Posisi penuh dan audio Coach sementara — 31 Oktober 2026

Deploy development `e3e7ff7c-7e25-47c0-b711-a42891ae9525` mengoreksi dua perilaku yang sebelumnya membuat Setor Hafalan tampak tidak selaras dengan alur Tarteel:

- `Cari posisi` dan `Temukan ayat` kini menampilkan **seluruh ayat dalam surah**, bukan jendela empat sampai lima ayat di sekitar kandidat. Penanda biru tetap hanya kandidat; penanda kuning hanya muncul setelah posisi dikunci server. Halaman menggulir ke kandidat/posisi aktif tanpa menyembunyikan mushaf lain.
- Analisis Coach PRO kini **tidak menyimpan audio secara otomatis**. Sebelum merekam, pengguna dapat memilih `Simpan rekaman untuk keluarga selama 3 hari`. Pilihan ini mati secara default dan berlaku hanya untuk satu rekaman.
- Jika pilihan simpan tidak dicentang, window audio disimpan sementara di R2 hanya selama ASR/alignment/finalisasi. Sesudah hasil Coach diterima, endpoint `discard_audio` menghapus objek R2, chunk, job, dan rekaman server. Ringkasan observasi dan rencana latihan dapat tetap dipakai di halaman aktif, tetapi sesi tidak masuk histori wali.
- Jika pilihan simpan dicentang, perilaku tiga hari tetap berlaku: rekaman masuk IndexedDB/outbox dan dapat diputar ulang oleh keluarga. Review guru privat tetap alur terpisah.

Validasi patch: `lint`, `test:asr`, `test:tilawah:scenarios`, `test:coach:guidance`, build, `git diff --check`, health dev, serta E2E terautentikasi menggunakan Clerk CLI. E2E mengirim lima window PCM sintetis, memulihkan koneksi WebSocket, memfinalisasi sesi, menghapus audio sementara, dan memastikan sesi tersebut tidak muncul pada endpoint histori wali. Run terakhir: p50 `1042 ms`, p95 `1154 ms`, maksimum `1700 ms`. Ini adalah bukti transport sintetis—bukan bukti WER/CER, tajwid, makhraj, atau akurasi bacaan manusia.

