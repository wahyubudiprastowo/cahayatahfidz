import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const origin = 'https://cahaya.example';
const listeners = new Map();
const stores = new Map();
let online = true;
let status = 200;
const keyFor = request => new URL(typeof request === 'string' ? request : request.url, origin).href;
const cache = name => {
  if (!stores.has(name)) stores.set(name, new Map());
  const entries = stores.get(name);
  return { put: async (request, response) => entries.set(keyFor(request), response), addAll: async () => {} };
};
const cacheStorage = {
  open: async name => cache(name), keys: async () => [...stores.keys()],
  delete: async name => stores.delete(name),
  match: async request => {
    for (const entries of stores.values()) if (entries.has(keyFor(request))) return entries.get(keyFor(request)).clone();
  },
};
const context = vm.createContext({
  URL, Response, location: { origin }, caches: cacheStorage,
  self: { addEventListener: (name, callback) => listeners.set(name, callback), clients: { claim: async () => {} } },
  fetch: async (request, options) => {
    if (!online) throw new Error('Offline');
    const path = new URL(request.url, origin).pathname;
    if (path === '/' || path === '/index.html') assert.equal(options?.cache, 'no-store', 'Updated HTML must bypass stale browser HTTP cache');
    return new Response(path.startsWith('/games/') ? 'GAME HTML' : 'APP HTML', { status });
  },
});
vm.runInContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), context);
async function request(path, mode = 'navigate') {
  let response;
  const pending = [];
  listeners.get('fetch')({
    request: { method: 'GET', url: new URL(path, origin).href, mode },
    respondWith: promise => { response = promise; }, waitUntil: promise => pending.push(promise),
  });
  const result = await response;
  await Promise.all(pending);
  return result;
}

assert.equal(await (await request('/')).text(), 'APP HTML');
assert.equal(await (await request('/games/brightoria/pulau-fathah-3d?v=test')).text(), 'GAME HTML');
online = false;
assert.equal(await (await request('/')).text(), 'APP HTML', 'Game navigation must not replace the offline app shell');
assert.equal(await (await request('/games/brightoria/pulau-fathah-3d?v=test')).text(), 'GAME HTML');
assert.equal((await request('/games/unknown')).type, 'error', 'Missing game must not return the app shell');
assert.equal(await request('/api/account'), undefined, 'API requests must bypass the SW');
assert.equal(await request('https://other.example/'), undefined, 'Other origins must bypass the SW');
online = true;
status = 500;
assert.equal((await request('/')).status, 500);
online = false;
assert.equal(await (await request('/')).text(), 'APP HTML', 'Server error must not poison the offline shell');
cache('unrelated-cache');
cache('tahfiz-anak-v8-old');
let activation;
listeners.get('activate')({ waitUntil: promise => { activation = promise; } });
await activation;
assert(stores.has('unrelated-cache'), 'Preserve other origin caches');
assert(!stores.has('tahfiz-anak-v8-old'));
process.stdout.write('Service worker routing, offline shell/game isolation, API bypass and cache ownership passed\n');

// Exercise actual click handlers: canonical actions, prayer destinations,
// external URL rejection, and app tabs versus standalone game tabs.
let message, opened, focused;
context.clients = {
  matchAll: async () => [{ url: origin + '/', postMessage: value => { message = value; }, focus: async () => { focused = true; } }],
  openWindow: async url => { opened = url; },
};
async function clickNotification(url, action = '') {
  let pending;
  message = opened = focused = undefined;
  listeners.get('notificationclick')({ action, notification: { data: { url }, close() {} }, waitUntil: promise => { pending = promise; } });
  await pending;
  return message?.data.url || opened;
}
assert.equal(await clickNotification('/#murojaah'), '/#/tahfiz/murojaah');
assert.equal(await clickNotification('/', 'open_murojaah'), '/#/tahfiz/murojaah');
assert.equal(await clickNotification('/', 'view_calendar'), '/#/calendar');
assert.equal(await clickNotification('/#/ibadah'), '/#/ibadah');
assert.equal(await clickNotification('https://elsewhere.example/'), '/#/beranda');
assert.equal(await clickNotification('http://['), '/#/beranda');
context.clients.matchAll = async () => [{ url: origin + '/games/standalone.html', focus: async () => { throw Error('Do not steal focus into a standalone game'); } }];
assert.equal(await clickNotification('/#/ibadah'), '/#/ibadah');
assert.equal(opened, '/#/ibadah');
console.log('Web notification clicks: canonical routes, prayer target, external rejection and standalone-game fallback passed.');
