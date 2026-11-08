# Audit setoran dan Tilawah — 25 Oktober 2026

## Perbaikan engine lanjutan (belum rilis)

Putaran lanjutan: alignment sesi Tilawah kini memakai ordered edit-distance yang sama dengan setoran melalui `tilawahAlignment.ts`, dibatasi posisi ayat yang diminta. Pengulangan/urutan terbalik menurunkan kecocokan; hasil di bawah threshold sementara 0.8 tidak memajukan cursor. Bias umur/profil suara dihentikan karena bukan kalibrasi berbasis label guru. Field legacy `calibratedConfidence` masih dipertahankan untuk kompatibilitas tetapi nilainya hanya similarity teks. Ini masih belum menangani semua variasi pengulangan/waqaf dan ortografi.

Retry otomatis browser dihapus agar respons hilang tidak otomatis menjalankan ASR berbayar kembali. Kegagalan upload sekarang membatalkan finalisasi sesi. Ini mitigasi, BUKAN implementasi server idempotency. Engine fonetik punya gate validasi terpisah, jadi keberadaan URL saja tidak mengaktifkan skor tajwid/makhraj. Antrean durable, reservasi kuota atomik dan job idempotent tetap pekerjaan yang belum selesai; belum ada migrasi atau perubahan production dalam putaran ini.

- Scorer setoran Node dan Worker memakai modul ordered edit-distance yang sama. Pengulangan, penambahan, penghilangan, dan substitusi dicatat per indeks. Nilai teks tidak lagi dicampur skor durasi/tempo buatan. Ini mengukur perbedaan transkrip, bukan kebenaran suara.
- Adapter ASR bersama meminta timestamp kata dan segmen, memakai ekstensi file sesuai MIME, menyalin byte audio sesuai batas view, membersihkan timer pada semua jalur, serta tidak memasukkan ayat target sebagai prompt.
- Metadata ASR yang hilang atau meragukan menghasilkan abstention, bukan skor rendah. Threshold sementara (`no_speech_prob > 0.6`, `avg_logprob < -1`, `compression_ratio > 2.4`) belum dikalibrasi untuk anak/Al-Qur'an. Jangan menganggapnya confidence yang tervalidasi.
- Scorer server tidak lagi mengganti ASR yang gagal dengan transkrip browser. Node memperoleh bukti transkrip melalui adapter ASR yang sama.
- UI Tilawah mengirim blob lengkap sesudah stop, bukan tiap slice container. Batas UI 3 menit/8 MB; ini belum queue durable dan belum mengganti endpoint chunk menjadi job idempotent. Alignment sesi Tilawah masih berbeda dari scorer setoran; belum ada klaim parity.
- Normalisasi benchmark disamakan dengan scorer. Uji `npm run test:asr` memakai mock transport dan teks sintetis, bukan rekaman nyata.

Masih diperlukan: audio berizin dengan transkrip verbatim dan penilaian guru, validasi normalisasi ortografi Utsmani, kalibrasi abstention, pengukuran false-positive per kondisi, tes mikrofon/perangkat dan backend end-to-end. Gate Ustadz AI tetap ditutup. Tidak ada panggilan ASR berbayar atau deployment dalam pengujian ini.

Status: perbaikan lokal, belum deploy. Kelulusan tes kode bukan bukti akurasi terhadap rekaman anak.

## Temuan deployment dan mitigasi lanjutan

HTML publik situs menyajikan `/assets/index-BmzSad2p.js` ketika diperiksa. Bundle tersebut masih memuat fallback `overallScore:25`, `accuracyScore:20`, `tajwidScore:20` dan teks “Sedikit lagi mutqin”. Ini cocok dengan screenshot pengguna, berbeda dari perbaikan lokal. Pemeriksaan ini tidak mengakses sesi login, rekaman pengguna, atau log backend; penyebab kegagalan pengenalan pada rekaman tertentu belum dapat dipastikan.

Penilaian Hafalan kini ditahan oleh gate bersama `src/config/recitationAvailability.ts` di UI, evaluation service, Worker, dan Node. UI menampilkan “Segera hadir”; rekaman tetap tersedia. Hafalan tidak membuat sesi ASR/chunk, tidak memberi skor lokal, dan tidak memanggil evaluasi yang memotong kuota. API koreksi mengembalikan 503 dengan kode `AI_SCORING_COMING_SOON` sebelum memproses audio. Riwayat koreksi AI disembunyikan tanpa menghapus data atau review manusia. Penawaran PRO dan UI pembelian token diperbarui. Tilawah adalah jalur terpisah dan belum ikut dimatangkan oleh mitigasi ini.

