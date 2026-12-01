/* ============================================================
   BRIGHTORIA — BRI KARTU 3D (three.js r150, offline, 9:16)
   Playable-ad style: kartu hijaiyah 3D meluncur di jalan malam,
   ketuk bacaan yang cocok dengan target!
   v4: langit gradien + bintang + kabut, jalan bertekstur
   bergulir, gerbang & lentera terbang, kartu dengan rim emas
   & glow, Bri voxel bereaksi, kamera hidup, HUD premium.
   API smoke: __bk3dState/__bk3dPickLevel/__bk3dHitTarget/__bk3dSeek
   ============================================================ */
(function () {
'use strict';
var B3 = {};
var W = 450, H = 800;
var LEVELS = [
  { nama: 'MERINTIS', desc: 'santai · 60 dtk · tangkap 10', dur: 60, quota: 10, speed: 9, spawn: 1.55, bombP: 0, hearts: 5 },
  { nama: 'MENYUSURI', desc: 'ngebut · 75 dtk · tangkap 14', dur: 75, quota: 14, speed: 12.5, spawn: 1.15, bombP: 0.12, hearts: 5 },
  { nama: 'SANG PEMANDU', desc: 'badai kartu + bom · 90 dtk · 18', dur: 90, quota: 18, speed: 16, spawn: 0.9, bombP: 0.2, hearts: 5 }
];
var SETS = [
  ['بَ','ba'],['تَ','ta'],['ثَ','tsa'],['جَ','ja'],['دَ','da'],['رَ','ra'],['سَ','sa'],['فَ','fa'],
  ['كَ','ka'],['لَ','la'],['مَ','ma'],['نَ','na'],['وَ','wa'],['هَ','ha'],['يَ','ya'],['عَ','a']
];
var LANES = [-2.1, 0, 2.1];
var phase = 'menu', levelIdx = 1;
var S = { phase: 'menu', finished: false, win: false, score: 0, hearts: 5, caught: 0, quota: 10, time: 0 };
var lv = LEVELS[0];
var progOf = function (l) { return B3.progress('bk3d'); };

/* ---------- three.js shorthand ---------- */
var T = THREE;
var renderer, scene3, camera, clock = { t: 0 }, lastT = 0;
var roadTex, cardGroup = null, cards3 = [], lanterns = [], arches = [], starsPts, bri3;
var popAnims = [], sparkles = [];

/* ---------- progress ---------- */
B3.progress = function (key) {
  function k(l) { return 'bri3-' + key + '-s' + l; }
  return {
    stars: function (l) { try { return parseInt(localStorage.getItem(k(l)) || '0', 10); } catch (e) { return 0; } },
    save: function (l, s) { try { if (s > this.stars(l)) { localStorage.setItem(k(l), String(s)); } } catch (e) {} },
    unlocked: function (l) { return l === 1 || this.stars(l - 1) >= 1; },
    total: function () { return this.stars(1) + this.stars(2) + this.stars(3); }
  };
};

/* ============================================================ TEXTURES (canvas) */
function makeTex(w, h, draw) {
  var cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  var ctx = cv.getContext('2d');
  draw(ctx, w, h);
  var tx = new T.CanvasTexture(cv);
  tx.needsUpdate = true;
  return tx;
}
function rrPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
var texCache = {};
function skyTexture() {
  if (texCache.sky) { return texCache.sky; }
  texCache.sky = makeTex(64, 512, function (ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#07131f');
    g.addColorStop(0.45, '#12303e');
    g.addColorStop(0.75, '#1d4653');
    g.addColorStop(1, '#2a5a52');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return texCache.sky;
}
function roadTexture() {
  if (texCache.road) { return texCache.road; }
  texCache.road = makeTex(256, 256, function (ctx, w, h) {
    ctx.fillStyle = '#101f27';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0c1a21';
    for (var i = 0; i < 40; i++) {
      ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
    }
    /* garis tepi */
    ctx.fillStyle = '#f3c861';
    ctx.fillRect(10, 0, 6, h);
    ctx.fillRect(w - 16, 0, 6, h);
    /* dash tengah */
    ctx.fillStyle = 'rgba(255,253,247,0.75)';
    ctx.fillRect(w / 2 - 4, 30, 8, 80);
    ctx.fillRect(w / 2 - 4, 160, 8, 80);
    /* batu kecil */
    ctx.fillStyle = 'rgba(243,200,97,0.35)';
    for (var j = 0; j < 8; j++) {
      ctx.beginPath();
      ctx.arc(24 + Math.random() * (w - 48), Math.random() * h, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  texCache.road.wrapS = T.RepeatWrapping;
  texCache.road.wrapT = T.RepeatWrapping;
  texCache.road.repeat.set(1, 26);
  return texCache.road;
}
function glowTexture() {
  if (texCache.glow) { return texCache.glow; }
  texCache.glow = makeTex(128, 128, function (ctx, w, h) {
    var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.42)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return texCache.glow;
}
function dotTexture() {
  if (texCache.dot) { return texCache.dot; }
  texCache.dot = makeTex(32, 32, function (ctx) {
    var g = ctx.createRadialGradient(16, 16, 2, 16, 16, 14);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  });
  return texCache.dot;
}
function cardFaceTexture(ar, lat, variant) {
  var key = ar + '|' + lat + '|' + variant;
  if (texCache['f' + key]) { return texCache['f' + key]; }
  texCache['f' + key] = makeTex(256, 340, function (ctx, w, h) {
    var topc = variant === 'gold' ? '#fff7dd' : '#eefcf8';
    var botc = variant === 'gold' ? '#f3e3ae' : '#d3efe7';
    var rimc = variant === 'gold' ? '#d9a53a' : '#198576';
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, topc); g.addColorStop(1, botc);
    ctx.fillStyle = g;
    rrPath(ctx, 8, 8, w - 16, h - 16, 26);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = rimc;
    rrPath(ctx, 8, 8, w - 16, h - 16, 26);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    rrPath(ctx, 20, 20, w - 40, h - 40, 18);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#17333c';
    ctx.font = '700 128px Amiri, Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ar, w / 2, h / 2 - 34);
    ctx.font = '700 44px Nunito, Arial, sans-serif';
    ctx.fillStyle = rimc;
    ctx.fillText('"' + lat + '"', w / 2, h - 74);
    ctx.fillStyle = '#f3c861';
    [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, Math.PI * 2); ctx.fill();
    });
  });
  return texCache['f' + key];
}
function cardBombTexture() {
  if (texCache.bomb) { return texCache.bomb; }
  texCache.bomb = makeTex(256, 340, function (ctx, w, h) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#2a1015'); g.addColorStop(1, '#571c1c');
    ctx.fillStyle = g;
    rrPath(ctx, 8, 8, w - 16, h - 16, 26);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#e35d4d';
    rrPath(ctx, 8, 8, w - 16, h - 16, 26);
    ctx.stroke();
    ctx.fillStyle = '#17333c';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2 - 20, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b4d5c';
    ctx.beginPath();
    ctx.arc(w / 2 - 20, h / 2 - 40, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d9a53a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w / 2 + 10, h / 2 - 78);
    ctx.quadraticCurveTo(w / 2 + 48, h / 2 - 112, w / 2 + 32, h / 2 - 132);
    ctx.stroke();
    ctx.fillStyle = '#ffd97a';
    ctx.beginPath();
    ctx.arc(w / 2 + 32, h / 2 - 136, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 36px Nunito, Arial, sans-serif';
    ctx.fillStyle = '#ff8f7d';
    ctx.textAlign = 'center';
    ctx.fillText('JANGAN!', w / 2, h - 66);
  });
  return texCache.bomb;
}

/* ============================================================ SCENE 3D */
function init3D() {
  renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(W, H);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  document.getElementById('c3d').appendChild(renderer.domElement);
  scene3 = new T.Scene();
  scene3.fog = new T.Fog(0x0d2230, 26, 78);
  camera = new T.PerspectiveCamera(58, W / H, 0.1, 200);
  camera.position.set(0, 3.1, 9.5);
  camera.lookAt(0, 1.4, -14);

  /* langit bola gradien */
  var skyGeo = new T.SphereGeometry(120, 24, 16);
  var skyMat = new T.MeshBasicMaterial({ map: skyTexture(), side: T.BackSide, fog: false });
  var skyDome = new T.Mesh(skyGeo, skyMat);
  scene3.add(skyDome);
  /* bintang */
  var starGeo = new T.BufferGeometry();
  var sPos = [];
  for (var i = 0; i < 260; i++) {
    var a = Math.random() * Math.PI * 2;
    var r = 55 + Math.random() * 50;
    var y = 12 + Math.random() * 80;
    sPos.push(Math.cos(a) * r, y, Math.sin(a) * r);
  }
  starGeo.setAttribute('position', new T.Float32BufferAttribute(sPos, 3));
  starsPts = new T.Points(starGeo, new T.PointsMaterial({
    size: 0.8, map: dotTexture(), transparent: true, opacity: 0.9,
    color: 0xfff2c4, depthWrite: false, fog: false
  }));
  scene3.add(starsPts);
  /* bulan */
  var moon = new T.Sprite(new T.SpriteMaterial({ map: glowTexture(), color: 0xfff2c4, fog: false }));
  moon.position.set(-16, 34, -70);
  moon.scale.set(22, 22, 1);
  scene3.add(moon);

  /* cahaya */
  var hemi = new T.HemisphereLight(0x9fd8cc, 0x1d3a44, 0.75);
  scene3.add(hemi);
  var dir = new T.DirectionalLight(0xffd9a0, 1.0);
  dir.position.set(-8, 18, 6);
  scene3.add(dir);

  /* jalan */
  roadTex = roadTexture();
  var roadGeo = new T.PlaneGeometry(7.4, 220);
  var roadMat = new T.MeshStandardMaterial({ map: roadTex, roughness: 0.9, metalness: 0.05 });
  var road = new T.Mesh(roadGeo, roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, -90);
  scene3.add(road);
  /* padang samping */
  var groundMat = new T.MeshStandardMaterial({ color: 0x0d2430, roughness: 1 });
  var groundGeo = new T.PlaneGeometry(90, 220);
  var groundL = new T.Mesh(groundGeo, groundMat);
  groundL.rotation.x = -Math.PI / 2;
  groundL.position.set(-48, -0.05, -90);
  scene3.add(groundL);
  var groundR = groundL.clone();
  groundR.position.x = 48;
  scene3.add(groundR);

  /* marka lajur bersinar */
  var laneMat = new T.MeshBasicMaterial({ color: 0x2b5a68 });
  for (var li = 0; li < 2; li++) {
    var lx = LANES[li] + 1.05;
    var dash = new T.Mesh(new T.PlaneGeometry(0.09, 3.2), laneMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(lx, 0.02, -20);
    scene3.add(dash);
    laneDashes.push({ mesh: dash, x: lx });
  }
  /* pohon voxel + lentera + gerbang */
  buildSideProps();
  /* Bri voxel */
  bri3 = makeBri3D();
  scene3.add(bri3.grp);

  animate();
}
var laneDashes = [];

function buildSideProps() {
  var glowT = glowTexture();
  /* lentera terbang */
  for (var i = 0; i < 10; i++) {
    var lant = new T.Group();
    var gl = new T.Sprite(new T.SpriteMaterial({ map: glowT, color: 0xffb64f, transparent: true, opacity: 0.85, depthWrite: false }));
    gl.scale.set(3.4, 3.4, 1);
    var bodyMat = new T.MeshBasicMaterial({ color: 0xf6b73c });
    var body = new T.Mesh(new T.BoxGeometry(0.55, 0.8, 0.55), bodyMat);
    lant.add(gl);
    lant.add(body);
    resetLantern(lant, true);
    scene3.add(lant);
    lanterns.push(lant);
  }
  /* gerbang melengkung */
  for (var a = 0; a < 3; a++) {
    var arch = makeArch();
    arch.position.z = -30 - a * 55;
    scene3.add(arch);
    arches.push(arch);
  }
  /* pohon voxel */
  for (var p = 0; p < 14; p++) {
    var tree = makeTree();
    var side = p % 2 === 0 ? -1 : 1;
    tree.position.set(side * (5.6 + Math.random() * 3.5), 0, -10 - p * 14 + Math.random() * 8);
    tree.rotation.y = Math.random() * Math.PI;
    scene3.add(tree);
    lanterns.push({ isTree: true, grp: tree });
  }
}
function resetLantern(lant, init) {
  var side = Math.random() < 0.5 ? -1 : 1;
  lant.position.set(side * (3.8 + Math.random() * 3), init ? (2 + Math.random() * 16) : 0.8, -12 - Math.random() * 60);
  lant.userData.vy = 0.55 + Math.random() * 0.6;
}
function makeArch() {
  var grp = new T.Group();
  var mat = new T.MeshStandardMaterial({ color: 0x17333c, roughness: 0.8 });
  var pilGeo = new T.BoxGeometry(0.7, 6.4, 0.7);
  var pl = new T.Mesh(pilGeo, mat);
  pl.position.set(-3.9, 3.2, 0);
  var pr = pl.clone();
  pr.position.x = 3.9;
  var topGeo = new T.BoxGeometry(8.5, 0.8, 0.9);
  var top = new T.Mesh(topGeo, new T.MeshStandardMaterial({ color: 0x1d4653, roughness: 0.8 }));
  top.position.set(0, 6.8, 0);
  /* hiasan emas */
  var goldMat = new T.MeshBasicMaterial({ color: 0xf3c861 });
  var starGeo = new T.OctahedronGeometry(0.42);
  var star = new T.Mesh(starGeo, goldMat);
  star.position.set(0, 7.7, 0);
  grp.add(pl);
  grp.add(pr);
  grp.add(top);
  grp.add(star);
  grp.userData.spin = star;
  return grp;
}
function makeTree() {
  var grp = new T.Group();
  var trunkMat = new T.MeshStandardMaterial({ color: 0x4a2f20, roughness: 1 });
  var trunk = new T.Mesh(new T.BoxGeometry(0.5, 2.4, 0.5), trunkMat);
  trunk.position.y = 1.2;
  grp.add(trunk);
  var leafMat = new T.MeshStandardMaterial({ color: 0x198576, roughness: 0.9 });
  var leafMat2 = new T.MeshStandardMaterial({ color: 0x2e9b85, roughness: 0.9 });
  for (var i = 0; i < 3; i++) {
    var leaf = new T.Mesh(new T.BoxGeometry(2.2 - i * 0.5, 0.5, 2.2 - i * 0.5), i % 2 ? leafMat2 : leafMat);
    leaf.position.y = 2.5 + i * 0.5;
    leaf.rotation.y = i * 0.6;
    grp.add(leaf);
  }
  return grp;
}
function makeBri3D() {
  var grp = new T.Group();
  function box(w, h, d, color, x, y, z) {
    var m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: color, roughness: 0.85 }));
    m.position.set(x, y, z);
    return m;
  }
  /* kaki */
  grp.add(box(0.34, 0.5, 0.4, 0x0e5a50, -0.28, 0.25, 0));
  grp.add(box(0.34, 0.5, 0.4, 0x0e5a50, 0.28, 0.25, 0));
  /* badan */
  var body = box(1.15, 1.25, 0.95, 0x198576, 0, 1.1, 0);
  grp.add(body);
  /* perut */
  var belly = box(0.62, 0.66, 0.2, 0xfffdf7, 0, 0.92, 0.42);
  grp.add(belly);
  /* telinga */
  var earL = box(0.34, 0.34, 0.3, 0x198576, -0.44, 1.9, 0);
  var earR = box(0.34, 0.34, 0.3, 0x198576, 0.44, 1.9, 0);
  grp.add(earL);
  grp.add(earR);
  var earL2 = box(0.16, 0.16, 0.14, 0xfff3d9, -0.44, 1.9, 0.1);
  var earR2 = box(0.16, 0.16, 0.14, 0xfff3d9, 0.44, 1.9, 0.1);
  grp.add(earL2);
  grp.add(earR2);
  /* mata */
  var eyeL = box(0.16, 0.2, 0.1, 0x17333c, -0.22, 1.4, 0.48);
  var eyeR = box(0.16, 0.2, 0.1, 0x17333c, 0.22, 1.4, 0.48);
  grp.add(eyeL);
  grp.add(eyeR);
  var shineL = box(0.06, 0.07, 0.06, 0xffffff, -0.26, 1.47, 0.53);
  var shineR = box(0.06, 0.07, 0.06, 0xffffff, 0.18, 1.47, 0.53);
  grp.add(shineL);
  grp.add(shineR);
  /* pipi */
  grp.add(box(0.16, 0.1, 0.06, 0xc14d38, -0.4, 1.18, 0.48));
  grp.add(box(0.16, 0.1, 0.06, 0xc14d38, 0.4, 1.18, 0.48));
  /* lengan */
  var armL = box(0.3, 0.62, 0.34, 0x0e5a50, -0.76, 1.15, 0);
  var armR = box(0.3, 0.62, 0.34, 0x0e5a50, 0.76, 1.15, 0);
  grp.add(armL);
  grp.add(armR);
  /* bintang kepala */
  var star = new T.Mesh(new T.OctahedronGeometry(0.2), new T.MeshBasicMaterial({ color: 0xf3c861 }));
  star.position.set(0, 2.25, 0);
  grp.add(star);
  grp.position.set(-2.9, 0, 6.4);
  grp.rotation.y = 0.5;
  return { grp: grp, star: star, armL: armL, armR: armR, body: body };
}

/* ============================================================ KARTU 3D */
function spawnCard(z0) {
  var lane = Math.floor(Math.random() * 3);
  var isBomb = lv.bombP > 0 && Math.random() < lv.bombP;
  var ar, lat, kind;
  if (isBomb) {
    kind = 'bomb'; ar = ''; lat = 'BOM';
  } else if (Math.random() < 0.45) {
    ar = target[0]; lat = target[1]; kind = 'match';
  } else {
    var pick;
    do { pick = SETS[Math.floor(Math.random() * SETS.length)]; } while (pick[1] === target[1]);
    ar = pick[0]; lat = pick[1]; kind = 'wrong';
  }
  var tex = kind === 'bomb' ? cardBombTexture() : cardFaceTexture(ar, lat, kind === 'match' ? 'gold' : 'teal');
  var grp = new T.Group();
  /* kartu dengan ketebalan */
  var faceGeo = new T.PlaneGeometry(1.5, 2.0);
  var faceMat = new T.MeshBasicMaterial({ map: tex });
  var face = new T.Mesh(faceGeo, faceMat);
  face.position.z = 0.03;
  var backMat = new T.MeshBasicMaterial({ color: 0x6f0f28 });
  var back = new T.Mesh(faceGeo, backMat);
  back.position.z = -0.03;
  back.rotation.y = Math.PI;
  var edgeGeo = new T.PlaneGeometry(1.5, 0.09);
  var edgeMat = new T.MeshBasicMaterial({ color: 0xf3c861 });
  var e1 = new T.Mesh(edgeGeo, edgeMat);
  e1.position.y = 1.0; e1.rotation.x = Math.PI / 2;
  var e2 = new T.Mesh(edgeGeo, edgeMat);
  e2.position.y = -1.0; e2.rotation.x = Math.PI / 2;
  var edgeSideGeo = new T.PlaneGeometry(0.09, 2.0);
  var e3 = new T.Mesh(edgeSideGeo, edgeMat);
  e3.position.x = 0.75; e3.rotation.y = Math.PI / 2;
  var e4 = new T.Mesh(edgeSideGeo, edgeMat);
  e4.position.x = -0.75; e4.rotation.y = Math.PI / 2;
  var glow = new T.Sprite(new T.SpriteMaterial({
    map: glowTexture(), color: kind === 'match' ? 0xffd97a : (kind === 'bomb' ? 0xff5d4d : 0x9fd8cc),
    transparent: true, opacity: kind === 'match' ? 0.9 : 0.5, depthWrite: false
  }));
  glow.scale.set(3.6, 4.4, 1);
  glow.position.z = -0.2;
  grp.add(glow);
  grp.add(face);
  grp.add(back);
  grp.add(e1);
  grp.add(e2);
  grp.add(e3);
  grp.add(e4);
  grp.position.set(LANES[lane], 2.6, z0 || -70);
  scene3.add(grp);
  cards3.push({
    grp: grp, lane: lane, kind: kind, lat: lat,
    phase: Math.random() * Math.PI * 2, z: z0 || -70, alive: true
  });
}
var target = SETS[0];
function newTarget() {
  target = SETS[Math.floor(Math.random() * SETS.length)];
  var el = document.getElementById('tAr');
  var el2 = document.getElementById('tLat');
  if (el) {
    el.textContent = target[0];
    el2.textContent = '"' + target[1] + '"';
    el.parentElement.classList.remove('pop');
    void el.parentElement.offsetWidth;
    el.parentElement.classList.add('pop');
  }
}

/* ============================================================ HUD DOM */
function buildHUD() {
  var root = document.getElementById('hud');
  root.innerHTML =
    '<div class="hud-top">' +
      '<div class="chip chip-score"><span class="ic">✦</span><b id="hScore">0</b></div>' +
      '<div class="chip chip-quota"><span class="ic">⚡</span><b id="hQuota">0/10</b></div>' +
      '<div class="hearts" id="hHearts">❤❤❤❤❤</div>' +
      '<div class="chip chip-time"><b id="hTime">60</b><span class="bar"><i id="hBar"></i></span></div>' +
    '</div>' +
    '<div class="target-card" id="targetCard"><div class="tc-lbl">CARI BACAAN</div>' +
      '<div class="tc-ar" id="tAr">بَ</div><div class="tc-lat" id="tLat">"ba"</div></div>' +
    '<div class="combo" id="hCombo">×2</div>' +
    '<div class="lane-btns">' +
      '<button class="lane-btn lb0" data-lane="0">KIRI</button>' +
      '<button class="lane-btn lb1" data-lane="1">TENGAH</button>' +
      '<button class="lane-btn lb2" data-lane="2">KANAN</button>' +
    '</div>' +
    '<div class="flash" id="flash"></div>' +
    '<div class="scorepop" id="scorePop"></div>';
  var btns = root.querySelectorAll('.lane-btn');
  for (var i = 0; i < btns.length; i++) {
    (function (b) {
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        hitLane(parseInt(b.getAttribute('data-lane'), 10));
      });
    })(btns[i]);
  }
  updateHUD();
}
function updateHUD() {
  var el = function (id) { return document.getElementById(id); };
  if (!el('hScore')) { return; }
  el('hScore').textContent = String(S.score);
  el('hQuota').textContent = S.caught + '/' + S.quota;
  var hh = '';
  for (var i = 0; i < S.hearts; i++) { hh += '❤'; }
  el('hHearts').textContent = hh || '—';
  el('hTime').textContent = String(Math.max(0, Math.ceil(lv.dur - clock.t)));
  el('hBar').style.width = Math.max(0, 100 * (1 - clock.t / lv.dur)) + '%';
  var comboEl = el('hCombo');
  if (S.combo >= 3) {
    comboEl.textContent = '×' + Math.min(1 + Math.floor(S.combo / 4), 4);
    comboEl.classList.add('show');
  } else {
    comboEl.classList.remove('show');
  }
}
function flashScreen(color) {
  var f = document.getElementById('flash');
  if (!f) { return; }
  f.style.background = color;
  f.style.opacity = '0.45';
  setTimeout(function () { f.style.opacity = '0'; }, 120);
}
function scorePop(txt, good) {
  var sp = document.getElementById('scorePop');
  if (!sp) { return; }
  sp.textContent = txt;
  sp.style.color = good ? '#ffd97a' : '#ff8f7d';
  sp.classList.remove('go');
  void sp.offsetWidth;
  sp.classList.add('go');
}

/* ============================================================ GAME FLOW */
function startLevel(l) {
  levelIdx = l;
  lv = LEVELS[l - 1];
  phase = 'playing';
  S.phase = 'playing';
  S.finished = false; S.win = false; S.score = 0; S.hearts = lv.hearts;
  S.caught = 0; S.quota = lv.quota; S.combo = 0;
  clock.t = 0; lastT = 0;
  nextSpawn = 0.5;
  cards3.forEach(function (c) { scene3.remove(c.grp); });
  cards3 = [];
  sparkles.forEach(function (p) { scene3.remove(p.s); });
  sparkles = [];
  newTarget();
  spawnCard(-30); /* kartu pertama langsung terlihat meluncur */
  showPlayHUD(true);
  hideOverlay();
  updateHUD();
}
var nextSpawn = 0.5;
function finishGame(win) {
  if (S.finished) { return; }
  S.finished = true;
  S.win = win;
  S.phase = 'result';
  phase = 'result';
  var stars = 0;
  if (win) {
    stars = (S.hearts === lv.hearts) ? 3 : (S.hearts === lv.hearts - 1) ? 2 : 1;
    progOf().save(levelIdx, stars);
  }
  showPlayHUD(false);
  showResultOverlay(win, stars);
}
function hitLane(lane) {
  if (phase !== 'playing' || S.finished) { return false; }
  var best = null, bestD = 1e9;
  for (var i = 0; i < cards3.length; i++) {
    var c = cards3[i];
    if (!c.alive || c.lane !== lane) { continue; }
    var d = Math.abs(c.z - 6.4);
    if (d < 4.4 && d < bestD) { bestD = d; best = c; }
  }
  if (!best) { return false; }
  if (best.kind === 'match') {
    popCard(best, true);
    return true;
  }
  /* salah kartu / bom */
  if (best.kind === 'bomb') {
    popCard(best, false, true);
  } else {
    popCard(best, false);
  }
  return true;
}
function hitTargetAny() {
  if (phase !== 'playing' || S.finished) { return false; }
  var best = null, bestD = 1e9;
  for (var i = 0; i < cards3.length; i++) {
    var c = cards3[i];
    if (!c.alive || c.kind !== 'match') { continue; }
    var d = Math.abs(c.z - 6.4);
    if (d < 4.4 && d < bestD) { bestD = d; best = c; }
  }
  if (!best) { return false; }
  popCard(best, true);
  return true;
}
function popCard(c, good, bomb) {
  c.alive = false;
  var idx = cards3.indexOf(c);
  if (idx >= 0) { cards3.splice(idx, 1); }
  if (good) {
    var perfect = Math.abs(c.z - 6.4) < 1.6;
    var mult = Math.min(1 + Math.floor(S.combo / 4), 4);
    var pts = (perfect ? 150 : 100) * mult;
    S.score += pts;
    S.combo++;
    S.caught++;
    B3SFX.perfect(perfect);
    scorePop(perfect ? 'PERFECT! +' + pts : '+' + pts, true);
    flashScreen('rgba(243,200,97,0.20)');
    burst3D(c.grp.position, 0xffd97a, 14);
    if (bri3) { briJump(); }
    if (S.caught % 3 === 0) { newTarget(); }
    updateHUD();
    if (S.caught >= S.quota) { setTimeout(function () { finishGame(true); }, 350); }
  } else {
    S.combo = 0;
    if (bomb) {
      S.hearts -= 1;
      scorePop('BOM! -1 ❤', false);
    } else {
      S.hearts -= 1;
      scorePop('SALAH! -1 ❤', false);
    }
    B3SFX.wrong();
    flashScreen('rgba(193,77,56,0.35)');
    burst3D(c.grp.position, 0xff5d4d, 10);
    updateHUD();
    if (S.hearts <= 0) { setTimeout(function () { finishGame(false); }, 350); }
  }
  /* animasi kartu meledak */
  popAnims.push({ g: c.grp, t: 0, good: !!good });
}
function briJump() {
  if (!bri3) { return; }
  bri3.jumpT = 0.001;
}
function burst3D(pos, color, n) {
  for (var i = 0; i < n; i++) {
    var sp = new T.Sprite(new T.SpriteMaterial({
      map: dotTexture(), color: color, transparent: true, depthWrite: false
    }));
    sp.position.copy(pos);
    sp.scale.set(0.4, 0.4, 1);
    scene3.add(sp);
    var a = Math.random() * Math.PI * 2;
    sparkles.push({
      s: sp, vx: Math.cos(a) * (2 + Math.random() * 3),
      vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * 2,
      life: 0.7 + Math.random() * 0.3, t: 0
    });
  }
}

/* SFX WebAudio mini */
var B3SFX = {
  actx: null,
  ctx: function () {
    if (!this.actx) { try { this.actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
    if (this.actx && this.actx.state === 'suspended') { try { this.actx.resume(); } catch (e) {} }
    return this.actx;
  },
  tone: function (f, d, type, v, delay) {
    var c = this.ctx(); if (!c) { return; }
    try {
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(v || 0.14, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + d + 0.05);
    } catch (e) {}
  },
  perfect: function (p) { this.tone(p ? 988 : 659, 0.1, 'sine', 0.15); this.tone(p ? 1319 : 880, 0.12, 'sine', 0.13, 0.07); },
  wrong: function () { this.tone(300, 0.24, 'sawtooth', 0.11, 0); this.tone(110, 0.2, 'square', 0.09, 0.03); },
  tap: function () { this.tone(620, 0.05, 'triangle', 0.09); },
  win: function () { this.tone(523, 0.12, 'sine', 0.15); this.tone(659, 0.12, 'sine', 0.15, 0.11); this.tone(1047, 0.24, 'sine', 0.16, 0.22); },
  lose: function () { this.tone(392, 0.16, 'sine', 0.13); this.tone(262, 0.3, 'sine', 0.13, 0.16); }
};

/* ============================================================ OVERLAY DOM */
function showPlayHUD(v) {
  document.getElementById('hud').style.display = v ? 'block' : 'none';
}
function hideOverlay() {
  document.getElementById('overlay').style.display = 'none';
}
function showMenuOverlay() {
  var ov = document.getElementById('overlay');
  ov.style.display = 'flex';
  var p = progOf();
  var html = '<div class="ov-card">' +
    '<div class="ov-ar">هِجَائِيَّة</div>' +
    '<h1>BRI KARTU 3D</h1>' +
    '<p class="ov-sub">Lari di jalan malam & ketuk kartu yang bacaannya cocok dengan target!</p>' +
    '<div class="lv-list">';
  for (var i = 1; i <= 3; i++) {
    var unlocked = p.unlocked(i);
    var st = p.stars(i);
    var sx = '';
    for (var q = 0; q < 3; q++) { sx += '<span class="' + (q < st ? 'on' : 'off') + '">★</span>'; }
    html += '<button class="lv-btn' + (unlocked ? '' : ' locked') + '" data-lv="' + i + '"' + (unlocked ? '' : ' disabled') + '>' +
      '<span class="lv-num">' + i + '</span><span class="lv-info"><b>' + LEVELS[i - 1].nama + '</b>' +
      '<small>' + LEVELS[i - 1].desc + '</small><em>' + sx + '</em></span>' +
      (unlocked ? '' : '<span class="lock">🔒</span>') + '</button>';
  }
  html += '</div><div class="ov-total">TOTAL ★ ' + p.total() + '/9</div></div>';
  ov.innerHTML = html;
  var btns = ov.querySelectorAll('.lv-btn:not(.locked)');
  for (var i2 = 0; i2 < btns.length; i2++) {
    (function (b) {
      b.addEventListener('click', function () {
        B3SFX.tap();
        startLevel(parseInt(b.getAttribute('data-lv'), 10));
      });
    })(btns[i2]);
  }
}
function showResultOverlay(win, stars) {
  var ov = document.getElementById('overlay');
  ov.style.display = 'flex';
  var p = progOf();
  var sx = '';
  for (var q = 0; q < 3; q++) { sx += '<span class="' + (q < stars ? 'on big' : 'off big') + '">★</span>'; }
  var html = '<div class="ov-card result">' +
    '<h1>' + (win ? 'HEBAT, SAMPAI!' : 'TUMBANG DI JALAN') + '</h1>' +
    '<p class="ov-sub">' + (win ? 'Kartu target berhasil dikumpulkan!' : 'Perhatikan bacaannya — coba lagi!') + '</p>' +
    '<div class="ov-stars">' + sx + '</div>' +
    '<div class="ov-score">SKOR ' + S.score + ' · TANGKAP ' + S.caught + '/' + S.quota + '</div>' +
    '<div class="ov-btns">';
  if (win && levelIdx < 3) {
    html += '<button class="act-btn teal" data-act="next">LANJUT LV' + (levelIdx + 1) + '</button>';
  }
  html += '<button class="act-btn coral" data-act="retry">ULANGI</button>' +
    '<button class="act-btn maroon" data-act="menu">MENU</button></div></div>';
  ov.innerHTML = html;
  if (win) { B3SFX.win(); } else { B3SFX.lose(); }
  var btns = ov.querySelectorAll('.act-btn');
  for (var i = 0; i < btns.length; i++) {
    (function (b) {
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        if (act === 'next') { startLevel(levelIdx + 1); }
        else if (act === 'retry') { startLevel(levelIdx); }
        else {
          phase = 'menu'; S.phase = 'menu';
          showMenuOverlay();
          showPlayHUD(false);
        }
      });
    })(btns[i]);
  }
}

/* ============================================================ LOOP */
function animate() {
  requestAnimationFrame(animate);
  var now = performance.now() / 1000;
  var dt = Math.min(now - (lastT || now), 0.25);
  lastT = now;
  if (phase === 'playing' && !S.finished) {
    clock.t += dt;
    S.time = clock.t;
    updateHUD();
    /* spawn */
    if (clock.t >= nextSpawn) {
      spawnCard();
      nextSpawn = clock.t + lv.spawn * (0.72 + Math.random() * 0.5);
    }
    /* gerak kartu */
    var spd = lv.speed * (1 + Math.min(clock.t / lv.dur, 1) * 0.3);
    for (var i = cards3.length - 1; i >= 0; i--) {
      var c = cards3[i];
      c.z += spd * dt;
      c.grp.position.z = c.z;
      c.grp.position.x = LANES[c.lane] + Math.sin(clock.t * 2 + c.phase) * 0.12;
      c.grp.position.y = 2.6 + Math.sin(clock.t * 1.6 + c.phase) * 0.16;
      c.grp.rotation.z = Math.sin(clock.t * 1.9 + c.phase) * 0.1;
      c.grp.rotation.y = Math.sin(clock.t * 1.2 + c.phase) * 0.22;
      if (c.z > 9.5) {
        if (c.kind === 'match') { S.combo = 0; updateHUD(); scorePop('MELESET', false); }
        scene3.remove(c.grp);
        cards3.splice(i, 1);
      }
    }
    /* jalan & marka bergulir */
    roadTex.offset.y -= spd * dt * 0.06;
    laneDashes.forEach(function (d) {
      d.mesh.position.z += spd * dt;
      if (d.mesh.position.z > 10) { d.mesh.position.z -= 130; }
    });
    /* gerbang & lentera & pohon mendekat */
    arches.forEach(function (a) {
      a.position.z += spd * dt * 0.92;
      if (a.userData.spin) { a.userData.spin.rotation.y += dt * 1.4; }
      if (a.position.z > 12) { a.position.z -= 165; }
    });
    lanterns.forEach(function (l) {
      if (l.isTree) {
        l.grp.position.z += spd * dt;
        if (l.grp.position.z > 12) { l.grp.position.z -= 200; }
      } else {
        l.position.y += l.userData.vy * dt;
        l.position.z += spd * dt * 0.5;
        if (l.position.y > 18 || l.position.z > 12) { resetLantern(l); }
      }
    });
    /* Bri idle + lompat */
    if (bri3) {
      var bt = clock.t;
      bri3.grp.position.y = Math.sin(bt * 2.4) * 0.06;
      if (bri3.jumpT) {
        bri3.jumpT += dt;
        var jt = bri3.jumpT;
        bri3.grp.position.y += Math.sin(Math.min(jt * 6, Math.PI)) * 0.9;
        bri3.armL.rotation.z = -Math.sin(Math.min(jt * 6, Math.PI)) * 1.2;
        bri3.armR.rotation.z = Math.sin(Math.min(jt * 6, Math.PI)) * 1.2;
        if (jt > 0.55) { bri3.jumpT = 0; bri3.armL.rotation.z = 0; bri3.armR.rotation.z = 0; }
      }
      bri3.star.rotation.y += dt * 2;
    }
    /* kamera hidup */
    camera.position.x = Math.sin(clock.t * 0.7) * 0.22;
    camera.position.y = 3.1 + Math.sin(clock.t * 1.1) * 0.08;
    camera.lookAt(0, 1.5, -14);
    /* waktu habis */
    if (clock.t >= lv.dur) { finishGame(S.caught >= S.quota); }
  } else if (phase === 'menu') {
    /* latar tetap hidup di menu */
    roadTex.offset.y -= dt * 0.35;
    camera.position.x = Math.sin(now * 0.5) * 0.5;
    camera.lookAt(0, 1.5, -14);
  }
  /* pop anims */
  for (var pi = popAnims.length - 1; pi >= 0; pi--) {
    var pa = popAnims[pi];
    pa.t += dt;
    var f = pa.t / 0.4;
    if (f >= 1) {
      scene3.remove(pa.g);
      popAnims.splice(pi, 1);
    } else {
      var sc = pa.good ? 1 + f * 1.6 : 1 + f * 0.7;
      pa.g.scale.set(sc, sc, sc);
      pa.g.rotation.z += dt * (pa.good ? 6 : -4);
      pa.g.traverse(function (o) {
        if (o.material && o.material.opacity !== undefined && o.material.transparent) {
          o.material.opacity = Math.max(0, o.material.opacity - dt * 2.2);
        }
      });
      pa.g.position.z += (pa.good ? 3 : 1) * dt;
    }
  }
  /* sparkles */
  for (var si = sparkles.length - 1; si >= 0; si--) {
    var sp = sparkles[si];
    sp.t += dt;
    if (sp.t >= sp.life) {
      scene3.remove(sp.s);
      sparkles.splice(si, 1);
    } else {
      sp.s.position.x += sp.vx * dt;
      sp.s.position.y += sp.vy * dt;
      sp.s.position.z += sp.vz * dt;
      sp.vy -= 6 * dt;
      var m = sp.s.material;
      m.opacity = Math.max(0, 1 - sp.t / sp.life);
      var s2 = 0.4 * (1 - sp.t / sp.life) + 0.1;
      sp.s.scale.set(s2, s2, 1);
    }
  }
  /* bintang berkelip */
  starsPts.material.opacity = 0.7 + Math.sin(now * 2) * 0.2;
  renderer.render(scene3, camera);
}

/* ============================================================ BOOT */
function boot() {
  buildHUD();
  showPlayHUD(false);
  init3D();
  showMenuOverlay();
  window.__gameReady = true;
}
window.__bk3dPickLevel = function (l) { startLevel(l); };
window.__bk3dState = function () {
  return { phase: S.phase, finished: S.finished, win: S.win, score: S.score,
    hearts: S.hearts, caught: S.caught, quota: S.quota, time: S.time };
};
window.__bk3dHitTarget = function () { return hitTargetAny(); };
window.__bk3dSeek = function (t) { clock.t = Math.max(clock.t, t); S.time = clock.t; };

if (document.readyState === 'complete' || document.readyState === 'interactive') {
  setTimeout(boot, 60);
} else {
  document.addEventListener('DOMContentLoaded', boot);
}
})();
/* BRIGHTORIA_END */
