# Benchmark Tilawah Coach

Coach tidak boleh dinyatakan setara Tarteel hanya dari satu-dua rekaman. Dataset
harus berisi rekaman berizin dan label kondisi, minimal:

- `child_voice`
- `noise`
- `accent`
- `slow_tempo`
- `long_waqaf`
- `network_retry`

Format input `scripts/tilawahBenchmark.ts` untuk regression teks:

```json
[
  {
    "id": "sample-001",
    "reference": "قُلْ أَعُوذُ بِرَبِّ النَّاسِ",
    "hypothesis": "قل أعوذ برب الناس",
    "tags": ["child_voice", "slow_tempo"]
  }
]
```

Jalankan:

```bash
npx tsx scripts/tilawahBenchmark.ts ./tmp/tilawah-benchmark.json
```

Output WER/coverage digunakan untuk mengevaluasi ASR dan alignment. Output ini
tidak boleh dipakai sebagai skor tajwid atau makhraj. Skor audio baru boleh
diaktifkan setelah model fonetik, label guru, dan ambang per kondisi disetujui.

## Benchmark audio ASR nyata

Untuk mengukur Groq Whisper atau service GPU dengan audio nyata, gunakan manifest
`quran-asr-benchmark-v1` dari `datasets/quran-asr/manifest.example.json`.
Audio harus berada di storage privat; `audioPath` relatif terhadap file dataset:

```json
{
  "schemaVersion": "quran-asr-benchmark-v1",
  "dataOwner": "consent-register-id",
  "retentionPolicy": "delete-after-90-days",
  "items": [{
    "id": "child-anonymous-001",
    "audioPath": "audio/child-anonymous-001.wav",
    "reference": "قُلْ أَعُوذُ بِرَبِّ النَّاسِ",
    "tags": ["child_voice", "noise"],
    "license": "documented",
    "consent": "documented",
    "referenceReviewed": true
  }]
}
```

Validasi dataset tanpa memanggil provider:

```bash
npm run benchmark:asr -- ./tmp/tilawah-audio.json --dry-run
```

Jalankan evaluasi Groq:

```bash
GROQ_API_KEY="..." npm run benchmark:asr -- ./tmp/tilawah-audio.json --provider groq --out ./tmp/groq-result.json
```

Jalankan evaluasi service ASR Qur'an/GPU:

```bash
QURAN_ASR_ENGINE_URL="https://gpu.example/asr" \
QURAN_ASR_ENGINE_TOKEN="..." \
npm run benchmark:asr -- ./tmp/tilawah-audio.json --provider quran --out ./tmp/quran-result.json
```

Output hanya menyimpan id, kondisi, status, WER, CER, exact-match, latency, dan
metadata kualitas ASR. Transkrip mentah tidak ditulis ke hasil benchmark untuk
mengurangi paparan data suara anak. Dataset harus memiliki persetujuan penggunaan,
retensi terbatas, dan label reference yang ditinjau manusia.

Benchmark harus dilaporkan terpisah untuk `child_voice`, `noise`, `accent`,
`slow_tempo`, `long_waqaf`, `repetition`, `skipped_ayah`, dan `network_retry`.
Ketiadaan sampel
atau label pada satu kondisi adalah `not_evaluated`, bukan nilai nol.

