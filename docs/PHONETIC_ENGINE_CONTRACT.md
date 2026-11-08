# Quran Phonetic Engine Contract

Cloudflare Worker dapat memanggil `PHONETIC_ENGINE_URL` secara opsional untuk
model fonem/forced-alignment Qur'an. Jika URL kosong, timeout, atau responsnya
tidak valid, hasil tetap `not_scored`.

Request `POST` JSON:

```json
{
  "audioBase64": "...",
  "mimeType": "audio/webm",
  "referenceArabic": "...",
  "surahNumber": 114,
  "ayahNumber": 1,
  "childId": "...",
  "protocolVersion": "quran-phonetic-v1"
}
```

Response minimal:

```json
{
  "status": "ready",
  "provider": "licensed-model-name",
  "modelVersion": "2026.01",
  "tajwidScore": 0,
  "makhrajScore": 0,
  "wordDiagnostics": [
    {"wordIndex": 0, "phonemeStatus": "needs_review", "rules": ["madd"]}
  ]
}
```

Provider harus memiliki lisensi yang sesuai untuk paket PRO, mendokumentasikan
riwayat Hafs/riwayah yang didukung, dan menyediakan benchmark untuk suara anak,
mikrofon ponsel, noise, aksen, tempo lambat, serta waqaf panjang. Skor engine
tidak langsung membuat reward/mastery; review guru tetap menjadi otoritas.

## Adapter ASR Qur'an/GPU

P2 juga menyediakan adapter ASR terpisah melalui `QURAN_ASR_ENGINE_URL`.
Kontraknya menerima `protocolVersion: "quran-asr-v1"`, audio base64, bahasa Arab,
dan meminta timestamp `word`/`segment`. Respons wajib memiliki:

Reference deployment saat ini menggunakan checkpoint MIT
`Abdou/quran-asr-small@5d36fbd` melalui `sherpa-onnx` dan artifact
`model.int8.onnx`. Model card melaporkan hasil publik, tetapi hasil tersebut
bukan validasi aplikasi. `services/quran-asr-gpu/model-manifest.json` menjadi
gate yang sengaja tetap `blocked_until_local_validation` sampai audio berizin
suara anak, noise, aksen, tempo lambat, waqaf panjang, pengulangan, dan skip
diukur oleh benchmark aplikasi serta ditinjau guru.

```json
{
  "status": "completed",
  "provider": "quran-asr-provider",
  "modelVersion": "...",
  "transcript": "...",
  "words": [{"word": "...", "start": 0.0, "end": 0.4}],
  "segments": [{"no_speech_prob": null, "avg_logprob": -0.2, "compression_ratio": null}]
}
```

`QURAN_ASR_ENGINE_MODE=prefer` mencoba provider khusus lalu kembali ke Groq jika
provider tidak tersedia. `only` menolak fallback dan hanya boleh digunakan setelah
benchmark audio berlabel lulus. Jika respons tidak memiliki timestamp atau metadata
kualitas yang valid, adapter menolaknya dan tidak membuat alignment resmi.
Field kualitas boleh `null` jika provider CTC tidak menyediakan metrik tersebut;
adapter tidak mengubah `null` menjadi confidence palsu.

