#!/usr/bin/env python3
# ============================================================
# Brightoria Kartu 3D — build.py
# Merakit 7 game three.js menjadi HTML satu-file offline
# (three.min.js + font woff2 base64 + core3d + app3d + game),
# plus hub arcade-kartu-3d.html dan README. 0 request jaringan.
# ============================================================
import base64, json, os, shutil, re

BASE = os.path.dirname(os.path.abspath(__file__))
ROOT = '/home/z/my-project'
VENDOR = ROOT + '/download/brightoria-card-games/vendor'
OUT = ROOT + '/download/brightoria-kartu-3d'
SRC = ROOT + '/scripts/card3d'

GAMES = [
    dict(slug='kartu-kembar-hijaiyah', file='g1-kembar.js',
         title='Kartu Kembar Hijaiyah', tag='Cocokkan pasangan kartu di taman melayang',
         letter='\u0628', grad=('#941737', '#6f0f28')),
    dict(slug='hujan-kartu', file='g2-hujan.js',
         title='Hujan Kartu', tag='Tangkap kartu huruf yang jatuh dari badai',
         letter='\u0631', grad=('#198576', '#0e5a50')),
    dict(slug='duel-harakat', file='g3-duel.js',
         title='Duel Kartu Harakat', tag='Kalahkan monster pasir dengan kartu harakat',
         letter='\u0636', grad=('#70408f', '#51306a')),
    dict(slug='bri-kartu-terbang', file='g4-terbang.js',
         title='Bri Kartu Terbang', tag='Melaju di kanyon pasir di atas karpet ajaib',
         letter='\u0648', grad=('#c14d38', '#93361f')),
    dict(slug='kartu-fantasi-bri', file='g5-fantasi.js',
         title='Kartu Fantasi Bri', tag='Pulau kartu di angkasa, sentuh huruf yang Bri minta',
         letter='\u0641', grad=('#1fa58f', '#12665c')),
    dict(slug='lembah-kartu-hijaiyah', file='g6-lembah.js',
         title='Lembah Kartu Hijaiyah', tag='Jelajahi lembah, jawab altar, raih portal',
         letter='\u0646', grad=('#d9a53a', '#a37724')),
    dict(slug='pabrik-kartu-bri', file='g7-pabrik.js',
         title='Pabrik Kartu Bri', tag='Sortir kartu ke bin fathah, kasrah, dhammah',
         letter='\u0645', grad=('#3f5d66', '#273b42')),
]

def read(p):
    with open(p, 'r', encoding='utf-8') as f:
        return f.read()

def esc_js(s):
    # aman untuk inline <script>: hilangkan penutup tag literal
    return s.replace('</script', '<\\/script')

