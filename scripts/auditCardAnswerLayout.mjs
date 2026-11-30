/** Duel answer targets must be readable, separate, and clear of foreground objects. */
import {chromium} from 'playwright-core';import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
try{
 const page=await browser.newPage({viewport:{width:360,height:764},isMobile:true,hasTouch:true});
 await page.route('**/cards-3d/duel-harakat.html?*',async route=>{
  let html=readFileSync('public/games/brightoria/cards-3d/duel-harakat.html','utf8');
  html=html.replace('  var ctrl = {\n    update: function (dt, t) {',`  window.__auditChoices=()=>{const rect=o=>{const b=new THREE.Box3().setFromObject(o),ps=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const p=new THREE.Vector3(x,y,z).project(camera);ps.push({x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2})}return{l:Math.min(...ps.map(p=>p.x)),r:Math.max(...ps.map(p=>p.x)),t:Math.min(...ps.map(p=>p.y)),b:Math.max(...ps.map(p=>p.y))}};return{target:qCard.text,requested:K3.letterWith(qBase.ch,qCorrect),correct:answers.findIndex(c=>c._hk===qCorrect),answers:answers.map(c=>rect(c.mesh)),occluders:[rect(qCard.mesh),rect(bri.node)]}};\n  var ctrl = {\n    update: function (dt, t) {`);
  await route.fulfill({contentType:'text/html',body:html});
 });
 await page.goto('http://127.0.0.1:5175/games/brightoria/cards-3d/duel-harakat.html?profile=answer-layout');await page.waitForFunction(()=>window.__gameReady);await page.getByRole('button',{name:'Mulai',exact:false}).tap();await page.locator('.lvl-card').first().tap();
 assert.equal(await page.evaluate(()=>__auditChoices().target),await page.evaluate(()=>__auditChoices().requested),'question must identify the requested harakat');
 assert.equal(await page.locator('.hud-sub .t-arab').innerText(),'HP');assert((await page.locator('.hud-sub .t-name').innerText()).includes('60/60'));
 const overlaps=(a,b)=>Math.min(a.r,b.r)>Math.max(a.l,b.l)&&Math.min(a.b,b.b)>Math.max(a.t,b.t);
 for(const [width,height] of [[320,568],[360,764],[740,360]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(1200);
  const {answers,occluders,hud}=await page.evaluate(()=>({...__auditChoices(),hud:Math.max(...[...document.querySelectorAll('.hud,.hud-sub')].map(e=>e.getBoundingClientRect().bottom))}));
  assert.equal(answers.length,3);for(const a of answers){assert(a.l>=0&&a.r<=width&&a.t>hud&&a.b<height,JSON.stringify({width,height,a,hud}));assert(a.r-a.l>=38&&a.b-a.t>=44,'small answer target');for(const o of occluders)assert(!overlaps(a,o),JSON.stringify({width,height,a,o}));}
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)assert(!overlaps(answers[i],answers[j]));console.log('PASS duel answer layout',width,height);
 }
 const chosen=await page.evaluate(()=>{const s=__auditChoices();return s.answers[s.correct]});await page.touchscreen.tap((chosen.l+chosen.r)/2,(chosen.t+chosen.b)/2);await page.waitForFunction(()=>__api.state().score===15);assert((await page.locator('.hud-sub .t-name').innerText()).includes('40/60'));console.log('PASS visible harakat cue, real answer touch and HP update');
}finally{await browser.close()}
