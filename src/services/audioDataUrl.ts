/** Accept MediaRecorder MIME parameters such as audio/webm;codecs=opus. */
export function audioBase64Payload(value: string): string | null {
  return /^data:audio\/[a-z0-9.+-]+(?:;[^;,]+)*;base64,([A-Za-z0-9+/=\s]+)$/i.exec(value)?.[1]?.replace(/\s/g, '') || null;
}
