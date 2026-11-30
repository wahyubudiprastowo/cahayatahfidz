/** Real lane-area touch, readable faces, and falling cards clear of the HUD after rotation. */
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
try{
 const page=await browser.newPage({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.route('**/cards-3d/hujan-kartu.html?*',async route=>{
  let html=readFileSync('public/games/brightoria/cards-3d/hujan-kartu.html','utf8');
  html=html.replace('  var ctrl = {',`  window.__laneTouch=()=>{const card=cards.find(c=>!c._decoy&&c.node.position.y>4);if(!card)return null;let lane=0;for(let i=1;i<LANES.length;i++)if(Math.abs(LANES[i]-card.node.position.x)<Math.abs(LANES[lane]-card.node.position.x))lane=i;const v=new THREE.Vector3(LANES[lane],2,4.5).project(camera);return{x:(v.x+1)*innerWidth/2,y:(1-v.y)*innerHeight/2}};
  window.__rainRects=()=>cards.map(c=>{const b=new THREE.Box3().setFromObject(c.mesh),ps=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const p=new THREE.Vector3(x,y,z).project(camera);ps.push({x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2})}return{l:Math.min(...ps.map(p=>p.x)),r:Math.max(...ps.map(p=>p.x)),t:Math.min(...ps.map(p=>p.y)),b:Math.max(...ps.map(p=>p.y)),turn:c.node.rotation.y}});
  var ctrl = {`);
  await route.fulfill({contentType:'text/html',body:html});
 });
 await page.goto('http://127.0.0.1:5175/games/brightoria/cards-3d/hujan-kartu.html?profile=lane-touch');await page.waitForFunction(()=>window.__gameReady);
 await page.getByRole('button',{name:'Mulai',exact:false}).tap();await page.locator('.lvl-card').first().tap();await page.waitForFunction(()=>!!__laneTouch());
 const point=await page.evaluate(()=>__laneTouch());assert(point.y>100&&point.y<640);await page.touchscreen.tap(point.x,point.y);await page.waitForFunction(()=>__api.state().score>0);
 console.log('PASS actual lane-area touch catches a card away from the card face');
 for(const [width,height] of [[360,640],[390,844],[740,360],[1280,800]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(250);
  for(let sample=0;sample<6;sample++){
   await page.waitForTimeout(120);
   const data=await page.evaluate(()=>({rects:__rainRects(),hud:document.querySelector('.hud-sub').getBoundingClientRect().bottom}));
   for(const r of data.rects){assert(r.l>=0&&r.r<=width&&r.t>data.hud&&r.b<=height,JSON.stringify({width,height,r,hud:data.hud}));assert(Math.abs(r.turn)<=.15,'Arabic faces must not turn edge-on');}
  }
  console.log('PASS falling-card visibility and readable faces',width,height);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
