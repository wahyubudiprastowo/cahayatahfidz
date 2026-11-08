# Audit Coach Tilawah PRO dan kebijakan rekaman keluarga

## Bukti production sebelum perubahan

Query agregat tanpa membuka audio atau identitas anak: 15 sesi non-smoke, 75 bagian audio, 45 bagian dengan ASR selesai, 40 bagian dengan `low_confidence`, dan 5 bagian dengan alignment teks >= 0,8. Lima sesi biasa yang belum direview masih berstatus `ready_for_review`. Angka ini mengukur status pipeline, bukan WER/CER atau akurasi terhadap bacaan manusia.

## Perubahan

- Izin rekam Coach Tilawah disimpan per profil anak di Neon, default `false`. Orang tua mengubahnya lewat Dasbor Orang Tua → Keamanan & PIN. API pembuatan sesi, upload chunk, dan registrasi rekaman menolak bila izin mati. Pembaca mushaf dan audio qari tetap tersedia.
- Sesi biasa memakai `review_mode = family_observation`, selesai dengan `review_status = observed`, dan hanya terlihat oleh orang tua. Guru yang ditugaskan tidak dapat mengambil audio sesi biasa atau menyahkan reviewnya. Review privat 1-on-1 memerlukan alur layanan terpisah; checkout, harga, booking, dan entitlement belum diluncurkan.
- Posisi mushaf baru dipakai untuk jendela berikutnya setelah bukti alignment memadai. Hasil `low_confidence`, halaman/ayat salah, dan bacaan mundur tidak memindahkan cursor. Hasil audio yang selesai belakangan tidak boleh menimpa posisi yang lebih baru. UI tidak menampilkan persentase kecocokan sebagai nilai bacaan.
- Audio tetap dibatasi maksimum tiga hari; hasil observasi tidak menambah reward atau mastery.

## Batas yang masih harus diuji

- Belum ada dataset berizin dengan transkrip acuan untuk menghitung WER/CER menurut usia, aksen, noise, tempo, dan waqaf. Groq Whisper umum masih digunakan di production; checkpoint Quran-specific dan GPU belum live.
- Transport dan reconnect diuji dengan audio hening sintetis. Itu tidak membuktikan marker mengikuti bacaan manusia dengan benar atau latensi 1–2 detik dalam jaringan nyata.
- Layanan privat 1-on-1 perlu produk, harga, pembayaran, booking, persetujuan orang tua, penugasan guru, dan kapasitas guru sebelum dapat dibuka. Menandai setiap rekaman PRO sebagai antrean guru akan memberi janji layanan yang belum ada.
