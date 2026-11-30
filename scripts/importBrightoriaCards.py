"""Adapt the authorized card ZIP exports; engines/fonts are deduplicated by content.
Usage: python3 scripts/importBrightoriaCards.py <Kartu-3D-root> <Full-Source-root>
Native-engine sources are retained separately; only runnable HTML is published.
"""
from pathlib import Path
import sys,re,hashlib,json,base64,shutil,subprocess
root=Path(__file__).resolve().parents[1]; out=root/'public/games/brightoria';shared=out/'shared';shared.mkdir(exist_ok=True)
bootstrap='''<script>
(function(){
 var profile=encodeURIComponent(new URLSearchParams(location.search).get('profile')||'guest');
 var family=document.documentElement.dataset.cardFamily;
 var prefix='cahaya:cards:'+family+':';var suffix=':profile:'+profile;
 var get=Storage.prototype.getItem,set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
 Storage.prototype.getItem=function(k){return get.call(this,prefix+k+suffix)};
 Storage.prototype.setItem=function(k,v){return set.call(this,prefix+k+suffix,v)};
 Storage.prototype.removeItem=function(k){return remove.call(this,prefix+k+suffix)};
 Storage.prototype.clear=function(){for(var i=this.length-1;i>=0;i--){var k=this.key(i);if(k.indexOf(prefix)===0&&k.endsWith(suffix))remove.call(this,k)}};
 window.__cahayaCards={mobile:matchMedia('(pointer:coarse)').matches||innerWidth<1024,frames:0};
 document.addEventListener('visibilitychange',function(){if(document.hidden){document.activeElement&&document.activeElement.blur();window.dispatchEvent(new Event('blur'))}});
})();</script>'''
css='''<style>
html,body{width:100%;height:100%;margin:0;overflow:hidden}button{min-height:44px;touch-action:manipulation}button:focus-visible{outline:3px solid #0aa;outline-offset:2px}
.panel{box-sizing:border-box!important;max-width:min(92vw,440px)!important;max-height:calc(100dvh - 20px)!important;overflow-y:auto!important;touch-action:pan-y;padding:16px!important}
.menu-title,.panel-title{font-size:clamp(20px,5vw,30px)!important}.hud{box-sizing:border-box} .btn{font-size:13px!important}.lvl-card{min-height:64px!important}.level-desc,.menu-tagline,.panel-sub{font-size:13px!important}
.hud{transform:translateZ(0);will-change:transform;top:calc(6px + env(safe-area-inset-top));left:6px;right:6px;padding:0!important;gap:4px!important;flex-wrap:nowrap!important}
.hud-left{flex:1 1 0;min-width:0}.hud-left,.hud-mid,.hud-right{gap:4px!important;min-width:0}
.hud-mid{position:static;transform:none;flex:none}.hud-right{flex:none;margin-left:0}
.hud .btn{min-width:44px;min-height:44px;font-size:12px!important;padding:4px 6px!important}
.hud .pill{font-size:11px!important;padding:4px 5px!important}.hud .pill-lvl{flex:1;min-width:0;max-width:none}.hud .pill-score{min-width:26px;box-sizing:border-box}
.hud .hearts{font-size:12px;padding:3px 4px;gap:1px}.hud .heart{font-size:12px}
.hud-sub{top:calc(54px + env(safe-area-inset-top));left:6px;right:6px;width:auto;max-width:none;transform:translateZ(0);will-change:transform;gap:5px;flex-wrap:wrap}
.hud-sub .t-name{font-size:12px;line-height:1.25}
.hud-sub .pill-target{max-width:100%;flex-wrap:wrap;font-size:12px;padding:4px 8px}.hud-sub .bars{min-width:48px;max-width:120px;flex:1}.hud-sub .bar{width:100%}
.panel{min-width:0!important}.levels{min-width:0;width:100%}.lvl-card{width:100%;gap:8px;padding:10px}.lvl-info{min-width:0}.lvl-name,.lvl-desc,.lvl-meta{overflow-wrap:anywhere}.lvl-stars{max-width:70px;font-size:11px}

@media(max-height:430px){.panel{padding:10px!important}.menu-title,.panel-title{margin:4px 0!important}.menu-foot{display:none}.hud{padding:0!important}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important}}
</style>'''
csp="<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' data: blob:; worker-src 'self' blob:;\">"
def asset(data,ext):
 name=hashlib.sha256(data).hexdigest()[:20]+ext;(shared/name).write_bytes(data);return '/games/brightoria/shared/'+name
