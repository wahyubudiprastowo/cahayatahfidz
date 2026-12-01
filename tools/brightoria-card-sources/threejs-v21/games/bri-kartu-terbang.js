/* G4 — LUMI KARTU TERBANG (canyon flight)
   Lumi melaju di atas karpet ajaib menembus kanyon pasir;
   kumpulkan kartu huruf target, hindari pilar batu. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var CFG = {
  id: 'terbang',
  title: 'Lumi Kartu Terbang',
  tagline: 'Melaju di kanyon pasir, kejar kartu huruf target!',
  howto: [
    'Geser/drag jari di layar, ketuk posisi tujuan, atau pakai tombol panah.',
    'Tangkap kartu bercahaya yang hurufnya sesuai target (misi tertera di papan).',
    'Hindari pilar batu dan kartu salah — nyawa 5 hati!'
  ],
  starTip: 'kumpulkan semua kartu target tanpa menabrak pilar',
  levels: [
    { name: 'Tingkat 1 \u2014 Angin', desc: 'Lambat, tanpa pilar', goal: 'kumpulkan 8 kartu target' },
    { name: 'Tingkat 2 \u2014 Kanyon', desc: 'Cepat + pilar batu', goal: 'kumpulkan 10 kartu target' },
    { name: 'Tingkat 3 \u2014 Badai', desc: 'Sangat cepat + angin', goal: 'kumpulkan 12 kartu target' }
  ],
  bg: {
    sky: ['#f2c9a0', '#f7e3c8'], fog: ['#e8c9a8', 30, 88],
    lights: { sky: '#ffd9b0', ground: '#8a5a34', hemi: 1.0, sunColor: '#ffe8c9', sunIntensity: 1.4 },
    motes: 18, motesArea: 12
  },
  build: build
};
window.K3App.define(CFG);

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var L = Math.max(0, c.levelIdx);
  var conf = [
    { speed: 7, need: 8, pillar: 0, wind: 0, rows: 3 },
    { speed: 9, need: 10, pillar: 0.5, wind: 0, rows: 3 },
    { speed: 11, need: 12, pillar: 0.65, wind: 0.9, rows: 4 }
  ][L];

  /* lantai pasir panjang */
  var floor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.6, 170),
    new THREE.MeshLambertMaterial({ color: '#d9b87a' }));
  floor.position.set(0, -0.3, -60);
  floor.receiveShadow = true;
  world.add(floor);
  /* dinding kanyon berulang */
  var walls = [];
  for (var i = 0; i < 26; i++) {
    for (var side = -1; side <= 1; side += 2) {
      var h = 3 + Math.random() * 5;
      var rock = new THREE.Mesh(new THREE.BoxGeometry(3 + Math.random() * 2, h, 3 + Math.random() * 2),
        new THREE.MeshLambertMaterial({ color: i % 2 ? '#c98d5a' : '#b87a4e' }));
      rock.position.set(side * (7.2 + Math.random() * 1.4), h / 2 - 0.3, -i * 6 + 10);
      world.add(rock);
      walls.push(rock);
    }
  }
  /* awan tipis tinggi */
  var clouds = [];
  for (var cl = 0; cl < 5; cl++) {
    var cloud = K3.makeCloud();
    cloud.position.set((Math.random() - 0.5) * 24, 11 + Math.random() * 3, -Math.random() * 80);
    cloud.userData.spd = conf.speed * 0.5;
    world.add(cloud);
    clouds.push(cloud);
  }

  /* Lumi + karpet ajaib */
  var car = new THREE.Group();
  var carpet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 2.6),
    new THREE.MeshLambertMaterial({ color: PAL.maroon }));
  carpet.position.y = 0;
  car.add(carpet);
  var fringe = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.3),
    new THREE.MeshLambertMaterial({ color: PAL.gold }));
  fringe.position.set(0, -0.02, 1.3);
  car.add(fringe);
  var bri = K3.makeBri(0.2);
  bri.node.position.y = 0.5;
  car.add(bri.node);
  car.position.set(0, 2.4, 6);
  world.add(car);
  var carShadow = K3.makeBlobShadow(2);
  carShadow.position.set(0, 0.42, 6);
  carShadow.scale.setScalar(1.6);
  carShadow.material = carShadow.material.clone();
  carShadow.material.opacity = 0.2; /* v21c: bayangan lembut, tidak seperti lubang */
  world.add(carShadow);

  var cards = [], pillars = [], target = null, hearts = 5, collected = 0, over = false;
  var targetX = 0, invul = 0, spawnZ = -14;
  var pool = c.levelIdx === 0 ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  function newTarget() {
    var L2 = K3.HIJAIYAH[K3.pick(pool)];
    var hk = L === 0 ? 'fathah' : K3.pick(K3.harakatList());
    target = { arab: K3.letterWith(L2.ch, hk), name: L2.name };
    c.hud.setTarget('<span class="t-arab">' + target.arab + '</span><span class="t-name">' + target.name + '</span>');
  }
  function spawnRow() {
    function safeX(minDist) {
      /* jangan spawn tepat di jalur Lumi supaya adil */
      for (var t = 0; t < 6; t++) {
        var x = -4 + Math.random() * 8;
        if (Math.abs(x - car.position.x) > minDist) return x;
      }
      return car.position.x >= 0 ? -3.5 : 3.5;
    }
    var nCards = 1 + (Math.random() < conf.rows / 4 ? 1 : 0);
    for (var i = 0; i < nCards; i++) {
      var isTarget = Math.random() < 0.55;
      var text = isTarget ? target.arab : K3.letterWith(K3.HIJAIYAH[K3.pick(pool)].ch, K3.pick(K3.harakatList()));
      if (!isTarget && text === target.arab) text = K3.letterWith(K3.HIJAIYAH[(pool[0] + 3) % 12].ch, 'kasrah');
      var card = K3.makeCard3D(text, 'arab', 1.4);
      card.node.position.set(isTarget ? (Math.random() * 2 - 1) * 2.6 : K3.clamp(safeX(2.0), -3, 3), 2.2 + Math.random() * 1.6, spawnZ - i * 2.2); /* v21c: semua kartu selalu terjangkau & terlihat utuh */
      card.node.userData.cardRef = card;
      card._decoy = !isTarget;
      card._ph = Math.random() * 6;
      if (isTarget) card.setGlow('#7fe3cf', 2.4);
      world.add(card.node);
      cards.push(card);
    }
    if (conf.pillar && Math.random() < conf.pillar) {
      var ph = 5 + Math.random() * 4;
      var pil = new THREE.Mesh(new THREE.BoxGeometry(1.6, ph, 1.6),
        new THREE.MeshLambertMaterial({ color: '#a8714a' }));
      pil.position.set(safeX(2.4), ph / 2, spawnZ - 4);
      world.add(pil);
      pillars.push(pil);
    }
  }
  function remove(arr, item) {
    var i = arr.indexOf(item);
    if (i >= 0) arr.splice(i, 1);
    world.remove(item.node || item);
  }
  function collect(card) {
    collected++;
    c.hud.addScore(12);
    c.hud.setProgress(collected / conf.need);
    K3.FX.burst(card.node.position, '#f3c861', 16, 4, 3);
    K3.SFX.gold();
    bri.cheer();
    remove(cards, card);
    card.dispose();
    if (collected >= conf.need && !over) {
      over = true;
      c.hud.addScore(Math.round(conf.speed * 4));
      K3.TW.delay(0.4, function () { c.win({ stars: hearts, score: c.hud.getScore(), msg: 'Kanyon ditembus!' }); });
    }
  }
  function damage(reason) {
    if (invul > 0 || over) return;
    invul = 1.3;
    hearts--;
    combo = 0;
    c.hud.setHearts(Math.max(0, hearts), 5);
    K3.SFX.hit();
    K3.FX.shake(0.45);
    c.flash('#c14d38', 0.28);
    bri.sad();
    if (hearts <= 0 && !over) {
      over = true;
      K3.TW.delay(0.4, function () { c.lose({ reason: reason || 'Nyawa habis di tengah kanyon.' }); });
    }
  }
  var combo = 0;

  var state_deco = null;
  if (!c.ambient) {
    newTarget();
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
    for (var pre = 0; pre < 4; pre++) { spawnRow(); spawnZ -= 9; }
  } else {
    /* menu: karpet melayang pelan + kartu mengambang */
    target = { arab: '\u0628\u064E' };
    var deco = [];
    for (var d = 0; d < 3; d++) {
      var dc = K3.makeCard3D(K3.letterWith(K3.HIJAIYAH[d * 4].ch, 'fathah'), 'arab', 1.5);
      dc.node.position.set(-3 + d * 3, 4.6 + (d % 2) * 0.8, -2);
      world.add(dc.node);
      deco.push(dc);
    }
    cards = [];
    state_deco = deco;
  }
  var camLook = new THREE.Vector3(0, 2.2, -2);

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      invul -= dt;
      if (invul > 0) car.visible = Math.sin(t * 18) > -0.3;
      else car.visible = true;
      /* gerak karpet */
      car.position.x = K3.lerp(car.position.x, targetX, Math.min(1, dt * 5));
      car.rotation.z = K3.lerp(car.rotation.z, (targetX - car.position.x) * -0.12, Math.min(1, dt * 8));
      car.position.y = 2.4 + Math.sin(t * 2.4) * 0.18;
      car.position.z = 6;
      carShadow.position.x = car.position.x;
      /* dunia melaju */
      var dz = conf.speed * dt;
      for (var i = 0; i < walls.length; i++) {
        walls[i].position.z += dz;
        if (walls[i].position.z > 16) walls[i].position.z -= 160;
      }
      for (var cl2 = 0; cl2 < clouds.length; cl2++) {
        clouds[cl2].position.z += conf.speed * 0.4 * dt;
        if (clouds[cl2].position.z > 15) clouds[cl2].position.z = -85;
      }
      if (!c.ambient && !over) {
        spawnZ += dz;
        if (spawnZ > -14) { spawnRow(); spawnZ -= 9; }
        for (var k = cards.length - 1; k >= 0; k--) {
          var card = cards[k];
          card.node.position.z += dz;
          if (conf.wind) card.node.position.x += Math.sin(t * 1.6 + card._ph) * conf.wind * dt;
          card.node.rotation.y += dt * 0.8;
          var dx = card.node.position.x - car.position.x;
          var dyy = card.node.position.y - car.position.y;
          var dzz = card.node.position.z - car.position.z;
          if (Math.abs(dx) < 1.25 && Math.abs(dzz) < 1.5 && Math.abs(dyy) < 1.8) {
            if (card._decoy) { damage('Kartu salah menabrak!'); remove(cards, card); card.dispose(); }
            else collect(card);
          } else if (card.node.position.z > 12) {
            remove(cards, card); card.dispose();
          }
        }
        for (var p = pillars.length - 1; p >= 0; p--) {
          var pil = pillars[p];
          pil.position.z += dz;
          if (pil.position.z > 12) { remove(pillars, pil); continue; }
          var pdx = Math.abs(pil.position.x - car.position.x);
          var pdz = Math.abs(pil.position.z - car.position.z);
          if (pdx < 1.5 && pdz < 1.3) { damage('Menabrak pilar!'); }
        }
      }
      if (state_deco) {
        for (var j = 0; j < state_deco.length; j++) {
          state_deco[j].node.rotation.y = t * 0.5 + j * 1.5;
        }
        car.position.y = 2.4 + Math.sin(t * 1.4) * 0.3;
        targetX = Math.sin(t * 0.5) * 2.5;
      }
      camera.position.set(car.position.x * 0.4, 5.4 + Math.sin(t * 0.7) * 0.15, 13.5);
      camLook.set(car.position.x * 0.55, 2.2, -2);
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      var hits = ray.intersectObjects(world.children, true);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, ref = null;
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref && !ref._decoy) { collect(ref); return; }
      }
      /* tanpa kartu: arahkan karpet ke titik ketuk */
      var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.4);
      var pt = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, pt)) targetX = K3.clamp(pt.x, -4.6, 4.6);
    },
    onKey: function (e) {
      if (e.key === 'ArrowLeft') targetX = K3.clamp(targetX - 1.6, -4.6, 4.6);
      if (e.key === 'ArrowRight') targetX = K3.clamp(targetX + 1.6, -4.6, 4.6);
    },
    onDrag: function (ray) {
      /* v16: drag jari menggeser karpet (mobile) */
      var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.4);
      var pt = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, pt)) targetX = K3.clamp(pt.x, -4.6, 4.6);
    },
    pos: function () { return { x: car.position.x, tx: targetX }; },
    solve: function () {
      var best = null, bd = 1e9;
      for (var i = 0; i < cards.length; i++) {
        if (cards[i]._decoy) continue;
        var d = Math.abs(cards[i].node.position.z - car.position.z);
        if (d < bd) { bd = d; best = cards[i]; }
      }
      if (best) {
        car.position.x = best.node.position.x;
        targetX = best.node.position.x;
        collect(best);
        return true;
      }
      /* tidak ada target: hindari ancaman terdekat di depan */
      var threat = null, td = 1e9;
      for (var j = 0; j < cards.length; j++) {
        if (!cards[j]._decoy) continue;
        var dz = car.position.z - cards[j].node.position.z;
        if (dz > 0.5 && dz < 9 && Math.abs(cards[j].node.position.x - car.position.x) < 1.8 && dz < td) {
          td = dz; threat = cards[j];
        }
      }
      for (var p = 0; p < pillars.length; p++) {
        var pz = car.position.z - pillars[p].position.z;
        if (pz > 0.5 && pz < 9 && Math.abs(pillars[p].position.x - car.position.x) < 1.8 && pz < td) {
          td = pz; threat = pillars[p];
        }
      }
      if (threat) {
        var threatPos=threat.position || threat.node.position; var tx = threatPos.x + (threatPos.x >= 0 ? -3.1 : 3.1);
        targetX = K3.clamp(tx, -4.6, 4.6);
        car.position.x = targetX;
        return true;
      }
      return false;
    },
    dispose: function () {
      scene.remove(world);
      K3.disposeGroup(world);
      for (var i = 0; i < cards.length; i++) cards[i].dispose();
      floor.geometry.dispose(); floor.material.dispose();
      carpet.geometry.dispose(); carpet.material.dispose();
    }
  };
  return ctrl;
}
})();