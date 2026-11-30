/* ============================================================
   BRIGHTORIA — GAME 1: KARTU KEMBAR HIJAIYAH (Phaser, offline)
   Memory match (بَ) ↔ ("ba") · 4 dek harakat · 3 jenjang/dek
   v4: kartu premium canvas-texture, flip 3D, combo streak,
   Bri chibi besar, parallax pagi hari, scene.restart per fase.
   ============================================================ */
(function () {
'use strict';
var B = BJ, W = 960, H = 540;

/* ---------- data dek ---------- */
var DECKS = [
  { id: 'fathah', nama: 'FATHAH', warna: B.PAL.coral, contoh: 'بَ', contohBaca: 'ba',
    desk: 'bunyi "a" di atas huruf', items: [
      ['بَ','ba'],['تَ','ta'],['ثَ','tsa'],['جَ','ja'],['حَ','ha'],['خَ','kha'],['دَ','da'],['ذَ','dzal'],['رَ','ra'],['زَ','zai']] },
  { id: 'kasrah', nama: 'KASRAH', warna: B.PAL.teal, contoh: 'بِ', contohBaca: 'bi',
    desk: 'bunyi "i" di bawah huruf', items: [
      ['بِ','bi'],['تِ','ti'],['ثِ','tsi'],['جِ','ji'],['حِ','hi'],['خِ','khi'],['دِ','di'],['ذِ','dzi'],['رِ','ri'],['زِ','zi']] },
  { id: 'dhammah', nama: 'DHAMMAH', warna: B.PAL.purple, contoh: 'بُ', contohBaca: 'bu',
    desk: 'bunyi "u" di depan huruf', items: [
      ['بُ','bu'],['تُ','tu'],['ثُ','tsu'],['جُ','ju'],['حُ','hu'],['خُ','khu'],['دُ','du'],['ذُ','dzu'],['رُ','ru'],['زُ','zu']] },
  { id: 'campur', nama: 'CAMPUR', warna: B.PAL.maroon, contoh: 'بَبِبُ', contohBaca: 'ba-bi-bu',
    desk: 'gabungan 3 harakat', items: [
      ['بَ','ba'],['بِ','bi'],['بُ','bu'],['تَ','ta'],['تِ','ti'],['تُ','tu'],['جَ','ja'],['جِ','ji'],['جُ','ju'],['سَ','sa']] }
];
var LEVELS = [
  { nama: 'PENJELAJAH', desc: '8 kartu\nsantai tanpa waktu', pairs: 4, cols: 4, rows: 2, cw: 150, ch: 200, time: 0 },
  { nama: 'PETUALANG', desc: '12 kartu\n90 detik', pairs: 6, cols: 6, rows: 2, cw: 140, ch: 190, time: 90 },
  { nama: 'SANG JAGOAN', desc: '16 kartu\n75 detik', pairs: 8, cols: 8, rows: 2, cw: 112, ch: 150, time: 75 }
];
var deckIdx = 0, levelIdx = 1;
var pending = 'menu';
function progOf(di) { return B.progress('kembar-' + DECKS[di].id); }

/* ---------- state debug untuk smoke test ---------- */
var S = {
  phase: 'menu', finished: false, win: false,
  matched: 0, moves: 0, stars: 0, level: 1,
  wrong: 0, combo: 0, score: 0, hearts: 5,
  cards: [] // {open, matched, pairId, cont, back, face, x, y}
};
var scene;
var bri;

/* ============================================================ SCENE */
var GameScene = {
  create: function () {
    scene = this;
    if (pending === 'game') { runGame(); }
    else if (pending === 'jenjang') { buildJenjang(deckIdx); }
    else { buildMenu(); }
    window.__gameReady = true;
  }
};
function gotoMenu() { pending = 'menu'; S.phase = 'menu'; scene.scene.restart(); }
function gotoJenjang(di) { deckIdx = di; pending = 'jenjang'; S.phase = 'jenjang'; scene.scene.restart(); }
function gotoGame(li) { levelIdx = li; pending = 'game'; S.phase = 'game'; scene.scene.restart(); }

/* ============================================================ MENU */
function buildMenu() {
  var s = scene;
  B.sky(s, {
    top: '#aee6d8', bottom: '#fff3d2', dark: false,
    bokeh: ['#ffffff', '#ffe9b3', '#d7f2e9'], clouds: '#ffffff',
    hillBack: '#63b8a4', hillMid: '#2e9b85', hillNear: '#198576', groundH: 46
  });
  /* panel judul */
  var tiles = s.add.container(W / 2, 96);
  var bg = s.add.graphics();
  B.roundRect(s, bg, -300, -66, 600, 132, 30, B.PAL.cream, B.PAL.maroon, 6);
  bg.fillStyle(B.hex(B.PAL.gold), 0.16); bg.fillRoundedRect(-292, -58, 584, 56, 22);
  tiles.add(bg);
  var t1 = s.add.text(0, -30, 'KARTU KEMBAR HIJAIYAH', { fontFamily: 'Nunito', fontSize: '42px',
    fontStyle: '700', color: B.PAL.maroon }).setOrigin(0.5);
  var t2 = s.add.text(0, 22, 'Temukan pasangan huruf & bacanya — kumpulkan semua bintang!', {
    fontFamily: 'Nunito', fontSize: '17px', fontStyle: '700', color: B.PAL.teal }).setOrigin(0.5);
  tiles.add([t1, t2]);
  s.tweens.add({ targets: tiles, y: 101, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  /* Bri besar kiri */
  bri = B.makeBri(s, 110, H - 120, 1.9, { depth: 30 });
  s.time.delayedCall(900, function () { if (bri && bri.mood) { bri.mood('happy'); } });
  /* kartu kembar melayang di depan Bri */
  var duo1 = s.add.image(196, H - 104, B.cardBackKey(s, B.PAL.maroon, B.PAL.maroonDark))
    .setScale(0.36).setAngle(-14).setDepth(31);
  var duo2 = s.add.image(246, H - 88, B.cardFaceKey(s, 'بَ', 'ba', 'coral'))
    .setScale(0.36).setAngle(10).setDepth(31);
  s.tweens.add({ targets: duo1, y: H - 112, angle: -8, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  s.tweens.add({ targets: duo2, y: H - 80, angle: 14, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  /* 4 kartu dek */
  var dw = 150, gap = 24;
  var total = DECKS.length * dw + (DECKS.length - 1) * gap;
  DECKS.forEach(function (dk, i) {
    var dp = progOf(i);
    var stars = dp.stars(1) + dp.stars(2) + dp.stars(3);
    var dx = W / 2 - total / 2 + dw / 2 + i * (dw + gap);
    var dy = H / 2 + 34;
    var cont = s.add.container(dx, dy);
    var g = s.add.graphics();
    B.shadowRect(s, g, -dw / 2, -120, dw, 236, 20, 0.24);
    B.roundRect(s, g, -dw / 2, -120, dw, 236, 20, B.PAL.cream, dk.warna, 5);
    g.fillStyle(B.hex(dk.warna), 0.13); g.fillRoundedRect(-dw / 2 + 7, -112, dw - 14, 62, 15);
    cont.add(g);
    var sym = s.add.text(0, -80, dk.contoh, { fontFamily: 'Amiri, Georgia, serif', fontSize: '42px', color: '#17333c' }).setOrigin(0.5);
    var nm = s.add.text(0, -22, dk.nama, { fontFamily: 'Nunito', fontSize: '20px', fontStyle: '700', color: dk.warna }).setOrigin(0.5);
    var ds = s.add.text(0, 4, dk.desk, { fontFamily: 'Nunito', fontSize: '12.5px', fontStyle: '700', color: B.PAL.tealDark }).setOrigin(0.5);
    cont.add([sym, nm, ds]);
    var sg = s.add.graphics();
    for (var st = 0; st < 3; st++) {
      sg.fillStyle(st < stars ? B.hex(B.PAL.gold) : B.hex('#d7dee1'), 1);
      B.starShape(sg, 0, 0, 8.5, 3.7); sg.fillPath();
      sg.x = (st - 1) * 22; sg.y = 46;
    }
    cont.add(sg);
    cont.setSize(dw, 236).setInteractive({ useHandCursor: true });
    cont.on('pointerover', function () { s.tweens.add({ targets: cont, scale: 1.06, duration: 130, ease: 'Back.easeOut' }); });
    cont.on('pointerout', function () { s.tweens.add({ targets: cont, scale: 1, duration: 130 }); });
    cont.on('pointerdown', function () {
      B.sfx.tap();
      s.tweens.add({ targets: cont, scale: 0.9, duration: 70, yoyo: true, onComplete: function () { gotoJenjang(i); } });
    });
    cont.setAlpha(0);
    cont.y = dy + 46;
    s.tweens.add({ targets: cont, alpha: 1, y: dy, duration: 380, delay: 120 + i * 90, ease: 'Back.easeOut' });
  });
  var starHud = B.hudChip(s, W - 92, 40, '★', '' + progOf(deckIdx).total(), B.PAL.gold, 110);
}

/* ============================================================ JENJANG */
function buildJenjang(di) {
  deckIdx = di;
  var s = scene;
  B.sky(s, {
    top: '#aee6d8', bottom: '#fff3d2', dark: false,
    bokeh: ['#ffffff', '#ffe9b3'], clouds: '#ffffff',
    hillBack: '#63b8a4', hillMid: '#2e9b85', hillNear: '#198576', groundH: 46
  });
  bri = B.makeBri(s, 96, H - 120, 1.6, { depth: 30 });
  var dk = DECKS[deckIdx];
  B.levelSelect(s, {
    title: 'DEK ' + dk.nama,
    sub: dk.desk + ' — pilih jenjang tantanganmu!',
    dark: false,
    levels: LEVELS.map(function (lv, i) {
      var dp = progOf(deckIdx);
      return {
        name: lv.nama, desc: lv.desc,
        stars: dp.stars(i + 1),
        unlocked: dp.unlocked(i + 1),
        onPick: function () { gotoGame(i + 1); }
      };
    }),
    backLabel: '← GANTI DEK',
    onBack: function () { gotoMenu(); }
  });
}

/* ============================================================ GAME */
function runGame() {
  var s = scene;
  var lv = LEVELS[levelIdx - 1];
  var dk = DECKS[deckIdx];
  var prog = progOf(deckIdx);
  S.finished = false; S.win = false; S.matched = 0; S.moves = 0; S.stars = 0; S.level = levelIdx;
  S.wrong = 0; S.combo = 0; S.score = 0; S.hearts = 5;
  B.sky(s, {
    top: '#aee6d8', bottom: '#fff3d2', dark: false,
    bokeh: ['#ffffff', '#ffe9b3'], clouds: '#ffffff',
    hillBack: '#63b8a4', hillMid: '#2e9b85', hillNear: '#198576', groundH: 34
  });

  /* HUD atas */
  var chipDek = B.hudChip(s, 110, 30, dk.contoh, dk.nama, dk.warna, 168);
  var chipLvl = B.hudChip(s, 244, 30, '', 'LV' + levelIdx, B.PAL.gold, 78);
  var chipMove = B.hudChip(s, 350, 30, '👣', '0', B.PAL.teal, 104);
  var chipScore = B.hudChip(s, 480, 30, '✦', '0', B.PAL.gold, 112);
  var chipHeart = B.hudChip(s, 596, 30, '❤', '5', B.PAL.coral, 88);

  /* timer (L2/L3) */
  var timeLeft = lv.time, timerBar = null, timerTxt = null;
  if (lv.time > 0) {
    var tbg = s.add.graphics();
    tbg.fillStyle(0x17333c, 0.55); tbg.fillRoundedRect(W - 236, 12, 112, 36, 18);
    tbg.lineStyle(2, B.hex(B.PAL.coral), 0.9); tbg.strokeRoundedRect(W - 236, 12, 112, 36, 18);
    timerBar = s.add.graphics();
    drawTimer();
    timerTxt = s.add.text(W - 100, 30, '' + timeLeft, { fontFamily: 'Nunito', fontSize: '19px',
      fontStyle: '700', color: B.PAL.cream }).setOrigin(0.5);
  }
  function drawTimer() {
    timerBar.clear();
    var frac = Math.max(0, timeLeft / lv.time);
    var wd = 96 * frac;
    timerBar.fillStyle(frac > 0.4 ? B.hex(B.PAL.teal) : B.hex(B.PAL.coral), 1);
    timerBar.fillRoundedRect(W - 230, 18, Math.max(4, wd), 24, 12);
  }

  /* Bri kecil di pojok kanan bawah, reaksi */
  bri = B.makeBri(s, W - 78, H - 66, 1.15, { depth: 35 });
  var combo = B.comboBadge(s, W - 78, H - 172);

  /* papan kartu */
  var bw = lv.cols * (lv.cw + 14) - 14;
  var bh = lv.rows * (lv.ch + 14) - 14;
  var x0 = W / 2 - bw / 2 + lv.cw / 2;
  var y0 = Math.max(122 + lv.ch / 2, Math.min(H - 30 - bh / 2 + lv.ch / 2, 132 + lv.ch / 2));
  var boardTop = 116, boardBottom = H - 22;
  var cy0 = boardTop + lv.ch / 2 + 8;
  if (cy0 + bh > boardBottom) { cy0 = boardBottom - bh + lv.ch / 2; }

  var backKey = B.cardBackKey(s, B.PAL.maroon, B.PAL.maroonDark);
  var letters = B.shuffle(dk.items.slice()).slice(0, lv.pairs);
  var deckAll = [];
  letters.forEach(function (it, pi) {
    deckAll.push({ pairId: pi, kind: 'ar', arabic: it[0], label: it[1] });
    deckAll.push({ pairId: pi, kind: 'lat', arabic: it[0], label: it[1] });
  });
  B.shuffle(deckAll);
  S.cards = [];

  var openIdx = [];

  deckAll.forEach(function (d, i) {
    var cx = x0 + (i % lv.cols) * (lv.cw + 14);
    var cy = cy0 + Math.floor(i / lv.cols) * (lv.ch + 14);
    var cont = s.add.container(cx, cy).setDepth(20).setScale(0);
    var backImg = s.add.image(0, 0, backKey).setDisplaySize(lv.cw, lv.ch);
    var faceKey = d.kind === 'ar'
      ? B.cardFaceKey(s, d.arabic, '', 'gold')
      : B.cardFaceKey(s, '', d.label, 'teal');
    var faceImg = s.add.image(0, 0, faceKey).setDisplaySize(lv.cw, lv.ch).setVisible(false);
    cont.add([backImg, faceImg]);
    cont.setSize(lv.cw, lv.ch).setInteractive({ useHandCursor: true });
    var rec = { open: false, matched: false, pairId: d.pairId, kind: d.kind,
      cont: cont, back: backImg, face: faceImg, x: cx, y: cy, w: lv.cw, h: lv.ch };
    S.cards.push(rec);
    cont.on('pointerdown', function () { clickCard(i); });
    s.tweens.add({ targets: cont, scale: 1, duration: 300, delay: 80 + i * 45, ease: 'Back.easeOut',
      onStart: (function (n) { return function () { if (n % 3 === 0) { B.sfx.deal(); } }; })(i) });
  });

  function clickCard(i) {
    if (S.finished) { return; }
    var rec = S.cards[i];
    if (!rec || rec.open || rec.matched) { return; }
    if (openIdx.length >= 2) { return; }
    openCard(i);
    B.sfx.flip();
    openIdx.push(i);
    if (openIdx.length === 2) {
      S.moves++;
      chipMove.set('' + S.moves);
      var a = S.cards[openIdx[0]], b = S.cards[openIdx[1]];
      if (a.pairId === b.pairId) {
        var ia = openIdx[0], ib = openIdx[1];
        s.time.delayedCall(430, function () { doMatch(ia, ib); openIdx = []; });
      } else {
        S.wrong++;
        S.combo = 0; combo.show(0);
        if (bri && bri.mood) { bri.mood('sad'); }
        /* v6: sistem nyawa */
        S.hearts--;
        if (chipHeart) chipHeart.set('' + Math.max(0, S.hearts));
        B.floatText(s, W / 2, 84, '-1 ❤', '#ff8f7d', 24);
        B.sfx.wrong();
        if (S.hearts <= 0) {
          var ja2 = openIdx[0], jb2 = openIdx[1];
          s.time.delayedCall(650, function () { closeCard(ja2); closeCard(jb2); openIdx = []; finish(false); });
          return;
        }
        var ja = openIdx[0], jb = openIdx[1];
        s.time.delayedCall(700, function () {
          closeCard(ja); closeCard(jb);
          openIdx = [];
        });
      }
    }
  }
  function openCard(i) {
    var rec = S.cards[i];
    rec.open = true;
    rec.cont.setScale(1);
    s.tweens.add({ targets: rec.cont, scaleX: 0, duration: 130, ease: 'Quad.easeIn',
      onComplete: function () {
        rec.back.setVisible(false); rec.face.setVisible(true);
        s.tweens.add({ targets: rec.cont, scaleX: 1, duration: 150, ease: 'Back.easeOut' });
      } });
    s.tweens.add({ targets: rec.cont, y: rec.y - 8, duration: 140, yoyo: true });
  }
  function closeCard(i) {
    var rec = S.cards[i];
    if (!rec || rec.matched) { return; }
    rec.open = false;
    s.tweens.add({ targets: rec.cont, scaleX: 0, duration: 120, ease: 'Quad.easeIn',
      onComplete: function () {
        rec.face.setVisible(false); rec.back.setVisible(true);
        s.tweens.add({ targets: rec.cont, scaleX: 1, duration: 130, ease: 'Back.easeOut' });
      } });
  }
  function doMatch(i, j) {
    var a = S.cards[i], b = S.cards[j];
    a.matched = true; b.matched = true;
    S.matched++;
    S.combo++;
    combo.show(S.combo);
    var mult = Math.min(1 + Math.floor(S.combo / 4), 4);
    var pts = 100 * mult;
    S.score += pts;
    chipScore.set('' + S.score);
    B.sfx.match();
    var midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
    B.sparkleBurst(s, midX, midY, B.hex(B.PAL.gold), 12, 1.2);
    B.ring(s, midX, midY, B.PAL.teal, 60);
    B.floatText(s, midX, midY - 34, '+' + pts + (mult > 1 ? ' ×' + mult : ''), '#f3c861', 26);
    [a, b].forEach(function (r) {
      s.tweens.add({ targets: r.cont, scale: 1.14, duration: 130, yoyo: true, ease: 'Quad.easeOut' });
    });
    s.tweens.add({ targets: [a.cont, b.cont], x: midX, y: midY, alpha: 0, scale: 0.5, delay: 320, duration: 340, ease: 'Quad.easeIn',
      onComplete: function () { a.cont.setVisible(false); b.cont.setVisible(false); } });
    if (bri && bri.mood) {
      if (S.combo % 3 === 0) { bri.cheer(); } else { bri.mood('happy'); }
    }
    if (S.matched >= lv.pairs) {
      s.time.delayedCall(650, function () { finish(true); });
    }
  }

  function tickTime() {
    if (S.finished || lv.time === 0) { return; }
    timeLeft--;
    drawTimer();
    if (timerTxt) { timerTxt.setText('' + Math.max(0, timeLeft)); }
    if (timeLeft <= 5 && timeLeft > 0) { B.sfx.tap(); }
    if (timeLeft <= 0) { finish(false); return; }
    s.time.delayedCall(1000, tickTime);
  }
  if (lv.time > 0) { s.time.delayedCall(1000, tickTime); }

  function finish(win) {
    if (S.finished) { return; }
    S.finished = true; S.win = win;
    var stars = 1;
    if (win) {
      var wrong = S.wrong;
      if (lv.time > 0) {
        var frac = timeLeft / lv.time;
        stars = (wrong === 0 && frac > 0.25) ? 3 : (wrong <= 3 || frac > 0.1) ? 2 : 1;
      } else {
        stars = (wrong === 0) ? 3 : (wrong <= 4) ? 2 : 1;
      }
      S.stars = stars;
      prog.save(levelIdx, stars);
      showResult(true);
    } else {
      S.stars = 0;
      showResult(false);
    }
  }
}

/* ============================================================ HASIL */
function showResult(win) {
  var s = scene;
  var shade = s.add.rectangle(W / 2, H / 2, W, H, 0x17333c, 0.55).setDepth(88);
  var pn = B.panel(s, W / 2, H / 2 - 16, 460, 340, win ? B.PAL.gold : B.PAL.coral).setDepth(90);
  var ttl = s.add.text(W / 2, H / 2 - 128, win ? 'HEBAT, BERHASIL!' : 'WAKTU HABIS', {
    fontFamily: 'Nunito', fontSize: '36px', fontStyle: '700',
    color: win ? B.PAL.maroon : B.PAL.coral }).setOrigin(0.5).setDepth(91);
  var sub = s.add.text(W / 2, H / 2 - 90, win ? 'Semua pasangan ketemu!' : 'Coba lagi, kamu pasti bisa!', {
    fontFamily: 'Nunito', fontSize: '16px', fontStyle: '700', color: B.PAL.tealDark }).setOrigin(0.5).setDepth(91);
  if (win) { B.stars3(s, W / 2, H / 2 - 34, S.stars, 24); }
  var sc = s.add.text(W / 2, H / 2 + (win ? 40 : 16), 'SKOR ' + S.score + ' · ' + S.moves + ' LANGKAH', {
    fontFamily: 'Nunito', fontSize: '20px', fontStyle: '700', color: B.PAL.ink }).setOrigin(0.5).setDepth(91);
  var briW = B.makeBri(s, 170, H - 88, 1.3, { depth: 92 });
  if (win) {
    briW.cheer();
    B.confetti(s, W, H, [B.PAL.gold, B.PAL.teal, B.PAL.coral, B.PAL.purple], 42);
    B.sfx.win();
  } else { briW.mood('sad'); B.sfx.lose(); }

  if (win) {
    var nextL = levelIdx + 1;
    if (nextL <= 3) {
      B.button(s, W / 2 - 132, H / 2 + 148, 'LANJUT LV' + nextL, B.PAL.teal, function () { gotoGame(nextL); }, 186, 52, 19).setDepth(91);
    } else {
      B.button(s, W / 2 - 132, H / 2 + 148, 'PAPAN JENJANG', B.PAL.gold, function () { gotoJenjang(deckIdx); }, 196, 52, 18).setDepth(91);
    }
  } else {
    B.button(s, W / 2 - 132, H / 2 + 148, 'COBA LAGI', B.PAL.coral, function () { gotoGame(levelIdx); }, 186, 52, 19).setDepth(91);
  }
  B.button(s, W / 2 + 132, H / 2 + 148, 'GANTI DEK', B.PAL.maroon, function () { gotoMenu(); }, 186, 52, 19).setDepth(91);
}

/* ============================================================ API smoke */
window.__memPickDeck = function (i) { gotoJenjang(i); };
window.__memPickLevel = function (l) { gotoGame(l); };
window.__memClick = function (i) {
  var rec = S.cards[i];
  if (rec && rec.cont && rec.cont.input && rec.cont.input.enabled) {
    rec.cont.emit('pointerdown', {});
  }
};
window.__memCard = function (i) { return S.cards[i] || null; };
window.__memState = function () {
  return { phase: S.phase, finished: S.finished, win: S.win, matched: S.matched,
    moves: S.moves, stars: S.stars, level: S.level, deck: deckIdx, score: S.score, hearts: S.hearts };
};

/* ============================================================ boot */
var config = {
  type: Phaser.AUTO, width: W, height: H, parent: document.body,
  backgroundColor: '#aee6d8',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene], render: { antialias: true }
};
B.waitFonts(function () { new Phaser.Game(config); });
})();
/* BRIGHTORIA_END */
