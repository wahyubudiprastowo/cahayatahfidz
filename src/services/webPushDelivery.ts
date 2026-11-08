import { buildPushPayload } from '@block65/webcrypto-web-push';

export function isAllowedPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    return host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' ||
      host === 'web.push.apple.com' || host === 'webpush.push.apple.com' ||
      host.endsWith('.push.apple.com') || host.endsWith('.push.services.mozilla.com') ||
      host.endsWith('.notify.windows.com');
  } catch { return false; }
}

export async function deliverWebPush(
  subscription: { endpoint: string; p256dh: string; auth: string },
  vapid: { publicKey?: string; privateKey?: string; subject?: string },
  message: { title: string; body: string; url: string; tag: string },
  send: typeof fetch = fetch,
): Promise<number> {
  if (!isAllowedPushEndpoint(subscription.endpoint)) throw new Error('Endpoint push tidak diizinkan');
  if (!vapid.publicKey || !vapid.privateKey || !vapid.subject) throw new Error('VAPID belum lengkap');
  const payload = await buildPushPayload(
    { data: { title: message.title, body: message.body, tag: message.tag, data: { url: message.url } }, options: { ttl: 86400 } },
    { endpoint: subscription.endpoint, expirationTime: null, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
    { publicKey: vapid.publicKey, privateKey: vapid.privateKey, subject: vapid.subject },
  );
  const response = await send(subscription.endpoint, payload as RequestInit);
  return response.status;
}
