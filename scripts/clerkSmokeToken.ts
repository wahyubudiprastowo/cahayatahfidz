import crypto from 'node:crypto';

/**
 * Generates a short-lived cg1. HMAC-SHA256 direct session token for smoke scripts
 * without depending on Clerk.
 */
export async function clerkSmokeToken(userId: string): Promise<string> {
  const secret = process.env.GOOGLE_SESSION_SECRET || process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error('GOOGLE_SESSION_SECRET / CLERK_SECRET_KEY is required for smoke token');
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      email: `${userId}@smoke.local`,
      name: 'Smoke Test User',
      exp: Date.now() + 10 * 60 * 1000,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `cg1.${payload}.${sig}`;
}
