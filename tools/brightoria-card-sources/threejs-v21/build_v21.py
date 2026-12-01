#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""build_v22.py — rakit 9 game kartu 3D SATU-FILE offline (v22) + hub jenjang.
- Sumber: /home/z/my-project/scripts/card3d-v20 (fork produksi + patch kepotong)
- Mobile: DPR 1, tanpa AA/shadow (shim __cahayaCards) = cepat di ponsel
- Hub: JENJANG materi (Huruf→Harakat→Tanwin→Kalimat), LANJUT BELAJAR,
  Misi Harian (bintang baru tiap hari), total bintang 81.
- v22: PREVIEW asli (screenshot gameplay 16:9 ter-embed) di kartu hub,
  HUD anti-kepotong di layar <=380px (duel mute fix), CSS template lokal.
Output: /home/z/my-project/download/brightoria-kartu-3d/"""
import base64, json, os, io

ROOT = '/home/z/my-project'
SRC = ROOT + '/scripts/card3d-v20'
VENDOR = ROOT + '/download/brightoria-card-games/vendor'
OUT = ROOT + '/download/brightoria-kartu-3d'
REF = '/tmp/repo-kembar.html'  # legasi — hanya fallback
CSS_PATH = SRC + '/template.css'

GAMES = [
    dict(slug='bri-kartu-terbang',    jenjang=1, title='Bri Kartu Terbang',    tag='Terbang dengan karpet, kenali huruf hijaiyah', letter='\u0648', grad=('#c14d38', '#93361f')),
    dict(slug='kartu-fantasi-bri',    jenjang=1, title='Kartu Fantasi Bri',    tag='Pulau kartu di angkasa — sentuh huruf yang diminta', letter='\u0641', grad=('#1fa58f', '#12665c')),
    dict(slug='kartu-kembar-hijaiyah', jenjang=2, title='Kartu Kembar Hijaiyah', tag='Pasangkan huruf dengan harakat a / i / u', letter='\u0628', grad=('#941737', '#6f0f28')),
    dict(slug='lembah-kartu-hijaiyah', jenjang=2, title='Lembah Kartu Hijaiyah', tag='Jelajahi lembah, jawab altar, raih portal', letter='\u0646', grad=('#d9a53a', '#a37724')),
    dict(slug='duel-harakat',         jenjang=2, title='Duel Kartu Harakat',   tag='Kalahkan monster pasir dengan kartu harakat', letter='\u0636', grad=('#70408f', '#51306a')),
    dict(slug='hujan-kartu',          jenjang=2, title='Hujan Kartu',          tag='Tangkap kartu huruf yang jatuh dari badai', letter='\u0631', grad=('#198576', '#0e5a50')),
    dict(slug='pabrik-kartu-bri',     jenjang=2, title='Pabrik Kartu Bri',     tag='Sortir kartu ke bin fathah, kasrah, dhammah', letter='\u0645', grad=('#3f5d66', '#273b42')),
    dict(slug='lembah-tanwin-3d',     jenjang=3, title='Lembah Tanwin 3D',     tag='Roda tandaktu: bunyi an, in, un', letter='\u064B', grad=('#d9a53a', '#93361f')),
    dict(slug='kota-kalimat-3d',      jenjang=4, title='Kota Kalimat 3D',      tag='Rangkai huruf jadi kata utuh, dari kanan ke kiri', letter='\u0644', grad=('#2b7a8c', '#17333c')),
]
JENJANG = {
    1: ('JENJANG 1 \u00b7 KENAL HURUF', 'Kenali bentuk & nama huruf hijaiyah'),
    2: ('JENJANG 2 \u00b7 HARAKAT (A-I-U)', 'Bunyi a (fathah), i (kasrah), u (dhammah)'),
    3: ('JENJANG 3 \u00b7 TANWIN', 'Bunyi an, in, un \u2014 huruf bertandaktu ganda'),
    4: ('JENJANG 4 \u00b7 KALIMAT', 'Rangkai huruf jadi kata Arab utuh'),
}

def b64(p):
    with open(p, 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')

def read(p):
    return io.open(p, encoding='utf-8').read()

def esc_js(s):
    return s.replace('</script', '<\\/script')

# CSS dari template lokal (template.css = sumber kebenaran; fallback: REF, lalu
# ekstrak dari HTML hasil build sebelumnya) — sudah termasuk blok reduced-motion
if os.path.exists(CSS_PATH):
    _css = read(CSS_PATH)
elif os.path.exists(REF):
    _ref = read(REF)
    _css = _ref[_ref.find('<style>') + 7:_ref.find('</style>')]
else:
    _prev = read(os.path.join(OUT, 'kartu-kembar-hijaiyah.html'))
    _css = _prev[_prev.find('<style>') + 7:_prev.find('</style>')]

# ---- PATCH v22: HUD anti-kepotong di layar sempit (<=380px, mis. 320/360px) ----
CSS_HUD_FIX = """
/* v22: layar sempit <=380px — pastikan SEMUA tombol HUD masuk bingkai
   (sebelumnya tombol mute Duel terpotong 22px di layar 360px) */
