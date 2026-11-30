"""Adapt the authorized card ZIP exports; engines/fonts are deduplicated by content.
Usage: python3 scripts/importBrightoriaCards.py <Kartu-3D-root> <Full-Source-v5-root>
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
.menu-title,.panel-title{font-size:clamp(20px,5vw,30px)!important}.hud{box-sizing:border-box;gap:6px!important;padding:8px!important;flex-wrap:wrap}.hud-left,.hud-mid,.hud-right{gap:5px!important;min-width:0}.hud .pill{font-size:12px!important;padding:5px 8px!important}.pill-target{max-width:100%;flex-wrap:wrap}.btn{font-size:13px!important}.lvl-card{min-height:64px!important}.level-desc,.menu-tagline,.panel-sub{font-size:13px!important}
@media(max-height:430px){.panel{padding:10px!important}.menu-title,.panel-title{margin:4px 0!important}.menu-foot{display:none}.hud{padding:4px!important}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important}}
</style>'''
csp="<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' data: blob:; worker-src 'self' blob:;\">"
def asset(data,ext):
 name=hashlib.sha256(data).hexdigest()[:20]+ext;(shared/name).write_bytes(data);return '/games/brightoria/shared/'+name
manifest=[]
hooks={}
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
   if 'window.K3_FONTS=' in code:
    fonts={k:asset(base64.b64decode(v),'.woff2') for k,v in re.findall(r"(amiri|n4|n7):'([^']+)'",code)}
    assert len(fonts)==3;code='window.K3_FONT_URLS='+json.dumps(fonts)+';'
   else:
    code=code.replace('Brightoria','Cahaya Tahfidz').replace('BRIGHTORIA','CAHAYA TAHFIDZ');code=re.sub(r'\bBri\b','Lumi',code);code=code.replace('Offline \\u2022 tanpa internet \\u2022 progres tersimpan otomatis', 'Progres tersimpan di perangkat ini')
    if 'var PREFIX =' in code:
     code=code.replace("return d && d.stars ? d : { stars: [0, 0, 0], best: [0, 0, 0] };", "return d && Array.isArray(d.stars) ? {stars:[0,1,2].map(function(i){return Math.max(0,Math.min(3,d.stars[i]|0))}),best:[0,1,2].map(function(i){return Math.max(0,Number(d.best&&d.best[i])||0)})} : {stars:[0,0,0],best:[0,0,0]};")
     code=code.replace("var c = makeCanvas(W, H), g = c.getContext('2d');", "var texScale=window.__cahayaCards.mobile ? 0.5 : 1; var c = makeCanvas(W*texScale, H*texScale), g = c.getContext('2d');g.scale(texScale,texScale);")
     code=code.replace("var b64 = (window.K3_FONTS || {})[keys[i]];", "var b64 = (window.K3_FONT_URLS || {})[keys[i]];").replace("'url(data:' + defs[i][1] + ';base64,' + b64 + ')'", "'url(' + b64 + ')'")
     code=code.replace('antialias: true, alpha: true','antialias: !window.__cahayaCards.mobile, alpha: true').replace('Math.min(2, window.devicePixelRatio || 1)','window.__cahayaCards.mobile ? 1 : Math.min(2, window.devicePixelRatio || 1)').replace('renderer.shadowMap.enabled = true','renderer.shadowMap.enabled = !window.__cahayaCards.mobile')
    code=code.replace('var tx = threat.position.x + (threat.position.x >= 0 ? -3.1 : 3.1);', 'var threatPos=threat.position || threat.node.position; var tx = threatPos.x + (threatPos.x >= 0 ? -3.1 : 3.1);')
    if family=='cards-3d' and p.name=='kartu-kembar-hijaiyah.html' and 'function layout(n)' in code:
     # Keep cards above the table and give every row a separate screen band.
     begin=code.index('  function layout(n) {');end=code.index('  function spawnCards',begin)
     code=code[:begin]+"""  function layout(n) {
    var portrait=innerHeight>innerWidth;
    var cols=portrait?2:n<=4?2:n<=6?3:4;
    var rows=Math.ceil(n/cols), out=[];
    var distance=portrait?Math.max(20,rows*6.3):16;
    var hudEl=document.querySelector('.hud'), hudBottom=hudEl?hudEl.getBoundingClientRect().bottom:0;
    var uiOffset=Math.tan(19*Math.PI/180)*distance*(hudBottom+12)/innerHeight;
    camLook.set(0,3.65+(rows-1)*1.5+uiOffset,0);
    camBase.set(0,camLook.y+2,distance);
    for(var i=0;i<n;i++)out.push({x:(i%cols-(cols-1)/2)*2.45,y:3.65+(rows-1-Math.floor(i/cols))*3,z:0});
    state.viewport=innerWidth+'x'+innerHeight;
    return out;
  }
