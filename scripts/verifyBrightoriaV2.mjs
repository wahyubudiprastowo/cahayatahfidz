/** Guard the existing GPU/input budgets when integrating exported game updates. */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseSync} from 'rolldown/utils';
const dir='public/games/brightoria';
const protectedRuntime=JSON.parse(readFileSync('docs/BRIGHTORIA_V2_PROTECTED_RUNTIME.json','utf8'));
const hash=s=>createHash('sha256').update(s).digest('hex');
for(const file of readdirSync(dir).filter(f=>f.endsWith('.html'))){
 const html=readFileSync(`${dir}/${file}`,'utf8');
 assert.match(html,/<html lang="id"/);
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
 for(const m of scripts){if(m[1].includes('application/json'))continue;assert.equal(parseSync(file,m[2]).errors.length,0,file+' parses');}
 const source=scripts.at(-1)[2];
 if(file==='arcade-3d.html'){
  assert.ok(Buffer.byteLength(html)<75000,'No duplicated runtime/game payloads');
  const data=JSON.parse(scripts.find(m=>m[1].includes('application/json'))[2]);
  assert.equal(data.games.length,7);assert.deepEqual(data.runtimes,{});
  for(const g of data.games){assert.ok(g.pid);assert.ok(g.url.startsWith('/games/brightoria/'));assert.equal(g.html,undefined);}
  assert.ok(!source.includes('srcdoc'));
  assert.match(source,/CAHAYA_OPEN_GAME/);assert.match(source,/syncIslandProgress\(\)/);
  assert.ok(!source.includes('(p.unlocked | 0) > 3'));
 }else{
  assert.equal(hash(scripts[0][2]),protectedRuntime[file].runtimeSha256,'Three runtime remains byte-identical');
  assert.equal(hash(scripts[1][2]),protectedRuntime[file].metadataSha256,'Embedded art and metadata remain byte-identical');
  if(protectedRuntime[file].inputDirection)assert.ok(source.includes(protectedRuntime[file].inputDirection),'Screen-aligned input math is unchanged');
  for(const guard of ['antialias: !mobileQuality',(file==='pulau-dhammah-3d.html'?'renderer.shadowMap.enabled = false':'renderer.shadowMap.enabled = !mobileQuality'),'mobileQuality ? 1 : Math.min(2','1000 / 30 - 1','document.hidden || paused','GAME.studioPreview !== true','renderFrames++','textureScale = mobileQuality ? 0.5 : 1','CARD_MESHES.splice(cardIndex, 1)','profileSuffix','card.style.boxSizing','b.disabled = !open'])assert.ok(source.includes(guard),`${file}: ${guard}`);
  assert.ok(!source.includes("var seq = ['3', '2', '1'"),'No new startup countdown latency');
  assert.match(source,/var LEVELS =/);
  assert.ok(source.includes("compactAction.dataset.gameAction = 'true'"));
  assert.ok(source.includes("event.target.closest('button, details, summary, a')"));
  assert.ok(source.includes('fixed ? 0.8 : 0.68'));
  assert.ok(source.includes("card.style.touchAction = 'pan-y'"));
  if(file==='lintasan-mad-3d.html'){assert.ok(source.includes('MAD_LETTERS[mi].tail + MAD_LETTERS[mi].tail'));assert.ok(source.includes('spellMad(combo)'));}
  if(file==='pulau-syaddah-3d.html'){assert.ok(!source.includes("+ ISLAND.pairsPerRound + ' pasangan'"));assert.ok(source.includes('if (closeTimer > 0 && closers.length) return;'));}
  // Only explicit editor rendering may create a secondary WebGL context.
  for(const m of source.matchAll(/try \{ post\(\{ type: 'renders', renders: renderSlots\(256\)/g))assert.ok(source.slice(m.index-90,m.index).includes('GAME.studioPreview !== true'),file+' editor guard');
 }
 console.log('PASS',file);
}
