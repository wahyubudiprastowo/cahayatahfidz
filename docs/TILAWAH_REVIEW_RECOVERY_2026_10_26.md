# Pemulihan hasil Coach Tilawah

Insiden: beberapa sesi memiliki audio R2 tetapi tetap berstatus `observed` setelah tombol Stop. Query finalisasi memasukkan `audio_retention_state` ke SELECT agregat tanpa GROUP BY, sehingga API gagal. Sebagian job tersimpan sebagai `queued`, sedangkan chunk sudah `processing` atau `failed`; cron sebelumnya hanya memilih job `failed`.

Perbaikan: query finalisasi valid; sesi dengan audio R2 yang benar-benar ada dapat masuk antrean review guru meski ASR masih berjalan atau perlu retry. UI menampilkan jumlah bagian yang tersimpan/dianalisis/menunggu dan pesan API yang sebenarnya. Cron setiap menit mengambil maksimal dua job antre atau gagal; cron 15 menit tetap menangani retensi. Migrasi 031 membuka review untuk sesi yang tersimpan, sedangkan migrasi 032 menarik kembali dua sesi yang hanya punya kunci database tanpa objek R2 dan menghentikan retry yang tidak mungkin berhasil.

Urutan unggah baru: audio dikirim ke R2 sebelum database menyatakan audio tersedia. Tombol Stop selalu mengirim rekaman utuh sebagai objek `chunk 0` untuk review guru; jendela PCM tetap dipakai untuk observasi ASR. Server memeriksa keberadaan objek R2 saat finalisasi dan review guru. Jika pengiriman rekaman utuh gagal, pengguna dapat mencoba kirim ulang dari halaman yang sama selama rekaman lokal masih tersedia.

Penilaian resmi tetap berasal dari review guru. Angka kecocokan teks adalah observasi mesin, dan tajwid/makhraj tetap `not_scored` sampai model dan validasi tersedia. Uji authenticated production untuk rekaman baru masih perlu token Clerk Free/PRO yang belum kedaluwarsa; smoke publik dan uji scheduler pada branch sementara sudah lulus.
