"""Import the learning-map lobby (audited through v15) without embedded runtimes or nested hosted players.
Usage: python3 scripts/importBrightoriaLobbyV2.py /path/to/arcade-3d.html
"""
import re,json,base64,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
p=root/'public/games/brightoria/arcade-3d.html'
s=Path(sys.argv[1]).read_text()
m=re.search(r'(<script type="application/json" id="data">)(.*?)(</script>)',s,re.S);d=json.loads(m[2])
paths=['pulau-fathah','pulau-kasrah','pulau-dhammah','pulau-sukun','pulau-syaddah','lintasan-mad','kota-al']
titles=['Taman Fathah 3D','Pulau Kasrah 3D','Pulau Dhammah 3D','Gua Sukun & Tanwin 3D','Kebun Syaddah 3D','Lintasan Mad 3D','Kota Al 3D']
for g in d['games']:
 name=paths[titles.index(g['title'])]
 pid=re.search(r'''var ISLAND\s*=\s*\{\s*["']?id["']?:\s*["']([^"']+)["']''',g['html'])
 assert pid,g['title']
 g['pid']=pid[1];g['url']='/games/brightoria/'+name+'-3d?v=20261130-19'
 cover=g.get('cover','')
 if cover.startswith('data:image/jpeg;base64,'):
  cp=p.parent/'covers'/(name+'.jpg');cp.write_bytes(base64.b64decode(cover.split(',',1)[1]));g['cover']='/games/brightoria/covers/'+cp.name
 g.pop('html',None)
d['runtimes']={}
s=s[:m.start(2)]+json.dumps(d,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')+s[m.end(2):]
s=s.replace("img-src data: blob:","img-src 'self' data: blob:").replace("connect-src 'none';", "frame-src 'self'; connect-src 'none';")
s=s.replace('Brightoria','Cahaya Tahfidz').replace('BRIGHTORIA','CAHAYA TAHFIDZ')
s=s.replace("  var HUB_KEY =", "  var profile = new URLSearchParams(location.search).get('profile') || 'guest';\n  var profileSuffix = ':profile:' + encodeURIComponent(profile);\n  var hosted = new URLSearchParams(location.search).get('host') === 'cahaya' && parent !== window;\n  var HUB_KEY =")
s=s.replace("'brightoria:hub:prog:v1'", "'brightoria:hub:prog:v1' + profileSuffix").replace("'brightoria:hub:unlock-ovr'", "'brightoria:hub:unlock-ovr' + profileSuffix").replace("'brightoria:hub:free-mode'", "'brightoria:hub:free-mode' + profileSuffix")
s=s.replace("(p.unlocked | 0) > 3 - 0 && lvOf(p) >= 3 && starSum(p) >= 9", "p.stars && p.stars.length === 3 && p.stars.every(function (n) { return n >= 3; })")
s=s.replace("    if (document.activeElement &&", "    if (hosted) { parent.postMessage({type:'CAHAYA_OPEN_GAME', path:new URL(g.url, location.href).pathname + '.html'}, location.origin); return; }\n    if (document.activeElement &&")
a=s.index('    frame.srcdoc =');b=s.index('\n',a)
s=s[:a]+"    frame.src = g.url + '&profile=' + encodeURIComponent(profile);"+s[b:]
s=s.replace("g.pid + ':levels'", "g.pid + ':levels' + profileSuffix")
s=s.replace("if (!frame || e.source !== frame.contentWindow || !e.data)","if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || !e.data)")
# Hub reloads on return in hosted mode: read canonical per-child game progress.
merge="""
  function syncIslandProgress() {
    games.forEach(function (g) {
      try {
        var p = JSON.parse(localStorage.getItem('dsh-game-studio:voxel:' + g.pid + ':levels' + profileSuffix) || 'null');
        if (!p || !Array.isArray(p.stars)) return;
        HPROG[g.pid] = {unlocked: Math.max(1, Math.min(3, p.unlocked | 0)), stars: [0,1,2].map(function (i) { return Math.max(0, Math.min(3, p.stars[i] | 0)); })};
      } catch (e) { /* blocked storage */ }
    });
  }
"""
s=s.replace('  loadProg();\n  rWall();',merge+"\n  loadProg();\n  syncIslandProgress();\n  rWall();\n  window.addEventListener('focus', function () { syncIslandProgress(); rWall(); });\n  window.addEventListener('storage', function () { loadProg(); syncIslandProgress(); rWall(); });")
s=s.replace("Hapus semua progres bintang di perangkat ini?", "Hapus progres bintang Pulau Hijaiyah untuk profil ini?")
s=s.replace("localStorage.removeItem(HUB_KEY); localStorage.removeItem(OVR_KEY);", "localStorage.removeItem(HUB_KEY); localStorage.removeItem(OVR_KEY); games.forEach(function (g) { localStorage.removeItem('dsh-game-studio:voxel:' + g.pid + ':levels' + profileSuffix); });")
s=s.replace('card.title = r.desc', "card.disabled=true; card.setAttribute('aria-label',r.name+' — segera hadir'); card.title = r.desc")
s=s.replace('</style>',"""
@media(max-width:640px){.top{margin:8px 10px 4px;padding:12px;gap:10px}.logo{width:40px;height:40px;font-size:24px}.brand{gap:8px}h1{font-size:17px;letter-spacing:0}h1 small{font-size:10px;letter-spacing:.07em}.hact{gap:6px}.freebtn,.stars-total{padding:8px 10px;font-size:12px;min-height:44px}.wrap{padding:8px 12px 24px}.path-head{margin:12px 0}.path-head h2{font-size:14px}.wall{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px}.bbtn{min-height:44px}.shot{aspect-ratio:16/9}footer{padding:12px}.reset{min-height:44px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
</style>""")
p.write_text(s)
print('lobby',len(s.encode()),'bytes')