Frontend dan backend perlu dirilis bersama. Frontend lama dapat menjalankan fallback lokal meskipun backend sudah ditutup. Setelah deployment, verifikasi asset hash, hard reload/cache, tidak adanya request koreksi/chunk saat setoran, kuota tetap, playback, dan review manusia. Jangan membuka gate kembali sebelum benchmark rekaman berlabel guru, pengujian urutan kata, dan pengujian end-to-end lulus.

## Perbaikan pada putaran ini

- Parser audio Worker menerima parameter MIME MediaRecorder (`audio/webm;codecs=opus`) untuk setoran, chunk Tilawah, dan penyimpanan audio.
- Respons koreksi Worker menyertakan `feedback` dan `tajwidNotes`; penyimpanan histori juga toleran terhadap respons lama tanpa feedback.
- Update rekaman tidak lagi memaksa ID lokal `rec-...` menjadi UUID. Pencarian dibatasi user dan anak, menggunakan UUID atau object key milik user.
- Hafalan menunggu registrasi rekaman sebelum memulai evaluasi, mengurangi race antara penyimpanan dan update skor.
- Ketiadaan meter bukan otomatis volume nol. Batas skor 59 karena ASR tidak tersedia dihapus; sumber transkrip browser tetap disebut sebagai observasi, bukan kelulusan.
- Transkrip non-Arab dan rekaman terlalu singkat tidak lagi menghasilkan skor tetap 20/25/28 pada scorer lokal. Pemeriksaan durasi/percakapan pada server Node juga menjadi `not_scored`.
- Respons Gemini tanpa bukti transkrip Arab tidak lagi dipakai untuk menghasilkan angka pelafalan. Ini menahan penilaian, bukan menambah kemampuan ASR.
- Hasil observasi tidak lagi diberi label `Belum Lulus`; tajwid/makhraj tetap tidak dinilai oleh jalur text alignment.
- Meter Hafalan tidak lagi dipaksa menampilkan minimal 10% ketika hening.
- Request chunk Tilawah diserialkan di browser agar alignment tidak diproses dalam urutan respons yang acak. Ini bukan durable production queue.

## Masih harus diperbaiki / divalidasi

1. Alignment server memakai pencarian kecocokan kata yang belum cukup sensitif terhadap urutan. Jangan menyebut persentasenya sebagai akurasi pelafalan.
2. `MediaRecorder.start(2000)` mengirim potongan container. Potongan setelah pertama belum dijamin dapat didekode mandiri oleh ASR. Perlu framing audio yang teruji atau stream decoder server; upload berurutan saja tidak menyelesaikannya.
3. Live marker masih memakai pengenal suara browser; belum real-time ASR server dan belum terbukti mengikuti pergantian ayat secara stabil.
4. Belum diuji end-to-end dengan mikrofon, ASR produksi, penyimpanan, review guru, dan lintas perangkat. Kesalahan integrasi eksternal masih mungkin ada.
5. Belum ada hasil benchmark rekaman berlabel guru untuk anak, noise, aksen, jeda panjang, pengulangan, dan kata tertukar. Perlu izin penggunaan rekaman anak dan kebijakan retensi.
6. Visualizer aktif yang diperiksa adalah meter amplitudo. Komponen D3 lama sudah berstatus dihapus pada worktree sebelum putaran ini; kesesuaian deployment dengan source belum diverifikasi.
7. Kuota lintas perangkat, retry idempotent server, durable queue, batching, serta konfigurasi fonetik production belum diverifikasi dalam putaran ini.

## Verifikasi lokal

- `npm run test:scoring`: lolos, termasuk MIME berparameter, hening, transkrip hilang/non-Arab, rekaman singkat.
- `npm run lint`: lolos.
- `npm run build`: lolos, dengan peringatan ukuran bundle dan konfigurasi Vite.

Tes tersebut tidak memanggil ASR, tidak menggunakan rekaman nyata, dan tidak menguji database production.
