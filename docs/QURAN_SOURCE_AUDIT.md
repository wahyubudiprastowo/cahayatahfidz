# Sumber dan pemeriksaan teks Al-Qur'an

## Pemeriksaan 25 Oktober 2026

- Dataset runtime: `public/data/quran.json`, 114 surah dan 6.236 ayat.
- Semua rangkaian token `words[].arabic` cocok dengan `arabicText` setelah hanya merapikan spasi. Normalisasi ASR bukan teks untuk mushaf.
- Data lokal dan production An-Nisa 4:1 memuat `خَلَقَكُمْ مِّنْ نَّفْسٍ`. Frasa ini sesuai laman resmi https://quran.kemenag.go.id/quran/per-ayat/surah/4?from=1&to=58 . Mim pada `مِّنْ` berkasrah U+0650, bertasydid U+0651, nun bersukun U+0652. Jangan mengubah harakat karena posisi glyph.
- Pilihan font Amiri sebelumnya memakai `font-serif` generik; sekarang menunjuk Amiri secara eksplisit. Perlu pemeriksaan visual browser/perangkat untuk memastikan keterbacaan, bukan menganggap perubahan font sebagai pentashihan.
- Setiap ayat Tilawah diberi tautan pembanding Qur'an Kemenag.

## Batas verifikasi

Dataset memiliki URL audio EQuran. EQuran menyatakan Kemenag sebagai sumber data pada https://equran.id/apidev/overview, tetapi itu bukan bukti bahwa seluruh snapshot lokal sudah diverifikasi langsung terhadap API resmi. Tidak ada klaim sertifikasi/pentashihan untuk aplikasi ini.

Untuk audit menyeluruh diperlukan snapshot/API resmi LPMQ, versi sumber, checksum dan laporan perbedaan per ayat. Akses resmi: https://quran-api.lpmqkemenag.id/ . Jangan mengganti ribuan ayat dari sumber tidak terverifikasi atau menggunakan hasil AI sebagai teks mushaf. Belum ada penggantian dataset pada putaran ini.

Jalankan `npm run audit:quran` untuk pemeriksaan struktur, jumlah ayat, konsistensi token dan regresi frasa An-Nisa 4:1. Hasil lolos bukan sertifikasi isi seluruh mushaf.

Production masih menyajikan `index-BmzSad2p.js` saat diperiksa; perbaikan lokal belum dideploy.
