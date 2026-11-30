/* G1 — KARTU KEMBAR HIJAIYAH (memory match, taman melayang)
   Kartu 3D berketebalan dengan flip sungguhan di atas meja batu. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var CARD_SIZE = 1.75;

var CFG = {
  id: 'kembar',
  title: 'Kartu Kembar Hijaiyah',
  tagline: 'Cocokkan pasangan huruf di taman melayang Bri',
  howto: [
    'Ketuk dua kartu untuk membaliknya.',
    'Pasangkan huruf hijaiyah dengan cara bacanya (ب\u064E = ba).',
    'Salah satu pasangan = kehilangan 1 hati (nyawa 5). Salah sesedikit mungkin untuk bintang 3!'
  ],
  levels: [
    { name: 'Tingkat 1 \u2014 Hangat', desc: '3 pasang harakat fathah', goal: 'pasangkan 3 pasangan' },
    { name: 'Tingkat 2 \u2014 Cerah', desc: '4 pasang fathah + kasrah', goal: 'pasangkan 4 pasangan' },
    { name: 'Tingkat 3 \u2014 Bintang', desc: '5 pasang semua harakat', goal: 'pasangkan 5 pasangan' }
  ],
  bg: {
    sky: ['#bfe8df', '#fff3d9'], fog: ['#cfe8df', 26, 78],
    lights: { hemi: 1.1 }, motes: 20, motesArea: 12
  },
  build: build
};
window.K3App.define(CFG);

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var garden = K3.makeGarden(scene, { seed: 11, flatR: 9, trees: 7, clouds: 5, treeZmax: 0.42 });
  var bri = K3.makeBri(0.36);
  bri.node.position.set(2.9, 1, 4.6);
  bri.face(Math.PI * -0.55);
  world.add(bri.node);
  var briShadow = K3.makeBlobShadow(2.6);
  briShadow.position.set(2.9, 1.05, 4.6);
  world.add(briShadow);

  /* meja batu */
  var table = K3.voxelModel([
    [-0.2, 1.7, 0, 10.5, 0.7, 5.2, '#b7a98c'],
    [-4.4, 1.0, 1.6, 1.0, 1.6, 1.0, '#8f7f63'], [4.0, 1.0, 1.6, 1.0, 1.6, 1.0, '#8f7f63'],
    [-4.4, 1.0, -1.6, 1.0, 1.6, 1.0, '#8f7f63'], [4.0, 1.0, -1.6, 1.0, 1.6, 1.0, '#8f7f63'],
    [-0.2, 2.16, 0, 10.9, 0.28, 5.6, '#cbbd9d']
  ]);
  world.add(table);

  var cards = [], first = null, lock = false, pairs = 0, matched = 0, misses = 0, combo = 0, state = {};
  var hearts = 5; /* v16: sistem nyawa baru untuk memory match */
  var camBase = new THREE.Vector3(0, 12.2, 17.0), camLook = new THREE.Vector3(0, 2.5, 0);
  var t0 = Math.random() * 10;

  function deckFor(level) {
    var hk = level === 0 ? ['fathah'] : level === 1 ? ['fathah', 'kasrah'] : ['fathah', 'kasrah', 'dhammah'];
    /* v18 bugfix: sebelumnya slice(0, level+2) — Tingkat 1 hanya 2 pasang padahal
       dijanjikan 3 pasang. Kini 3/4/5 pasang sesuai deskripsi tingkat. */
    var idxs = K3.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]).slice(0, level + 3);
    var items = [];
    for (var i = 0; i < idxs.length; i++) {
      var L = K3.HIJAIYAH[idxs[i]];
      var h = hk[i % hk.length];
      var arab = K3.letterWith(L.ch, h);
      var latin = L.name + ' ' + h.charAt(0);
      items.push({ t: arab, k: 'arab', pair: i });
      items.push({ t: latin.split(' ')[0], k: 'latin', pair: i });
    }
    return K3.shuffle(items);
  }
  function layout(n) {
    var cols = n <= 6 ? 3 : n <= 8 ? 4 : 5;
    var rows = Math.ceil(n / cols);
    var out = [];
    /* v18: baris dijauhkan (1.5/-1.4) + kamera dinaikkan agar kartu baris belakang
       tidak tertutup baris depan; semua kartu berdiri DI ATAS meja */
    for (var i = 0; i < n; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      out.push({ x: (col - (cols - 1) / 2) * 2.05, z: row === 0 ? 1.5 : -1.4 });
    }
    return out;
  }
  function spawnCards(level) {
    var deck = deckFor(level);
    var spots = layout(deck.length);
    pairs = deck.length / 2;
    for (var i = 0; i < deck.length; i++) {
      var card = K3.makeCard3D(deck[i].t, deck[i].k, CARD_SIZE);
      card.node.position.set(spots[i].x, 4.3, spots[i].z);
      card.node.rotation.y = Math.PI; /* mulai tertutup (pola maroon) */
      card.node.rotation.x = 0.04;
      card._flipped = true;
      card.pairId = deck[i].pair;
      /* v18: dasar kartu tepat di permukaan meja (top 2.30) — tidak tenggelam */
      card.slot = new THREE.Vector3(spots[i].x, 3.22, spots[i].z);
      card.node.userData.cardRef = card;
      card.setBaseY(3.22);
      world.add(card.node);
      cards.push(card);
      /* animasi masuk: jatuh dari langit bergiliran */
      K3.TW.to(card.node.position, { y: card.slot.y }, 0.5, K3.easeOutBack, null, 0.12 * i);
    }
    state.total = cards.length;
  }
  function findMatchedPair() {
    var byPair = {};
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].matched) continue;
      (byPair[cards[i].pairId] = byPair[cards[i].pairId] || []).push(cards[i]);
    }
    for (var p in byPair) if (byPair[p].length === 2) return byPair[p];
    return null;
  }
  function doMatch(pairCards) {
    lock = true;
    combo++;
    var gained = 10 + (combo >= 2 ? Math.min(combo, 5) * 4 : 0);
    c.hud.addScore(gained);
    c.pop(combo >= 2 ? 'Kombo x' + combo + '!' : 'Cocok!', combo >= 2 ? 'gold' : 'teal');
    K3.SFX.match();
    if (combo >= 2) K3.SFX.combo(combo);
    matched++;
    c.hud.setProgress(matched / pairs);
    var focus = new THREE.Vector3(2.6, 3.6, 4.2);
    for (var i = 0; i < pairCards.length; i++) {
      (function (card, i) {
        card.matched = true;
        K3.TW.to(card.node.position, { x: focus.x - 0.5 + i, y: focus.y + 0.6, z: focus.z - 1.2 }, 0.55, K3.easeOutCubic, null, i * 0.08);
        K3.TW.to(card.node.scale, { x: 0.02, y: 0.02, z: 0.02 }, 0.35, K3.easeOutCubic, function () { card.node.visible = false; }, 0.62 + i * 0.08);
      })(pairCards[i], i);
    }
    K3.FX.burst(focus, '#f3c861', 22, 5, 4);
    bri.cheer();
    if (matched >= pairs) {
      K3.TW.delay(0.9, function () {
        var stars = misses === 0 ? 3 : misses <= pairs ? 2 : 1;
        c.win({ stars: stars, score: c.hud.getScore(), msg: misses === 0 ? 'Sempurna! Tanpa salah!' : 'Semua pasangan cocok!' });
      });
    }
    first = null;
    K3.TW.delay(0.35, function () { lock = false; });
  }
  function doMiss(a, b) {
    lock = true;
    combo = 0;
    misses++;
    hearts--;
    K3.SFX.wrong();
    c.flash('#c14d38', 0.14);
    if (c.hud) c.hud.setHearts(Math.max(0, hearts), 5);
    c.pop('Hati -1', 'coral');
    bri.sad();
    if (hearts <= 0) {
      K3.TW.delay(0.7, function () {
        a.flip(true, 0.32); b.flip(true, 0.32);
        c.lose({ reason: 'Nyawa habis. Ingat pasangannya: fathah a, kasrah i, dhammah u.' });
      });
      return;
    }
    K3.TW.delay(0.7, function () {
      a.flip(true, 0.32); b.flip(true, 0.32);
      first = null;
      K3.TW.delay(0.4, function () { lock = false; });
    });
  }
  function tapCard(card) {
    if (lock || card.matched) return;
    if (first === card) { card.flip(true, 0.3); first = null; return; }
    card.flip(false, 0.34);
    if (!first) { first = card; K3.SFX.tap(); return; }
    var a = first, b = card;
    first = null;
    if (a.pairId === b.pairId) K3.TW.delay(0.28, function () { doMatch([a, b]); });
    else K3.TW.delay(0.5, function () { doMiss(a, b); });
  }

  if (!c.ambient) {
    spawnCards(c.levelIdx);
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
  } else {
    /* kartu hiasan melayang di menu */
    var deco = [];
    for (var d = 0; d < 3; d++) {
      var dc = K3.makeCard3D(K3.letterWith(K3.HIJAIYAH[d * 6].ch, 'fathah'), 'arab', 1.9);
      dc.node.position.set(-2.5 + d * 2.5, 4.2 + d * 0.5, -1.2);
      world.add(dc.node);
      deco.push(dc);
    }
    state.deco = deco;
  }

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      for (var i = 0; i < garden.clouds.length; i++) {
        var cl = garden.clouds[i];
        cl.position.x += cl.userData.spd * dt;
        if (cl.position.x > garden.area + 8) cl.position.x = -garden.area - 8;
      }
      if (state.deco) {
        for (var j = 0; j < state.deco.length; j++) {
          var n = state.deco[j].node;
          n.rotation.y = t * 0.6 + j;
          n.position.y += Math.sin(t * 1.4 + j * 2) * 0.003;
        }
      }
      var sway = Math.sin(t * 0.35) * 0.5;
      camera.position.set(camBase.x + sway, camBase.y + Math.sin(t * 0.5) * 0.15, camBase.z);
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      var hits = ray.intersectObjects(world.children, true);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, ref = null;
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref && !ref.matched) { tapCard(ref); return; }
      }
    },
    solve: function () {
      var pair = findMatchedPair();
      if (!pair) return false;
      tapCard(pair[0]); tapCard(pair[1]);
      return true;
    },
    dispose: function () {
      scene.remove(world);
      scene.remove(garden.group);
      K3.disposeGroup(world);
      K3.disposeGroup(garden.group);
      for (var i = 0; i < cards.length; i++) cards[i].dispose();
    }
  };
  return ctrl;
}
})();
