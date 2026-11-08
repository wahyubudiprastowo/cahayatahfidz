# Dataset audio Quran berizin

Folder ini sengaja tidak berisi rekaman. Rekaman anak dan rekaman guru tidak
boleh dimasukkan ke repository atau dikirim ke provider sebelum ada persetujuan
penggunaan, pemilik data, retensi, dan penghapusan yang terdokumentasi.

Salin `manifest.example.json` ke folder dataset privat, isi item sebenarnya,
lalu jalankan:

```bash
npm run benchmark:asr -- /path/private-dataset/manifest.json --dry-run
```

Manifest benchmark wajib:

- menggunakan `schemaVersion: quran-asr-benchmark-v1`;
- menyatakan `dataOwner` dan `retentionPolicy`;
- memiliki reference Arab yang sudah ditinjau manusia;
- mencantumkan `child_voice`, `noise`, `accent`, `slow_tempo`, `long_waqaf`,
  `repetition`, `skipped_ayah`, dan `network_retry` sesuai kondisi yang benar;
- tidak menggunakan nama asli, nomor telepon, atau identitas anak pada `id`;
- menyimpan audio di luar Git dan hanya memakai `audioPath` relatif;
- tidak menganggap kondisi tanpa sampel sebagai WER 0. Kondisinya harus
  dilaporkan `not_evaluated`.

Benchmark hanya mengeluarkan WER, CER, exact match, latency, dan metadata
kualitas ASR. Ia tidak mengeluarkan skor tajwid, makhraj, reward, mastery, atau
nilai hafalan resmi.

Untuk baseline riset eksternal, Quran-Lab menyediakan benchmark held-out 600 klip
Quranic ASR dengan akses manual. Dataset itu hanya boleh dipakai sesuai syarat
upstream, tidak boleh disalin/redistribusikan, dan tidak menggantikan consent
dataset pengguna Cahaya Tahfidz. Benchmark tersebut juga bukan pengganti uji
suara anak karena distribusi suaranya tidak menjamin kondisi tersebut.
