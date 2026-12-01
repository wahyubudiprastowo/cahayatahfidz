window.K3 = (function () {
'use strict';

/* ---------- palet & data hijaiyah ---------- */
var PAL = {
  maroon: '#941737', maroonDark: '#6f0f28', teal: '#198576', tealDark: '#0e5a50',
  gold: '#f3c861', goldDark: '#d9a53a', cream: '#fffdf7', creamSoft: '#fff3d9',
  ink: '#17333c', coral: '#c14d38', coralDark: '#93361f', purple: '#70408f',
  purpleDark: '#51306a', leaf: '#4b8f50', leaf2: '#5a9a52'
};
var HIJAIYAH = [
  { ch: '\u0628', name: 'ba' },   { ch: '\u062A', name: 'ta' },   { ch: '\u062B', name: 'tsa' },
  { ch: '\u062C', name: 'jim' },  { ch: '\u062D', name: 'ha' },   { ch: '\u062E', name: 'kha' },
  { ch: '\u062F', name: 'dal' },  { ch: '\u0630', name: 'dzal' },{ ch: '\u0631', name: 'ra' },
  { ch: '\u0632', name: 'zai' },  { ch: '\u0633', name: 'sin' },  { ch: '\u0634', name: 'syin' },
  { ch: '\u0635', name: 'shad' }, { ch: '\u0636', name: 'dhad' },{ ch: '\u0637', name: 'tho' },
  { ch: '\u0638', name: 'dho' },  { ch: '\u0639', name: 'ain' },  { ch: '\u063A', name: 'ghoin' },
  { ch: '\u0641', name: 'fa' },   { ch: '\u0642', name: 'qaf' },  { ch: '\u0643', name: 'kaf' },
  { ch: '\u0644', name: 'lam' },  { ch: '\u0645', name: 'mim' },  { ch: '\u0646', name: 'nun' },
  { ch: '\u0647', name: 'ha' },   { ch: '\u0648', name: 'wau' },  { ch: '\u064A', name: 'ya' }
];
var HARAKAT = {
  fathah:  { mark: '\u064E', label: 'Fathah',  vokal: 'a' },
  kasrah:  { mark: '\u0650', label: 'Kasrah',  vokal: 'i' },
  dhammah: { mark: '\u064F', label: 'Dhammah', vokal: 'u' }
};
function harakatList() { return ['fathah', 'kasrah', 'dhammah']; }
function letterWith(ch, hk) { return ch + HARAKAT[hk].mark; }

/* ---------- helper ---------- */
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
function easeInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }
function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
function easeOutElastic(t) { var c = (2 * Math.PI) / 3; return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c) + 1; }
function mulberry32(seed) {
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0; var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
}
function hash2(x, z, seed) {
  var h = (x * 374761393 + z * 668265263 + seed) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function smoothT(t) { return t * t * (3 - 2 * t); }
function fbm(x, z, seed) {
  function vn(px, pz) {
    var xi = Math.floor(px), zi = Math.floor(pz), xf = smoothT(px - xi), zf = smoothT(pz - zi);
    return lerp(lerp(hash2(xi, zi, seed), hash2(xi + 1, zi, seed), xf), lerp(hash2(xi, zi + 1, seed), hash2(xi + 1, zi + 1, seed), xf), zf);
  }
  return vn(x, z) * 0.62 + vn(x * 2.1 + 17, z * 2.1 + 5) * 0.28 + vn(x * 4.3 + 3, z * 4.3 + 11) * 0.1;
}

/* ---------- SFX WebAudio ---------- */
var actx = null;
function ac() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
  return actx;
}
function tone(freq, dur, type, vol, delay, slideTo) {
  if(window.__cahayaCards.muted)return; var c = ac(); if (!c) return;
  try {
    var t0 = c.currentTime + (delay || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.16, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.06);
  } catch (e) {}
}
var SFX = {
  tap: function () { tone(640, 0.06, 'triangle', 0.10); },
  flip: function () { tone(380, 0.07, 'sine', 0.09); tone(760, 0.06, 'sine', 0.05, 0.04); },
  match: function () { tone(523, 0.10, 'sine', 0.15); tone(659, 0.10, 'sine', 0.15, 0.08); tone(784, 0.16, 'sine', 0.17, 0.16); },
  perfect: function () { tone(988, 0.07, 'square', 0.07); tone(1319, 0.10, 'square', 0.07, 0.06); },
  good: function () { tone(659, 0.10, 'triangle', 0.12); },
  wrong: function () { tone(300, 0.26, 'sawtooth', 0.10, 0, 110); },
  hit: function () { tone(170, 0.13, 'square', 0.15); tone(520, 0.14, 'sawtooth', 0.09, 0.02, 90); },
  bomb: function () { tone(90, 0.30, 'sawtooth', 0.16, 0, 40); tone(1400, 0.05, 'square', 0.09); },
  gold: function () { tone(1175, 0.08, 'sine', 0.13); tone(1568, 0.14, 'sine', 0.13, 0.07); },
  combo: function (n) { tone(520 + Math.min(n, 12) * 55, 0.07, 'triangle', 0.11); },
  levelup: function () { tone(392, 0.10, 'sine', 0.14); tone(523, 0.10, 'sine', 0.14, 0.09); tone(659, 0.10, 'sine', 0.14, 0.18); tone(784, 0.20, 'sine', 0.16, 0.27); },
  win: function () { tone(523, 0.12, 'sine', 0.15); tone(659, 0.12, 'sine', 0.15, 0.11); tone(784, 0.12, 'sine', 0.15, 0.22); tone(1047, 0.26, 'sine', 0.17, 0.33); },
  lose: function () { tone(392, 0.16, 'sine', 0.13); tone(330, 0.16, 'sine', 0.13, 0.14); tone(262, 0.30, 'sine', 0.13, 0.28); },
  whoosh: function () { tone(900, 0.16, 'sine', 0.06, 0, 200); },
  deal: function () { tone(520, 0.05, 'triangle', 0.08); tone(340, 0.06, 'sine', 0.06, 0.03); }
};

