/* G3 — DUEL KARTU HARAKAT (card battle, arena malam)
   Lumi vs monster voxel; ketuk kartu harakat yang tepat untuk menyerang. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

var CFG = {
  id: 'duel',
  title: 'Duel Kartu Harakat',
  tagline: 'Kalahkan monster pasir dengan kartu harakat yang tepat',
  howto: [
    'Lihat huruf dan harakat pada kartu soal di altar tengah.',
    'Ketuk kartu harakat yang benar (fathah a / kasrah i / dhammah u).',
    'Salah = monster menyerang balik dan mengurangi hati (nyawa 5)!'
  ],
  starTip: 'jawab benar berturut-turut tanpa terserang monster',
  levels: [
    { name: 'Tingkat 1 \u2014 Bayun Kecil', desc: 'Monster kecil, HP 60', goal: 'kalahkan Bayun Kecil (HP 60)' },
    { name: 'Tingkat 2 \u2014 Dukun Pasir', desc: 'HP 80 + serangan sakit', goal: 'kalahkan Dukun Pasir (HP 80)' },
    { name: 'Tingkat 3 \u2014 Raja Bayangan', desc: 'HP 100, cepat menyerang', goal: 'kalahkan Raja Bayangan (HP 100)' }
  ],
  bg: {
    sky: ['#3a2a55', '#6a4a8a'], fog: ['#4a3a68', 22, 62],
    lights: { sky: '#8a7ab8', ground: '#2a1a3a', hemi: 0.85, sunColor: '#c9b8ff', sunIntensity: 1.0 },
    motes: 14, motesArea: 10
  },
  build: build
};
window.K3App.define(CFG);

var MONSTERS = [
  { name: 'Bayun Kecil', hp: 60, dmg: 1, color: '#941737', size: 1.0 },
  { name: 'Dukun Pasir', hp: 80, dmg: 1, color: '#c14d38', size: 1.15 },
  { name: 'Raja Bayangan', hp: 100, dmg: 1, color: '#70408f', size: 1.3 }
];

function monsterModel(m) {
  var c = m.color, dark = '#3a1a2a';
  var boxes = [
    [0, 1.5, 0, 2.6, 2.6, 2.2, c],
    [0, 3.5, 0, 2.2, 1.8, 1.9, c],
    [-0.6, 3.6, 1.0, 0.5, 0.6, 0.2, '#1a0f14', true],
    [0.6, 3.6, 1.0, 0.5, 0.6, 0.2, '#1a0f14', true],
    [-0.9, 4.6, 0, 0.5, 0.9, 0.5, PAL.gold],
    [0.9, 4.6, 0, 0.5, 0.9, 0.5, PAL.gold],
    [-1.6, 1.2, 0.3, 0.8, 1.6, 0.8, c],
    [1.6, 1.2, 0.3, 0.8, 1.6, 0.8, c],
    [-0.7, 0.5, 0, 0.9, 1.0, 1.0, dark],
    [0.7, 0.5, 0, 0.9, 1.0, 1.0, dark]
  ];
  if (m.size >= 1.15) boxes.push([0, 2.8, -1.3, 1.0, 3.4, 0.4, '#5a4238']);
  if (m.size >= 1.3) boxes.push([0, 5.2, 0, 1.6, 0.5, 1.4, PAL.gold]);
  return K3.voxelModel(boxes);
}
function hpBarTex() {
  var cv = document.createElement('canvas');
  cv.width = 256; cv.height = 72;
  var tex = new THREE.CanvasTexture(cv);
  return { cv: cv, tex: tex };
}
function drawHp(hpObj, hp, max, name) {
  var g = hpObj.cv.getContext('2d');
  g.clearRect(0, 0, 256, 72);
  g.fillStyle = 'rgba(23,51,60,.88)';
  K3.roundRectPath(g, 4, 6, 248, 40, 14); g.fill();
  var frac = Math.max(0, hp / max);
  g.fillStyle = frac > 0.5 ? '#198576' : frac > 0.25 ? '#f3c861' : '#c14d38';
  K3.roundRectPath(g, 10, 12, 236 * frac, 28, 10); g.fill();
  g.fillStyle = '#fffdf7';
  g.font = '700 20px Nunito, sans-serif';
  g.textAlign = 'center';
  g.fillText(name + ' ' + Math.max(0, Math.round(hp)), 128, 66);
  hpObj.tex.needsUpdate = true;
}

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);
  var L = Math.max(0, c.levelIdx);
  var M = MONSTERS[L];

  /* arena batu + dinding cincin + obor + bendera */
  world.add(K3.flatFloor(15, 15, 1.5, '#8a8f96', '#7e848c'));
  for (var i = 0; i < 26; i++) {
    var a = i / 26 * Math.PI * 2, r = 8.6;
    var step = K3.voxelModel([[0, 0.5, 0, 2.0, 1.0 + (i % 3) * 0.5, 1.6, i % 2 ? '#6e747c' : '#696f77']]);
    step.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    step.rotation.y = -a;
    world.add(step);
  }
  var torches = [];
  [[-7.4, 4], [7.4, 4], [-7.4, -4], [7.4, -4]].forEach(function (p) {
    var torch = K3.makeTorch();
    torch.position.set(p[0], 0.5, p[1]);
    world.add(torch);
    torches.push(torch);
  });
  [[-6.6, 7.2], [6.6, 7.2]].forEach(function (p) {
    var f = K3.makeFlag();
    f.position.set(p[0], 0.5, p[1]);
    world.add(f);
  });

  var bri = K3.makeBri(0.36);
  bri.node.position.set(0, 1, 5.2);
  world.add(bri.node);
  world.add((function () { var s = K3.makeBlobShadow(2.4); s.position.set(0, 1.05, 5.2); return s; })());

  /* monster */
  var mon = monsterModel(M);
  mon.scale.setScalar(M.size);
  var monRoot = new THREE.Group();
  monRoot.position.set(0, 1, -6.2);
  monRoot.rotation.y = Math.PI;
  monRoot.add(mon);
  world.add(monRoot);
  var hpObj = hpBarTex();
  var hpSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpObj.tex, transparent: true, depthWrite: false }));
  hpSprite.scale.set(4.6, 1.3, 1);
  hpSprite.position.set(0, 5.6, 0);
  monRoot.add(hpSprite);
  var monHp = M.hp;
  drawHp(hpObj, monHp, M.hp, M.name);if(!c.ambient){hpSprite.visible=false;c.hud.setTarget('<span class=t-arab>HP</span><span class=t-name>'+M.name+' '+Math.max(0,monHp)+'/'+M.hp+'</span>');}

  /* altar tengah + kartu soal + 3 kartu jawaban mengorbit */
  world.add(K3.voxelModel([
    [0, 0.8, 0, 2.6, 1.6, 2.6, '#8f7f63'],
    [0, 1.8, 0, 2.0, 0.5, 2.0, '#a8987a']
  ]));
  var qCard = K3.makeCard3D('\u0628', 'arab', 2.0);
  qCard.node.position.set(0, 3.3, 0);
  qCard.setGlow('#f3c861', 3.6);
  world.add(qCard.node);

  var answers = [], qBase = null, qCorrect = null, turnBusy = false;
  var hearts = 5, over = false, score = 0;

  function newRound() {
    qBase = K3.HIJAIYAH[Math.floor(Math.random() * 12)];
    qCorrect = K3.pick(K3.harakatList());
    world.remove(qCard.node);
    qCard.dispose();
    qCard = K3.makeCard3D(K3.letterWith(qBase.ch,qCorrect), 'arab', 2.0);
    qCard.node.position.set(0, 3.3, 0);
    qCard.setGlow('#f3c861', 3.6);
    world.add(qCard.node);
    var others = K3.harakatList().filter(function (h) { return h !== qCorrect; });
    var slots = K3.shuffle([0, 1, 2]);
    var pool = [qCorrect, others[0], others[1]];
    for (var i = 0; i < 3; i++) {
      var hk = pool[i];
      var card = K3.makeCard3D(K3.letterWith(qBase.ch, hk), 'arab', 1.8);
      var ang = [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6][slots[i]];
      /* v19: orbit rapi — kartu jelas di atas kepala monster, tak menyatu siluet */
      card.orbit = { ang: ang, r: 3.4, slot: slots[i], ph: i * 2.1 };
      card._hk = hk;
      card.node.userData.cardRef = card;
      world.add(card.node);
      answers.push(card);
    }
    K3.SFX.deal();
  }
  function clearAnswers() {
    for (var i = 0; i < answers.length; i++) {
      world.remove(answers[i].node);
      answers[i].dispose();
    }
    answers.length = 0;
  }
  function attack(card) {
    turnBusy = true;
    score += 15;
    c.hud.addScore(15);
    K3.SFX.hit();
    K3.FX.shake(0.22);
    /* kartu melesat ke monster */
    var p0 = card.node.position.clone();
    var tgt = new THREE.Vector3(0, 3.2, -5.6);
    var tt = 0;
    K3.TW.custom(0.42, function (dt) {
      tt += dt;
      var k = Math.min(1, tt / 0.42);
      card.node.position.lerpVectors(p0, tgt, k * k);
      if (k >= 1) return true;
      return false;
    });
    monHp -= 20;
    drawHp(hpObj, monHp, M.hp, M.name);if(!c.ambient){hpSprite.visible=false;c.hud.setTarget('<span class=t-arab>HP</span><span class=t-name>'+M.name+' '+Math.max(0,monHp)+'/'+M.hp+'</span>');}
    c.hud.setProgress((M.hp - Math.max(0, monHp)) / M.hp);
    K3.TW.delay(0.4, function () {
      K3.FX.burst(new THREE.Vector3(0, 3, -6), '#f3c861', 20, 5, 3);
      world.remove(card.node); card.dispose();
      var i = answers.indexOf(card);
      if (i >= 0) answers.splice(i, 1);
      /* knockback monster */
      K3.TW.to(monRoot.position, { z: -7.2 }, 0.12, K3.easeOutCubic);
      K3.TW.to(monRoot.position, { z: -6.2 }, 0.3, K3.easeInOutSine, null, 0.14);
      K3.TW.to(monRoot.rotation, { z: 0.12 }, 0.1);
      K3.TW.to(monRoot.rotation, { z: 0 }, 0.25, K3.easeInOutSine, null, 0.12);
      if (monHp <= 0 && !over) {
        over = true;
        K3.SFX.levelup();
        K3.TW.delay(0.3, function () {
          K3.TW.to(monRoot.position, { y: -3 }, 0.9, K3.easeInOutSine);
          K3.TW.to(monRoot.scale, { x: 0.01, y: 0.01, z: 0.01 }, 0.9, K3.easeInOutSine);
          K3.TW.delay(1.0, function () {
            c.win({ stars: hearts, score: score, msg: M.name + ' terkalahkan!' });
          });
        });
        return;
      }
      K3.TW.delay(0.55, function () {
        clearAnswers();
        newRound();
        turnBusy = false;
      });
    });
  }
  function counterattack() {
    turnBusy = true;
    K3.SFX.hit();
    K3.FX.shake(0.4);
    c.flash('#c14d38', 0.25);
    hearts--;
    c.hud.setHearts(Math.max(0, hearts), 5);
    bri.sad();
    c.pop(M.name + ' menyerang!', 'coral');
    K3.TW.to(monRoot.position, { z: -4.7 }, 0.22, K3.easeOutCubic);
    K3.TW.to(monRoot.position, { z: -6.2 }, 0.4, K3.easeInOutSine, null, 0.24);
    if (hearts <= 0 && !over) {
      over = true;
      K3.TW.delay(0.6, function () { c.lose({ reason: 'Nyawa habis. Ingat: fathah a, kasrah i, dhammah u.' }); });
      return;
    }
    K3.TW.delay(0.7, function () { turnBusy = false; });
  }
  function tapAnswer(card) {
    if (turnBusy || over) return;
    if (card._hk === qCorrect) attack(card);
    else {
      card.pulse();
      counterattack();
      K3.TW.delay(0.75, function () { clearAnswers(); newRound(); turnBusy = false; });
    }
  }

  var state_deco = null;
  if (!c.ambient) {
    newRound();
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
  } else {
    /* menu: monster melambai di arena gelap + kartu berputar */
    var deco = [];
    for (var d = 0; d < 3; d++) {
      var dc = K3.makeCard3D(K3.letterWith('\u0628', K3.harakatList()[d]), 'arab', 1.5);
      dc.node.position.set(-2.8 + d * 2.8, 4.2 + (d % 2) * 0.7, -1);
      world.add(dc.node);
      deco.push(dc);
    }
    state_deco = deco;
  }
  var camBase = new THREE.Vector3(0, 9, 14), camLook = new THREE.Vector3(0, 4.6, -0.5);

  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      /* kartu jawaban mengorbit altar */
      for (var i = 0; i < answers.length; i++) {
        var card = answers[i];
        var a = card.orbit.ang + Math.sin(t * 0.5 + card.orbit.ph) * 0.1;
        card.node.position.set((card.orbit.slot-1)*2.4, 6.2 + Math.sin(t * 1.6 + card.orbit.ph) * 0.08, 1.6);
        card.node.rotation.y = Math.sin(t * 0.8 + card.orbit.ph) * 0.12;
      }
      for (var ti = 0; ti < torches.length; ti++) {
        var fl = torches[ti].userData.flame;
        fl.material.opacity = 0.65 + Math.sin(t * 9 + ti * 2.2) * 0.18;
        fl.scale.setScalar(1.4 + Math.sin(t * 11 + ti) * 0.22);
      }
      monRoot.position.y = 1 + Math.sin(t * 2.2) * 0.08;
      if (state_deco) {
        for (var j = 0; j < state_deco.length; j++) {
          state_deco[j].node.rotation.y = t * 0.5 + j;
        }
      }
      camera.position.set(camBase.x, camBase.y + Math.sin(t * 0.5) * 0.12, camBase.z);
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      var hits = ray.intersectObjects(world.children, true);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, ref = null;
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref && answers.indexOf(ref) >= 0) { tapAnswer(ref); return; }
      }
    },
    solve: function () {
      var good = answers.filter(function (x) { return x._hk === qCorrect; })[0];
      if (!good) return false;
      tapAnswer(good);
      return true;
    },
    dispose: function () {
      scene.remove(world);
      K3.disposeGroup(world);
      for (var i = 0; i < answers.length; i++) answers[i].dispose();
      qCard.dispose();
      hpObj.tex.dispose();
    }
  };
  return ctrl;
}
})();