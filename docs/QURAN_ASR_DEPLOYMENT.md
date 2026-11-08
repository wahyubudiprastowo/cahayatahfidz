# Quran ASR deployment gate

## Status

Checkpoint yang dipilih: `Abdou/quran-asr-small@5d36fbd` (MIT), memakai
`model.int8.onnx` dan `sherpa-onnx`. Service siap dibangun pada host NVIDIA GPU,
tetapi belum dideploy karena project belum memiliki host GPU/registry/domain dan
credential service yang dapat dipakai dari workspace ini.

## Deployment operator

```bash
export QURAN_ASR_SERVICE_TOKEN="$(openssl rand -hex 32)"
docker compose -f services/quran-asr-gpu/docker-compose.yml up --build -d
curl http://GPU_HOST:8000/health
curl http://GPU_HOST:8000/ready
```

`/ready` wajib `loaded: true`, checkpoint `Abdou/quran-asr-small`, revision
`5d36fbd`, dan provider `cuda`. Setelah itu pasang URL/token di Worker sebagai
`QURAN_ASR_ENGINE_URL` dan `QURAN_ASR_ENGINE_TOKEN`. Biarkan
`QURAN_ASR_ENGINE_MODE=prefer` selama benchmark; jangan gunakan `only` sebelum
gate lokal lulus.

Preflight sebelum remote deployment:

```bash
docker compose -f services/quran-asr-gpu/docker-compose.yml config
nvidia-smi
```

Jika `nvidia-smi` gagal, jangan menjalankan service dengan `cuda` dan jangan
mengubah Worker ke `prefer`; gunakan host GPU yang memiliki CUDA, container
runtime NVIDIA, network private/HTTPS, dan secret token.

## Gate sebelum production

1. Benchmark audio berizin dengan reference ayat yang benar.
2. Laporkan WER/CER, exact match, p50/p95 latency, dan error rate.
3. Pecah hasil menurut suara anak, noise, aksen, tempo lambat, waqaf panjang,
   pengulangan, loncat ayat, dan membaca mundur.
4. Jalankan authenticated E2E Free/PRO dan reconnect realtime.
5. Review false positive/negative oleh guru.
6. Tetap `not_scored` untuk tajwid/makhraj dan tetap tanpa reward/mastery AI.