source21=(Path(sys.argv[1])/'src3d/build_v21.py').exists()
legacy_source=(Path(sys.argv[2])/'phaser').exists()
manifest=[] if legacy_source else [e for e in json.loads((root/'docs/BRIGHTORIA_CARD_IMPORTS.json').read_text()) if e['family']=='cards-v5']
hooks={} if legacy_source else json.loads((root/'scripts/fixtures/brightoriaCardHooks.json').read_text())
for family,path in [('cards-3d',Path(sys.argv[1])),('cards-v5',Path(sys.argv[2]))]:
 dest=out/family;dest.mkdir(exist_ok=True)
 files=list(path.glob('*.html')) if family=='cards-3d' else list((path/'phaser').glob('*.html'))+list((path/'opengame').glob('*.html'))
 for p in sorted(files):
  if p.name.startswith('arcade'):continue
  html=p.read_text(); scripts=list(re.finditer(r'<script\b([^>]*)>(.*?)</script>',html,re.S));patches=[]
  for m in scripts:
   code=m[2]
   if len(code)>500000:
    url=asset(code.encode(),'.js');patches.append((m.start(),m.end(),'<script src="'+url+'"></script>'));continue
   if 'window.K3_FONT_URLS=' in code:
    code=re.sub(r'data:font/woff2;base64,([A-Za-z0-9+/=]+)',lambda m:asset(base64.b64decode(m[1]),'.woff2'),code)
   elif 'window.K3_FONTS=' in code:
    fonts={k:asset(base64.b64decode(v),'.woff2') for k,v in re.findall(r"(amiri|n4|n7):'([^']+)'",code)}
    assert len(fonts)==3;code='window.K3_FONT_URLS='+json.dumps(fonts)+';'
   elif source21 and 'window.__cahayaCards={mobile:' in code and len(code)<1000:
    code='' # The scoped bootstrap above initializes this exactly once.
   else:
    code=code.replace('Brightoria','Cahaya Tahfidz').replace('BRIGHTORIA','CAHAYA TAHFIDZ');code=re.sub(r'\bBri\b','Lumi',code);code=code.replace('Offline \\u2022 tanpa internet \\u2022 progres tersimpan otomatis', 'Progres tersimpan di perangkat ini')
    if 'var PREFIX =' in code:
     code=code.replace("return d && d.stars ? d : { stars: [0, 0, 0], best: [0, 0, 0] };", "return d && Array.isArray(d.stars) ? {stars:[0,1,2].map(function(i){return Math.max(0,Math.min(3,d.stars[i]|0))}),best:[0,1,2].map(function(i){return Math.max(0,Number(d.best&&d.best[i])||0)})} : {stars:[0,0,0],best:[0,0,0]};")
     code=code.replace("var c = makeCanvas(W, H), g = c.getContext('2d');", "var texScale=window.__cahayaCards.mobile ? 0.5 : 1; var c = makeCanvas(W*texScale, H*texScale), g = c.getContext('2d');g.scale(texScale,texScale);")
     code=code.replace("var b64 = (window.K3_FONTS || {})[keys[i]];", "var b64 = (window.K3_FONT_URLS || {})[keys[i]];").replace("'url(data:' + defs[i][1] + ';base64,' + b64 + ')'", "'url(' + b64 + ')'")
     code=code.replace('antialias: true, alpha: true','antialias: !window.__cahayaCards.mobile, alpha: true').replace('renderer.shadowMap.enabled = true','renderer.shadowMap.enabled = !window.__cahayaCards.mobile')
    code=code.replace('if (a >= 1) camera.fov = BASE_FOV;', 'if (camera.userData.fixedBoardFov || a >= 1) camera.fov = BASE_FOV;')
    code=code.replace('var tx = threat.position.x + (threat.position.x >= 0 ? -3.1 : 3.1);', 'var threatPos=threat.position || threat.node.position; var tx = threatPos.x + (threatPos.x >= 0 ? -3.1 : 3.1);')
    if source21 and 'function makeHud(levelName)' in code:
     code=code.replace("muteBtn.innerHTML = muted ? '\\u266A\\u0336' : '\\u266A';", "muteBtn.textContent=muted?'Diam':'\\u266A';muteBtn.setAttribute('aria-pressed',String(muted));muteBtn.setAttribute('aria-label',muted?'Nyalakan suara':'Matikan suara');")
     code=code.replace("var scorePill = el('div', 'pill pill-score'", "lvlPill.dataset.levelName=levelName||'';var scorePill = el('div', 'pill pill-score'")
     code=code.replace('    setupInput();', "    setupInput();window.addEventListener('resize',function(){var p=document.querySelector('.pill-lvl');if(p)p.textContent=shortLevel(p.dataset.levelName);});")
    if source21 and p.name=='duel-harakat.html':
     code=code.replace('camera.position.set(camBase.x, camBase.y + Math.sin(t * 0.5) * 0.12, camBase.z);', 'camBase.z=innerWidth>innerHeight?20:14;camLook.y=innerWidth>innerHeight?3.5:4.6;camera.position.set(camBase.x, camBase.y + Math.sin(t * 0.5) * 0.12, camBase.z);')
    if source21 and p.name=='hujan-kartu.html':
     code=code.replace('camBase.set(0, 7.6, 12.8);', 'camBase.set(0, 7.6, 16.4);')
     code=code.replace('card.node.rotation.y += dt * 0.6;', 'card.node.rotation.y = Math.sin(t*0.8+card._ph)*0.14;')
     code=code.replace("var spawnY = 12.5, vpCache = '';", "var spawnY = 12.5, vpCache = '', refitCards=true;")
     code=code.replace('  function spawnCard() {', """  function fitFallingCard(card) {
    camera.updateMatrixWorld(true);
    var strip=document.querySelector('.hud-sub'), limit=(strip?strip.getBoundingClientRect().bottom:80)+12;
    var half=Math.max(.6,K3.halfWidthAt(camera,4.5,camBase.z)-.9), v=new THREE.Vector3();
    card.node.position.x=K3.clamp(card.node.position.x,-half,half);
    for(var step=0;step<40;step++){
      v.set(card.node.position.x,card.node.position.y+.95,4.5).project(camera);
      if((1-v.y)*innerHeight/2>=limit)break;
      card.node.position.y-=.25;
    }
  }
  function spawnCard() {""")
     code=code.replace('    cards.push(card);', '    fitFallingCard(card);cards.push(card);')
     code=code.replace('  function frameCamera() {', '  function frameCamera() {refitCards=true;')
     code=code.replace('      camera.lookAt(camLook);', '      camera.lookAt(camLook);if(refitCards){for(var fi=0;fi<cards.length;fi++)fitFallingCard(cards[fi]);refitCards=false;}')

    if source21 and p.name=='kartu-kembar-hijaiyah.html':
     code=code.replace('Math.min(2.35,', 'Math.min(2.0,')
     code=code.replace('Math.min(2.9,Math.max(1.8,halfBri-1.1))','6.6').replace('portraitBri?-1.5:4.6','portraitBri?-1.5:-6').replace('portraitBri?-1.4:4.6','portraitBri?-1.4:-5.9')
     code=code.replace('table.position.set(0,boardBottomY-2.18,-1.1);', 'table.position.set(0,boardBottomY-2.18,-1.1);if(portraitBri){bri.node.position.set(2.3,boardBottomY,-2.8);briShadow.position.set(2.3,boardBottomY+.05,-2.8);}')
     code=code.replace('var card = K3.makeCard3D(deck[i].t, deck[i].k, state.cardSize || CARD_SIZE);', 'var card = K3.makeCard3D(deck[i].t, deck[i].k, state.cardSize || CARD_SIZE);card._layoutSize=state.cardSize||CARD_SIZE;')
     code=code.replace('cards[ri].slot.set(newSlots[ri].x,newSlots[ri].y,newSlots[ri].z);', 'var ratio=state.cardSize/cards[ri]._layoutSize;cards[ri].mesh.geometry.scale(ratio,ratio,1);cards[ri]._layoutSize=state.cardSize;cards[ri].slot.set(newSlots[ri].x,newSlots[ri].y,newSlots[ri].z);')
    if source21 and p.name=='kartu-fantasi-bri.html':
     code=code.replace('var radius = c.ambient ? 14 : 13;', 'var radius = c.ambient ? 14 : innerWidth>innerHeight?14.5:13;')
    if source21 and p.name=='kota-kalimat-3d.html':
     code=code.replace('camLook.y=cardRows>1?5.6:3.8;camera.position.set', 'camBase.z=innerWidth>innerHeight?20:12.6;camLook.y=cardRows>1?(innerWidth>innerHeight?4.8:5.6):3.8;camera.position.set')
     code=code.replace('klx = kPortrait ? 2.8 : 4.6;', 'klx = kPortrait ? 2.2 : 4.6;bri.node.position.z=2.3;briShadow.position.z=2.4;')
    if source21 and p.name=='lembah-tanwin-3d.html':
     code=code.replace('ttx = tPortrait ? 3.2 : 5.6;', 'ttx = tPortrait ? 2.6 : 5.6;bri.node.position.z=tPortrait?4.6:-4;briShadow.position.z=tPortrait?4.6:-3.9;torchL.position.z=torchR.position.z=tPortrait?3.4:-1;')
    if not source21:
     if family=='cards-3d' and p.name=='duel-harakat.html':
      # The source orbit still puts the center answer behind the question/mascot.
      code=code.replace("'arab', 1.6);", "'arab', 1.8);")
      code=code.replace("qCard = K3.makeCard3D(qBase.ch, 'arab', 2.0);", "qCard = K3.makeCard3D(K3.letterWith(qBase.ch,qCorrect), 'arab', 2.0);")
      code=code.replace('Lihat huruf di altar tengah, misalnya ب.', 'Lihat huruf dan harakat pada kartu soal di altar tengah.')
      code=code.replace('card.orbit = { ang: ang, r: 3.2, ph: i * 2.1 };','card.orbit = { ang: ang, r: 3.4, slot: slots[i], ph: i * 2.1 };')
      code=code.replace('card.node.position.set(Math.cos(a) * card.orbit.r, 3.85 + Math.sin(t * 1.6 + card.orbit.ph) * 0.16, Math.sin(a) * card.orbit.r * 0.3);','card.node.position.set((card.orbit.slot-1)*2.4, 6.2 + Math.sin(t * 1.6 + card.orbit.ph) * 0.08, 1.6);')
      code=code.replace('new THREE.Vector3(0, 6.8, 12.8), camLook = new THREE.Vector3(0, 2.8, -0.5)', 'new THREE.Vector3(0, 9, 14), camLook = new THREE.Vector3(0, 4.6, -0.5)')
      code=code.replace('drawHp(hpObj, monHp, M.hp, M.name);', "drawHp(hpObj, monHp, M.hp, M.name);if(!c.ambient){hpSprite.visible=false;c.hud.setTarget('<span class=t-arab>HP</span><span class=t-name>'+M.name+' '+Math.max(0,monHp)+'/'+M.hp+'</span>');}")
     if family=='cards-3d' and p.name=='pabrik-kartu-bri.html':
      code=code.replace('new THREE.PlaneGeometry(1.15, 1.45)', 'new THREE.PlaneGeometry(1.15, 1.6)').replace('sign.position.set(0, 0.8, 1.05);', 'sign.position.set(0, 2.3, 2.2);')
     if family=='cards-3d' and p.name=='lembah-tanwin-3d.html':
      code=code.replace("'arab', 1.62)", "'arab', 2.04)")
      code=code.replace('card.node.position.y = -0.75;', 'card.node.position.set(0,-0.75,1.2);')
      code=code.replace('camera.position.set(camBase.x + sway,', 'camBase.z=innerWidth>innerHeight?17:14.8;camLook.y=innerWidth>innerHeight?6.8:5.5;camera.position.set(camBase.x + sway,')
     if family=='cards-3d' and p.name=='kota-kalimat-3d.html':
      code=code.replace('3 kata pendek', '4 kata pendek')
      code=code.replace('var cards = [];', 'var cards = [], cardRows=1;').replace('var n = pool.length;', 'var n = pool.length;cardRows=Math.ceil(n/3);')
      code=code.replace("'arab', 1.34)", "'arab', 1.9)")
      code=code.replace('var x = (k - (n - 1) / 2) * 1.5;', 'var cols=Math.min(3,n), row=Math.floor(k/cols), rowCount=Math.min(cols,n-row*cols); var x=(k%cols-(rowCount-1)/2)*2.2;')
      code=code.replace('card.node.position.set(Math.max(-4.2, Math.min(4.2, x)), 3.35, -3.1);', 'card.node.position.set(x,3.35+row*2.5,1.0);card._rowY=3.5+row*2.5;')
      code=code.replace('{ y: 3.5 }, 0.5', '{ y: card._rowY }, 0.5')
      code=code.replace('cn.position.y = 3.5 + Math.sin', 'cn.position.y = cards[k2]._rowY + Math.sin')
      code=code.replace('new THREE.Vector3(0, 2.5, -0.8)', 'new THREE.Vector3(0, 3.8, -0.8)')
      code=code.replace('camera.position.set(camBase.x + sway,', 'camLook.y=cardRows>1?5.6:3.8;camera.position.set(camBase.x + sway,')
      code=code.replace('while (slotRow.children.length) slotRow.remove(slotRow.children[0]);', "slotRow.traverse(function(o){if(o.material&&o.material.map)o.material.map.dispose();});K3.disposeGroup(slotRow);while(slotRow.children.length)slotRow.remove(slotRow.children[0]);")
     if family=='cards-3d' and p.name=='kartu-kembar-hijaiyah.html' and 'function layout(n)' in code:
      # Keep cards above the table and give every row a separate screen band.
      begin=code.index('  function layout(n) {');end=code.index('  function spawnCards',begin)
      code=code[:begin]+"""  function layout(n) {
     var portrait=innerHeight>innerWidth;
     var cols=portrait?2:n<=4?2:n<=6?3:4;
     var rows=Math.ceil(n/cols), out=[];
     camera.userData.fixedBoardFov=true;camera.fov=38;camera.updateProjectionMatrix();
     var distance=portrait?Math.max(20,rows*4.8):14;
     var hudEl=document.querySelector('.hud'), hudBottom=hudEl?hudEl.getBoundingClientRect().bottom:0;
     var missionEl=document.querySelector('.hud-sub');if(missionEl)hudBottom=Math.max(hudBottom,missionEl.getBoundingClientRect().bottom);
     var uiOffset=Math.tan(19*Math.PI/180)*distance*(hudBottom+12)/innerHeight;
     camLook.set(0,3.65+(rows-1)*1.1+uiOffset,0);
     camBase.set(0,camLook.y+2,distance);
     for(var i=0;i<n;i++)out.push({x:(i%cols-(cols-1)/2)*2.45,y:3.65+(rows-1-Math.floor(i/cols))*2.2,z:0});
     state.viewport=innerWidth+'x'+innerHeight;
     return out;
   }
 """+code[end:]
      code=code.replace('card.node.position.set(spots[i].x, 4.3, spots[i].z);', 'card.node.position.set(spots[i].x, spots[i].y+1, spots[i].z);').replace('new THREE.Vector3(spots[i].x, 3.22, spots[i].z)', 'new THREE.Vector3(spots[i].x, spots[i].y, spots[i].z)').replace('card.setBaseY(3.22);','card.setBaseY(spots[i].y);')
      code=code.replace('    update: function (dt, t) {\n      bri.update(dt, t);', """    update: function (dt, t) {
       if(!c.ambient && state.viewport!==innerWidth+'x'+innerHeight){
         var newSlots=layout(cards.length);
         for(var ri=0;ri<cards.length;ri++)if(!cards[ri].matched){cards[ri].slot.set(newSlots[ri].x,newSlots[ri].y,newSlots[ri].z);cards[ri].node.position.copy(cards[ri].slot);cards[ri].setBaseY(newSlots[ri].y);}
       }
       bri.update(dt, t);""")
    if 'function define(cfg)' in code and 'var t0 = performance.now();' in code:
     loop_start=code.index('    var t0 = performance.now();')
     loop_end=code.index('    window.__api = {',loop_start)
     code=code[:loop_start]+"""    var t0 = performance.now(), frameId = 0, contextLost = false;
    function loop() {
      frameId=0;
      if(document.hidden || contextLost){loop._next=0;return;}
      frameId=requestAnimationFrame(loop);
      var frameMs=performance.now(), t=frameMs/1000;
      if(window.__cahayaCards.mobile){
        if(frameMs<(loop._next||0)-0.5)return;
        var interval=1000/30;
        loop._next=frameMs+interval-((frameMs-(loop._next||frameMs))%interval);
      }
      var dt=Math.min(.05,(frameMs-(loop._last||t0))/1000);loop._last=frameMs;
      try{if(ctrl)ctrl.update(dt,t);}catch(e){console.error(e);}
      K3.TW.update(dt);K3.FX.update(dt,ctx.camera,t);
      ctx.renderer.render(ctx.scene,ctx.camera);window.__cahayaCards.frames++;
    }
    function stopRendering(){if(frameId)cancelAnimationFrame(frameId);frameId=0;loop._next=0;}
    function resumeRendering(){
      if(document.hidden || contextLost)return;
      loop._last=performance.now();loop._next=0;
      try{K3.wakeAudio();}catch(e){}
      if(!frameId)frameId=requestAnimationFrame(loop);
    }
    document.addEventListener('visibilitychange',function(){if(document.hidden)stopRendering();else resumeRendering();});
    ctx.canvas.addEventListener('webglcontextlost',function(e){e.preventDefault();contextLost=true;stopRendering();});
    ctx.canvas.addEventListener('webglcontextrestored',function(){contextLost=false;resumeRendering();});
    window.addEventListener('pageshow',resumeRendering);
    resumeRendering();
"""+code[loop_end:]
     code=code.replace('  if (!ambient) { window.__ctrl = ctrl; }', '')
     code=code.replace("      solve: function () { return ctrl && ctrl.solve ? ctrl.solve() : false; },",'')
     code=code.replace("start: function (i) { startLevel(typeof i === 'number' ? i : 0, false); },", "start: function(i){i=typeof i==='number'?i:0;if(i<0||i>2||i%1||i>0&&!K3.Store.starsOf(CFG.id)[i-1])return false;startLevel(i,false);},")
     code=code.replace('    window.__gameReady = true;', '''    window.__cahayaCardPerformance=function(){return {frames:window.__cahayaCards.frames,pixelRatio:ctx.renderer.getPixelRatio(),calls:ctx.renderer.info.render.calls,triangles:ctx.renderer.info.render.triangles,contextLost:ctx.renderer.getContext().isContextLost(),geometries:ctx.renderer.info.memory.geometries,textures:ctx.renderer.info.memory.textures}};
    window.__gameReady = true;''')
     code=code.replace("      lc.addEventListener('click', function () {", "      lc.setAttribute('aria-disabled', String(locked));\n      lc.addEventListener('click', function () {")
     code=code.replace("  if (levelIdx < CFG.levels.length - 1) {", "  if (levelIdx < CFG.levels.length - 1 && K3.Store.starsOf(CFG.id)[levelIdx] > 0) {")
    if not source21:
     code=code.replace('Math.min(2, window.devicePixelRatio || 1)','window.__cahayaCards.mobile ? 1 : Math.min(2, window.devicePixelRatio || 1)')
    # Phaser renders at the existing mobile budget and shares its compiled engine.
    if 'if(window.__cahayaCards.muted)return;' not in code:code=code.replace('var c = ac(); if (!c) return;', 'if(window.__cahayaCards.muted)return; var c = ac(); if (!c) return;')
    if 'window.__cahayaCards.muted = muted;' not in code:code=code.replace('muted = !muted;', 'muted = !muted; window.__cahayaCards.muted = muted;')
    code=code.replace('type: Phaser.AUTO,', 'type: Phaser.AUTO, fps:{target:window.__cahayaCards.mobile?30:60}, resolution:window.__cahayaCards.mobile?Math.min(1,innerWidth/W,innerHeight/H):1,')
    code=code.replace('render: { antialias: true }','render: { antialias: !window.__cahayaCards.mobile }')
    if 'function animate()' in code and 'renderer.render(scene3, camera)' in code:
     code=code.replace('antialias: true','antialias: !window.__cahayaCards.mobile').replace('Math.min(window.devicePixelRatio || 1, 2)','window.__cahayaCards.mobile ? 1 : Math.min(window.devicePixelRatio || 1, 2)')
     code=code.replace('  var now = performance.now() / 1000;', '''  var now = performance.now() / 1000;
  if(document.hidden || (window.__cahayaCards.mobile && now-(animate._rendered||0)<1/30-.001)){if(document.hidden)lastT=now;return}animate._rendered=now;''')
     code=code.replace('  renderer.render(scene3, camera);','  renderer.render(scene3, camera);window.__cahayaCards.frames++;')
   if family=='cards-v5':
    js=r"""import{parseSync}from'rolldown/utils';let s='';for await(const c of process.stdin)s+=c;const{program,errors}=parseSync('game.js',s);if(errors.length)throw Error(JSON.stringify(errors));const hits=[];function walk(n){if(!n||typeof n!=='object')return;if(n.type==='ExpressionStatement'&&/^window\.__/.test(s.slice(n.start,n.end))&&!/^window\.__(?:\w*State|gameReady|cahaya\w*)\s*=/.test(s.slice(n.start,n.end)))hits.push([n.start,n.end,s.slice(n.start,n.end)]);for(const v of Object.values(n)){if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v)}}walk(program);process.stdout.write(JSON.stringify(hits));"""
    spans=json.loads(subprocess.check_output(['node','--input-type=module','-e',js],input=code.encode(),cwd=root))
    slots=[{'start':a,'end':b,'marker':'/* CAHAYA_QA_SLOT_'+str(i)+' */','code':value} for i,(a,b,value) in enumerate(spans)]
    if slots: hooks[family+'/'+p.name]=slots
    encoded=code.encode('utf-16-le')
    for slot in sorted(slots,key=lambda x:x['start'],reverse=True):encoded=encoded[:slot['start']*2]+slot['marker'].encode('utf-16-le')+encoded[slot['end']*2:]
    code=encoded.decode('utf-16-le')
   patches.append((m.start(2),m.end(2),code))
  for a,b,value in sorted(patches,reverse=True):html=html[:a]+value+html[b:]
  html=re.sub(r'url\([\'"]?data:font/woff2;base64,([A-Za-z0-9+/=]+)[\'"]?\)',lambda m:'url('+asset(base64.b64decode(m[1]),'.woff2')+')',html)
  html=re.sub(r'<meta\s+charset=[^>]+>','',html,flags=re.I)
  html=html.replace('<html lang="id">','<html lang="id" data-card-family="'+family+'">').replace('<head>','<head><meta charset="utf-8">'+csp+bootstrap)
  html=html.replace('</head>',css+'</head>').replace('Brightoria','Cahaya Tahfidz').replace('BRIGHTORIA','CAHAYA TAHFIDZ')
  html=html.replace(r'\u1F512', '🔒')
  html=re.sub(r'\b(?:Bri|BRI)\b',lambda m:'LUMI' if m[0]=='BRI' else 'Lumi',html).replace('Salah sebanyak mungkin untuk bintang 3!', 'Selesaikan dengan sedikit kesalahan untuk meraih 3 bintang!')
  html=re.sub(r'[ \t]+(?=\n)','',html)
  (dest/p.name).write_text(html);manifest.append({'family':family,'file':p.name,'bytes':len(html.encode()),'sourceSha256':hashlib.sha256(p.read_bytes()).hexdigest()})
  print(family,p.name,len(html.encode()))
# Preserve editable engine projects without advertising them as playable web exports.
native=root/'tools/brightoria-card-sources';native.mkdir(exist_ok=True)
for category in ['godot-lembah-kartu','pyxel','gdevelop-pabrik-kartu']:
 if (Path(sys.argv[2])/'src'/category).exists():shutil.copytree(Path(sys.argv[2])/'src'/category,native/category,dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
shutil.copytree(Path(sys.argv[1])/'src3d',native/('threejs-v21' if source21 else 'threejs-v19'),dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
for category in ['shared','phaser','opengame']:
 if (Path(sys.argv[2])/'src'/category).exists():shutil.copytree(Path(sys.argv[2])/'src'/category,native/'web-v7'/category,dirs_exist_ok=True)
(root/'scripts/fixtures/brightoriaCardHooks.json').write_text(json.dumps(hooks,ensure_ascii=False,indent=2)+'\n')
(root/'docs/BRIGHTORIA_CARD_IMPORTS.json').write_text(json.dumps(manifest,indent=2)+'\n')
