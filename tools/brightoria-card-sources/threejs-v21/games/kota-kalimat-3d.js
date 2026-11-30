/* G9 — KOTA KALIMAT 3D (rangkai huruf jadi kata, kota ramai)
   Kata target ditampilkan dengan harakat; slot terisi urut KANAN ke KIRI
   (urutan Arab). Kartu huruf melayang di antara gedung; Tingkat naik =
   kata lebih panjang + kartu umpan. */
(function () {
'use strict';
var K3 = window.K3, PAL = K3.PAL;

/* kata pendek tanpa alif/hamza — hanya huruf hijaiyah dasar */
var WORDS = {
  yad:   { w: '\u064A\u064E\u062F', letters: ['\u064A', '\u062F'], latin: 'yad', id: 'tangan' },
  fam:   { w: '\u0641\u064E\u0645', letters: ['\u0641', '\u0645'], latin: 'fam', id: 'mulut' },
  bait:  { w: '\u0628\u064E\u064A\u062A', letters: ['\u0628', '\u064A', '\u062A'], latin: 'bait', id: 'rumah' },
  mauz:  { w: '\u0645\u064E\u0648\u0632', letters: ['\u0645', '\u0648', '\u0632'], latin: 'mauz', id: 'pisang' },
  qalam: { w: '\u0642\u064E\u0644\u064E\u0645', letters: ['\u0642', '\u0644', '\u0645'], latin: 'qalam', id: 'pena' },
  syams: { w: '\u0634\u064E\u0645\u0633', letters: ['\u0634', '\u0645', '\u0633'], latin: 'syams', id: 'matahari' },
  nahr:  { w: '\u0646\u064E\u0647\u0631', letters: ['\u0646', '\u0647', '\u0631'], latin: 'nahr', id: 'sungai' },
  qamar: { w: '\u0642\u064E\u0645\u064E\u0631', letters: ['\u0642', '\u0645', '\u0631'], latin: 'qamar', id: 'bulan' },
  jabal: { w: '\u062C\u064E\u0628\u064E\u0644', letters: ['\u062C', '\u0628', '\u0644'], latin: 'jabal', id: 'gunung' },
  khubz: { w: '\u062E\u064F\u0628\u0632', letters: ['\u062E', '\u0628', '\u0632'], latin: 'khubz', id: 'roti' },
  ghaim: { w: '\u063A\u064E\u064A\u0645', letters: ['\u063A', '\u064A', '\u0645'], latin: 'ghaim', id: 'awan' },
  tabib: { w: '\u0637\u064E\u0628\u064A\u0628', letters: ['\u0637', '\u0628', '\u064A', '\u0628'], latin: 'tabib', id: 'dokter' }
};
var LEVEL_WORDS = [
  ['yad', 'fam', 'bait', 'mauz'],
  ['qalam', 'syams', 'nahr', 'qamar'],
  ['jabal', 'khubz', 'ghaim', 'tabib']
];

var CFG = {
  id: 'kalimat',
  title: 'Kota Kalimat 3D',
  tagline: 'Rangkai huruf jadi kata utuh di kota ramai Lumi',
  howto: [
    'Lihat kata target di chip misi, misalnya \u0642\u064E\u0644\u064E\u0645 = qalam (pena).',
    'Ketuk kartu huruf SESUAI URUTAN dari kanan ke kiri (urutan Arab) \u2014 slot bernomor 1 ada di kanan.',
    'Salah ketuk = hati -1 (nyawa 5). Semua slot terisi = kata utuh, Lumi merayakan!'
  ],
  starTip: 'rangkai setiap kata tanpa salah ketuk sama sekali',
  levels: [
    { name: 'Tingkat 1 \u2014 Fajar', desc: '4 kata pendek, tanpa kartu umpan', goal: 'rangkai 4 kata pendek' },
    { name: 'Tingkat 2 \u2014 Siang', desc: '4 kata, 1 kartu umpan', goal: 'rangkai 4 kata' },
    { name: 'Tingkat 3 \u2014 Rembang', desc: '4 kata sulit, 2 kartu umpan', goal: 'rangkai 4 kata sulit' }
  ],
  bg: {
    sky: ['#9fd6e8', '#f6e3bd'], fog: ['#c2e0ea', 26, 84],
    lights: { hemi: 1.08 },
    motes: 14, motesArea: 12
  },
  build: build
};
window.K3App.define(CFG);

/* kanvas huruf Arab "hantu" (slot kosong) dan huruf terang (slot terisi) */
function glyphPlane(text, ghost, size) {
  var cv = document.createElement('canvas');
  cv.width = 256; cv.height = 320;
  var g = cv.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 190px "Amiri", serif';
  g.fillStyle = ghost ? 'rgba(148,23,55,0.38)' : '#17333c';
  g.strokeStyle = ghost ? 'rgba(148,23,55,0.30)' : 'rgba(255,253,247,0.95)';
  g.lineWidth = 14; g.lineJoin = 'round';
  g.strokeText(text, 128, 168);
  g.fillText(text, 128, 168);
  var tex = new THREE.CanvasTexture(cv);
  tex.minFilter = THREE.LinearFilter;
  var m = new THREE.Mesh(
    new THREE.PlaneGeometry(size * 0.8, size),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  m.userData.tex = tex;
  return m;
}

function build(c) {
  var scene = c.scene, camera = c.camera;
  var world = new THREE.Group();
  scene.add(world);

  /* ---------- kota ---------- */
  world.add(K3.flatFloor(11, 15, 1.6, '#97a8b0', '#87979f'));
  var rnd = K3.mulberry32(77);
  var bColors = [PAL.coral, PAL.maroon, PAL.teal, PAL.purple, PAL.goldDark, '#3f5d66'];
  var buildings = [];
  for (var b = 0; b < 10; b++) {
    var side = b % 2 ? 1 : -1;
    var h = 2.6 + Math.floor(rnd() * 3.2);
    var bx = side * (5.4 + rnd() * 2.6);
    var bz = -8 + b * 1.75;
    var col = bColors[Math.floor(rnd() * bColors.length)];
    var boxes = [[0, h / 2, 0, 2.5, h, 2.5, col]];
    /* jendela menyala */
    for (var wy = 1.1; wy < h - 0.4; wy += 0.95) {
      for (var wx = -0.7; wx <= 0.7; wx += 1.4) {
        if (rnd() > 0.42) boxes.push([wx, wy, 1.26, 0.42, 0.5, 0.08, '#f7d27a']);
      }
    }
    boxes.push([0, h + 0.35, 0, 2.7, 0.5, 2.7, '#273b42']);
    var bd = K3.voxelModel(boxes);
    bd.position.set(bx, 0.01, bz);
    world.add(bd);
    buildings.push(bd);
  }
  var lampL = K3.makeTorch(); lampL.position.set(-4.6, 0, 2.2); world.add(lampL);
  var lampR = K3.makeTorch(); lampR.position.set(4.6, 0, 2.2); world.add(lampR);
  /* awan + bendera */
  var clouds = [];
  for (var cl = 0; cl < 4; cl++) {
    var cm = K3.makeCloud(rnd);
    cm.position.set((rnd() - 0.5) * 30, 9 + rnd() * 4, -11 + rnd() * 5);
    cm.userData.spd = 0.14 + rnd() * 0.2;
    world.add(cm);
    clouds.push(cm);
  }

  var bri = K3.makeBri(0.34);
  bri.node.position.set(-3.6, 0.05, 6.0);
  bri.face(Math.PI * -0.5);
  world.add(bri.node);
  var briShadow = K3.makeBlobShadow(2.4);
  briShadow.position.set(-3.6, 0.08, 6.0);
  world.add(briShadow);

  /* papan panah "mulai dari kanan" */
  var sign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.9),
    new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }));
  (function () {
    var cv = document.createElement('canvas'); cv.width = 512; cv.height = 176;
    var g = cv.getContext('2d');
    g.fillStyle = 'rgba(255,253,247,0.95)';
    g.beginPath();
    if (g.roundRect) g.roundRect(6, 6, 500, 164, 60); else g.rect(6, 6, 500, 164);
    g.fill();
    g.lineWidth = 9; g.strokeStyle = 'rgba(148,23,55,0.5)'; g.stroke();
    g.fillStyle = '#17333c';
    var fs = 64;
    g.font = '800 ' + fs + 'px "Nunito", sans-serif';
    var tw = g.measureText('mulai dari kanan').width;
    if (tw > 340) { fs = Math.floor(fs * 340 / tw); g.font = '800 ' + fs + 'px "Nunito", sans-serif'; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('mulai dari kanan', 236, 92); /* v21c: teks digeser kiri, ruang panah */
    g.fillStyle = '#941737';
    g.font = '800 56px "Nunito", sans-serif';
    g.fillText('\u2190', 442, 94); /* v21c: panah di dalam pil */
    var tex = new THREE.CanvasTexture(cv);
    tex.minFilter = THREE.LinearFilter;
    sign.material.map = tex;
    sign.userData.tex = tex;
  })();
  sign.position.set(0, 4.7, -1.2);
  world.add(sign);

  /* ---------- slot kata (urut kanan → kiri) ---------- */
  var slotRow = new THREE.Group();
  world.add(slotRow);
  var slotMeshes = [];
  function buildSlots(word) {
    slotRow.traverse(function(o){if(o.material&&o.material.map)o.material.map.dispose();});K3.disposeGroup(slotRow);while(slotRow.children.length)slotRow.remove(slotRow.children[0]);
    slotMeshes.length = 0;
    var n = word.letters.length, span = 1.28;
    for (var i = 0; i < n; i++) {
      /* i = 0 paling KANAN (huruf pertama Arab) */
      var x = ((n - 1) / 2) * span - i * span;
      var ped = K3.voxelModel([
        [0, 0.55, 0, 1.05, 1.1, 1.05, '#aebcc3'],
        [0, 1.15, 0, 1.25, 0.24, 1.25, '#c9d5da']
      ]);
      ped.position.set(x, 0, 0.6);
      slotRow.add(ped);
      var ghost = glyphPlane(word.letters[i], true, 1.02);
      ghost.position.set(x, 1.95, 0.64);
      slotRow.add(ghost);
      /* badge nomor */
      var bcv = document.createElement('canvas'); bcv.width = 128; bcv.height = 128;
      var bg = bcv.getContext('2d');
      bg.fillStyle = '#198576';
      bg.beginPath(); bg.arc(64, 64, 58, 0, Math.PI * 2); bg.fill();
      bg.fillStyle = '#fffdf7';
      bg.font = '800 64px "Nunito", sans-serif';
      bg.textAlign = 'center'; bg.textBaseline = 'middle';
      bg.fillText(String(i + 1), 64, 68);
      var btex = new THREE.CanvasTexture(bcv);
      btex.minFilter = THREE.LinearFilter;
      var badge = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52),
        new THREE.MeshBasicMaterial({ map: btex, transparent: true, toneMapped: false }));
      badge.position.set(x, 0.42, 1.15);
      badge.rotation.x = -0.5;
      slotRow.add(badge);
      slotMeshes.push({ ped: ped, ghost: ghost, x: x, filled: false });
    }
  }
  function fillSlot(idx, letter) {
    var slot = slotMeshes[idx];
    slot.filled = true;
    slot.ghost.material.map.dispose();
    var bright = glyphPlane(letter, false, 1.02);
    slot.ghost.material.map = bright.material.map;
    slot.ghost.material.needsUpdate = true;
    bright.material.dispose(); bright.geometry.dispose();
    K3.FX.burst(new THREE.Vector3(slot.x, 2.1, 0.6), '#f3c861', 14, 3.5, 3);
  }

  /* ---------- kartu huruf melayang ---------- */
  var cards = [], cardRows=1;
  function spawnCards(letters, nDecoy) {
    for (var i = 0; i < cards.length; i++) { world.remove(cards[i].node); cards[i].dispose(); }
    cards.length = 0;
    var pool = letters.slice();
    var used = {};
    for (var d = 0; d < nDecoy; d++) {
      var dl;
      do { dl = K3.HIJAIYAH[Math.floor(Math.random() * 27)].ch; } while (used[dl] || letters.indexOf(dl) >= 0);
      used[dl] = true;
      pool.push(dl);
    }
    pool = K3.shuffle(pool);
    var n = pool.length;cardRows=Math.ceil(n/3);
    for (var k = 0; k < n; k++) {
      var card = K3.makeCard3D(pool[k], 'arab', 1.9);
      var cols=Math.min(3,n), row=Math.floor(k/cols), rowCount=Math.min(cols,n-row*cols); var x=(k%cols-(rowCount-1)/2)*2.2;
      card.node.position.set(x,3.35+row*2.5,1.0);card._rowY=3.5+row*2.5;
      card.node.userData.cardRef = card;
      card._letter = pool[k];
      card.setGlow('#7fe3cf', 2.3);
      world.add(card.node);
      cards.push(card);
      K3.TW.to(card.node.position, { y: card._rowY }, 0.5, K3.easeOutBack, null, 0.1 * k);
    }
  }

  /* ---------- alur permainan ---------- */
  var li = Math.max(0, c.levelIdx); /* v19: ambient menu pakai levelIdx -1 */
  var conf = { words: LEVEL_WORDS[li], decoys: li === 0 ? 0 : li === 1 ? 1 : 2 };
  var wi = 0, filled = 0, totalSlots = 0, hearts = 5, lock = false, over = false, done = false;
  var misses = 0;
  for (var wi2 = 0; wi2 < conf.words.length; wi2++) totalSlots += WORDS[conf.words[wi2]].letters.length;

  function startWord() {
    if (wi >= conf.words.length) {
      done = true;
      K3.TW.delay(0.5, function () {
        var stars = misses === 0 ? 3 : misses <= 3 ? 2 : 1;
        c.win({ stars: stars, score: c.hud.getScore(),
          msg: misses === 0 ? 'Kota kalimat berhasil dirangkai sempurna!' : 'Semua kata berhasil dirangkai!' });
      });
      return;
    }
    var W = WORDS[conf.words[wi]];
    buildSlots(W);
    spawnCards(W.letters, conf.decoys);
    c.hud.setTarget('<span class="t-arab">' + W.w + '</span><span class="t-name">' + W.latin + ' \u00B7 ' + W.id + '</span>');
    c.toast(wi === 0 && c.levelIdx === 0
      ? 'Isi slot nomor 1 dulu \u2014 paling KANAN!'
      : 'Kata ' + (wi + 1) + '/' + conf.words.length + ' \u2014 ' + W.latin + ' (' + W.id + ')', 'teal');
    filled = 0;
    lock = false;
  }
  function tapCard(card) {
    if (lock || done || over) return;
    var W = WORDS[conf.words[wi]];
    if (!W) return; /* v19: jeda antar kata / layar menang */
    var need = W.letters[filled];
    if (card._letter === need) {
      lock = true;
      K3.SFX.good();
      c.hud.addScore(10 + (filled > 0 ? 3 : 0));
      card.setGlow(null);
      var slot = slotMeshes[filled];
      var target = new THREE.Vector3(slot.x, 2.15, 0.62);
      /* keluarkan kartu dari daftar update agar bob idle tidak mengganggu tween */
      var ci0 = cards.indexOf(card); if (ci0 >= 0) cards.splice(ci0, 1);
      K3.TW.custom(0.34, function (dt) {
        card.node.position.lerp(target, dt * 9);
        card.node.rotation.y *= (1 - dt * 10);
        if (card.node.position.distanceTo(target) < 0.14) {
          fillSlot(filled, card._letter);
          world.remove(card.node); card.dispose();
          filled++;
          c.hud.setProgress((totalDone() ) / totalSlots);
          if (filled >= W.letters.length) {
            wi++;
            K3.SFX.levelup();
            c.pop('Kata utuh! "' + W.latin + '"', 'gold');
            K3.FX.confetti(new THREE.Vector3(0, 3.2, 2.5), 26);
            bri.cheer();
            K3.TW.delay(1.05, function () { startWord(); });
          } else {
            lock = false;
          }
          return true;
        }
        return false;
      });
    } else {
      misses++; hearts--;
      K3.SFX.wrong();
      c.flash('#c14d38', 0.14);
      c.hud.setHearts(Math.max(0, hearts), 5);
      c.pop('Bukan huruf ke-' + (filled + 1) + '!', 'coral');
      bri.sad();
      card.pulse();
      if (hearts <= 0 && !over) {
        over = true;
        K3.TW.delay(0.6, function () {
          c.lose({ reason: 'Nyawa habis. Perhatikan urutan kanan \u2190 kiri dan bentuk hurufnya.' });
        });
      }
    }
  }
  function totalDone() {
    var n = 0;
    for (var i = 0; i < wi; i++) n += WORDS[conf.words[i]].letters.length;
    return n + filled;
  }

  if (!c.ambient) {
    c.hud.setScore(0);
    c.hud.setHearts(5, 5);
    c.hud.setProgress(0);
    startWord();
  } else {
    /* menu: kata hiasan di slot + kartu melayang */
    buildSlots(WORDS.qalam);
    spawnCards(['\u0642', '\u0644', '\u0645'], 0);
  }

  var camBase = new THREE.Vector3(0, 5.4, 12.6), camLook = new THREE.Vector3(0, 3.8, -0.8);
  var ctrl = {
    update: function (dt, t) {
      bri.update(dt, t);
      for (var i = 0; i < clouds.length; i++) {
        clouds[i].position.x += clouds[i].userData.spd * dt;
        if (clouds[i].position.x > 14) clouds[i].position.x = -14;
      }
      for (var k2 = 0; k2 < cards.length; k2++) {
        var cn = cards[k2].node;
        if (cn.position.y > 3.05) cn.position.y = cards[k2]._rowY + Math.sin(t * 1.5 + k2 * 1.3) * 0.14;
        cn.rotation.y = Math.sin(t * 0.7 + k2) * 0.1;
      }
      lampL.userData.flame.material.opacity = 0.7 + Math.sin(t * 5) * 0.15;
      lampR.userData.flame.material.opacity = 0.7 + Math.sin(t * 5 + 1.4) * 0.15;
      sign.position.y = 4.7 + Math.sin(t * 1.1) * 0.07;
      var sway = Math.sin(t * 0.3) * 0.35;
      camLook.y=cardRows>1?5.6:3.8;camera.position.set(camBase.x + sway, camBase.y + Math.sin(t * 0.45) * 0.12, camBase.z);
      /* v21 fix kepotong: Lumi & lampu masuk bingkai saat portrait */
      var kPortrait = innerWidth <= innerHeight;
      var kbx = kPortrait ? -1.55 : -3.6, klx = kPortrait ? 2.8 : 4.6;
      if (bri.node.position.x !== kbx) { bri.node.position.x = kbx; briShadow.position.x = kbx; }
      lampL.position.x = -klx; lampR.position.x = klx;
      camera.lookAt(camLook);
    },
    onPoint: function (ray) {
      var hits = ray.intersectObjects(world.children, true);
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object, ref = null;
        while (o) { if (o.userData.cardRef) { ref = o.userData.cardRef; break; } o = o.parent; }
        if (ref && cards.indexOf(ref) >= 0) { tapCard(ref); return; }
      }
    },
    solve: function () {
      if (done || over) return false;
      var W = WORDS[conf.words[wi]];
      if (!W) return false; /* v19: jeda antar kata / layar menang */
      var need = W.letters[filled];
      for (var i = 0; i < cards.length; i++) {
        if (cards[i]._letter === need) { tapCard(cards[i]); return true; }
      }
      return false;
    },
    dispose: function () {
      scene.remove(world);
      K3.disposeGroup(world);
      for (var i = 0; i < cards.length; i++) cards[i].dispose();
      for (var s2 = 0; s2 < slotMeshes.length; s2++) {
        if (slotMeshes[s2].ghost.material.map) slotMeshes[s2].ghost.material.map.dispose();
      }
      if (sign.userData.tex) sign.userData.tex.dispose();
    }
  };
  return ctrl;
}
})();