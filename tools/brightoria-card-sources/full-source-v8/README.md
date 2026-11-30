# Brightoria Card Games — Full Source v8 (SEMUA 3D)

Sejak v21, SELURUH game kartu Brightoria adalah **3D sungguhan (three.js)**.
Kerangka 2D/konsol generasi sebelumnya (Phaser, Godot, GDevelop, Pyxel, OpenGame)
DIPENSIUNKAN dan tidak lagi disertakan, sehingga tidak ada lagi versi 2D yang
terkesan "belum 3D".

## Isi
- `html/`     : 9 game satu-file offline + `arcade-kartu-3d.html` (hub jenjang)
- `src3d/`    : sumber (core3d.js, app3d.js, games/*.js, build_v21.py)
- `vendor/`   : three.js r150 + font Amiri/Nunito (woff2)

## Menjalankan ulang build
    python3 src3d/build_v21.py
(atur SRC/VENDOR/OUT di bagian atas build_v21.py bila memindahkan folder.)

## Fitur v21
- Perbaikan "kepotong" mobile pada 9 game (Bri, ring jalur, kartu, papan petunjuk)
- Hujan Kartu: ketuk area jalur + kartu selalu terlihat
- Hub: Jenjang materi Huruf → Harakat → Tanwin → Kalimat, tombol "Lanjut belajar",
  Misi Harian (1 bintang baru/hari), total 81 bintang
- Ponsel cepat: DPR 1, tanpa AA/bayangan otomatis, render pause saat background
