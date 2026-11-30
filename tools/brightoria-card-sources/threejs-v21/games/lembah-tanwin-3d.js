/* G8 — LEMBAH TANWIN 3D (roda tandaktu tanwin, lembah senja)
   Roda raksasa berputar membawa 3 kartu bunyi tanwin (an/in/un).
   Ketuk kartu sesuai bunyi yang Lumi minta. Tingkat 3 ada kartu jebakan
   huruf mirip di tiang samping. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var TANWIN = [
  { key: 'fathatan', mark: '\u064B', vokal: 'an', warna: '#198576' },
  { key: 'kasratan', mark: '\u064D', vokal: 'in', warna: '#70408f' },
  { key: 'dhammatan', mark: '\u064C', vokal: 'un', warna: '#c14d38' }
];
var BASE_LETTERS = [0, 1, 4, 7, 10, 15, 20, 24]; /* ba tsa ha dzal syin dhad kaf ha */

var CFG = {
  id: 'tanwin',
  title: 'Lembah Tanwin 3D',
  tagline: 'Putar roda tandaktu: pilih bunyi an / in / un yang tepat',
  howto: [
    'Lumi minta satu bunyi tanwin, misalnya \u0628\u064B = "ban".',
    'Roda tandaktu membawa 3 kartu bunyi \u2014 ketuk kartu yang bunyinya cocok.',
    'Salah = hati -1 (nyawa 5). Di Tingkat 3 ada kartu jebakan huruf mirip di tiang samping \u2014 jangan tertukar!'
  ],
  starTip: 'pilih bunyi an / in / un tanpa terkecoh kartu jebakan',
  levels: [
    { name: 'Tingkat 1 \u2014 Senja', desc: '5 putaran, roda pelan, huruf ramah', goal: 'jawab 5 bunyi tanwin' },
    { name: 'Tingkat 2 \u2014 Ramai', desc: '7 putaran, roda makin cepat', goal: 'jawab 7 bunyi tanwin' },
    { name: 'Tingkat 3 \u2014 Bintang', desc: '9 putaran + kartu jebakan huruf mirip', goal: 'lewati 9 putaran, waspadai jebakan' }
  ],
  bg: {
    sky: ['#f9b56b', '#fde3b3'], fog: ['#f7c98d', 30, 95],
    lights: { sky: '#ffd9a0', ground: '#8a5a3a', hemi: 1.0, sunColor: '#ffc27a', sunIntensity: 1.15 },
    motes: 18, motesArea: 12
  },
  build: build
};
window.K3App.define(CFG);