/* ---------- progres localStorage ---------- */
var PREFIX = 'bk3d:';
var Store = {
  get: function (g) {
    try {
      var raw = localStorage.getItem(PREFIX + g);
      var d = raw ? JSON.parse(raw) : null;
      return d && Array.isArray(d.stars) ? {stars:[0,1,2].map(function(i){return Math.max(0,Math.min(3,d.stars[i]|0))}),best:[0,1,2].map(function(i){return Math.max(0,Number(d.best&&d.best[i])||0)})} : {stars:[0,0,0],best:[0,0,0]};
    } catch (e) { return { stars: [0, 0, 0], best: [0, 0, 0] }; }
  },
  setStars: function (g, lvl, stars, score) {
    var d = Store.get(g);
    if (stars > d.stars[lvl]) d.stars[lvl] = stars;
    if (score > (d.best[lvl] || 0)) d.best[lvl] = score;
    try { localStorage.setItem(PREFIX + g, JSON.stringify(d)); } catch (e) {}
    return d;
  },
  starsOf: function (g) { return Store.get(g).stars; },
  totalStars: function (g) { var s = Store.starsOf(g), n = 0; for (var i = 0; i < s.length; i++) n += s[i]; return n; },
  reset: function (g) { try { localStorage.removeItem(PREFIX + g); } catch (e) {} }
};

/* ---------- font (woff2 base64 disuntik build.py) ---------- */
var loaded = null;
function loadFonts() {
  if (loaded) return loaded;
  var defs = [
    ['Amiri', 'font/woff2', '700'],
    ['Nunito', 'font/woff2', '400'],
    ['Nunito', 'font/woff2', '700']
  ];
  var keys = ['amiri', 'n4', 'n7'];
  var jobs = [];
  for (var i = 0; i < 3; i++) {
    (function (i) {
      var b64 = (window.K3_FONT_URLS || {})[keys[i]];
      if (!b64) return;
      var f = new FontFace(defs[i][0], 'url(' + b64 + ')', { weight: defs[i][2] });
      document.fonts.add(f);
      jobs.push(f.load());
    })(i);
  }
  loaded = Promise.all(jobs).catch(function (e) { console.warn('font', e); });
  return loaded;
}

/* ---------- renderer & scene — resep DSH ---------- */
function boot(canvas) {
  var THREE = window.THREE;
  if (!THREE) throw new Error('three.js runtime missing');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !window.__cahayaCards.mobile, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(window.__cahayaCards.mobile ? 1 : Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = !window.__cahayaCards.mobile;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.setClearColor(0x000000, 0);
  var scene = new THREE.Scene();
  var BASE_FOV = 38;
  var camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.1, 500);
  /* v17 kompensasi portrait: saat layar lebih tinggi dari lebar, FOV dilebarkan
     sehingga CAKUPAN HORIZONTAL selalu sama — konten (kartu, altar, bin) tidak
     pernah terpotong di tepi kiri/kanan layar ponsel. */
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    var a = camera.aspect;
    if (camera.userData.fixedBoardFov || a >= 1) camera.fov = BASE_FOV;
    else {
      var t = Math.tan(BASE_FOV * Math.PI / 360) / Math.max(0.42, a);
      camera.fov = Math.min(72, 2 * Math.atan(t) * 180 / Math.PI);
    }
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  /* v18: WebView Android bisa menghancurkan konteks WebGL saat app di latar belakang —
     preventDefault agar konteks BISA dipulihkan otomatis oleh three.js saat kembali */
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }, false);
  resize();
  return { renderer: renderer, scene: scene, camera: camera, canvas: canvas };
}
function setSky(canvas, skyTop, skyBottom) {
  canvas.style.background = 'linear-gradient(to bottom,' + skyTop + ' 0%,' + skyTop + ' 18%,' + skyBottom + ' 100%)';
}
function setFog(scene, fogColor, near, far) { scene.fog = new THREE.Fog(fogColor, near, far); }
function buildLights(scene, opts) {
  opts = opts || {};
  scene.add(new THREE.HemisphereLight(opts.sky || '#cfe8df', opts.ground || '#5b4434', opts.hemi !== undefined ? opts.hemi : 1.05));
  var sun = new THREE.DirectionalLight(opts.sunColor || '#ffe2c4', opts.sunIntensity !== undefined ? opts.sunIntensity : 1.5);
  sun.position.set(opts.sunX || 14, opts.sunY || 22, opts.sunZ || 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(opts.shadowSize || 1024, opts.shadowSize || 1024);
  var d = opts.shadowSpan || 26;
  sun.shadow.camera.left = -d; sun.shadow.camera.right = d;
  sun.shadow.camera.top = d; sun.shadow.camera.bottom = -d;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 80;
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  return sun;
}

/* v21: lebar-terlihat dunia (half width) pada bidang z tertentu.
   Dipakai game untuk menaruh Bri / prop DI DALAM bingkai layar —
   perbaikan "kepotong" di tepi kiri/kanan layar ponsel portrait. */
function halfWidthAt(camera, zPlane, camZ) {
  var dist = Math.abs((camZ !== undefined ? camZ : (camera.position ? camera.position.z : 10)) - zPlane);
  dist = Math.max(0.1, dist);
  var halfH = Math.tan((camera.fov || 38) * Math.PI / 360) * dist;
  return halfH * (camera.aspect || 1);
}

/* ---------- voxel (merged geometry, vertex color) — resep DSH ---------- */
function _color(hex) { return new THREE.Color(hex); }
function voxelModel(boxes) {
  var parts = [[], []];
  for (var i = 0; i < boxes.length; i++) parts[boxes[i][7] ? 1 : 0].push(boxes[i]);
  var group = new THREE.Group();
  for (var p = 0; p < 2; p++) {
    if (!parts[p].length) continue;
    var positions = [], normals = [], colors = [], indices = [];
    for (var b = 0; b < parts[p].length; b++) {
      var box = parts[p][b];
      var geo = new THREE.BoxGeometry(box[3], box[4], box[5]);
      geo.translate(box[0], box[1], box[2]);
      var pos = geo.attributes.position, nor = geo.attributes.normal, base = positions.length / 3;
      var tint = _color(box[6]);
      for (var v = 0; v < pos.count; v++) {
        positions.push(pos.getX(v), pos.getY(v), pos.getZ(v));
        normals.push(nor.getX(v), nor.getY(v), nor.getZ(v));
        colors.push(tint.r, tint.g, tint.b);
      }
      var index = geo.index.array;
      for (var k = 0; k < index.length; k++) indices.push(base + index[k]);
      geo.dispose();
    }
    var merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    merged.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    merged.setIndex(indices);
    merged.computeBoundingSphere();
    var material = p === 0 ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshBasicMaterial({ vertexColors: true });
    var mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = p === 0;
    group.add(mesh);
  }
  return group;
}
function disposeGroup(group) {
  group.traverse(function (node) {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      if (Array.isArray(node.material)) node.material.forEach(function (m) { m.dispose(); });
      else node.material.dispose();
    }
  });
}
function pivot(inner, px, py, pz) {
  var w = new THREE.Group();
  inner.position.set(-px, -py, -pz);
  w.add(inner);
  w.position.set(px, py, pz);
  return w;
}

