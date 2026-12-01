import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, cpSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

// CI validation can build guest fixtures; production deployments require live auth.
if (process.env.CAHAYA_DEPLOY_TARGET === 'production') {
  const { loadEnv } = await import('vite');
  const resolved = { ...loadEnv('production', process.cwd(), ''), ...process.env };
  if (!resolved.VITE_ADMIN_ROUTE?.trim()) throw new Error('Production admin route must be configured before deploying.');
  if (!resolved.VITE_CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_')) {
    throw new Error('Production deployment requires the live Clerk publishable key. Development keys cannot be deployed.');
  }
}

// Retain three previously deployed asset generations for still-open lazy routes.
// Persist this directory between CI runs when deployment does not use this workspace.
const archive = '.cache/cahaya-asset-history';
mkdirSync(archive, { recursive: true });
const files = directory => readdirSync(directory, { withFileTypes: true }).flatMap(item => item.isDirectory() ? files(join(directory, item.name)) : [join(directory, item.name)]);
function archiveCurrentGeneration() {
if (existsSync('dist/index.html') && existsSync('dist/assets')) {
  const id = createHash('sha256').update(readFileSync('dist/index.html')).digest('hex').slice(0, 16);
  const destination = join(archive, id);
  mkdirSync(destination, { recursive: true });
  const current = existsSync('dist/.cahaya-current-assets.json') ? JSON.parse(readFileSync('dist/.cahaya-current-assets.json', 'utf8')) : files('dist/assets').map(file => relative('dist', file));
  for (const path of current) {
    if (!path.startsWith('assets/') || path.includes('..')) throw new Error('Invalid asset history path');
    if (existsSync(join('dist', path))) cpSync(join('dist', path), join(destination, path), { recursive: true });
  }
  writeFileSync(join(destination, 'generation.json'), JSON.stringify({ at: Date.now() }));
}
}
archiveCurrentGeneration();
const generations = readdirSync(archive).filter(name => /^[a-f0-9]{16}$/.test(name)).sort((a, b) => JSON.parse(readFileSync(join(archive,b,'generation.json'))).at - JSON.parse(readFileSync(join(archive,a,'generation.json'))).at);
for (const name of generations.slice(3)) rmSync(join(archive, name), { recursive: true });
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'inherit' });
writeFileSync('dist/.cahaya-current-assets.json', JSON.stringify(files('dist/assets').map(file => relative('dist', file))));
// Fresh CI starts without dist: save this build so its assets survive the next checkout.
archiveCurrentGeneration();
for (const name of generations.slice(0,3)) if (existsSync(join(archive,name,'assets'))) cpSync(join(archive,name,'assets'), 'dist/assets', { recursive:true, force:false });
execFileSync(process.execPath, ['scripts/stampServiceWorker.mjs'], { stdio:'inherit' });
