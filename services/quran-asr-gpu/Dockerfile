FROM nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04

ARG MODEL_ID=Abdou/quran-asr-small
ARG MODEL_REVISION=5d36fbd

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    QURAN_ASR_MODEL_ID=${MODEL_ID} \
    QURAN_ASR_MODEL_REVISION=${MODEL_REVISION} \
    QURAN_ASR_MODEL_DIR=/opt/models/quran-asr-small \
    QURAN_ASR_MODEL_FILE=model.int8.onnx \
    QURAN_ASR_TOKENS_FILE=tokens.txt \
    QURAN_ASR_SPELLING_FILE=spelling.json

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-pip ffmpeg libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
RUN python3 -m pip install --upgrade pip \
    && python3 -m pip install -r requirements.txt \
    && python3 -c "from huggingface_hub import snapshot_download; snapshot_download(repo_id='${MODEL_ID}', revision='${MODEL_REVISION}', allow_patterns=['model.int8.onnx','tokens.txt','spelling.json'], local_dir='/opt/models/quran-asr-small')"

COPY app.py ./
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD python3 -c "import os, urllib.request; request = urllib.request.Request('http://127.0.0.1:8000/ready', headers={'Authorization': 'Bearer ' + os.environ['QURAN_ASR_SERVICE_TOKEN']}); urllib.request.urlopen(request, timeout=3)"
CMD ["python3", "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