/* ---------- tekstur umum ---------- */
function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function canvasTex(c) {
  /* passthrough seperti pulau DSH: tanpa konversi encoding,
     warna kanvas tampil persis sesuai palet */
  var tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  return tex;
}
function radialTex(inner, outer) {
  var c = makeCanvas(128, 128), g = c.getContext('2d');
  var gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}
var BLOB = radialTex('rgba(23,51,60,0.42)', 'rgba(23,51,60,0)');
function makeBlobShadow(size) {
  var m = new THREE.Mesh(new THREE.PlaneGeometry(size, size),
    new THREE.MeshBasicMaterial({ map: BLOB, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  return m;
}
var GLOWT = radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
function makeGlow(colorHex, size, opacity) {
  var s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: GLOWT, color: colorHex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, opacity: opacity === undefined ? 0.7 : opacity
  }));
  s.scale.set(size, size, 1);
  return s;
}

/* ---------- Lumi (maskot, outfit taman — resep DSH) ---------- */
function makeBri(scale, outfit) {
  var GOLD = '#f3c861', CREAM = '#fff3d6', DARK = '#2b1a14', CHEEK = '#e88a76';
  var root = new THREE.Group();
  var torsoBoxes = [
    [0, 2.6, 0, 3.6, 2.8, 3.2, GOLD], [0, 2.6, 1.62, 2.2, 2.0, 0.35, CREAM],
    [-2.05, 2.0, 0.3, 0.7, 0.5, 0.9, CREAM], [2.05, 2.0, 0.3, 0.7, 0.5, 0.9, CREAM],
    [0, 3.4, 1.82, 0.7, 0.7, 0.2, '#ffd76a', true]
  ];
  if (outfit !== 'plain') {
    torsoBoxes.push([0, 3.7, 0, 3.9, 0.9, 3.5, PAL.teal]);
    torsoBoxes.push([0, 2.7, -1.7, 3.4, 2.0, 0.4, PAL.teal]);
  }
  var body = voxelModel(torsoBoxes);
  root.add(body);
  var headBoxes = [
    [0, 6.0, 0.2, 3.4, 2.6, 3.2, GOLD], [0, 5.9, 1.85, 2.6, 2.0, 0.3, CREAM],
    [-1.35, 5.62, 2.1, 0.45, 0.4, 0.15, CHEEK], [1.35, 5.62, 2.1, 0.45, 0.4, 0.15, CHEEK],
    [-1.1, 7.7, 0.4, 0.7, 1.1, 0.6, GOLD], [1.1, 7.7, 0.4, 0.7, 1.1, 0.6, GOLD],
    [-1.1, 8.35, 0.4, 0.5, 0.35, 0.4, '#e8b25a'], [1.1, 8.35, 0.4, 0.5, 0.35, 0.4, '#e8b25a'],
    [1.1, 8.9, 0.4, 0.75, 0.32, 0.75, '#e8a0b0'], [1.1, 9.12, 0.4, 0.28, 0.2, 0.28, PAL.gold]
  ];
  var headInner = voxelModel(headBoxes);
  var eyes = voxelModel([
    [-0.8, 6.4, 2.15, 0.55, 0.8, 0.2, DARK, true],
    [0.8, 6.4, 2.15, 0.55, 0.8, 0.2, DARK, true]
  ]);
  headInner.add(eyes);
  var head = pivot(headInner, 0, 4.4, 0.2);
  root.add(head);
  function armBoxes() {
    return [[0, -0.55, 0, 0.7, 1.8, 0.9, GOLD], [0, -1.5, 0, 0.7, 0.5, 0.9, CREAM]];
  }
  var armL = pivot(voxelModel(armBoxes()), 2.05, 3.85, 0.3);
  var armR = pivot(voxelModel(armBoxes()), -2.05, 3.85, 0.3);
  root.add(armL); root.add(armR);
  var legL = pivot(voxelModel([[0, -0.5, 0, 1.1, 1.0, 1.4, '#b98a1c']]), 0.9, 1.0, 0.4);
  var legR = pivot(voxelModel([[0, -0.5, 0, 1.1, 1.0, 1.4, '#b98a1c']]), -0.9, 1.0, 0.4);
  root.add(legL); root.add(legR);
  root.scale.setScalar(scale || 0.36);
  var api = {
    node: root, head: head, eyes: eyes, armL: armL, armR: armR, legL: legL, legR: legR,
    _t: Math.random() * 10, _walk: 0, _walkTarget: 0, _blink: 0, _faceTarget: 0, _mood: 0
  };
  api.setWalk = function (on) { api._walkTarget = on ? 1 : 0; };
  api.face = function (ry) { api._faceTarget = ry; };
  api.update = function (dt, t) {
    api._t += dt;
    api._walk = lerp(api._walk, api._walkTarget, Math.min(1, dt * 6));
    var w = api._walk;
    var sw = Math.sin(api._t * 7) * 0.55 * w;
    legL.rotation.x = sw; legR.rotation.x = -sw;
    armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8;
    body.scale.y = 1 + Math.sin(api._t * 2.1) * 0.012;
    head.rotation.z = Math.sin(api._t * 1.3) * 0.045;
    root.rotation.y = lerp(root.rotation.y, api._faceTarget, Math.min(1, dt * 5));
    api._blink -= dt;
    if (api._blink <= 0) {
      api._blink = 2.4 + Math.random() * 2.6;
      eyes.scale.y = 0.12;
      TW.to(eyes, { 'scale.y': 1 }, 0.14, easeOutCubic);
    }
    if (api._mood > 0) {
      api._mood -= dt;
      if (api._mood <= 0) {
        armL.rotation.x = 0; armR.rotation.x = 0;
        head.rotation.x = 0;
      }
    }
  };
  api.cheer = function () {
    api._mood = 1.4;
    TW.to(armL, { 'rotation.x': -2.5 }, 0.18, easeOutBack);
    TW.to(armR, { 'rotation.x': -2.5 }, 0.18, easeOutBack);
    TW.to(head, { 'rotation.x': -0.12 }, 0.18, easeOutBack);
    TW.to(armL, { 'rotation.x': 0 }, 0.4, easeInOutSine, null, 0.9);
    TW.to(armR, { 'rotation.x': 0 }, 0.4, easeInOutSine, null, 0.9);
    api.hop(0.55);
  };
  api.sad = function () {
    api._mood = 1.2;
    TW.to(head, { 'rotation.x': 0.3 }, 0.16, easeOutCubic);
    TW.to(armL, { 'rotation.x': 0.5 }, 0.16, easeOutCubic);
    TW.to(armR, { 'rotation.x': 0.5 }, 0.16, easeOutCubic);
    TW.to(head, { 'rotation.x': 0 }, 0.5, easeInOutSine, null, 0.8);
    TW.to(armL, { 'rotation.x': 0 }, 0.5, easeInOutSine, null, 0.8);
    TW.to(armR, { 'rotation.x': 0 }, 0.5, easeInOutSine, null, 0.8);
  };
  api.hop = function (h) {
    var y0 = root.position.y, hh = (h || 0.5) / (scale || 0.36);
    TW.to(root.position, { y: y0 + hh }, 0.16, easeOutCubic);
    TW.to(root.position, { y: y0 }, 0.22, function (x) { return easeOutCubic(x) * x; }, null, 0.16);
  };
  return api;
}

