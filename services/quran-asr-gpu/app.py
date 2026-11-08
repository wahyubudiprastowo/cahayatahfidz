import base64
import json
import os
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import sherpa_onnx
import soundfile as sf
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

MAX_AUDIO_BYTES = 12 * 1024 * 1024
MAX_AUDIO_BASE64_CHARS = 20 * 1024 * 1024
SERVICE_TOKEN = os.getenv("QURAN_ASR_SERVICE_TOKEN", "")
MODEL_ID = os.getenv("QURAN_ASR_MODEL_ID", "Abdou/quran-asr-small")
MODEL_REVISION = os.getenv("QURAN_ASR_MODEL_REVISION", "5d36fbd")
MODEL_DIR = Path(os.getenv("QURAN_ASR_MODEL_DIR", "/opt/models/quran-asr-small"))
MODEL_FILE = os.getenv("QURAN_ASR_MODEL_FILE", "model.int8.onnx")
TOKENS_FILE = os.getenv("QURAN_ASR_TOKENS_FILE", "tokens.txt")
SPELLING_FILE = os.getenv("QURAN_ASR_SPELLING_FILE", "spelling.json")
PROVIDER = os.getenv("QURAN_ASR_PROVIDER", "cuda").lower()
NUM_THREADS = max(1, int(os.getenv("QURAN_ASR_NUM_THREADS", "4")))

app = FastAPI(title="Cahaya Tahfidz Quran ASR", version="quran-asr-v1")


class TranscriptionRequest(BaseModel):
    audioBase64: str = Field(min_length=1)
    mimeType: str = "audio/wav"
    model: str | None = None
    language: str = "ar"
    responseFormat: str = "verbose_json"
    timestampGranularities: list[str] = ["word", "segment"]
    temperature: float = 0.0
    protocolVersion: str = "quran-asr-v1"


def model_path(name: str) -> Path:
    return MODEL_DIR / name


def load_spelling() -> dict[str, str]:
    path = model_path(SPELLING_FILE)
    if not path.is_file():
        return {}
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}


SPELLING = load_spelling()


@lru_cache(maxsize=1)
def get_recognizer() -> sherpa_onnx.OfflineRecognizer:
    model = model_path(MODEL_FILE)
    tokens = model_path(TOKENS_FILE)
    if not model.is_file() or not tokens.is_file():
        raise RuntimeError(f"checkpoint files missing in {MODEL_DIR}")
    return sherpa_onnx.OfflineRecognizer.from_zipformer_ctc(
        model=str(model),
        tokens=str(tokens),
        provider=PROVIDER,
        num_threads=NUM_THREADS,
        decoding_method="greedy_search",
        debug=False,
    )


def check_auth(authorization: str | None) -> None:
    if not SERVICE_TOKEN:
        raise HTTPException(status_code=503, detail="QURAN_ASR_SERVICE_TOKEN is not configured")
    if authorization != f"Bearer {SERVICE_TOKEN}":
        raise HTTPException(status_code=401, detail="invalid service token")


def checkpoint_status() -> dict[str, Any]:
    files = {name: model_path(name).is_file() for name in (MODEL_FILE, TOKENS_FILE, SPELLING_FILE)}
    return {
        "checkpoint": MODEL_ID,
        "revision": MODEL_REVISION,
        "provider": PROVIDER,
        "files": files,
        "ready": all(files[name] for name in (MODEL_FILE, TOKENS_FILE)),
    }


@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "provider": "sherpa-onnx", "modelVersion": f"{MODEL_ID}@{MODEL_REVISION}"}


@app.get("/ready")
def ready() -> dict[str, Any]:
    status = checkpoint_status()
    if not SERVICE_TOKEN or not status["ready"]:
        raise HTTPException(status_code=503, detail={**status, "serviceTokenConfigured": bool(SERVICE_TOKEN)})
    try:
        get_recognizer()
    except Exception as error:
        raise HTTPException(status_code=503, detail={**status, "error": str(error)}) from error
    return {**status, "serviceTokenConfigured": True, "loaded": True}