@media (max-width:380px){
 .hud{top:calc(4px + env(safe-area-inset-top,0px));left:4px;right:4px;gap:.25em}
 .hud-left,.hud-mid,.hud-right{gap:.25em}
 .hud .btn-ghost-sm{padding:.34em .5em;min-width:40px}
 .pill{padding:.22em .5em;font-size:.76em}
 .pill-lvl{max-width:7.5em}
 .pill-score{min-width:2.2em}
 .hearts{padding:.18em .4em;gap:1px;font-size:.8em}
 .heart{font-size:1.05em}
 .hud-sub{top:calc(50px + env(safe-area-inset-top,0px))}
}
"""
_css += CSS_HUD_FIX

SHIM = ("window.__cahayaCards={mobile:(matchMedia('(pointer:coarse)').matches||innerWidth<1024),frames:0};"
        "document.addEventListener('visibilitychange',function(){if(document.hidden){"
        "document.activeElement&&document.activeElement.blur();}});")

HTML = """<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>__TITLE__ — Brightoria Kartu 3D</title>
<style>__CSS__</style>
</head>
<body>
<canvas id="stage"></canvas>
<div id="ui"></div>
<script>__SHIM__</script>
<script>__THREE__</script>
<script>window.K3_FONT_URLS={amiri:'data:font/woff2;base64,__AMIRI__',n4:'data:font/woff2;base64,__N4__',n7:'data:font/woff2;base64,__N7__'};</script>
<script>__CORE__</script>
<script>__APP__</script>
<script>__GAME__</script>
</body>
</html>
"""

HUB_CSS = _css + r"""
.hub-body{min-height:100%;background:
 radial-gradient(1200px 500px at 50% -8%, #e8f5ef 0%, transparent 60%),
 linear-gradient(to bottom,#bfe8df 0%,#fff3d9 46%,#fffdf7 100%);
 padding:2.2em 1em 3em;text-align:center}
.hub-kicker{font-weight:800;letter-spacing:.3em;color:var(--teal);font-size:.78em}
.hub-title{margin:.15em 0 .1em;font-size:2.3em;font-weight:900;color:var(--maroon);
 text-shadow:0 3px 0 rgba(243,200,97,.4)}
.hub-sub{color:#4a6068;margin-bottom:.7em}
.hub-total{display:inline-flex;align-items:center;gap:.45em;background:rgba(255,253,247,.95);
 border:2.5px solid rgba(148,23,55,.35);border-radius:999px;padding:.45em 1.2em;font-weight:900;
 color:#a37724;box-shadow:0 5px 14px rgba(23,51,60,.15);margin-bottom:.9em}
.hub-next{display:block;margin:0 auto 1.2em;max-width:640px;background:linear-gradient(135deg,rgba(25,133,118,.12),rgba(243,200,97,.16));
 border:2px solid rgba(25,133,118,.4);border-radius:18px;padding:.8em 1.1em;font-family:'Nunito';font-weight:800;
 color:var(--ink);cursor:pointer;box-shadow:0 5px 14px rgba(23,51,60,.12)}
.hub-next b{color:var(--teal)}
.hub-daily{display:flex;align-items:center;gap:.7em;margin:0 auto 1.6em;max-width:640px;
 background:rgba(255,253,247,.96);border:2.5px dashed rgba(193,77,56,.5);border-radius:18px;
 padding:.75em 1.1em;text-align:left;box-shadow:0 4px 12px rgba(23,51,60,.1)}
.hub-daily .d-icon{font-size:1.6em}
.hub-daily .d-title{font-weight:900;color:var(--coral);font-size:.85em;letter-spacing:.08em}
.hub-daily .d-body{font-weight:800;font-size:.95em}
.hub-daily .d-done{margin-left:auto;color:var(--teal);font-weight:900;white-space:nowrap}
.jensec{max-width:1060px;margin:1.6em auto 0}
.jensec h2{margin:0;font-size:1.02em;letter-spacing:.12em;color:var(--maroon);font-weight:900}
.jensec .jsub{margin:2px 0 12px;font-size:.8em;color:#5a6f77;font-weight:700}
.hub-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:1.2em;margin-top:4px}
/* v22: kartu hub kini memakai PREVIEW asli — screenshot gameplay 16:9 ter-embed */
.cover{position:relative;border-radius:22px;padding:0 0 1.15em;color:#fff;text-align:center;
 transform-style:preserve-3d;transition:transform .18s,box-shadow .18s;cursor:pointer;border:none;
 box-shadow:0 12px 28px rgba(23,51,60,.28);font-family:'Nunito';display:block;width:100%;
 animation:coverIn .5s cubic-bezier(.34,1.56,.64,1) backwards;overflow:hidden}
@keyframes coverIn{from{transform:translateY(26px) scale(.94);opacity:0}}
.cover:hover{transform:translateY(-6px) rotateX(6deg) scale(1.03);box-shadow:0 22px 40px rgba(23,51,60,.36)}
.cover:active{transform:scale(.97)}
.shot-wrap{position:relative;margin:0 0 .2em}
.c-shot{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;
 border-radius:20px 20px 0 0;border-bottom:3px solid rgba(243,200,97,.75);
 background:linear-gradient(160deg,#cfeee5,#fff3d9)}
.c-play-badge{position:absolute;left:.6em;bottom:.6em;background:rgba(23,51,60,.62);border-radius:999px;
 padding:.16em .7em;font-size:.66em;font-weight:900;letter-spacing:.14em;color:#f3c861}
.shot-wrap .glyph{position:absolute;right:.55em;bottom:-.72em;width:2.35em;height:2.35em;font-size:1.02em;
 font-family:'Amiri',serif;font-weight:700;color:#fff;line-height:1.1;
 background:rgba(23,51,60,.38);border:2px solid rgba(243,200,97,.75);margin:0;border-radius:16px;
 display:flex;align-items:center;justify-content:center;text-shadow:0 0 14px rgba(243,200,97,.85);
 box-shadow:0 6px 16px rgba(0,0,0,.4),inset 0 0 18px rgba(243,200,97,.3)}
.cover h3{margin:.85em .9em .25em;font-size:1.12em;font-weight:900;color:#fff}
.cover p{margin:0 1.1em;font-size:.8em;opacity:.92;line-height:1.45}
.cover .c-stars{margin-top:.6em;font-size:.95em;letter-spacing:.12em}
.cover .c-stars .st-on{color:#ffe9a8}.cover .c-stars .st-off{color:rgba(255,255,255,.35)}
.cover .c-play{display:inline-block;margin-top:.7em;background:rgba(255,253,247,.94);color:var(--maroon);
 font-weight:900;border-radius:999px;padding:.35em 1.15em;font-size:.88em;box-shadow:0 4px 10px rgba(0,0,0,.2)}
.journey{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;margin:0 auto 1.2em;
 max-width:860px;padding:.8em 1.2em;border-radius:18px;
 background:linear-gradient(135deg,rgba(243,200,97,.18),rgba(25,133,118,.10));border:2px dashed rgba(148,23,55,.32)}
.journey .jt{font-weight:900;letter-spacing:.14em;font-size:12px;color:var(--maroon)}
.journey .jpath{display:flex;align-items:center;flex-wrap:wrap;justify-content:center}
.jd{width:30px;height:30px;border-radius:50%;background:linear-gradient(140deg,#f3c861,#e0a93c);color:#5c4004;
 font-weight:900;font-size:13px;display:flex;align-items:center;justify-content:center;border:2px solid #fffdf7;
 box-shadow:0 3px 8px rgba(23,51,60,.25);position:relative;margin-left:16px}
.jd:first-child{margin-left:0}
.jd::before{content:'';position:absolute;left:-16px;top:50%;width:16px;border-top:2px dashed rgba(148,23,55,.4)}
.jd:first-child::before{display:none}
.jd.done{background:linear-gradient(140deg,#1fa58f,#17806f);color:#fff}
@media (max-width:640px){.jd{width:26px;height:26px;font-size:11px;margin-left:12px}.jd::before{left:-12px;width:12px}
 .hub-daily{flex-wrap:wrap}}
.hub-foot{margin-top:2em;color:#6a808a;font-size:.85em}
.hub-foot .btn{margin-right:.6em}
html,body{height:auto;overflow:visible;overflow-y:auto}
.hub-body{overflow:visible}
"""

HUB = """<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Brightoria — Arcade Kartu 3D</title>
<style>__CSS__</style>
</head>
<body>
<div class="hub-body">
  <div class="hub-kicker">BRIGHTORIA &bull; HIJAIYAH</div>
  <h1 class="hub-title">Arcade Kartu 3D</h1>
  <div class="hub-sub">9 pulau kartu dengan dunia 3D &mdash; belajar bertahap dari huruf sampai kalimat!</div>
  <div class="hub-total">★ <span id="hub-total">0 / 81 bintang</span></div>
  <button class="hub-next" id="hub-next">Lanjut belajar: <b id="hub-next-name">…</b> &rarr;</button>
  <div class="hub-daily" id="hub-daily">
    <div class="d-icon">&#127873;</div>
    <div><div class="d-title">MISI HARIANI</div>
    <div class="d-body" id="hub-daily-body">Raih minimal 1 bintang baru hari ini</div></div>
    <div class="d-done" id="hub-daily-done"></div>
  </div>
  <div class="journey"><span class="jt">PETA PERJALANAN</span><span class="jpath">__JWAY__</span></div>
__SECTIONS__
  <div class="hub-foot">
    Semua game offline satu-file &bull; tanpa internet &bull; progres tersimpan otomatis<br><br>
    <button class="btn btn-ghost" id="hub-reset">↺ Reset Progres</button>
  </div>
</div>
<script>__SCRIPT__</script>
</body>
</html>
"""

HUB_JS = r"""
(function(){
  var P='bk3d:';
  var GAMES=__GAMES__;
  var CURRICULUM=__CURRICULUM__;
  function get(g){try{var r=localStorage.getItem(P+g);var d=r?JSON.parse(r):null;
    return d&&Array.isArray(d.stars)?d:{stars:[0,0,0],best:[0,0,0]};}catch(e){return{stars:[0,0,0],best:[0,0,0]};}}
  function totalOf(g){var s=get(g).stars;return (s[0]|0)+(s[1]|0)+(s[2]|0);}
  var totals={},total=0;
  GAMES.forEach(function(g){totals[g.slug]=totalOf(g);total+=totals[g.slug];
    var el=document.getElementById('stars-'+g.slug);
    if(el){var n=totals[g.slug],h='';for(var i=0;i<9;i++)h+='<span class="'+(i<n?'st-on':'st-off')+'">\u2605</span>';el.innerHTML=h;}
    var node=document.getElementById('jd-'+g.slug);
    if(node&&n>=9)node.classList.add('done');
  });
  var t=document.getElementById('hub-total');
  if(t)t.textContent=total+' / '+(GAMES.length*9)+' bintang';
  /* LANJUT BELAJAR: game pertama dalam kurikulum yang belum 9 bintang */
  var next=null;
  for(var i=0;i<CURRICULUM.length;i++){if(totals[CURRICULUM[i]]<9){next=CURRICULUM[i];break;}}
  var nb=document.getElementById('hub-next');
  if(nb){var ng=null;for(var j=0;j<GAMES.length;j++)if(GAMES[j].slug===next)ng=GAMES[j];
    if(ng){document.getElementById('hub-next-name').textContent=ng.title;
      nb.addEventListener('click',function(){location.href=ng.slug+'.html';});}
    else{document.getElementById('hub-next-name').textContent='Semua jenjang tuntas! Ulangi favoritmu';
      nb.addEventListener('click',function(){location.href=CURRICULUM[0]+'.html';});}}
  /* MISI HARIANI: raih minimal 1 bintang baru hari ini (dibanding snapshot terakhir) */
  var today=new Date();var ds=today.getFullYear()+'-'+(today.getMonth()+1)+'-'+today.getDate();
  var snap=null;try{snap=JSON.parse(localStorage.getItem(P+'daily')||'null');}catch(e){}
  var done=false;
  if(snap&&snap.date===ds&&snap.totals){
    for(var k in totals){if((totals[k]|0)>(snap.totals[k]|0)){done=true;break;}}
  }
  var ddone=document.getElementById('hub-daily-done');
  if(ddone)ddone.textContent=done?'\u2714 Selesai!':'\u23F3 Berlangsung';
  try{localStorage.setItem(P+'daily',JSON.stringify({date:ds,totals:totals}));}catch(e){}
  var rb=document.getElementById('hub-reset');
  if(rb)rb.addEventListener('click',function(){
    GAMES.forEach(function(g){try{localStorage.removeItem(P+g.slug);}catch(e){}});
    try{localStorage.removeItem(P+'daily');}catch(e){}
    location.reload();
  });
})();
"""

README = """# Brightoria — Arcade Kartu 3D (v22)

9 game kartu hijaiyah **3D sungguhan** (three.js) dalam file HTML tunggal offline:
grafik voxel ala pulau DSH — kabut, bayangan, cahaya matahari, maskot Bri animatif,
kartu 3D berketebalan yang bisa dibalik, partikel, screen shake, sistem jenjang
3 tingkat per game, dan **jenjang materi Huruf → Harakat → Tanwin → Kalimat**
(progres tersimpan di localStorage).

**Baru di v22 (audit "preview gak tampil" + mobile):**
- **PREVIEW ASLI di setiap kartu hub** — screenshot gameplay 16:9 ter-embed
  (base64, tetap 0 request jaringan) jadi anak bisa LIHAT dunia permainannya
  sebelum membuka — bukan lagi kartu polos warna saja.
- **HUD anti-kepotong di layar sempit (<=380px)** — tombol mute Duel yang
  sebelumnya terpotong 22px di layar 360px kini selalu masuk bingkai
  (padding/pill dirapatkan khusus layar kecil seperti 320/360px).
- CSS template kini tersimpan lokal (`template.css`) — build bisa diulang
  tanpa dependensi file sementara.

**v21 (audit "kepotong" mobile — semua 9 game dicek screenshot 390×844 & 360×640):**
- Semua tokoh & prop UTUH di layar ponsel (frame-fit kamera per orientasi).
- Hujan Kartu: kartu muncul di area terlihat + ketuk area jalur (ramah jempol).
- Kartu Kembar: papan portrait ramping, Bri di sisi papan.
- Misi tampil di awal tingkat + tips bintang 3 di layar menang.
- Hub jenjang materi: 4 jenjang + "Lanjut belajar" + Misi Harian.
- Ponsel makin cepat: DPR 1, tanpa bayangan/AA, render berhenti saat app
  di latar belakang.

## Daftar game (urutan jenjang)

| Jenjang | Game | Materi |
| ------- | ---- | ------ |
| 1 | Bri Kartu Terbang, Kartu Fantasi Bri | kenal huruf hijaiyah |
| 2 | Kartu Kembar, Lembah Kartu, Duel Harakat, Hujan Kartu, Pabrik Kartu | harakat a-i-u |
| 3 | Lembah Tanwin 3D | tanwin (an, in, un) |
| 4 | Kota Kalimat 3D | merangkai kata |

Mulai dari sini: **arcade-kartu-3d.html** (hub jenjang + preview + total bintang + misi harian).

## Cara pakai
1. Buka `arcade-kartu-3d.html` di browser (Chrome/Edge/Safari/Firefox, HP maupun PC).
2. Ikuti tombol **Lanjut belajar** — kurikulum berurut otomatis sesuai bintang.
3. Progres (bintang, skor terbaik) otomatis tersimpan per perangkat.

## Catatan teknis
- 0 request jaringan: three.js r150, font Amiri & Nunito (woff2 base64), semua
  tekstur digambar ke kanvas — semuanya di dalam satu file HTML.
- Sumber lengkap ada di `src3d/` (core3d.js, app3d.js, games/*.js, build_v21.py,
  template.css, previews/*.jpg).
- Kontrol: ketuk/sentuh + drag, tombol panah / WASD (lembah & terbang).
- Ponsel: DPR 1, tanpa bayangan/AA — 30-60 fps stabil, render pause saat app
  tidak terlihat, konteks WebGL pulih otomatis.
"""

def build():
    os.makedirs(OUT, exist_ok=True)
    three = esc_js(read(VENDOR + '/three.min.js'))
    fonts = dict(
        amiri=b64(VENDOR + '/fonts/amiri-arabic-700-normal.woff2'),
        n4=b64(VENDOR + '/fonts/nunito-latin-400-normal.woff2'),
        n7=b64(VENDOR + '/fonts/nunito-latin-700-normal.woff2'),
    )
    core = esc_js(read(SRC + '/core3d.js'))
    app = esc_js(read(SRC + '/app3d.js'))
    for g in GAMES:
        game_js = esc_js(read(SRC + '/games/' + g['slug'] + '.js'))
        html = (HTML
                .replace('__TITLE__', g['title'])
                .replace('__CSS__', _css)
                .replace('__SHIM__', SHIM)
                .replace('__THREE__', three)
                .replace('__AMIRI__', fonts['amiri'])
                .replace('__N4__', fonts['n4'])
                .replace('__N7__', fonts['n7'])
                .replace('__CORE__', core)
                .replace('__APP__', app)
                .replace('__GAME__', game_js))
        path = os.path.join(OUT, g['slug'] + '.html')
        with io.open(path, 'w', encoding='utf-8') as f:
            f.write(html)
        print('build:', path, os.path.getsize(path), 'bytes')

    # ---- hub ----
    previews = {}
    pv_dir = os.path.join(SRC, 'previews')
    for g in GAMES:
        pv = os.path.join(pv_dir, g['slug'] + '.jpg')
        if os.path.exists(pv):
            previews[g['slug']] = 'data:image/jpeg;base64,' + b64(pv)
    sections = ''
    for jn in (1, 2, 3, 4):
        label, jsub = JENJANG[jn]
        cards = ''
        for i, g in enumerate([x for x in GAMES if x['jenjang'] == jn]):
            pv = previews.get(g['slug'])
            shot = ('<img class="c-shot" src="%s" alt="Tampilan permainan %s" loading="lazy">' % (pv, g['title'])) if pv else ''
            cards += ('<button class="cover" style="background:linear-gradient(160deg,{c1} 0%,{c2} 100%);'
                      'animation-delay:{d}s" onclick="location.href=\'{slug}.html\'">'
                      '<div class="shot-wrap">{shot}<div class="c-play-badge">{badge}</div>'
                      '<div class="glyph">{letter}</div></div>'
                      '<h3>{title}</h3><p>{tag}</p>'
                      '<div class="c-stars" id="stars-{slug}"></div>'
                      '<span class="c-play">\u25b6  Main</span></button>').format(
                c1=g['grad'][0], c2=g['grad'][1], d=round(i * 0.08, 2),
                slug=g['slug'], shot=shot, badge=('GAMEPLAY ASLI' if pv else '3D'),
                letter=g['letter'], title=g['title'], tag=g['tag'])
        sections += ('<div class="jensec"><h2>%s</h2><div class="jsub">%s</div>'
                     '<div class="hub-grid">%s</div></div>') % (label, jsub, cards)
    jway = ''
    for i, g in enumerate(GAMES):
        jway += '<span class="jd" id="jd-%s"><b>%d</b></span>' % (g['slug'], i + 1)
    hub_js = (HUB_JS
              .replace('__GAMES__', json.dumps([dict(slug=g['slug'], title=g['title']) for g in GAMES]))
              .replace('__CURRICULUM__', json.dumps([g['slug'] for g in GAMES])))
    hub = (HUB
           .replace('__CSS__', HUB_CSS)
           .replace('__JWAY__', jway)
           .replace('__SECTIONS__', sections)
           .replace('__SCRIPT__', esc_js(hub_js)))
    with io.open(os.path.join(OUT, 'arcade-kartu-3d.html'), 'w', encoding='utf-8') as f:
        f.write(hub)
    print('build:', os.path.join(OUT, 'arcade-kartu-3d.html'))

    with io.open(os.path.join(OUT, 'README.md'), 'w', encoding='utf-8') as f:
        f.write(README)
    print('build: README.md')

    # sumber lengkap → src3d/
    import shutil
    src_out = os.path.join(OUT, 'src3d')
    if os.path.isdir(src_out):
        shutil.rmtree(src_out)
    os.makedirs(os.path.join(src_out, 'games'), exist_ok=True)
    shutil.copy(SRC + '/core3d.js', src_out)
    shutil.copy(SRC + '/app3d.js', src_out)
    shutil.copy(__file__, os.path.join(src_out, 'build_v21.py'))
    shutil.copy(SRC + '/template.css', src_out)
    pv_out = os.path.join(src_out, 'previews')
    os.makedirs(pv_out, exist_ok=True)
    for g in GAMES:
        shutil.copy(SRC + '/games/' + g['slug'] + '.js', os.path.join(src_out, 'games', g['slug'] + '.js'))
        pv = os.path.join(SRC, 'previews', g['slug'] + '.jpg')
        if os.path.exists(pv):
            shutil.copy(pv, os.path.join(pv_out, g['slug'] + '.jpg'))
    print('src3d tersalin')

if __name__ == '__main__':
    build()
