/** Private projections: important actors/props and mobile/desktop UI must fit. */
import {chromium} from 'playwright-core';
import {readFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const out='/tmp/cahaya-cards-v21-frames';mkdirSync(out,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
const failures=[];
try {
 const page=await browser.newPage({viewport:{width:360,height:640},isMobile:!process.env.DESKTOP,hasTouch:!process.env.DESKTOP});
 await page.route('**/cards-3d/*.html?*',async route=>{
  const f=new URL(route.request().url()).pathname.split('/').at(-1);let html=readFileSync('public/games/brightoria/cards-3d/'+f,'utf8');
  let objects="[['Lumi',bri.node]]";
  if(f==='hujan-kartu.html')objects="[['Lumi',bri.node],...ringGroup.children.map((r,i)=>['lane '+i,r])]";
  if(f==='kota-kalimat-3d.html')objects="[['Lumi',bri.node],['left lamp',lampL],['right lamp',lampR],['RTL sign',sign]]";
  if(f==='lembah-tanwin-3d.html')objects="[['Lumi',bri.node],['left torch',torchL],['right torch',torchR]]";
  html=html.replace('  var ctrl = {',`  window.__auditFrames=()=>(${objects}).map(([name,o])=>{const b=new THREE.Box3().setFromObject(o),ps=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const v=new THREE.Vector3(x,y,z).project(camera);ps.push({x:(v.x+1)*innerWidth/2,y:(1-v.y)*innerHeight/2})}return{name,l:Math.min(...ps.map(p=>p.x)),r:Math.max(...ps.map(p=>p.x)),t:Math.min(...ps.map(p=>p.y)),b:Math.max(...ps.map(p=>p.y))}});\n  var ctrl = {`);
  await route.fulfill({contentType:'text/html',body:html});
 });
 for(const e of JSON.parse(readFileSync('docs/BRIGHTORIA_CARD_IMPORTS.json')).filter(e=>e.family==='cards-3d'&&(!process.env.CARD_FILTER||e.file.includes(process.env.CARD_FILTER)))){
  await page.goto('http://127.0.0.1:5175/games/brightoria/cards-3d/'+e.file+'?profile=v21-frames');await page.waitForFunction(()=>window.__gameReady);
  await page.getByRole('button',{name:'Mulai',exact:false}).first().click();await page.locator('.lvl-card').first().click();
  for(const [width,height] of (process.env.DESKTOP?[[1280,800],[1920,1080]]:[[320,568],[360,640],[390,844],[740,360]])){
   await page.setViewportSize({width,height});await page.waitForTimeout(450);
   const data=await page.evaluate(()=>({actors:__auditFrames(),hud:Math.max(...[...document.querySelectorAll('.hud,.hud-sub')].map(e=>e.getBoundingClientRect().bottom)),overflow:document.documentElement.scrollWidth>innerWidth+1}));
   assert(!data.overflow);
   for(const r of data.actors)if(!(r.l>=0&&r.r<=width&&r.t>data.hud&&r.b<height)){const issue={file:e.file,width,height,r,hud:data.hud};failures.push(issue);console.log('FAIL',JSON.stringify(issue));}
   await page.screenshot({path:`${out}/${e.file}-${width}.png`});console.log('PASS v21 actors/frame',e.file,width,height);
  }
  await page.locator('.hud-left button').click();await page.getByRole('button',{name:'Cara Main',exact:false}).click();
  const howto=page.locator('.panel');await howto.waitFor();const last=howto.locator('button').last();await last.scrollIntoViewIfNeeded();const r=await last.boundingBox();assert(r&&r.y>=0&&r.y+r.height<=await page.evaluate(()=>innerHeight));
 }
assert.deepEqual(failures,[]);
}finally{await browser.close()}