"""+code[end:]
     code=code.replace('card.node.position.set(spots[i].x, 3.4, spots[i].z);', 'card.node.position.set(spots[i].x, spots[i].y+1, spots[i].z);').replace('new THREE.Vector3(spots[i].x, 2.75, spots[i].z)', 'new THREE.Vector3(spots[i].x, spots[i].y, spots[i].z)').replace('card.setBaseY(2.75);','card.setBaseY(spots[i].y);')
     code=code.replace('    update: function (dt, t) {\n      bri.update(dt, t);', """    update: function (dt, t) {
      if(!c.ambient && state.viewport!==innerWidth+'x'+innerHeight){
        var newSlots=layout(cards.length);
        for(var ri=0;ri<cards.length;ri++)if(!cards[ri].matched){cards[ri].slot.set(newSlots[ri].x,newSlots[ri].y,newSlots[ri].z);cards[ri].node.position.copy(cards[ri].slot);cards[ri].setBaseY(newSlots[ri].y);}
      }
      bri.update(dt, t);""")
    if 'function define(cfg)' in code:
     code=code.replace('      var dt = Math.min(0.05,', '''      var frameMs=t*1000;
      if(document.hidden){loop._last=frameMs;loop._next=0;return}
      if(window.__cahayaCards.mobile){
        if(frameMs<(loop._next||0)-0.5)return;
        var interval=1000/30;
        loop._next=frameMs+interval-((frameMs-(loop._next||frameMs))%interval);
      }
      var dt = Math.min(0.05,''')
     code=code.replace('      ctx.renderer.render(ctx.scene, ctx.camera);','      ctx.renderer.render(ctx.scene, ctx.camera); window.__cahayaCards.frames++;')
     code=code.replace('  if (!ambient) { window.__ctrl = ctrl; }', '')
     code=code.replace("      solve: function () { return ctrl && ctrl.solve ? ctrl.solve() : false; },",'')
     code=code.replace("start: function (i) { startLevel(typeof i === 'number' ? i : 0, false); },", "start: function(i){i=typeof i==='number'?i:0;if(i<0||i>2||i%1||i>0&&!K3.Store.starsOf(CFG.id)[i-1])return false;startLevel(i,false);},")
     code=code.replace('    window.__gameReady = true;', '''    window.__cahayaCardPerformance=function(){return {frames:window.__cahayaCards.frames,pixelRatio:ctx.renderer.getPixelRatio(),calls:ctx.renderer.info.render.calls,triangles:ctx.renderer.info.render.triangles,contextLost:ctx.renderer.getContext().isContextLost(),geometries:ctx.renderer.info.memory.geometries,textures:ctx.renderer.info.memory.textures}};
    window.__gameReady = true;''')
     code=code.replace('      if (!locked) {','      lc.disabled = locked;\n      if (!locked) {')
     code=code.replace("  if (levelIdx < CFG.levels.length - 1) {", "  if (levelIdx < CFG.levels.length - 1 && K3.Store.starsOf(CFG.id)[levelIdx] > 0) {")
    # Phaser renders at the existing mobile budget and shares its compiled engine.
    code=code.replace('var c = ac(); if (!c) return;', 'if(window.__cahayaCards.muted)return; var c = ac(); if (!c) return;')
    code=code.replace('muted = !muted;', 'muted = !muted; window.__cahayaCards.muted = muted;')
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
  html=html.replace('<html lang="id">','<html lang="id" data-card-family="'+family+'">').replace('<head>','<head>'+csp+bootstrap)
  html=html.replace('</head>',css+'</head>').replace('Brightoria','Cahaya Tahfidz').replace('BRIGHTORIA','CAHAYA TAHFIDZ')
  html=html.replace(r'\u1F512', '🔒')
  html=re.sub(r'\b(?:Bri|BRI)\b',lambda m:'LUMI' if m[0]=='BRI' else 'Lumi',html).replace('Salah sebanyak mungkin untuk bintang 3!', 'Selesaikan dengan sedikit kesalahan untuk meraih 3 bintang!')
  html=re.sub(r'[ \t]+(?=\n)','',html)
  (dest/p.name).write_text(html);manifest.append({'family':family,'file':p.name,'bytes':len(html.encode()),'sourceSha256':hashlib.sha256(p.read_bytes()).hexdigest()})
  print(family,p.name,len(html.encode()))
# Preserve editable engine projects without advertising them as playable web exports.
native=root/'tools/brightoria-card-sources';native.mkdir(exist_ok=True)
for category in ['godot-lembah-kartu','pyxel','gdevelop-pabrik-kartu']:
 shutil.copytree(Path(sys.argv[2])/'src'/category,native/category,dirs_exist_ok=True)
(root/'scripts/fixtures/brightoriaCardHooks.json').write_text(json.dumps(hooks,ensure_ascii=False,indent=2)+'\n')
(root/'docs/BRIGHTORIA_CARD_IMPORTS.json').write_text(json.dumps(manifest,indent=2)+'\n')
