/* ============================================================
   BRIGHTORIA — GAME 3: DUEL KARTU HARAKAT (Phaser, offline)
   Duel kartu: musuh mainkan huruf, pilih harakat yang tepat!
   v4: arena senja berpanggung + obor api, monster kartu besar
   ekspresif, Bri chibi besar, FX serangan & HP bar animasi.
   ============================================================ */
(function () {
'use strict';
var B = BJ, W = 960, H = 540;

var LEVELS = [
  { nama: 'LATIHAN', desc: 'musuh santai\nHP 60 · tanpa waktu', hp: 60, rounds: 6, timer: 0,
    monster: 0, letters: ['ب','ت','ث','ج','د'] },
  { nama: 'PETARUNG', desc: 'musuh lincah\nHP 90 · 8 detik/giliran', hp: 90, rounds: 8, timer: 8,
    monster: 1, letters: ['ب','ت','ث','ج','ح','خ','ر','ز','س','ش'] },
  { nama: 'SANG MENTOR', desc: 'musuh perkasa + bunyi mirip\nHP 120 · 6 detik/giliran', hp: 120, rounds: 10, timer: 6,
    monster: 2, letters: ['ب','ت','ث','ج','ح','خ','ص','ض','ط','ظ','ع','غ','ف','ق'] }
];
var HARAKAT = [
  { id: 'fathah', nama: 'FATHAH', tanda: 'َ', warna: B.PAL.coral },
  { id: 'kasrah', nama: 'KASRAH', tanda: 'ِ', warna: B.PAL.teal },
  { id: 'dhammah', nama: 'DHAMMAH', tanda: 'ُ', warna: B.PAL.purple }
];
var MONSTERS = [
  { nama: 'KARTU LAPAR', base: '#941737', dark: '#6f0f28', eye: '#f3c861' },
  { nama: 'SILAU SIJUKUP', base: '#70408f', dark: '#51306a', eye: '#cfe9e2' },
  { nama: 'RATU HARAKAT', base: '#c14d38', dark: '#93361f', eye: '#ffe9b3' }
];

var pending = 'menu', levelIdx = 1;
var S = { state: 'menu', finished: false, win: false, round: 0, enemyHp: 60, hearts: 5 };
var scene, progOf = function () { return B.progress('duel'); };

var GameScene = {
  create: function () {
    scene = this;
    if (pending === 'game') { runGame(); }
    else { buildMenu(); }
    window.__gameReady = true;
  }
};
function gotoMenu() { pending = 'menu'; S.state = 'menu'; scene.scene.restart(); }
function gotoGame(l) { levelIdx = l; pending = 'game'; S.state = 'resolve'; scene.scene.restart(); }

/* ============================================================ MENU */
function buildMenu() {
  var s = scene;
  duskSky(s, false);
  var tiles = s.add.container(W / 2, 96);
  var bg = s.add.graphics();
  B.roundRect(s, bg, -320, -66, 640, 132, 30, '#2a1a33', B.PAL.gold, 6);
  bg.fillStyle(0xffffff, 0.07); bg.fillRoundedRect(-310, -58, 620, 58, 22);
  tiles.add(bg);
  var t1 = s.add.text(0, -32, 'DUEL KARTU HARAKAT', { fontFamily: 'Nunito', fontSize: '42px',
    fontStyle: '700', color: B.PAL.gold }).setOrigin(0.5);
  var t2 = s.add.text(0, 20, 'Musuh memainkan huruf — pilih kartu harakat yang tepat untuk menyerang!', {
    fontFamily: 'Nunito', fontSize: '16px', fontStyle: '700', color: '#e8d9c9' }).setOrigin(0.5);
  tiles.add([t1, t2]);
  s.tweens.add({ targets: tiles, y: 101, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  var bri = B.makeBri(s, 118, H - 118, 1.7, { depth: 40 });

  B.levelSelect(s, {
    title: '', sub: '', dark: true,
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
  B.hudChip(s, W - 92, 40, '★', '' + progOf().total(), B.PAL.gold, 110).setDepth(52);
  /* label monster di kartu jenjang */
  var mLbl = s.add.text(W / 2, H - 60, 'Lawan: ' + MONSTERS.map(function (m) { return m.nama; }).join(' → '), {
    fontFamily: 'Nunito', fontSize: '13px', fontStyle: '700', color: '#c9b8a6' }).setOrigin(0.5).setDepth(52);
}

/* ============================================================ LANGIT SENJA + ARENA */
function duskSky(s, arena) {
  B.sky(s, {
    top: '#33204a', bottom: '#8a3d4d', dark: true, stars: true, starsColor: 0xffd9a0,
    bokeh: ['#4a2b5c', '#6b3453'], clouds: '#4a2b5c', letters: true,
    orbX: arena ? 0.5 : 0.78, orbY: arena ? 0.30 : 0.18, orbR: arena ? 46 : 36
  });
  /* pegunungan siluet */
  var g = s.add.graphics().setDepth(-110);
  g.fillStyle(0x241634, 1);
  g.fillTriangle(-40, H - 60, W * 0.22, H - 190, W * 0.44, H - 60);
  g.fillTriangle(W * 0.3, H - 60, W * 0.62, H - 230, W * 0.94, H - 60);
  g.fillTriangle(W * 0.6, H - 60, W * 0.85, H - 160, W * 1.08, H - 60);
  g.fillStyle(0x1b0f28, 1);
  g.fillRect(0, H - 66, W, 66);
  if (arena) {
    /* panggung arena */
    var st = s.add.graphics().setDepth(-100);
    st.fillStyle(0x3d2430, 1);
    st.fillEllipse(W / 2, H - 34, 700, 66);
    st.fillStyle(0x54303a, 1);
    st.fillEllipse(W / 2, H - 44, 640, 52);
    st.fillStyle(0x2b1a26, 1);
    st.fillEllipse(W / 2, H - 48, 560, 40);
    st.lineStyle(3, 0xf3c861, 0.5);
    st.strokeEllipse(W / 2, H - 44, 640, 52);
    /* obor kiri-kanan */
    makeTorch(W / 2 - 330, H - 110);
    makeTorch(W / 2 + 330, H - 110);
  }
  function makeTorch(x, y) {
    var cont = s.add.container(x, y).setDepth(-99);
    var pole = s.add.rectangle(0, 26, 9, 62, 0x5a3a28);
    pole.setStrokeStyle(2, 0x3d2718, 1);
    var cup = s.add.ellipse(0, -8, 26, 12, 0x7a5a38);
    var glow = s.add.image(0, -18, B.glowKey(s)).setScale(1.5).setTint(0xffa04a).setAlpha(0.7);
    var flame = s.add.graphics();
    function drawFlame(f) {
      flame.clear();
      flame.fillStyle(0xff9c4a, 1);
      flame.fillCircle(0, -18, 9 + f * 2);
      flame.fillStyle(0xffd97a, 1);
      flame.fillCircle(0, -20, 5 + f * 1.4);
      flame.fillStyle(0xfff3d9, 1);
      flame.fillCircle(0, -21, 2.4);
    }
    drawFlame(0);
    cont.add([glow, pole, cup, flame]);
    s.tweens.add({ targets: glow, alpha: 0.4, scale: 1.7, duration: 420, yoyo: true, repeat: -1 });
    var fk = 0;
    s.time.addEvent({ delay: 130, loop: true, callback: function () { fk = (fk + 1) % 3; drawFlame(fk * 0.6); } });
    return cont;
  }
}

/* ============================================================ GAME */
var bri, monster, handCards = [], enemyHpBar, enemyHpTxt, roundChip, turnBar = null, turnTimer = null;
var roundActive = false, turnDeadline = 0;
function runGame() {
  var s = scene;
  var lv = LEVELS[levelIdx - 1];
  var mon = MONSTERS[lv.monster];
  S.state = 'resolve'; S.finished = false; S.win = false;
  S.round = 0; S.enemyHp = lv.hp; S.hearts = 5; S.maxHp = lv.hp;
  bri = null; monster = null; handCards = [];
  duskSky(s, true);

  /* HUD */
  roundChip = B.hudChip(s, 84, 28, '⚔', 'RONDE 1', B.PAL.gold, 150).setDepth(60);
  var lvChip = B.hudChip(s, 214, 28, '', 'LV' + levelIdx, B.PAL.purple, 74).setDepth(60);
  /* heart pemain */
  var heartTxt = s.add.text(300, 28, '❤❤❤❤❤', { fontSize: '22px', color: '#e35d4d', letterSpacing: 2 })
    .setOrigin(0, 0.5).setDepth(60);
  /* HP musuh */
  var hpBg = s.add.graphics().setDepth(60);
  hpBg.fillStyle(0x17333c, 0.6); hpBg.fillRoundedRect(W - 300, 14, 236, 32, 16);
  hpBg.lineStyle(2, 0xe35d4d, 0.9); hpBg.strokeRoundedRect(W - 300, 14, 236, 32, 16);
  enemyHpBar = s.add.graphics().setDepth(61);
  enemyHpTxt = s.add.text(W - 182, 30, 'HP ' + lv.hp + '/' + lv.hp, { fontFamily: 'Nunito',
    fontSize: '17px', fontStyle: '700', color: B.PAL.cream }).setOrigin(0.5).setDepth(61);
  drawEnemyHp();
  function drawEnemyHp() {
    enemyHpBar.clear();
    var frac = Math.max(0, S.enemyHp / lv.hp);
    var col = frac > 0.5 ? B.PAL.teal : frac > 0.25 ? B.PAL.gold : B.PAL.coral;
    enemyHpBar.fillStyle(B.hex(col), 1);
    enemyHpBar.fillRoundedRect(W - 294, 20, Math.max(6, 224 * frac), 20, 10);
    enemyHpTxt.setText('HP ' + Math.max(0, S.enemyHp) + '/' + lv.hp);
  }

  /* Bri pemain kiri */
  bri = B.makeBri(s, 168, H - 150, 2.1, { depth: 45 });
  /* Monster kanan */
  monster = makeMonster(W - 190, H - 170, mon);

  /* label nama */
  var briName = s.add.text(168, H - 42, 'BRI', { fontFamily: 'Nunito', fontSize: '15px',
    fontStyle: '700', color: '#cfe9e2', stroke: '#0a2a33', strokeThickness: 3 }).setOrigin(0.5).setDepth(49);
  var monName = s.add.text(W - 190, H - 40, mon.nama, { fontFamily: 'Nunito', fontSize: '14px',
    fontStyle: '700', color: '#f0d9c9', stroke: '#1b0f28', strokeThickness: 3 }).setOrigin(0.5).setDepth(49);

  /* area kartu tengah */
  var stageCard = s.add.container(W / 2, 190).setDepth(30);
  var sG = s.add.graphics();
  B.shadowRect(s, sG, -110, -130, 220, 260, 24, 0.4);
  B.roundRect(s, sG, -110, -130, 220, 260, 24, B.PAL.cream, B.PAL.gold, 6);
  sG.fillStyle(B.hex(B.PAL.gold), 0.10); sG.fillRoundedRect(-102, -122, 204, 64, 18);
  stageCard.add(sG);
  var stageLbl = s.add.text(0, -92, 'MUSUH MAINKAN', { fontFamily: 'Nunito', fontSize: '15px',
    fontStyle: '700', color: B.PAL.tealDark }).setOrigin(0.5);
  var bigLetter = s.add.text(0, -18, '', { fontFamily: 'Amiri, Georgia, serif', fontSize: '120px',
    color: '#17333c' }).setOrigin(0.5);
  var bigRead = s.add.text(0, 68, '', { fontFamily: 'Nunito', fontSize: '28px', fontStyle: '700',
    color: B.PAL.maroon }).setOrigin(0.5);
  var mergedMark = s.add.text(0, 104, '', { fontFamily: 'Nunito', fontSize: '15px', fontStyle: '700',
    color: B.PAL.tealDark }).setOrigin(0.5);
  stageCard.add([stageLbl, bigLetter, bigRead, mergedMark]);

  /* tangan pemain (3 kartu harakat) */
  var handY = H - 78;

  var cur = null, correctIdx = 0;
  startRound();
  function startRound() {
    S.round++;
    roundChip.set('RONDE ' + S.round);
    S.state = 'choose';
    roundActive = true;
    var letter = lv.letters[Math.floor(Math.random() * lv.letters.length)];
    var hk = HARAKAT[Math.floor(Math.random() * 3)];
    cur = { letter: letter, harakat: hk, read: latinOf(letter, hk) };
    bigLetter.setText(letter);
    bigRead.setText('');
    mergedMark.setText('');
    bigLetter.setAlpha(0);
    s.tweens.add({ targets: bigLetter, alpha: 1, scale: 1.15, duration: 220,
      onComplete: function () { s.tweens.add({ targets: bigLetter, scale: 1, duration: 150 }); } });
    bigRead.setText('"' + cur.read + '"');
    B.sfx.deal();
    B.ring(s, W / 2, 190, B.PAL.gold, 80);
    /* 3 opsi harakat: benar + 2 distraktor (urutan acak) */
    var opts = HARAKAT.slice();
    B.shuffle(opts);
    correctIdx = opts.indexOf(hk);
    buildHand(opts, letter);
    if (lv.timer > 0) { startTurnTimer(lv.timer); }
    S._opts = opts;
    S._correctIdx = correctIdx;
  }

  function buildHand(opts, letter) {
    handCards.forEach(function (c) { c.cont.destroy(); });
    handCards = [];
    var cw = 150, gap = 30;
    var total = 3 * cw + 2 * gap;
    opts.forEach(function (hk, i) {
      var x = W / 2 - total / 2 + cw / 2 + i * (cw + gap);
      var cont = s.add.container(x, handY).setDepth(55).setAngle(0);
      var g = s.add.graphics();
      B.shadowRect(s, g, -cw / 2, -58, cw, 116, 18, 0.35);
      B.roundRect(s, g, -cw / 2, -58, cw, 116, 18, B.PAL.cream, hk.warna, 5);
      g.fillStyle(B.hex(hk.warna), 0.9); g.fillRoundedRect(-cw / 2, -58, cw, 30, 18);
      g.fillStyle(B.hex(hk.warna), 0.9); g.fillRoundedRect(-cw / 2, -40, cw, 12, 0);
      cont.add(g);
      var nm = s.add.text(0, -43, hk.nama, { fontFamily: 'Nunito', fontSize: '14px',
        fontStyle: '700', color: B.PAL.cream }).setOrigin(0.5);
      var combined = letter + hk.tanda;
      var sym = s.add.text(0, 4, combined, { fontFamily: 'Amiri, Georgia, serif', fontSize: '52px',
        color: '#17333c' }).setOrigin(0.5);
      var rd = s.add.text(0, 38, '"' + latinOf(letter, hk) + '"', { fontFamily: 'Nunito',
        fontSize: '16px', fontStyle: '700', color: hk.warna }).setOrigin(0.5);
      cont.add([nm, sym, rd]);
      cont.setSize(cw, 116).setInteractive({ useHandCursor: true });
      cont.optsIdx = i;
      cont.on('pointerover', function () {
        s.tweens.add({ targets: cont, y: handY - 30, scale: 1.07, duration: 130, ease: 'Back.easeOut' });
        B.sfx.tap();
      });
      cont.on('pointerout', function () { s.tweens.add({ targets: cont, y: handY, scale: 1, duration: 130 }); });
      cont.on('pointerdown', function () { pick(i, cont); });
      handCards.push({ cont: cont, idx: i, baseY: handY });
      cont.y = handY + 76;
      s.tweens.add({ targets: cont, y: handY, duration: 300, delay: i * 90, ease: 'Back.easeOut' });
    });
  }
  function buildHandAt(opts, letter) { buildHand(opts, letter); }

  /* timer giliran */
  function startTurnTimer(sec) {
    turnDeadline = s.time.now + sec * 1000;
    if (!turnBar) {
      var tbg = s.add.graphics().setDepth(56);
      tbg.fillStyle(0x17333c, 0.6); tbg.fillRoundedRect(W / 2 - 130, 342, 260, 20, 10);
      tbg.lineStyle(2, B.hex(B.PAL.gold), 0.9); tbg.strokeRoundedRect(W / 2 - 130, 342, 260, 20, 10);
      turnBar = s.add.graphics().setDepth(57);
    }
    if (turnTimer) { turnTimer.remove(); }
    turnTimer = s.time.addEvent({ delay: 100, loop: true, callback: function () {
      if (S.state !== 'choose') { turnBar.clear(); return; }
      var left = Math.max(0, turnDeadline - s.time.now);
      var frac = left / (sec * 1000);
      turnBar.clear();
      turnBar.fillStyle(frac > 0.4 ? B.hex(B.PAL.teal) : B.hex(B.PAL.coral), 1);
      turnBar.fillRoundedRect(W / 2 - 124, 347, Math.max(4, 248 * frac), 10, 5);
      if (left <= 0) {
        turnTimer.remove();
        if (roundActive) {
          pick(S._correctIdx === 0 ? 1 : 0, null); /* waktu habis = salah */
        }
      }
    } });
  }

  function latinOf(letter, hk) {
    var lat = { 'ب':'b','ت':'t','ث':'ts','ج':'j','ح':'h','خ':'kh','د':'d','ر':'r','ز':'z','س':'s','ش':'sy','ص':'sh','ض':'dh','ط':'th','ظ':'zh','ع':'a','غ':'gh','ف':'f','ق':'q','ك':'k','ل':'l','م':'m','ن':'n','ه':'h','و':'w','ي':'y' };
    var v = hk.id === 'fathah' ? 'a' : hk.id === 'kasrah' ? 'i' : 'u';
    return (lat[letter] || 'b') + v;
  }

  function pick(i, contEl) {
    if (S.state !== 'choose') { return; }
    S.state = 'resolve';
    roundActive = false;
    if (turnTimer) { turnTimer.remove(); turnBar.clear(); }
    var correct = (i === S._correctIdx);
    handCards.forEach(function (c) { c.cont.disableInteractive(); });
    var chosen = handCards[i] ? handCards[i].cont : null;
    if (contEl) { contEl.disableInteractive(); }
    if (correct) {
      attackFX(chosen);
    } else {
      enemyAttackFX(chosen);
    }
  }

  function attackFX(chosen) {
    B.sfx.gold();
    /* kartu terbang ke tengah, gabung jadi huruf besar bercahaya */
    var flyTarget = { x: W / 2, y: 210 };
    if (chosen) {
      s.tweens.add({ targets: chosen, x: flyTarget.x, y: flyTarget.y, scale: 1.25, angle: 0, duration: 300, ease: 'Quad.easeIn' });
    }
    s.time.delayedCall(330, function () {
      B.sparkleBurst(s, W / 2, 200, 0xffd97a, 14, 1.3);
      B.ring(s, W / 2, 200, B.PAL.teal, 70);
      bigLetter.setScale(1.3);
      s.tweens.add({ targets: bigLetter, scale: 1, duration: 200, ease: 'Back.easeOut' });
      mergedMark.setText('JADI: ' + cur.letter + cur.harakat.tanda + '  "' + cur.read + '"');
      B.sfx.match();
      /* serangan ke musuh */
      s.time.delayedCall(260, function () {
        var dmg = 18 + Math.floor(Math.random() * 8);
        var orb = s.add.image(W / 2, 210, B.glowKey(s)).setScale(0.9).setTint(0xffd97a).setDepth(70);
        var orbTxt = s.add.text(W / 2, 210, cur.letter + cur.harakat.tanda, {
          fontFamily: 'Amiri, Georgia, serif', fontSize: '44px', color: '#941737' }).setOrigin(0.5).setDepth(71);
        s.tweens.add({ targets: [orb, orbTxt], x: monster.x, y: monster.y - 20, duration: 320, ease: 'Quad.easeIn',
          onComplete: function () {
            orb.destroy();
            B.sfx.hit();
            B.burst(s, monster.x, monster.y - 20, ['#f3c861', '#e35d4d', '#fff3d9'], 20, 1.5);
            B.shake(s, 240, 0.008);
            B.floatText(s, monster.x, monster.y - 90, '-' + dmg, '#ffd97a', 30);
            S.enemyHp = Math.max(0, S.enemyHp - dmg);
            drawEnemyHp();
            hitMonster();
            if (bri && bri.mood) { bri.cheer(); }
            s.time.delayedCall(700, function () {
              if (S.enemyHp <= 0) { finish(true); }
              else { nextRound(); }
            });
          } });
      });
    });
  }

  function enemyAttackFX(chosen) {
    B.sfx.wrong();
    if (chosen) {
      s.tweens.add({ targets: chosen, y: chosen.baseY + 10, duration: 120, yoyo: true });
      s.tweens.add({ targets: chosen, alpha: 0.35, duration: 200 });
    }
    /* musuh menyerang Bri */
    s.time.delayedCall(320, function () {
      s.tweens.add({ targets: monster.body, x: monster.x - 130, duration: 200, ease: 'Quad.easeIn',
        yoyo: true, onComplete: function () {
          B.sfx.hit();
          B.flash(s, 0xc14d38, 200);
          B.shake(s, 300, 0.010);
          S.hearts--;
          heartTxt.setText(S.hearts > 0 ? new Array(S.hearts + 1).join('❤') : '—');
          B.floatText(s, bri.x, bri.y - 90, '-1 ❤', '#ff8f7d', 24);
          if (bri && bri.mood) { bri.mood('sad'); }
          s.time.delayedCall(650, function () {
            if (S.hearts <= 0) { finish(false); }
            else { nextRound(); }
          });
        } });
    });
  }

  function hitMonster() {
    monster.body.setAlpha(1);
    s.tweens.add({ targets: monster.body, scaleX: 0.82, scaleY: 0.8, duration: 100, yoyo: true, repeat: 1 });
    s.tweens.add({ targets: monster.body, alpha: 0.35, duration: 90, yoyo: true, repeat: 3 });
  }

  function nextRound() {
    if (S.round >= lv.rounds && S.enemyHp > 0) {
      /* habis ronde: musuh masih hidup = kalah */
      finish(false);
      return;
    }
    s.time.delayedCall(250, startRound);
  }

  function finish(win) {
    if (S.finished) { return; }
    S.finished = true; S.win = win;
    handCards.forEach(function (c) { c.cont.disableInteractive(); });
    s.tweens.add({ targets: handCards.map(function (c) { return c.cont; }), alpha: 0.12, duration: 400 });
    var stars = 0;
    if (win) {
      stars = (S.hearts === 5) ? 3 : (S.hearts >= 3) ? 2 : 1;
      progOf().save(levelIdx, stars);
    }
    s.time.delayedCall(500, function () { showResult(win, stars); });
  }
}

/* ============================================================ MONSTER KARTU */
function makeMonster(x, y, mon) {
  var s = scene;
  var root = s.add.container(x, y).setDepth(44);
  var sh = s.add.ellipse(0, 96, 150, 26, 0x000000, 0.25);
  root.add(sh);
  var body = s.add.container(0, 0);
  root.add(body);
  /* tumpukan kartu */
  var cardsG = s.add.graphics();
  cardsG.fillStyle(B.hex(mon.dark), 1);
  cardsG.fillRoundedRect(-62, -30, 124, 108, 14);
  cardsG.lineStyle(3, 0xf3c861, 0.85);
  cardsG.strokeRoundedRect(-62, -30, 124, 108, 14);
  cardsG.lineStyle(2, 0xffffff, 0.25);
  cardsG.strokeRoundedRect(-54, -22, 108, 92, 10);
  body.add(cardsG);
  /* mata besar */
  var eyeL = s.add.container(-22, -6);
  var eyeR = s.add.container(22, -6);
  [[eyeL, -22], [eyeR, 22]].forEach(function (e) {
    var white = s.add.circle(0, 0, 17, 0xfff8ec);
    white.setStrokeStyle(2.5, 0x2b1a26, 1);
    var pupil = s.add.circle(0, 2, 7.5, B.hex(mon.eye));
    var shine = s.add.circle(-2.5, -1, 2.6, 0xffffff);
    e[0].add([white, pupil, shine]);
    body.add(e[0]);
  });
  /* mulut gerigi */
  var mouth = s.add.graphics();
  mouth.fillStyle(0x2b1a26, 1);
  mouth.fillRoundedRect(-24, 22, 48, 20, 8);
  mouth.fillStyle(0xffffff, 1);
  mouth.fillTriangle(-18, 24, -10, 24, -14, 31);
  mouth.fillTriangle(-6, 24, 2, 24, -2, 31);
  mouth.fillTriangle(6, 24, 14, 24, 10, 31);
  body.add(mouth);
  /* lengan */
  var armL = s.add.circle(-66, 18, 13, B.hex(mon.dark));
  var armR = s.add.circle(66, 18, 13, B.hex(mon.dark));
  body.add([armL, armR]);
  /* tanduk kartu kecil di atas */
  var horn = s.add.graphics();
  horn.fillStyle(B.hex(mon.base), 1);
  horn.fillTriangle(-30, -30, -18, -30, -26, -52);
  horn.fillTriangle(18, -30, 30, -30, 26, -52);
  horn.lineStyle(2, 0xf3c861, 0.8);
  horn.strokeTriangle(-30, -30, -18, -30, -26, -52);
  horn.strokeTriangle(18, -30, 30, -30, 26, -52);
  body.add(horn);

  s.tweens.add({ targets: body, y: 8, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  s.tweens.add({ targets: [armL, armR], y: 12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  var blinkT = s.time.addEvent({ delay: 2200, loop: true, callback: function () {
    s.tweens.add({ targets: [eyeL, eyeR], scaleY: 0.12, duration: 80, yoyo: true });
  } });
  return { root: root, body: body, x: x, y: y, eyeL: eyeL, eyeR: eyeR, mouth: mouth, blinkT: blinkT };
}

/* ============================================================ HASIL */
function showResult(win, stars) {
  var s = scene;
  S.state = 'result';
  var shade = s.add.rectangle(W / 2, H / 2, W, H, 0x1b0f28, 0.6).setDepth(88);
  var pn = B.panel(s, W / 2, H / 2 - 16, 460, 340, win ? B.PAL.gold : B.PAL.coral).setDepth(90);
  var ttl = s.add.text(W / 2, H / 2 - 128, win ? 'MENANG DUEL!' : 'DUEL BERAKHIR', {
    fontFamily: 'Nunito', fontSize: '36px', fontStyle: '700',
    color: win ? B.PAL.maroon : B.PAL.coral }).setOrigin(0.5).setDepth(91);
  var sub = s.add.text(W / 2, H / 2 - 90, win ? 'Harakat-mu tak terkalahkan!' : 'Monsternya terlalu kuat — latih lagi!', {
    fontFamily: 'Nunito', fontSize: '16px', fontStyle: '700', color: B.PAL.tealDark }).setOrigin(0.5).setDepth(91);
  if (win) { B.stars3(s, W / 2, H / 2 - 34, stars, 24); }
  var sc = s.add.text(W / 2, H / 2 + (win ? 40 : 16), 'RONDE ' + S.round + ' · SISA HP MUSUH ' + Math.max(0, S.enemyHp), {
    fontFamily: 'Nunito', fontSize: '19px', fontStyle: '700', color: B.PAL.ink }).setOrigin(0.5).setDepth(91);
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
window.__duelPickLevel = function (l) { gotoGame(l); };
window.__duelState = function () {
  return { state: S.state, finished: S.finished, win: S.win, round: S.round,
    enemyHp: S.enemyHp, hearts: S.hearts };
};
window.__duelPickCorrect = function () {
  if (S.state === 'choose' && S._correctIdx != null) { pickAt(S._correctIdx); }
};
window.__duelPickWrong = function () {
  if (S.state === 'choose' && S._correctIdx != null) {
    var w = (S._correctIdx + 1) % 3;
    pickAt(w);
  }
};
function pickAt(i) {
  var c = handCards[i];
  if (c && c.cont) { c.cont.emit('pointerdown', {}); }
}

/* ============================================================ boot */
var config = {
  type: Phaser.AUTO, width: W, height: H, parent: document.body,
  backgroundColor: '#33204a',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene], render: { antialias: true }
};
B.waitFonts(function () { new Phaser.Game(config); });
})();
/* BRIGHTORIA_END */
