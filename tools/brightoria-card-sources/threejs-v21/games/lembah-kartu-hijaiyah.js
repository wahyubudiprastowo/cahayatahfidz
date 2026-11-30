/* G6 — LEMBAH KARTU HIJAIYAH (valley walk + kuis altar)
   Jalan Lumi di lembah hijau; tiap altar kartu memunculkan kuis harakat. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var CFG = {
  id: 'lembah',
  title: 'Lembah Kartu Hijaiyah',
  tagline: 'Jelajahi lembah, jawab altar kartu, raih portal!',
  howto: [
    'Ketuk tanah / geser jari / tombol panah untuk menggerakkan Lumi.',
    'Dekati altar batu bersinar untuk memunculkan kuis — salah jawab = -1 hati (nyawa 5).',
    'Jawab SEMUA altar (makin banyak tiap tingkat), lalu capai portal emas di ujung lembah!'
  ],
  starTip: 'jawab semua altar benar tanpa kehilangan satu hati pun',
  levels: [
    { name: 'Tingkat 1 \u2014 Fathah', desc: '6 altar, lembah standar', goal: 'jawab 6 altar & raih portal' },
    { name: 'Tingkat 2 \u2014 Kasrah', desc: '7 altar, lembah lebih panjang', goal: 'jawab 7 altar & raih portal' },
    { name: 'Tingkat 3 \u2014 Bintang', desc: '8 altar, lembah terpanjang', goal: 'jawab 8 altar & raih portal' }
  ],
  bg: {
    sky: ['#9fd8cf', '#fff3d9'], fog: ['#bfe4d8', 28, 90],
    lights: { hemi: 1.1 }, motes: 22, motesArea: 12
  },
  build: build
};
window.K3App.define(CFG);

/* v16: peta diperluas per tingkat — altar & panjang lembah bertambah */
var LEVEL_MAP = [
  { altars: 6, floorD: 40, portalZ: -38 },
  { altars: 7, floorD: 48, portalZ: -44 },
  { altars: 8, floorD: 56, portalZ: -50 }
];

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var L = c.levelIdx;
  var MP = LEVEL_MAP[Math.max(0, L)];
  var N_ALT = MP.altars;
  var Z_MIN = MP.portalZ + 2.5; /* batas main sebelum portal */

  /* lembah: lantai panjang + jalan pasir + hiasan tepi (panjang per tingkat) */
  var floor = K3.flatFloor(15, MP.floorD, 1.5, '#7fb069', '#74a862');
  floor.position.z = 8 - MP.floorD / 2 + 4;
  world.add(floor);
  for (var pz = 8; pz >= MP.portalZ - 1; pz -= 1.3) {
    var tile = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 1.15),
      new THREE.MeshLambertMaterial({ color: (Math.round(pz / 1.3) % 2) ? '#eccf94' : '#dfb96e' }));
    tile.position.set(0, 0.09, pz);
    world.add(tile);
  }
  /* awan lembah */
  var gardens = { clouds: [], group: null };
  for (var gc = 0; gc < 4; gc++) {
    var gcl = K3.makeCloud();
    gcl.position.set((Math.random() - 0.5) * 24, 10 + Math.random() * 4, 6 - gc * 12);
    gcl.userData.spd = 0.18 + Math.random() * 0.2;
    world.add(gcl);
    gardens.clouds.push(gcl);
  }
  /* pohon & bunga pinggir jalan (lebih banyak di peta panjang) */
  for (var i = 0; i < 12 + L * 4; i++) {
    var side = i % 2 ? 1 : -1;
    var tr = K3.makeTree();
    tr.position.set(side * (5.4 + Math.random() * 2.2), 0, 6 - i * 4 + Math.random());
    world.add(tr);
  }
  for (var f = 0; f < 8 + L * 4; f++) {
    var bl = K3.makeBloomStem(['#e8a0b0', '#f3c861']);
    bl.position.set((f % 2 ? 1 : -1) * (3.4 + Math.random()), 0, 4 - f * 5);
    world.add(bl);
  }
  /* portal akhir */
  var portal = new THREE.Group();
  portal.add(K3.voxelModel([
    [-1.4, 2.4, 0, 1.0, 4.8, 1.0, '#8f7f63'],
    [1.4, 2.4, 0, 1.0, 4.8, 1.0, '#8f7f63'],
    [0, 5.2, 0, 3.8, 0.8, 1.2, '#a8987a']
  ]));
  var portalGlow = K3.makeGlow('#f3c861', 4.4, 0.5);
  portalGlow.position.y = 2.4;
  portal.add(portalGlow);
  portal.position.set(0, 0, MP.portalZ);
  world.add(portal);

  /* Lumi */
  var bri = K3.makeBri(0.34);
  bri.node.position.set(0, 0, 6);
  world.add(bri.node);
  var briShadow = K3.makeBlobShadow(2.1);
  world.add(briShadow);

  /* altar */
  var altars = [];
  var hkPool = L === 0 ? ['fathah'] : L === 1 ? ['kasrah', 'dhammah'] : ['fathah', 'kasrah', 'dhammah'];
  var letters = K3.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]).slice(0, N_ALT);
  for (var a = 0; a < N_ALT; a++) {
    var letter = K3.HIJAIYAH[letters[a]];
    var hk = hkPool[a % hkPool.length];
    var g = new THREE.Group();
    g.add(K3.voxelModel([
      [0, 0.9, 0, 1.7, 1.8, 1.7, '#9aa3a8'],
      [0, 2.0, 0, 1.3, 0.5, 1.3, '#b7bec2']
    ]));
    var glow = K3.makeGlow('#f3c861', 3.2, 0.55);
    glow.position.y = 3.2;
    g.add(glow);
    var card = K3.makeCard3D(K3.letterWith(letter.ch, hk), 'arab', 1.5);
    card.node.position.y = 3.4;
    card.setBaseY(3.4);
    g.add(card.node);
    g.position.set(2.9 * (a % 2 ? 1 : -1), 0, -2 - a * 6);
    world.add(g);
    altars.push({ g: g, card: card, glow: glow, letter: letter, hk: hk, done: false, wrong: false });
  }

  var solved = 0, wrongTaps = 0, over = false, portalWarned = false;
  var hearts = 5; /* v16: nyawa baru */
  var quizEl = null, paused = false, curAltar = null;
  var camPos = new THREE.Vector3(0, 6.2, 14), camLook = new THREE.Vector3(0, 1.8, 4);

  function quizHtml(altar) {
    var ex = K3.letterWith(altar.letter.ch, altar.hk);
    var hks = K3.harakatList();
    var btns = '';
    for (var i = 0; i < hks.length; i++) {
      var H = K3.HARAKAT[hks[i]];
      btns += '<button class="btn btn-cream qbtn" data-hk="' + hks[i] + '">' +
        '<span class="q-arab">' + K3.letterWith(altar.letter.ch, hks[i]) + '</span>' +
        '<span class="q-label">' + H.label + '</span></button>';
    }
    return '<div class="quiz-title">Altar kartu: <span class="q-arab big">' + ex + '</span></div>' +
      '<div class="quiz-sub">Harakat apa yang menyertainya?</div>' +
      '<div class="quiz-row">' + btns + '</div>';
  }
  function openQuiz(altar) {
    paused = true;
    curAltar = altar;
    var root = document.getElementById('ui');
    quizEl = document.createElement('div');
    quizEl.className = 'panel quiz-panel';
    quizEl.innerHTML = quizHtml(altar);
    root.appendChild(quizEl);
    var btns = quizEl.querySelectorAll('.qbtn');
    for (var i = 0; i < btns.length; i++) {
      (function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          answer(b.getAttribute('data-hk'));
        });
      })(btns[i]);
    }
    K3.SFX.deal();
  }
  function closeQuiz() {
    if (quizEl && quizEl.parentNode) quizEl.parentNode.removeChild(quizEl);
    quizEl = null;
    paused = false;
  }
  function answer(hk) {
    if (!curAltar) return;
    var altar = curAltar;
    closeQuiz();
    if (hk === altar.hk) {
      solved++;
      c.hud.addScore(12);
      c.hud.setProgress(solved / N_ALT);
      K3.SFX.match();
      c.pop('Benar! +1', 'teal');
      altar.card.setGlow('#7fe3cf', 2.6);
      altar.glow.material.color.set('#7fe3cf');
      bri.cheer();
      K3.FX.burst(new THREE.Vector3(altar.g.position.x, 3.4, altar.g.position.z), '#7fe3cf', 16, 4, 3);
    } else {
      wrongTaps++;
      hearts--;
      K3.SFX.wrong();
      c.flash('#c14d38', 0.16);
      c.pop('Bukan ' + K3.HARAKAT[hk].label + ' \u00b7 hati ' + Math.max(0, hearts) + '/5', 'coral');
      if (c.hud) c.hud.setHearts(Math.max(0, hearts), 5);
      altar.card.setGlow('#8f989e', 2.4);
      bri.sad();
      if (hearts <= 0 && !over) {
        over = true;
        K3.TW.delay(0.5, function () { c.lose({ reason: 'Nyawa habis. Ingat: fathah a, kasrah i, dhammah u.' }); });
        return;
      }
    }
    altar.done = true;
  }
  function moveToward(x, z, dt) {
    var dx = x - bri.node.position.x, dz = z - bri.node.position.z;
    var d = Math.hypot(dx, dz);
    if (d < 0.14) { bri.setWalk(false); return true; }
    var spd = 4.4;
    bri.node.position.x += dx / d * Math.min(spd * dt, d);
    bri.node.position.z += dz / d * Math.min(spd * dt, d);
    bri.face(Math.atan2(dx, dz));
    bri.setWalk(true);
    return false;
  }
  var moveTarget = null;

  if (!c.ambient) {
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
  } else {
    /* menu: Lumi melambaikan tangan di dekat altar pertama */
    altars[0].card.setGlow('#7fe3cf', 2.6);
  }

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      briShadow.position.set(bri.node.position.x, 0.05, bri.node.position.z);
      for (var i = 0; i < altars.length; i++) {
        var al = altars[i];
        al.card.node.position.y = al.card._baseY + Math.sin(t * 1.7 + i) * 0.14;
        al.card.node.rotation.y = Math.sin(t * 0.7 + i) * 0.18;
        al.glow.material.opacity = (al.done ? 0.3 : 0.45) + Math.sin(t * 2 + i) * 0.12;
      }
      portalGlow.material.opacity = 0.35 + Math.sin(t * 2.2) * 0.15;
      for (var cl2 = 0; cl2 < gardens.clouds.length; cl2++) {
        gardens.clouds[cl2].position.x += gardens.clouds[cl2].userData.spd * dt;
        if (gardens.clouds[cl2].position.x > 16) gardens.clouds[cl2].position.x = -16;
      }
      if (!c.ambient && !paused && !over) {
        /* portal: menang bila semua altar sudah dijawab */
        if (bri.node.position.z < MP.portalZ + 4) {
          if (solved >= N_ALT) {
            over = true;
            var stars0 = wrongTaps === 0 ? 3 : wrongTaps <= 2 ? 2 : 1;
            K3.FX.confetti(new THREE.Vector3(0, 3, MP.portalZ + 2), 36);
            K3.SFX.levelup();
            moveTarget = null;
            bri.setWalk(false);
            K3.TW.delay(0.6, function () { c.win({ stars: stars0, score: c.hud.getScore(), msg: 'Portal terbuka! Lembah selesai!' }); });
          } else {
            if (!portalWarned) {
              portalWarned = true;
              K3App.toast('Masih ada ' + (N_ALT - solved) + ' altar yang belum dijawab!');
              K3.TW.delay(2.2, function () { portalWarned = false; });
            }
            moveTarget = { x: 0, z: 4 };
          }
        }
        /* interaksi altar terdekat */
        var near = null;
        for (var k = 0; k < altars.length; k++) {
          var al2 = altars[k];
          if (al2.done) continue;
          var d = Math.hypot(al2.g.position.x - bri.node.position.x, al2.g.position.z - bri.node.position.z);
          if (d < 2.6) { near = al2; break; }
        }
        if (near) {
          moveTarget = null;
          bri.setWalk(false);
          openQuiz(near);
        } else if (moveTarget) {
          var arrived = moveToward(moveTarget.x, moveTarget.z, dt);
          if (arrived) moveTarget = null;
        } else {
          bri.setWalk(false);
        }
      }
      /* kamera mengikuti Lumi dari belakang */
      camPos.set(bri.node.position.x * 0.5, 6.4, bri.node.position.z + 10);
      camLook.set(bri.node.position.x * 0.6, 1.8, bri.node.position.z - 3);
      camera.position.lerp(camPos, Math.min(1, dt * 3.2));
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      if (paused || over) return;
      var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      var pt = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, pt)) {
        moveTarget = { x: K3.clamp(pt.x, -4.5, 4.5), z: K3.clamp(pt.z, Z_MIN, 7) };
        K3.SFX.tap();
      }
    },
    onDrag: function (ray) {
      /* v16: drag jari = arahkan langkah Lumi (mobile) */
      if (paused || over) return;
      var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      var pt = new THREE.Vector3();
      if (ray.ray.intersectPlane(plane, pt)) {
        moveTarget = { x: K3.clamp(pt.x, -4.5, 4.5), z: K3.clamp(pt.z, Z_MIN, 7) };
      }
    },
    pos: function () { return { x: bri.node.position.x, z: bri.node.position.z }; },
    onKey: function (e) {
      var s = 1.4;
      if (e.key === 'ArrowUp' || e.key === 'w') { moveTarget = { x: bri.node.position.x, z: K3.clamp(bri.node.position.z - s * 2.4, Z_MIN, 7) }; }
      if (e.key === 'ArrowDown' || e.key === 's') { moveTarget = { x: bri.node.position.x, z: K3.clamp(bri.node.position.z + s * 2.4, Z_MIN, 7) }; }
      if (e.key === 'ArrowLeft' || e.key === 'a') { moveTarget = { x: K3.clamp(bri.node.position.x - s, -4.5, 4.5), z: bri.node.position.z }; }
      if (e.key === 'ArrowRight' || e.key === 'd') { moveTarget = { x: K3.clamp(bri.node.position.x + s, -4.5, 4.5), z: bri.node.position.z }; }
    },
    solve: function () {
      if (paused && quizEl) {
        var btns = quizEl.querySelectorAll('.qbtn');
        for (var i = 0; i < btns.length; i++) {
          if (btns[i].getAttribute('data-hk') === curAltar.hk) { btns[i].click(); return true; }
        }
        return false;
      }
      var next = null, bd = 1e9;
      for (var k = 0; k < altars.length; k++) {
        if (altars[k].done) continue;
        var d = Math.hypot(altars[k].g.position.x - bri.node.position.x, altars[k].g.position.z - bri.node.position.z);
        if (d < bd) { bd = d; next = altars[k]; }
      }
      if (next) {
        bri.node.position.set(next.g.position.x - Math.sign(next.g.position.x) * 2.0, 0, next.g.position.z + 0.6);
        return true; /* kuis terbuka otomatis pada update berikutnya */
      }
      if (solved >= N_ALT) {
        bri.node.position.set(0, 0, MP.portalZ + 2.8);
        return true;
      }
      return false;
    },
    dispose: function () {
      closeQuiz();
      scene.remove(world);
      K3.disposeGroup(world);
      for (var i = 0; i < altars.length; i++) altars[i].card.dispose();
    }
  };
  return ctrl;
}
})();