function setCardFace(card, text) {
  card.text = text;
  var old = card.mesh.material[4].map;
  card.mesh.material[4].map = K3.canvasTex(K3.glyphCanvas(text));
  card.mesh.material[4].needsUpdate = true;
  if (old && old.dispose) old.dispose();
}

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var garden = K3.makeGarden(scene, { seed: 21, flatR: 8, hills: 2.0, trees: 8, bushes: 6, rocks: 4, clouds: 5, treeZmax: 0.4 });
  var bri = K3.makeBri(0.34);
  bri.node.position.set(3.5, 1, 4.6);
  bri.face(Math.PI * -0.62);
  world.add(bri.node);
  var briShadow = K3.makeBlobShadow(2.4);
  briShadow.position.set(3.5, 1.05, 4.6);
  world.add(briShadow);
  var torchL = K3.makeTorch(); torchL.position.set(-5.6, 1, 3.4); world.add(torchL);
  var torchR = K3.makeTorch(); torchR.position.set(5.6, 1, 3.4); world.add(torchR);

  /* ---------- RODA TANDAKTU ---------- */
  var wheelG = new THREE.Group();
  wheelG.position.set(0, 5.8, -2);
  world.add(wheelG);
  var RING_R = 4.6, SEG = 28;
  for (var s = 0; s < SEG; s++) {
    var a = s / SEG * Math.PI * 2;
    var seg = K3.voxelModel([[0, 0, 0, 0.85, 0.85, 0.55, s % 2 ? PAL.gold : PAL.maroon]]);
    seg.position.set(Math.cos(a) * RING_R, Math.sin(a) * RING_R, 0);
    wheelG.add(seg);
  }
  for (var sp = 0; sp < 6; sp++) {
    var sa = sp / 6 * Math.PI * 2;
    var spoke = K3.voxelModel([[RING_R / 2 * Math.cos(sa), RING_R / 2 * Math.sin(sa), 0, RING_R, 0.3, 0.3, '#a8834e']]);
    spoke.rotation.z = sa;
    wheelG.add(spoke);
  }
  var hub = K3.makeGlow('#ffe9a8', 2.6, 0.9);
  wheelG.add(hub);
  /* v19: kaki lebih lebar & mundur — kartu kabin bawah tidak tertutup tiang */
  world.add(K3.voxelModel([
    [-3.3, 2.9, -2.5, 0.8, 5.8, 0.8, '#8a6a44'], [3.3, 2.9, -2.5, 0.8, 5.8, 0.8, '#8a6a44'],
    [-1.7, 5.4, -2.5, 0.7, 1.4, 0.7, '#7a5230'], [1.7, 5.4, -2.5, 0.7, 1.4, 0.7, '#7a5230'],
    [0, 0.4, -2.2, 8.6, 0.8, 2.4, '#b7a98c'], [0, 0.8, -2.2, 9.0, 0.4, 2.8, '#cbbd9d']
  ]));

  /* kabin kartu tanwin (3) — tetap tegak saat roda berputar */
  var cabins = [];
  for (var cb = 0; cb < 3; cb++) {
    var cabin = new THREE.Group();
    var card = K3.makeCard3D('\u0628' + TANWIN[cb].mark, 'arab', 2.04);
    card.node.position.set(0,-0.75,1.2);
    card.node.userData.cardRef = card;
    cabin.add(card.node);
    cabin.add(K3.voxelModel([[0, 0.45, 0, 0.14, 0.9, 0.14, '#7a5230']]));
    var ang = cb / 3 * Math.PI * 2 + Math.PI / 2;
    cabin.position.set(Math.cos(ang) * (RING_R - 1.35), Math.sin(ang) * (RING_R - 1.35), 0);
    cabin.userData.card = card;
    wheelG.add(cabin);
    cabins.push(cabin);
  }

  /* papan soal besar di atas roda */
  var promptBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 4.0),
    new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
  promptBoard.position.set(0, 9.9, -1.2);
  world.add(promptBoard);
  var promptGlow = K3.makeGlow('#ffe9a8', 3.2, 0.5);
  promptGlow.position.set(0, 9.9, -1.45);
  world.add(promptGlow);

  /* tiang jebakan (Tingkat 3) */
  var decoys = [];
  function makeDecoyPole(x) {
    var g = new THREE.Group();
    g.add(K3.voxelModel([[0, 1.4, 0, 0.34, 2.8, 0.34, '#7a5230']]));
    var card = K3.makeCard3D('\u0628\u064B', 'arab', 1.28);
    card.node.position.set(0, 3.1, 0);
    card.node.rotation.y = 0.16;
    card.node.userData.cardRef = card;
    card._isDecoy = true;
    g.add(card.node);
    g.position.set(x, 0, 2.6);
    world.add(g);
    decoys.push(g);
    return card;
  }
  var decoyL = makeDecoyPole(-5.4), decoyR = makeDecoyPole(5.4);
  decoyL.node.visible = false; decoyR.node.visible = false;

  /* ---------- logika ronde ---------- */
  var conf = c.levelIdx === 0
    ? { rounds: 5, spd: 0.22, decoy: false, letterPool: [0, 1, 3, 6] }
    : c.levelIdx === 1
      ? { rounds: 7, spd: 0.34, decoy: false, letterPool: BASE_LETTERS }
      : { rounds: 9, spd: 0.42, decoy: true, letterPool: BASE_LETTERS };
  var rounds = 0, misses = 0, hearts = 5, lock = false, over = false, done = false;
  var curBase = null, curTw = null, spinBoost = 0, promptTex = null;

  function setPrompt(base, tw) {
    var tex = K3.canvasTex(K3.glyphCanvas(base.ch + tw.mark, { fs: 300 }));
    if (promptTex && promptTex.dispose) promptTex.dispose();
    promptTex = tex;
    promptBoard.material.map = tex;
    promptBoard.material.needsUpdate = true;
    c.hud.setTarget('<span class="t-arab">' + base.ch + tw.mark + '</span><span class="t-name">bunyi "' +
      tw.vokal + '"</span>');
  }
  function newRound() {
    if (rounds >= conf.rounds) {
      done = true;
      K3.TW.delay(0.55, function () {
        var stars = misses === 0 ? 3 : misses <= 2 ? 2 : 1;
        c.win({ stars: stars, score: c.hud.getScore(),
          msg: misses === 0 ? 'Sempurna! Telinga tanwinmu jeli!' : 'Roda tandaktu selesai!' });
      });
      return;
    }
    rounds++;
    var L = K3.HIJAIYAH[K3.pick(conf.letterPool)];
    var tw = K3.pick(TANWIN);
    curBase = L; curTw = tw;
    var opts = K3.shuffle(TANWIN.slice());
    for (var i = 0; i < cabins.length; i++) {
      var card = cabins[i].userData.card;
      setCardFace(card, L.ch + opts[i].mark);
      card._tw = opts[i];
      card._isDecoy = false;
    }
    if (conf.decoy) {
      var pool = [];
      for (var ix = 0; ix < K3.HIJAIYAH.length; ix++) if (K3.HIJAIYAH[ix].ch !== L.ch) pool.push(K3.HIJAIYAH[ix]);
      var d1 = K3.pick(pool);
      var d2 = K3.pick(pool.filter(function (l) { return l.ch !== d1.ch; }));
      setCardFace(decoyL, d1.ch + tw.mark); decoyL._tw = tw; decoyL.node.visible = true;
      setCardFace(decoyR, d2.ch + tw.mark); decoyR._tw = tw; decoyR.node.visible = true;
    } else {
      decoyL.node.visible = false; decoyR.node.visible = false;
    }
    setPrompt(L, tw);
    c.toast('Putaran ' + rounds + '/' + conf.rounds + ' \u2014 cari bunyi "' + tw.vokal + '"', 'gold');
    lock = false;
  }
  function choose(card) {
    if (lock || done || over) return;
    if (!card || !card.node.visible) return;
    lock = true;
    var ok = !card._isDecoy && card._tw && curTw && card._tw.key === curTw.key;
    if (ok) {
      c.hud.addScore(12 + (rounds > 1 ? 4 : 0));
      c.pop('Benar! "ba' + curTw.vokal.charAt(1) + '"', 'gold');
      K3.SFX.match();
      K3.FX.burst(card.node.getWorldPosition(new THREE.Vector3()), curTw.warna, 20, 4.5, 3.6);
      bri.cheer();
      spinBoost = 3.2;
      c.hud.setProgress(rounds / conf.rounds);
      K3.TW.delay(1.0, function () { newRound(); });
    } else {
      misses++; hearts--;
      K3.SFX.wrong();
      c.flash('#c14d38', 0.14);
      c.hud.setHearts(Math.max(0, hearts), 5);
      c.pop(card._isDecoy ? 'Jebakan! Huruf lain!' : 'Bunyi kurang tepat', 'coral');
      bri.sad();
      if (hearts <= 0 && !over) {
        over = true;
        K3.TW.delay(0.7, function () {
          c.lose({ reason: 'Nyawa habis. Ingat: \u064B = an, \u064D = in, \u064C = un.' });
        });
        return;
      }
      K3.TW.delay(0.85, function () { lock = false; });
    }
  }

  if (!c.ambient) {
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
    newRound();
  } else {
    /* menu: roda berputar dengan kartu hiasan */
    for (var d = 0; d < 3; d++) {
      setCardFace(cabins[d].userData.card, K3.HIJAIYAH[d * 5].ch + TANWIN[d].mark);
    }
    promptBoard.material.map = K3.canvasTex(K3.glyphCanvas('\u0628\u064B', { fs: 300 }));
    promptBoard.material.needsUpdate = true;
  }

  var camBase = new THREE.Vector3(0, 7.0, 14.8), camLook = new THREE.Vector3(0, 5.5, -1.6);
  var t0 = Math.random() * 9;

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      for (var i = 0; i < garden.clouds.length; i++) {
        var cl = garden.clouds[i];
        cl.position.x += cl.userData.spd * dt;
        if (cl.position.x > garden.area + 8) cl.position.x = -garden.area - 8;
      }
      if (!done && !over) {
        spinBoost = Math.max(0, spinBoost - dt * 2.4);
        wheelG.rotation.z += (conf.spd + spinBoost) * dt * (Math.floor(t / 9 + t0) % 2 ? -1 : 1);
      } else {
        wheelG.rotation.z += 0.1 * dt;
      }
      for (var cb2 = 0; cb2 < cabins.length; cb2++) {
        cabins[cb2].rotation.z = -wheelG.rotation.z;
        cabins[cb2].userData.card.node.position.y = -0.75 + Math.sin(t * 1.5 + cb2 * 2.1) * 0.06;
      }
      decoyL.node.position.y = 3.1 + Math.sin(t * 1.4) * 0.05;
      decoyR.node.position.y = 3.1 + Math.sin(t * 1.4 + 1.2) * 0.05;
      torchL.userData.flame.material.opacity = 0.75 + Math.sin(t * 6) * 0.15;
      torchR.userData.flame.material.opacity = 0.75 + Math.sin(t * 6 + 2) * 0.15;
      promptBoard.position.y = 9.9 + Math.sin(t * 1.2) * 0.12;
      promptGlow.position.y = promptBoard.position.y;
      var sway = Math.sin(t * 0.32) * 0.4;
      camBase.z=innerWidth>innerHeight?17:14.8;camLook.y=innerWidth>innerHeight?6.8:5.5;camera.position.set(camBase.x + sway, camBase.y + Math.sin(t * 0.47) * 0.14, camBase.z);
      /* v21 fix kepotong: Lumi & obah taruh di dalam bingkai portrait */
      var tPortrait = innerWidth <= innerHeight;
      var tbx = tPortrait ? 2.0 : 3.5, ttx = tPortrait ? 3.2 : 5.6;
      if (bri.node.position.x !== tbx) { bri.node.position.x = tbx; briShadow.position.x = tbx; }
      torchL.position.x = -ttx; torchR.position.x = ttx;
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      var hits = ray.intersectObjects(world.children, true);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, ref = null;
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref && ref.node && ref.node.visible) { choose(ref); return; }
      }
    },
    solve: function () {
      for (var i = 0; i < cabins.length; i++) {
        var card = cabins[i].userData.card;
        if (card._tw && curTw && card._tw.key === curTw.key && !card._isDecoy) { choose(card); return true; }
      }
      return false;
    },
    dispose: function () {
      scene.remove(world);
      scene.remove(garden.group);
      K3.disposeGroup(world);
      K3.disposeGroup(garden.group);
      for (var i = 0; i < cabins.length; i++) cabins[i].userData.card.dispose();
      decoyL.dispose(); decoyR.dispose();
      if (promptTex && promptTex.dispose) promptTex.dispose();
    }
  };
  return ctrl;
}
})();