def decode_audio(audio: bytes) -> np.ndarray:
    with tempfile.TemporaryDirectory() as directory:
        source = Path(directory) / "input.audio"
        converted = Path(directory) / "audio.wav"
        source.write_bytes(audio)
        try:
            subprocess.run(
                ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
                 "-ac", "1", "-ar", "16000", "-f", "wav", str(converted)],
                check=True,
                timeout=30,
                capture_output=True,
            )
        except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
            raise HTTPException(status_code=422, detail="audio_decode_failed") from error
        try:
            samples, sample_rate = sf.read(converted, dtype="float32", always_2d=False)
        except (OSError, RuntimeError) as error:
            raise HTTPException(status_code=422, detail="audio_read_failed") from error
    if sample_rate != 16000:
        raise HTTPException(status_code=422, detail="audio_resample_failed")
    waveform = np.asarray(samples, dtype=np.float32)
    if waveform.ndim > 1:
        waveform = waveform.mean(axis=1)
    if waveform.size == 0 or not np.isfinite(waveform).all():
        raise HTTPException(status_code=422, detail="empty_audio")
    return waveform


def token_words(result: Any) -> list[dict[str, Any]]:
    tokens = [str(item) for item in (getattr(result, "tokens", None) or [])]
    timestamps = [float(item) for item in (getattr(result, "timestamps", None) or [])]
    durations = [float(item) for item in (getattr(result, "durations", None) or [])]
    if not tokens or not timestamps:
        return []
    words: list[dict[str, Any]] = []
    current: list[str] = []
    current_start: float | None = None
    current_end: float | None = None

    def flush() -> None:
        nonlocal current, current_start, current_end
        text = "".join(current).strip()
        if text and current_start is not None and current_end is not None and current_end >= current_start:
            normalized = SPELLING.get(text, text)
            words.append({"word": normalized, "start": round(current_start, 4), "end": round(current_end, 4)})
        current = []
        current_start = None
        current_end = None

    for index, token in enumerate(tokens):
        timestamp = timestamps[index] if index < len(timestamps) else (current_end or 0.0)
        duration = durations[index] if index < len(durations) else 0.0
        if token.startswith("▁") and current:
            flush()
        piece = token.replace("▁", "")
        if not piece:
            continue
        current_start = timestamp if current_start is None else current_start
        next_timestamp = timestamps[index + 1] if index + 1 < len(timestamps) else timestamp + duration
        current_end = max(timestamp + duration, next_timestamp, current_end or timestamp)
        current.append(piece)
    flush()
    return words


def finite_log_probability(result: Any) -> float | None:
    values = []
    for value in (getattr(result, "ys_log_probs", None) or []):
        try:
            number = float(value)
            if np.isfinite(number):
                values.append(number)
        except (TypeError, ValueError):
            continue
    return round(sum(values) / len(values), 4) if values else None


@app.post("/transcribe")
def transcribe(payload: TranscriptionRequest, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    check_auth(authorization)
    if payload.protocolVersion != "quran-asr-v1" or payload.language != "ar":
        raise HTTPException(status_code=400, detail="quran-asr-v1 requires Arabic input")
    if len(payload.audioBase64) > MAX_AUDIO_BASE64_CHARS:
        raise HTTPException(status_code=413, detail="audio exceeds 12 MB")
    try:
        audio = base64.b64decode(payload.audioBase64, validate=True)
    except (ValueError, base64.binascii.Error) as error:
        raise HTTPException(status_code=400, detail="invalid audioBase64") from error
    if not audio or len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="audio exceeds 12 MB")

    waveform = decode_audio(audio)
    try:
        recognizer = get_recognizer()
        stream = recognizer.create_stream()
        stream.accept_waveform(16000, waveform)
        recognizer.decode_stream(stream)
        result = stream.result
    except Exception as error:
        raise HTTPException(status_code=503, detail="quran_asr_inference_failed") from error

    words = token_words(result)
    transcript = " ".join(item["word"] for item in words).strip()
    if not transcript or not words:
        raise HTTPException(status_code=422, detail="no Arabic transcript with timestamps")
    avg_logprob = finite_log_probability(result)
    return {
        "status": "completed",
        "provider": "abdou-quran-asr-small-sherpa",
        "modelVersion": f"{MODEL_ID}@{MODEL_REVISION}",
        "transcript": transcript,
        "words": words,
        "segments": [{"no_speech_prob": None, "avg_logprob": avg_logprob, "compression_ratio": None}],
        "asrConfidence": None,
    }
