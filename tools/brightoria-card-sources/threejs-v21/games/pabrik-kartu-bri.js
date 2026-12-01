/* G7 — PABRIK KARTU LUMI (conveyor sort)
   Kartu berjalan di konveyor; pilih kartu lalu masukkan ke bin harakat. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var CFG = {
  id: 'pabrik',
  title: 'Pabrik Kartu Lumi',
  tagline: 'Sortir kartu hijaiyah ke bin harakat yang tepat',
  howto: [
    'Ketuk kartu di konveyor untuk mengambilnya.',
    'Ketuk bin target (fathah / kasrah / dhammah) yang cocok.',
    'Kartu yang jatuh dari ujung konveyor = kehilangan 1 hati (nyawa 5)!'
  ],
  starTip: 'sortir semua kartu tanpa salah bin dan tanpa kartu jatuh',
  levels: [
    { name: 'Tingkat 1 \u2014 Pagi', desc: 'Shift pagi: 10 kartu, konveyor lambat', goal: 'sortir 10 kartu ke bin tepat' },
    { name: 'Tingkat 2 \u2014 Siang', desc: 'Shift siang: 13 kartu, lebih cepat', goal: 'sortir 13 kartu ke bin tepat' },
    { name: 'Tingkat 3 \u2014 Malam', desc: 'Shift malam: 13 kartu, dua kartu sekaligus', goal: 'sortir 13 kartu mode dobel' }
  ],
  bg: {
    sky: ['#8fa3ad', '#e8eef0'], fog: ['#aebdc4', 24, 70],
    lights: { sky: '#cfd8dc', ground: '#4a4f55', hemi: 0.95, sunColor: '#f0e8d8', sunIntensity: 1.2 },
    motes: 10, motesArea: 9
  },
  build: build
};
window.K3App.define(CFG);

var BINS = [
  { hk: 'fathah', x: -2.6, z: 4.6, color: '#198576' },
  { hk: 'kasrah', x: 0, z: 4.6, color: '#f3c861' },
  { hk: 'dhammah', x: 2.6, z: 4.6, color: '#c14d38' }
];

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var L = Math.max(0, c.levelIdx);
  var conf = [
    { speed: 1.6, need: 10, double: false },
    { speed: 2.1, need: 13, double: false },
    { speed: 2.6, need: 13, double: true }
  ][L];

  /* ruang pabrik */
  world.add(K3.flatFloor(17, 15, 1.5, '#9aa3a8', '#8f989e'));
  var backWall = new THREE.Mesh(new THREE.BoxGeometry(26, 7, 1),
    new THREE.MeshLambertMaterial({ color: '#5d666e' }));
  backWall.position.set(0, 3.2, -13.5);
  world.add(backWall);
  /* garis aksen maroon-emas di dinding belakang */
  var stripe = new THREE.Mesh(new THREE.BoxGeometry(26, 0.9, 0.12),
    new THREE.MeshLambertMaterial({ color: PAL.maroon }));
  stripe.position.set(0, 4.6, -12.9);
  world.add(stripe);
  var stripe2 = new THREE.Mesh(new THREE.BoxGeometry(26, 0.18, 0.12),
    new THREE.MeshBasicMaterial({ color: PAL.gold }));
  stripe2.position.set(0, 4.05, -12.88);
  world.add(stripe2);
  [[-9.5], [9.5]].forEach(function (x) {
    var side = new THREE.Mesh(new THREE.BoxGeometry(1, 7, 30),
      new THREE.MeshLambertMaterial({ color: '#6a737b' }));
    side.position.set(x[0], 3.2, -2);
    world.add(side);
  });
  /* pipa & gear hiasan */
  var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 24, 10),
    new THREE.MeshLambertMaterial({ color: '#4a5258' }));
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(0, 6.2, -12.8);
  world.add(pipe);
  var gears = [];
  [[-5.5, 5.2], [5.5, 5.2]].forEach(function (p, gi) {
    var gear = new THREE.Group();
    var body = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 12),
      new THREE.MeshLambertMaterial({ color: '#b7893c' }));
    body.rotation.x = Math.PI / 2;
    gear.add(body);
    for (var t = 0; t < 8; t++) {
      var tooth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5),
        new THREE.MeshLambertMaterial({ color: '#d9a53a' }));
      var ta = t / 8 * Math.PI * 2;
      tooth.position.set(Math.cos(ta) * 1.7, Math.sin(ta) * 1.7, 0);
      gear.add(tooth);
    }
    gear.position.set(p[0], p[1], -12.9);
    world.add(gear);
    gears.push({ g: gear, dir: gi ? 1 : -1 });
  });

  /* konveyor */
  world.add(K3.voxelModel([
    [0, 0.55, -3, 3.4, 1.0, 19, '#4a5258'],
    [0, 1.12, -3, 3.0, 0.16, 18.4, '#3a3f45'],
    [-1.55, 0.9, -3, 0.3, 1.5, 19, '#2e3338'],
    [1.55, 0.9, -3, 0.3, 1.5, 19, '#2e3338']
  ]));
  var stripes = [];
  for (var s = 0; s < 7; s++) {
    var st = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.05, 0.5),
      new THREE.MeshBasicMaterial({ color: '#f3c861' }));
    st.position.set(0, 1.22, -11 + s * 2.6);
    world.add(st);
    stripes.push(st);
  }
  /* bin harakat */
  var binMeshes = [];
  BINS.forEach(function (B) {
    var bin = new THREE.Group();
    bin.add(K3.voxelModel([
      [0, 0.7, 0, 2.4, 1.4, 2.0, B.color],
      [-1.15, 0.7, 0, 0.22, 1.4, 2.0, '#17333c'],
      [1.15, 0.7, 0, 0.22, 1.4, 2.0, '#17333c']
    ]));
    var sign = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.6),
      new THREE.MeshBasicMaterial({ map: K3.canvasTex(K3.glyphCanvas(K3.letterWith('\u0628', B.hk), { fs: 210 })), transparent: true }));
    sign.position.set(0, 2.3, 2.2);
    bin.add(sign);
    bin.position.set(B.x, 0, B.z);
    bin.userData.hk = B.hk;
    bin.userData.cardRef = null;
    bin.traverse(function (o) { o.userData.binRef = bin; });
    world.add(bin);
    binMeshes.push(bin);
  });

  /* Lumi operator di samping kiri — tetap terlihat di layar portrait */
  var bri = K3.makeBri(0.32);
  bri.node.position.set(-4.3, 0, 2.4);
  bri.face(-0.9);
  world.add(bri.node);
  var briShadow = K3.makeBlobShadow(2);
  briShadow.position.set(-4.3, 0.05, 2.4);
  world.add(briShadow);

  var cards = [], selected = null, spawned = 0, sorted = 0, hearts = 5, combo = 0, over = false;
  var spawnT = 0.8, missCount = 0;

  function newCard() {
    if (spawned >= conf.need + 6) return;
    var hk = K3.pick(K3.harakatList());
    var letter = K3.HIJAIYAH[Math.floor(Math.random() * 16)];
    var text = K3.letterWith(letter.ch, hk);
    var card = K3.makeCard3D(text, 'arab', 1.35);
    /* v18: dasar kartu di atas permukaan belt (top 1.2) — tidak tenggelam */
    card.node.position.set(L === 2 && cards.length % 2 ? 0.95 : 0, 1.95, -11.5);
    card.node.rotation.y = Math.PI; /* belakang dulu — kejutan */
    card.node.userData.cardRef = card;
    card._hk = hk;
    card._flipped = true;
    spawned++;
    world.add(card.node);
    cards.push(card);
    K3.SFX.deal();
  }
  function binHit(bin, card) {
    var hk = bin.hk;
    var px = bin.x, pz = (bin.z !== undefined ? bin.z : 4.6);
    if (card._hk === hk) {
      sorted++;
      combo++;
      c.hud.addScore(12 + Math.min(combo, 5) * 2);
      c.hud.setProgress(sorted / conf.need);
      K3.SFX.gold();
      if (combo >= 3) K3.SFX.perfect();
      c.pop(combo >= 3 ? 'Rapi x' + combo + '!' : 'Sesuai bin!', combo >= 3 ? 'gold' : 'teal');
      K3.FX.burst(new THREE.Vector3(px, 1.8, pz), hk === 'kasrah' ? '#f3c861' : hk === 'fathah' ? '#7fe3cf' : '#ffb14e', 16, 4, 3.2);
      bri.cheer();
      removeCard(card);
      if (sorted >= conf.need && !over) {
        over = true;
        K3.TW.delay(0.5, function () {
          c.win({ stars: hearts === 5 ? 3 : hearts >= 3 ? 2 : 1, score: c.hud.getScore(), msg: 'Shift selesai, pabrik rapi!' });
        });
      }
    } else {
      combo = 0;
      K3.SFX.wrong();
      c.flash('#c14d38', 0.14);
      c.pop('Bin salah!', 'coral');
      bri.sad();
      /* kartu melempar balik ke awal konveyor */
      K3.TW.custom(0.5, function (dt) {
        card.node.position.lerp(new THREE.Vector3(0, 3.0, -11), dt * 6);
        if (card.node.position.distanceTo(new THREE.Vector3(0, 1.95, -11)) < 0.4) {
          card.node.position.set(0, 1.95, -11);
          return true;
        }
        return false;
      });
    }
    selected = null;
  }
  function removeCard(card) {
    var i = cards.indexOf(card);
    if (i >= 0) cards.splice(i, 1);
    world.remove(card.node);
    card.dispose();
    if (selected === card) selected = null;
  }
  function missCard(card) {
    K3.FX.burst(new THREE.Vector3(card.node.position.x, 0.6, 7.5), '#9fb3ba', 12, 3, 2);
    K3.SFX.bomb();
    K3.FX.shake(0.3);
    c.flash('#c14d38', 0.2);
    hearts--;
    missCount++;
    combo = 0;
    c.hud.setHearts(Math.max(0, hearts), 5);
    bri.sad();
    removeCard(card);
    if (hearts <= 0 && !over) {
      over = true;
      K3.TW.delay(0.4, function () { c.lose({ reason: 'Terlalu banyak kartu jatuh. Coba lagi!' }); });
    }
  }

  var state_deco = null;
  if (!c.ambient) {
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
    newCard();
  } else {
    /* menu: kartu terapung di atas konveyor */
    var deco = [];
    for (var d = 0; d < 3; d++) {
      var dc = K3.makeCard3D(K3.letterWith('\u0628', K3.harakatList()[d]), 'arab', 1.5);
      dc.node.position.set(-2.2 + d * 2.2, 3.6 + (d % 2) * 0.6, -3);
      world.add(dc.node);
      deco.push(dc);
    }
    state_deco = deco;
  }
  var camLook = new THREE.Vector3(0, 1.0, -0.2);

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      for (var i = 0; i < stripes.length; i++) {
        stripes[i].position.z += conf.speed * dt * 1.4;
        if (stripes[i].position.z > 7) stripes[i].position.z -= 18.2;
      }
      for (var gi = 0; gi < gears.length; gi++) {
        gears[gi].g.rotation.z += gears[gi].dir * dt * 1.2;
      }
      if (!c.ambient && !over) {
        spawnT -= dt;
        if (spawnT <= 0) {
          if (conf.double && cards.length < 2 && spawned < conf.need + 5) newCard();
          else if (!conf.double && cards.length < 1) newCard();
          spawnT = Math.max(1.3, 3.1 - spawned * 0.12);
        }
        for (var k = cards.length - 1; k >= 0; k--) {
          var card = cards[k];
          if (card === selected) continue;
          card.node.position.z += conf.speed * dt;
          if (card.node.position.z > 6.6) missCard(card);
        }
      }
      if (state_deco) {
        for (var j = 0; j < state_deco.length; j++) {
          var n = state_deco[j].node;
          n.rotation.y = t * 0.5 + j * 1.3;
          n.position.y += Math.sin(t * 1.6 + j) * 0.004;
        }
      }
      /* v21 fix kepotong: Lumi digeser ke dalam bingkai saat portrait */
      var bx = innerHeight > innerWidth ? -3.35 : -4.3;
      if (bri.node.position.x !== bx) { bri.node.position.x = bx; briShadow.position.x = bx; }
      camera.position.set(0, 8.6 + Math.sin(t * 0.5) * 0.12, 16.4);
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      if (over) return;
      var hits = ray.intersectObjects(world.children, true);
      /* bin dulu bila ada kartu terpilih */
      for (var i = 0; i < hits.length; i++) {
        if (hits[i].object.userData.binRef) {
          var binObj = hits[i].object.userData.binRef;
          var B = BINS.filter(function (b) { return b.hk === binObj.userData.hk; })[0];
          if (selected && B) { binHit(B, selected); return; }
          K3App.toast('Pilih kartu dulu di konveyor');
          return;
        }
      }
      for (var k2 = 0; k2 < hits.length; k2++) {
        var o = hits[k2].object, ref = null;
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref && cards.indexOf(ref) >= 0) {
          if (selected) selected.setGlow(null);
          selected = ref;
          selected.setGlow('#7fe3cf', 2.4);
          selected.pulse();
          K3.TW.to(selected.node.position, { y: 2.45 }, 0.14, K3.easeOutCubic);
          K3.SFX.tap();
          return;
        }
      }
    },
    solve: function () {
      if (!cards.length) return false;
      var card = selected || cards[0];
      var good = BINS.filter(function (B) { return B.hk === card._hk; })[0];
      if (!good) return false;
      if (selected) selected.setGlow(null);
      selected = null;
      /* keluarkan kartu dari loop konveyor saat dilempar */
      var idx0 = cards.indexOf(card);
      if (idx0 >= 0) cards.splice(idx0, 1);
      /* animasi lempar singkat lalu penilaian */
      K3.TW.to(card.node.position, { x: good.x, y: 2.5, z: 4.2 }, 0.18, K3.easeOutCubic, function () {
        binHit(good, card);
      });
      return true;
    },
    dbg: function () { return { cards: cards.length, sorted: sorted, spawned: spawned, over: over, miss: missCount, hearts: hearts }; },
    dispose: function () {
      scene.remove(world);
      K3.disposeGroup(world);
      for (var i = 0; i < cards.length; i++) cards[i].dispose();
    }
  };
  return ctrl;
}
})();