# Perbaikan bingkai, pemuatan, dan jejak Susun Ayat

Audit ini menanggapi tangkapan layar yang memperlihatkan bingkai bergeser,
navigasi desktop terpotong, pemuatan menggantung, dan apresiasi game yang minim.
Audit sebelumnya terhadap ukuran kontrol belum membuktikan bingkai fisik dan
kegagalan modul aman. Klaimnya tidak boleh dibaca sebagai sertifikasi seluruh UI.

Rilis website: `42f284ce-7a47-49bb-bcd1-5cf8c8b24dc0`.
Bundle utama: `/assets/index-H3KpOU1t.js`.

## Perbaikan

- Bingkai aplikasi tidak lagi menganimasikan seluruh dimensi. `#root` dan shell
  punya batas lebar minimum yang jelas. WebView mengikuti meta viewport, tanpa
  overview zoom. Script audit yang memakai emulasi kini membuat ulang Activity
  audit saat selesai: membersihkan metrik CDP saja bisa meninggalkan ukuran
  permukaan compositor yang berbeda dari layar fisik. APK lain tidak disentuh.
- Navigasi desktop mempunyai baris sendiri dengan lima tombol yang terbaca
  dan dapat diketuk; tidak lagi menjadi deretan yang terpotong di antara logo
  dan deretan akun. Mobile tetap menggunakan header ringkas dan navigasi bawah.
- Kegagalan lazy module ditangani di konten rute, mempertahankan header dan
  navigasi. Loading lama menawarkan pemuatan versi terbaru setelah 12 detik.
- Build menyimpan aset tiga generasi sebelumnya agar tab lama bisa memuat
  modul yang belum pernah dibuka setelah deploy baru. Retensi terbatas, bukan
  jaminan tab sangat lama bisa terus hidup. CI harus mempertahankan direktori
  `.cache/cahaya-asset-history` jika menjalankan build di lingkungan baru.
- Pergantian surah/tingkat menunggu konteks materi yang cocok sebelum tombol
  kata aktif, sehingga materi lama tidak bisa diberi XP atas nama surah baru.
- Susun Ayat dibatasi lebar bacanya di desktop, dengan latar modal penuh.
  Tray hasil dapat digulir, tombol utama tampil sebelum rincian tantangan;
  landscape memakai tinggi tray penuh di sebelah papan.

## PRO dan sumber ayat

Aturan PRO membuka **114 surah**. Dataset kanonik berisi **6.236 ayat**;
semua surah divalidasi oleh tes pilihan kata. Pemilih surah diuji memakai
fixture PRO lokal pada paket tamu terisolasi: 114 pilihan muncul dan An-Naba
bisa dimainkan. Ini tidak mengubah Clerk, langganan, atau peran akun server.
Tamu tetap Al-Fatihah + 112–114, Free Al-Fatihah + 93–114.
Satu surah dimuat sebagai sesi, dengan halaman latihan bertahap; seluruh
30 juz tidak dirender serentak di satu layar. Ini membantu keterbacaan/performa.

## Apresiasi, tantangan, pet, dan laporan

- Hasil berhasil menampilkan pet aktif, XP santri yang benar-benar diberikan,
  bonus pet yang benar-benar tersimpan, serta koleksi baru bila diperoleh.
- Jejak per surah/per tingkat memperlihatkan ayat selesai dan sisa tujuan.
  Setelah surah tuntas ada tantangan dengan lebih sedikit petunjuk atau
  pilihan menjelajahi surah berikutnya; istirahat tetap tersedia.
- Beranda menampilkan misi tambahan **Jejak 3 Ayat** dari jurnal sebenarnya.
  Ini tidak diam-diam mengubah hadiah bonus tiga misi harian lama.
- Tiga ayat berbeda pertama per hari dapat memberi masing-masing +3 XP pet,
  +3 bahagia dan +1 energi (dibatasi 100), menandai taman, dan memperbarui
  dialog pet. Pengulangan ayat/tingkat tidak menggandakan bonus; profil lain
  terpisah. Bonus ini tidak memberikan XP santri kedua kali atau hadiah acak.
- Jurnal memiliki riwayat latihan bertanggal. Laporan mingguan menghitung
  ayat berbeda per hari, hari aktif, dan XP lewat jalur yang sesuai, dengan
  bagian **Jejak Susun Ayat** tersendiri. Tingkat lain pada ayat/hari yang sama
  tidak menggelembungkan jumlah ayat. Hafalan dan skor bacaan tidak dipalsukan.
