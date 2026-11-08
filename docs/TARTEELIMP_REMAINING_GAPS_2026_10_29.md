# Tarteelimp — audit gap setelah patch

Dokumen ini membedakan kemampuan yang sudah dibuktikan di development dari kemampuan yang masih memerlukan bukti eksternal. Tidak ada klaim bahwa Cahaya Tahfidz sudah setara Tarteel pada akurasi ASR.

| Area | Status | Bukti | Tindakan berikutnya |
|---|---|---|---|
| Database dev + R2 | Selesai untuk dev | `/api/health` 200; binding R2 aktif | Jangan salin resource dev ke production |
| Authenticated Free/PRO | Lulus dev | Clerk CLI E2E, boundary 403/201 | Ulangi setelah sesi audio manusia tersedia |
| Binary realtime + reconnect | Lulus protokol | ACK, `word_update`, `position_recovered` | Uji Android/iPhone fisik |
| Sliding context | Terpasang | context window server dan incremental words | Validasi dengan audio nyata |
| Durable outbox | Sebagian matang | IndexedDB per-device, retry idempotent | Tambah observability dan uji offline/reload |
| WER/CER | Belum dievaluasi | Harness siap, audio berizin belum ada | Kumpulkan consent + manifest + reference transcript |
| Quran-specific ASR | Belum live | Adapter fail-closed sudah ada | Sediakan endpoint HTTPS, token layanan, model pinned |
| Tajwid/makhraj | Sengaja tertutup | `not_scored` enforced | Dataset fonetik + validasi guru |
| Background microphone | Batas platform | PWA wake-lock/lifecycle guard | Native Android foreground service jika diwajibkan |
| Bundle | Membaik | entry 109 KB raw / 31 KB gzip | Pecah chart vendor jika diperlukan |

## Interpretasi latency

Run authenticated development terbaru menghasilkan p50 2250 ms, p95 2570 ms, dan maksimum 5458 ms untuk audio sintetis. Angka ini belum memenuhi target 1–2 detik. Pengukuran hanya mencakup pengiriman binary frame sampai event server, bukan WER/CER dan bukan kualitas pengalaman jaringan seluler.

## Release gate

Production tidak boleh membuka skor AI, tajwid, atau makhraj berdasarkan hasil di atas. Status `observed`, `not_scored`, serta review manusia tetap menjadi boundary resmi sampai benchmark berizin dan validasi ahli selesai.
## Patch lanjutan Tilawah dan Setor Hafalan

Pada dev deployment versi `21993086-1b9f-4add-8901-41cac484dfa1`, Tilawah dan Setor Hafalan memakai helper guidance bersama di `src/services/recitationCoachGuidance.ts`.

Perubahan yang tervalidasi:

- diagnosis kata konsisten untuk `matched`, `missing`, `extra`, `repeated`, dan `substitution`;
- rekomendasi manusiawi dipisahkan menjadi posisi bacaan, temuan utama, dan langkah latihan berikutnya;
- kondisi `skip_ayah`, `wrong_ayah`, `backward_reading`, confidence rendah, dan bacaan selaras memiliki arahan yang berbeda;
- copy tetap menyatakan hasil sebagai petunjuk ASR/alignment, bukan skor tajwid, makhraj, atau nilai hafalan resmi;
- regresi guidance dan skenario alignment lulus.

Batasan yang masih berlaku: Quran-specific ASR belum terhubung, akurasi audio manusia belum diukur, dan latency nyata belum mewakili perangkat fisik. Deployment ini hanya dev, bukan production.

Patch berikutnya menambahkan ringkasan per-ayat pada Tilawah dan Setor Hafalan. Ringkasan hanya dibuat dari diagnosis kata yang memiliki nomor ayat; ayat tanpa bukti tidak diberi label salah. Build dev terverifikasi dengan asset `index-CfnY_XgP.js`, dan `/api/health` tetap melaporkan database `ok` serta R2 aktif.

