/** Run only with an isolated Neon branch URL in TEST_DATABASE_URL. */
import { neon } from '@neondatabase/serverless';
import 'dotenv/config';
import { deliverWebPush, isAllowedPushEndpoint } from '../src/services/webPushDelivery';

const url = process.env.TEST_DATABASE_URL;
if (!url || process.argv[2] !== '--isolated-branch' || new URL(url).hostname === new URL(process.env.DATABASE_URL || url).hostname) throw new Error('Gunakan TEST_DATABASE_URL dari cabang Neon terisolasi dan --isolated-branch.');
const sql = neon(url);
const marker = `codex_push_${Date.now()}`;
const users: string[] = [];
try {
  for (let index = 0; index < 3; index++) {
    const rows = await sql.query(`insert into users (clerk_user_id,email,display_name) values ($1,$2,$3) returning id`, [`${marker}_${index}`, `${marker}_${index}@example.test`, `Test ${index}`]) as { id: string }[];
    users.push(rows[0].id);
  }
  const one = await sql.query(`insert into affiliate_partners (user_id,code,custom_slug) values ($1,'CODEONE','bunda-sarah') returning id`, [users[0]]);
  await sql.query(`insert into affiliate_partners (user_id,code,custom_slug) values ($1,'CODETWO','mitra-dua')`, [users[1]]);
  const alias = await sql.query(`select id,code from affiliate_partners where (upper(code)=upper($1) or lower(custom_slug)=lower($1))`, ['BUNDA-SARAH']);
  if (alias[0]?.id !== one[0].id || alias[0]?.code !== 'CODEONE') throw new Error('Alias referral tidak menemukan kode kanonis.');
  let duplicateRejected = false;
  try { await sql.query(`update affiliate_partners set custom_slug='BUNDA-SARAH' where user_id=$1`, [users[1]]); }
  catch { duplicateRejected = true; }
  if (!duplicateRejected) throw new Error('Slug duplikat diterima.');
  const page1 = await sql.query(`select id from users where clerk_user_id like $1 order by created_at desc,id desc limit 3 offset 0`, [`${marker}%`]);
  const page2 = await sql.query(`select id from users where clerk_user_id like $1 order by created_at desc,id desc limit 3 offset 2`, [`${marker}%`]);
  if (page1.length !== 3 || page2.length !== 1) throw new Error('Pagination SQL tidak sesuai.');
  const pushSub = await sql.query(`insert into push_subscriptions (user_id,endpoint,p256dh,auth) values ($1,$2,'test-key','test-auth') returning id`, [users[0], `https://fcm.googleapis.com/fcm/send/${marker}`]);
  const broadcast = await sql.query(`insert into admin_broadcasts (title,category,audience,content,author_admin,is_push_notification) values ('Uji','feature_update','all','Pesan','Test',true) returning id`);
  for (let attempt = 0; attempt < 2; attempt++) await sql.query(`insert into push_delivery_jobs (broadcast_id,subscription_id) values ($1,$2) on conflict (broadcast_id,subscription_id) do nothing`, [broadcast[0].id, pushSub[0].id]);
  const queued = await sql.query(`select count(*)::int as count from push_delivery_jobs where broadcast_id=$1`, [broadcast[0].id]);
  if (queued[0]?.count !== 1) throw new Error('Satu perangkat menerima job duplikat.');
  if (isAllowedPushEndpoint('https://127.0.0.1/test') || !isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/test')) throw new Error('Validasi endpoint push tidak sesuai.');
  const vapidPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const devicePair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', vapidPair.publicKey));
  const deviceKey = new Uint8Array(await crypto.subtle.exportKey('raw', devicePair.publicKey));
  const privateJwk = await crypto.subtle.exportKey('jwk', vapidPair.privateKey);
  const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
  let encrypted = false;
  const status = await deliverWebPush(
    { endpoint: 'https://fcm.googleapis.com/fcm/send/test', p256dh: b64(deviceKey), auth: b64(crypto.getRandomValues(new Uint8Array(16))) },
    { publicKey: b64(publicKey), privateKey: privateJwk.d, subject: 'mailto:test@example.com' },
    { title: 'Uji', body: 'Pesan', url: '/', tag: 'test' },
    async (_input, init) => {
      encrypted = init?.headers instanceof Headers ? init.headers.get('content-encoding') === 'aes128gcm' : Boolean((init?.headers as Record<string, string>)?.['content-encoding'] === 'aes128gcm');
      return new Response(null, { status: 201 });
    },
  );
  if (!encrypted || status !== 201) throw new Error('Payload Web Push tidak terenkripsi atau respons salah.');
  console.log('PASS: slug alias/unik, pagination SQL, outbox idempotent, endpoint push, payload terenkripsi dan pengiriman tiruan.');
} finally {
  await sql.query(`delete from admin_broadcasts where author_admin='Test' and title='Uji'`);
  for (const id of users) await sql.query(`delete from users where id=$1`, [id]);
}
