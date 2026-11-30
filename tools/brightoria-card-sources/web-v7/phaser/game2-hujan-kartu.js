/* ============================================================
   BRIGHTORIA — GAME 2: HUJAN KARTU (Phaser, offline)
   Tangkap kartu sesuai target sebelum lewat garis emas!
   v4: langit malam + siluet masjid + lentera terbang,
   kartu jatuh bercahaya dengan trail, pad lajur menyala,
   combo & PERFECT, kartu bom di jenjang tinggi.
   ============================================================ */
(function () {
'use strict';
var B = BJ, W = 960, H = 540;
var HIT_Y = 436; /* garis emas — kontrak smoke test */

var LANE_COLOR = [B.PAL.teal, B.PAL.gold, B.PAL.purple];
var LANE_HEX = [0x198576, 0xd9a53a, 0x70408f];

var LEVELS = [
  { nama: 'GERIMIS', desc: 'lambat & santai\n60 detik · tangkap 10', dur: 60, quota: 10,
    spawn: 1.55, speed: 105, bombP: 0, hearts: 5 },
  { nama: 'HUJAN DERAS', desc: 'lebih cepat\n75 detik · tangkap 14', dur: 75, quota: 14,
    spawn: 1.1, speed: 150, bombP: 0.10, hearts: 5 },
  { nama: 'BADAI KARTU', desc: 'secepat kilat + kartu bom\n90 detik · tangkap 18', dur: 90, quota: 18,
    spawn: 0.85, speed: 195, bombP: 0.20, hearts: 5 }
];

var pending = 'menu', levelIdx = 1;
var S = { phase: 'menu', finished: false, win: false, score: 0, combo: 0, hearts: 5,
  caught: 0, quota: 10, time: 0, wrongTaps: 0 };
var scene, cards = [], target = null, gtime = 0, nextSpawn = 0.6;
var progOf = function (l) { return B.progress('hujan'); };

/* set huruf: pasangan arabic ↔ bacaan */
var SETS = [
  ['بَ','ba'],['تَ','ta'],['ثَ','tsa'],['جَ','ja'],['دَ','da'],['رَ','ra'],['سَ','sa'],['عَ','a'],
  ['فَ','fa'],['كَ','ka'],['لَ','la'],['مَ','ma'],['نَ','na'],['وَ','wa'],['هَ','ha'],['يَ','ya']
];

var GameScene = {
  create: function () {
    scene = this;
    if (pending === 'game') { runGame(); }
    else { buildMenu(); }
    window.__gameReady = true;
  },
  update: function (time, delta) {
    if (S.phase !== 'game' || S.finished || !S._tick) { return; }
    var dt = Math.min(delta, 250) / 1000;
    S._tick(dt);
  }
};
function gotoMenu() { pending = 'menu'; S.phase = 'menu'; scene.scene.restart(); }
function gotoGame(l) { levelIdx = l; pending = 'game'; S.phase = 'game'; scene.scene.restart(); }

/* ============================================================ MENU */
function buildMenu() {
  var s = scene;
  nightSky(s);
  var tiles = s.add.container(W / 2, 100);
  var bg = s.add.graphics();
  B.roundRect(s, bg, -310, -70, 620, 140, 30, '#123340', B.PAL.gold, 6);
  bg.fillStyle(0xffffff, 0.07); bg.fillRoundedRect(-300, -62, 600, 60, 22);
  tiles.add(bg);
  var t1 = s.add.text(0, -32, 'HUJAN KARTU HIJAIYAH', { fontFamily: 'Nunito', fontSize: '42px',
    fontStyle: '700', color: B.PAL.gold }).setOrigin(0.5);
  var t2 = s.add.text(0, 20, 'Tangkap kartu sesuai bacaan target sebelum melewati garis emas!', {
    fontFamily: 'Nunito', fontSize: '16.5px', fontStyle: '700', color: '#cfe9e2' }).setOrigin(0.5);
  tiles.add([t1, t2]);
  s.tweens.add({ targets: tiles, y: 105, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  var bri = B.makeBri(s, 122, H - 108, 1.7, { depth: 35 });
  /* payung Bri? kartu target contoh */
  var demo = s.add.image(240, H - 190, B.cardFaceKey(s, 'بَ', 'ba', 'gold')).setScale(0.52).setAngle(-10).setDepth(34);
  s.tweens.add({ targets: demo, y: H - 200, angle: -4, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  /* garis emas demo */
  var gl = s.add.rectangle(W / 2 + 40, H - 56, W - 380, 5, B.hex(B.PAL.gold), 0.85).setDepth(33);
  s.tweens.add({ targets: gl, alpha: 0.4, duration: 700, yoyo: true, repeat: -1 });

  /* kartu jenjang */
  B.levelSelect(s, {
    title: '', sub: '',
    dark: true,
    levels: LEVELS.map(function (lv, i) {
      var dp = progOf();
      return {
        name: lv.nama, desc: lv.desc,
        stars: dp.stars(i + 1),
        unlocked: dp.unlocked(i + 1),
        onPick: function () { gotoGame(i + 1); }
      };
    }),
    backLabel: ''
  });
  var starHud = B.hudChip(s, W - 92, 40, '★', '' + progOf().total(), B.PAL.gold, 110).setDepth(52);
}

/* ============================================================ LANGIT MALAM KOSTUM */
function nightSky(s, smallMoon) {
  B.sky(s, {
    top: '#0d2230', bottom: '#1d4653', dark: true, stars: true,
    bokeh: ['#1d3a44', '#2b4d5c'], clouds: '#2b4d5c', letters: true,
    hills: false, orbX: smallMoon ? 0.06 : 0.5, orbY: smallMoon ? 0.10 : 0.16, orbR: smallMoon ? 22 : 30
  });
  /* siluet masjid + kota */
  var g = s.add.graphics().setDepth(-105);
  g.fillStyle(0x0a1c26, 1);
  g.fillRect(0, H - 120, W, 120);
  /* kubah besar tengah */
  g.fillEllipse(W / 2, H - 108, 300, 150);
  g.fillRect(W / 2 - 150, H - 108, 300, 60);
  /* menara */
  [[W / 2 - 210, 190, 26], [W / 2 + 210, 190, 26]].forEach(function (m) {
    g.fillRect(m[0] - 14, H - m[1], 28, m[1] - 60);
    g.fillCircle(m[0], H - m[1] - 6, 16);
    g.fillCircle(m[0], H - m[1] - 34, 5);
  });
  /* kubah kecil samping */
  g.fillEllipse(W / 2 - 330, H - 96, 170, 110);
  g.fillEllipse(W / 2 + 330, H - 96, 170, 110);
  /* jendela menyala */
  g.fillStyle(B.hex(B.PAL.gold), 0.55);
  for (var i = 0; i < 10; i++) {
    g.fillCircle(W / 2 + (Math.random() * 500 - 250), H - 60 - Math.random() * 50, 3.4);
  }
  /* tanah depan gelap */
  g.fillStyle(0x081720, 1);
  g.fillRect(0, H - 34, W, 34);
  g.fillStyle(0x0e3340, 1);
  g.fillRect(0, H - 38, W, 6);
  /* lentera terbang naik */
  var glowK = B.glowKey(s);
  for (var q = 0; q < 7; q++) {
    var lx = 60 + Math.random() * (W - 120);
    var ly = H - 40 - Math.random() * H * 0.7;
    var lan = s.add.container(lx, ly).setDepth(-104);
    var gl2 = s.add.image(0, 0, glowK).setScale(0.5).setTint(0xffb64f).setAlpha(0.8);
    var body = s.add.rectangle(0, 0, 10, 14, 0xf6b73c).setAngle(0);
    body.setStrokeStyle(1.5, 0xfff3d9, 0.8);
    lan.add([gl2, body]);
    driftLantern(lan);
  }
  function driftLantern(lan) {
    s.tweens.add({ targets: lan, y: -40, x: lan.x + (Math.random() * 80 - 40), duration: 14000 + Math.random() * 9000,
      ease: 'Sine.easeIn',
      onComplete: function () {
        lan.y = H + 30; lan.x = 60 + Math.random() * (W - 120);
        driftLantern(lan);
      } });
    s.tweens.add({ targets: lan, alpha: 0.55, duration: 1200, yoyo: true, repeat: -1 });
  }
}

/* ============================================================ GAME */
var combo, heartIcons = [], timerBar, padGlows = [];
function runGame() {
  var s = scene;
  var lv = LEVELS[levelIdx - 1];
  S.finished = false; S.win = false; S.score = 0; S.combo = 0;
  S.hearts = lv.hearts; S.caught = 0; S.quota = lv.quota; S.wrongTaps = 0;
  gtime = 0; nextSpawn = 0.9;
  cards = []; heartIcons = []; padGlows = [];
  nightSky(s, true);

  /* HUD atas */
  var chipScore = B.hudChip(s, 84, 28, '✦', '0', B.PAL.gold, 130).setDepth(60);
  var chipCaught = B.hudChip(s, 226, 28, '⚡', '0/' + lv.quota, B.PAL.teal, 140).setDepth(60);
  var chipLvl = B.hudChip(s, 360, 28, '', 'LV' + levelIdx, B.PAL.purple, 72).setDepth(60);
  /* hearts */
  for (var hi = 0; hi < lv.hearts; hi++) {
    var h = s.add.text(446 + hi * 34, 28, '❤', { fontSize: '24px', color: '#e35d4d' })
      .setOrigin(0.5).setDepth(60);
    heartIcons.push(h);
  }
  /* timer kanan */
  var tbg = s.add.graphics().setDepth(60);
  tbg.fillStyle(0x17333c, 0.6); tbg.fillRoundedRect(W - 172, 10, 130, 36, 18);
  tbg.lineStyle(2, B.hex(B.PAL.gold), 0.9); tbg.strokeRoundedRect(W - 172, 10, 130, 36, 18);
  timerBar = s.add.graphics().setDepth(61);
  drawTimer();
  var timerTxt = s.add.text(W - 107, 28, '' + Math.ceil(lv.dur), { fontFamily: 'Nunito',
    fontSize: '19px', fontStyle: '700', color: B.PAL.cream }).setOrigin(0.5).setDepth(61);
  function drawTimer() {
    timerBar.clear();
    var frac = Math.max(0, 1 - gtime / lv.dur);
    timerBar.fillStyle(frac > 0.35 ? B.hex(B.PAL.teal) : B.hex(B.PAL.coral), 1);
    timerBar.fillRoundedRect(W - 166, 16, Math.max(4, 96 * frac), 24, 12);
  }
  S._drawTimer = function () { drawTimer(); timerTxt.setText('' + Math.max(0, Math.ceil(lv.dur - gtime))); };

  /* papan lajur */
  var laneL = 330, laneR = W - 24;
  var laneW = (laneR - laneL) / 3;
  var boardG = s.add.graphics().setDepth(1);
  boardG.fillStyle(0x0f2e3a, 0.55);
  boardG.fillRoundedRect(laneL, 64, laneR - laneL, H - 100, 24);
  boardG.lineStyle(2, 0x2b5a68, 1);
  boardG.strokeRoundedRect(laneL, 64, laneR - laneL, H - 100, 24);
  /* pemisah lajur putus-putus */
  for (var li = 1; li < 3; li++) {
    var lx = laneL + laneW * li;
    boardG.lineStyle(2.5, 0x2b5a68, 0.9);
    for (var yy = 80; yy < H - 70; yy += 22) {
      boardG.lineBetween(lx, yy, lx, yy + 11);
    }
  }
  /* label lajur + pad penangkap */
  var laneLabels = ['KIRI', 'TENGAH', 'KANAN'];
  for (var p = 0; p < 3; p++) {
    var px = laneL + laneW * p + laneW / 2;
    var pad = s.add.container(px, H - 52).setDepth(20);
    var pg = s.add.graphics();
    pg.fillStyle(B.hex(LANE_COLOR[p]), 0.30);
    pg.fillRoundedRect(-laneW / 2 + 12, -24, laneW - 24, 44, 14);
    pg.lineStyle(3, B.hex(LANE_COLOR[p]), 0.9);
    pg.strokeRoundedRect(-laneW / 2 + 12, -24, laneW - 24, 44, 14);
    var pt = s.add.text(0, 0, laneLabels[p], { fontFamily: 'Nunito', fontSize: '15px',
      fontStyle: '700', color: B.PAL.cream, stroke: '#0a2a33', strokeThickness: 3 }).setOrigin(0.5);
    pad.add([pg, pt]);
    padGlows.push(pg);
    s.tweens.add({ targets: pad, y: H - 54, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    /* interaksi klik lajur */
    var zone = s.add.rectangle(px, (64 + H) / 2 - 20, laneW, H - 120, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true }).setDepth(15);
    zone.on('pointerdown', (function (ln, px2) {
      return function () { doTap(ln, px2); };
    })(p, px));
  }

  /* garis emas */
  var goldLine = s.add.rectangle((laneL + laneR) / 2, HIT_Y, laneR - laneL, 6, B.hex(B.PAL.gold), 0.95).setDepth(18);
  var goldGlow = s.add.image((laneL + laneR) / 2, HIT_Y, B.glowKey(s)).setDisplaySize(laneR - laneL + 60, 60)
    .setTint(0xffd97a).setAlpha(0.5).setDepth(17);
  s.tweens.add({ targets: goldGlow, alpha: 0.22, scale: 1.05, duration: 850, yoyo: true, repeat: -1 });
  s.tweens.add({ targets: goldLine, alpha: 0.5, duration: 700, yoyo: true, repeat: -1 });
  var goldLbl = s.add.text((laneL + laneR) / 2, HIT_Y - 22, '▼ GARIS EMAS ▼', {
    fontFamily: 'Nunito', fontSize: '13px', fontStyle: '700', color: B.PAL.gold,
    stroke: '#0a2a33', strokeThickness: 3 }).setOrigin(0.5).setDepth(19);

  /* kartu target kiri */
  var tPanel = s.add.container(130, 190).setDepth(30);
  var tShadow = s.add.graphics();
  B.shadowRect(s, tShadow, -86, -112, 172, 224, 22, 0.4);
  var tG = s.add.graphics();
  B.roundRect(s, tG, -86, -112, 172, 224, 22, B.PAL.cream, B.PAL.gold, 5);
  tG.fillStyle(B.hex(B.PAL.gold), 0.14); tG.fillRoundedRect(-78, -104, 156, 58, 16);
  tPanel.add([tShadow, tG]);
  var tLbl = s.add.text(0, -76, 'CARI BACAAN', { fontFamily: 'Nunito', fontSize: '15px',
    fontStyle: '700', color: B.PAL.tealDark }).setOrigin(0.5);
  var tAr = s.add.text(0, -6, '', { fontFamily: 'Amiri, Georgia, serif', fontSize: '86px',
    color: '#941737' }).setOrigin(0.5);
  var tLat = s.add.text(0, 66, '', { fontFamily: 'Nunito', fontSize: '26px', fontStyle: '700',
    color: B.PAL.teal }).setOrigin(0.5);
  tPanel.add([tLbl, tAr, tLat]);
  var tRing = s.add.circle(0, 0, 96, 0xf3c861, 0);
  tRing.setStrokeStyle(3, 0xf3c861, 0.7);
  tPanel.add(tRing);
  s.tweens.add({ targets: tRing, scale: 1.18, alpha: 0, duration: 1100, repeat: -1 });
  s.tweens.add({ targets: tPanel, y: 196, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  combo = B.comboBadge(s, 130, 330);

  /* Bri kecil kanan bawah */
  var bri = B.makeBri(s, 210, H - 96, 1.0, { depth: 40 });

  newTarget();
  spawnCard(); /* kartu pertama langsung terlihat */
  function newTarget() {
    target = SETS[Math.floor(Math.random() * SETS.length)];
    tAr.setText(target[0]);
    tLat.setText('"' + target[1] + '"');
    s.tweens.add({ targets: [tAr, tLat], scale: 0.6, duration: 90, yoyo: true,
      onComplete: function () { s.tweens.add({ targets: [tAr, tLat], scale: 1, duration: 120, ease: 'Back.easeOut' }); } });
    B.ring(s, 130, 190, B.PAL.gold, 70);
  }

  /* ---------- spawn & tangkap ---------- */
  function spawnCard() {
    var lane = Math.floor(Math.random() * 3);
    var isBomb = lv.bombP > 0 && Math.random() < lv.bombP;
    var kind, ar, lat, variant;
    if (isBomb) {
      kind = 'bomb'; ar = ''; lat = 'BOM!'; variant = 'coral';
      var x = laneL + laneW * lane + laneW / 2;
      makeCard(x, lane, kind, ar, lat, variant, 0xff5d4d);
      return;
    }
    if (Math.random() < 0.45) {
      ar = target[0]; lat = target[1]; kind = 'match';
    } else {
      var pick;
      do { pick = SETS[Math.floor(Math.random() * SETS.length)]; } while (pick[1] === target[1]);
      ar = pick[0]; lat = pick[1]; kind = 'wrong';
    }
    variant = kind === 'match' ? 'gold' : 'teal';
    var tint = kind === 'match' ? 0xffd97a : 0x9fd8cc;
    var x = laneL + laneW * lane + laneW / 2;
    makeCard(x, lane, kind, ar, lat, variant, tint);
  }
  function makeCard(x, lane, kind, ar, lat, variant, tint) {
    var key = kind === 'bomb' ? bombKey(s) : B.cardFaceKey(s, ar, lat, variant);
    var cont = s.add.container(x, -52).setDepth(25);
    var glow = s.add.image(0, 0, B.glowKey(s)).setScale(1.15).setTint(tint).setAlpha(0.55);
    var img = s.add.image(0, 0, key).setDisplaySize(94, 126);
    cont.add([glow, img]);
    var rec = { cont: cont, y: -52, baseX: x, lane: lane, kind: kind, lat: lat,
      phase: Math.random() * Math.PI * 2, tint: tint };
    cards.push(rec);
  }
  function bombKey(sc) {
    return B.tex(sc, 'bj-face-bomb', 220, 300, function (ctx, w, h) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2a1015'); g.addColorStop(1, '#571c1c');
      ctx.fillStyle = g;
      B.rrPath(ctx, 6, 6, w - 12, h - 12, 24); ctx.fill();
      ctx.lineWidth = 7; ctx.strokeStyle = '#e35d4d';
      B.rrPath(ctx, 6, 6, w - 12, h - 12, 24); ctx.stroke();
      /* bom */
      ctx.fillStyle = '#17333c';
      ctx.beginPath(); ctx.arc(w / 2, h / 2 - 10, 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b4d5c';
      ctx.beginPath(); ctx.arc(w / 2 - 16, h / 2 - 26, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d9a53a'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(w / 2 + 8, h / 2 - 58);
      ctx.quadraticCurveTo(w / 2 + 40, h / 2 - 90, w / 2 + 26, h / 2 - 108);
      ctx.stroke();
      /* percikan */
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath(); ctx.arc(w / 2 + 26, h / 2 - 112, 9, 0, Math.PI * 2); ctx.fill();
      ctx.font = '700 34px Nunito, Arial, sans-serif';
      ctx.fillStyle = '#ff8f7d';
      ctx.textAlign = 'center';
      ctx.fillText('JANGAN TAP!', w / 2, h - 56);
    });
  }

  window.__rainDoTap = doTap;

  /* per-frame: waktu, spawn, gerak kartu (dipanggil dari update) */
  S._tick = function (dt) {
    gtime += dt;
    S.time = gtime;
    if (S._drawTimer) { S._drawTimer(); }
    var spd = lv.speed * (1 + Math.min(gtime / lv.dur, 1) * 0.35);
    if (gtime >= nextSpawn) {
      spawnCard();
      nextSpawn = gtime + lv.spawn * (0.72 + Math.random() * 0.5);
    }
    for (var i = cards.length - 1; i >= 0; i--) {
      var c = cards[i];
      c.y += spd * dt;
      c.cont.y = c.y;
      c.cont.x = c.baseX + Math.sin(gtime * 2.1 + c.phase) * 9;
      c.cont.angle = Math.sin(gtime * 1.7 + c.phase) * 7;
      if (Math.random() < 0.14) { B.trail(s, c.cont.x + (Math.random() * 20 - 10), c.y - 58, c.tint); }
      if (c.y > H - 6) {
        if (c.kind === 'match') {
          S.combo = 0; combo && combo.show(0);
          B.floatText(s, c.cont.x, H - 80, 'MELESET', '#9fb0b6', 20);
        }
        c.cont.destroy(); cards.splice(i, 1);
      }
    }
    if (gtime >= lv.dur) {
      finish(S.caught >= lv.quota);
    }
  };

  function doTap(lane, fx, fy) {
    if (S.finished) { return false; }
    var px = fx != null ? fx : (330 + laneW * lane + laneW / 2);
    /* pad menyala */
    var pg = padGlows[lane];
    if (pg) {
      pg.setAlpha(1);
      s.tweens.add({ targets: pg, alpha: 0.3, duration: 240 });
    }
    /* cari kartu terdekat di lajur ini dalam jendela garis emas */
    var best = null, bestD = 1e9;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (c.lane !== lane) { continue; }
      var d = Math.abs(c.y - HIT_Y);
      if (d < 85 && d < bestD) { bestD = d; best = c; }
    }
    if (!best) {
      B.sfx.tap();
      return false;
    }
    if (best.kind === 'bomb') {
      hitBomb(best);
      cards.splice(cards.indexOf(best), 1);
      return true;
    }
    if (best.kind === 'match') {
      hitMatch(best, bestD);
      cards.splice(cards.indexOf(best), 1);
      return true;
    }
    hitWrong(best);
    cards.splice(cards.indexOf(best), 1);
    return true;
  }

  function hitMatch(c, d) {
    var perfect = d <= 16;
    var mult = Math.min(1 + Math.floor(S.combo / 4), 4);
    var pts = (perfect ? 150 : 100) * mult;
    S.score += pts;
    S.combo++;
    S.caught++;
    combo.show(S.combo);
    chipScore.set('' + S.score);
    chipCaught.set(S.caught + '/' + lv.quota);
    B.sfx.match();
    if (perfect) { B.sfx.perfect(); B.floatText(s, c.cont.x, HIT_Y - 56, 'PERFECT!', B.PAL.gold, 30); }
    else { B.floatText(s, c.cont.x, HIT_Y - 56, '+' + pts, '#cfe9e2', 24); }
    B.sparkleBurst(s, c.cont.x, HIT_Y - 10, perfect ? 0xffd97a : 0x9fd8cc, perfect ? 16 : 10, 1.2);
    B.ring(s, c.cont.x, HIT_Y - 10, LANE_COLOR[c.lane], 52);
    var t = c.cont;
    s.tweens.add({ targets: t, y: HIT_Y - 120, scale: 1.3, alpha: 0, duration: 260, ease: 'Quad.easeOut',
      onComplete: function () { t.destroy(); } });
    if (bri && bri.mood) { bri.mood('happy'); }
    /* target baru setelah beberapa tangkapan */
    if (S.caught % 3 === 0) { newTarget(); }
    if (S.caught >= lv.quota) {
      s.time.delayedCall(500, function () { finish(true); });
    }
  }
  function hitWrong(c) {
    S.wrongTaps++;
    S.combo = 0;
    combo.show(0);
    loseHeart(c.cont.x, HIT_Y - 40);
    B.sfx.wrong();
    B.floatText(s, c.cont.x, HIT_Y - 56, 'SALAH!', '#ff8f7d', 26);
    B.flash(s, 0xc14d38, 160);
    B.shake(s, 200, 0.007);
    var t = c.cont;
    s.tweens.add({ targets: t, alpha: 0, angle: 40, scale: 0.6, duration: 240,
      onComplete: function () { t.destroy(); } });
    if (bri && bri.mood) { bri.mood('sad'); }
  }
  function hitBomb(c) {
    S.wrongTaps++;
    S.combo = 0;
    combo.show(0);
    B.sfx.bomb();
    B.floatText(s, c.cont.x, HIT_Y - 56, 'BOM! -2', '#ff8f7d', 28);
    B.flash(s, 0xc14d38, 220);
    B.shake(s, 320, 0.012);
    B.burst(s, c.cont.x, HIT_Y - 20, ['#e35d4d', '#ffd97a', '#17333c'], 22, 1.5);
    loseHeart(c.cont.x, HIT_Y - 40);
    loseHeart(c.cont.x + 18, HIT_Y - 40);
    var t = c.cont;
    t.destroy();
  }
  function loseHeart(x, y) {
    S.hearts--;
    var idx = Math.max(0, S.hearts);
    if (heartIcons[idx]) {
      s.tweens.add({ targets: heartIcons[idx], y: 8, alpha: 0, angle: 30, duration: 320, ease: 'Quad.easeIn',
        onComplete: (function (hh) { return function () { hh.setColor('#5a6f77'); hh.setAlpha(0.4); hh.y = 28; hh.angle = 0; }; })(heartIcons[idx]) });
    }
    B.floatText(s, x, y, '-1 ❤', '#ff8f7d', 20);
    if (S.hearts <= 0) {
      s.time.delayedCall(420, function () { finish(false); });
    }
  }

  function finish(win) {
    if (S.finished) { return; }
    S.finished = true; S.win = win;
    var stars = 0;
    if (win) {
      stars = (S.wrongTaps === 0) ? 3 : (S.wrongTaps <= 2) ? 2 : 1;
      progOf().save(levelIdx, stars);
    }
    showResult(win, stars);
  }
  S._finish = finish;
}

/* ============================================================ HASIL */
function showResult(win, stars) {
  var s = scene;
  var shade = s.add.rectangle(W / 2, H / 2, W, H, 0x0a2a33, 0.6).setDepth(88);
  var pn = B.panel(s, W / 2, H / 2 - 16, 460, 340, win ? B.PAL.gold : B.PAL.coral).setDepth(90);
  var ttl = s.add.text(W / 2, H / 2 - 128, win ? 'TANGKAPAN LENGKAP!' : 'HUJAN BERAKHIR', {
    fontFamily: 'Nunito', fontSize: '34px', fontStyle: '700',
    color: win ? B.PAL.maroon : B.PAL.coral }).setOrigin(0.5).setDepth(91);
  var sub = s.add.text(W / 2, H / 2 - 90, win ? 'Kamu menangkap semua target!' : 'Coba lagi — perhatikan bacaannya!', {
    fontFamily: 'Nunito', fontSize: '16px', fontStyle: '700', color: B.PAL.tealDark }).setOrigin(0.5).setDepth(91);
  if (win) { B.stars3(s, W / 2, H / 2 - 34, stars, 24); }
  var sc = s.add.text(W / 2, H / 2 + (win ? 40 : 16),
    'SKOR ' + S.score + ' · TANGKAP ' + S.caught + '/' + S.quota, {
    fontFamily: 'Nunito', fontSize: '20px', fontStyle: '700', color: B.PAL.ink }).setOrigin(0.5).setDepth(91);
  var briW = B.makeBri(s, 170, H - 88, 1.3, { depth: 92 });
  if (win) { briW.cheer(); B.confetti(s, W, H, [B.PAL.gold, B.PAL.teal, B.PAL.coral, B.PAL.purple], 42); B.sfx.win(); }
  else { briW.mood('sad'); B.sfx.lose(); }
  if (win) {
    var nextL = levelIdx + 1;
    if (nextL <= 3) {
      B.button(s, W / 2 - 132, H / 2 + 148, 'LANJUT LV' + nextL, B.PAL.teal, function () { gotoGame(nextL); }, 186, 52, 19).setDepth(91);
    } else {
      B.button(s, W / 2 - 132, H / 2 + 148, 'PAPAN JENJANG', B.PAL.gold, function () { gotoMenu(); }, 196, 52, 18).setDepth(91);
    }
  } else {
    B.button(s, W / 2 - 132, H / 2 + 148, 'COBA LAGI', B.PAL.coral, function () { gotoGame(levelIdx); }, 186, 52, 19).setDepth(91);
  }
  B.button(s, W / 2 + 132, H / 2 + 148, 'MENU', B.PAL.maroon, function () { gotoMenu(); }, 160, 52, 19).setDepth(91);
}

/* ============================================================ API smoke */
window.__rainPickLevel = function (l) { gotoGame(l); };
window.__rainState = function () {
  return { phase: S.phase, finished: S.finished, win: S.win, score: S.score,
    combo: S.combo, hearts: S.hearts, caught: S.caught, quota: S.quota, time: S.time };
};
window.__rainCards = function () {
  return cards.map(function (c) {
    return { kind: c.kind, lane: c.lane, y: c.y, x: c.cont.x };
  });
};
window.__rainTap = function (lane, intent) {
  if (window.__rainDoTap) { return window.__rainDoTap(lane); }
  return false;
};
window.__rainSeek = function (t) { gtime = Math.max(gtime, t); S.time = gtime; };

/* ============================================================ boot */
var config = {
  type: Phaser.AUTO, width: W, height: H, parent: document.body,
  backgroundColor: '#0d2230',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene], render: { antialias: true }
};
B.waitFonts(function () { new Phaser.Game(config); });
})();
/* BRIGHTORIA_END */
