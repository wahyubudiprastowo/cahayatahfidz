const RETRYABLE_UPLOAD_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

type TilawahChunkPayload = Record<string, unknown> & {
  metadata?: Record<string, unknown>;
};

type TilawahChunkResponse = {
  response: Response;
  payload: any;
  attempts: number;
};

/**
 * Upload one standalone Tilawah chunk with a bounded, idempotent retry.
 * The server's (session_id, chunk_index, content_sha256) boundary makes a
 * retry safe even when the first response was lost after the server committed.
 */
export async function postTilawahChunk(
  url: string,
  token: string,
  idempotencyKey: string,
  payload: TilawahChunkPayload,
  maxAttempts = 3,
): Promise<TilawahChunkResponse> {
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), payload.metadata?.archiveOnly === true ? 60000 : 20000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          ...payload,
          metadata: {
            ...(payload.metadata || {}),
            uploadAttempt: attempt,
          },
        }),
        signal: controller.signal,
      });
      const responsePayload = await response.json().catch(() => ({}));
      if (response.ok) return { response, payload: responsePayload, attempts: attempt };

      const retryable = RETRYABLE_UPLOAD_STATUSES.has(response.status);
      if (!retryable || attempt === maxAttempts) {
        const message = responsePayload?.error || `Analisis rekaman belum berhasil (HTTP ${response.status}).`;
        const error = new Error(message);
        error.name = retryable ? 'TilawahUploadRetryExhausted' : 'TilawahUploadRejected';
        throw error;
      }
      lastError = new Error(`Tilawah chunk sementara gagal (HTTP ${response.status})`);
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts || (error instanceof Error && error.name === 'TilawahUploadRejected')) throw error;
    } finally {
      clearTimeout(timeout);
    }

    await new Promise((resolve) => setTimeout(resolve, attempt * 250));
  }

  throw lastError instanceof Error ? lastError : new Error('Upload chunk Tilawah gagal.');
}
