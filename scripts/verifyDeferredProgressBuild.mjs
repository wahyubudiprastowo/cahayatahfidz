import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

const assets = resolve('dist/assets');
const files = JSON.parse(readFileSync('dist/.cahaya-current-assets.json', 'utf8')).map(file => file.split('/').pop());
const entry = readFileSync('dist/index.html', 'utf8').match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
assert(entry, 'Build the production assets before running this check');
const roots = [resolve('dist' + entry), ...files.filter(f => /^(BerandaHome|AkunHome)-.*\.js$/.test(f)).map(f => resolve(assets, f))];
assert.equal(roots.length, 3, 'Check entry, dashboard and account entry points');

for (const root of roots) {
  const seen = new Set();
  function visit(file) {
    if (seen.has(file)) return;
    seen.add(file);
    assert(!/(?:charts-vendor|progress-charts)-/.test(file), `Closed charts are eager dependencies of ${root}: ${file}`);
    const source = readFileSync(file, 'utf8');
    // Vite's minified ESM output: include static imports, exclude import().
    for (const match of source.matchAll(/(?:^|;)\s*import\s*(?:[\w\s*{},$]+from\s*)?["'](\.[^"']+\.js)["']/g)) visit(resolve(dirname(file), match[1]));
  }
  visit(root);
  process.stdout.write(`Deferred chart dependency graph passed: ${root.split('/').pop()} (${seen.size} static chunks)\n`);
}