/* ---------- kartu kanvas premium (gaya DSH + kilau) ---------- */
var texCache = {};
function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function drawCardBase(g, W, H) {
  g.save();
  g.shadowColor = 'rgba(23,51,60,.45)';
  g.shadowBlur = 26;
  g.shadowOffsetY = 10;
  g.fillStyle = 'rgba(255,253,247,0.98)';
  roundRectPath(g, 12, 10, W - 24, H - 24, 52);
  g.fill();
  g.restore();
  g.lineWidth = 20; g.strokeStyle = PAL.maroon;
  roundRectPath(g, 12, 10, W - 24, H - 24, 52);
  g.stroke();
  g.lineWidth = 6; g.strokeStyle = 'rgba(243,200,97,0.95)';
  roundRectPath(g, 30, 28, W - 60, H - 60, 36);
  g.stroke();
  g.save();
  roundRectPath(g, 12, 10, W - 24, H - 24, 52);
  g.clip();
  var gr = g.createLinearGradient(0, 0, W * 0.9, H);
  gr.addColorStop(0, 'rgba(255,255,255,0.16)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0)');
  gr.addColorStop(1, 'rgba(148,23,55,0.05)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.restore();
  g.fillStyle = PAL.goldDark;
  var dots = [[44, 44], [W - 44, 44], [44, H - 44], [W - 44, H - 44]];
  for (var i = 0; i < dots.length; i++) {
    g.beginPath(); g.arc(dots[i][0], dots[i][1], 7, 0, Math.PI * 2); g.fill();
  }
}
function drawStar(g, cx, cy, r, color) {
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  for (var i = 0; i < 5; i++) {
    var a = -Math.PI / 2 + i * 2 * Math.PI / 5;
    var a2 = a + Math.PI / 5;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    g.lineTo(Math.cos(a2) * r * 0.45, Math.sin(a2) * r * 0.45);
  }
  g.closePath();
  g.fillStyle = color; g.fill();
  g.restore();
}
function glyphCanvas(text, opts) {
  opts = opts || {};
  var W = 512, H = 660;
  var texScale=window.__cahayaCards.mobile ? 0.5 : 1; var c = makeCanvas(W*texScale, H*texScale), g = c.getContext('2d');g.scale(texScale,texScale);
  drawCardBase(g, W, H);
  var fs = opts.fs || 320;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.miterLimit = 2;
  g.font = '700 ' + fs + 'px "Amiri", serif';
  var tw = g.measureText(text).width, maxW = W - 150;
  if (tw > maxW && tw > 0) {
    fs = Math.max(120, Math.floor(fs * maxW / tw));
    g.font = '700 ' + fs + 'px "Amiri", serif';
  }
  var cy = H / 2 + (opts.dy || 12);
  g.strokeStyle = 'rgba(255,253,247,0.96)';
  g.lineWidth = 34; g.strokeText(text, W / 2, cy);
  g.strokeStyle = PAL.ink;
  g.lineWidth = 14; g.strokeText(text, W / 2, cy);
  g.fillStyle = opts.fill || PAL.maroon;
  g.fillText(text, W / 2, cy);
  drawStar(g, W / 2, H - 74, 20, PAL.gold);
  return c;
}
function latinCanvas(word, ghostArabic) {
  var W = 512, H = 660;
  var texScale=window.__cahayaCards.mobile ? 0.5 : 1; var c = makeCanvas(W*texScale, H*texScale), g = c.getContext('2d');g.scale(texScale,texScale);
  drawCardBase(g, W, H);
  if (ghostArabic) {
    g.save();
    g.globalAlpha = 0.10;
    g.fillStyle = PAL.maroon;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 380px "Amiri", serif';
    g.fillText(ghostArabic, W / 2, H / 2 + 20);
    g.restore();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  var fs = 150;
  g.font = '700 ' + fs + 'px "Nunito", sans-serif';
  var tw = g.measureText(word).width, maxW = W - 120;
  if (tw > maxW && tw > 0) {
    fs = Math.max(60, Math.floor(fs * maxW / tw));
    g.font = '700 ' + fs + 'px "Nunito", sans-serif';
  }
  g.fillStyle = PAL.tealDark;
  g.fillText(word, W / 2, H / 2 + 6);
  g.fillStyle = PAL.gold;
  g.font = '700 44px "Nunito", sans-serif';
  g.fillText('\u2605', W / 2, H - 74);
  return c;
}
function backCanvas() {
  var W = 512, H = 660;
  var texScale=window.__cahayaCards.mobile ? 0.5 : 1; var c = makeCanvas(W*texScale, H*texScale), g = c.getContext('2d');g.scale(texScale,texScale);
  g.save();
  g.shadowColor = 'rgba(23,51,60,.4)';
  g.shadowBlur = 24; g.shadowOffsetY = 10;
  g.fillStyle = PAL.maroon;
  roundRectPath(g, 12, 10, W - 24, H - 24, 52);
  g.fill();
  g.restore();
  g.lineWidth = 8; g.strokeStyle = 'rgba(243,200,97,0.9)';
  roundRectPath(g, 34, 32, W - 68, H - 64, 40);
  g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(243,200,97,0.5)';
  roundRectPath(g, 52, 50, W - 104, H - 100, 32);
  g.stroke();
  g.save();
  g.translate(W / 2, H / 2 - 20);
  g.fillStyle = PAL.gold;
  for (var s = 0; s < 2; s++) {
    g.save();
    g.rotate(s * Math.PI / 4);
    g.fillRect(-92, -92, 184, 184);
    g.restore();
  }
  g.fillStyle = PAL.creamSoft;
  g.beginPath(); g.arc(0, 0, 58, 0, Math.PI * 2); g.fill();
  g.fillStyle = PAL.maroon;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 86px "Amiri", serif';
  g.fillText('\u0628', 0, 6);
  g.restore();
  g.fillStyle = 'rgba(243,200,97,0.85)';
  var dots = [[64, 64], [W - 64, 64], [64, H - 64], [W - 64, H - 64]];
  for (var i = 0; i < dots.length; i++) {
    g.beginPath(); g.arc(dots[i][0], dots[i][1], 8, 0, Math.PI * 2); g.fill();
  }
  return c;
}

/* ---------- kartu 3D (punya ketebalan — bisa flip beneran) ---------- */
function cardTex(text, kind) {
  var key = text + '|' + kind;
  if (texCache[key]) return texCache[key];
  var c = kind === 'latin' ? latinCanvas(text, texGhost(text)) : glyphCanvas(text);
  var tex = canvasTex(c);
  texCache[key] = tex;
  return tex;
}
function texGhost(text) {
  var l = HIJAIYAH.filter(function (x) { return x.name === text.split(' ')[0]; })[0];
  return l ? l.ch : '';
}
var BACK_TEX = null;
function backTex() { if (!BACK_TEX) BACK_TEX = canvasTex(backCanvas()); return BACK_TEX; }
function makeCard3D(text, kind, size, opts) {
  opts = opts || {};
  var w = size * 0.78, h = size;
  var edge = new THREE.MeshBasicMaterial({ color: '#e6d6b8' });
  var front = new THREE.MeshBasicMaterial({ map: cardTex(text, kind || 'arab'), toneMapped: false });
  var back = new THREE.MeshBasicMaterial({ map: backTex(), toneMapped: false });
  var geo = new THREE.BoxGeometry(w, h, 0.13);
  var mesh = new THREE.Mesh(geo, [edge, edge, edge, edge, front, back]);
  var group = new THREE.Group();
  group.add(mesh);
  var card = {
    node: group, mesh: mesh, text: text, kind: kind || 'arab',
    _flipped: false, _baseY: 0, _glow: null
  };
  card.flip = function (toBack, dur, onDone) {
    card._flipped = toBack === undefined ? !card._flipped : toBack;
    var target = card._flipped ? Math.PI : 0;
    var from = group.rotation.y;
    var t = 0, d = dur || 0.4;
    TW.custom(d, function (dt) {
      t += dt;
      var k = clamp(t / d, 0, 1);
      group.rotation.y = lerp(from, target, easeOutBack(k));
      group.position.y = card._baseY + Math.sin(k * Math.PI) * 0.5;
      if (k >= 1) { group.rotation.y = target; group.position.y = card._baseY; if (onDone) onDone(); return true; }
      return false;
    });
    SFX.flip();
    return card;
  };
  card.pulse = function () {
    TW.to(mesh.scale, { x: 1.14, y: 1.14, z: 1.14 }, 0.12, easeOutCubic);
    TW.to(mesh.scale, { x: 1, y: 1, z: 1 }, 0.2, easeOutCubic, null, 0.12);
  };
  card.setGlow = function (colorHex, size2) {
    if (card._glow) { group.remove(card._glow); card._glow = null; }
    if (colorHex) {
      card._glow = makeGlow(colorHex, size2 || Math.max(w, h) * 1.7, 0.65);
      card._glow.position.z = -0.2;
      group.add(card._glow);
    }
    return card;
  };
  card.setBaseY = function (y) { card._baseY = y; group.position.y = y; };
  card.dispose = function () {
    geo.dispose(); edge.dispose(); front.dispose(); back.dispose();
    if (card._glow && card._glow.material) card._glow.material.dispose();
  };
  return card;
}

/* ---------- properti dunia voxel ---------- */
function makeTree(rnd) {
  rnd = rnd || Math.random;
  var boxes = [[0, 1.6, 0, 0.55, 3.2, 0.55, '#7a5230']];
  var leaf = pick([PAL.leaf, PAL.leaf2, '#67985a']);
  var s = 1.15 + rnd() * 0.5;
  boxes.push([0, 3.4 + s * 0.4, 0, 2.4 * s, 1.6 * s, 2.4 * s, leaf]);
  boxes.push([0.55, 4.2 + s * 0.5, 0.45, 1.3 * s, 0.9 * s, 1.3 * s, leaf]);
  if (rnd() > 0.55) boxes.push([-0.5, 4.6 + s * 0.3, -0.3, 0.9 * s, 0.8 * s, 0.9 * s, '#e8a0b0']);
  var t = voxelModel(boxes);
  t.scale.setScalar(0.62 + rnd() * 0.3);
  return t;
}
function makeBush() {
  return voxelModel([
    [0, 0.45, 0, 1.5, 0.9, 1.3, PAL.leaf2],
    [0.5, 0.7, 0.2, 0.9, 0.6, 0.8, PAL.leaf],
    [-0.4, 0.75, -0.2, 0.8, 0.6, 0.8, '#e8a0b0']
  ]);
}
function makeRock() {
  return voxelModel([
    [0, 0.4, 0, 1.2, 0.8, 1.0, '#9aa3a8'],
    [0.3, 0.85, 0.2, 0.7, 0.5, 0.6, '#b7bec2']
  ]);
}
function makeCloud(rnd) {
  rnd = rnd || Math.random;
  var g = new THREE.Group();
  var white = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  var n = 3 + Math.floor(rnd() * 3);
  for (var i = 0; i < n; i++) {
    var b = new THREE.Mesh(new THREE.BoxGeometry(2 + rnd() * 2.4, 1 + rnd() * 0.8, 1.4 + rnd()), white);
    b.position.set((rnd() - 0.5) * 4, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 2);
    g.add(b);
  }
  return g;
}
function makeBloomStem(petals) {
  var boxes = [
    [0, 0.7, 0, 0.2, 1.4, 0.2, '#4b8f50'],
    [0.4, 0.5, 0, 0.5, 0.14, 0.26, PAL.leaf2],
    [-0.38, 0.85, 0.1, 0.44, 0.14, 0.26, PAL.leaf]
  ];
  for (var i = 0; i < 6; i++) {
    var a = i * Math.PI / 3;
    boxes.push([Math.cos(a) * 0.62, 1.52, Math.sin(a) * 0.62, 0.55, 0.4, 0.55, petals[i % 2]]);
  }
  boxes.push([0, 1.6, 0, 0.5, 0.5, 0.5, PAL.gold]);
  return voxelModel(boxes);
}
function makeTorch() {
  var g = new THREE.Group();
  var pole = voxelModel([[0, 1.3, 0, 0.35, 2.6, 0.35, '#5a4238'], [0, 2.7, 0, 0.6, 0.3, 0.6, '#7a5230']]);
  g.add(pole);
  var flame = makeGlow('#ffb14e', 1.6, 0.85);
  flame.position.y = 3.1;
  g.add(flame);
  g.userData.flame = flame;
  return g;
}
function makeFlag() {
  return voxelModel([
    [0, 2.2, 0, 0.3, 4.4, 0.3, '#7a5230'],
    [1.1, 3.6, 0, 2.2, 1.4, 0.16, PAL.maroon],
    [1.1, 3.6, 0.1, 0.7, 0.7, 0.14, PAL.gold, true]
  ]);
}
function voxelTerrain(opts) {
  opts = opts || {};
  var cells = opts.cells || 22, cell = opts.cell || 1.4, seed = opts.seed || 7;
  var R = cells / 2;
  var boxes = [];
  for (var x = 0; x < cells; x++) {
    for (var z = 0; z < cells; z++) {
      var cx = (x - R + 0.5) * cell, cz = (z - R + 0.5) * cell;
      var dist = Math.sqrt(cx * cx + cz * cz) / (R * cell);
      if (dist > 1.02) continue;
      var h;
      if (dist < (opts.flatR || 0) / (R * cell)) {
        h = 1;
      } else {
        var n = fbm(x * 0.35, z * 0.35, seed);
        h = 1 + Math.round(n * (opts.hills || 1.4));
      }
      if (dist > 0.86) h -= Math.ceil((dist - 0.86) / 0.055);
      if (h < 1) h = 1;
      for (var y = 0; y < h; y++) {
        var top = y === h - 1;
        var c = top ? (hash2(x, z, seed + 9) > 0.5 ? '#7fb069' : '#74a862')
                    : (y === h - 2 ? '#8a6a44' : '#6e5335');
        boxes.push([cx, y + 0.5, cz, cell, 1, cell, c]);
      }
    }
  }
  return voxelModel(boxes);
}
/* tinggi permukaan terrain (untuk menaruh pohon/batu tepat di rumput) */
function terrainTop(x, z, opts) {
  opts = opts || {};
  var cells = opts.cells || 22, cell = opts.cell || 1.4, seed = opts.seed || 7;
  var R = cells / 2;
  var cx = x, cz = z;
  var dist = Math.sqrt(cx * cx + cz * cz) / (R * cell);
  var h;
  if (dist < (opts.flatR || 0) / (R * cell)) h = 1;
  else {
    var gx = Math.floor(x / cell + R), gz = Math.floor(z / cell + R);
    var n = fbm(gx * 0.35, gz * 0.35, seed);
    h = 1 + Math.round(n * (opts.hills || 1.4));
  }
  if (dist > 0.86) h -= Math.ceil((dist - 0.86) / 0.055);
  return Math.max(1, h);
}
/* taman lengkap: pulau rumput + pohon + semak + batu + awan. return {clouds} */
function makeGarden(scene, opts) {
  opts = opts || {};
  var seed = opts.seed || 7;
  var g = new THREE.Group();
  var terrain = voxelTerrain({ seed: seed, cells: opts.cells || 22, cell: opts.cell || 1.4,
    hills: opts.hills || 1.4, flatR: opts.flatR === undefined ? 7 : opts.flatR });
  g.add(terrain);
  var area = (opts.cells || 22) * (opts.cell || 1.4) / 2 - 1;
  var clouds = [];
  var rnd = mulberry32(seed * 31 + 7);
  var nT = opts.trees === undefined ? 6 : opts.trees;
  var zmax = opts.treeZmax === undefined ? 1 : opts.treeZmax;
  for (var i = 0; i < nT; i++) {
    var a = rnd() * Math.PI * 2, r = area * (0.62 + rnd() * 0.3);
    var x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (z / area > zmax) { i--; continue; }
    var t = makeTree(rnd);
    t.position.set(x, terrainTop(x, z, { seed: seed, cells: opts.cells || 22, cell: opts.cell || 1.4, hills: opts.hills || 1.4, flatR: opts.flatR }) - 0.15, z);
    t.rotation.y = rnd() * 6;
    g.add(t);
  }
  for (var b = 0; b < (opts.bushes === undefined ? 5 : opts.bushes); b++) {
    var a2 = rnd() * Math.PI * 2, r2 = area * (0.45 + rnd() * 0.42);
    var bx = Math.cos(a2) * r2, bz = Math.sin(a2) * r2;
    var bush = makeBush();
    bush.position.set(bx, terrainTop(bx, bz, { seed: seed, cells: opts.cells || 22, cell: opts.cell || 1.4, hills: opts.hills || 1.4, flatR: opts.flatR }) - 0.1, bz);
    g.add(bush);
  }
  for (var rk = 0; rk < (opts.rocks === undefined ? 3 : opts.rocks); rk++) {
    var a3 = rnd() * Math.PI * 2, r3 = area * (0.4 + rnd() * 0.45);
    var rx = Math.cos(a3) * r3, rz = Math.sin(a3) * r3;
    var rock = makeRock();
    rock.position.set(rx, terrainTop(rx, rz, { seed: seed, cells: opts.cells || 22, cell: opts.cell || 1.4, hills: opts.hills || 1.4, flatR: opts.flatR }), rz);
    g.add(rock);
  }
  for (var cl = 0; cl < (opts.clouds === undefined ? 4 : opts.clouds); cl++) {
    var cloud = makeCloud(rnd);
    cloud.position.set((rnd() - 0.5) * area * 2.4, 9 + rnd() * 5, (rnd() - 0.5) * area * 2.4);
    cloud.userData.spd = 0.15 + rnd() * 0.25;
    g.add(cloud);
    clouds.push(cloud);
  }
  scene.add(g);
  return { group: g, clouds: clouds, area: area };
}
function flatFloor(w, d, size, c1, c2) {
  var boxes = [];
  for (var x = 0; x < w; x++) {
    for (var z = 0; z < d; z++) {
      boxes.push([(x - w / 2 + 0.5) * size, -0.25, (z - d / 2 + 0.5) * size, size, 0.5, size,
        (x + z) % 2 ? c1 : c2]);
    }
  }
  return voxelModel(boxes);
}

/* ---------- FX: percikan, confetti, motes, guncangan ---------- */
var FX = (function () {
  var sparks = null, confetti = null, motes = [], shakeT = 0, shakeAmp = 0;
  var SPN = 300, CFN = 160;
  function pool(n, size, colors) {
    var geo = new THREE.BoxGeometry(size, size, size);
    var mat = new THREE.MeshBasicMaterial({ vertexColors: false });
    var im = new THREE.InstancedMesh(geo, mat, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.userData.vel = []; im.userData.life = new Float32Array(n); im.userData.rot = [];
    im.userData.colors = colors;
    var dummy = new THREE.Object3D();
    for (var i = 0; i < n; i++) {
      dummy.position.set(0, -999, 0); dummy.scale.setScalar(0.001); dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      im.userData.vel.push(new THREE.Vector3());
      im.userData.rot.push([0, 0, 0]);
    }
    im.frustumCulled = false;
    return im;
  }
  var dummy = new THREE.Object3D(), tmpC = new THREE.Color();
  function init(scene) {
    sparks = pool(SPN, 0.16, ['#f3c861', '#fffdf7', '#198576']);
    confetti = pool(CFN, 0.24, ['#941737', '#198576', '#f3c861', '#c14d38', '#70408f', '#fffdf7']);
    scene.add(sparks); scene.add(confetti);
  }
  function emit(im, idx, pos, colorHex, spread, up) {
    im.userData.life[idx] = 0.9 + Math.random() * 0.5;
    dummy.position.copy(pos);
    dummy.position.x += (Math.random() - 0.5) * 0.3;
    dummy.position.y += (Math.random() - 0.5) * 0.3;
    dummy.scale.setScalar(0.6 + Math.random() * 0.7);
    dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    dummy.updateMatrix();
    im.setMatrixAt(idx, dummy.matrix);
    im.userData.vel[idx].set(
      (Math.random() - 0.5) * spread,
      up + Math.random() * spread * 0.7,
      (Math.random() - 0.5) * spread
    );
    im.userData.rot[idx] = [(Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8];
    tmpC.set(colorHex || '#f3c861');
    im.setColorAt(idx, tmpC);
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  function nextIdx(im, n) { im._i = ((im._i || 0) + 1) % im.count; return im._i; }
  function burst(pos, colorHex, n, spread, up) {
    if (!sparks) return;
    for (var i = 0; i < (n || 16); i++) emit(sparks, nextIdx(sparks), pos, colorHex, spread || 5, up === undefined ? 3.5 : up);
  }
  function confettiBurst(pos, n) {
    if (!confetti) return;
    for (var i = 0; i < (n || 26); i++) emit(confetti, nextIdx(confetti), pos, null, 6, 5);
  }
  function updatePool(im, dt, grav, drag) {
    var d2 = new THREE.Object3D();
    for (var i = 0; i < im.count; i++) {
      var life = im.userData.life[i];
      if (life <= 0) continue;
      life -= dt;
      im.userData.life[i] = life;
      var v = im.userData.vel[i];
      v.y -= grav * dt;
      v.multiplyScalar(1 - drag * dt);
      im.getMatrixAt(i, d2.matrix);
      d2.matrix.decompose(d2.position, d2.quaternion, d2.scale);
      d2.position.addScaledVector(v, dt);
      d2.rotation.x += im.userData.rot[i][0] * dt;
      d2.rotation.y += im.userData.rot[i][1] * dt;
      d2.rotation.z += im.userData.rot[i][2] * dt;
      d2.scale.setScalar(Math.max(0.001, Math.min(1, life * 1.6)));
      d2.updateMatrix();
      im.setMatrixAt(i, d2.matrix);
      if (life <= 0) {
        d2.position.set(0, -999, 0); d2.scale.setScalar(0.001);
        d2.updateMatrix(); im.setMatrixAt(i, d2.matrix);
      }
    }
    im.instanceMatrix.needsUpdate = true;
  }
  function motesInit(scene, area, n) {
    for (var i = 0; i < (n || 26); i++) {
      var m = makeGlow('#ffe9a8', 0.5 + Math.random() * 0.5, 0.35);
      m.position.set((Math.random() - 0.5) * area * 2, 1 + Math.random() * 5, (Math.random() - 0.5) * area * 2);
      m.userData.ph = Math.random() * 6;
      m.userData.y0 = m.position.y;
      scene.add(m);
      motes.push(m);
    }
  }
  function shake(amp) { shakeAmp = Math.max(shakeAmp, amp || 0.25); shakeT = 0.4; }
  function update(dt, camera, t) {
    if (sparks) updatePool(sparks, dt, 8, 0.6);
    if (confetti) updatePool(confetti, dt, 3.2, 0.35);
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.position.y = m.userData.y0 + Math.sin(t * 0.8 + m.userData.ph) * 0.5;
      m.position.x += Math.sin(t * 0.5 + m.userData.ph) * 0.003;
    }
    if (shakeT > 0) {
      shakeT -= dt;
      var k = Math.max(0, shakeT / 0.4);
      camera.position.x += (Math.random() - 0.5) * shakeAmp * k;
      camera.position.y += (Math.random() - 0.5) * shakeAmp * k;
      if (shakeT <= 0) shakeAmp = 0;
    }
  }
  return { init: init, burst: burst, confetti: confettiBurst, motes: motesInit, shake: shake, update: update };
})();

/* ---------- tween ---------- */
var TW = (function () {
  var list = [];
  function get(obj, path) {
    var parts = path.split('.'), o = obj;
    for (var i = 0; i < parts.length; i++) o = o[parts[i]];
    return o;
  }
  function set(obj, path, v) {
    var parts = path.split('.'), o = obj;
    for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = v;
  }
  function to(target, props, dur, ease, onDone, delay) {
    var item = {
      target: target, props: props, dur: dur,
      ease: ease || easeOutCubic, onDone: onDone,
      delay: delay || 0, started: false, from: null, t: 0
    };
    list.push(item);
    return item;
  }
  function custom(dur, onUpdate) { var item = { custom: onUpdate, dur: dur, t: 0, started: true }; list.push(item); return item; }
  function delay(dur, fn) { var item = { delay: dur, dur: 0.0001, fn: fn, started: false }; list.push(item); return item; }
  function update(dt) {
    for (var i = list.length - 1; i >= 0; i--) {
      var it = list[i];
      if (it.delay > 0) { it.delay -= dt; if (it.delay > 0) continue; }
      if (!it.started) {
        it.started = true;
        if (it.fn) { list.splice(i, 1); it.fn(); continue; }
        if (!it.custom) {
          it.from = {};
          for (var p in it.props) it.from[p] = get(it.target, p);
        }
      }
      it.t += dt;
      var k = clamp(it.t / it.dur, 0, 1);
      if (it.custom) {
        if (it.custom(dt) === true) { list.splice(i, 1); if (it.onDone) it.onDone(); }
        continue;
      }
      var e = it.ease(k);
      for (var q in it.props) {
        var to = it.props[q];
        var base = it.from[q];
        var val = typeof to === 'string' && to.charAt(0) === '+' ? base + parseFloat(to.slice(1)) * e : lerp(base, to, e);
        set(it.target, q, val);
      }
      if (k >= 1) { list.splice(i, 1); if (it.onDone) it.onDone(); }
    }
  }
  function clear() { list.length = 0; }
  return { to: to, custom: custom, delay: delay, update: update, clear: clear };
})();

return {
  PAL: PAL, HIJAIYAH: HIJAIYAH, HARAKAT: HARAKAT, harakatList: harakatList, letterWith: letterWith,
  clamp: clamp, lerp: lerp, pick: pick, shuffle: shuffle, easeOutCubic: easeOutCubic,
  easeInOutSine: easeInOutSine, easeOutBack: easeOutBack, easeOutElastic: easeOutElastic,
  mulberry32: mulberry32, SFX: SFX, Store: Store, loadFonts: loadFonts,
  boot: boot, setSky: setSky, setFog: setFog, buildLights: buildLights,
  voxelModel: voxelModel, disposeGroup: disposeGroup, pivot: pivot,
  makeBlobShadow: makeBlobShadow, makeGlow: makeGlow, canvasTex: canvasTex,
  makeBri: makeBri, makeCard3D: makeCard3D, glyphCanvas: glyphCanvas, latinCanvas: latinCanvas,
  makeTree: makeTree, makeBush: makeBush, makeRock: makeRock, makeCloud: makeCloud,
  makeBloomStem: makeBloomStem, makeTorch: makeTorch, makeFlag: makeFlag,
  voxelTerrain: voxelTerrain, terrainTop: terrainTop, makeGarden: makeGarden, flatFloor: flatFloor,
  FX: FX, TW: TW, roundRectPath: roundRectPath, wakeAudio: ac, halfWidthAt: halfWidthAt
};
})();
