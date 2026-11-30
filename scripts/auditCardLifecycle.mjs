/** Local regression: GPU recovery, one RAF chain, hearts and legacy child progress. */
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
try{
 const context=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 await page.route('**/cards-3d/*.html?*',async route=>{
  const name=new URL(route.request().url()).pathname.split('/').at(-1);
  let html=readFileSync('public/games/brightoria/cards-3d/'+name,'utf8');
  html=html.replace('    window.__gameReady = true;', `    window.__auditPosition=()=>ctrl&&ctrl.pos?ctrl.pos():null;window.__auditContext=ctx.renderer.getContext().getExtension('WEBGL_lose_context');window.__gameReady=true;`);
  if(name==='kartu-kembar-hijaiyah.html')html=html.replace('  var ctrl = {\n    update: function (dt, t) {', `  window.__auditMiss=()=>{if(lock)return false;const a=cards.find(c=>!c.matched),b=cards.find(c=>!c.matched&&c.pairId!==a.pairId);tapCard(a);tapCard(b);return true;};\n  var ctrl = {\n    update: function (dt, t) {`);
  await route.fulfill({contentType:'text/html',body:html});
 });
 for(const e of JSON.parse(readFileSync('docs/BRIGHTORIA_CARD_IMPORTS.json')).filter(e=>e.family==='cards-3d')){
  await page.goto('http://127.0.0.1:5175/games/brightoria/cards-3d/'+e.file+'?profile=lifecycle');await page.waitForFunction(()=>window.__gameReady);
  await page.getByRole('button',{name:'Mulai',exact:false}).first().tap();await page.locator('.lvl-card').first().tap();await page.waitForTimeout(800);
  assert.equal(await page.locator('.heart.on').count(),5,e.file+' hearts');
  const groups=await page.locator('.hud-left,.hud-mid,.hud-right').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right}}));
  assert(groups.every(r=>r.left>=0&&r.right<=320),e.file+' HUD bounds');assert(groups[0].right<=groups[1].left+1&&groups[1].right<=groups[2].left+1,e.file+' HUD overlap');
  if(['bri-kartu-terbang.html','lembah-kartu-hijaiyah.html'].includes(e.file)){
   const cd=await context.newCDPSession(page),before=await page.evaluate(()=>__auditPosition());
   await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:80,y:420}]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:240,y:420}]});
   await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(500);
   const after=await page.evaluate(()=>__auditPosition());assert(after.x>before.x+.1,e.file+' touch drag');await cd.detach();
  }
  assert.equal(await page.evaluate(()=>typeof window.__ctrl),'undefined');assert.equal(await page.evaluate(()=>typeof __api.solve),'undefined');
  assert(await page.evaluate(()=>!!__auditContext),'WEBGL_lose_context test support');
  await page.evaluate(()=>__auditContext.loseContext());await page.waitForFunction(()=>__cahayaCardPerformance().contextLost);
  const lost=await page.evaluate(()=>__cahayaCardPerformance().frames);await page.waitForTimeout(200);assert.equal(await page.evaluate(()=>__cahayaCardPerformance().frames),lost);
  await page.evaluate(()=>__auditContext.restoreContext());await page.waitForFunction(n=>!__cahayaCardPerformance().contextLost&&__cahayaCardPerformance().frames>n,lost);
  await page.locator('.hud-right button').tap();assert.equal(await page.evaluate(()=>__api.state().muted),true);
  const before=await page.evaluate(()=>{for(let i=0;i<5;i++)document.dispatchEvent(new Event('visibilitychange'));return __cahayaCardPerformance().frames});await page.waitForTimeout(600);
  const delta=await page.evaluate(()=>__cahayaCardPerformance().frames)-before;assert(delta>0&&delta<=22,e.file+' duplicate RAF chain: '+delta);
  assert.equal(await page.evaluate(()=>__api.state().muted),true);console.log('PASS recovery/HUD/hearts',e.file);
 }
 await context.addInitScript(()=>{if(!sessionStorage.getItem('legacy-seeded')){localStorage.setItem('cahaya:cards:cards-3d:bk3d:kembar:profile:legacy-a',JSON.stringify({stars:[2,1,0],best:[28,90,0]}));sessionStorage.setItem('legacy-seeded','1')}});
 const memory='http://127.0.0.1:5175/games/brightoria/cards-3d/kartu-kembar-hijaiyah.html?profile=';
 await page.goto(memory+'legacy-a');await page.waitForFunction(()=>window.__gameReady);assert.deepEqual(await page.evaluate(()=>__api.state().stars),[2,1,0]);
 await page.goto(memory+'legacy-b');await page.waitForFunction(()=>window.__gameReady);assert.deepEqual(await page.evaluate(()=>__api.state().stars),[0,0,0]);assert.equal(await page.evaluate(()=>__api.start(2)),false);
 await page.evaluate(()=>{localStorage.setItem('sentinel','b');localStorage.clear()});
 await page.goto(memory+'legacy-a');await page.waitForFunction(()=>window.__gameReady);assert.deepEqual(await page.evaluate(()=>__api.state().stars),[2,1,0]);assert.deepEqual(await page.evaluate(()=>K3.Store.get('kembar').best),[28,90,0]);
 await page.goto(memory+'negative');await page.waitForFunction(()=>window.__gameReady);await page.getByRole('button',{name:'Mulai',exact:false}).first().tap();await page.locator('.lvl-card').first().tap();
 for(let n=4;n>=0;n--){await page.waitForFunction(()=>__auditMiss());await page.waitForFunction(expected=>document.querySelectorAll('.heart.on').length===expected,n);await page.waitForTimeout(1200)}
 assert.equal(await page.evaluate(()=>__api.phase()),'lost');assert.deepEqual(await page.evaluate(()=>__api.state().stars),[0,0,0]);console.log('PASS legacy stars/best, child isolation, locked start and five-heart loss');
 const phaser='http://127.0.0.1:5175/games/brightoria/cards-v5/kartu-kembar-hijaiyah.html?profile=';
 await page.goto(phaser+'hint-a');await page.locator('#rot-hint.armed').waitFor();assert((await page.locator('#rh-skip').boundingBox()).height>=44);
 await page.locator('#rh-skip').tap();await page.reload();await page.waitForFunction(()=>window.__gameReady);assert.equal(await page.locator('#rot-hint').evaluate(e=>e.classList.contains('armed')),false);
 await page.goto(phaser+'hint-b');await page.locator('#rot-hint.armed').waitFor();await page.setViewportSize({width:740,height:360});await page.waitForFunction(()=>!document.querySelector('#rot-hint').classList.contains('armed'));console.log('PASS landscape hint dismiss/session/profile/rotation');
 await page.waitForFunction(()=>window.__gameReady);await page.waitForTimeout(600);
 const tapCanvas=async(x,y)=>{const r=await page.locator('canvas').boundingBox();await page.touchscreen.tap(r.x+x*r.width/960,r.y+y*r.height/540);await page.waitForTimeout(800)};
 await tapCanvas(219,304);await page.waitForFunction(()=>__memState().phase==='jenjang');await tapCanvas(264,276);await page.waitForFunction(()=>__memState().phase==='game');await page.waitForTimeout(1000);
 await tapCanvas(234,224);await tapCanvas(398,224);await page.waitForFunction(()=>__memState().moves>0);console.log('PASS Phaser native menu/level/card touches without answer hooks');
}finally{await browser.close()}
