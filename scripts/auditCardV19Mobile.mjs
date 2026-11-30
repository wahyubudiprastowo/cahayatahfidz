/** Local private fixtures: v19 mobile target geometry, RTL order and real answer touches. */
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
try{
 const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
 await page.route('**/cards-3d/*.html?*',async route=>{
  const file=new URL(route.request().url()).pathname;let html=readFileSync('public'+file,'utf8');
  const city=file.includes('kalimat'),factory=file.includes('pabrik');
  const expr=city?'cards.map(c=>c.mesh)':factory?'binMeshes.map(b=>b.children[1])':'cabins.map(c=>c.userData.card.mesh)';
  html=html.replace('    window.__gameReady = true;','    window.__auditSolve=()=>ctrl.solve();window.__gameReady=true;');
  html=html.replace('  var ctrl = {',`  window.__auditV19=()=>{const rect=o=>{const b=new THREE.Box3().setFromObject(o),ps=[];for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){const v=new THREE.Vector3(x,y,z).project(camera);ps.push({x:(v.x+1)*innerWidth/2,y:(1-v.y)*innerHeight/2})}return{l:Math.min(...ps.map(p=>p.x)),r:Math.max(...ps.map(p=>p.x)),t:Math.min(...ps.map(p=>p.y)),b:Math.max(...ps.map(p=>p.y))}};const targets=(${expr});const visible=targets.map(o=>{o.updateWorldMatrix(true,false);const center=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()),ray=new THREE.Raycaster();ray.camera=camera;ray.set(camera.position,center.sub(camera.position).normalize());const hit=ray.intersectObjects(world.children,true).find(h=>{if(!h.object.isMesh)return false;for(let a=h.object;a;a=a.parent)if(!a.visible)return false;const mat=Array.isArray(h.object.material)?h.object.material[h.face.materialIndex]:h.object.material;return mat&&mat.visible&&mat.opacity>.2});return hit?.object===o});return{visible,rects:targets.map(rect),${city?'correct:cards.findIndex(c=>c._letter===WORDS[conf.words[wi]].letters[filled]),slots:slotMeshes.map(s=>s.x),word:wi,filled:filled':factory?'':'correct:cabins.findIndex(c=>c.userData.card._tw.key===curTw.key)'}}};\n  var ctrl = {`);
  if(!city&&!factory)html=html.replace('      for (var cb2 = 0;', '      if(window.__auditAngle!==undefined)wheelG.rotation.z=window.__auditAngle;\n      for (var cb2 = 0;');
  await route.fulfill({contentType:'text/html',body:html});
 });
 const overlap=(a,b)=>Math.min(a.r,b.r)>Math.max(a.l,b.l)+1&&Math.min(a.b,b.b)>Math.max(a.t,b.t)+1;
 for(const game of ['kota-kalimat-3d','lembah-tanwin-3d','pabrik-kartu-bri'].filter(g=>!process.env.CARD_FILTER||g.includes(process.env.CARD_FILTER))){
  await page.goto(`http://127.0.0.1:5175/games/brightoria/cards-3d/${game}.html?profile=v19-layout`);await page.waitForFunction(()=>window.__gameReady);
  await page.getByRole('button',{name:'Mulai',exact:false}).tap();await page.locator('.lvl-card').first().tap();
  const levels=game==='kota-kalimat-3d'?3:1;
  for(let level=0;level<levels;level++){
   await page.waitForTimeout(1000);
   if(game==='kota-kalimat-3d'&&level===2){for(let n=0;n<600&&await page.evaluate(()=>__auditV19().word<3);n++){await page.evaluate(()=>__auditSolve());await page.waitForTimeout(150)}await page.waitForFunction(()=>{const s=__auditV19();return s.word===3&&s.filled===0&&s.rects.length===6},{},{timeout:15000});assert.equal((await page.evaluate(()=>__auditV19())).rects.length,6);}
   for(const [width,height] of [[320,568],[360,764],[740,360]]){
    await page.setViewportSize({width,height});await page.waitForTimeout(250);
    for(let angle=0;angle<(game==='lembah-tanwin-3d'?12:1);angle++){
     await page.evaluate(a=>window.__auditAngle=a*Math.PI/6,angle);await page.waitForTimeout(65);
     const s=await page.evaluate(()=>({...__auditV19(),hud:Math.max(...[...document.querySelectorAll('.hud,.hud-sub')].map(e=>e.getBoundingClientRect().bottom))}));
     assert(s.visible.every(Boolean),JSON.stringify({game,level,width,height,angle,visible:s.visible}));
     for(const r of s.rects){assert(r.l>=0&&r.r<=width&&r.t>s.hud&&r.b<height,JSON.stringify({game,level,width,height,angle,r,hud:s.hud}));assert(r.r-r.l>=38&&r.b-r.t>=44,JSON.stringify({game,level,width,r}));}
     for(let i=0;i<s.rects.length;i++)for(let j=i+1;j<s.rects.length;j++)assert(!overlap(s.rects[i],s.rects[j]),JSON.stringify({game,level,width,angle,rects:s.rects}));
     if(s.slots)assert(s.slots.every((x,i)=>!i||x<s.slots[i-1]),'Arabic slots must run right to left');
    }
    console.log('PASS v19 targets',game,level+1,width,height);
   }
   if(level===0&&game!=='pabrik-kartu-bri'){
    const s=await page.evaluate(()=>__auditV19()),r=s.rects[s.correct];const before=await page.evaluate(()=>__api.state().score);await page.touchscreen.tap((r.l+r.r)/2,(r.t+r.b)/2);await page.waitForFunction(n=>__api.state().score>n,before);console.log('PASS real answer touch',game);
   }
   if(level<levels-1){for(let n=0;n<600&&await page.evaluate(()=>__api.phase()==='playing');n++){await page.evaluate(()=>__auditSolve());await page.waitForTimeout(100)}assert.equal(await page.evaluate(()=>__api.phase()),'won');await page.getByRole('button',{name:'Tingkat Berikutnya',exact:false}).tap();}
  }
 }
}finally{await browser.close()}
