/** Test-only projections: visible cards must clear the HUD and one another. */
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
try{
 const page=await browser.newPage({viewport:process.env.BOARD_LANDSCAPE_FIRST?{width:740,height:360}:{width:360,height:764},isMobile:true,hasTouch:true});
 await page.route('**/cards-3d/kartu-kembar-hijaiyah.html?*',async route=>{
  let html=readFileSync('public/games/brightoria/cards-3d/kartu-kembar-hijaiyah.html','utf8');
  html=html.replace('    window.__gameReady = true;', '    window.__auditSolve=()=>ctrl.solve();window.__gameReady=true;');
  html=html.replace('  var ctrl = {\n    update: function (dt, t) {', `  window.__auditBoard=()=>cards.filter(c=>!c.matched).map(c=>{const b=new THREE.Box3().setFromObject(c.mesh), pts=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const p=new THREE.Vector3(x,y,z).project(camera);pts.push({x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2})}const center=b.getCenter(new THREE.Vector3()),ray=new THREE.Raycaster();ray.camera=camera;ray.set(camera.position,center.sub(camera.position).normalize());const hit=ray.intersectObjects(world.children,true).find(h=>{if(!h.object.isMesh)return false;for(let a=h.object;a;a=a.parent)if(!a.visible)return false;const m=Array.isArray(h.object.material)?h.object.material[h.face.materialIndex]:h.object.material;return m&&m.visible&&m.opacity>.2});return{visible:hit?.object===c.mesh,left:Math.min(...pts.map(p=>p.x)),right:Math.max(...pts.map(p=>p.x)),top:Math.min(...pts.map(p=>p.y)),bottom:Math.max(...pts.map(p=>p.y))}});\n  var ctrl = {\n    update: function (dt, t) {`);
  await route.fulfill({contentType:'text/html',body:html});
 });
 await page.goto('http://127.0.0.1:5175/games/brightoria/cards-3d/kartu-kembar-hijaiyah.html?profile=layout-audit');await page.waitForFunction(()=>window.__gameReady);
 await page.getByRole('button',{name:'Mulai',exact:false}).tap();await page.locator('.lvl-card').first().tap();
 for(let level=0;level<3;level++){
  await page.waitForTimeout(1800);
  for(const [width,height] of [[320,568],[360,764],[740,360]]){
   await page.setViewportSize({width,height});await page.waitForTimeout(600);await page.evaluate(()=>{dispatchEvent(new Event('resize'));dispatchEvent(new Event('orientationchange'))});await page.waitForTimeout(100);
   const {rects,hud}=await page.evaluate(()=>({rects:__auditBoard(),hud:Math.max(...[...document.querySelectorAll('.hud,.hud-sub')].map(e=>e.getBoundingClientRect().bottom))}));
   assert.equal(rects.length,6+level*2);
   for(const r of rects)assert(r.visible&&r.right-r.left>=38&&r.bottom-r.top>=44&&r.left>=0&&r.right<=width&&r.top>hud&&r.bottom<height,JSON.stringify({level,width,r,hud}));
   for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert(Math.min(a.right,b.right)<=Math.max(a.left,b.left)||Math.min(a.bottom,b.bottom)<=Math.max(a.top,b.top),'overlapping card targets');}
   console.log('PASS board',level+1,width,height);
  }
  for(let attempt=0;attempt<180&&await page.evaluate(()=>__api.phase()==='playing');attempt++){await page.evaluate(()=>__auditSolve());await page.waitForTimeout(150);}
  assert.equal(await page.evaluate(()=>__api.phase()),'won');
  if(level<2)await page.getByRole('button',{name:'Tingkat Berikutnya',exact:false}).tap();
 }
}finally{await browser.close()}
