/* G5 — KARTU FANTASI LUMI (pulau langit sinematik)
   Kamera mengorbit pulau melayang; ketuk kartu yang diminta Lumi. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var CFG = {
  id: 'fantasi',
  title: 'Kartu Fantasi Lumi',
  tagline: 'Pulau kartu di angkasa — sentuh huruf yang Lumi minta',
  howto: [
    'Lumi memanggil satu huruf — lihat papan target di atas.',
    'Ketuk kartu yang huruf & harakatnya sama.',
    'Salah ketuk = kehilangan 1 hati (nyawa 5). Salah sesedikit mungkin = bintang 3!'
  ],
  starTip: 'sentuh semua huruf yang diminta tanpa salah sama sekali',
  levels: [
    { name: 'Tingkat 1 \u2014 Bayang', desc: '3 kartu, fathah', goal: 'kirim 5 kartu ke Lumi' },
    { name: 'Tingkat 2 \u2014 Ember', desc: '4 kartu, dua harakat', goal: 'kirim 6 kartu ke Lumi' },
    { name: 'Tingkat 3 \u2014 Bintang', desc: '5 kartu, semua harakat', goal: 'kirim 7 kartu ke Lumi' }
  ],
  bg: {
    sky: ['#bfe3ef', '#fff3d9'], fog: ['#dff0f2', 30, 92],
    lights: { hemi: 1.15 }, motes: 26, motesArea: 11
  },
  build: build
};
window.K3App.define(CFG);

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var L = Math.max(0, c.levelIdx);
  var need = [5, 6, 7][L];
  var nShow = [3, 4, 5][L];

  /* pulau melayang */
  var island = K3.voxelTerrain({ seed: 21 + L, cells: 15, cell: 1.3, hills: 1.1, flatR: 5.2 });
  island.position.y = -1;
  world.add(island);
  /* dasar batu menggantung */
  var keel = K3.voxelModel([
    [0, -2.6, 0, 8, 2.2, 8, '#8a6a44'],
    [0, -4.4, 0, 5, 1.8, 5, '#6e5335'],
    [0, -5.8, 0, 2.6, 1.4, 2.6, '#5d4430']
  ]);
  keel.position.y = -1;
  world.add(keel);
  var tree = K3.makeTree();
  tree.position.set(-3.4, 0, -2.4);
  world.add(tree);
  var bush = K3.makeBush();
  bush.position.set(3.6, 0, -1.8);
  world.add(bush);
  /* lentera emas */
  var pole = K3.voxelModel([[0, 2.2, 0, 0.28, 4.4, 0.28, '#7a5230']]);
  pole.position.set(0, 0, -4.6);
  world.add(pole);
  var lantern = K3.makeGlow('#ffe9a8', 1.6, 0.8);
  lantern.position.set(0, 4.8, -4.6);
  world.add(lantern);
  /* awan di bawah pulau */
  var underClouds = [];
  for (var uc = 0; uc < 6; uc++) {
    var cloud = K3.makeCloud();
    cloud.position.set((Math.random() - 0.5) * 22, -5 - Math.random() * 3, (Math.random() - 0.5) * 22);
    cloud.scale.setScalar(1.4 + Math.random());
    world.add(cloud);
    underClouds.push(cloud);
  }

  var bri = K3.makeBri(0.34);
  bri.node.position.set(1.6, 0, 1.4);
  bri.face(2.4);
  world.add(bri.node);
  var briShadow = K3.makeBlobShadow(2.2);
  briShadow.position.set(1.6, 0.05, 1.4);
  world.add(briShadow);

  var carousel = new THREE.Group();
  carousel.position.set(0, 3.4, 0);
  var carouselBaseY = 3.4;
  world.add(carousel);
  var _tmpV = null; /* v18: scratch vector utk billboard */
  var cards = [], target = null, got = 0, wrongTaps = 0, combo = 0, over = false;
  var hearts = 5; /* v16: nyawa baru */

  function hkPool() {
    return L === 0 ? ['fathah'] : L === 1 ? ['fathah', 'kasrah'] : ['fathah', 'kasrah', 'dhammah'];
  }
  function newPrompt() {
    for (var i = 0; i < cards.length; i++) { carousel.remove(cards[i].node); cards[i].dispose(); }
    cards.length = 0;
    var hkP = hkPool();
    var letter = K3.HIJAIYAH[Math.floor(Math.random() * 14)];
    var hk = K3.pick(hkP);
    target = { arab: K3.letterWith(letter.ch, hk), name: letter.name, hk: hk };
    if (c.hud) c.hud.setTarget('<span class="t-arab">' + target.arab + '</span><span class="t-name">' + letter.name + ' ' + K3.HARAKAT[hk].label + '</span>');
    var texts = [target.arab];
    while (texts.length < nShow) {
      var t2 = K3.letterWith(K3.HIJAIYAH[Math.floor(Math.random() * 14)].ch, K3.pick(hkP));
      if (texts.indexOf(t2) < 0) texts.push(t2);
    }
    var order = K3.shuffle(texts);
    for (var k = 0; k < order.length; k++) {
      var card = K3.makeCard3D(order[k], 'arab', 1.55);
      var ang = k / order.length * Math.PI * 2;
      /* v18: radius 3.1 + kartu lebih tinggi — bebas dari pohon/lentera pulau */
      card.node.position.set(Math.cos(ang) * 3.1, 0.3, Math.sin(ang) * 3.1);
      card.node.rotation.y = -ang + Math.PI / 2;
      card.node.userData.cardRef = card;
      card._txt = order[k];
      card.setBaseY(0.3);
      carousel.add(card.node);
      cards.push(card);
      /* muncul dengan pop */
      card.node.scale.setScalar(0.01);
      K3.TW.to(card.node.scale, { x: 1, y: 1, z: 1 }, 0.4, K3.easeOutBack, null, 0.09 * k);
    }
  }
  function tapCard(card) {
    if (over) return;
    if (card._txt === target.arab) {
      got++;
      combo++;
      c.hud.addScore(10 + Math.min(combo, 5) * 2);
      c.hud.setProgress(got / need);
      K3.SFX.match();
      if (combo >= 3) K3.SFX.perfect();
      c.pop(combo >= 3 ? 'PERFECT x' + combo : 'Tepat!', combo >= 3 ? 'gold' : 'teal');
      K3.FX.burst(card.node.position.clone().add(new THREE.Vector3(0, 0.5, 0)), '#f3c861', 16, 4, 3);
      /* kartu terbang ke Lumi */
      var p0 = card.node.position.clone(), wp0 = new THREE.Vector3();
      card.node.getWorldPosition(wp0);
      var pT = bri.node.position.clone().add(new THREE.Vector3(0, 2.4, 0));
      carousel.remove(card.node);
      card.node.position.copy(wp0);
      world.add(card.node);
      var tt = 0;
      K3.TW.custom(0.5, function (dt) {
        tt += dt;
        var k = Math.min(1, tt / 0.5);
        card.node.position.lerpVectors(wp0, pT, K3.easeOutCubic(k));
        card.node.scale.setScalar(Math.max(0.02, 1 - k * 0.8));
        if (k >= 1) {
          world.remove(card.node); card.dispose();
          var ix = cards.indexOf(card);
          if (ix >= 0) cards.splice(ix, 1);
          return true;
        }
        return false;
      });
      bri.cheer();
      if (got >= need && !over) {
        over = true;
        K3.TW.delay(0.7, function () {
          var stars = wrongTaps === 0 ? 3 : wrongTaps <= 2 ? 2 : 1;
          c.win({ stars: stars, score: c.hud.getScore(), msg: wrongTaps === 0 ? 'Tanpa salah sekali pun!' : 'Pulau ditaklukkan!' });
        });
        return;
      }
      K3.TW.delay(0.8, newPrompt);
    } else {
      wrongTaps++;
      combo = 0;
      hearts--;
      K3.SFX.wrong();
      c.flash('#c14d38', 0.14);
      if (c.hud) c.hud.setHearts(Math.max(0, hearts), 5);
      c.pop('Cari: ' + target.name + ' \u00b7 hati ' + Math.max(0, hearts) + '/5', 'coral');
      bri.sad();
      if (hearts <= 0 && !over) {
        over = true;
        K3.TW.delay(0.5, function () { c.lose({ reason: 'Nyawa habis. Baca dulu harakatnya: fathah a, kasrah i, dhammah u.' }); });
        return;
      }
      var r0 = card.node.rotation.z;
      K3.TW.to(card.node.rotation, { z: r0 + 0.35 }, 0.09);
      K3.TW.to(card.node.rotation, { z: r0 - 0.3 }, 0.14, null, null, 0.09);
      K3.TW.to(card.node.rotation, { z: r0 }, 0.16, null, null, 0.23);
    }
  }

  var state_deco = null;
  if (!c.ambient) {
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
    newPrompt();
  } else {
    newPrompt();
    c.hud && (c.hud.el.style.display = 'none');
    state_deco = cards;
  }
  var camLook = new THREE.Vector3(0, 2.6, 0);

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      carousel.rotation.y = t * (c.ambient ? 0.3 : 0.22);
      lantern.material.opacity = 0.6 + Math.sin(t * 3) * 0.2;
      if (!_tmpV) _tmpV = new THREE.Vector3();
      for (var i = 0; i < cards.length; i++) {
        var n = cards[i].node;
        n.position.y = cards[i]._baseY + Math.sin(t * 1.8 + i * 1.4) * 0.14;
        /* v18: kartu SELALU menghadap kamera — huruf terbaca dari sudut mana pun,
           tidak pernah terlihat punggung kartu & tidak tertutup kartu lain */
        n.getWorldPosition(_tmpV);
        n.rotation.y = Math.atan2(camera.position.x - _tmpV.x, camera.position.z - _tmpV.z) - carousel.rotation.y;
      }
      for (var u = 0; u < underClouds.length; u++) {
        underClouds[u].position.x += (0.2 + u * 0.05) * dt;
        if (underClouds[u].position.x > 14) underClouds[u].position.x = -14;
      }
      /* kamera sinematik mengorbit */
      var ang = t * 0.12;
      var radius = c.ambient ? 14 : 13;
      /* v21: di portrait roda kartu dinaikkan agar kartu depan tidak menutupi wajah Lumi */
      var cy = innerHeight > innerWidth ? 4.2 : carouselBaseY;
      if (carousel.position.y !== cy) carousel.position.y = cy;
      camera.position.set(Math.cos(ang) * radius, 7 + Math.sin(t * 0.4) * 0.5, Math.sin(ang) * radius);
      camLook.y = 2.6;
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      var hits = ray.intersectObjects(carousel.children, true);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, ref = null;
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref) { tapCard(ref); return; }
      }
    },
    solve: function () {
      var good = cards.filter(function (x) { return x._txt === target.arab; })[0];
      if (!good) return false;
      tapCard(good);
      return true;
    },
    dispose: function () {
      scene.remove(world);
      K3.disposeGroup(world);
      for (var i = 0; i < cards.length; i++) cards[i].dispose();
      if (c.hud) c.hud.el.style.display = '';
    }
  };
  return ctrl;
}
})();