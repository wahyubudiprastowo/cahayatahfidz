# Audit gap Tarteel → Cahaya Tahfidz

Tanggal audit: 29 Oktober 2026  
Branch: `tarteelimp`

## Batas bukti

REA berhasil menganalisis main APK `com.mmmoussa.iqra` versi `5.82.0` dengan JADX headless 0.7.1.

- Main APK SHA-256: `91a10b2c60c10fec0ad7d17e19c573f03a41edf17aa6960eb452833e675494ef`.
- Inventaris class: 25.493 class.
- Static analysis saja; APK tidak dijalankan.
- Endpoint, model, dan perilaku runtime yang tidak terlihat dari class tetap dianggap unknown.
- REA `inspect_android_package` mengonfirmasi ulang manifest/class inventory (evidence `ev_455fbd18bac16a886832a1fa11abcd488c73e25194a1063e64cfb79f8014cdd8`). Manifest juga memuat izin mikrofon, foreground-service microphone, wake lock, dan service perekam; ini bukti struktur native, bukan bukti perilaku runtime.

## Matriks hasil reverse dan implementasi Cahaya

| Temuan Tarteel terkonfirmasi | Cahaya saat ini | Status | Gap berikutnya |
|---|---|---|---|
| Mode `FOLLOW_ALONG`, `SEARCH`, `DETECTION`, `CORRECTION`, `TEST` | `Ikuti bacaan`, `Cari posisi`, dan `Uji hafalan` eksplisit serta tersimpan di histori; detection/correction tetap boundary internal | Diperbaiki parsial | Validasi mode dengan audio manusia; jangan mencampur observasi dan nilai resmi |
| `SharedMicStream` + `AndroidRecorder` | Recorder browser + PCM window | Ada dengan arsitektur berbeda | Uji perangkat nyata dan permission/background lifecycle |
| WebSocket binary audio | Binary frame `tilawah-binary-v1`, ack, reconnect dipakai Tilawah dan Uji Hafalan; HTTP idempotent menjadi fallback | Ada | Buktikan p50/p95 dan reconnect dengan audio manusia |
| Interim result dan word time offsets | Word update dan timestamp server | Ada dengan batasan | Provider harus mengirim hasil interim yang stabil; Groq/Quran ASR belum benchmark |
| Posisi surah/ayah/kata | Marker ayat/kata dan cursor | Parsial | Perhalus marker berdasarkan confidence dan hasil recovery |
| `MISSED_WORDS`, `INCORRECT_WORDS`, `EXTRA_WORDS`, `PEEKED_WORDS` | Match/missing/extra/repeated/substitution/peek disimpan sebagai `sessionMistakes` terstruktur | Diperbaiki parsial | Validasi false positive dan koreksi manual dengan audio berlabel |
| `INCORRECT_TASHKEEL` | Tajwid/makhraj `not_scored` | Sengaja belum dibuka | Tetap tertutup sampai model fonetik dan validasi guru tersedia |
| Sesi dengan mistake history per ayat | Diagnosis sesi dan retention 3 hari | Parsial | Histori metadata harus dipertahankan setelah audio dihapus |
| Hide/reveal ayat/kata | Hiding tersedia di Murojaah, sebelumnya belum di Tilawah | Diperbaiki pada patch ini | Tambahkan statistik bantuan/reveal tanpa menjadi skor resmi |
| Local database + upload unsynced sessions | Neon + R2 + queue/idempotency | Ada dengan arsitektur berbeda | Uji beban dan pemulihan job production |
| `AyahReview` dengan mistakes, mistake words, peeks | `ayahReviews`, temuan per ayat, bantuan kata, dan rekomendasi latihan tersimpan di metadata sesi | Diperbaiki parsial | Uji E2E authenticated dan kebijakan sinkronisasi lintas perangkat |

## Yang belum boleh diklaim

- Cahaya belum setara Tarteel dalam akurasi ASR.
- Belum ada bukti WER/CER audio manusia berizin.
- Belum ada bukti latency production p50/p95.
- Belum ada model tajwid/makhraj tervalidasi.
- Tidak ada kesimpulan tentang endpoint atau model internal Tarteel dari APK ini.

## Patch yang dikerjakan pada putaran ini

### Transport Uji Hafalan disatukan dengan Tilawah

- Setoran/Uji Hafalan PRO tidak lagi selalu mengubah PCM menjadi base64 JSON.
- Jalur utama memakai frame binary WebSocket, sequence number, ACK, retry, dan pemulihan posisi yang sama dengan Tilawah.
- HTTP idempotent tetap tersedia ketika WebSocket gagal tersambung atau terputus.
- Event `word_update`, `processing_lag`, `position_recovered`, dan `session_state` ditampilkan sebagai status yang mudah dipahami.
- Hanya alignment dengan `positionCommitted=true` yang boleh mengubah posisi ayat/kata di UI. Transcript ber-confidence rendah tetap terlihat sebagai bukti ASR, tetapi tidak dianggap posisi bacaan.
- Sesi Hafalan dikirim sebagai mode `test`, termasuk recall mode dan jumlah bantuan, lalu disimpan pada machine review server.
- Finalisasi sesi keluarga tetap `observed`; tidak otomatis masuk antrean review guru, reward, atau mastery.
- Tes transport sekarang membongkar kembali frame binary dan memastikan byte PCM tetap mentah, bukan base64 terselubung.

### Mode tampilan Tilawah

Tilawah Coach PRO sekarang memiliki mode tampilan:

- Teks lengkap.
- Uji ingatan: sekitar 30% kata ditampilkan.
- Tanpa teks: seluruh kata dimasking.

Masking memakai seed deterministik yang sudah digunakan Murojaah. Kata yang dimasking dapat disentuh untuk bantuan sementara. Mode tidak mengubah transcript, alignment, reward, mastery, tajwid, atau makhraj.

Mode Coach juga dikirim ke server:

- `Ikuti bacaan` memaksa tracking lokal.
- `Cari posisi` memaksa candidate search Quran-indexed.
- `Uji hafalan` memakai tracking dan tetap berstatus observasi, bukan skor resmi.

## Urutan lanjutan

1. Hubungkan Worker dev ke Neon/R2/Clerk development. Clerk CLI production identity/tier probe sudah lulus, tetapi Worker dev belum memiliki backend development yang terisolasi.
2. Jalankan benchmark audio berizin.
3. Ukur latency dan reconnect pada perangkat Android/iPhone nyata.
4. Baru evaluasi opsi ASR Quran-specific dan model fonetik.
