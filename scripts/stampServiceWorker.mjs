// Give each changed app/game release a new worker revision, including public HTML.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const source = readFileSync(join(root, 'public/sw.js'), 'utf8');
const digest = createHash('sha256').update(source).update(readFileSync(join(root, 'dist/index.html')));
function includeDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const filename = join(directory, entry.name);
    if (entry.isDirectory()) includeDirectory(filename);
    else digest.update(filename.slice(root.length)).update(readFileSync(filename));
  }
}
includeDirectory(join(root, 'public'));
const revision = `tahfiz-anak-v9-${digest.digest('hex').slice(0, 16)}`;
const stamped = source.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = '${revision}';`);
if (stamped === source) throw new Error('Service worker cache marker missing');
writeFileSync(join(root, 'dist/sw.js'), stamped);
process.stdout.write(`Service worker revision: ${revision}\n`);
