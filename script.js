/* Right Triangles & Pythagoras - script.js
   Needs three.js r128 (loaded in index.html). No backend, no build step. */
(function () {
  'use strict';

  /* ================= helpers ================= */
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  const COL = { a: '#3b95d9', b: '#e0a000', c: '#f2593f', ink: '#0e3b43', teal: '#16a394' };

  /* ================= stars ================= */
  const TOTAL_STARS = 8; // 3 simulations + 5 quiz questions
  const state = { w: [false, false, false], quiz: [] };

  function starCount() { return state.w.filter(Boolean).length + state.quiz.filter(Boolean).length; }
  function updateScore(animate) {
    $('starCount').textContent = starCount();
    document.querySelectorAll('.pill').forEach((p, i) => {
      p.classList.toggle('done', state.w[i]);
      p.querySelector('.dot').textContent = state.w[i] ? '✓' : String(i + 1);
    });
    if (animate) {
      const el = $('score');
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
  }

  /* ================= confetti ================= */
  const cf = $('confetti'), cctx = cf.getContext('2d');
  let parts = [], cfRunning = false;
  const CF = ['#0e3b43', '#f2593f', '#16a394', '#ffc233', '#3b95d9'];
  function burst(n, x, y) {
    x = x == null ? innerWidth / 2 : x; y = y == null ? innerHeight / 3 : y;
    cf.width = innerWidth; cf.height = innerHeight;
    for (let i = 0; i < (n || 70); i++) {
      parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 10 - 2, s: 6 + Math.random() * 6,
        c: CF[(Math.random() * CF.length) | 0], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, life: 80 + Math.random() * 50 });
    }
    if (!cfRunning) { cfRunning = true; requestAnimationFrame(cfTick); }
  }
  function cfTick() {
    cctx.clearRect(0, 0, cf.width, cf.height);
    parts.forEach(p => {
      p.vy += 0.28; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.life--;
      cctx.save(); cctx.translate(p.x, p.y); cctx.rotate(p.r);
      cctx.fillStyle = p.c; cctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); cctx.restore();
    });
    parts = parts.filter(p => p.life > 0 && p.y < cf.height + 20);
    if (parts.length) requestAnimationFrame(cfTick);
    else { cctx.clearRect(0, 0, cf.width, cf.height); cfRunning = false; }
  }

  /* ================= tabs + simulation pills ================= */
  function showTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    document.querySelectorAll('.tabpanel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
    window.scrollTo({ top: 0 });
  }
  function showSim(n) {
    document.querySelectorAll('.pill').forEach(p => p.setAttribute('aria-selected', String(p.dataset.sim === String(n))));
    document.querySelectorAll('.simpane').forEach(p => p.classList.toggle('active', p.id === 'sim' + n));
    window.scrollTo({ top: 0 });
  }
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => showTab(t.dataset.tab)));
  document.querySelectorAll('.pill').forEach(p => p.addEventListener('click', () => showSim(p.dataset.sim)));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.go)));
  document.querySelectorAll('[data-simgo]').forEach(b => b.addEventListener('click', () => showSim(b.dataset.simgo)));

  /* ================= three.js: helpers ================= */
  const views = [];
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  function texCanvas(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }
  const GRASS = texCanvas(256, 256, (x, w, h) => {
    x.fillStyle = '#84b860'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const g = 110 + Math.random() * 80 | 0;
      x.fillStyle = 'rgba(' + (g - 50) + ',' + g + ',' + (g - 70) + ',.35)';
      x.fillRect(Math.random() * w, Math.random() * h, 2, 5);
    }
  });
  GRASS.repeat.set(36, 36);

  const BRICK = texCanvas(128, 128, (x, w, h) => {
    x.fillStyle = '#e8dcc6'; x.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let col = -1; col < 4; col++) {
      const off = row % 2 ? 16 : 0, s = 150 + (Math.random() * 30 | 0);
      x.fillStyle = 'rgb(' + (s + 40) + ',' + (s - 60) + ',' + (s - 95) + ')';
      x.fillRect(col * 32 + off + 1, row * 16 + 1, 30, 14);
    }
  });

  function skyTexture() {
    const c = document.createElement('canvas'); c.width = 2; c.height = 256;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#5aaee6'); g.addColorStop(0.65, '#bfe3f5'); g.addColorStop(1, '#f4f9ee');
    x.fillStyle = g; x.fillRect(0, 0, 2, 256);
    return new THREE.CanvasTexture(c);
  }

  const mat = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0 }, o || {}));
  function mesh(geo, m, x, y, z) {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x || 0, y || 0, z || 0);
    o.castShadow = true; o.receiveShadow = true;
    return o;
  }
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  function cylBetween(p1, p2, r, m) {
    const dir = new THREE.Vector3().subVectors(p2, p1), len = dir.length();
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), m);
    c.position.copy(p1).addScaledVector(dir, 0.5);
    c.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.normalize());
    c.castShadow = true;
    return c;
  }
  function disposeObj(o) {
    o.traverse(n => {
      if (n.geometry) n.geometry.dispose();
      if (n.material) (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { if (m.map && m.map.__own) m.map.dispose(); m.dispose(); });
    });
  }
  function makeLabel(text, color, scale) {
    const c = document.createElement('canvas'); c.width = 340; c.height = 100;
    const x = c.getContext('2d'), r = 20, w = 336, h = 96, o = 2;
    x.beginPath(); x.moveTo(o + r, o); x.arcTo(o + w, o, o + w, o + h, r); x.arcTo(o + w, o + h, o, o + h, r);
    x.arcTo(o, o + h, o, o, r); x.arcTo(o, o, o + w, o, r); x.closePath();
    x.fillStyle = '#fff'; x.fill(); x.lineWidth = 7; x.strokeStyle = color; x.stroke();
    x.fillStyle = color; x.font = 'bold 46px "Trebuchet MS", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 170, 54);
    const tex = new THREE.CanvasTexture(c); tex.__own = true;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
    const k = scale || 1;
    s.scale.set(3 * k, 0.88 * k, 1); s.renderOrder = 10;
    return s;
  }

  /* --- scenery --- */
  function makeTree(x, z, s) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 1.8 * s, 8), mat(0x75553a), 0, 0.9 * s, 0));
    const leaf = [[0x3f8a55, 0, 2.6, 0, 1.5], [0x4c9d62, 0.5, 3.4, 0.2, 1.15], [0x5ab06e, -0.4, 4.0, -0.2, 0.9]];
    leaf.forEach(l => {
      const m = mesh(new THREE.IcosahedronGeometry(l[4] * s, 1), mat(l[0], { flatShading: true }), l[1] * s, l[2] * s, l[3] * s);
      g.add(m);
    });
    g.position.set(x, 0, z);
    return g;
  }
  function makeBush(x, z, s) {
    const g = new THREE.Group();
    [[0, 0], [0.7, 0.2], [-0.6, 0.3]].forEach(p => g.add(mesh(new THREE.IcosahedronGeometry(0.6 * s, 1), mat(0x4d9a5f, { flatShading: true }), p[0] * s, 0.4 * s, p[1] * s)));
    g.position.set(x, 0, z);
    return g;
  }
  function makeClouds() {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.93, fog: false });
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(2 + Math.random() * 2, 10, 8), m);
        s.position.set(k * 2.6 - 5 + Math.random(), Math.random() * 1.2, Math.random() * 2);
        s.scale.y = 0.6; c.add(s);
      }
      c.position.set(-90 + i * 36, 34 + Math.random() * 12, -50 - Math.random() * 25);
      g.add(c);
    }
    return g;
  }
  function makeGround() {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshStandardMaterial({ map: GRASS, roughness: 1 }));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true;
    return g;
  }
  function makePerson(shirt, armsUp) {
    const g = new THREE.Group();
    const skin = mat(0xf0c29a), pants = mat(0x2b3a55), sh = mat(shirt), helm = mat(0xffc233, { roughness: 0.4 });
    [-0.09, 0.09].forEach(z => g.add(mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 8), pants, 0, 0.25, z)));
    g.add(mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.55, 10), sh, 0, 0.78, 0));
    g.add(mesh(new THREE.SphereGeometry(0.15, 12, 10), skin, 0, 1.2, 0));
    g.add(mesh(new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), helm, 0, 1.24, 0));
    [-0.22, 0.22].forEach(z => {
      const arm = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), sh, 0, armsUp ? 1.25 : 0.78, z * (armsUp ? 0.7 : 1));
      g.add(arm);
    });
    return g;
  }
  function makeCat() {
    const g = new THREE.Group();
    const fur = mat(0xe08e3c), light = mat(0xf6d9b0), dark = mat(0x2b2824), white = mat(0xffffff);
    const body = mesh(new THREE.SphereGeometry(0.42, 18, 14), fur, 0, 0.38, 0); body.scale.set(1.3, 0.92, 0.9); g.add(body);
    g.add(mesh(new THREE.SphereGeometry(0.28, 18, 14), fur, 0.58, 0.7, 0));
    g.add(mesh(new THREE.SphereGeometry(0.14, 10, 8), light, 0.8, 0.62, 0));
    [0.14, -0.14].forEach(z => {
      g.add(mesh(new THREE.ConeGeometry(0.1, 0.24, 4), fur, 0.58, 1.0, z));
      g.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), white, 0.82, 0.76, z * 0.75));
      g.add(mesh(new THREE.SphereGeometry(0.035, 8, 8), dark, 0.88, 0.76, z * 0.75));
    });
    g.add(mesh(new THREE.SphereGeometry(0.035, 8, 8), dark, 0.93, 0.66, 0));
    const tail = mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.8, 8), fur, -0.62, 0.82, 0); tail.rotation.z = 0.5; g.add(tail);
    [0.2, -0.2].forEach(z => { g.add(mesh(new THREE.SphereGeometry(0.11, 8, 8), light, 0.35, 0.08, z)); g.add(mesh(new THREE.SphereGeometry(0.11, 8, 8), light, -0.3, 0.08, z)); });
    g.scale.setScalar(1.25);
    return g;
  }
  function makeTruck() {
    const g = new THREE.Group();
    const red = mat(0xd8402f, { roughness: 0.45 }), white = mat(0xffffff), dark = mat(0x222222), glass = mat(0x9fd3e6, { roughness: 0.2 });
    g.add(box(3.8, 1.4, 1.8, red, 0, 1.15, 0));
    g.add(box(1.4, 1.7, 1.8, red, 2.6, 1.3, 0));
    g.add(box(0.06, 0.7, 1.5, glass, 3.31, 1.6, 0));
    g.add(box(3.82, 0.2, 1.82, white, 0, 1.0, 0));
    g.add(box(3.4, 0.12, 0.6, mat(0xb0b6bb), 0, 1.95, 0));
    g.add(box(0.5, 0.18, 1.0, mat(0xffc233), 2.5, 2.25, 0));
    [[-1.2, 0.85], [-1.2, -0.85], [2.3, 0.85], [2.3, -0.85]].forEach(p => {
      const w = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 16), dark, p[0], 0.45, p[1]);
      w.rotation.x = Math.PI / 2; g.add(w);
    });
    return g;
  }
  function makeLadder(foot, tip, width, m) {
    const dir = new THREE.Vector3().subVectors(tip, foot), len = dir.length();
    const g = new THREE.Group();
    [-width / 2, width / 2].forEach(z => g.add(box(0.12, len, 0.1, m, 0, len / 2, z)));
    const rungs = Math.max(2, Math.floor(len / 0.5));
    for (let i = 1; i <= rungs; i++) g.add(box(0.08, 0.08, width, m, 0, (len / (rungs + 1)) * i, 0));
    g.position.copy(foot);
    g.quaternion.setFromUnitVectors(V3(0, 1, 0), dir.normalize());
    return g;
  }

  /* --- view factory --- */
  function createView(canvas, o) {
    const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = skyTexture();
    scene.fog = new THREE.Fog(0xdcecf2, o.fogNear || 50, o.fogFar || 150);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    const target = new THREE.Vector3();

    scene.add(new THREE.HemisphereLight(0xffffff, 0xa9b98a, 0.8));
    const sun = new THREE.DirectionalLight(0xfff0d0, 0.85);
    sun.position.set(14, 26, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const S = o.shadow || 24, sc = sun.shadow.camera;
    sc.left = -S; sc.right = S; sc.top = S; sc.bottom = -S; sc.near = 1; sc.far = 100;
    sun.shadow.bias = -0.0005;
    sun.target.position.set(o.center ? o.center[0] : 0, 0, 0);
    sun.position.x += sun.target.position.x;
    scene.add(sun, sun.target);

    scene.add(makeGround());
    const clouds = makeClouds(); scene.add(clouds);

    const v = { renderer: renderer, scene: scene, camera: camera, target: target, clouds: clouds,
      theta: o.theta, phi: o.phi, radius: o.radius, visible: false, tick: null, w: 0, h: 0 };

    v.updateCamera = function () {
      v.phi = clamp(v.phi, 0.15, 1.5);
      v.radius = clamp(v.radius, 6, 90);
      camera.position.set(
        target.x + v.radius * Math.sin(v.phi) * Math.sin(v.theta),
        Math.max(0.8, target.y + v.radius * Math.cos(v.phi)),
        target.z + v.radius * Math.sin(v.phi) * Math.cos(v.theta));
      camera.lookAt(target);
    };
    v.resize = function () {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      if (w !== v.w || h !== v.h) {
        v.w = w; v.h = h; renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
      }
    };

    const ptrs = new Map(); let pinch = 0;
    const pd = () => { const a = Array.from(ptrs.values()); return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; };
    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) pinch = pd();
    });
    canvas.addEventListener('pointermove', e => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      if (ptrs.size === 1) { v.theta -= (e.clientX - p.x) * 0.008; v.phi -= (e.clientY - p.y) * 0.008; }
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2) { const d = pd(); v.radius *= pinch / d; pinch = d; }
      v.updateCamera();
    });
    const end = e => ptrs.delete(e.pointerId);
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', e => { e.preventDefault(); v.radius *= 1 + e.deltaY * 0.001; v.updateCamera(); }, { passive: false });

    if ('IntersectionObserver' in window) new IntersectionObserver(en => { v.visible = en[0].isIntersecting; }).observe(canvas);
    else v.visible = true;

    v.updateCamera();
    views.push(v);
    return v;
  }

  function loop(t) {
    requestAnimationFrame(loop);
    views.forEach(v => {
      if (!v.visible) return;
      v.resize();
      v.clouds.children.forEach(c => { c.position.x += 0.012; if (c.position.x > 100) c.position.x = -100; });
      if (v.tick) v.tick(t / 1000);
      v.renderer.render(v.scene, v.camera);
    });
  }

  /* ================= 2D diagram: squares on the sides ================= */
  function setupCanvas(cv, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    return ctx;
  }
  /* a = vertical leg, b = horizontal leg, right angle at the bottom left. labels = [a2, b2, c2] */
  function drawSquares(cv, a, b, labels) {
    const W = 420, H = 360, m = 14;
    const ctx = setupCanvas(cv, W, H);
    const s = Math.min((W - 2 * m) / (2 * a + b), (H - 2 * m) / (a + 2 * b));
    const ox = m + a * s + ((W - 2 * m) - (2 * a + b) * s) / 2;
    const oy = m + (a + b) * s + ((H - 2 * m) - (a + 2 * b) * s) / 2;
    const P = (x, y) => [ox + x * s, oy - y * s];
    const poly = (pts, fill, stroke) => {
      ctx.beginPath();
      pts.forEach((p, i) => { const q = P(p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = stroke; ctx.stroke();
    };
    poly([[0, 0], [0, a], [-a, a], [-a, 0]], 'rgba(59,149,217,.3)', COL.a);
    poly([[0, 0], [b, 0], [b, -b], [0, -b]], 'rgba(255,194,51,.4)', '#c68f00');
    poly([[0, a], [b, 0], [b + a, b], [a, a + b]], 'rgba(242,89,63,.28)', COL.c);
    poly([[0, 0], [0, a], [b, 0]], '#fff', COL.ink);
    const o = P(0, 0);
    ctx.strokeStyle = COL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(o[0] + 1, o[1] - 11, 10, 10);
    ctx.font = '800 15px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lab = (x, y, t, col) => { const q = P(x, y); ctx.fillStyle = col; ctx.fillText(t, q[0], q[1]); };
    lab(-a / 2, a / 2, labels[0], '#1f6aa5');
    lab(b / 2, -b / 2, labels[1], '#8a5f06');
    lab((a + b) / 2, (a + b) / 2, labels[2], '#c23d27');
  }

  /* ================= SIM 1: Cat Rescue (wall 8, pond 6, ladder 10) ================= */
  const A1 = 8, B1 = 6, C1 = 10;
  const v1 = createView($('cv1'), { theta: 0.95, phi: 1.22, radius: 30, shadow: 22, center: [3, 0], fogNear: 55, fogFar: 150 });
  v1.target.set(3, 4, 0); v1.updateCamera();
  let ladder1 = null, ghost1 = null, cat1 = null, water1 = null, bp1 = null;

  (function buildSim1() {
    const s = v1.scene;
    s.add(makeTree(-6, -6, 1.4), makeTree(-9, 3, 1.2), makeTree(12, -9, 1.5), makeTree(15, 8, 1.2));
    s.add(makeBush(-3, 4.5, 1.2), makeBush(9, 5.5, 1), makeBush(-4.5, -4, 1));
    const truck = makeTruck(); truck.position.set(B1 + 6.5, 0, -4.5); truck.rotation.y = -0.35; s.add(truck);

    const tex = BRICK.clone(); tex.needsUpdate = true; tex.repeat.set(2, A1 / 2); tex.__own = true;
    s.add(box(0.8, A1, 4.4, mat(0xffffff, { map: tex }), -0.4, A1 / 2, 0));
    s.add(box(1.05, 0.18, 4.7, mat(0xd0c4ac), -0.4, A1 + 0.09, 0));

    s.add(box(B1 + 0.5, 0.08, 3.9, mat(0xb9ab8c), B1 / 2 - 0.05, 0.04, 0));
    const wt = texCanvas(128, 128, (x, w, h) => {
      x.fillStyle = '#4b8fb3'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(255,255,255,' + (0.1 + Math.random() * 0.25) + ')'; x.lineWidth = 2; x.beginPath(); const y = Math.random() * h, xx = Math.random() * w; x.moveTo(xx, y); x.quadraticCurveTo(xx + 12, y - 5, xx + 26, y); x.stroke(); }
    });
    wt.repeat.set(B1 / 2, 1.5);
    water1 = mesh(new THREE.PlaneGeometry(B1, 3.4), new THREE.MeshStandardMaterial({ map: wt, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.95 }), B1 / 2 - 0.05, 0.1, 0);
    water1.rotation.x = -Math.PI / 2; water1.castShadow = false; s.add(water1);
    [-1, 1].forEach(k => s.add(mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.14, 8), mat(0x5aa05a), 1.2 + (k > 0 ? 2.3 : 0), 0.13, k * 0.7)));

    cat1 = makeCat(); cat1.position.set(-0.4, A1 + 0.18, 0); s.add(cat1);
    const meow = makeLabel('Meow! Help!', COL.c, 0.8); meow.position.set(-0.4, A1 + 2.6, 0); s.add(meow);

    ghost1 = makeLabel('Which ladder?', COL.c, 1); ghost1.position.set(B1 + 0.6, 3.2, 0); s.add(ghost1);

    bp1 = new THREE.Group();
    const z = 2.9, lm = c => new THREE.MeshBasicMaterial({ color: c }), cc = Math.hypot(A1, B1);
    const P0 = V3(0, 0.06, z), Pa = V3(0, A1, z), Pb = V3(B1, 0.06, z);
    bp1.add(cylBetween(P0, Pa, 0.07, lm(0x3b95d9)), cylBetween(P0, Pb, 0.07, lm(0xe0a000)), cylBetween(Pa, Pb, 0.07, lm(0xf2593f)));
    const la = makeLabel('a = 8 m', COL.a); la.position.set(-1.9, A1 / 2, z);
    const lb = makeLabel('b = 6 m', '#9a6a00'); lb.position.set(B1 / 2, 1.0, z);
    const lc = makeLabel('c = ?', COL.c); lc.position.set(B1 / 2 + A1 / cc * 1.7, A1 / 2 + B1 / cc * 1.7, z);
    bp1.add(la, lb, lc); s.add(bp1);
  })();

  let ladderLab1 = null;
  function setLadder1(L) {
    [ladder1, ladderLab1].forEach(o => { if (o) { v1.scene.remove(o); disposeObj(o); } });
    ladder1 = ladderLab1 = null;
    ghost1.visible = L == null;
    if (L == null) return;
    const foot = V3(B1, 0, 0), top = V3(0, A1, 0);
    const dir = top.clone().sub(foot).normalize();
    const tip = foot.clone().addScaledVector(dir, L);
    ladder1 = makeLadder(foot, tip, 0.8, mat(0xb07a3e));
    ladderLab1 = makeLabel('your ladder: ' + L + ' m', COL.ink, 0.8);
    ladderLab1.position.set(B1 + 2.2, Math.max(1.2, tip.y * 0.5), 0.9);
    v1.scene.add(ladder1, ladderLab1);
  }
  $('chk1').addEventListener('change', () => { bp1.visible = $('chk1').checked; });
  drawSquares($('dg1'), A1, B1, ['a² = 64', 'b² = 36', 'c² = ?']);
  v1.tick = t => {
    cat1.rotation.z = Math.sin(t * 3) * 0.04;
    water1.material.map.offset.x = t * 0.02; water1.material.map.offset.y = t * 0.01;
  };

  /* ================= SIM 2: Skate Park Ramp (8 m, 30deg, h = 4) ================= */
  const L2 = 8, ANG2 = 30, RAD2 = ANG2 * Math.PI / 180;
  const H2 = L2 * Math.sin(RAD2), BASE2 = L2 * Math.cos(RAD2);
  const v2 = createView($('cv2'), { theta: 0.6, phi: 1.2, radius: 19, shadow: 18, center: [4, 0], fogNear: 45, fogFar: 130 });
  v2.target.set(BASE2 / 2 + 0.5, H2 / 2, 0); v2.updateCamera();
  let rider2 = null, bp2 = null;

  (function buildSim2() {
    const s = v2.scene;
    s.background = skyTexture();
    s.add(makeTree(-7, -7, 1.3), makeTree(15, -9, 1.5), makeTree(17, 7, 1.2), makeTree(-8, 6, 1));
    s.add(makeBush(12, 6, 1.1), makeBush(-4, -6, 1));
    s.add(box(26, 0.12, 14, mat(0xc8c9c6, { roughness: 0.95 }), 6, 0.06, 0));
    s.add(box(26, 0.14, 0.18, mat(0xffc233), 6, 0.08, 5.2));
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(BASE2, 0); shape.lineTo(BASE2, H2); shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.8, bevelEnabled: false });
    geo.translate(0, 0.12, -1.4);
    const ramp = mesh(geo, mat(0xb9b4a8, { roughness: 0.9 })); s.add(ramp);
    s.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x5c564a })));
    s.add(box(2.6, H2, 2.8, mat(0xa9a498), BASE2 + 1.3, H2 / 2 + 0.12, 0));
    s.add(box(2.62, 0.14, 2.82, mat(0xffc233), BASE2 + 1.3, H2 + 0.19, 0));
    [-1.3, 1.3].forEach(z => [BASE2 + 0.3, BASE2 + 2.3].forEach(x => s.add(box(0.08, 0.9, 0.08, mat(0x333c40), x, H2 + 0.7, z))));
    [-1.3, 1.3].forEach(z => s.add(box(2.1, 0.07, 0.07, mat(0x333c40), BASE2 + 1.3, H2 + 1.1, z)));
    [[BASE2 + 5, 3], [BASE2 + 6, 2.2], [-3, 3.4]].forEach(p => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.ConeGeometry(0.28, 0.7, 12), mat(0xff7a1a), 0, 0.37, 0));
      g.add(box(0.7, 0.06, 0.7, mat(0xff7a1a), 0, 0.03, 0));
      g.position.set(p[0], 0.06, p[1]); s.add(g);
    });
    s.add(box(2.2, 0.12, 0.6, mat(0x8a5a35), -2.5, 0.65, -4), box(0.12, 0.6, 0.5, mat(0x333c40), -3.4, 0.35, -4), box(0.12, 0.6, 0.5, mat(0x333c40), -1.6, 0.35, -4));

    rider2 = new THREE.Group();
    rider2.add(box(1.0, 0.08, 0.3, mat(0xf2593f), 0, 0.16, 0));
    [[-0.35, 0.15], [-0.35, -0.15], [0.35, 0.15], [0.35, -0.15]].forEach(p => {
      const w = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10), mat(0xf4f4f4), p[0], 0.08, p[1]); w.rotation.x = Math.PI / 2; rider2.add(w);
    });
    const person = makePerson(0x16a394, false); person.position.y = 0.2; person.scale.setScalar(1.1); person.rotation.y = Math.PI / 2; rider2.add(person);
    s.add(rider2);

    bp2 = new THREE.Group();
    const z = 2.4, lm = c => new THREE.MeshBasicMaterial({ color: c });
    const F = V3(0, 0.15, z), C = V3(BASE2, 0.15, z), T = V3(BASE2, H2 + 0.12, z);
    bp2.add(cylBetween(F, C, 0.07, lm(0xe0a000)), cylBetween(C, T, 0.07, lm(0x3b95d9)), cylBetween(F, T, 0.07, lm(0xf2593f)));
    const nx = -Math.sin(RAD2), ny = Math.cos(RAD2);
    const lr = makeLabel('ramp 8 m', COL.c); lr.position.set(BASE2 / 2 + nx * 1.8, H2 / 2 + ny * 1.8 + 0.2, z);
    const lh = makeLabel('height = ?', COL.a); lh.position.set(BASE2 + 2.0, H2 / 2, z);
    const la = makeLabel('30°', COL.teal, 0.6); la.position.set(2.3, 0.75, z);
    bp2.add(lr, lh, la); s.add(bp2);
  })();

  v2.tick = t => {
    const k = (t * 0.16) % 1;
    const p = ease(k < 0.5 ? k * 2 : 2 - k * 2);
    const off = 0.02;
    rider2.position.set(p * BASE2 - Math.sin(RAD2) * off, p * H2 + 0.12 + Math.cos(RAD2) * off, 0);
    rider2.rotation.z = RAD2;
  };
  $('chk2').addEventListener('change', () => { bp2.visible = $('chk2').checked; });

  function draw2() {
    const mirror = $('hint2').checked;
    const W = 420, H = 300, ctx = setupCanvas($('dg2'), W, H);
    const s = Math.min((W - 150) / BASE2, (H - 90) / (2 * H2)), ox = 34, oy = H / 2;
    const P = (x, y) => [ox + x * s, oy - y * s];
    const path = pts => { ctx.beginPath(); pts.forEach((p, i) => { const q = P(p[0], p[1]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.closePath(); };

    ctx.setLineDash([5, 4]); ctx.strokeStyle = '#8aa'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(8, oy); ctx.lineTo(ox + BASE2 * s + 16, oy); ctx.stroke();
    if (mirror) {
      path([[0, 0], [BASE2, 0], [BASE2, -H2]]);
      ctx.fillStyle = 'rgba(22,163,148,.18)'; ctx.fill(); ctx.strokeStyle = COL.teal; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.setLineDash([]);
    path([[0, 0], [BASE2, 0], [BASE2, H2]]);
    ctx.fillStyle = 'rgba(59,149,217,.18)'; ctx.fill(); ctx.strokeStyle = COL.ink; ctx.lineWidth = 3; ctx.stroke();
    if (mirror) { ctx.strokeStyle = COL.c; ctx.lineWidth = 4; path([[0, 0], [BASE2, H2], [BASE2, -H2]]); ctx.stroke(); }

    const c = P(BASE2, 0); ctx.strokeStyle = COL.ink; ctx.lineWidth = 1.5; ctx.strokeRect(c[0] - 11, c[1] - 11, 10, 10);
    const f = P(0, 0); ctx.strokeStyle = COL.teal; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(f[0], f[1], 32, -RAD2, 0); ctx.stroke();

    ctx.font = '800 14px "Trebuchet MS", sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillStyle = COL.teal; ctx.textAlign = 'left'; ctx.fillText('30°', f[0] + 38, f[1] - 9);
    const mid = P(BASE2 / 2, H2 / 2);
    ctx.fillStyle = COL.c; ctx.textAlign = 'right'; ctx.fillText('8 m', mid[0] - 8, mid[1] - 10);
    const up = P(BASE2, H2 / 2);
    ctx.fillStyle = COL.a; ctx.textAlign = 'left'; ctx.fillText('h = ?', up[0] + 10, up[1]);
    if (mirror) {
      const dn = P(BASE2, -H2 / 2);
      ctx.fillStyle = COL.teal; ctx.fillText('h = ?', dn[0] + 10, dn[1]);
      const lw = P(BASE2 / 2, -H2 / 2); ctx.fillStyle = COL.c; ctx.textAlign = 'right'; ctx.fillText('8 m', lw[0] - 8, lw[1] + 10);
      ctx.textAlign = 'center'; ctx.fillText('all three sides are equal', ox + BASE2 * s / 2 + 20, 16);
    }
    $('cap2').textContent = mirror
      ? 'Two triangles make an equilateral triangle. All three sides are equal. How does h compare with the long vertical side?'
      : 'Stuck? Tick the hint box above.';
  }
  $('hint2').addEventListener('change', draw2);

  /* ================= SIM 3: Forest Zip Line (cable 25, ground 20, tower 15) ================= */
  const H3 = 15, B3 = 20;
  const v3 = createView($('cv3'), { theta: 0.55, phi: 1.28, radius: 48, shadow: 32, center: [9, 0], fogNear: 80, fogFar: 200 });
  v3.target.set(9, 6.5, 0); v3.updateCamera();
  let rider3 = null, bp3 = null;
  const TOP3 = V3(0, H3, 0), END3 = V3(B3, 0.1, 0);

  (function buildSim3() {
    const s = v3.scene;
    [[-10, -12, 1.8], [-12, 8, 1.6], [6, -14, 1.7], [14, -11, 1.5], [24, -7, 1.9], [26, 9, 1.7], [10, 12, 1.5], [-6, 14, 1.6], [32, 0, 1.6]].forEach(p => s.add(makeTree(p[0], p[1], p[2])));
    [[3, 6, 1.4], [16, 5, 1.1], [-5, -5, 1.2], [20, -5, 1]].forEach(p => s.add(makeBush(p[0], p[1], p[2])));
    const wood = mat(0x9a6b3f), dark = mat(0x6b4a2b);
    const tw = new THREE.Group();
    [-2.9, -0.1].forEach(x => [-1.4, 1.4].forEach(z => tw.add(box(0.28, H3, 0.28, wood, x, H3 / 2, z))));
    [0.05, 5, 10].forEach(y => {
      [-1.4, 1.4].forEach(z => tw.add(box(2.9, 0.18, 0.18, dark, -1.5, y + 0.2, z)));
      [-2.9, -0.1].forEach(x => tw.add(box(0.18, 0.18, 2.9, dark, x, y + 0.2, 0)));
    });
    [[0.2, 5.2], [5.2, 10.2], [10.2, 14.8]].forEach((l, i) => {
      const a = i % 2 ? [-0.1, -2.9] : [-2.9, -0.1];
      [-1.4, 1.4].forEach(z => tw.add(cylBetween(V3(a[0], l[0], z), V3(a[1], l[1], z), 0.06, dark)));
    });
    tw.add(box(3.5, 0.3, 3.5, wood, -1.5, H3 - 0.15, 0));
    [[-3.25, 0], [0.25, 0]].forEach(p => tw.add(box(0.1, 0.9, 3.5, dark, p[0], H3 + 0.45, p[1])));
    [-1.7, 1.7].forEach(z => tw.add(box(3.5, 0.9, 0.1, dark, -1.5, H3 + 0.45, z)));
    [-3.1, 0.1].forEach(x => [-1.5, 1.5].forEach(z => tw.add(box(0.12, 2.6, 0.12, dark, x, H3 + 1.6, z))));
    const roof = mesh(new THREE.ConeGeometry(3.2, 1.7, 4), mat(0xd8402f), -1.5, H3 + 3.45, 0); roof.rotation.y = Math.PI / 4; tw.add(roof);
    for (let y = 0.6; y < H3 - 0.5; y += 0.6) tw.add(box(0.06, 0.06, 1.3, dark, -3.05, y, 0));
    s.add(tw);

    s.add(cylBetween(TOP3, END3, 0.05, mat(0x4a5258, { roughness: 0.4, metalness: 0.6 })));
    s.add(box(0.5, 1.6, 0.5, wood, B3 + 0.55, 0.8, 0), box(0.9, 0.3, 0.6, mat(0xc9b27c), B3 + 1.6, 0.15, 0.8), box(0.9, 0.3, 0.6, mat(0xb89f68), B3 + 1.6, 0.15, -0.5));
    s.add(mesh(new THREE.SphereGeometry(0.18, 10, 8), mat(0x4a5258), B3, 0.18, 0));

    rider3 = new THREE.Group();
    rider3.add(box(0.5, 0.18, 0.3, mat(0xd8402f), 0, 0, 0));
    rider3.add(box(0.04, 0.8, 0.04, mat(0x333333), 0, -0.4, 0.12), box(0.04, 0.8, 0.04, mat(0x333333), 0, -0.4, -0.12));
    const per = makePerson(0xf2593f, true); per.position.y = -1.55; per.scale.setScalar(1.15); per.rotation.y = Math.PI / 2; rider3.add(per);
    s.add(rider3);

    bp3 = new THREE.Group();
    const z = 3.6, lm = c => new THREE.MeshBasicMaterial({ color: c });
    const P0 = V3(0, 0.08, z), Pa = V3(0, H3, z), Pb = V3(B3, 0.08, z);
    bp3.add(cylBetween(P0, Pa, 0.1, lm(0x3b95d9)), cylBetween(P0, Pb, 0.1, lm(0xe0a000)), cylBetween(Pa, Pb, 0.1, lm(0xf2593f)));
    const la = makeLabel('height = ?', COL.a, 1.7); la.position.set(-5.5, H3 / 2, z);
    const lb = makeLabel('ground = 20 m', '#9a6a00', 1.7); lb.position.set(B3 / 2, 1.6, z);
    const lc = makeLabel('cable = 25 m', COL.c, 1.7); lc.position.set(B3 / 2 + 5, H3 / 2 + 4, z);
    bp3.add(la, lb, lc); s.add(bp3);
  })();

  v3.tick = t => {
    const k = (t % 9) / 9;
    const p = k < 0.8 ? ease(k / 0.8) * 0.9 : 0.9;
    const pos = TOP3.clone().lerp(END3, p);
    rider3.position.set(pos.x, pos.y - 0.1, 0);
    rider3.rotation.z = -Math.atan2(H3, B3) * 0.15;
  };
  $('chk3').addEventListener('change', () => { bp3.visible = $('chk3').checked; });
  drawSquares($('dg3'), H3, B3, ['a² = ?', 'b² = 400', 'c² = 625']);

  /* ================= WHAT WOULD YOU DO ================= */
  const WWYD = [
    { q: 'The cat is on an 8 m wall. The pond is 6 m wide. Which ladder do you bring?',
      options: [
        { text: '6 m ladder', len: 6, ok: false, msg: 'A 6 m ladder is shorter than the wall (8 m). The ladder is the slanted side of a right triangle, so it must be longer than both the wall and the pond. Look at the 3D scene: it falls short.' },
        { text: '8 m ladder', len: 8, ok: false, msg: '8 m is only the height of the wall. But the ladder leans out over the 6 m pond, so it has to be longer than 8 m. Its top stops far below the cat.' },
        { text: '10 m ladder', len: 10, ok: true, msg: 'The wall (8 m) and the pond (6 m) make a right angle, so the ladder is the hypotenuse. 8² + 6² = 64 + 36 = 100, and √100 = 10. The 10 m ladder reaches the cat exactly.' },
        { text: '14 m ladder', len: 14, ok: false, msg: '14 comes from 8 + 6. But the ladder goes straight along the slanted side, which is shorter than going up and then across. It sticks out above the wall. Add the squares, not the sides.' }
      ] },
    { q: 'The ramp is 8 m long and goes up at 30°. How high is the top of the ramp?',
      options: [
        { text: '8 m', ok: false, msg: '8 m is the length of the ramp itself, which is the hypotenuse. The height is a leg, and a leg is always shorter than the hypotenuse. A ramp 8 m high would be a wall!' },
        { text: '4 m', ok: true, msg: 'In a 30°-60°-90° triangle the side across from 30° is half of the hypotenuse. 8 ÷ 2 = 4 m. Two such triangles make an equilateral triangle, and that is why the rule works.' },
        { text: '16 m', ok: false, msg: '16 m is double the ramp (8 × 2). The rule says half, not double. A leg can never be longer than the hypotenuse.' },
        { text: '2 m', ok: false, msg: '2 m is a quarter of 8, so you halved twice. The rule needs only one halving: 8 ÷ 2 = 4 m.' }
      ] },
    { q: 'The cable is 25 m long and lands 20 m from the tower. How tall is the platform?',
      options: [
        { text: '5 m', ok: false, msg: '5 comes from 25 − 20. But you cannot subtract the sides. For a missing leg you subtract the squares: 25² − 20².' },
        { text: '15 m', ok: true, msg: 'The cable is the hypotenuse, so c² − b² = 625 − 400 = 225, and √225 = 15. The platform is 15 m high.' },
        { text: '45 m', ok: false, msg: '45 is 25 + 20. The cable is the longest side, so the tower must be shorter than 25 m. A leg is always shorter than the hypotenuse.' },
        { text: '10 m', ok: false, msg: 'Check it with squares: 10² + 20² = 100 + 400 = 500, but the cable squared is 625. They do not match, so 10 m is not right.' }
      ] }
  ];

  function renderWWYD(i) {
    const data = WWYD[i], box = $('wwyd' + (i + 1));
    box.innerHTML = '<h3>What would you do?</h3><p class="q">' + data.q + '</p><div class="opts"></div><div class="feedback" hidden></div>' +
      '<p class="tip">Tip: try every option and read each explanation.</p>';
    const opts = box.querySelector('.opts'), fb = box.querySelector('.feedback');
    data.options.forEach((o, k) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'opt';
      b.innerHTML = '<span class="letter">' + 'ABCD'[k] + '</span><span>' + o.text + '</span>';
      b.addEventListener('click', () => {
        b.classList.add(o.ok ? 'correct' : 'wrong');
        fb.hidden = false; fb.className = 'feedback ' + (o.ok ? 'ok' : 'bad');
        fb.innerHTML = '<strong>' + (o.ok ? 'Great choice! ' : 'Not this one. ') + '</strong>' + o.msg;
        if (i === 0) setLadder1(o.len);
        if (o.ok && !state.w[i]) { state.w[i] = true; updateScore(true); burst(60); }
      });
      opts.appendChild(b);
    });
  }


  /* ================= STEP-BY-STEP SOLUTIONS ================= */
  const SOLUTIONS = [
    { title: 'Solution: Cat Rescue', steps: [
      { t: 'Draw the picture', h: 'The wall (8 m) goes straight up and the ground (6 m) goes sideways. They make a <b>right angle</b>. The ladder is the slanted side, so it is the <b>hypotenuse</b> <span class="c">c</span>.' },
      { t: 'Write the rule', h: 'We know both legs and want the hypotenuse.', m: '<span class="a">a²</span> + <span class="b">b²</span> = <span class="c">c²</span>' },
      { t: 'Put in the numbers', h: 'a is the wall and b is the pond.', m: '<span class="a">8²</span> + <span class="b">6²</span> = <span class="c">c²</span>' },
      { t: 'Square and add', h: 'Look at the diagram: the <span class="c">c²</span> square now has its area.', m: '64 + 36 = 100, so c² = 100', show: function () { drawSquares($('dg1'), A1, B1, ['a² = 64', 'b² = 36', 'c² = 100']); } },
      { t: 'Find c', h: 'Which number times itself gives 100?', m: '10 × 10 = 100, so c = 10' },
      { t: 'Answer and check', h: 'The firefighters need a <b>10 m ladder</b>. Check: 10 m is longer than the wall (8 m) and longer than the pond (6 m). The answer makes sense. It is also much less than 8 + 6 = 14, because the ladder takes the shortcut.' }
    ] },
    { title: 'Solution: Skate Park Ramp', steps: [
      { t: 'Find the triangle', h: 'The ramp is the <b>hypotenuse</b> (8 m). The angle at the bottom is 30°. The height we want is the side <b>across from the 30° angle</b>.' },
      { t: 'Remember the 30° rule', h: 'In a right triangle with a 30° angle, the short leg is half of the hypotenuse.', m: 'short leg = hypotenuse ÷ 2' },
      { t: 'See why it works', h: 'Mirror the triangle (the hint box is now ticked). Two triangles make an equilateral triangle with all sides equal to 8 m. The height is only <b>half</b> of the long vertical side.', show: function () { $('hint2').checked = true; draw2(); } },
      { t: 'Calculate', h: 'Use the rule with the ramp length.', m: 'height = 8 ÷ 2 = 4' },
      { t: 'Answer and check', h: 'The top of the ramp is <b>4 m</b> high. Check: 4 m is shorter than the ramp (8 m), as a leg must be shorter than the hypotenuse.' }
    ] },
    { title: 'Solution: Forest Zip Line', steps: [
      { t: 'Draw the picture', h: 'The tower goes straight up, the ground goes sideways (20 m), and the cable is the slanted side. The cable (25 m) is the <b>hypotenuse</b>. We want a <b>leg</b>: the height.' },
      { t: 'Choose the rule', h: 'When you look for a leg, you <b>subtract</b> the squares.', m: '<span class="a">a²</span> = <span class="c">c²</span> − <span class="b">b²</span>' },
      { t: 'Put in the numbers', h: 'c is the cable and b is the ground.', m: '<span class="a">a²</span> = <span class="c">25²</span> − <span class="b">20²</span>' },
      { t: 'Square and subtract', h: 'Look at the diagram: the <span class="a">a²</span> square now has its area.', m: '625 − 400 = 225, so a² = 225', show: function () { drawSquares($('dg3'), H3, B3, ['a² = 225', 'b² = 400', 'c² = 625']); } },
      { t: 'Find a', h: 'Which number times itself gives 225?', m: '15 × 15 = 225, so a = 15' },
      { t: 'Answer and check', h: 'The platform is <b>15 m</b> high. Check with the theorem: 15² + 20² = 225 + 400 = 625, and 25² = 625. It matches! (This is a 3-4-5 triangle, made 5 times bigger: 15-20-25.)' }
    ] }
  ];

  function renderSolution(i) {
    const sol = SOLUTIONS[i], box = $('sol' + (i + 1));
    let shown = 0;
    box.innerHTML = '<h3>' + sol.title + '</h3><p class="sub">Go one step at a time. Press the button when you are ready for the next step.</p>' +
      '<div class="sol-steps"></div><div class="sol-row"><button class="btn" type="button"></button><span class="sol-count"></span></div>';
    const list = box.querySelector('.sol-steps'), btn = box.querySelector('.btn'), count = box.querySelector('.sol-count');
    function refresh() {
      const total = sol.steps.length;
      count.textContent = shown === 0 ? total + ' steps' : 'Step ' + shown + ' of ' + total;
      btn.textContent = shown === 0 ? 'Show the first step →' : shown < total ? 'Next step →' : 'Start the solution again';
      btn.className = 'btn' + (shown === total ? ' plain' : '');
    }
    btn.addEventListener('click', () => {
      if (shown === sol.steps.length) {
        shown = 0; list.innerHTML = '';
        if (i === 0) drawSquares($('dg1'), A1, B1, ['a² = 64', 'b² = 36', 'c² = ?']);
        if (i === 1) { $('hint2').checked = false; draw2(); }
        if (i === 2) drawSquares($('dg3'), H3, B3, ['a² = ?', 'b² = 400', 'c² = 625']);
        refresh(); return;
      }
      const st = sol.steps[shown++];
      const d = document.createElement('div');
      d.className = 'sol-step' + (shown === sol.steps.length ? ' last' : '');
      d.innerHTML = '<div class="num">' + (shown === sol.steps.length ? '✓' : shown) + '</div><div><h4>' + st.t + '</h4><p>' + st.h + '</p>' +
        (st.m ? '<span class="math">' + st.m + '</span>' : '') + '</div>';
      list.appendChild(d);
      if (st.show) st.show();
      refresh();
      d.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    refresh();
  }

  /* ================= LEARN TAB: unit squares + examples ================= */
  function renderUnitSquares() {
    const box = $('unitSquares'); box.innerHTML = '';
    [[3, 'a', 'a² = 9'], [4, 'b', 'b² = 16'], [5, 'c', 'c² = 25']].forEach((d, i) => {
      if (i) { const p = document.createElement('div'); p.className = 'plus'; p.textContent = i === 1 ? '+' : '='; box.appendChild(p); }
      const w = document.createElement('div'); w.className = 'sq ' + d[1];
      const g = document.createElement('div'); g.className = 'unit-grid'; g.style.gridTemplateColumns = 'repeat(' + d[0] + ', 15px)';
      for (let k = 0; k < d[0] * d[0]; k++) g.appendChild(document.createElement('i'));
      w.appendChild(g); w.appendChild(document.createTextNode(d[2])); box.appendChild(w);
    });
  }
  const EXAMPLES = [
    { kind: 'Find the hypotenuse', p: 'A right triangle has legs 5 cm and 12 cm. How long is the hypotenuse?',
      steps: ['Square each leg: 5² = 25 and 12² = 144.', 'Add them: 25 + 144 = 169.', 'Which number times itself is 169? 13 × 13 = 169.'], a: 'c = 13 cm' },
    { kind: 'Find a missing leg', p: 'The hypotenuse is 17 cm and one leg is 8 cm. How long is the other leg?',
      steps: ['Square the sides: 17² = 289 and 8² = 64.', 'Subtract: 289 − 64 = 225.', '15 × 15 = 225, so the leg is 15.'], a: 'The other leg is 15 cm.' },
    { kind: 'Real life: the shortcut', p: 'A field is 9 m wide and 12 m long. How long is the path across the corner?',
      steps: ['The path is the hypotenuse.', '9² + 12² = 81 + 144 = 225.', '15 × 15 = 225.'], a: '15 m. Walking around would be 9 + 12 = 21 m.' },
    { kind: '30° rule', p: 'A slide is 10 m long and rises at 30°. How high is the top?',
      steps: ['The 10 m slide is the hypotenuse.', 'The side across from 30° is half of it.', '10 ÷ 2 = 5.'], a: 'Height = 5 m.' }
  ];
  function renderExamples() {
    $('examples').innerHTML = EXAMPLES.map(e =>
      '<div class="example"><div class="kind">' + e.kind + '</div><p><b>' + e.p + '</b></p><ol>' +
      e.steps.map(s => '<li>' + s + '</li>').join('') + '</ol><p class="answer">' + e.a + '</p></div>').join('');
  }

  /* ================= REFLECTION ================= */
  $('copyRef').addEventListener('click', () => {
    const qs = Array.from(document.querySelectorAll('.reflect-list > div')).map((d, i) =>
      d.querySelector('label').textContent + '\n' + (d.querySelector('textarea').value.trim() || '(no answer)'));
    const text = qs.join('\n\n');
    const done = () => { $('copied').hidden = false; setTimeout(() => { $('copied').hidden = true; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
    else { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) {} document.body.removeChild(t); done(); }
  });

  /* ================= QUIZ (5 questions) ================= */
  const QUIZ = [
    { q: 'Which side of a right triangle is the hypotenuse?', o: ['The side across from the right angle', 'The shortest side', 'Any side that touches the right angle', 'The bottom side'], c: 0,
      why: 'The hypotenuse is across from the right angle, and it is the longest side.', trap: 'The sides that touch the right angle are the legs. They are shorter.' },
    { q: 'Which equation is the Pythagorean theorem?', o: ['a + b = c', 'a × b = c', 'a² + b² = c²', 'a² − b² = c²'], c: 2,
      why: 'The squares of the two legs add up to the square of the hypotenuse.', trap: 'The theorem uses squares, and the two legs are added.' },
    { q: 'A right triangle has legs 3 m and 4 m. How long is the hypotenuse?', o: ['7 m', '5 m', '6 m', '12 m'], c: 1,
      why: '3² + 4² = 9 + 16 = 25, and √25 = 5.', trap: '7 is 3 + 4. Never add the sides. Add the squares.' },
    { q: 'The hypotenuse is 5 m and one leg is 3 m. How long is the other leg?', o: ['2 m', '8 m', '4 m', '16 m'], c: 2,
      why: '5² − 3² = 25 − 9 = 16, and 4 × 4 = 16.', trap: '5 − 3 = 2 subtracts the sides. For a missing leg, subtract the squares.' },
    { q: 'A ramp is 12 m long and rises at 30°. How high is the top?', o: ['24 m', '12 m', '8 m', '6 m'], c: 3,
      why: 'The side across from 30° is half of the hypotenuse: 12 ÷ 2 = 6 m.', trap: 'A leg is never longer than the hypotenuse, so 12 m and 24 m are impossible. The rule says half.' }
  ];
  let qi = 0, answered = false;

  function renderQuiz() {
    const box = $('quizBox');
    if (qi >= QUIZ.length) { renderResult(box); return; }
    const q = QUIZ[qi]; answered = false;
    box.innerHTML = '<div class="qcount">Question ' + (qi + 1) + ' of ' + QUIZ.length + '</div>' +
      '<div class="progress"><div style="width:' + (qi / QUIZ.length * 100) + '%"></div></div>' +
      '<div class="qtext">' + q.q + '</div><div class="opts"></div><div class="qfeedback"></div><div class="next-row"></div>';
    const opts = box.querySelector('.opts');
    q.o.forEach((text, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'opt';
      b.innerHTML = '<span class="letter">' + 'ABCD'[i] + '</span><span>' + text + '</span>';
      b.addEventListener('click', () => pick(i));
      opts.appendChild(b);
    });
  }
  function pick(i) {
    if (answered) return; answered = true;
    const q = QUIZ[qi], box = $('quizBox'), ok = i === q.c;
    box.querySelectorAll('.opt').forEach((b, k) => {
      b.disabled = true;
      if (k === q.c) b.classList.add('correct'); else if (k === i) b.classList.add('wrong'); else b.classList.add('dim');
    });
    box.querySelector('.qfeedback').innerHTML = ok
      ? '<div class="feedback ok"><strong>Correct! +1 star. </strong>' + q.why + '</div>'
      : '<div class="feedback bad"><strong>Not quite. </strong>' + q.trap + '<br><b>Right answer: ' + q.o[q.c] + '.</b> ' + q.why + '</div>';
    state.quiz[qi] = ok;
    if (ok) { updateScore(true); burst(40); }
    const next = document.createElement('button');
    next.type = 'button'; next.className = 'btn coral';
    next.textContent = qi === QUIZ.length - 1 ? 'See my result' : 'Next question';
    next.addEventListener('click', () => { qi++; renderQuiz(); });
    box.querySelector('.next-row').appendChild(next);
  }
  function renderResult(box) {
    const right = state.quiz.filter(Boolean).length, total = starCount();
    const msg = right === 5 ? 'Perfect! You are a Pythagoras star.' : right >= 3 ? 'Good job! Read the rules once more and try again.' : 'A good start. Go back to the Learn tab and try again. You can do it!';
    box.innerHTML = '<div class="result"><div class="qcount">Quiz finished</div><div class="big-score">' + right + ' / ' + QUIZ.length + '</div>' +
      '<p><b>' + msg + '</b></p><p>Total stars: <b>★ ' + total + ' / ' + TOTAL_STARS + '</b></p><div class="next-row" style="justify-content:center"></div></div>';
    const row = box.querySelector('.next-row');
    const again = document.createElement('button'); again.type = 'button'; again.className = 'btn plain'; again.textContent = 'Try the quiz again';
    again.addEventListener('click', () => { state.quiz = []; qi = 0; updateScore(); renderQuiz(); });
    const learn = document.createElement('button'); learn.type = 'button'; learn.className = 'btn'; learn.textContent = 'Back to Learn';
    learn.addEventListener('click', () => showTab('learn'));
    row.appendChild(again); row.appendChild(learn);
    if (right >= 3) { burst(150, innerWidth * 0.3, innerHeight * 0.4); burst(150, innerWidth * 0.7, innerHeight * 0.4); }
  }

  /* ================= reset + start ================= */
  function resetAll() {
    state.w = [false, false, false]; state.quiz = []; qi = 0;
    setLadder1(null);
    $('chk1').checked = $('chk2').checked = $('chk3').checked = true;
    bp1.visible = bp2.visible = bp3.visible = true;
    $('hint2').checked = false; draw2();
    document.querySelectorAll('.reflect-list textarea').forEach(t => { t.value = ''; });
    [0, 1, 2].forEach(renderWWYD);
    drawSquares($('dg1'), A1, B1, ['a² = 64', 'b² = 36', 'c² = ?']);
    drawSquares($('dg3'), H3, B3, ['a² = ?', 'b² = 400', 'c² = 625']);
    [0, 1, 2].forEach(renderSolution);
    renderQuiz(); updateScore();
    showSim(1); showTab('learn');
  }
  $('resetAll').addEventListener('click', resetAll);

  renderUnitSquares(); renderExamples();
  [0, 1, 2].forEach(renderWWYD);
  [0, 1, 2].forEach(renderSolution);
  renderQuiz(); draw2(); updateScore();
  setLadder1(null);
  requestAnimationFrame(loop);
})();