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
 const source=file==='arcade-3d.html'?scripts.filter(m=>!m[1].includes('application/json')).map(m=>m[2]).join('\n'):scripts.at(-1)[2];
 if(file==='arcade-3d.html'){
  assert.ok(Buffer.byteLength(html)<75000,'No duplicated runtime/game payloads');
  const data=JSON.parse(scripts.find(m=>m[1].includes('application/json'))[2]);
  assert.equal(data.games.length,7);assert.deepEqual(data.runtimes,{});
  for(const g of data.games){assert.ok(g.pid);assert.ok(g.url.startsWith('/games/brightoria/'));assert.ok(g.url.endsWith('?v=20261130-19'));assert.equal(g.html,undefined);}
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
  assert.ok(source.includes('var hints = 4;'));
  assert.ok(!source.includes('window.__renderSlots(190)'), 'Title portraits must not create a second WebGL renderer');
  assert.ok(source.includes("compactAction.dataset.gameAction = 'true'"));
  assert.ok(source.includes("event.target.closest('button, details, summary, a')"));
  assert.ok(source.includes('fixed ? 0.8 : 0.68'));
  assert.ok(source.includes("card.style.touchAction = 'pan-y'"));
  if(file==='lintasan-mad-3d.html'){assert.ok(source.includes('MAD_LETTERS[mi].tail + MAD_LETTERS[mi].tail'));assert.ok(source.includes('spellMad(combo)'));}
  if(file==='pulau-syaddah-3d.html'){assert.ok(!source.includes("+ ISLAND.pairsPerRound + ' pasangan'"));assert.ok(source.includes('if (closeTimer > 0 && closers.length) return;'));}
  assert.ok(source.includes("billboardCards();"),file+' cards face the camera');
  assert.ok(source.includes("if (practice) { timerEl.textContent = 'LATIHAN'; }"));
  assert.ok(source.includes("if (!practice) timeLeft = Math.max(0, timeLeft - dt)"));
  assert.ok(source.includes("phase === 'won' && !roundPractice"));
  assert.ok(source.includes('wrongLog = {}; wrongOrder = [];'));
  assert.ok(!source.match(/hearts = practice \? 99/), 'Practice has no finite life pool');
  assert.ok(source.includes('hearts: practice ? null :'));
  for(const loss of source.matchAll(/hearts -= [^;]+;/g))assert.ok(source.slice(loss.index-15,loss.index).endsWith('if (!practice) '),file+' all life loss guarded');
  assert.ok(source.includes("if (paused || phase !== 'playing') { showToast('Bantuan"));
  assert.ok(source.includes('if (hints <= 0)'));
  assert.ok(source.includes("previewEl.style.pointerEvents = 'none'"));
  assert.ok(source.includes("practiceBtn.setAttribute('aria-pressed', String(practice))"));
  assert.ok(source.includes('new ResizeObserver(positionCompactHud)'));
  const finish=source.match(/function finish\(won\) \{([\s\S]*?)\n  }/)[1];
  assert.ok(finish.indexOf('if (practice)')<finish.indexOf('saveProg()'));
  assert.ok(finish.indexOf('return;')<finish.indexOf('if (won)'));
  assert.ok(source.includes("if (practice || levelNum !== 3 || phase !== 'playing' || boss || bossSpawned) return;"));
  assert.ok(!source.includes('up: function () { comboUp();'),'No public score mutation API');
  assert.ok(source.includes('updatePowerups(dt, now / 1000)'));
  assert.ok(source.includes('updateBoss(dt, now / 1000)'));
  assert.ok(source.includes('cardTexCache[key].dispose()'));
  if(file==='kota-al-3d.html')assert.ok(!source.match(/function refreshLetters\(\)[\s\S]*?Math.round\(crate.x\)/));
  if(file==='pulau-kasrah-3d.html')assert.ok(source.includes("makeLetterCard(l.char + ISLAND.markChar, 4.7)"));
  // Only explicit editor rendering may create a secondary WebGL context.
  for(const m of source.matchAll(/try \{ post\(\{ type: 'renders', renders: renderSlots\(256\)/g))assert.ok(source.slice(m.index-90,m.index).includes('GAME.studioPreview !== true'),file+' editor guard');
 }
 console.log('PASS',file);
}
