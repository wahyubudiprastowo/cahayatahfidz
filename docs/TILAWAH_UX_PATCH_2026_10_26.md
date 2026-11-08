# Tilawah Coach: marker dan status sesi

Production version: `7901f705-f1f9-4f59-a3c4-2338c80576f1`.
Asset: `index-BYRdjR9z.js`.

- Indeks diagnosis dihitung dari awal ayat, bukan awal candidate segment.
- Marker memakai posisi canonical terakhir yang cocok; low confidence menghapus
  marker. Marker dapat berpindah ayat dan tidak mencari kata berdasarkan teks.
- Replay event dengan chunk yang sama tidak menambah timeline/hitungan dua kali.
- Status koneksi, recovery, lag dan penyelesaian ditampilkan dengan live region.
- Timeout handshake 10 detik; close sebelum connected menyelesaikan promise.
- Start sesi dikunci saat persiapan/finalisasi. Audio qari dihentikan saat mulai
  merekam dan kontrol playback dinonaktifkan selama merekam.
- Replay tetap tersedia ketika ASR tidak menghasilkan timestamp, termasuk Free.
- Label kontrol, aria-current dan keyboard pada kata interaktif ditambahkan.
- Finalisasi gagal menghasilkan pesan, bukan diam-diam dianggap berhasil.

Validasi: TypeScript, ASR/scoring regression, build dan diff check lulus.
Regresi baru mencakup mid-ayah, kata sama pada posisi berbeda, perpindahan ayat,
low confidence dan posisi tidak valid.

Belum diuji: visual browser/mobile dan screen reader secara langsung, reconnect
audio manusia serta latency end-to-end. Marker adalah posisi hasil window ASR,
bukan posisi audio mikrofon yang disimpulkan setiap frame.

Dataset lokal hanya template; tidak ada audio manusia berizin untuk benchmark.
WER/CER belum diukur. Coverage benchmark ditambah adult_voice, backward_reading
dan mobile_microphone; kategori tanpa sampel tetap not_evaluated. Perubahan ini
tidak memvalidasi model ASR dan tidak membuka skor tajwid/makhraj.
