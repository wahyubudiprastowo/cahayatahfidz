/* ============================================================
   BRIGHTORIA JUICE v4 — design system bersama (Phaser, offline)
   Latar parallax berlapis · kartu premium (canvas texture) ·
   maskot Bri chibi besar · tombol 3D · partikel · SFX WebAudio
   Semua tanpa aset eksternal: 0 request jaringan.
   ============================================================ */
var BJ = (function () {
'use strict';

var PAL = { maroon:'#941737', maroonDark:'#6f0f28', teal:'#198576', tealDark:'#0e5a50',
            gold:'#f3c861', goldDark:'#d9a53a', cream:'#fffdf7', creamSoft:'#fff3d9',
            ink:'#17333c', coral:'#c14d38', coralDark:'#93361f', purple:'#70408f',
            purpleDark:'#51306a', sky:'#bfe8df' };
var HIJAIYAH_STR = 'بتثجحخدذرزسشصضطظعغفقكلمنهوي';

/* ---------------- SFX: synthesizer WebAudio ---------------- */
var actx = null;
function ac() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
  return actx;
}
function tone(freq, dur, type, vol, delay, slideTo) {
  var c = ac(); if (!c) { return; }
  try {
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (slideTo) { o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur); }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.06);
  } catch (e) {}
}
var sfx = {
  tap:     function () { tone(640, 0.06, 'triangle', 0.10); },
  flip:    function () { tone(380, 0.07, 'sine', 0.09); tone(760, 0.06, 'sine', 0.05, 0.04); },
  match:   function () { tone(523, 0.10, 'sine', 0.15); tone(659, 0.10, 'sine', 0.15, 0.08); tone(784, 0.16, 'sine', 0.17, 0.16); },
  perfect: function () { tone(988, 0.07, 'square', 0.08); tone(1319, 0.10, 'square', 0.08, 0.06); },
  good:    function () { tone(659, 0.10, 'triangle', 0.12); },
  wrong:   function () { tone(300, 0.26, 'sawtooth', 0.10, 0, 110); },
  hit:     function () { tone(170, 0.13, 'square', 0.15); tone(520, 0.14, 'sawtooth', 0.09, 0.02, 90); },
  bomb:    function () { tone(90, 0.30, 'sawtooth', 0.18, 0, 40); tone(1400, 0.05, 'square', 0.10); },
  gold:    function () { tone(1175, 0.08, 'sine', 0.13); tone(1568, 0.14, 'sine', 0.13, 0.07); },
  combo:   function (n) { tone(520 + Math.min(n, 12) * 55, 0.07, 'triangle', 0.11); },
  levelup: function () { tone(392, 0.10, 'sine', 0.14); tone(523, 0.10, 'sine', 0.14, 0.09); tone(659, 0.10, 'sine', 0.14, 0.18); tone(784, 0.20, 'sine', 0.16, 0.27); },
  win:     function () { tone(523, 0.12, 'sine', 0.15); tone(659, 0.12, 'sine', 0.15, 0.11); tone(784, 0.12, 'sine', 0.15, 0.22); tone(1047, 0.26, 'sine', 0.17, 0.33); },
  lose:    function () { tone(392, 0.16, 'sine', 0.13); tone(330, 0.16, 'sine', 0.13, 0.14); tone(262, 0.30, 'sine', 0.13, 0.28); },
  star:    function (i) { tone(660 + i * 180, 0.14, 'sine', 0.15); },
  whoosh:  function () { tone(900, 0.16, 'sine', 0.06, 0, 200); },
  deal:    function () { tone(520, 0.05, 'triangle', 0.08); tone(340, 0.06, 'sine', 0.06, 0.03); }
};

/* ---------------- helpers ---------------- */
function hex(c) { return (typeof c === 'string') ? parseInt(c.replace('#', ''), 16) : c; }
function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function roundRect(scene, g, x, y, w, h, r, fill, line, lw) {
  g.fillStyle(hex(fill), 1);
  if (line) { g.lineStyle(lw || 3, hex(line), 1); }
  g.fillRoundedRect(x, y, w, h, r);
  if (line) { g.strokeRoundedRect(x, y, w, h, r); }
}
function shadowRect(scene, g, x, y, w, h, r, alpha) {
  g.fillStyle(0x000000, alpha == null ? 0.16 : alpha);
  g.fillRoundedRect(x + 4, y + 6, w, h, r);
}
function starShape(g, cx, cy, rO, rI, rot) {
  var pts = [], a0 = (rot || 0) - Math.PI / 2;
  for (var i = 0; i < 10; i++) {
    var ang = a0 + i * Math.PI / 5;
    var rr = (i % 2 === 0) ? rO : rI;
    pts.push({ x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr });
  }
  g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
  for (var k = 1; k < pts.length; k++) { g.lineTo(pts[k].x, pts[k].y); }
  g.closePath();
}