def b64(p):
    with open(p, 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')

CSS = r"""
:root{--maroon:#941737;--teal:#198576;--gold:#f3c861;--cream:#fffdf7;--ink:#17333c;--coral:#c14d38;--purple:#70408f}
*{box-sizing:border-box}
html,body{margin:0;height:100%;overflow:hidden;background:var(--cream);font-family:'Nunito',system-ui,sans-serif;
 -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
#stage{position:fixed;inset:0;width:100%;height:100%;display:block}
#ui{position:fixed;inset:0;pointer-events:none;font-family:'Nunito',sans-serif;color:var(--ink)}
.btn{pointer-events:auto;cursor:pointer;border-radius:16px;padding:.58em 1.1em;font-family:'Nunito';font-weight:800;
 font-size:1rem;border:2.5px solid rgba(148,23,55,.35);background:rgba(255,253,247,.97);color:var(--ink);
 box-shadow:0 4px 12px rgba(23,51,60,.16),inset 0 -3px 0 rgba(148,23,55,.14);transition:transform .13s,box-shadow .13s}
.btn:hover{transform:translateY(-2px);box-shadow:0 8px 18px rgba(23,51,60,.22),inset 0 -3px 0 rgba(148,23,55,.14)}
.btn:active{transform:scale(.94)}
.btn-teal{background:linear-gradient(180deg,#1fa58f,#17806f);border-color:rgba(10,66,58,.55);color:#fff;
 box-shadow:0 5px 14px rgba(25,133,118,.4),inset 0 -3px 0 rgba(0,0,0,.2)}
.btn-maroon{background:linear-gradient(180deg,#a81c40,#8c1330);border-color:rgba(90,10,32,.6);color:#fff;
 box-shadow:0 5px 14px rgba(148,23,55,.4),inset 0 -3px 0 rgba(0,0,0,.22)}
.btn-gold{background:linear-gradient(180deg,#f7d27a,#e9b64b);border-color:rgba(180,130,35,.55);color:#5a3a08;
 box-shadow:0 5px 14px rgba(217,165,58,.4),inset 0 -3px 0 rgba(0,0,0,.16)}
.btn-ghost{background:rgba(255,253,247,.88);border-color:rgba(25,133,118,.45);color:var(--teal);box-shadow:0 3px 9px rgba(23,51,60,.12)}
.btn-ghost-sm{pointer-events:auto;cursor:pointer;border-radius:12px;padding:.34em .78em;font-family:'Nunito';font-weight:800;
 font-size:.85em;border:2px solid rgba(25,133,118,.42);background:rgba(232,247,244,.94);color:var(--teal);
 box-shadow:0 3px 9px rgba(23,51,60,.12);transition:transform .12s}
.btn-ghost-sm:hover{transform:translateY(-1px)}
.btn-ghost-sm:active{transform:scale(.93)}
.panel{pointer-events:auto;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
 background:rgba(255,253,247,.97);border:3px solid rgba(148,23,55,.42);border-radius:26px;
 box-shadow:0 18px 50px rgba(23,51,60,.32);padding:1.5em 1.7em;max-width:min(92vw,560px);width:max-content;
 max-height:86vh;overflow:auto;text-align:center;animation:panelIn .38s cubic-bezier(.34,1.56,.64,1)}
@keyframes panelIn{from{transform:translate(-50%,-46%) scale(.9);opacity:0}}
.menu-kicker{font-weight:800;font-size:.72em;letter-spacing:.22em;color:var(--teal);margin-bottom:.5em}
.menu-title{margin:.05em 0 .1em;font-size:2em;font-weight:900;color:var(--maroon)}
.menu-tagline{font-size:.95em;color:#4a6068;margin-bottom:.7em}
.menu-total{font-weight:800;color:#a37724;margin-bottom:.6em}
.menu-foot{margin-top:.9em;font-size:.74em;color:#7d9098}
.panel-title{margin:.1em 0 .2em;font-size:1.5em;font-weight:900;color:var(--maroon)}
.panel-sub{font-size:.9em;color:#4a6068;margin:.2em 0 .8em}
.row{display:flex;gap:.7em;justify-content:center;flex-wrap:wrap;margin-top:.7em}
.row.center{align-items:center}
.hud{position:absolute;top:10px;left:10px;right:10px;display:flex;align-items:center;gap:.5em;
 flex-wrap:nowrap;pointer-events:none;z-index:5}
.hud-left,.hud-mid,.hud-right{display:flex;gap:.5em;align-items:center;pointer-events:none;flex:none}
.hud-right{margin-left:auto}
.hud-mid{position:absolute;left:50%;transform:translateX(-50%);gap:.6em}
/* v17 baris 2: strip misi — chip target + bar waktu/progres, rapi & terpusat */
.hud-sub{position:absolute;top:56px;left:50%;transform:translateX(-50%);display:flex;gap:.55em;
 align-items:center;justify-content:center;pointer-events:none;z-index:5;max-width:94vw}
.pill{background:rgba(255,253,247,.95);border:2px solid rgba(148,23,55,.35);border-radius:999px;
 padding:.3em .85em;font-weight:800;box-shadow:0 3px 9px rgba(23,51,60,.14);white-space:nowrap}
.pill-lvl{max-width:16em;overflow:hidden;text-overflow:ellipsis}
.pill-score{min-width:3.4em;text-align:center;color:var(--maroon);transition:transform .12s}
.pill-score.bump{animation:bump .25s}
@keyframes bump{50%{transform:scale(1.22)}}
.pill-lvl{color:var(--teal);font-size:.86em}
.pill-target{gap:.45em;padding:.22em .8em}
.t-arab{font-family:'Amiri',serif;font-weight:700;font-size:1.75em;color:var(--maroon);line-height:1}
.t-name{font-size:.8em;color:#4a6068}
.hearts{display:flex;gap:.2em;background:rgba(255,253,247,.95);border:2px solid rgba(148,23,55,.35);
 border-radius:999px;padding:.28em .7em;box-shadow:0 3px 9px rgba(23,51,60,.14)}
.heart{font-size:1.05em}
.heart.on{color:var(--coral)}
.heart.off{color:#c9d3d6}
.bars{display:flex;flex-direction:column;gap:.3em}
.bar{width:110px;height:9px;border-radius:99px;background:rgba(23,51,60,.18);overflow:hidden;display:none}
.bar i{display:block;height:100%;border-radius:99px;transition:width .2s}
.timerbar i{background:linear-gradient(90deg,#c14d38,#e9b64b)}
.progbar i{background:linear-gradient(90deg,#198576,#1fa58f)}
.toast{position:absolute;left:50%;bottom:8.5%;transform:translateX(-50%);background:rgba(23,51,60,.92);
 color:#fffdf7;font-weight:800;padding:.55em 1.2em;border-radius:999px;pointer-events:none;
 animation:toastIn .3s cubic-bezier(.34,1.56,.64,1);white-space:nowrap}
.toast.out{opacity:0;transform:translateX(-50%) translateY(8px);transition:all .4s}
.toast.tone-gold{background:linear-gradient(180deg,#e9b64b,#d9a53a);color:#3a2708}
.toast.tone-teal{background:linear-gradient(180deg,#1fa58f,#17806f)}
.toast.tone-coral{background:linear-gradient(180deg,#c14d38,#93361f)}
@keyframes toastIn{from{transform:translateX(-50%) translateY(14px);opacity:0}}
.pop{position:absolute;left:50%;top:34%;transform:translate(-50%,-50%);font-weight:900;font-size:1.9em;
 pointer-events:none;animation:popIn .9s cubic-bezier(.34,1.56,.64,1);text-shadow:0 3px 0 rgba(23,51,60,.18);
 white-space:nowrap}
.pop.tone-gold{color:#f7d27a}.pop.tone-teal{color:#57c9b2}.pop.tone-coral{color:#ff8a76}
@keyframes popIn{0%{transform:translate(-50%,-50%) scale(.4);opacity:0}18%{transform:translate(-50%,-58%) scale(1.15);opacity:1}
 70%{transform:translate(-50%,-72%) scale(1)}100%{transform:translate(-50%,-92%) scale(.9);opacity:0}}
.flash{position:fixed;inset:0;pointer-events:none;animation:flashOut .32s}
.flash.out{opacity:0;transition:opacity .3s}
@keyframes flashOut{to{opacity:0}}
.stars .st-on{color:#e9b64b}.stars .st-off{color:#c9d3d6}
.levels{display:flex;flex-direction:column;gap:.7em;margin:.8em 0 1em;min-width:min(84vw,430px)}
.lvl-card{pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:.9em;text-align:left;
 background:rgba(255,253,247,.98);border:2.5px solid rgba(148,23,55,.35);border-radius:18px;padding:.7em .9em;
 font-family:'Nunito';box-shadow:0 4px 12px rgba(23,51,60,.14);transition:transform .13s,box-shadow .13s}
.lvl-card:hover{transform:translateY(-2px);box-shadow:0 8px 18px rgba(23,51,60,.2)}
.lvl-card.locked{opacity:.55;cursor:not-allowed}
.lvl-num{width:2.1em;height:2.1em;border-radius:12px;background:linear-gradient(180deg,#1fa58f,#17806f);
 color:#fff;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:1.1em;flex:none}
.lvl-info{flex:1}
.lvl-name{font-weight:900;color:var(--maroon)}
.lvl-desc{font-size:.8em;color:#5a6f77}
.lvl-meta{font-size:.72em;font-weight:800;color:var(--teal);background:rgba(25,133,118,.1);
 border-radius:999px;display:inline-block;padding:.12em .65em;margin-top:.3em}
.lvl-stars{flex:none}
.lock{color:#8fa0a6;font-size:.85em;font-weight:800}
.howto-list{margin:.6em 0 1em;padding-left:1.3em;text-align:left;font-size:.95em;color:#33505a;line-height:1.75}
.howto-list li{margin:.25em 0}
.win-panel{min-width:min(88vw,420px)}
.win-kicker{font-weight:800;font-size:.72em;letter-spacing:.2em;color:var(--teal);margin-bottom:.4em}
.win-stars{margin:.35em 0 .2em;animation:starsIn .5s cubic-bezier(.34,1.56,.64,1)}
@keyframes starsIn{from{transform:scale(.4);opacity:0}}
.win-score{font-weight:800;color:#4a6068;margin-bottom:.4em}
.quiz-panel{min-width:min(90vw,470px)}
.quiz-title{font-weight:900;font-size:1.15em;color:var(--maroon);margin-bottom:.2em}
.quiz-title .big{font-size:1.9em;vertical-align:middle}
.quiz-sub{color:#4a6068;font-size:.9em;margin-bottom:.7em}
.quiz-row{display:flex;gap:.8em;justify-content:center;flex-wrap:wrap}
.qbtn{display:flex;flex-direction:column;align-items:center;gap:.15em;min-width:6.2em;padding:.6em .8em}
.q-arab{font-family:'Amiri',serif;font-weight:700;font-size:1.7em;color:var(--maroon);line-height:1.05}
.q-label{font-size:.72em;color:#5a6f77}
@media (max-width:640px){
 .menu-title{font-size:1.55em}
 .panel{padding:1.1em 1em;max-width:94vw}
 /* v17 HUD mobile: SATU baris status rapi + safe-area notch, target sentuh besar */
 .hud{top:calc(6px + env(safe-area-inset-top,0px));left:6px;right:6px;gap:.35em}
 .hud-left,.hud-mid,.hud-right{gap:.35em}
 .hud-sub{top:calc(50px + env(safe-area-inset-top,0px));width:calc(100vw - 16px);max-width:none}
 .hud-mid{position:static;transform:none}
 .pill{padding:.26em .6em;font-size:.82em}
 .pill-lvl{max-width:7.4em}
 .pill-score{min-width:2.6em}
 .hearts{padding:.22em .5em;font-size:.86em}
 .heart{font-size:1em}
 .btn-ghost-sm{font-size:.95em;padding:.44em .8em;min-height:38px}
 .bar{width:30vw;max-width:150px;height:7px}
 .pill-target .t-arab{font-size:1.4em}
 .btn{padding:.6em 1.05em}
 .row{gap:.55em}
}
"""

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
<script>__THREE__</script>
<script>window.K3_FONTS={amiri:'__AMIRI__',n4:'__N4__',n7:'__N7__'};</script>
<script>__CORE__</script>
<script>__APP__</script>
<script>__GAME__</script>
</body>
</html>
"""

HUB_CSS = CSS + r"""
.hub-body{min-height:100%;background:
 radial-gradient(1200px 500px at 50% -8%, #e8f5ef 0%, transparent 60%),
 linear-gradient(to bottom,#bfe8df 0%,#fff3d9 46%,#fffdf7 100%);
 padding:2.2em 1em 3em;text-align:center}
.hub-kicker{font-weight:800;letter-spacing:.3em;color:var(--teal);font-size:.78em}
.hub-title{margin:.15em 0 .1em;font-size:2.5em;font-weight:900;color:var(--maroon);
 text-shadow:0 3px 0 rgba(243,200,97,.4)}
.hub-sub{color:#4a6068;margin-bottom:.7em}
.hub-total{display:inline-flex;align-items:center;gap:.45em;background:rgba(255,253,247,.95);
 border:2.5px solid rgba(148,23,55,.35);border-radius:999px;padding:.45em 1.2em;font-weight:900;
 color:#a37724;box-shadow:0 5px 14px rgba(23,51,60,.15);margin-bottom:1.4em}
.hub-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:1.3em;
 max-width:1060px;margin:0 auto}
.cover{position:relative;border-radius:22px;padding:1.5em 1.1em 1.2em;color:#fff;text-align:center;
 transform-style:preserve-3d;transition:transform .18s,box-shadow .18s;cursor:pointer;border:none;
 box-shadow:0 12px 28px rgba(23,51,60,.28);font-family:'Nunito';display:block;width:100%;
 animation:coverIn .5s cubic-bezier(.34,1.56,.64,1) backwards}
@keyframes coverIn{from{transform:translateY(26px) scale(.94);opacity:0}}
.cover:hover{transform:translateY(-6px) rotateX(6deg) scale(1.03);box-shadow:0 22px 40px rgba(23,51,60,.36)}
.cover:active{transform:scale(.97)}
.cover .glyph{font-family:'Amiri',serif;font-size:3.4em;line-height:1.1;color:#fff;
 background:rgba(255,253,247,.16);border:2px solid rgba(243,200,97,.65);width:1.9em;height:1.9em;
 display:flex;align-items:center;justify-content:center;border-radius:24px;margin:0 auto .55em;
 box-shadow:inset 0 0 22px rgba(243,200,97,.3),0 4px 12px rgba(0,0,0,.22);text-shadow:0 0 16px rgba(243,200,97,.8)}
.cover h3{margin:.1em 0 .25em;font-size:1.18em;font-weight:900;color:#fff}
.cover p{margin:0;font-size:.83em;opacity:.92;line-height:1.45}
.cover .c-stars{margin-top:.7em;font-size:1em;letter-spacing:.12em}
.cover .c-stars .st-on{color:#ffe9a8}.cover .c-stars .st-off{color:rgba(255,255,255,.35)}
.cover .c-play{display:inline-block;margin-top:.8em;background:rgba(255,253,247,.94);color:var(--maroon);
 font-weight:900;border-radius:999px;padding:.4em 1.2em;font-size:.9em;box-shadow:0 4px 10px rgba(0,0,0,.2)}
.hub-foot{margin-top:2em;color:#6a808a;font-size:.85em}
.hub-foot .btn{margin-right:.6em}
/* v16: peta perjalanan + roadmap hub */
.journey{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center;margin:0 auto 1.4em;
 max-width:860px;padding:.9em 1.3em;border-radius:18px;
 background:linear-gradient(135deg,rgba(243,200,97,.18),rgba(25,133,118,.10));border:2px dashed rgba(148,23,55,.32)}
.journey .jt{font-weight:900;letter-spacing:.14em;font-size:12px;color:var(--maroon)}
.journey .jpath{display:flex;align-items:center;flex-wrap:wrap;justify-content:center}
.jd{width:30px;height:30px;border-radius:50%;background:linear-gradient(140deg,#f3c861,#e0a93c);color:#5c4004;
 font-weight:900;font-size:13px;display:flex;align-items:center;justify-content:center;border:2px solid #fffdf7;
 box-shadow:0 3px 8px rgba(23,51,60,.25);position:relative;margin-left:16px}
.jd:first-child{margin-left:0}
.jd::before{content:'';position:absolute;left:-16px;top:50%;width:16px;border-top:2px dashed rgba(148,23,55,.4)}
.jd:first-child::before{display:none}
.jd.soon{background:#e9dfc9;color:rgba(23,51,60,.5);border-color:#f4ecd9}
.roadsec{margin:2.2em auto 0;max-width:1060px}
.roadsec h2{margin:0;font-size:17px;letter-spacing:.12em;color:var(--maroon)}
.roadsec p{margin:4px 0 0;font-size:12.5px;color:rgba(23,51,60,.66);font-weight:700}
.roadgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:1.3em;margin-top:14px}
.roadgrid .cover{cursor:default;border-style:dashed;border-color:rgba(243,200,97,.55);animation:none}
.roadgrid .cover:hover{transform:none;box-shadow:0 12px 28px rgba(23,51,60,.28)}
.roadgrid .glyph{opacity:.85}
.roadgrid .c-play{background:rgba(23,51,60,.22);color:rgba(255,255,255,.85);box-shadow:none}
@media (max-width:640px){.jd{width:26px;height:26px;font-size:11px;margin-left:12px}.jd::before{left:-12px;width:12px}}
/* v16 fix mobile: halaman hub HARUS bisa di-scroll (override CSS game yang overflow:hidden) */
html,body{height:auto;overflow:visible;overflow-y:auto}
.hub-body{overflow:visible}
"""

def stars_js():
    return r"""
(function(){
  var P='bk3d:',IDS=__IDS__;
  function get(g){try{var r=localStorage.getItem(P+g);var d=r?JSON.parse(r):null;return d&&d.stars?d:{stars:[0,0,0]};}catch(e){return{stars:[0,0,0]};}}
  var total=0;
  IDS.forEach(function(id){
    var s=get(id).stars,n=s[0]+s[1]+s[2];total+=n;
    var el=document.getElementById('stars-'+id);
    if(el){var h='';for(var i=0;i<9;i++)h+='<span class="'+(i<n?'st-on':'st-off')+'">\u2605</span>';el.innerHTML=h;}
  });
  var t=document.getElementById('hub-total');
  if(t)t.textContent=total+' / 27 bintang';
  var rb=document.getElementById('hub-reset');
  if(rb)rb.addEventListener('click',function(){
    IDS.forEach(function(id){try{localStorage.removeItem(P+id);}catch(e){}});
    location.reload();
  });
})();
"""

def build():
    os.makedirs(OUT, exist_ok=True)
    # v16: folder preview dipertahankan (jangan dihapus saat rebuild)

    three = esc_js(read(VENDOR + '/three.min.js'))
    fonts = dict(
        amiri=b64(VENDOR + '/fonts/amiri-arabic-700-normal.woff2'),
        n4=b64(VENDOR + '/fonts/nunito-latin-400-normal.woff2'),
        n7=b64(VENDOR + '/fonts/nunito-latin-700-normal.woff2'),
    )
    core = esc_js(read(SRC + '/core3d.js'))
    app = esc_js(read(SRC + '/app3d.js'))

    ids = []
    for g in GAMES:
        game_js = esc_js(read(SRC + '/games/' + g['file']))
        html = (HTML
                .replace('__TITLE__', g['title'])
                .replace('__CSS__', CSS)
                .replace('__THREE__', three)
                .replace('__AMIRI__', fonts['amiri'])
                .replace('__N4__', fonts['n4'])
                .replace('__N7__', fonts['n7'])
                .replace('__CORE__', core)
                .replace('__APP__', app)
                .replace('__GAME__', game_js))
        path = os.path.join(OUT, g['slug'] + '.html')
        with open(path, 'w', encoding='utf-8') as f:
            f.write(html)
        print('build:', path, os.path.getsize(path), 'bytes')
        ids.append(g['slug'])
    # hub
    cards = ''
    for i, g in enumerate(GAMES):
        cards += (
            '<button class="cover" style="background:linear-gradient(160deg,{c1} 0%,{c2} 100%);'
            'animation-delay:{d}s" onclick="location.href=\'{slug}.html\'">'
            '<div class="glyph">{letter}</div><h3>{title}</h3><p>{tag}</p>'
            '<div class="c-stars" id="stars-{slug}"></div>'
            '<span class="c-play">\u25b6  Main</span></button>'
        ).format(c1=g['grad'][0], c2=g['grad'][1], d=round(i * 0.08, 2),
                 slug=g['slug'], letter=g['letter'], title=g['title'], tag=g['tag'])
    jway = ''
    for i in range(len(GAMES)):
        jway += '<span class="jd"><b>%d</b></span>' % (i + 1)
    jway += '<span class="jd soon"><b>+</b></span>'
    hub = (HUB
           .replace('__CSS__', HUB_CSS)
           .replace('__CARDS__', cards)
           .replace('__JWAY__', jway)
           .replace('__ROADMAP__', ROADMAP_CARDS)
           .replace('__IDS__-PLACEHOLDER', esc_js(stars_js().replace('__IDS__', json.dumps(ids)))))
    with open(os.path.join(OUT, 'arcade-kartu-3d.html'), 'w', encoding='utf-8') as f:
        f.write(hub)
    print('build:', os.path.join(OUT, 'arcade-kartu-3d.html'))

    # README
    readme = README.format(
        table='\n'.join('| [%s](%s.html) | %s |' % (g['title'], g['slug'], g['tag']) for g in GAMES))
    with open(os.path.join(OUT, 'README.md'), 'w', encoding='utf-8') as f:
        f.write(readme)
    print('build: README.md')

    # salin sumber lengkap ke folder src3d
    src_out = os.path.join(OUT, 'src3d')
    if os.path.isdir(src_out):
        shutil.rmtree(src_out)
    os.makedirs(os.path.join(src_out, 'games'), exist_ok=True)
    shutil.copy(SRC + '/core3d.js', src_out)
    shutil.copy(SRC + '/app3d.js', src_out)
    shutil.copy(SRC + '/build.py', src_out)
    for g in GAMES:
        shutil.copy(SRC + '/games/' + g['file'], os.path.join(src_out, 'games', g['file']))
    print('src3d tersalin')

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
  <div class="hub-sub">7 pulau kartu huruf dengan dunia 3D &mdash; semua pulau terbuka, kumpulkan 27 bintang!</div>
  <div class="hub-total">★ <span id="hub-total">0 / 27 bintang</span></div>
  <div class="journey"><span class="jt">PETA PERJALANAN</span><span class="jpath">__JWAY__</span></div>
  <div class="hub-grid">
__CARDS__
  </div>
  <div class="roadsec">
    <h2>PETA DIPERLUAS &middot; SEGERA HADIR</h2>
    <p>pulau kartu baru sedang dibangun &mdash; peta bertambah otomatis begitu rilis</p>
    <div class="roadgrid">
__ROADMAP__
    </div>
  </div>
  <div class="hub-foot">
    Semua game offline satu-file &bull; tanpa internet &bull; progres tersimpan otomatis<br><br>
    <button class="btn btn-ghost" id="hub-reset">↺ Reset Progres</button>
    <a class="btn btn-cream" href="README.md">📖 Panduan</a>
  </div>
</div>
<script>__IDS__-PLACEHOLDER</script>
</body>
</html>
"""

ROADMAP_CARDS = """<button class="cover" style="background:linear-gradient(160deg,#8f7f57 0%,#5d5138 100%)"><div class="glyph">&#x0648;</div><h3>Lembah Tanwin 3D</h3><p>Roda tandaktu tanwin di lembah senja &mdash; SEGERA</p><div class="c-stars"></div><span class="c-play">\u23f3 SEGERA</span></button><button class="cover" style="background:linear-gradient(160deg,#8f7f57 0%,#5d5138 100%)"><div class="glyph">&#x0642;</div><h3>Kota Kalimat 3D</h3><p>Rangkai huruf jadi kata utuh di kota ramai &mdash; SEGERA</p><div class="c-stars"></div><span class="c-play">\u23f3 SEGERA</span></button>"""

README = """# Brightoria — Arcade Kartu 3D (v18)

7 game kartu hijaiyah **3D sungguhan** (three.js) dalam file HTML tunggal offline:
grafik voxel ala pulau DSH — kabut, bayangan, cahaya matahari, maskot Bri animatif,
kartu 3D berketebalan yang bisa dibalik, partikel, screen shake, dan sistem
jenjang 3 tingkat per game (progres tersimpan di localStorage).

**Baru di v18** (laporan langsung dari perangkat Android):
- **Semua kartu pilihan kini SELALU terlihat utuh & mudah disentuh**:
  - Kartu Kembar: kartu tidak lagi tenggelam ke dalam meja (dasar kartu tepat di
    permukaan), baris belakang dijauhkan + kamera dinaikkan sehingga kedua baris
    terbaca jelas.
  - Duel Harakat: monster mundur, kartu jawaban lebih besar (1.6) dengan orbit lebih
    lebar & tinggi — tidak tertutup monster/altar.
  - Pabrik: kartu tidak lagi tenggelam ke belt konveyor.
  - Kartu Fantasi: kartu kini SELALU menghadap kamera (huruf selalu terbaca), radius
    dirapatkan & dinaikkan agar bebas dari pohon/lentera.
- **Render tidak lagi mati saat app masuk latar belakang**: saat kembali ke app,
  game memaksa satu frame render, mereset delta waktu, memulihkan konteks WebGL
  (webglcontextlost ditangani), dan membangunkan AudioContext yang disuspahkan OS.
- Dari v17: HUD ponsel satu baris rapi + strip misi, FOV otomatis di layar portrait
  (konten tak terpotong di tepi), safe-area notch, target sentuh ≥38px.
- Dari v16: nyawa 5 hati di SEMUA game, chip Misi & jenjang jelas, semua pulau terbuka,
  peta lembah 6→7→8 altar, drag/slide jari.

## Daftar game

| Game | Deskripsi |
| ---- | --------- |
{table}

Mulai dari sini: **arcade-kartu-3d.html** (hub berisi semua game + total bintang).

## Cara pakai
1. Buka `arcade-kartu-3d.html` di browser (Chrome/Edge/Safari/Firefox, HP maupun PC).
2. Pilih game → pilih tingkat (Tingkat 2 terbuka setelah Tingkat 1 dapat minimal 1 bintang).
3. Progres (bintang, skor terbaik) otomatis tersimpan per perangkat.

## Catatan teknis
- 0 request jaringan: three.js r150, font Amiri & Nunito (woff2 base64), semua tekstur
  digambar ke kanvas — semuanya di dalam satu file HTML.
- Sumber lengkap ada di folder `src3d/` (core3d.js = mesin visual, app3d.js = kerangka
  layar/HUD, games/*.js = logika tiap game, build.py = perakit HTML).
- Kontrol: ketuk/sentuh + drag, tombol panah / WASD (lembah & terbang).
"""

if __name__ == '__main__':
    build()
