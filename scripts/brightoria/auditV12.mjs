/** Browser regression tests. Closure access is injected into intercepted responses only;
 * shipped HTML has no test mutation API. Native update/answer/finish paths remain intact. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
const base=process.env.AUDIT_BASE_URL || 'http://localhost:5175';
const output=process.env.AUDIT_OUTPUT || '/tmp/cahaya-brightoria-v13-browser';mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:392,height:726},isMobile:true,hasTouch:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const names=['pulau-fathah','pulau-kasrah','pulau-dhammah','pulau-sukun','pulau-syaddah','lintasan-mad','kota-al'];
await page.route('**/games/brightoria/*-3d.html?*',async route=>{
 const response=await route.fetch();let body=await response.text();
 const end=body.lastIndexOf('})();');assert.ok(end>0);
 body=body.slice(0,end)+"window.__auditRun = function (code) { return eval(code); };\n"+body.slice(end);
 await route.fulfill({response,body});
});
const run=code=>page.evaluate(code=>window.__auditRun(code),code);
const state=()=>page.evaluate(()=>__gameState());
const storage=()=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
const open=async(name,profile)=>{await page.goto(`${base}/games/brightoria/${name}-3d.html?profile=${profile}`);await page.waitForFunction(()=>typeof __gameState==='function').catch(e=>{throw Error(name+': '+JSON.stringify(errors)+' '+e.message);});};
const advance=async(seconds,auto=false)=>run(`for(var tick=0;tick<${seconds*20} && phase==='playing';tick++){${auto?'window.__autoplay(window.__gameState());':''}update(.05,performance.now()+tick*50);} keys={};`);
const rows=[];
try{
 await open(names[0],'v12-init');await page.evaluate(()=>localStorage.clear());
 for(const name of names){
  await open(name,'v12-practice');
  await run("prog.unlocked=3;prog.stars=[3,2,1];saveProg();best=7;localStorage.setItem('dsh-game-studio:voxel:'+ISLAND.id+':best'+profileSuffix,'7');refreshLevelBar();");
  const before=await storage();
  await page.locator('[data-game-practice]').tap();assert.equal((await state()).phase,'title');
  await page.locator('[data-game-panel] button').filter({hasText:'LEVEL 3'}).tap();
  await page.waitForFunction(()=>__gameState().phase==='playing');
  const started=await state();assert.equal(started.practice,true);assert.equal(started.level,3);assert.equal(started.hearts,null);
  await run('comboUp();comboUp();shieldCount=1;refreshShieldEl();');
  for(const [width,height] of [[320,568],[392,726],[568,320],[726,392],[1280,720]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(100);
   const rects=await page.evaluate(()=>[...document.querySelectorAll('[data-game-target],[data-game-goal],[data-game-timer],[data-game-hint],[data-game-combo],[data-game-shield]')].map(e=>({id:Object.keys(e.dataset).join(),...e.getBoundingClientRect().toJSON()})).filter(r=>r.width&&r.height));
   for(const r of rects)assert.ok(r.left>=-1&&r.right<=width+1&&r.top>=0&&r.bottom<=height,`${name}: ${width} bounds ${JSON.stringify(r)}`);
   for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
    const a=rects[i],b=rects[j];assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,`${name}: ${width} HUD overlap ${a.id}/${b.id}`);
   }
   await page.screenshot({path:`${output}/${name}-${width}-practice.png`});
  }
  await page.setViewportSize({width:392,height:726});
  // Hold the world still to isolate hint input; touch must leave score/lives/hero/keys unchanged.
  await run('keys={};shieldCount=0;refreshShieldEl();');
  const hintBefore=await state();
  for(let count=3;count>=0;count--){await page.locator('[data-game-hint]').tap();assert.equal((await state()).hints,count);}
  await page.locator('[data-game-hint]').tap();assert.equal((await state()).hints,0);
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'BODY');
  const hintAfter=await state();assert.equal(hintAfter.score,hintBefore.score);assert.equal(hintAfter.hearts,null);
  assert.equal(await run("typeof drag !== 'undefined' && Boolean(drag)"),false);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('[data-game-timer]')).display==='none'),false);
  assert.equal(await page.locator('[data-game-timer]').textContent(),'LATIHAN');
  await run('clearPowerups();powerTimer=9999;');
  await advance(220);const advanced=await state();assert.equal(advanced.time,started.time);assert.deepEqual(advanced.enemies,[]);assert.equal(advanced.hearts,null);assert.ok(['playing','won'].includes(advanced.phase),JSON.stringify({name,started,advanced}));if(advanced.phase==='won'){await page.waitForTimeout(700);await page.locator('[data-game-action]').tap();await page.waitForFunction(()=>__gameState().phase==='playing');}
  assert.equal(await run('Boolean(boss)'),false);await run('spawnBoss();');assert.equal(await run('Boolean(boss)'),false,'practice boss guard');
  // Exercise the actual wrong-answer path in two distinct game mechanics.
  if(name==='pulau-dhammah')await run("var bad=balloons.find(function(b){return b!==targetBalloon&&b.state==='rise';});if(!bad)throw Error('No wrong balloon');popBalloon(bad,false);");
  else if(name==='pulau-syaddah')await run("var a=tablets.find(function(t){return t.state==='down';});var b=tablets.find(function(t){return t.state==='down'&&t.char!==a.char;});touchTablet(a);touchTablet(b);var n=wrongOrder.length;touchTablet(tablets.find(function(t){return t!==a&&t!==b;}));if(wrongOrder.length!==n||firstPick)throw Error('Mismatch close guard failed');");
  else {
   const wrongAnswer={
    'pulau-fathah':"var bad=flowers.find(function(f){return f!==targetFlower&&f.state==='open'&&f.growT>=.6;});if(!bad)throw Error('No wrong flower');hero.x=bad.x;hero.z=bad.z;hero.vx=hero.vz=0;update(.05,performance.now());",
    'pulau-kasrah':"var bad=letters.find(function(l){return l!==targetLetter&&l.state!=='buried';});if(!bad)throw Error('No wrong letter');hero.x=bad.x;hero.z=bad.z;hero.y=bad.y-.6;hero.vx=hero.vz=0;update(.05,performance.now());",
    'pulau-sukun':"var bad=crystals.find(function(c){return c!==targetCr&&c.state==='open'&&c.growT>=.6;});if(!bad)throw Error('No wrong crystal');hero.x=bad.x;hero.z=bad.z;hero.vx=hero.vz=0;update(.05,performance.now());",
    'kota-al':"var bad=peeks.find(function(p){return p.riseT>=1&&targetEntry&&p.entry.say!==targetEntry.say;});if(!bad)throw Error('No wrong crate');touchCrate(bad.crate);",
    'lintasan-mad':"var w=waves.find(function(w){return !w.resolved;});if(!w)throw Error('No wrong wave');hero.lane=(w.targetLane+1)%w.lanes.length;hero.x=w.lanes[hero.lane].x;resolveWave(w);"
   }[name];
   await run(wrongAnswer);
  }

  const wrong=await state();assert.ok(wrong.wrong.length);assert.equal(wrong.hearts,null);
  // Accelerated autoplay drives actual game updates and answers. Complete the result boundary
  // separately if the bundled navigation AI gets stuck; never write scores or progress here.
  await run('powerTimer=0;');
  await advance(600,true);const played=await state();
  if(played.phase==='playing'){
   const answer={
    'pulau-fathah':'if(targetFlower)collect(targetFlower);',
    'pulau-kasrah':'if(targetLetter)collect(targetLetter);',
    'pulau-dhammah':'if(targetBalloon)tapBalloonByIndex(targetBalloon.k);',
    'pulau-sukun':"if(targetKind==='crystal'&&targetCr)collect('crystal',targetCr);else if(targetMt)collect('meteor',targetMt);",
    'kota-al':'var targetPeek=peeks.find(function(p){return p.riseT>=1&&targetEntry&&p.entry.say===targetEntry.say;});if(targetPeek)touchCrate(targetPeek.crate);',
    'lintasan-mad':'var w=waves.find(function(w){return !w.resolved;});if(w){hero.lane=w.targetLane;hero.x=w.lanes[w.targetLane].x;resolveWave(w);}',
    'pulau-syaddah':"if(closeTimer<=0){var a=firstPick||tablets.find(function(t){return t.state==='down';});var b=a&&tablets.find(function(t){return t!==a&&t.char===a.char&&t.state==='down';});if(a&&b){if(!firstPick)touchTablet(a);touchTablet(b);}}"
   }[name];
   await run(`keys={};for(var t=0;t<12000&&phase==='playing';t++){${answer}if(phase==='playing')update(.05,performance.now()+t*50);}`);
  }

  const completed=await state();assert.equal(completed.phase,'won');assert.deepEqual(await storage(),before,'practice cannot modify best, stars or unlocks');
  assert.ok(await page.locator('[data-game-panel]').textContent().then(t=>t.includes('Latihan selesai!')&&t.includes('Perlu dilatih:')));
  await page.locator('[data-game-practice]').tap();
  await page.waitForTimeout(650);await page.locator('[data-game-action]').tap();
  assert.equal((await state()).level,3);assert.equal((await state()).practice,false);
  // Practice result retry must keep the same level even with the next-round mode changed.
  await run('finish(false);');await page.locator('[data-game-retry]').tap();
  assert.equal((await state()).level,3);assert.equal((await state()).hints,4);assert.deepEqual((await state()).wrong,[]);
  await page.keyboard.press('p');await page.waitForFunction(()=>__gameState().paused);
  const paused=await state(),pausedFrames=await page.evaluate(()=>__cahayaGamePerformance().frames);
  await page.waitForTimeout(250);assert.equal((await state()).time,paused.time);
  assert.equal(await page.evaluate(()=>__cahayaGamePerformance().frames),pausedFrames,'pause stops the render loop');
  await page.locator('[data-game-action]').tap();assert.equal((await state()).paused,false);
  await open(name,'v12-other-child');const clean=await state();assert.equal(clean.unlocked,1);assert.equal(clean.best,0);assert.deepEqual(clean.stars,[0,0,0]);assert.deepEqual(clean.wrong,[]);
  // Controlled feature fixtures use native handlers, separate from the autoplay/progress check.
  await page.locator('[data-game-action]').tap();
  await run('spawnBoss();');assert.equal(await run('Boolean(boss)'),false,'L1 has no boss');
  await run('start(3);score=bossAtScore();updateBoss(.05,performance.now()/1000);');
  assert.equal(await run('bossHp'),3,'L3 threshold spawns boss');
  await run('bossHit();bossHit();bossHit();');assert.equal(await run('Boolean(boss)'),false);
  assert.equal(await run('bossSpawned'),true);
  await run('start(1);');
  const comboScore=await run('score');await run('comboUp();comboUp();comboUp();');
  assert.equal(await run('score'),comboScore+1);await run("noteWrong('ب');");assert.equal(await run('comboStreak'),0);
  const time=await run('timeLeft');
  for(const kind of ['waktu','poin','perisai']){
   await run(`for(var attempt=0;attempt<50&&!powerups.length;attempt++)spawnPowerup();if(!powerups.length)throw Error('Powerup spawn failed');powerups[0].kind='${kind}';grabPowerup(powerups[0]);`);
  }
  assert.ok(Math.abs(await run('timeLeft')-time-12)<.5,'time powerup adds 12 seconds');
  if(name==='pulau-syaddah')assert.equal(await run('ghostFreeze'),15);
  else {assert.equal(await run('consumeShield()'),0);assert.equal(await run('consumeShield()'),1);}
  assert.deepEqual(await page.evaluate(()=>Object.keys(__v13)),['state'],'debug score mutators are not shipped');
  rows.push({name,completed,completionMethod:played.phase==='won'?'autoplay':'native answer handlers after autoplay',practiceStarted:started,after220Seconds:advanced,autoplay:played.phase,score:played.score,errors:[...errors]});
  assert.deepEqual(errors,[]);console.log('PASS v12/v13',name,'completed:',completed.phase,completed.score,'via',played.phase==='won'?'autoplay':'native answer handlers');
 }
 // Reproduce practice-win -> toggle-off -> primary-action on locked L1, then retry.
 await open('pulau-dhammah','v12-toggle');await page.locator('[data-game-practice]').tap();await page.locator('[data-game-action]').tap();
 await run('finish(true);');await page.locator('[data-game-practice]').tap();await page.waitForTimeout(650);await page.locator('[data-game-action]').tap();
 assert.equal((await state()).level,1);assert.equal((await state()).unlocked,1);
 assert.deepEqual(errors,[]);writeFileSync(`${output}/v12-v13.json`,JSON.stringify({rows,errors},null,2));
}finally{await browser.close();}
