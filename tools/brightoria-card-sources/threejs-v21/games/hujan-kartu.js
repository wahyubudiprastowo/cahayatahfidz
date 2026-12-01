/* G2 — HUJAN KARTU (rhythm catch, lembah badai)
   Kartu 3D turun dari awan badai; tangkap huruf target sebelum mendarat. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var CFG = {
  id: 'hujan',
  title: 'Hujan Kartu',
  tagline: 'Tangkap kartu huruf yang jatuh dari badai!',
  howto: [
    'Perhatikan huruf target di atas layar.',
    'Ketuk kartu jatuh yang hurufnya SAMA sebelum menyentuh tanah.',
    'Kartu umpan jangan disentuh — kartu lolos ke tanah = kehilangan 1 hati (nyawa 5)!'
  ],
  starTip: 'tangkap semua kartu target tanpa melewatkan satu pun',
  levels: [
    { name: 'Tingkat 1 \u2014 Gerimis', desc: '1 huruf target, lambat', goal: 'tangkap 8 kartu target' },
    { name: 'Tingkat 2 \u2014 Hujan', desc: 'Lebih cepat + kartu umpan', goal: 'tangkap 10 kartu target' },
    { name: 'Tingkat 3 \u2014 Badai', desc: 'Sangat cepat + angin', goal: 'tangkap 12 kartu target' }
  ],
  bg: {
    sky: ['#5e7d8c', '#a8c4c9'], fog: ['#8fb0b8', 22, 66],
    lights: { sky: '#9fb8c8', ground: '#3a4a4f', hemi: 0.9, sunColor: '#d8e4e8', sunIntensity: 1.1 },
    motes: 0
  },
  build: build
};
window.K3App.define(CFG);

var LANES = [-4, 0, 4];

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var L = Math.max(0, c.levelIdx);
  var conf = [
    { speed: 2.6, spawn: 1.5, need: 8, decoy: 0, wind: 0 },
    { speed: 3.4, spawn: 1.15, need: 10, decoy: 0.4, wind: 0 },
    { speed: 4.4, spawn: 0.92, need: 12, decoy: 0.45, wind: 0.55 }
  ][L];

  /* lembah: lantai ubin + bukit ring */
  world.add(K3.flatFloor(16, 16, 1.5, '#5f8f57', '#55804e'));
  for (var i = 0; i < 14; i++) {
    var a = i / 14 * Math.PI * 2, r = 10.2 + Math.random() * 1.2;
    var hill = K3.voxelModel([
      [0, 0.8, 0, 3.2, 1.6, 3.2, i % 2 ? '#4f7a49' : '#587f4f'],
      [0.2, 1.85, 0.15, 2.0, 0.9, 2.0, '#568a50']
    ]);
    hill.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    world.add(hill);
  }
  /* garis emas tiap jalur (v21: dalam group — bisa discala saat portrait) */
  var ringGeo = new THREE.TorusGeometry(1.45, 0.09, 8, 28);
  var ringMat = new THREE.MeshBasicMaterial({ color: PAL.gold });
  var ringGroup = new THREE.Group();
  LANES.forEach(function (x) {
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.06, 4.5);
    ringGroup.add(ring);
  });
  world.add(ringGroup);
  /* v21: kolom sentuh lebar per jalur — anak cukup ketuk area jalur,
     tidak harus tepat pada kartu yang bergerak (ramah jempol kecil) */
  var laneCols = [];
  var colMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  for (var lcv = 0; lcv < 3; lcv++) {
    var colMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 11, 2.6), colMat);
    colMesh.position.set(LANES[lcv], 5.5, 4.5);
    colMesh.userData.laneCol = lcv;
    world.add(colMesh);
    laneCols.push(colMesh);
  }
  /* awan badai gelap */
  var clouds = [];
  for (var cl = 0; cl < 7; cl++) {
    var cloud = new THREE.Group();
    var dark = new THREE.MeshLambertMaterial({ color: cl % 2 ? '#5c6e78' : '#6b7f8a' });
    for (var b = 0; b < 4; b++) {
      var box = new THREE.Mesh(new THREE.BoxGeometry(2.6 + Math.random() * 2, 1.1, 1.6), dark);
      box.position.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 2);
      cloud.add(box);
    }
    cloud.position.set((Math.random() - 0.5) * 26, 11 + Math.random() * 3.5, (Math.random() - 0.5) * 18 - 4);
    world.add(cloud);
    clouds.push(cloud);
  }
  /* hujan (instanced) */
  var RAIN = 240;
  var rainGeo = new THREE.BoxGeometry(0.035, 0.75, 0.035);
  var rainMat = new THREE.MeshBasicMaterial({ color: '#cfe4ee', transparent: true, opacity: 0.5 });
  var rain = new THREE.InstancedMesh(rainGeo, rainMat, RAIN);
  rain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rain.frustumCulled = false;
  var rd = new THREE.Object3D();
  var rainY = new Float32Array(RAIN), rainX = new Float32Array(RAIN), rainZ = new Float32Array(RAIN);
  for (var rn = 0; rn < RAIN; rn++) {
    rainX[rn] = (Math.random() - 0.5) * 30;
    rainY[rn] = Math.random() * 16;
    rainZ[rn] = (Math.random() - 0.5) * 26 - 2;
  }
  world.add(rain);
  /* Lumi */
  var bri = K3.makeBri(0.34);
  bri.node.position.set(0, 1, 3.1);
  bri.face(0);
  world.add(bri.node);
  var briShadow = K3.makeBlobShadow(2.2);
  briShadow.position.set(0, 1.04, 3.1);
  world.add(briShadow);

  var cards = [], target = null, spawnT = 0.4, caught = 0, hearts = 5, combo = 0, over = false;
  var pool = c.levelIdx === 0 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  function newTarget() {
    var L2 = K3.HIJAIYAH[K3.pick(pool)];
    var hk = c.levelIdx === 0 ? 'fathah' : K3.pick(K3.harakatList());
    target = { ch: L2.ch, hk: hk, arab: K3.letterWith(L2.ch, hk), name: L2.name };
    c.hud.setTarget('<span class="t-arab">' + target.arab + '</span><span class="t-name">' + target.name + ' ' + K3.HARAKAT[hk].label + '</span>');
  }
  function spawnCard() {
    var isTarget = Math.random() > conf.decoy;
    var text, isDecoy = false;
    if (isTarget) text = target.arab;
    else {
      var L2 = K3.HIJAIYAH[K3.pick(pool)];
      var hk = K3.pick(K3.harakatList());
      text = K3.letterWith(L2.ch, hk);
      if (text === target.arab) text = K3.letterWith(L2.ch, hk === 'fathah' ? 'kasrah' : 'fathah');
      isDecoy = true;
    }
    var card = K3.makeCard3D(text, 'arab', 1.5);
    var lane = K3.pick(LANES);
    card.node.position.set(lane + (Math.random() - 0.5) * 0.7, spawnY, 4.5); /* v21: muncul di area terlihat */
    card.node.rotation.y = (Math.random() - 0.5) * 0.5;
    card.node.userData.cardRef = card;
    card._decoy = isDecoy;
    card._vy = conf.speed * (0.92 + Math.random() * 0.16);
    card._ph = Math.random() * 6;
    if (!isDecoy) card.setGlow('#7fe3cf', 2.6);
    world.add(card.node);
    cards.push(card);
  }
  function removeCard(card) {
    var i = cards.indexOf(card);
    if (i >= 0) cards.splice(i, 1);
    world.remove(card.node);
    card.dispose();
  }
  function catchCard(card, silent) {
    caught++;
    combo++;
    c.hud.addScore(10 + Math.min(combo, 6) * 2);
    c.hud.setProgress(caught / conf.need);
    K3.FX.burst(card.node.position, '#f3c861', 18, 4.5, 3);
    c.pop(combo >= 3 ? 'PERFECT x' + combo : 'Dapat!', combo >= 3 ? 'gold' : 'teal');
    if (!silent) {
      K3.SFX.match();
      if (combo >= 3) K3.SFX.perfect();
      bri.hop(0.6);
    }
    K3.TW.to(bri.node.position, { x: card.node.position.x * 0.8 }, 0.25, K3.easeOutCubic);
    briShadow.position.x = bri.node.position.x;
    removeCard(card);
    if (caught >= conf.need && !over) {
      over = true;
      K3.TW.delay(0.5, function () {
        c.win({ stars: hearts === 5 ? 3 : hearts >= 3 ? 2 : 1, score: c.hud.getScore(), msg: 'Semua kartu tertangkap!' });
      });
    }
  }
  function groundMiss(card) {
    K3.FX.burst(new THREE.Vector3(card.node.position.x, 1, card.node.position.z), '#9fb3ba', 12, 3, 2.2);
    K3.SFX.bomb();
    K3.FX.shake(0.3);
    c.flash('#c14d38', 0.2);
    hearts--;
    combo = 0;
    c.hud.setHearts(Math.max(0, hearts), 5);
    bri.sad();
    removeCard(card);
    if (hearts <= 0 && !over) {
      over = true;
      K3.TW.delay(0.4, function () { c.lose({ reason: 'Kartu terlalu banyak jatuh. Coba lagi!' }); });
    }
  }
  function wrongTap(card) {
    combo = 0;
    K3.SFX.wrong();
    c.flash('#c14d38', 0.12);
    c.pop('Bukan itu!', 'coral');
    card.pulse();
    bri.sad();
  }

  var state_deco = null;
  if (!c.ambient) {
    newTarget();
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
  } else {
    /* menu: hujan lembut + kartu hias berputar di atas awan */
    target = { arab: K3.letterWith('\u0628', 'fathah') };
    var deco = [];
    for (var d = 0; d < 3; d++) {
      var dc = K3.makeCard3D(K3.letterWith(K3.HIJAIYAH[d * 3 + 1].ch, 'fathah'), 'arab', 1.6);
      dc.node.position.set(-3 + d * 3, 5.4 + (d % 2), -2);
      world.add(dc.node);
      deco.push(dc);
    }
    cards = [];
    state_deco = deco;
  }
  var camBase = new THREE.Vector3(0, 7.6, 12.8), camLook = new THREE.Vector3(0, 2.6, 2);
  /* v21: kamera & jalur adaptif — portrait kamera mundur + jalur menyempit agar
     ring samping dan kartu jatuh TIDAK terpotong tepi layar */
  var spawnY = 12.5, vpCache = '';
  function frameCamera() {
    var portrait = innerHeight > innerWidth;
    camera.updateProjectionMatrix();
    var half = K3.halfWidthAt(camera, 4.5, portrait ? 16.4 : 12.8);
    var spread = portrait ? Math.max(1.6, Math.min(2.8, half * 0.6)) : 4;
    LANES[0] = -spread; LANES[1] = 0; LANES[2] = spread;
    for (var ri = 0; ri < ringGroup.children.length; ri++) {
      ringGroup.children[ri].position.x = LANES[ri];
      ringGroup.children[ri].scale.setScalar(portrait ? Math.min(1, spread / 3.1) : 1);
    }
    for (var ci = 0; ci < laneCols.length; ci++) {
      laneCols[ci].position.x = LANES[ci];
      laneCols[ci].scale.x = portrait ? Math.max(0.62, spread * 0.92 / 2.4) : 1;
    }
    if (portrait) { camBase.set(0, 8.3, 16.4); camLook.set(0, 3.0, 2); spawnY = 10.2; }
    else { camBase.set(0, 7.6, 12.8); camLook.set(0, 2.6, 2); spawnY = 12.5; }
  }
  frameCamera();

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      /* hujan turun */
      for (var i = 0; i < RAIN; i++) {
        rainY[i] -= 15 * dt;
        if (rainY[i] < 0) { rainY[i] = 15 + Math.random() * 3; rainX[i] = (Math.random() - 0.5) * 30; rainZ[i] = (Math.random() - 0.5) * 26 - 2; }
        rd.position.set(rainX[i], rainY[i], rainZ[i]);
        rd.updateMatrix();
        rain.setMatrixAt(i, rd.matrix);
      }
      rain.instanceMatrix.needsUpdate = true;
      for (var cl2 = 0; cl2 < clouds.length; cl2++) {
        clouds[cl2].position.x += 0.35 * dt;
        if (clouds[cl2].position.x > 16) clouds[cl2].position.x = -16;
      }
      if (vpCache !== innerWidth + 'x' + innerHeight) { vpCache = innerWidth + 'x' + innerHeight; frameCamera(); }
      if (!c.ambient && !over) {
        spawnT -= dt;
        if (spawnT <= 0) { spawnCard(); spawnT = conf.spawn; }
        for (var k = cards.length - 1; k >= 0; k--) {
          var card = cards[k];
          card.node.position.y -= card._vy * dt;
          if (conf.wind) card.node.position.x += Math.sin(t * 2 + card._ph) * conf.wind * dt;
          card.node.rotation.y += dt * 0.6;
          if (card.node.position.y < 0.95) groundMiss(card);
        }
      }
      if (state_deco) {
        for (var j = 0; j < state_deco.length; j++) {
          var n = state_deco[j].node;
          n.rotation.y = t * 0.5 + j * 1.2;
          n.position.y += Math.sin(t * 1.6 + j) * 0.004;
        }
      }
      camera.position.set(camBase.x, camBase.y + Math.sin(t * 0.6) * 0.14, camBase.z);
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      if (over) return;
      var hits = ray.intersectObjects(world.children, true);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, ref = null, laneHit = -1, p = o;
        while (p) { if (p.userData.laneCol !== undefined) { laneHit = p.userData.laneCol; break; } p = p.parent; }
        if (laneHit >= 0) {
          /* v21: kartu terdekat dari arah sentuhan di jalur ini */
          var best = null, bestPerp = 1e9;
          for (var k = 0; k < cards.length; k++) {
            if (Math.abs(cards[k].node.position.x - LANES[laneHit]) > 1.7) continue;
            if (cards[k].node.position.y < 0.9 || cards[k].node.position.y > 11.2) continue;
            var v = cards[k].node.position.clone().sub(ray.ray.origin);
            var proj = v.dot(ray.ray.direction);
            var perp = Math.sqrt(Math.max(0, v.lengthSq() - proj * proj));
            if (perp < bestPerp) { bestPerp = perp; best = cards[k]; }
          }
          if (best) { if (best._decoy) wrongTap(best); else catchCard(best, false); }
          return;
        }
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref) {
          if (ref._decoy) wrongTap(ref); else catchCard(ref, false);
          return;
        }
      }
    },
    solve: function () {
      for (var i = 0; i < cards.length; i++) {
        if (!cards[i]._decoy) { catchCard(cards[i], true); return true; }
      }
      return false;
    },
    dispose: function () {
      scene.remove(world);
      K3.disposeGroup(world);
      for (var i = 0; i < cards.length; i++) cards[i].dispose();
      rainGeo.dispose(); rainMat.dispose(); ringGeo.dispose(); ringMat.dispose();
    }
  };
  return ctrl;
}
})();