# Quran-specific ASR GPU service

Service ini mengimplementasikan kontrak `quran-asr-v1` dengan checkpoint
`Abdou/quran-asr-small@5d36fbd`, bukan Whisper general-purpose. Checkpoint dan
revision dipin agar image dapat direproduksi. Lisensinya MIT; angka benchmark
publik di model card bukan pengganti validasi audio milik aplikasi.

## Jalankan pada host GPU

```bash
export QURAN_ASR_SERVICE_TOKEN="replace-with-a-long-random-token"
docker compose -f services/quran-asr-gpu/docker-compose.yml up --build -d
curl http://localhost:8000/health
curl http://localhost:8000/ready
```

`/ready` harus mengembalikan checkpoint, revision, file model, provider, dan
`loaded: true`. Endpoint `/transcribe` wajib menerima bearer token dan
mengembalikan timestamp kata. Provider default adalah `cuda`; gunakan
`QURAN_ASR_PROVIDER=cpu` hanya untuk smoke test non-GPU.

## Worker configuration

```text
QURAN_ASR_ENGINE_URL=https://gpu.example.com/transcribe
QURAN_ASR_ENGINE_TOKEN=...
QURAN_ASR_ENGINE_MODEL=Abdou/quran-asr-small@5d36fbd
QURAN_ASR_ENGINE_MODE=prefer
```

`prefer` mencoba service khusus lalu fallback ke Groq jika service gagal.
`only` menolak fallback dan hanya boleh dipakai setelah benchmark audio berlabel
lulus. Production tetap `disabled` sampai host GPU, dataset berizin, benchmark,
dan authenticated E2E selesai.

Service ini hanya menyediakan ASR dan timestamp untuk alignment. Ia tidak
menghasilkan skor tajwid/makhraj, reward, atau mastery.

Jangan mengirim rekaman anak tanpa persetujuan, retensi, dan kontrol akses yang
sesuai.