/* ---------------- canvas texture pabrik (gradien halus, pola) ---------------- */
function tex(scene, key, w, h, drawFn) {
  if (scene.textures.exists(key)) { return key; }
  var cv = scene.textures.createCanvas(key, w, h);
  if (!cv) { return null; }
  var ctx = cv.getContext();
  drawFn(ctx, w, h);
  cv.refresh();
  return key;
}
function rrPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
/* langit gradien vertikal (texture tipis, di-stretch) */
function skyGradKey(scene, top, bottom) {
  var key = 'skygrad-' + top.replace('#', '') + '-' + bottom.replace('#', '');
  return tex(scene, key, 64, 256, function (ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
/* glow bulat lembut untuk rona/cahaya — SATU texture bersama */
function glowKey(scene) {
  if (scene.textures.exists('bj-glow')) { return 'bj-glow'; }
  return tex(scene, 'bj-glow', 128, 128, function (ctx, w, h) {
    var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
/* muka kartu premium: gradien + bingkai + sheen + huruf */
function cardFaceKey(scene, arabic, label, variant) {
  var key = 'bj-face-' + variant + '-' + (arabic || 'x') + '-' + (label || '');
  return tex(scene, key, 220, 300, function (ctx, w, h) {
    var v = (variant === 'purple') ? ['#f6f0ff', '#e4d6f5', '#70408f'] :
            (variant === 'coral')  ? ['#fff0ec', '#f7d9cd', '#c14d38'] :
            (variant === 'teal')   ? ['#eefcf8', '#d3efe7', '#198576'] :
            (variant === 'gold')   ? ['#fffbea', '#f7e6b9', '#d9a53a'] :
                                     ['#fffdf7', '#f2e6c9', '#941737'];
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, v[0]); g.addColorStop(1, v[1]);
    ctx.fillStyle = g;
    rrPath(ctx, 6, 6, w - 12, h - 12, 24); ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = v[2];
    rrPath(ctx, 6, 6, w - 12, h - 12, 24); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = v[2];
    ctx.globalAlpha = 0.5;
    rrPath(ctx, 16, 16, w - 32, h - 32, 18); ctx.stroke();
    ctx.globalAlpha = 1;
    /* sheen diagonal */
    ctx.save();
    rrPath(ctx, 6, 6, w - 12, h - 12, 24); ctx.clip();
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-40, 60); ctx.lineTo(120, -60); ctx.lineTo(210, -30); ctx.lineTo(50, 110); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.14; ctx.fillStyle = v[2];
    ctx.beginPath(); ctx.arc(w - 26, h - 30, 34, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(24, 40, 26, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    /* titik sudut emas */
    ctx.fillStyle = '#f3c861';
    [[20, 20], [w - 20, 20], [20, h - 20], [w - 20, h - 20]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p[0], p[1], 3.4, 0, Math.PI * 2); ctx.fill();
    });
    /* huruf besar */
    if (arabic) {
      ctx.fillStyle = '#17333c';
      ctx.font = '700 118px Amiri, Georgia, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(arabic, w / 2, h / 2 - 22);
    }
    /* label bacaan */
    if (label) {
      ctx.font = '700 27px Nunito, Arial, sans-serif';
      ctx.fillStyle = v[2];
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('"' + label + '"', w / 2, h - 52);
    }
  });
}
/* punggung kartu arabesque */
function cardBackKey(scene, base, deco) {
  var key = 'bj-back-' + base.replace('#', '') + '-' + deco.replace('#', '');
  return tex(scene, key, 220, 300, function (ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, base); g.addColorStop(1, deco);
    ctx.fillStyle = g;
    rrPath(ctx, 6, 6, w - 12, h - 12, 24); ctx.fill();
    ctx.lineWidth = 7; ctx.strokeStyle = '#f3c861';
    rrPath(ctx, 6, 6, w - 12, h - 12, 24); ctx.stroke();
    ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85;
    rrPath(ctx, 17, 17, w - 34, h - 34, 16); ctx.stroke();
    ctx.globalAlpha = 1;
    /* bintang 8 arabesque di tengah */
    var cx = w / 2, cy = h / 2 - 14, R = 46, r = 30;
    ctx.beginPath();
    for (var i = 0; i < 16; i++) {
      var ang = -Math.PI / 2 + i * Math.PI / 8;
      var rr = (i % 2 === 0) ? R : r;
      var px = cx + Math.cos(ang) * rr, py = cy + Math.sin(ang) * rr;
      if (i === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(243,200,97,0.92)'; ctx.fill();
    ctx.strokeStyle = '#fff3d9'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = base;
    ctx.font = '700 44px Amiri, Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('ب', cx, cy + 2);
    /* ornamen atas-bawah */
    ctx.fillStyle = 'rgba(243,200,97,0.85)';
    [[cx, 44], [cx, h - 44]].forEach(function (p) {
      ctx.save(); ctx.translate(p[0], p[1]);
      ctx.beginPath();
      for (var j = 0; j < 8; j++) {
        var a2 = j * Math.PI / 4;
        var qx = Math.cos(a2) * 9, qy = Math.sin(a2) * 9;
        if (j === 0) { ctx.moveTo(qx, qy); } else { ctx.lineTo(qx, qy); }
      }
      ctx.closePath(); ctx.fill(); ctx.restore();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = '700 17px Nunito, Arial, sans-serif';
    ctx.fillText('BRI', cx, h - 68);
  });
}

/* ---------------- latar hidup v4: gradien + parallax + langit-langit ---------------- */
function sky(scene, theme) {
  var s = scene, W = s.scale.width, H = s.scale.height;
  var top = theme.top || '#bfe8df', bot = theme.bottom || '#fff6df';
  var k = skyGradKey(s, top, bot);
  s.add.image(W / 2, H / 2, k).setDisplaySize(W, H).setDepth(-120);
  /* cahaya bulat matahari/bulan */
  var gk = glowKey(s);
  var orb = s.add.image(W * (theme.orbX || 0.8), H * (theme.orbY || 0.18), gk).setScale(theme.dark ? 2.6 : 2.0)
    .setTint(theme.dark ? 0xfff2c4 : 0xfff7d9).setAlpha(theme.dark ? 0.5 : 0.75).setDepth(-118);
  s.tweens.add({ targets: orb, scale: orb.scale * 1.07, alpha: theme.dark ? 0.62 : 0.9,
    duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  var disc = s.add.circle(W * (theme.orbX || 0.8), H * (theme.orbY || 0.18), theme.orbR || (theme.dark ? 34 : 42),
    hex(theme.dark ? '#f6e7b6' : '#ffe9a8')).setDepth(-117);
  s.tweens.add({ targets: disc, y: disc.y + 6, duration: 3200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  if (theme.stars) {
    for (var q = 0; q < 40; q++) {
      var st = s.add.circle(Math.random() * W, Math.random() * H * 0.62, 0.9 + Math.random() * 1.9,
        theme.starsColor || 0xf3c861, 0.85).setDepth(-116);
      s.tweens.add({ targets: st, alpha: 0.08, duration: 700 + Math.random() * 1400, yoyo: true, repeat: -1 });
    }
  }
  /* parallax: 3 lapis bukit siluet bergeser lambat */
  function hillLayer(color, amp, n, y0, depth, speed, alpha) {
    var cont = s.add.container(0, 0).setDepth(depth);
    var wide = W + 520;
    for (var i = 0; i < n; i++) {
      var hx = (wide / n) * i + Math.random() * 60;
      var hh = amp * (0.65 + Math.random() * 0.7);
      var e = s.add.ellipse(hx, y0, wide / n * 1.35, hh * 2, hex(color), alpha);
      cont.add(e);
    }
    cont.baseX = 0;
    s.tweens.add({ targets: cont, x: '-=' + speed, duration: 24000 / (speed / 8) + 14000, repeat: -1,
      onRepeat: (function (c) { return function () { if (c.x <= -wide / 2) { c.x += wide / 2; } }; })(cont) });
    return cont;
  }
  if (theme.hills !== false) {
    var gc = theme.hillBack || '#2e7d6d', gm = theme.hillMid || '#198576', gn = theme.hillNear || '#0e5a50';
    var gy = theme.dark ? H * 0.82 : H * 0.88;
    hillLayer(gc, theme.dark ? 70 : 58, 5, gy + 6, -115, 6, theme.dark ? 0.55 : 0.45);
    hillLayer(gm, theme.dark ? 52 : 44, 6, gy + 26, -113, 11, theme.dark ? 0.85 : 0.8);
    /* tanah depan */
    s.add.rectangle(W / 2, H - (theme.groundH || 34) / 2, W + 40, theme.groundH || 34,
      hex(gn)).setDepth(-110);
    s.add.rectangle(W / 2, H - (theme.groundH || 34) - 3, W + 40, 6,
      hex(theme.groundEdge || '#0a443c'), 0.85).setDepth(-110);
  }
  /* bokeh lembut */
  var nb = theme.dark ? 7 : 6;
  for (var i = 0; i < nb; i++) {
    var c = theme.bokeh && theme.bokeh.length ? theme.bokeh[i % theme.bokeh.length] : (theme.dark ? '#22424f' : '#ffffff');
    var r = 80 + Math.random() * 120;
    var dot = s.add.circle(Math.random() * W, Math.random() * H, r, hex(c), theme.dark ? 0.10 : 0.20).setDepth(-112);
    s.tweens.add({ targets: dot, y: dot.y + (Math.random() * 80 - 40), duration: 6000 + Math.random() * 5000,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  /* awan */
  var cc = hex(theme.clouds || (theme.dark ? '#2b4d5c' : '#ffffff'));
  var driftCloud = function (ct) {
    s.tweens.add({ targets: ct, x: W + 220, duration: 24000 + Math.random() * 16000, ease: 'None',
      onComplete: function () { ct.x = -180; ct.y = 30 + Math.random() * (H * 0.5); driftCloud(ct); } });
  };
  for (var j = 0; j < 4; j++) {
    var cont = s.add.container(-180 - Math.random() * 600, 30 + Math.random() * (H * 0.55)).setDepth(-111);
    var puffs = [];
    for (var p = 0; p < 4; p++) {
      puffs.push(s.add.circle(p * 28 - 34, (p % 2) * 12 - 6, 22 + Math.random() * 18, cc, theme.dark ? 0.14 : 0.85));
    }
    cont.add(puffs);
    driftCloud(cont);
  }
  /* huruf melayang */
  if (theme.letters !== false) {
    var la = theme.dark ? 0.16 : 0.10;
    for (var kk = 0; kk < 10; kk++) {
      var ch = HIJAIYAH_STR[Math.floor(Math.random() * HIJAIYAH_STR.length)];
      var t = s.add.text(Math.random() * W, Math.random() * H * 0.9, ch, {
        fontFamily: 'Amiri, Georgia, serif', fontSize: (34 + Math.random() * 46) + 'px',
        color: theme.dark ? '#f3c861' : '#941737'
      }).setAlpha(la).setDepth(-109);
      s.tweens.add({ targets: t, y: t.y + (Math.random() * 70 - 35), angle: Math.random() * 16 - 8,
        duration: 5200 + Math.random() * 4200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
  /* kerlip */
  var sparkColor = theme.dark ? 0xf3c861 : 0xffd97a;
  for (var q2 = 0; q2 < 10; q2++) {
    var sp = s.add.image(Math.random() * W, Math.random() * H * 0.8, glowKey(s))
      .setScale(0.05 + Math.random() * 0.06).setTint(sparkColor).setAlpha(0.5).setDepth(-108);
    s.tweens.add({ targets: sp, alpha: 0.05, scale: sp.scale * 1.6, duration: 800 + Math.random() * 1100,
      yoyo: true, repeat: -1 });
  }
  /* vignette tepi */
  var vg = 'vignette-' + (theme.dark ? 'd' : 'l');
  if (!s.textures.exists(vg)) {
    tex(s, vg, 128, 128, function (ctx, w, h) {
      var gd = ctx.createRadialGradient(64, 64, 30, 64, 64, 66);
      gd.addColorStop(0, 'rgba(0,0,0,0)');
      gd.addColorStop(1, theme.dark ? 'rgba(4,14,20,0.5)' : 'rgba(23,51,60,0.18)');
      ctx.fillStyle = gd; ctx.fillRect(0, 0, w, h);
    });
  }
  s.add.image(W / 2, H / 2, vg).setDisplaySize(W + 8, H + 8).setDepth(-100);
  return s;
}

/* ---------------- partikel & efek ---------------- */
function burst(scene, x, y, colors, count, power) {
  var s = scene;
  var n = count || 14, pw = power || 1;
  for (var i = 0; i < n; i++) {
    var ang = Math.random() * Math.PI * 2;
    var dist = (26 + Math.random() * 56) * pw;
    var dot = s.add.circle(x, y, 3 + Math.random() * 5, hex(colors[i % colors.length])).setDepth(80);
    var dx = x + Math.cos(ang) * dist, dy = y + Math.sin(ang) * dist - 14;
    s.tweens.add({ targets: dot, x: dx, y: dy, alpha: 0, scale: 0.2,
      duration: 420 + Math.random() * 380, ease: 'Quad.easeOut',
      onComplete: (function (d) { return function () { d.destroy(); }; })(dot) });
  }
}
function sparkleBurst(scene, x, y, color, count, power) {
  var s = scene;
  var n = count || 10, pw = power || 1;
  for (var i = 0; i < n; i++) {
    var ang = Math.random() * Math.PI * 2;
    var dist = (20 + Math.random() * 50) * pw;
    var gl = s.add.image(x, y, glowKey(s)).setScale(0.09 + Math.random() * 0.10)
      .setTint(color || 0xf3c861).setDepth(82);
    var dx = x + Math.cos(ang) * dist, dy = y + Math.sin(ang) * dist - 10;
    s.tweens.add({ targets: gl, x: dx, y: dy, alpha: 0, scale: 0.02,
      duration: 480 + Math.random() * 320, ease: 'Quad.easeOut',
      onComplete: (function (d) { return function () { d.destroy(); }; })(gl) });
  }
}
function confetti(scene, w, h, colors, count) {
  var s = scene;
  var n = count || 36;
  for (var i = 0; i < n; i++) {
    var rcol = colors[i % colors.length];
    var piece = s.add.rectangle(Math.random() * w, -20 - Math.random() * h * 0.4,
      6 + Math.random() * 6, 10 + Math.random() * 8, hex(rcol)).setDepth(96);
    piece.baseAngle = 0;
    s.tweens.add({
      targets: piece,
      y: h + 40,
      x: piece.x + (Math.random() * 160 - 80),
      angle: Math.random() * 720 - 360,
      duration: 2100 + Math.random() * 1700,
      delay: Math.random() * 500,
      ease: 'Quad.easeIn',
      onComplete: (function (d) { return function () { d.destroy(); }; })(piece)
    });
  }
}
function trail(scene, x, y, color) {
  var gl = scene.add.image(x, y, glowKey(scene)).setScale(0.14).setTint(color).setAlpha(0.65).setDepth(74);
  scene.tweens.add({ targets: gl, alpha: 0, scale: 0.03, duration: 330, ease: 'Quad.easeOut',
    onComplete: function () { gl.destroy(); } });
}
function ring(scene, x, y, color, maxR) {
  var c = scene.add.circle(x, y, 8, hex(color), 0.0).setDepth(79);
  c.setStrokeStyle(4, hex(color), 1);
  scene.tweens.add({ targets: c, scale: (maxR || 46) / 8, alpha: 0, duration: 430, ease: 'Quad.easeOut',
    onComplete: function () { c.destroy(); } });
}
function floatText(scene, x, y, msg, color, size) {
  var t = scene.add.text(x, y, msg, {
    fontFamily: 'Nunito', fontSize: (size || 26) + 'px', fontStyle: '700',
    color: color || '#f3c861', stroke: '#17333c', strokeThickness: 4
  }).setOrigin(0.5).setDepth(85).setScale(0.4);
  scene.tweens.add({ targets: t, scale: 1, duration: 160, ease: 'Back.easeOut',
    onComplete: function () {
      scene.tweens.add({ targets: t, y: y - 44, alpha: 0, duration: 750, delay: 220, ease: 'Quad.easeOut',
        onComplete: function () { t.destroy(); } });
    } });
  return t;
}
function shake(scene, dur, intensity) {
  scene.cameras.main.shake(dur || 180, intensity || 0.006);
}
function flash(scene, color, dur) {
  var n = hex(color);
  scene.cameras.main.flash(dur || 200, (n >> 16) & 255, (n >> 8) & 255, n & 255);
}

/* ---------------- UI: tombol 3D chunky ---------------- */
function button(scene, x, y, label, color, onClick, w, h, fs) {
  var s = scene;
  var bw = w || 240, bh = h || 60;
  var dark = hex(color);
  var dr = (((dark >> 16) & 255) * 0.62) << 16 | (((dark >> 8) & 255) * 0.62) << 8 | ((dark & 255) * 0.62);
  var edge = 10;
  var c = s.add.container(x, y).setDepth(60);
  var sh = s.add.graphics(); shadowRect(s, sh, -bw / 2, -bh / 2, bw, bh + 4, 18, 0.22);
  var edgeG = s.add.graphics();
  edgeG.fillStyle(dr, 1); edgeG.fillRoundedRect(-bw / 2, -bh / 2 + edge, bw, bh - edge, 16);
  edgeG.fillStyle(dr, 1); edgeG.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 16);
  var bodyG = s.add.graphics();
  bodyG.fillStyle(dark, 1); bodyG.fillRoundedRect(-bw / 2, -bh / 2, bw, bh - edge, 16);
  bodyG.fillStyle(0xffffff, 0.22); bodyG.fillRoundedRect(-bw / 2 + 5, -bh / 2 + 4, bw - 10, bh / 2.6, 13);
  bodyG.lineStyle(2.5, 0xffffff, 0.5); bodyG.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh - edge, 16);
  var t = s.add.text(0, -edge / 2, label, { fontFamily: 'Nunito', fontSize: (fs || 24) + 'px',
    fontStyle: '700', color: PAL.cream, stroke: '#00000030', strokeThickness: 0 }).setOrigin(0.5);
  var labelY = -edge / 2;
  c.add([sh, edgeG, bodyG, t]);
  c.setSize(bw, bh).setInteractive({ useHandCursor: true });
  c.on('pointerover', function () { s.tweens.add({ targets: c, scale: 1.05, duration: 110, ease: 'Back.easeOut' }); });
  c.on('pointerout', function () { s.tweens.add({ targets: c, scale: 1, duration: 110 }); });
  c.on('pointerdown', function () {
    sfx.tap();
    bodyG.y = edge; t.y = labelY + edge; bodyG.fillStyle(dr, 1);
    bodyG.clear(); bodyG.fillStyle(dr, 1); bodyG.fillRoundedRect(-bw / 2, -bh / 2, bw, bh - edge, 16);
    s.tweens.add({ targets: c, scale: 0.93, duration: 70, yoyo: true,
      onComplete: function () {
        bodyG.clear();
        bodyG.fillStyle(dark, 1); bodyG.fillRoundedRect(-bw / 2, -bh / 2, bw, bh - edge, 16);
        bodyG.fillStyle(0xffffff, 0.22); bodyG.fillRoundedRect(-bw / 2 + 5, -bh / 2 + 4, bw - 10, bh / 2.6, 13);
        bodyG.lineStyle(2.5, 0xffffff, 0.5); bodyG.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh - edge, 16);
        bodyG.y = 0; t.y = labelY;
        onClick();
      } });
  });
  c.labelTxt = t;
  return c;
}
function panel(scene, x, y, w, h, borderColor) {
  var s = scene;
  var c = s.add.container(x, y).setDepth(90);
  var sh = s.add.graphics(); shadowRect(s, sh, -w / 2, -h / 2, w, h, 26, 0.35);
  var g = s.add.graphics();
  roundRect(s, g, -w / 2, -h / 2, w, h, 26, PAL.cream, borderColor || PAL.gold, 5);
  g.fillStyle(hex(borderColor || PAL.gold), 0.10); g.fillRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, 44, 18);
  /* jahitan titik */
  g.fillStyle(0xffffff, 0.8);
  var step = 26;
  for (var px = -w / 2 + 14; px < w / 2 - 10; px += step) {
    g.fillCircle(px, -h / 2 + 10, 1.6);
    g.fillCircle(px, h / 2 - 10, 1.6);
  }
  for (var py = -h / 2 + 14; py < h / 2 - 10; py += step) {
    g.fillCircle(-w / 2 + 10, py, 1.6);
    g.fillCircle(w / 2 - 10, py, 1.6);
  }
  /* bintang sudut */
  g.fillStyle(hex(PAL.gold), 1);
  starShape(g, -w / 2 + 10, -h / 2 + 10, 8, 3.4); g.fillPath();
  starShape(g, w / 2 - 10, -h / 2 + 10, 8, 3.4); g.fillPath();
  starShape(g, -w / 2 + 10, h / 2 - 10, 8, 3.4); g.fillPath();
  starShape(g, w / 2 - 10, h / 2 - 10, 8, 3.4); g.fillPath();
  c.add([sh, g]);
  return c;
}
function starIcon(scene, cx, cy, r, filled, delay) {
  var s = scene;
  var g = s.add.graphics().setDepth(92);
  if (filled) {
    g.fillStyle(hex(PAL.gold), 1);
    g.lineStyle(3, hex('#d9a53a'), 1);
  } else {
    g.fillStyle(0xd7dee1, 1);
    g.lineStyle(3, hex('#b3c0c5'), 1);
  }
  starShape(g, 0, 0, r, r * 0.44);
  g.fillPath(); if (filled) { g.strokePath(); }
  g.fillStyle(filled ? 0xffffff : 0x8fa0a6, 0.55);
  g.fillCircle(-r * 0.22, -r * 0.3, r * 0.14);
  var cont = s.add.container(cx, cy, [g]).setDepth(92);
  if (filled) {
    cont.setScale(0);
    s.tweens.add({ targets: cont, scale: 1, duration: 340, delay: delay || 0, ease: 'Bounce.easeOut',
      onStart: (function (i) { return function () { sfx.star(i); }; })(Math.floor((delay || 0) / 280)) });
  }
  return cont;
}
function stars3(scene, cx, cy, n, r) {
  for (var i = 0; i < 3; i++) {
    starIcon(scene, cx + (i - 1) * (r * 2.7), cy - (i === 1 ? r * 0.5 : 0), r, i < n, 250 + i * 280);
  }
}
/* banner pita kecil di atas — TIDAK menutup papan */
function banner(scene, title, sub, color, holdMs, cb) {
  var s = scene;
  var cont = s.add.container(s.scale.width / 2, -80).setDepth(94);
  var w = Math.max(360, title.length * 17 + 120);
  var g = s.add.graphics();
  /* pita dengan ujung takik */
  var y0 = -34, hh = 68;
  g.fillStyle(hex(color), 1);
  g.fillRoundedRect(-w / 2, y0, w, hh, 18);
  /* takik kiri-kanan */
  g.fillStyle(hex(color), 1);
  g.fillTriangle(-w / 2, y0 + 6, -w / 2 - 26, y0 + hh / 2, -w / 2, y0 + hh - 6);
  g.fillTriangle(w / 2, y0 + 6, w / 2 + 26, y0 + hh / 2, w / 2, y0 + hh - 6);
  g.fillStyle(hex('#ffffff'), 0.20);
  g.fillRoundedRect(-w / 2 + 6, y0 + 5, w - 12, hh / 2.6, 14);
  g.lineStyle(3, hex(PAL.cream), 0.9);
  g.strokeRoundedRect(-w / 2, y0, w, hh, 18);
  var t1 = s.add.text(0, sub ? y0 + 24 : y0 + hh / 2, title, {
    fontFamily: 'Nunito', fontSize: '30px', fontStyle: '700', color: PAL.cream,
    stroke: 'rgba(0,0,0,0.25)', strokeThickness: 4 }).setOrigin(0.5);
  cont.add([g, t1]);
  if (sub) {
    var t2 = s.add.text(0, y0 + 48, sub, { fontFamily: 'Nunito', fontSize: '15px', fontStyle: '700', color: '#ffe9b3' }).setOrigin(0.5);
    cont.add(t2);
  }
  sfx.whoosh();
  s.tweens.add({ targets: cont, y: 96, duration: 430, ease: 'Back.easeOut',
    onComplete: function () {
      s.tweens.add({ targets: cont, y: -110, duration: 340, delay: holdMs || 1200, ease: 'Back.easeIn',
        onComplete: function () { cont.destroy(); if (cb) { cb(); } } });
    } });
  return cont;
}
/* HUD kapsul atas */
function hudChip(scene, x, y, iconTxt, txt, color, w) {
  var s = scene;
  var bw = w || 150, bh = 40;
  var cont = s.add.container(x, y).setDepth(70);
  var g = s.add.graphics();
  g.fillStyle(0x17333c, 0.55); g.fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 20);
  g.lineStyle(2, hex(color || PAL.gold), 0.9); g.strokeRoundedRect(-bw / 2, -bh / 2, bw, bh, 20);
  var ic = s.add.text(-bw / 2 + 20, 0, iconTxt || '', { fontSize: '18px' }).setOrigin(0.5);
  var t = s.add.text(iconTxt ? 12 : 0, 0, txt, { fontFamily: 'Nunito', fontSize: '18px', fontStyle: '700', color: PAL.cream }).setOrigin(0.5);
  cont.add([g, ic, t]);
  cont.txt = t;
  cont.set = function (v) { t.setText(v); s.tweens.add({ targets: t, scale: 1.22, duration: 90, yoyo: true }); };
  return cont;
}
function comboBadge(scene, x, y) {
  var s = scene;
  var cont = s.add.container(x, y).setDepth(70).setAlpha(0);
  var g = s.add.graphics();
  g.fillStyle(hex(PAL.coral), 1); g.fillRoundedRect(-52, -22, 104, 44, 14);
  g.fillStyle(0xffffff, 0.18); g.fillRoundedRect(-46, -17, 92, 18, 10);
  g.lineStyle(2.5, 0xffffff, 0.85); g.strokeRoundedRect(-52, -22, 104, 44, 14);
  var t = s.add.text(0, 0, '×1', { fontFamily: 'Nunito', fontSize: '22px', fontStyle: '700', color: PAL.cream }).setOrigin(0.5);
  cont.add([g, t]);
  cont.badgeTxt = t;
  cont.show = function (combo) {
    if (combo < 3) { s.tweens.add({ targets: cont, alpha: 0, duration: 150 }); return; }
    t.setText('×' + Math.min(1 + Math.floor(combo / 4), 4));
    cont.setAlpha(1);
    s.tweens.add({ targets: cont, scale: 1.3, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
    sfx.combo(combo);
  };
  return cont;
}

/* ---------------- maskot Bri v2: chibi besar & hidup ---------------- */
function makeBri(scene, x, y, scale, opts) {
  var s = scene;
  var k = scale || 1;
  var o = opts || {};
  var root = s.add.container(x, y).setDepth(o.depth || 65);
  /* bayangan tanah (tidak ikut squash) */
  var sh = s.add.ellipse(0, 54 * k, 66 * k, 16 * k, 0x000000, 0.20);
  root.add(sh);
  var body = s.add.container(0, 0);
  root.add(body);
  /* kaki */
  var feet = s.add.graphics();
  feet.fillStyle(hex(PAL.tealDark), 1);
  feet.fillEllipse(-16 * k, 48 * k, 24 * k, 13 * k);
  feet.fillEllipse(16 * k, 48 * k, 24 * k, 13 * k);
  /* badan bulat */
  var bod = s.add.graphics();
  bod.lineStyle(3.2 * k, hex(PAL.tealDark), 1);
  bod.fillStyle(hex(PAL.teal), 1);
  bod.fillEllipse(0, 6 * k, 74 * k, 78 * k);
  /* highlight puncak */
  bod.fillStyle(0xffffff, 0.22);
  bod.fillEllipse(-8 * k, -14 * k, 42 * k, 22 * k);
  /* perut krem */
  bod.fillStyle(hex(PAL.cream), 1);
  bod.fillEllipse(0, 18 * k, 42 * k, 42 * k);
  /* telinga */
  bod.fillStyle(hex(PAL.tealDark), 1);
  bod.fillCircle(-24 * k, -32 * k, 12.5 * k);
  bod.fillCircle(24 * k, -32 * k, 12.5 * k);
  bod.fillStyle(hex(PAL.teal), 1);
  bod.fillCircle(-24 * k, -32 * k, 9.5 * k);
  bod.fillCircle(24 * k, -32 * k, 9.5 * k);
  bod.fillStyle(hex(PAL.creamSoft), 1);
  bod.fillCircle(-24 * k, -32 * k, 5 * k);
  bod.fillCircle(24 * k, -32 * k, 5 * k);
  /* lengan */
  var armL = s.add.circle(-38 * k, 16 * k, 10.5 * k, hex(PAL.tealDark));
  var armR = s.add.circle(38 * k, 16 * k, 10.5 * k, hex(PAL.tealDark));
  var armL2 = s.add.circle(-38 * k, 16 * k, 7.5 * k, hex(PAL.teal));
  var armR2 = s.add.circle(38 * k, 16 * k, 7.5 * k, hex(PAL.teal));
  /* mata */
  var eyeL = s.add.container(-14 * k, -14 * k);
  var eyeR = s.add.container(14 * k, -14 * k);
  var eyeLG = s.add.graphics(); eyeLG.fillStyle(hex(PAL.ink), 1); eyeLG.fillCircle(0, 0, 6.2 * k);
  eyeLG.fillStyle(0xffffff, 0.95); eyeLG.fillCircle(-2 * k, -2.4 * k, 2.2 * k);
  var eyeRG = s.add.graphics(); eyeRG.fillStyle(hex(PAL.ink), 1); eyeRG.fillCircle(0, 0, 6.2 * k);
  eyeRG.fillStyle(0xffffff, 0.95); eyeRG.fillCircle(-2 * k, -2.4 * k, 2.2 * k);
  eyeL.add(eyeLG); eyeR.add(eyeRG);
  /* pipi */
  var g2 = s.add.graphics();
  g2.fillStyle(hex(PAL.coral), 0.30);
  g2.fillCircle(-22 * k, -2 * k, 6 * k);
  g2.fillCircle(22 * k, -2 * k, 6 * k);
  /* mulut (digambar ulang per mood) */
  var mouth = s.add.graphics();
  function drawMouth(kind) {
    mouth.clear();
    mouth.lineStyle(2.8 * k, hex(PAL.ink), 1);
    if (kind === 'happy') {
      mouth.beginPath(); mouth.arc(0, -4 * k, 9 * k, 25 * Math.PI / 180, 155 * Math.PI / 180);
      mouth.strokePath();
      mouth.fillStyle(hex(PAL.coral), 1);
      mouth.beginPath(); mouth.arc(0, -2 * k, 6.5 * k, 20 * Math.PI / 180, 160 * Math.PI / 180);
      mouth.strokePath();
    } else if (kind === 'sad') {
      mouth.beginPath(); mouth.arc(0, 8 * k, 8 * k, 205 * Math.PI / 180, 335 * Math.PI / 180);
      mouth.strokePath();
    } else if (kind === 'wow') {
      mouth.fillStyle(hex(PAL.ink), 1);
      mouth.fillCircle(0, 0, 5.2 * k);
      mouth.fillStyle(hex(PAL.coral), 1);
      mouth.fillCircle(0, 1.8 * k, 3 * k);
    } else {
      mouth.beginPath(); mouth.arc(0, -3 * k, 7 * k, 40 * Math.PI / 180, 140 * Math.PI / 180);
      mouth.strokePath();
    }
  }
  drawMouth('happy');
  /* bintang kepala */
  var star = s.add.graphics();
  star.fillStyle(hex(PAL.gold), 1);
  star.lineStyle(1.6 * k, hex(PAL.goldDark), 1);
  starShape(star, 0, 0, 8.5 * k, 3.6 * k);
  star.fillPath(); star.strokePath();
  var starCont = s.add.container(0, -48 * k, [star]);
  body.add([feet, bod, armL, armR, armL2, armR2, g2, eyeL, eyeR, mouth, starCont]);

  /* idle: napas + bintang goyang + lengan bergoyang */
  s.tweens.add({ targets: body, scaleY: 1.045, scaleX: 0.972, duration: 1150, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  s.tweens.add({ targets: starCont, angle: 12, y: '-=3', duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  s.tweens.add({ targets: [armL, armL2], y: '+=5', duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  s.tweens.add({ targets: [armR, armR2], y: '-=5', duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  var blink = function () {
    s.tweens.add({ targets: [eyeL, eyeR], scaleY: 0.08, duration: 85, yoyo: true,
      onComplete: function () { s.time.delayedCall(1500 + Math.random() * 2600, blink); } });
  };
  s.time.delayedCall(1800, blink);

  var moodCur = 'happy';
  body.mood = function (m) {
    moodCur = m;
    drawMouth(m);
    if (m === 'happy') {
      s.tweens.add({ targets: body, y: body.y - 14 * k, duration: 150, yoyo: true, ease: 'Quad.easeOut' });
      s.tweens.add({ targets: [armL, armL2, armR, armR2], y: '-=' + (16 * k), duration: 160, yoyo: true, repeat: 1 });
      sparkleBurst(s, root.x, root.y - 50 * k, 0xf3c861, 6, 0.7);
    } else if (m === 'sad') {
      s.tweens.add({ targets: body, angle: 7, duration: 90, yoyo: true, repeat: 3 });
    } else if (m === 'wow') {
      s.tweens.add({ targets: [eyeL, eyeR], scale: 1.45, duration: 130, yoyo: true });
    }
  };
  body.cheer = function () {
    body.mood('happy');
    s.tweens.add({ targets: body, y: body.y - 22 * k, duration: 170, ease: 'Quad.easeOut', yoyo: true });
    s.tweens.add({ targets: starCont, angle: 360, duration: 500, ease: 'Cubic.easeOut' });
  };
  root.mouth = mouth;
  root.body = body;
  root.mood = function (m) { body.mood(m); };
  root.cheer = function () { body.cheer(); };
  return root;
}

/* ---------------- layar pilih jenjang (dipakai semua game) ---------------- */
function levelSelect(scene, cfg) {
  var s = scene, W = s.scale.width, H = s.scale.height;
  var c = s.add.container(0, 0).setDepth(50);
  var ttl = s.add.text(W / 2, 64, cfg.title, { fontFamily: 'Nunito', fontSize: '40px', fontStyle: '700',
    color: cfg.dark ? PAL.cream : PAL.ink, stroke: cfg.dark ? '' : PAL.cream, strokeThickness: cfg.dark ? 0 : 6 }).setOrigin(0.5);
  var sub = s.add.text(W / 2, 106, cfg.sub, { fontFamily: 'Nunito', fontSize: '17px', fontStyle: '700',
    color: cfg.dark ? '#f3c861' : PAL.teal }).setOrigin(0.5);
  c.add([ttl, sub]);
  var cardW = 190, gap = 26;
  var totalW = cfg.levels.length * cardW + (cfg.levels.length - 1) * gap;
  cfg.levels.forEach(function (lv, i) {
    var lx = W / 2 - totalW / 2 + cardW / 2 + i * (cardW + gap);
    var ly = H / 2 + 6;
    var locked = !lv.unlocked;
    var cont = s.add.container(lx, ly);
    var g = s.add.graphics();
    var col = locked ? '#8fa0a6' : (i === 0 ? PAL.teal : i === 1 ? PAL.gold : PAL.coral);
    shadowRect(s, g, -cardW / 2, -110, cardW, 220, 22, 0.28);
    roundRect(s, g, -cardW / 2, -110, cardW, 220, 22, locked ? '#e8ecee' : PAL.cream, col, 5);
    g.fillStyle(hex(col), 0.14); g.fillRoundedRect(-cardW / 2 + 8, -102, cardW - 16, 56, 16);
    cont.add(g);
    var num = s.add.text(0, -74, String(i + 1), { fontFamily: 'Nunito', fontSize: '44px', fontStyle: '700', color: locked ? '#9fb0b6' : col }).setOrigin(0.5);
    var nm = s.add.text(0, -20, lv.name, { fontFamily: 'Nunito', fontSize: '21px', fontStyle: '700',
      color: locked ? '#9fb0b6' : PAL.ink }).setOrigin(0.5);
    var ds = s.add.text(0, 8, lv.desc, { fontFamily: 'Nunito', fontSize: '13.5px', fontStyle: '700',
      color: locked ? '#a7b7bd' : PAL.tealDark, align: 'center', wordWrap: { width: cardW - 30 } }).setOrigin(0.5);
    cont.add([num, nm, ds]);
    if (locked) {
      var lk = s.add.graphics();
      lk.fillStyle(hex('#9fb0b6'), 1);
      lk.fillRoundedRect(-11, -6, 22, 17, 4);
      lk.lineStyle(3.4, hex('#9fb0b6'), 1);
      lk.beginPath(); lk.arc(0, -8, 7.5, Math.PI, 0); lk.strokePath();
      cont.add(lk);
      cont.setAlpha(0.72);
    } else {
      for (var st = 0; st < 3; st++) {
        var sg = s.add.graphics();
        sg.fillStyle(st < lv.stars ? hex(PAL.gold) : hex('#d7dee1'), 1);
        starShape(sg, 0, 0, 11, 4.8); sg.fillPath();
        cont.add(sg);
        sg.x = (st - 1) * 30; sg.y = 52;
      }
      cont.setSize(cardW, 220).setInteractive({ useHandCursor: true });
      cont.on('pointerover', function () { s.tweens.add({ targets: cont, scale: 1.05, y: ly - 6, duration: 120, ease: 'Back.easeOut' }); });
      cont.on('pointerout', function () { s.tweens.add({ targets: cont, scale: 1, y: ly, duration: 120 }); });
      cont.on('pointerdown', function () {
        sfx.tap();
        s.tweens.add({ targets: cont, scale: 0.92, duration: 70, yoyo: true, onComplete: function () { lv.onPick(); } });
      });
    }
    cont.setAlpha(0);
    cont.y = ly + 40;
    s.tweens.add({ targets: cont, alpha: 1, y: ly, duration: 340, delay: i * 90, ease: 'Back.easeOut' });
    c.add(cont);
  });
  if (cfg.backLabel) {
    c.add(button(s, W / 2, H - 46, cfg.backLabel, PAL.maroon, cfg.onBack, 200, 48, 20));
  }
  return c;
}

/* ---------------- progres localStorage ---------------- */
function progress(gameKey) {
  function key(lvl) { return 'bri3-' + gameKey + '-s' + lvl; }
  return {
    stars: function (lvl) { try { return parseInt(localStorage.getItem(key(lvl)) || '0', 10); } catch (e) { return 0; } },
    save: function (lvl, stars) {
      try { if (stars > this.stars(lvl)) { localStorage.setItem(key(lvl), String(stars)); } } catch (e) {}
    },
    unlocked: function (lvl) { return lvl === 1 || this.stars(lvl - 1) >= 1; },
    total: function () { return this.stars(1) + this.stars(2) + this.stars(3); }
  };
}
/* tunggu font siap agar canvas-texture memakai Amiri/Nunito asli */
function waitFonts(cb) {
  var done = false;
  function go() { if (done) { return; } done = true; cb(); }
  setTimeout(go, 1600);
  try {
    if (document.fonts && document.fonts.load) {
      /* font base64 hanya diunduh saat ada yang memakainya — paksakan load */
      var p1 = document.fonts.load('700 24px Nunito', 'ABC abc 123');
      var p2 = document.fonts.load('400 24px Nunito', 'ABC abc 123');
      var p3 = document.fonts.load('700 48px Amiri', 'بتثجحخد');
      Promise.all([p1, p2, p3]).then(go).catch(go);
      if (document.fonts.ready && document.fonts.ready.then) {
        document.fonts.ready.then(go);
      }
    } else { go(); }
  } catch (e) { go(); }
}

return {
  PAL: PAL, HIJAIYAH_STR: HIJAIYAH_STR,
  hex: hex, rnd: rnd, shuffle: shuffle,
  roundRect: roundRect, shadowRect: shadowRect, starShape: starShape,
  tex: tex, rrPath: rrPath, skyGradKey: skyGradKey, glowKey: glowKey,
  cardFaceKey: cardFaceKey, cardBackKey: cardBackKey,
  sfx: sfx, sky: sky, burst: burst, sparkleBurst: sparkleBurst, confetti: confetti,
  trail: trail, ring: ring, floatText: floatText, shake: shake, flash: flash,
  button: button, panel: panel, starIcon: starIcon, stars3: stars3,
  banner: banner, hudChip: hudChip, comboBadge: comboBadge,
  makeBri: makeBri, levelSelect: levelSelect,
  progress: progress, waitFonts: waitFonts
};
})();