- Skor laporan tetap “—” bila belum ada penilaian; aktivitas puzzle bukan 0%
  kelancaran. Bonus misi umum juga tidak lagi disalahhitung sebagai ayat hafal.

## Validasi

`npx tsx scripts/verifyAyahPuzzle.ts`: 6.236 ayat, token berulang, hint, XP,
cap harian, bookmark, lima lencana, bonus pet yang dedup/terbatas/terpisah,
jumlah ayat puzzle di laporan dan kebijakan PRO 114 surah lulus.

`scripts/auditClippingAndPuzzle.py` pada Android:

- Bingkai/halaman Hafalan, Ziyadah, Tafsir pada 320×640, 393×760, 740×360,
  1366×900, dan 1920×1080; bingkai berada dalam viewport dan tinggi sesuai.
- Lima tombol desktop berada dalam barisnya, minimal 44 px, dan hit test tepat.
- Blok permintaan modul Hafalan secara sengaja: error lokal tampil, navigasi
  bertahan, Tafsir bisa dibuka; tidak berakhir pada error seluruh aplikasi.
- Fixture PRO lokal memiliki 114 surah, An-Naba dimuat dari materi kanonik.
- Susun An-Nas ayat 1 via sentuh, pet mendapat satu bukti bonus `114:1`,
  dan laporan mingguan menunjukkan satu ayat disusun. Data QA dipulihkan.
- Satu surah An-Nas diselesaikan, lencana surah terbuka, tombol tantangan L2
  benar-benar membuka latihan berikutnya. Menyelesaikan ayat 1 lagi di L2
  tidak menambah bonus pet dan laporan tetap enam ayat berbeda, bukan tujuh.
- Exit selalu memulihkan Activity dan socket ADB untuk ukuran layar fisik.

Chrome terpisah (bukan screenshot emulasi WebView) lulus 15 kombinasi
rute/viewport yang sama. Screenshot emulasi desktop di WebView dapat menampilkan
pengulangan tile compositor walau layout DOM benar; tidak dipakai sebagai bukti
visual desktop. Area baca puzzle di Chrome terukur 896 px.

Empat GET ke modul Hafalan/Tafsir generasi sebelumnya menghasilkan HTTP 200
`text/javascript`, bukan fallback HTML. Graph import tetap memastikan chart
besar tidak menjadi dependensi awal Beranda/Akun. Typecheck dan pemeriksaan
whitespace lulus. Tidak mengirim broadcast atau pesan ke pengguna lain.

Artefak: `artifacts/android/clipping-puzzle-integration.json`,
`physical-frame-before.json`, `retained-assets-check.json`. Backup fixture
lokal tidak untuk dipublikasikan. Pengujian ini tidak menggantikan login PRO
nyata pada setiap akun atau pengujian seluruh perangkat Android/iOS. Hati,
jurnal, bookmark, dan bonus pet masih lokal per perangkat/profil.

## Pemeriksaan fisik terakhir

`auditPhysicalPuzzle.py` tidak menggunakan emulasi ukuran perangkat. Satu ayat
diselesaikan lewat sentuhan dan hasil/pet difoto melalui `adb screencap`.
`physical-puzzle-success.png` menunjukkan bingkai penuh dan tombol lanjut yang
terlihat. Sesudah memulihkan data QA dan membuat ulang Activity,
`physical-shell-final.json` mencatat Beranda, viewport 392×670, screen width
393, skala 1, shell x=0, tanpa status pemuatan. Selisih lebar di bawah 1 CSS px
adalah pembulatan kepadatan layar; tidak ada panel bergeser seperti screenshot
sebelumnya. Bundle `index-H3KpOU1t.js`, cache `tahfiz-anak-v9-9519401640448ae6`.

Hasil terakhir: 19 pemeriksaan integrasi Android (15 kombinasi bingkai/rute,
pemulihan modul, fixture PRO, hasil/pet/report, dan surah tuntas→L2), ditambah
15 kombinasi rute/viewport Chrome terpisah. Foto desktop yang dipakai adalah
`desktop-chrome-navigation.png`; foto emulasi WebView hanya diagnostik.
