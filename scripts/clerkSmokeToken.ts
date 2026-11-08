import { createClerkClient } from '@clerk/backend';

/** The saved JWT only identifies a dedicated smoke session. Mint a fresh
 * short-lived token before each run; never print or persist the new token. */
export async function clerkSmokeToken(name: 'CLERK_TEST_BEARER_TOKEN_FREE' | 'CLERK_TEST_BEARER_TOKEN_PRO'): Promise<string> {
  const configured = process.env[name]?.trim();
  if (!configured) throw new Error(`${name} belum tersedia di .env.`);
  const parts = configured.split('.');
  if (parts.length !== 3) throw new Error(`${name} bukan JWT Clerk yang valid.`);
  let claims: { sid?: string; exp?: number };
  try {
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new Error(`${name} tidak dapat dibaca.`);
  }
  if (!claims.sid) throw new Error(`${name} tidak memiliki session ID.`);
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    if (Number(claims.exp || 0) * 1000 <= Date.now() + 15_000) throw new Error(`${name} sudah hampir kedaluwarsa dan CLERK_SECRET_KEY tidak tersedia.`);
    return configured;
  }
  const clerk = createClerkClient({ secretKey });
  const result = await clerk.sessions.getToken(claims.sid);
  if (!result.jwt) throw new Error(`Sesi Clerk untuk ${name} tidak dapat menerbitkan JWT baru.`);
  return result.jwt;
}
