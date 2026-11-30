window.K3App = (function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var ctx = null;        /* {renderer, scene, camera, canvas} */
var CFG = null;        /* config game aktif */
var ctrl = null;       /* controller level aktif */
var phase = 'boot';
var levelIdx = 0;
var hud = null;
var muted = false;
var score = 0;

/* ---------- DOM helper ---------- */
function el(tag, cls, style, parent, html) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (style) e.style.cssText = style;
  if (html !== undefined) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
function uiRoot() { return document.getElementById('ui'); }
function clearScreens() {
  var r = uiRoot();
  while (r.firstChild) r.removeChild(r.firstChild);
}
function starsRow(n, size) {
  var s = '';
  for (var i = 0; i < 3; i++) s += '<span class="' + (i < n ? 'st-on' : 'st-off') + '" style="font-size:' + (size || 1.4) + 'em">\u2605</span>';
  return '<span class="stars">' + s + '</span>';
}
function setPhase(p) { phase = p; window.__phase = p; }

/* ---------- tombol gaya DSH ---------- */
function btn(label, opts) {
  opts = opts || {};
  var b = el('button', 'btn btn-' + (opts.variant || 'cream'), opts.style, opts.parent, label);
  b.type = 'button';
  b.addEventListener('click', function (e) {
    e.stopPropagation();
    K3.SFX.tap();
    if (opts.onClick) opts.onClick(e);
    try { b.blur(); } catch (err) {} /* v17: cegah fokus menempel di mobile */
  });
  return b;
}

/* v17: di ponsel, "Tingkat 1 — Hangat" terlalu panjang utk satu baris HUD —
   singkat jadi "T1 · Hangat" agar tidak terpangkas elipsis */
function shortLevel(name) {
  if (window.innerWidth >= 640 || !name) return name;
  return String(name).replace(/^Tingkat\s*(\d+)\s*[\u2014\u2013-]\s*/, 'T$1 \u00B7 ');
}

/* ---------- HUD ----------
   v17: dua zona rapi (bukan flex-wrap acak):
   baris 1 = status  [⌂ Menu] [Tingkat] [Skor] ......... [♥♥♥♥♥] [♪]
   baris 2 = misi    [chip target] [bar timer] [bar progres]                        */
function makeHud(levelName) {
  var r = uiRoot();
  var bar = el('div', 'hud', '', r);
  var left = el('div', 'hud-left', '', bar);
  var mid = el('div', 'hud-mid', '', bar);
  var right = el('div', 'hud-right', '', bar);
  var menuBtn = btn('\u2302 Menu', { variant: 'ghost-sm', parent: left, onClick: function () { showMenu(); } });
  var lvlPill = el('div', 'pill pill-lvl', '', left, shortLevel(levelName || ''));
  var scorePill = el('div', 'pill pill-score', '', mid, '0');
  var heartsEl = el('div', 'hearts', '', right);
  var muteBtn = btn('\u266A', {
    variant: 'ghost-sm', parent: right,
    onClick: function () {
      muted = !muted; window.__cahayaCards.muted = muted;
      muteBtn.innerHTML = muted ? '\u266A\u0336' : '\u266A';
    }
  });
  /* baris 2: strip misi — chip target + bar waktu/progres */
  var sub = el('div', 'hud-sub', '', r);
  var targetPill = el('div', 'pill pill-target', '', sub);
  targetPill.style.display = 'none';
  var bars = el('div', 'bars', '', sub);
  var timerBar = el('div', 'bar timerbar', '', bars, '<i></i>');
  var progBar = el('div', 'bar progbar', '', bars, '<i></i>');
  var api = {
    el: bar,
    setScore: function (v) { score = v; scorePill.textContent = String(v); scorePill.classList.remove('bump'); void scorePill.offsetWidth; scorePill.classList.add('bump'); },
    addScore: function (v) { api.setScore(score + v); },
    getScore: function () { return score; },
    setHearts: function (cur, max) {
      heartsEl.innerHTML = '';
      for (var i = 0; i < max; i++) {
        el('span', i < cur ? 'heart on' : 'heart off', '', heartsEl, '\u2665');
      }
    },
    setTarget: function (html) { targetPill.innerHTML = html; targetPill.style.display = html ? 'flex' : 'none'; sub.classList.toggle('has-target', !!html); },
    setLevel: function (n) { lvlPill.textContent = shortLevel(n); },
    setTimer: function (frac) { timerBar.style.display = frac === null ? 'none' : 'block'; if (frac !== null) timerBar.querySelector('i').style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; },
    setProgress: function (frac) { progBar.style.display = frac === null ? 'none' : 'block'; if (frac !== null) progBar.querySelector('i').style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; }
  };
  api.setTimer(null); api.setProgress(null); api.setHearts(5, 5);
  return api;
}

/* ---------- umpan balik cepat ---------- */
function toast(msg, tone) {
  var r = uiRoot();
  var old = r.querySelector('.toast');
  if (old) old.remove();
  var t = el('div', 'toast tone-' + (tone || 'ink'), '', r, msg);
  setTimeout(function () { t.classList.add('out'); }, 1600);
  setTimeout(function () { t.remove(); }, 2100);
}
function pop(text, tone) {
  var r = uiRoot();
  var p = el('div', 'pop tone-' + (tone || 'gold'), '', r, text);
  setTimeout(function () { p.remove(); }, 950);
}
function flash(color, alpha) {
  var r = uiRoot();
  var f = el('div', 'flash', 'background:' + (color || '#941737') + ';opacity:' + (alpha || 0.22), r);
  setTimeout(function () { f.classList.add('out'); }, 60);
  setTimeout(function () { f.remove(); }, 380);
}

/* ---------- layar ---------- */
function showMenu() {
  setPhase('menu');
  clearScreens();
  if (ctrl) { ctrl.dispose(); ctrl = null; }
  startLevel(-1, true);
  var stars = K3.Store.starsOf(CFG.id);
  var total = stars[0] + stars[1] + stars[2];
  var card = el('div', 'panel menu-panel', '', uiRoot());
  el('div', 'menu-kicker', '', card, 'CAHAYA TAHFIDZ \u2022 KARTU 3D');
  el('h1', 'menu-title', '', card, CFG.title);
  el('div', 'menu-tagline', '', card, CFG.tagline);
  if (total > 0) el('div', 'menu-total', '', card, starsRow(3, 1) + ' <b>' + total + '</b>/9 bintang');
  var row = el('div', 'row center', '', card);
  btn('\u25B6  Mulai', { variant: 'teal', parent: row, onClick: function () { showJenjang(); } });
  btn('?  Cara Main', { variant: 'cream', parent: row, onClick: function () { showHowto(); } });
  el('div', 'menu-foot', '', card, 'Progres tersimpan di perangkat ini');
}
function showJenjang() {
  setPhase('jenjang');
  clearScreens();
  var stars = K3.Store.starsOf(CFG.id);
  var card = el('div', 'panel', '', uiRoot());
  el('h2', 'panel-title', '', card, 'Pilih Tingkat');
  el('div', 'panel-sub', '', card, 'Tantangan makin berat tiap tingkat \u2014 selesaikan satu untuk membuka berikutnya');
  var list = el('div', 'levels', '', card);
  for (var i = 0; i < CFG.levels.length; i++) {
    (function (i) {
      var L = CFG.levels[i];
      var locked = i > 0 && stars[i - 1] === 0;
      var lc = el('button', 'lvl-card' + (locked ? ' locked' : ''), '', list);
      lc.type = 'button';
      el('div', 'lvl-num', '', lc, String(i + 1));
      el('div', 'lvl-info', '', lc,
        '<div class="lvl-name">' + L.name + '</div><div class="lvl-desc">' + L.desc + '</div>'
        + (L.goal ? '<div class="lvl-meta">Misi: ' + L.goal + '</div>' : ''));
      el('div', 'lvl-stars', '', lc, locked ? '<span class="lock">🔒 Terkunci</span>' : starsRow(stars[i], 1.15));
      lc.setAttribute('aria-disabled', String(locked));
      lc.addEventListener('click', function () {
        if (locked) {
          K3.SFX.wrong();
          toast('Terkunci \u2014 raih minimal 1 bintang di ' + CFG.levels[i - 1].name + ' dulu!', 'coral');
          return;
        }
        K3.SFX.tap(); startLevel(i, false);
      });
    })(i);
  }
  el('div', 'panel-sub', '', card, '\u2665 nyawa 5 hati di semua tingkat \u2022 bintang 3 = hampir tanpa salah');
  btn('\u2190 Kembali', { variant: 'ghost', parent: card, onClick: function () { showMenu(); } });
}
function showHowto() {
  setPhase('howto');
  clearScreens();
  var card = el('div', 'panel', '', uiRoot());
  el('h2', 'panel-title', '', card, 'Cara Main');
  var list = el('ul', 'howto-list', '', card);
  for (var i = 0; i < CFG.howto.length; i++) el('li', '', '', list, CFG.howto[i]);
  btn('Mengerti!', { variant: 'teal', parent: card, onClick: function () { showMenu(); } });
}
function screenWin(data) {
  setPhase('won');
  clearScreens();
  var card = el('div', 'panel win-panel', '', uiRoot());
  el('div', 'win-kicker', '', card, 'TINGKAT ' + (levelIdx + 1) + ' SELESAI');
  el('h2', 'panel-title', '', card, data.msg || 'Hebat, Lumi bangga!');
  el('div', 'win-stars', '', card, starsRow(data.stars, 2.2));
  el('div', 'win-score', '', card, 'Skor: <b>' + (data.score || 0) + '</b>');
  if (data.note) el('div', 'panel-sub', '', card, data.note);
  /* v21: dorongan menuju bintang 3 — agar anak paham cara mengejar bintang penuh */
  if ((data.stars || 0) < 3 && CFG.starTip) {
    el('div', 'panel-sub', '', card, 'Tips bintang 3: ' + CFG.starTip);
  } else if ((data.stars || 0) >= 3) {
    el('div', 'panel-sub', '', card, 'Bintang 3! Kamu menguasai materi ini \u2014 lanjut jenjang berikutnya!');
  }
  var row = el('div', 'row center', '', card);
  if (levelIdx < CFG.levels.length - 1 && K3.Store.starsOf(CFG.id)[levelIdx] > 0) {
    btn('Tingkat Berikutnya \u2192', { variant: 'teal', parent: row, onClick: function () { startLevel(levelIdx + 1, false); } });
  }
  btn('Ulangi', { variant: 'cream', parent: row, onClick: function () { startLevel(levelIdx, false); } });
  btn('Tingkat', { variant: 'ghost', parent: row, onClick: function () { showJenjang(); } });
  btn('\u2302', { variant: 'ghost', parent: row, onClick: function () { showMenu(); } });
}
function screenLose(data) {
  setPhase('lost');
  clearScreens();
  var card = el('div', 'panel lose-panel', '', uiRoot());
  el('h2', 'panel-title', '', card, data.title || 'Ayo coba lagi!');
  el('div', 'panel-sub', '', card, data.reason || '');
  var row = el('div', 'row center', '', card);
  btn('Coba Lagi', { variant: 'teal', parent: row, onClick: function () { startLevel(levelIdx, false); } });
  btn('Tingkat', { variant: 'ghost', parent: row, onClick: function () { showJenjang(); } });
}

/* ---------- alur level ---------- */
function startLevel(i, ambient) {
  K3.TW.clear();
  clearScreens();
  levelIdx = i;
  score = 0;
  if (ctrl) { ctrl.dispose(); ctrl = null; }
  var buildCtx = {
    scene: ctx.scene, camera: ctx.camera, canvas: ctx.canvas,
    level: i, levelIdx: i, ambient: !!ambient,
    hud: null, toast: toast, pop: pop, flash: flash,
    win: function (data) { finishWin(data); },
    lose: function (data) { SFXsafe('lose'); screenLose(data || {}); }
  };
  if (!ambient) {
    buildCtx.hud = hud = makeHud(CFG.levels[i].name);
  } else {
    hud = null;
  }
  setPhase(ambient ? 'menu' : 'playing');
  window.__level = i;
  ctrl = CFG.build(buildCtx);
  /* v21: target jenjelas — pesan misi singkat muncul di awal tingkat */
  if (!ambient && CFG.levels[i] && CFG.levels[i].goal) {
    K3.TW.delay(0.45, function () { toast('Misi: ' + CFG.levels[i].goal, 'gold'); });
  }

}
function finishWin(data) {
  data = data || {};
  var stars = Math.max(1, Math.min(3, data.stars || 1));
  K3.Store.setStars(CFG.id, levelIdx, stars, data.score || 0);
  K3.SFX.win();
  /* confetti di depan kamera */
  var dir = new THREE.Vector3();
  ctx.camera.getWorldDirection(dir);
  var p = ctx.camera.position.clone().addScaledVector(dir, 7);
  p.y -= 1;
  K3.FX.confetti(p, 40);
  screenWin({ stars: stars, score: data.score || 0, msg: data.msg, note: data.note });
}
function SFXsafe(name) { try { K3.SFX[name](); } catch (e) {} }

/* ---------- definisi aplikasi ---------- */
function define(cfg) {
  CFG = cfg;
  K3.loadFonts().then(function () {
    ctx = K3.boot(document.getElementById('stage'));
    K3.setSky(ctx.canvas, cfg.bg.sky[0], cfg.bg.sky[1]);
    K3.setFog(ctx.scene, cfg.bg.fog[0], cfg.bg.fog[1], cfg.bg.fog[2]);
    K3.buildLights(ctx.scene, cfg.bg.lights || {});
    K3.FX.init(ctx.scene);
    K3.FX.motes(ctx.scene, cfg.bg.motesArea || 14, cfg.bg.motes || 22);
    setupInput();
    showMenu();
    var t0 = performance.now(), frameId = 0, contextLost = false;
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
    window.__api = {
      phase: function () { return phase; },
      start: function(i){i=typeof i==='number'?i:0;if(i<0||i>2||i%1||i>0&&!K3.Store.starsOf(CFG.id)[i-1])return false;startLevel(i,false);},
      menu: function () { showMenu(); },
      jenjang: function () { showJenjang(); },
      state: function () {
        return {
          phase: phase, level: levelIdx, score: score,
          stars: K3.Store.starsOf(CFG.id), muted: muted
        };
      },

      cfgId: cfg.id
    };
    window.__cahayaCardPerformance=function(){return {frames:window.__cahayaCards.frames,pixelRatio:ctx.renderer.getPixelRatio(),calls:ctx.renderer.info.render.calls,triangles:ctx.renderer.info.render.triangles,contextLost:ctx.renderer.getContext().isContextLost(),geometries:ctx.renderer.info.memory.geometries,textures:ctx.renderer.info.memory.textures}};
    window.__gameReady = true;
  }).catch(function (e) {
    console.error(e);
    document.body.innerHTML = '<div style="font:16px system-ui;padding:24px;color:#17333c">Gagal memuat: ' + e.message + '</div>';
  });
}

/* ---------- input ---------- */
var ray = null, mouseNDC = null;
function setupInput() {
  ray = new THREE.Raycaster();
  var canvas = ctx.canvas;
  function toNDC(e) {
    var r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 2 - 1,
      y: -((e.clientY - r.top) / r.height) * 2 + 1
    };
  }
  var downId = null;
  canvas.addEventListener('pointerdown', function (e) {
    if (actxResume()) return;
    if (phase !== 'playing' || !ctrl) return;
    downId = e.pointerId;
    mouseNDC = toNDC(e);
    ray.setFromCamera(mouseNDC, ctx.camera);
    if (ctrl.onPoint) ctrl.onPoint(ray, e);
  });
  /* v16: drag/slide jari (mobile) \u2014 ctrl.onDrag dipanggil terus selama jari menekan */
  window.addEventListener('pointermove', function (e) {
    if (e.pointerId !== downId) return;
    if (phase !== 'playing' || !ctrl || !ctrl.onDrag) return;
    mouseNDC = toNDC(e);
    ray.setFromCamera(mouseNDC, ctx.camera);
    ctrl.onDrag(ray, e);
  }, { passive: true });
  window.addEventListener('pointerup', function () { downId = null; });
  window.addEventListener('pointercancel', function () { downId = null; });
  window.addEventListener('keydown', function (e) {
    if (phase === 'playing' && ctrl && ctrl.onKey) ctrl.onKey(e);
  });
}
function actxResume() {
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (AC && !K3._acResumed) {
      var a = new AC(); a.resume && a.resume(); a.close && a.close();
      K3._acResumed = true;
    }
  } catch (e) {}
  return false;
}

return {
  define: define, btn: btn, el: el, toast: toast, pop: pop, flash: flash,
  getCtx: function () { return ctx; }, isMuted: function () { return muted; }
};
})();
