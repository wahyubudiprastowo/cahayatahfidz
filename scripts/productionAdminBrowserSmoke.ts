/** Read-only production admin navigation with a short-lived Clerk CLI actor session. */
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';

const email = process.argv[2];
const route = process.env.VITE_ADMIN_ROUTE;
const base = 'https://cahayatahfidz.brightacademy.sch.id';
if (!email || !route) throw new Error('Email admin uji dan VITE_ADMIN_ROUTE wajib tersedia.');
const apps = JSON.parse(execFileSync('npx', ['-y', 'clerk@latest', 'apps', 'list', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })) as Array<{ application_id: string; instances: Array<{ publishable_key: string; environment_type: string }> }>;
const app = apps.find(item => item.instances.some(instance => instance.environment_type === 'production' && instance.publishable_key === process.env.VITE_CLERK_PUBLISHABLE_KEY));
if (!app) throw new Error('Aplikasi Clerk production tidak cocok dengan publishable key lokal.');
const raw = execFileSync('npx', ['-y', 'clerk@latest', 'impersonate', email, '--app', app.application_id, '--instance', 'prod', '--expires-in', '600', '--print', '--yes'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const signInUrl = raw.match(/https:\/\/[^\s]+/)?.[0];
if (!signInUrl) throw new Error('Clerk CLI tidak menghasilkan URL impersonasi.');
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const pageErrors: string[] = [];
page.on('pageerror', error => pageErrors.push(error.message.slice(0, 160)));
try {
  await page.goto(signInUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3500);
  await page.goto(`${base}/#/${route}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('#admin-section-select').waitFor({ timeout: 45000 });
  const tabs = [
    'users_overview', 'payments_tracking', 'fraud_detection', 'security_passwords',
    'active_subscriptions', 'affiliate_stats', 'audit_logs', 'broadcast_announcements', 'reports_analytics',
  ];
  for (const tab of tabs) {
    await page.locator('#admin-section-select').selectOption(tab);
    await page.waitForTimeout(350);
    const selected = await page.locator('#admin-section-select').inputValue();
    if (selected !== tab) throw new Error(`Menu ${tab} tidak dapat dipilih.`);
    const body = await page.locator('body').innerText();
    if (body.includes('Sesi Clerk belum aktif') || body.includes('Akses admin ditolak')) throw new Error(`Akses menu ${tab} ditolak.`);
    console.log(`PASS menu ${tab}`);
  }
  await page.locator('#admin-section-select').selectOption('broadcast_announcements');
  const daily = page.getByRole('button', { name: /Kalimat Penyemangat Harian/ }).first();
  if (await daily.count()) { await daily.click(); console.log('PASS submenu penyemangat harian'); }
  await page.locator('#admin-section-select').selectOption('users_overview');
  const close = page.getByRole('button', { name: 'Tutup portal admin' });
  await close.click();
  if (await page.locator('#admin-section-select').isVisible().catch(() => false)) throw new Error('Tombol tutup portal gagal.');
  console.log('PASS tutup portal admin');
  if (pageErrors.length) throw new Error(`Browser error: ${pageErrors.join(' | ')}`);
} finally { await context.close(); await browser.close(); }
