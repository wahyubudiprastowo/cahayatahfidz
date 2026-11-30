/** Local browser integration audit. Use real ADB telemetry for GPU/FPS comparisons. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
const base=process.env.AUDIT_BASE_URL || 'http://localhost:5175';
const output=process.env.AUDIT_OUTPUT || '/tmp/cahaya-brightoria-v12-browser';mkdirSync(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const page=await browser.newPage({viewport:{width:392,height:726},isMobile:true,hasTouch:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const cases=[['pulau-fathah','fathah'],['pulau-kasrah','kasrah'],['pulau-dhammah','dhammah'],['pulau-sukun','sukun-tanwin'],['pulau-syaddah','syaddah'],['lintasan-mad','mad'],['kota-al','alam']];
const rows=[];
const open=async(name,profile)=>{await page.goto(`${base}/games/brightoria/${name}-3d.html?profile=${profile}`);await page.waitForFunction(()=>typeof window.__gameState==='function').catch(error=>{throw new Error(name+': '+error.message+'; page errors: '+JSON.stringify(errors));});};
try{
 for(const [name] of cases){
  console.log('Checking',name);
  await open(name,'ui-qa');await page.waitForTimeout(800);
  for(const [width,height] of [[320,568],[392,726],[726,392],[1280,720]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(50);
   const layout=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,buttons:[...document.querySelectorAll('[data-game-panel] button')].filter(b=>b.getBoundingClientRect().height>0).map(b=>{const r=b.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height};})}));
   assert.equal(layout.overflow,false,`${name} ${width}px horizontal overflow`);
   assert.equal(await page.locator('[data-game-panel] button').filter({visible:true}).count(),5,'three levels, practice, retry, primary action');
   assert.ok(layout.buttons.every(b=>b.left>=-1&&b.right<=width+1&&b.height>=44),`${name} level button sizing`);
  }
  await page.setViewportSize({width:392,height:726});
  await page.screenshot({path:`${output}/${name}-intro.png`});
  await page.locator('[data-game-help] summary').tap();
  assert.equal(await page.evaluate(()=>__gameState().phase),'title');
  assert.equal(await page.locator('[data-game-help]').getAttribute('open'),'');
  await page.locator('[data-game-help] summary').tap();
  await page.locator('[data-game-action]').tap();
  await page.waitForFunction(()=>__gameState().phase==='playing');
  await page.waitForTimeout(400);
  const hud=await page.evaluate(()=>{const t=document.querySelector('[data-game-target]').getBoundingClientRect(),g=document.querySelector('[data-game-goal]').getBoundingClientRect();return {target:t.toJSON(),goal:g.toJSON(),width:innerWidth};});
  if(hud.target.width){assert.ok(hud.target.left>=0&&hud.target.right<=hud.width+1);assert.ok(hud.target.top>=hud.goal.bottom+4,'Target must not cover progress bar');}
  await page.keyboard.press('p');
  await page.waitForFunction(()=>__gameState().paused);
  assert.equal(await page.locator('[data-game-action]').textContent(),'Lanjutkan');
  await page.screenshot({path:`${output}/${name}-pause.png`});
  await page.locator('[data-game-action]').tap();
  await page.waitForFunction(()=>!__gameState().paused);
  const state=await page.evaluate(()=>({state:__gameState(),graphics:__cahayaGamePerformance()}));
  assert.equal(state.state.level,1);assert.equal(state.graphics.auxiliaryContext,false);assert.equal(state.graphics.pixelRatio,1);
  await page.screenshot({path:`${output}/${name}-play.png`});assert.deepEqual(errors,[],name+' runtime errors');rows.push({name,...state});
 }
 // Exercise real round completion via the game's input autoplay, without changing scores.
 await open('pulau-dhammah','progression-qa');await page.locator('[data-game-action]').tap();
 const progression=[];
 for(let round=0;round<3;round++){
  const started=Date.now();
  while(Date.now()-started<60000){await page.evaluate(()=>__autoplay(__gameState()));await page.waitForTimeout(100);if(await page.evaluate(()=>__gameState().phase!=='playing'))break;}
  const state=await page.evaluate(()=>__gameState());assert.equal(state.phase,'won');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('dsh-game-studio:voxel:dhammah:levels:profile:progression-qa')));
  assert.equal(saved.unlocked,Math.min(3,round+2));assert.ok(saved.stars[round]>0);
  const graphics=await page.evaluate(()=>__cahayaGamePerformance());assert.ok(graphics.cardMeshes<=10);assert.equal(graphics.auxiliaryContext,false);
  progression.push({state,saved,graphics});
  if(round<2){await page.waitForTimeout(650);await page.keyboard.press('Enter');await page.waitForFunction(()=>__gameState().phase==='playing');}
 }
 await page.goto(`${base}/games/brightoria/arcade-3d.html?profile=progression-qa`);await page.waitForSelector('.isle');
 assert.equal(await page.locator('.wall:not(.bri-roadgrid) > .isle').count(),7);assert.equal(await page.locator('.isle.done').count(),1);
 await page.goto(`${base}/games/brightoria/arcade-3d.html?profile=clean-qa`);await page.waitForSelector('.isle');
 assert.equal(await page.locator('.wall:not(.bri-roadgrid) > .isle:not(.lock)').count(),7);
 assert.equal(await page.locator('.wall:not(.bri-roadgrid) > .isle:not(.lock)').count(),7);
 await page.locator('.isle').first().tap();await page.waitForSelector('iframe');
 assert.ok((await page.locator('iframe').getAttribute('src')).includes('profile=clean-qa'));
 assert.equal(await page.locator('iframe').getAttribute('srcdoc'),null);
 await open('pulau-dhammah','another-child-qa');assert.equal(await page.evaluate(()=>__gameState().unlocked),1);
 // Validate the corrected long-vowel model through the generated game's exported state.
 await open('lintasan-mad','phonics-qa');await page.keyboard.press('Enter');
 const wave=await page.evaluate(()=>__gameState().waves[0]);
 for(const lane of wave.lanes)assert.ok(lane.say.endsWith(lane.mad==='ا'?'aa':lane.mad==='و'?'uu':'ii'));
 assert.deepEqual(errors,[]);
 writeFileSync(`${output}/browser.json`,JSON.stringify({rows,progression,errors,checks:['four viewport sizes','touch start','three actual wins','lobby completion','canonical frame URL','profile isolation','mad long-vowel generation']},null,2));
 console.log('PASS: seven games, four viewports, touch, three-level completion, stars, map, profile isolation, mad spelling');
}finally{await browser.close();}
