/* Haiku: the board in 3D. It draws a state and plays back what happened; it never decides anything.
   Units: a space is 1 wide and 1.6 deep, the board runs from -6.1 to 6.1, the side facing you is +z. */
(function () {
'use strict';
const T = window.THREE, M = window.Models, E = window.Engine;

const H = 6.1, D = 1.6, IN = 4.5, LAND = 3.1, TOP = 0.12;
const INK = '#16302f';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const turned = (side, x, z) => { for (let i = 0; i < side; i++) [x, z] = [-z, x]; return [x, z]; };
const cellX = i => (i % 10 ? 5 - (i % 10) : H - 0.8);
const sideOf = i => Math.floor(i / 10);
const inOut = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const out = k => 1 - Math.pow(1 - k, 3);
const bounce = k => { const n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75; if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375; return n * (k -= 2.625 / d) * k + 0.984375; };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

window.makeScene = function (canvas, hooks) {
  if (!T || !M) return null;
  let gl;
  try { gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return null; }
  hooks = hooks || {};
  gl.outputEncoding = T.sRGBEncoding;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = (navigator.deviceMemory || 8) < 4 || gl.capabilities.maxTextureSize < 4096;

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(19, 1, 4, 140);
  const paint = new T.MeshLambertMaterial({ vertexColors: true });
  const glow = new T.MeshBasicMaterial({ vertexColors: true });
  const sheer = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false });

  const sky = new T.HemisphereLight(0xffffff, 0xffffff, 0.6), sun = new T.DirectionalLight(0xffffff, 0.6);
  sun.position.set(-7, 13, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 2, far: 34 });
  scene.add(sky, sun);

  const texture = (c, repeat) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; } return t; };
  const flat = (w, d, tex, x, y, z, opts) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshLambertMaterial(Object.assign({ map: tex }, opts)));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; return m;
  };

  /* ---------- lettering ---------- */

  const fit = (g, text, weight, size, face, max) => { do { g.font = weight + ' ' + size + 'px ' + face; if (g.measureText(text).width <= max) break; size *= 0.94; } while (size > 8); return size; };
  const word = (g, text, x, y, weight, size, color, max, face) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = /[\u0600-\u06ff]/.test(text) ? 'rtl' : 'ltr'; fit(g, text, weight, size, face || 'Cairo, sans-serif', max); g.fillStyle = color; g.fillText(text, x, y); };
  const money = k => 'LE ' + (k >= 1000 ? String(+(k / 1000).toFixed(2)) + 'M' : k + 'K');

  function curb(g, x, y, w, h, U, across) { // painted black and white, like every curb in the country
    const step = U / 8;
    for (let i = 0; i * step < (across ? h : w); i++) { g.fillStyle = i % 2 ? '#2b3134' : '#f7f6ef'; if (across) g.fillRect(x, y + i * step, w, Math.min(step, h - i * step)); else g.fillRect(x + i * step, y, Math.min(step, w - i * step), h); }
  }
  function asphalt(g, x, y, w, h) {
    g.fillStyle = '#50575c'; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,.035)'; for (let i = 0; i < w * h / 900; i++) g.fillRect(x + M.rnd() * w, y + M.rnd() * h, 3, 3);
  }

  function face(g, i, x, U) {
    const sp = E.SPACES[i], group = sp.g && E.GROUPS[sp.g], cx = x + U / 2;
    const special = { family: '#1fa37c', luck: '#f29a2e', tax: '#c23a4b' }[sp.t];
    g.fillStyle = '#fffefa'; g.fillRect(x, 0, U, 1.05 * U);
    if (sp.t === 'place') {
      g.fillStyle = group.color; g.fillRect(x + U * 0.025, U * 0.02, U * 0.95, U * 0.4);
      g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(x + U * 0.025, U * 0.02, U * 0.95, U * 0.03);
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + U * 0.025, U * 0.39, U * 0.95, U * 0.03);
    } else { g.fillStyle = special || '#dfe5e3'; g.fillRect(x + U * 0.025, U * 0.02, U * 0.95, U * 0.4); g.fillStyle = 'rgba(255,255,255,.14)'; for (let k = 0; k < 7; k++) g.fillRect(x + U * (0.05 + k * 0.133), U * 0.02, U * 0.05, U * 0.4); }
    word(g, sp.ar, cx, U * 0.59, 900, U * 0.255, INK, U * 0.92);
    word(g, sp.name, cx, U * 0.79, 700, U * 0.135, INK, U * 0.92);
    if (sp.price) word(g, money(sp.price), cx, U * 0.94, 700, U * 0.122, '#a8391f', U * 0.9);
    else if (sp.amt) word(g, 'Pay ' + money(sp.amt), cx, U * 0.94, 700, U * 0.122, '#a8391f', U * 0.9);
    else word(g, 'Take a card', cx, U * 0.94, 600, U * 0.115, '#5b6d6b', U * 0.9);
    g.fillStyle = '#c9d2cf'; g.fillRect(x - 1.5, 0, 3, U * 1.05);
  }

  function corner(g, i, x, U) {
    const s = 1.05 * U, mid = x + s / 2;
    asphalt(g, x, 0, 1.6 * U, 1.6 * U);
    curb(g, x, 1.05 * U, 1.1 * U, 0.05 * U, U); curb(g, x + 1.05 * U, 0, 0.05 * U, 1.05 * U, U, true);
    g.strokeStyle = '#f3efe2'; g.lineWidth = U * 0.022; g.setLineDash([U * 0.16, U * 0.12]);
    g.beginPath(); g.moveTo(x, 1.35 * U); g.lineTo(x + 1.17 * U, 1.35 * U); g.quadraticCurveTo(x + 1.35 * U, 1.35 * U, x + 1.35 * U, 1.17 * U); g.lineTo(x + 1.35 * U, 0); g.stroke(); g.setLineDash([]);
    if (i === 0) {
      g.fillStyle = '#ffc42e'; g.fillRect(x, 0, s, s); g.fillStyle = '#ffd35f'; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(mid, s); g.lineTo(x + s * (k * 0.2 - 0.05), 0); g.lineTo(x + s * (k * 0.2 + 0.05), 0); g.fill(); }
      word(g, 'يلا', mid, U * 0.5, 400, U * 0.6, '#b3261c', s * 0.9, 'Rakkas, Cairo, serif'); word(g, 'Yalla! Collect LE 4M', mid, U * 0.93, 900, U * 0.125, INK, s * 0.94);
    } else if (i === 10) {
      asphalt(g, x, 0, s, s); g.fillStyle = '#f3efe2'; for (const f of [0.34, 0.67]) for (let k = 0; k < 5; k++) g.fillRect(x + s * (0.04 + k * 0.2), s * f, s * 0.1, U * 0.016);
      word(g, 'الدائري', mid, U * 0.14, 900, U * 0.2, '#ffffff', s * 0.9); word(g, 'Ring Road', mid, U * 0.27, 700, U * 0.115, '#ffffff', s * 0.9);
      word(g, 'Just passing', x + 0.62 * U, 1.35 * U, 700, U * 0.12, '#ffffff', U);
    } else if (i === 20) {
      const t = s / 6; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { g.fillStyle = (a + b) % 2 ? '#e9f3ef' : '#2a8f93'; g.fillRect(x + a * t, b * t, t, t); g.fillStyle = (a + b) % 2 ? '#2a8f93' : '#e9f3ef'; g.beginPath(); g.moveTo(x + (a + 0.5) * t, (b + 0.25) * t); g.lineTo(x + (a + 0.75) * t, (b + 0.5) * t); g.lineTo(x + (a + 0.5) * t, (b + 0.75) * t); g.lineTo(x + (a + 0.25) * t, (b + 0.5) * t); g.fill(); }
      g.fillStyle = '#12595d'; g.fillRect(x, U * 0.7, s, U * 0.35); word(g, 'القهوة', mid, U * 0.82, 900, U * 0.21, '#ffd35f', s * 0.9); word(g, 'Ahwa. Sit, have tea', mid, U * 0.97, 700, U * 0.105, '#ffffff', s * 0.94);
    } else {
      g.fillStyle = '#e5533a'; g.fillRect(x, 0, s, s); g.fillStyle = '#f7f6ef'; for (let k = -1; k < 6; k += 2) { g.beginPath(); g.moveTo(x + Math.max(0, k) * s / 6, 0); g.lineTo(x + (k + 1) * s / 6, 0); g.lineTo(x + Math.max(0, k) * s / 6, s * 0.1); g.lineTo(x + Math.max(0, k - 1) * s / 6, s * 0.1); g.fill(); }
      word(g, 'المحور واقف', mid, U * 0.62, 900, U * 0.22, '#ffffff', s * 0.92); word(g, 'Mehwar jammed.', mid, U * 0.8, 700, U * 0.115, '#ffffff', s * 0.92); word(g, 'Go to the Ring Road', mid, U * 0.93, 700, U * 0.115, '#ffffff', s * 0.94);
    }
  }

  const strips = [];
  function letterBoard() {
    const U = (small ? 2048 : 4096) / 10.6;
    for (let side = 0; side < 4; side++) {
      const s = strips[side] || (strips[side] = {});
      s.c = s.c || mk(small ? 2048 : 4096, Math.round(1.6 * U));
      const g = s.c.getContext('2d'); M.reseed(50 + side);
      asphalt(g, 0, 1.1 * U, 9 * U, 0.5 * U); curb(g, 0, 1.05 * U, 9 * U, 0.05 * U, U);
      g.fillStyle = '#f3efe2'; for (let k = 0; k < 32; k++) g.fillRect(k * U * 0.2812 + U * 0.06, 1.339 * U, U * 0.16, U * 0.022);
      for (let k = 1; k < 10; k++) face(g, side * 10 + k, (9 - k) * U, U);
      corner(g, side * 10, 9 * U, U);
      if (!s.tex) {
        s.tex = texture(s.c);
        const m = flat(10.6, 1.6, s.tex, 0.8, 0.004, IN + 0.8), turn = new T.Group(); turn.add(m); turn.rotation.y = -side * Math.PI / 2; scene.add(turn);
      } else s.tex.needsUpdate = true;
    }
    wordmark(); wake(true);
  }

  let mark;
  function wordmark() { // the name, painted on the tiles on each side
    const c = mark ? mark.c : mk(1024, 300), g = c.getContext('2d'); g.clearRect(0, 0, 1024, 300);
    g.lineJoin = 'round'; g.textBaseline = 'alphabetic'; g.strokeStyle = '#0d5357'; g.lineWidth = 22;
    for (const [t, x, size, rtl] of [['هايكو', 262, 178, 1], ['Haiku', 762, 176, 0]]) { g.direction = rtl ? 'rtl' : 'ltr'; g.textAlign = 'center'; g.font = '400 ' + size + 'px Rakkas, Cairo, serif'; g.strokeText(t, x, 226); g.fillStyle = '#ffc93c'; g.fillText(t, x, 226); }
    if (mark) { mark.tex.needsUpdate = true; return; }
    mark = { c, tex: texture(c) };
    for (let side = 0; side < 4; side++) { const t = new T.Group(); t.add(flat(3.9, 1.1425, mark.tex, -2.2, 0.012, 3.78, { transparent: true })); t.rotation.y = -side * Math.PI / 2; scene.add(t); }
  }

  /* ---------- frame and tiles ---------- */

  function star(g, x, y, r, color, k) { g.fillStyle = color; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = i % 2 ? r * (k || 0.62) : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }
  function frame() { // a tawla box: walnut with inlaid bone and mother of pearl
    const c = mk(256, 128), g = c.getContext('2d');
    g.fillStyle = '#4a2716'; g.fillRect(0, 0, 256, 128); g.fillStyle = 'rgba(0,0,0,.13)'; for (let i = 0; i < 12; i++) g.fillRect(0, i * 11 + 3, 256, 3);
    for (const y of [13, 107]) { g.fillStyle = '#ecdcb8'; g.fillRect(0, y, 256, 8); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#1c7f86' : '#a9391f'; g.fillRect(i * 16 + 3, y + 1.5, 10, 5); } }
    for (const x of [64, 192]) { star(g, x, 64, 33, '#efe3c6'); star(g, x, 64, 22, '#7b3d1e'); star(g, x, 64, 14, '#f8f4ea'); }
    for (const x of [0, 128, 256]) { g.fillStyle = '#efe3c6'; g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 20, 64); g.lineTo(x, 88); g.lineTo(x - 20, 64); g.fill(); g.fillStyle = '#1c7f86'; g.beginPath(); g.moveTo(x, 50); g.lineTo(x + 11, 64); g.lineTo(x, 78); g.lineTo(x - 11, 64); g.fill(); }
    const tex = texture(c, true); tex.repeat.set(11, 1);
    const b = new M.Bag(), len = 2 * H + 1.2;
    b.box(2 * H, 0.3, 2 * H, '#3b2013', 0, -0.302, 0);
    for (let s = 0; s < 4; s++) { const [x, z] = turned(s, 0, H + 0.3); b.soft(s % 2 ? 0.6 : len, 0.42, s % 2 ? len : 0.6, 0.05, '#4a2716', x, -0.302, z); }
    scene.add(b.mesh(paint));
    for (let s = 0; s < 4; s++) { const t = new T.Group(); t.add(flat(2 * H - 0.1, 0.46, tex, 0, 0.1205, H + 0.3)); t.rotation.y = -s * Math.PI / 2; scene.add(t); }
    const k = new M.Bag(); for (const [x, z] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { k.cyl(0.21, 0.21, 0.012, '#ecdcb8', x * (H + 0.3), 0.115, z * (H + 0.3), 8); k.cyl(0.15, 0.15, 0.014, '#1c7f86', x * (H + 0.3), 0.117, z * (H + 0.3), 8); k.cyl(0.08, 0.08, 0.016, '#f8f4ea', x * (H + 0.3), 0.119, z * (H + 0.3), 8); }
    scene.add(k.mesh(paint));
    // cement tiles, like the hallway of an old flat
    const f = mk(256, 256), q = f.getContext('2d'); q.fillStyle = '#1e858b'; q.fillRect(0, 0, 256, 256);
    q.fillStyle = '#2b9398'; for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]]) { q.beginPath(); q.arc(x, y, 92, 0, 7); q.fill(); }
    q.fillStyle = '#1e858b'; for (const [x, y] of [[0, 0], [256, 0], [0, 256], [256, 256]]) { q.beginPath(); q.arc(x, y, 62, 0, 7); q.fill(); }
    star(q, 128, 128, 74, '#2b9398', 0.6); star(q, 128, 128, 40, '#1a777d', 0.7); q.strokeStyle = 'rgba(6,60,64,.35)'; q.lineWidth = 3; q.strokeRect(0, 0, 256, 256);
    const floor = texture(f, true); floor.repeat.set(12, 12); scene.add(flat(9, 9, floor, 0, 0.002, 0));
    const shade = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: 0.26 })); shade.rotation.x = -Math.PI / 2; shade.position.y = -0.31; shade.receiveShadow = true; scene.add(shade);
  }

  /* ---------- the country ---------- */

  const NILE = [[0.12, 3.2], [0.42, 2.5], [-0.22, 1.85], [0.36, 1.2], [-0.02, 0.6], [0.05, -0.05], [0.05, -0.85]];
  const nileAt = z => { for (let i = 0; i < NILE.length - 1; i++) { const [x1, z1] = NILE[i], [x2, z2] = NILE[i + 1]; if (z <= z1 && z >= z2) { const k = inOut((z1 - z) / (z1 - z2)); return x1 + (x2 - x1) * k; } } return 0.05; };
  const coast = x => -2.02 + Math.sin(x * 2.1 + 0.6) * 0.07 - 0.36 * Math.exp(-Math.pow((x - 0.1) / 0.85, 2));

  function map() {
    const S = small ? 1024 : 1536, c = mk(S, S), g = c.getContext('2d'); M.reseed(5);
    g.scale(S / 6.2, S / 6.2); g.translate(3.1, 3.1);
    const poly = (pts, color) => { g.fillStyle = color; g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.fill(); };
    const line = (pts, w, color, dash) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = dash ? 'butt' : 'round'; g.lineJoin = 'round'; g.setLineDash(dash || []); g.beginPath(); pts.forEach(p => g.lineTo(p[0], p[1])); g.stroke(); g.setLineDash([]); };
    const nile = []; for (let z = 3.2; z >= -0.85; z -= 0.05) nile.push([nileAt(z), z]);
    const west = [[0.05, -0.85], [-0.12, -1.15], [-0.4, -1.55], [-0.62, -2.0], [-0.78, -2.6]], east = [[0.05, -0.85], [0.22, -1.1], [0.5, -1.5], [0.68, -1.95], [0.95, -2.6]];
    g.fillStyle = '#efcd94'; g.fillRect(-3.1, -3.1, 6.2, 6.2);
    for (let i = 0; i < 90; i++) { g.fillStyle = M.rnd() < 0.5 ? 'rgba(214,166,98,.22)' : 'rgba(255,231,184,.35)'; g.beginPath(); g.ellipse(-3 + M.rnd() * 6, -1.8 + M.rnd() * 4.8, 0.12 + M.rnd() * 0.4, 0.04 + M.rnd() * 0.1, -0.35, 0, 7); g.fill(); }
    // green: delta and valley
    const delta = [[0.05, -0.7]]; for (let x = 1.45; x >= -1.4; x -= 0.05) delta.push([x, coast(x) + 0.02]);
    g.save(); g.beginPath(); delta.forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.clip();
    g.fillStyle = '#86bd5b'; g.fillRect(-3, -3, 6, 6);
    for (let i = 0; i < 150; i++) { g.fillStyle = M.pick(['#79b14f', '#94c767', '#a6d079', '#6fa649', '#8cc060']); g.save(); g.translate(-1.4 + M.rnd() * 2.9, -2.5 + M.rnd() * 1.9); g.rotate(-0.3 + M.rnd() * 0.6); g.fillRect(0, 0, 0.12 + M.rnd() * 0.18, 0.07 + M.rnd() * 0.12); g.restore(); }
    g.restore();
    line(nile.filter(p => p[1] > 0.8), 0.66, '#8fc463'); line(nile.filter(p => p[1] > 0.8), 0.5, '#7bb452');
    // the river
    line(nile, 0.23, '#a6d8e2'); line(west, 0.17, '#a6d8e2'); line(east, 0.17, '#a6d8e2');
    g.fillStyle = '#a6d8e2'; g.beginPath(); g.ellipse(0.045, -0.02, 0.25, 0.44, 0, 0, 7); g.fill();
    line(nile, 0.19, '#3f9cc4'); line(west, 0.13, '#3f9cc4'); line(east, 0.13, '#3f9cc4');
    // sea, canal, Red Sea
    const sea = [[-3.2, -3.2], [3.2, -3.2]]; for (let x = 3.2; x >= -3.2; x -= 0.05) sea.push([x, coast(x)]);
    poly(sea, '#3a9fc6'); line(sea.slice(2), 0.05, '#bfe7ea'); line(sea.slice(2).map(p => [p[0], p[1] - 0.09]), 0.03, '#69bfd6');
    for (let i = 0; i < 40; i++) line([[-3 + M.rnd() * 6, -3 + M.rnd() * 0.75]].flatMap(p => [p, [p[0] + 0.16, p[1]]]), 0.014, 'rgba(255,255,255,.35)');
    const shoreW = [[2.17, -0.55], [2.2, -0.2], [2.05, 0.35], [2.1, 0.9], [2.32, 1.5], [2.5, 2.2], [2.45, 3.2]], shoreE = [[3.2, 3.2], [3.2, 0.95], [3.02, 1.05], [2.9, 1.18], [2.72, 0.85], [2.48, 0.2], [2.3, -0.55]];
    poly(shoreW.concat(shoreE), '#2fb0bb'); line(shoreW, 0.05, '#c6efe6'); line(shoreE.slice(1), 0.05, '#c6efe6');
    for (let i = 0; i < 22; i++) { const x = 2.62 + M.rnd() * 0.5, z = 1.4 + M.rnd() * 1.6; line([[x, z], [x + 0.12, z]], 0.014, 'rgba(255,255,255,.4)'); }
    line([[2.2, coast(2.2) - 0.02], [2.23, -0.5]], 0.17, '#c9a566'); line([[2.2, coast(2.2) - 0.05], [2.23, -0.45]], 0.12, '#3a9fc6');
    // Cairo and its ring road
    g.save(); g.beginPath(); g.ellipse(0.05, 0.02, 1.28, 0.86, 0, 0, 7); g.fillStyle = '#d9cbb2'; g.fill(); g.restore();
    line(nile.filter(p => p[1] < 1.1 && p[1] > -0.86), 0.23, '#a6d8e2'); g.fillStyle = '#a6d8e2'; g.beginPath(); g.ellipse(0.045, -0.02, 0.27, 0.46, 0, 0, 7); g.fill();
    line(nile.filter(p => p[1] < 1.1), 0.19, '#3f9cc4'); g.fillStyle = '#3f9cc4'; g.beginPath(); g.ellipse(0.045, -0.02, 0.24, 0.42, 0, 0, 7); g.fill();
    g.fillStyle = '#83bd5c'; g.beginPath(); g.ellipse(0.045, 0, 0.12, 0.31, 0, 0, 7); g.fill();
    const ring = []; for (let a = 0; a <= 6.3; a += 0.05) ring.push([0.05 + Math.cos(a) * 1.33, 0.02 + Math.sin(a) * 0.93]);
    line(ring, 0.19, '#f5f1e4'); line(ring, 0.165, '#565d62'); line(ring, 0.012, '#f3efe2', [0.07, 0.06]);
    // desert roads
    for (const r of [[[-1.2, -0.38], [-1.75, -1.2], [-1.62, -1.85]], [[1.36, -0.12], [1.9, -0.3], [2.1, -0.52]], [[-0.55, 0.88], [-0.62, 1.6], [-0.4, 2.3], [-0.5, 3.2]], [[-1.7, -1.1], [-2.3, -1.72], [-3.2, -1.8]]]) { line(r, 0.1, '#6d7479'); line(r, 0.012, '#f3efe2', [0.06, 0.06]); }
    // the new cities: lawns, loops and a lake each
    for (const [x, z, w, h] of [[-2.55, -0.62, 1.0, 1.05], [1.5, 0.12, 0.42, 0.62]]) { g.fillStyle = '#c9d8a0'; g.beginPath(); g.moveTo(x + 0.1, z); g.arcTo(x + w, z, x + w, z + h, 0.1); g.arcTo(x + w, z + h, x, z + h, 0.1); g.arcTo(x, z + h, x, z, 0.1); g.arcTo(x, z, x + w, z, 0.1); g.fill(); }
    g.fillStyle = '#57b9cf'; g.beginPath(); g.ellipse(-2.05, -0.1, 0.16, 0.1, 0.4, 0, 7); g.fill();
    line([[-2.5, -0.33], [-1.62, -0.33]], 0.05, '#8a9093'); line([[-2.5, 0.2], [-1.62, 0.2]], 0.05, '#8a9093'); line([[-1.62, -0.45], [-1.62, 0.3], [-1.27, 0.12]], 0.05, '#8a9093');
    // an oasis
    g.fillStyle = '#8fbf62'; g.beginPath(); g.ellipse(-2.0, 1.75, 0.38, 0.24, 0.2, 0, 7); g.fill(); g.fillStyle = '#4aa9c4'; g.beginPath(); g.ellipse(-2.02, 1.74, 0.17, 0.09, 0.2, 0, 7); g.fill();
    return texture(c);
  }

  const movers = [], landPaint = paint.clone(), landGlow = glow.clone(), lit = {};
  function country() {
    M.reseed(23);
    const land = new T.Group(); land.position.y = TOP; scene.add(land);
    const base = new M.Bag(); base.box(2 * LAND + 0.24, TOP + 0.03, 2 * LAND + 0.24, '#5a3019', 0, 0, 0); base.box(2 * LAND + 0.1, 0.012, 2 * LAND + 0.1, '#ecdcb8', 0, TOP + 0.024, 0); scene.add(base.mesh(paint));
    const soil = flat(2 * LAND, 2 * LAND, map(), 0, 0.045, 0); land.add(soil); lit.land = land; lit.soil = soil.material;
    const b = new M.Bag(), g = new M.Bag(), P = M.pick;
    b.at(0, 0.045, 0, 0, () => g.at(0, 0.045, 0, 0, () => {
      const inRing = (x, z, k) => Math.pow((x - 0.05) / (1.18 * (k || 1)), 2) + Math.pow((z - 0.02) / (0.78 * (k || 1)), 2) < 1;
      // west bank: Giza, Faisal, Imbaba, brick on brick
      for (let x = -1.02; x < -0.3; x += 0.205) for (let z = -0.62; z < 0.72; z += 0.185) {
        const X = x + (M.rnd() - 0.5) * 0.03, Z = z + (M.rnd() - 0.5) * 0.03; if (!inRing(X - 0.08, Z)) continue;
        M.brickHouse(b, g, X, Z, 0.135 + M.rnd() * 0.04, 0.125 + M.rnd() * 0.03, 2 + Math.floor(M.rnd() * 4), (M.rnd() - 0.5) * 0.12);
      }
      M.pigeonLoft(b, -0.82, 0.5, -0.06, 0.9); M.pigeonLoft(b, -0.41, 0.5, 0.31, 0.9);
      // east bank: downtown, Heliopolis, Nasr City
      for (let x = 0.42; x < 1.16; x += 0.2) for (let z = -0.62; z < 0.72; z += 0.2) {
        if (!inRing(x + 0.08, z) || (x > 0.55 && x < 1.0 && z > -0.1 && z < 0.32)) continue;
        M.flats(b, g, x, z, 0.14, 0.13, 3 + Math.floor(M.rnd() * 4), 0);
      }
      M.mosque(b, 0.72, 0.05, 0); M.church(b, 0.99, 0.12, 0); for (const [x, z] of [[0.55, 0.26], [0.86, 0.3], [0.84, -0.09], [1.12, 0.32]]) M.tree(b, x, z, 0.9);
      // the island, Cairo Tower and trees
      b.at(0.045, 0, -0.03, 0, q => {
        q.cyl(0.08, 0.09, 0.03, '#b9574a', 0, 0, 0, 14);
        const h = 0.98, turns = 10;
        for (let k = 0; k < turns; k++) for (const w of [1, -1]) for (let j = 0; j < 7; j++) {
          const y1 = 0.03 + k / turns * h, y2 = 0.03 + (k + 1) / turns * h, r1 = 0.05 - k * 0.0018, r2 = 0.05 - (k + 1) * 0.0018, a = (j / 7 + (k % 2) / 14) * Math.PI * 2, e = a + w * Math.PI / 7;
          q.bar(Math.cos(a) * r1, y1, Math.sin(a) * r1, Math.cos(e) * r2, y2, Math.sin(e) * r2, 0.0065, '#efe1c4');
        }
        q.cyl(0.026, 0.034, h, '#cdb78f', 0, 0.03, 0, 10); q.cyl(0.068, 0.034, 0.075, '#f4ead3', 0, h, 0, 14); q.cyl(0.072, 0.072, 0.03, '#5f8f9a', 0, h + 0.075, 0, 14); q.cyl(0.05, 0.076, 0.022, '#f4ead3', 0, h + 0.105, 0, 14); q.cyl(0.03, 0.034, 0.05, '#efe1c4', 0, h + 0.127, 0, 10);
        q.bar(0, h + 0.17, 0, 0, h + 0.36, 0, 0.006, '#d6493a');
      });
      for (const [x, z] of [[0.0, 0.2], [0.09, 0.16], [0.03, 0.27], [0.08, -0.2], [0.0, -0.17], [0.05, -0.27]]) M.tree(b, x, z, 0.75);
      // bridges: one on cables, two flat and full of cars
      const deck = (z, c, w) => { b.box(0.74, 0.018, w || 0.085, c, 0.045, 0.045, z); b.box(0.74, 0.012, 0.008, '#e8e2d2', 0.045, 0.063, z + (w || 0.085) / 2); b.box(0.74, 0.012, 0.008, '#e8e2d2', 0.045, 0.063, z - (w || 0.085) / 2); };
      deck(-0.6, '#8f979b', 0.1);
      for (const x of [-0.11, 0.2]) for (const j of [-1, 1]) { b.bar(x, 0, -0.6 + j * 0.055, x, 0.4, -0.6 + j * 0.03, 0.009, '#f4f2ea'); for (let k = 1; k < 7; k++) for (const s of [-1, 1]) b.bar(x, 0.39 - k * 0.012, -0.6 + j * 0.032, x + s * k * 0.034, 0.066, -0.6 + j * 0.05, 0.0024, '#f4f2ea'); }
      deck(0.36, '#8f979b'); deck(-0.37, '#8f979b');
      for (const z of [0.345, 0.375, -0.355, -0.388, -0.58, -0.62]) for (let x = -0.27; x < 0.38; x += 0.075) if (M.rnd() < 0.72) M.car(b, x, z, z % 0.02 > 0 ? 0 : Math.PI, P(M.CAR_COLORS), 0.33, 0.062);
      // the ring road, as usual
      for (const [rx, rz, dir] of [[1.295, 0.895, 1], [1.365, 0.965, -1]]) for (let a = 0; a < 6.28; a += 0.052) { if (M.rnd() < 0.12) continue; const x = 0.05 + Math.cos(a) * rx, z = 0.02 + Math.sin(a) * rz, t = Math.atan2(Math.cos(a) * rz, -Math.sin(a) * rx); M.car(b, x, z, -t + (dir < 0 ? Math.PI : 0), P(M.CAR_COLORS), 0.3 + (M.rnd() < 0.12 ? 0.09 : 0)); }
      // October and Zayed
      for (const z of [-0.5, -0.2, 0.06, 0.33]) for (let x = -2.44; x < -1.66; x += 0.2) { if (Math.abs(x + 2.05) < 0.2 && Math.abs(z + 0.1) < 0.18) continue; M.villa(b, g, x, z, z < -0.3 || (z > 0 && z < 0.2) ? 0 : Math.PI, P(['#c9673f', '#b9583a', '#d17a4c'])); if (M.rnd() < 0.7) M.tree(b, x + 0.1, z + 0.06, 0.6); }
      for (const [x, z, f] of [[-2.72, -0.35, 7], [-2.74, -0.08, 9], [-2.72, 0.2, 6]]) M.flats(b, g, x, z, 0.16, 0.16, f, 0, '#f3ead8');
      M.crane(b, -2.82, 0.42, 0.85, 0.5); b.box(0.2, 0.18, 0.16, M.CONCRETE, -2.62, 0, 0.45); for (let i = 0; i < 6; i++) b.bar(-2.7 + (i % 3) * 0.08, 0.18, 0.39 + (i > 2 ? 0.12 : 0), -2.7 + (i % 3) * 0.08, 0.26, 0.39 + (i > 2 ? 0.12 : 0), 0.004, '#7c4a34');
      // New Cairo and the new capital
      for (const [x, z, f] of [[1.57, 0.22, 4], [1.75, 0.22, 5], [1.57, 0.42, 5], [1.75, 0.42, 4], [1.57, 0.62, 3], [1.75, 0.62, 5]]) M.flats(b, g, x, z, 0.13, 0.13, f, 0, P(['#f3ead8', '#e9d8bd', '#f0e2cc']));
      b.at(1.78, 0, -0.75, 0.4, q => { q.add(new T.CylinderGeometry(0.05, 0.1, 1.1, 4), '#86a9b8', 0, 0.55, 0, 0, Math.PI / 4, 0); q.add(new T.CylinderGeometry(0.008, 0.05, 0.2, 4), '#d8b45e', 0, 1.2, 0, 0, Math.PI / 4, 0); for (let k = 1; k < 9; k++) q.add(new T.CylinderGeometry(0.103 - k * 0.0056, 0.104 - k * 0.0056, 0.012, 4), '#e6d9b8', 0, k * 0.12, 0, 0, Math.PI / 4, 0); });
      M.flats(b, g, 1.58, -0.88, 0.13, 0.13, 8, 0.4, '#d6dfe2'); M.flats(b, g, 1.6, -0.6, 0.13, 0.13, 6, 0.4, '#dfe3df'); M.crane(b, 1.5, -1.12, 0.95, 2.4);
      // Alexandria along the Corniche
      for (let x = -1.72; x < -0.95; x += 0.155) M.flats(b, g, x, coast(x) + 0.13, 0.12, 0.11, 3 + Math.floor(M.rnd() * 4), 0, P(['#f4ecdb', '#ecd9b6', '#e7d9c9', '#f0dfc0']));
      for (let k = 0; k < 6; k++) { const x = -1.66 + k * 0.1; b.box(0.012, 0.05, 0.05, '#f1e6cf', x, 0, coast(x) - 0.05); b.box(0.1, 0.012, 0.055, '#e4d6b8', x + 0.05, 0.045, coast(x + 0.05) - 0.05); }
      // Sahel: towers, chalets, umbrellas nobody can afford
      for (const [x, f] of [[-2.95, 9], [-2.78, 12], [-2.62, 10]]) M.flats(b, g, x, -1.68, 0.12, 0.12, f, 0, '#f7f4ec');
      for (let x = -2.5; x < -1.85; x += 0.19) M.villa(b, g, x, -1.66, Math.PI, '#ffffff');
      for (let i = 0; i < 13; i++) { const x = -3.0 + i * 0.1; M.umbrella(b, x, coast(x) + 0.075 + (i % 2) * 0.05, P(['#e4572e', '#2f7ed8', '#f2b705', '#2a9d8f']), 0.62); }
      // delta villages, dovecotes, palms
      for (const [x, z] of [[-0.62, -1.45], [-0.05, -1.75], [0.25, -1.55], [0.75, -1.5], [0.12, -2.1], [-0.35, -2.05], [1.0, -1.95]]) { for (let i = 0; i < 3; i++) M.brickHouse(b, g, x + i * 0.13 - 0.1, z + (i % 2) * 0.1, 0.1, 0.1, 1 + Math.floor(M.rnd() * 3), M.rnd()); b.cyl(0.02, 0.05, 0.2, '#f0e4cb', x - 0.18, 0, z + 0.05, 9); M.palm(b, x + 0.27, z, 0.7); }
      for (let i = 0; i < 16; i++) { const z = 0.98 + i * 0.13, s = i % 2 ? 1 : -1; M.palm(b, nileAt(z) + s * (0.2 + M.rnd() * 0.08), z, 0.7 + M.rnd() * 0.35, 0.03 + M.rnd() * 0.1); }
      for (const [x, z] of [[0.78, 1.35], [0.2, 1.9], [0.75, 2.45], [-0.18, 2.75], [-0.62, 1.95]]) { M.brickHouse(b, g, x, z, 0.12, 0.11, 2, 0.3); M.flats(b, g, x + 0.15, z + 0.06, 0.11, 0.1, 2, 0.2); }
      for (const [x, z] of [[-2.25, 1.65], [-2.2, 1.9], [-1.78, 1.68], [-1.74, 1.88], [-1.98, 1.95], [-2.05, 1.56]]) M.palm(b, x, z, 0.85, 0.1);
      // western dunes, eastern hills
      for (let i = 0; i < 15; i++) { const x = -2.85 + M.rnd() * 1.7, z = 0.95 + M.rnd() * 1.95; if (Math.hypot(x + 2, z - 1.75) < 0.6) continue; b.ball(0.2 + M.rnd() * 0.2, P(['#eec587', '#f3d19a', '#e6b976']), x, -0.03, z, 1.5, 0.26, 0.8, 9); }
      for (const [x, z, r] of [[1.35, 1.25, 0.26], [1.6, 1.75, 0.34], [1.25, 2.1, 0.24], [1.75, 2.3, 0.28], [1.45, 2.7, 0.3], [2.62, -0.62, 0.22], [2.82, 0.15, 0.3], [2.95, -0.3, 0.26]]) { b.add(new T.ConeGeometry(r, r * 1.05, 6), P(['#c08a5e', '#b57d54', '#c99667']), x, r * 0.52, z, 0, M.rnd() * 3, 0); b.add(new T.ConeGeometry(r * 0.7, r * 0.7, 5), P(['#cf9f70', '#c08a5e']), x + r * 0.6, r * 0.34, z + r * 0.3, 0, M.rnd() * 3, 0); }
      // the canal, and the ship
      b.at(2.222, 0.02, -0.9, 0.62, q => {
        q.box(0.5, 0.06, 0.1, '#1f6b46', -0.02, 0, 0); q.add(new T.CylinderGeometry(0.0707, 0.0707, 0.06, 4), '#1f6b46', 0.23, 0.03, 0, 0, 0, 0); q.box(0.5, 0.014, 0.102, '#a8342a', -0.02, -0.002, 0);
        for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 2 + (i % 3 ? 1 : 0); k++) q.box(0.04, 0.026, 0.028, P(['#d6493a', '#2f7ed8', '#f2b705', '#3f9f56', '#8a5bbd', '#f1f1ec', '#e58b2f']), -0.17 + i * 0.043, 0.06 + k * 0.027, (j - 1) * 0.031);
        q.box(0.035, 0.15, 0.09, '#f7f7f2', -0.23, 0.06, 0); q.box(0.022, 0.05, 0.03, '#1f6b46', -0.262, 0.06, 0);
      });
      b.at(2.02, 0, -0.7, 0.9, q => { q.box(0.05, 0.03, 0.035, '#f2b51f', 0, 0, 0); q.bar(0.02, 0.03, 0, 0.07, 0.07, 0, 0.005, '#f2b51f'); q.bar(0.07, 0.07, 0, 0.1, 0.03, 0, 0.005, '#f2b51f'); }); // the little digger
      for (const [x, z] of [[1.72, -1.72], [1.9, -1.6], [2.5, -1.7]]) M.flats(b, g, x, z, 0.12, 0.11, 3, 0.2); b.cyl(0.018, 0.026, 0.26, '#f4f2ea', 1.98, 0, coast(1.98) + 0.05, 8); b.cyl(0.024, 0.024, 0.03, '#d6493a', 1.98, 0.26, coast(1.98) + 0.05, 8);
      for (const [x, z] of [[2.0, -1.35], [2.0, -0.42]]) M.flats(b, g, x, z, 0.11, 0.1, 3, 0);
      // the Red Sea
      for (let i = 0; i < 6; i++) M.umbrella(b, 2.24 + i * 0.045, 1.52 + i * 0.14, P(['#e4572e', '#ffffff', '#f2b705']), 0.65); for (const [x, z] of [[2.05, 1.75], [2.15, 2.05], [2.2, 2.4]]) M.flats(b, g, x, z, 0.13, 0.1, 3, 0.2, '#f6e7cb');
      for (let i = 0; i < 4; i++) M.umbrella(b, 2.78 + i * 0.07, 0.86 + (i % 2) * 0.08, P(['#2f7ed8', '#e4572e']), 0.6); M.flats(b, g, 2.82, 0.6, 0.16, 0.1, 3, 0.1, '#f6e7cb');
      // wind farm towers
      for (const [x, z] of WIND) { b.cyl(0.007, 0.012, 0.52, '#fbfbf7', x, 0, z, 7); b.box(0.04, 0.02, 0.02, '#fbfbf7', x, 0.51, z); }
    }));
    land.add(b.mesh(landPaint), g.mesh(landGlow, false));

    for (const [x, z] of WIND) { const s = new M.Bag(); for (let k = 0; k < 3; k++) { const a = k / 3 * 6.283; s.add(new T.BoxGeometry(0.014, 0.2, 0.004), '#ffffff', -Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0, 0, 0, a); } const m = s.mesh(landPaint); m.position.set(x, 0.567, z + 0.014); land.add(m); movers.push(t => { m.rotation.z = t * 1.7 + x * 9; }); }
    const boat = (z0, len, off) => { const s = new M.Bag(); s.box(0.13, 0.018, 0.04, '#f7f3e8', 0, 0, 0); s.box(0.132, 0.006, 0.042, '#2f7ed8', 0, 0.012, 0); s.bar(0.01, 0.01, 0, 0.01, 0.16, 0, 0.004, '#8d6239'); const sail = new T.BufferGeometry(); sail.setAttribute('position', new T.Float32BufferAttribute([0.05, 0.03, 0, -0.07, 0.035, 0, 0.0, 0.25, 0, -0.07, 0.035, 0, 0.05, 0.03, 0, 0.0, 0.25, 0], 3)); sail.computeVertexNormals(); s.add(sail, '#ffffff', 0, 0, 0.004);
      const m = s.mesh(landPaint); land.add(m); const go = t => { const z = z0 + Math.sin(t * 0.09 + off) * len; m.position.set(nileAt(z), 0.05, z); m.rotation.y = Math.PI / 2 + Math.sin(t * 0.4 + off) * 0.08; }; go(0); movers.push(go); };
    boat(1.6, 0.35, 0); boat(2.55, 0.3, 2);
    const birds = new T.Group(), wing = new T.BufferGeometry(); wing.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0.016, 0.045, 0.012, 0, 0, 0, -0.016, 0, 0, 0.016, 0, 0, -0.016, -0.045, 0.012, 0], 3)); wing.computeVertexNormals();
    for (let i = 0; i < 9; i++) { const m = new T.Mesh(wing, new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })); m.position.set(0.32 + (i % 3) * 0.07, 0.78 + (i % 4) * 0.03, (i - 4) * 0.055); birds.add(m); } birds.position.set(-0.62, 0, 0.1); land.add(birds); lit.birds = birds; movers.push(t => { birds.rotation.y = -t * 0.55; birds.children.forEach((m, i) => { m.scale.y = 1 + Math.sin(t * 9 + i) * 1.4; }); });
  }
  const WIND = [[1.78, 1.08], [1.92, 1.3], [1.7, 1.42]];

  /* ---------- the corners and the odd spaces ---------- */

  function furnish() {
    M.reseed(77);
    const b = new M.Bag(), g = new M.Bag(), clear = new M.Bag();
    const on = (i, fn) => { const [x, z] = turned(sideOf(i), cellX(i), i % 10 ? IN + 0.21 : H - 1.075); b.at(x, 0, z, -sideOf(i) * Math.PI / 2, () => g.at(x, 0, z, -sideOf(i) * Math.PI / 2, () => fn(b, g))); };
    const ax = (i, fn) => { const [x, z] = turned(sideOf(i), IN + 0.525, IN + 0.525); b.at(x, 0, z, -sideOf(i) * Math.PI / 2, () => g.at(x, 0, z, -sideOf(i) * Math.PI / 2, () => fn(b, g))); };
    // ring road: three lanes of people who left at six
    ax(10, q => { for (const [z, dir] of [[-0.02, 0], [0.18, Math.PI], [0.4, 0]]) for (let x = -0.42; x < 0.5; x += 0.215) if (!(z === 0.18 && Math.abs(x) < 0.2)) M.car(q, x + (M.rnd() - 0.5) * 0.03, z, dir + (M.rnd() - 0.5) * 0.08, M.pick(M.CAR_COLORS), 0.98); });
    // ahwa
    ax(20, q => {
      for (const [x, z, n] of [[-0.26, -0.24, 3], [0.2, -0.04, 3], [0.28, -0.36, 2]]) {
        q.cyl(0.085, 0.085, 0.012, '#eef0ee', x, 0.13, z, 16); q.cyl(0.01, 0.01, 0.13, '#8a8f90', x, 0, z, 6); q.cyl(0.05, 0.05, 0.008, '#8a8f90', x, 0, z, 10);
        for (let k = 0; k < 2; k++) { q.cyl(0.013, 0.01, 0.035, '#8c2b12', x + (k ? 0.035 : -0.03), 0.142, z + (k ? 0.02 : -0.02), 8); }
        for (let k = 0; k < n; k++) { const a = k / n * 6.28 + 0.6, cx = x + Math.cos(a) * 0.15, cz = z + Math.sin(a) * 0.15; q.at(cx, 0, cz, -a, p => { const c = '#c98a3d'; p.box(0.075, 0.01, 0.075, '#e0b36a', 0, 0.075, 0); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(0.009, 0.075, 0.009, c, i * 0.032, 0, j * 0.032); p.box(0.009, 0.1, 0.075, c, 0.034, 0.085, 0); }); }
      }
      M.palm(q, -0.46, 0.08, 1.25, 0.05); q.box(0.06, 0.1, 0.06, '#c9673f', 0.46, 0, 0.12); q.ball(0.075, '#4b9a57', 0.46, 0.15, 0.12, 1, 1, 1, 8);
      for (const x of [-0.5, 0.5]) q.bar(x, 0, -0.5, x, 0.46, -0.5, 0.008, '#4a2716');
    });
    ax(20, (q, w) => { for (let k = 0; k <= 10; k++) { const x = -0.5 + k * 0.1, y = 0.46 - Math.sin(k / 10 * Math.PI) * 0.09; if (k < 10) { const x2 = x + 0.1, y2 = 0.46 - Math.sin((k + 1) / 10 * Math.PI) * 0.09; q.bar(x, y, -0.5, x2, y2, -0.5, 0.003, '#2b3134'); } w.ball(0.016, new T.Color(1, 1, 1), x, y - 0.018, -0.5, 1, 1, 1, 6); } });
    // the Mehwar, closed again
    ax(30, q => { for (const x of [-0.42, 0.42]) { q.box(0.05, 0.2, 0.05, '#f7f6ef', x, 0, -0.2); q.box(0.08, 0.03, 0.12, '#2b3134', x, 0, -0.2); } for (let k = 0; k < 8; k++) q.box(0.106, 0.045, 0.026, k % 2 ? '#f7f6ef' : '#d6301f', -0.37 + k * 0.106, 0.14, -0.2); for (const [x, z] of [[-0.3, -0.02], [0, 0.0], [0.3, -0.02]]) { q.cyl(0.006, 0.036, 0.1, '#f2701d', x, 0.008, z, 10); q.cyl(0.017, 0.024, 0.024, '#ffffff', x, 0.045, z, 10); q.box(0.08, 0.008, 0.08, '#f2701d', x, 0, z); } for (const x of [-0.3, 0.02, 0.3]) M.car(q, x, -0.4, Math.PI / 2, M.pick(M.CAR_COLORS), 0.95); });
    // Yalla: a gantry over the start
    ax(0, q => { for (const x of [-0.46, 0.46]) q.box(0.03, 0.5, 0.03, '#8a9296', x, 0, -0.46); q.box(0.98, 0.17, 0.02, '#1550a8', 0, 0.36, -0.46); q.box(0.94, 0.008, 0.024, '#ffffff', 0, 0.372, -0.46); q.box(0.94, 0.008, 0.024, '#ffffff', 0, 0.51, -0.46); for (let k = 0; k < 3; k++) q.add(new T.ConeGeometry(0.045, 0.08, 3), '#ffc42e', -0.28 + k * 0.28, 0.445, -0.446, Math.PI / 2, 0, Math.PI); });
    // transport
    on(5, (q, w) => { q.box(0.86, 0.01, 0.2, '#8a9296', 0, 0, 0); q.soft(0.78, 0.17, 0.15, 0.03, '#f4f4ef', 0, 0.025, 0); q.box(0.784, 0.03, 0.154, '#d6301f', 0, 0.05, 0); q.box(0.7, 0.055, 0.153, '#2c414b', 0, 0.105, 0); for (let k = 0; k < 4; k++) q.box(0.05, 0.12, 0.156, '#c9d0d1', -0.285 + k * 0.19, 0.045, 0); w.box(0.006, 0.05, 0.1, new T.Color(1, 1, 1), 0.391, 0.11, 0); });
    on(15, q => q.at(0, 0, 0, 0, p => { p.at(-0.2, 0, 0, 0, M.TOKENS[1].make, 0.75); p.at(0.24, 0, -0.03, 0.12, M.TOKENS[1].make, 0.75); }));
    on(25, (q, w) => { q.box(0.92, 0.012, 0.16, '#8d6239', 0, 0, 0); for (const j of [-1, 1]) q.box(0.92, 0.014, 0.012, '#c9cfd1', 0, 0.012, j * 0.05); q.soft(0.42, 0.17, 0.15, 0.03, '#c8352a', -0.22, 0.035, 0); q.box(0.424, 0.03, 0.154, '#f6c21c', -0.22, 0.08, 0); q.box(0.05, 0.05, 0.12, '#2c414b', -0.415, 0.13, 0); q.soft(0.4, 0.16, 0.145, 0.025, '#e7e2d3', 0.23, 0.035, 0); q.box(0.34, 0.05, 0.149, '#2c414b', 0.23, 0.11, 0); w.ball(0.016, new T.Color(1, 1, 1), -0.432, 0.09, 0, 1, 1, 1, 6); });
    on(35, q => { q.box(0.9, 0.008, 0.3, '#7d868b', 0, 0, 0); for (let k = 0; k < 5; k++) q.box(0.09, 0.01, 0.014, '#f3efe2', -0.36 + k * 0.18, 0, 0); q.at(0, 0.03, 0, -0.35, p => { p.add(new T.CylinderGeometry(0.04, 0.04, 0.44, 12), '#fbfbf7', 0, 0.09, 0, 0, 0, Math.PI / 2); p.ball(0.04, '#fbfbf7', 0.22, 0.09, 0, 1.7, 1, 1, 10); p.add(new T.ConeGeometry(0.04, 0.13, 12), '#fbfbf7', -0.28, 0.1, 0, 0, 0, Math.PI / 2); for (const j of [-1, 1]) { p.add(new T.BoxGeometry(0.1, 0.01, 0.25), '#dfe6e8', -0.02, 0.08, j * 0.14, 0, j * 0.45, 0); p.add(new T.CylinderGeometry(0.02, 0.018, 0.07, 8), '#1550a8', 0.02, 0.055, j * 0.11, 0, 0, Math.PI / 2); p.add(new T.BoxGeometry(0.05, 0.008, 0.1), '#dfe6e8', -0.29, 0.11, j * 0.055, 0, j * 0.45, 0); } p.add(new T.BoxGeometry(0.075, 0.13, 0.01), '#1550a8', -0.3, 0.17, 0, 0, 0, 0.35); p.box(0.3, 0.012, 0.082, '#1550a8', 0.02, 0.085, 0); }); });
    // utilities
    on(12, q => { for (const x of [-0.24, 0.24]) { for (const i of [-1, 1]) for (const j of [-1, 1]) q.bar(x + i * 0.06, 0, j * 0.06, x + i * 0.012, 0.4, j * 0.012, 0.007, '#8a9296'); for (const y of [0.24, 0.33]) q.box(0.02, 0.012, 0.24 - (y - 0.24), '#8a9296', x, y, 0); for (let k = 0; k < 3; k++) q.box(0.09 - k * 0.022, 0.006, 0.09 - k * 0.022, '#8a9296', x, 0.08 + k * 0.08, 0); } for (const j of [-0.1, 0.1]) { q.bar(-0.24, 0.235, j, 0, 0.19, j, 0.003, '#2b3134'); q.bar(0, 0.19, j, 0.24, 0.235, j, 0.003, '#2b3134'); } });
    on(28, q => { q.soft(0.34, 0.05, 0.2, 0.02, '#fbfbf7', 0, 0, 0); q.box(0.3, 0.01, 0.01, '#8a5bbd', 0, 0.02, 0.1); for (const x of [-0.13, 0.13]) q.bar(x, 0.04, -0.08, x * 1.25, 0.3, -0.1, 0.01, '#fbfbf7'); for (let k = 0; k < 4; k++) q.box(0.02, 0.012, 0.006, k === 3 ? '#d6301f' : '#3fbf6b', -0.06 + k * 0.04, 0.03, 0.1); });
    // tax, family, luck
    on(4, q => { q.box(0.42, 0.2, 0.2, '#f0d9a6', 0, 0, -0.02); q.box(0.46, 0.02, 0.24, '#b4322a', 0, 0.2, -0.02); q.box(0.12, 0.1, 0.02, '#b4322a', 0, 0.22, 0.06); for (const x of [-0.14, 0, 0.14]) q.box(0.05, 0.07, 0.01, x ? '#2c414b' : '#6b4a31', x, x ? 0.08 : 0, 0.08); q.bar(-0.27, 0, 0.05, -0.27, 0.36, 0.05, 0.006, '#8a9296'); q.box(0.1, 0.02, 0.006, '#d6301f', -0.22, 0.33, 0.05); q.box(0.1, 0.02, 0.006, '#ffffff', -0.22, 0.31, 0.05); q.box(0.1, 0.02, 0.006, '#22282b', -0.22, 0.29, 0.05); });
    on(38, q => { for (const [x, n, z] of [[-0.18, 5, 0], [0, 8, -0.03], [0.17, 3, 0.03]]) for (let k = 0; k < n; k++) q.cyl(0.075, 0.075, 0.022, k % 2 ? '#e2b23a' : '#f0c955', x + (M.rnd() - 0.5) * 0.01, k * 0.024, z + (M.rnd() - 0.5) * 0.01, 16); });
    for (const i of [2, 17, 33]) on(i, q => {
      const lay = (w, h, d, c, x, y, z) => q.add(new T.BoxGeometry(w, h, d), c, x, 0.13 + y * 0.72 + z * 0.7, 0.02 - y * 0.7 + z * 0.72, -0.77, 0, 0);
      q.add(M.softBox(0.27, 0.44, 0.035, 0.016), '#1f2629', 0, 0.13, 0.02, -0.77, 0, 0);
      lay(0.24, 0.4, 0.008, '#dfeadb', 0, 0, 0.018); lay(0.24, 0.065, 0.01, '#0f7a5c', 0, 0.168, 0.02);
      for (const [x, y, w, c] of [[-0.03, 0.09, 0.15, '#ffffff'], [0.035, 0.02, 0.14, '#b7e6a8'], [-0.02, -0.05, 0.17, '#ffffff'], [-0.045, -0.12, 0.12, '#ffffff']]) lay(w, 0.045, 0.012, c, x, y, 0.022);
      for (const x of [-0.15, 0.15]) q.box(0.02, 0.14, 0.02, '#8d6239', x * 0.6, 0, -0.1);
    });
    for (const i of [7, 22, 36]) on(i, q => { q.at(0, 0, 0, 0.3, p => { for (let k = 0; k < 4; k++) p.box(0.34, 0.014, 0.24, k % 2 ? '#e8e3d5' : '#f6f2e7', 0, k * 0.015, 0); p.box(0.2, 0.004, 0.035, '#b3261c', 0, 0.06, -0.08); for (let k = 0; k < 4; k++) p.box(0.26, 0.004, 0.01, '#8b8f8c', 0, 0.06, -0.03 + k * 0.03); }); const s = new T.Shape(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + Math.PI / 2, r = k % 2 ? 0.055 : 0.12; s[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } q.add(new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), '#ffcf3f', 0.05, 0.21, 0.02, -0.12, 0.15, 0.1); });
    scene.add(b.mesh(paint), g.mesh(glow, false)); if (clear.p.length) scene.add(clear.mesh(sheer, false));
  }

  /* ---------- buildings and flags ---------- */

  const FH = 0.165, plot = i => { const [x, z] = turned(sideOf(i), cellX(i), IN + 0.21); return { x, z, ry: -sideOf(i) * Math.PI / 2 }; };
  function floorAt(b, g, k, color) { // floor number k, 0 is the shop
    const y = k * FH, brick = M.BRICK[k % 4];
    b.box(0.5, FH - 0.02, 0.3, brick, 0, y, 0); b.box(0.545, 0.022, 0.345, M.CONCRETE, 0, y + FH - 0.021, 0);
    for (const i of [-1, 0, 1]) for (const j of [-1, 1]) b.box(0.03, FH, 0.03, M.CONCRETE, i * 0.25, y, j * 0.15);
    for (const s of [-1, 1]) for (const x of [-0.17, -0.08, 0.08, 0.17]) { if (k || s < 0) g.box(0.052, 0.075, 0.01, M.glass(), x, y + 0.045, s * 0.151); }
    for (const s of [-1, 1]) g.box(0.01, 0.075, 0.07, M.glass(), s * 0.251, y + 0.045, 0);
    if (!k) { b.box(0.4, 0.085, 0.012, '#f5efdf', 0, y + 0.01, 0.15); for (let q = 0; q < 8; q++) b.box(0.056, 0.012, 0.085, q % 2 ? '#ffffff' : color, -0.196 + q * 0.056, y + 0.105, 0.19, 0, 0.35); b.box(0.09, 0.09, 0.016, '#6b4a31', 0.12, y + 0.004, 0.15); }
    else { b.box(0.2, 0.012, 0.07, M.CONCRETE, k % 2 ? 0.12 : -0.12, y + 0.02, 0.185); b.box(0.2, 0.035, 0.008, k % 2 ? '#2a8f93' : '#e9e2d0', k % 2 ? 0.12 : -0.12, y + 0.03, 0.217); if (k > 1) M.laundry(b, k % 2 ? 0.12 : -0.12, y + 0.02, 0.226, 0.17, 0); }
  }
  function roofAt(b, k) { // steel left sticking out, for the next floor
    const y = k * FH; for (const i of [-1, 0, 1]) for (const j of [-1, 1]) for (const e of [-0.008, 0.008]) b.bar(i * 0.25 + e, y, j * 0.15, i * 0.25 + e * 2, y + 0.075, j * 0.15 + e, 0.0045, '#7c4a34');
    M.dish(b, -0.13, y, 0.04, 1.15, 0.2); if (k > 1) M.dish(b, 0.03, y, 0.06, 1, -0.2); if (k > 2) M.tank(b, 0.16, y, -0.06, 1.2); if (k > 3) M.pigeonLoft(b, 0.1, y, -0.03, 0.8);
  }
  function borg(b, g, color) { // the finished tower
    const h = 1.2; b.soft(0.5, h, 0.31, 0.02, '#f1e4cb', 0, 0, 0); b.box(0.16, h + 0.05, 0.33, '#d9704a', 0, 0, 0); b.box(0.54, 0.03, 0.35, '#e2d2b2', 0, h, 0);
    for (let f = 1; f < 9; f++) { const y = f * 0.13; for (const s of [-1, 1]) for (const x of [-0.165, 0.165]) { g.box(0.1, 0.07, 0.01, M.glass(), x, y + 0.03, s * 0.156); b.box(0.13, 0.012, 0.05, '#fbf6ea', x, y, s * 0.17); } g.box(0.07, 0.085, 0.01, M.glass(), 0, y + 0.02, 0.166); for (const s of [-1, 1]) g.box(0.01, 0.07, 0.08, M.glass(), s * 0.251, y + 0.03, 0); }
    b.box(0.42, 0.09, 0.014, '#2c414b', 0, 0.01, 0.156); b.box(0.46, 0.025, 0.09, color, 0, 0.108, 0.185);
    b.box(0.34, 0.1, 0.02, color, 0, h + 0.05, 0.1); b.box(0.3, 0.012, 0.024, '#ffffff', 0, h + 0.095, 0.1); for (const x of [-0.17, 0.16]) M.dish(b, x, h + 0.03, -0.05, 1.1, 0.2); M.tank(b, 0.05, h + 0.03, -0.09, 1.2);
  }
  function flagAt(b, o, color) {
    if (o.m) { b.bar(-0.4, 0, -0.08, -0.4, 0.17, -0.08, 0.009, '#8a9296'); b.box(0.15, 0.09, 0.012, '#8f979b', -0.4, 0.13, -0.08); b.box(0.12, 0.012, 0.016, '#ffffff', -0.4, 0.17, -0.08, 0, 0, 0.6); return; }
    b.bar(-0.42, 0, -0.1, -0.42, 0.46, -0.1, 0.011, '#eef1f0'); b.ball(0.02, '#ffc93c', -0.42, 0.465, -0.1, 1, 1, 1, 8); b.soft(0.21, 0.13, 0.014, 0.005, color, -0.305, 0.31, -0.1); b.box(0.2, 0.02, 0.016, '#ffffff', -0.305, 0.365, -0.1);
  }
  let town = null, colors = [], built = {};
  function rebuild(skip) {
    const b = new M.Bag(), g = new M.Bag(); M.reseed(90);
    Object.keys(built).forEach(k => {
      const i = +k, o = built[k], p = plot(i), c = colors[o.p] || '#888888';
      b.at(p.x, 0, p.z, p.ry, () => g.at(p.x, 0, p.z, p.ry, () => {
        M.reseed(90 + i); const f = skip && skip.s === i ? skip.f : o.f;
        if (f === 5) borg(b, g, c); else { for (let n = 0; n < f; n++) floorAt(b, g, n, c); if (f && !(skip && skip.s === i)) roofAt(b, f); }
        if (!(skip && skip.flag === i)) flagAt(b, o, c);
      }));
    });
    if (town) { scene.remove(town); town.children.forEach(m => m.geometry.dispose()); }
    town = new T.Group(); if (b.p.length) town.add(b.mesh(paint)); if (g.p.length) town.add(g.mesh(glow, false));
    scene.add(town); wake(true);
  }

  /* ---------- tokens ---------- */

  let pieces = [], seats = [];
  function tokenMesh(i, color, disc) {
    const b = new M.Bag(), x = new M.Bag(), t = M.TOKENS[i]; M.reseed(31 + i);
    if (disc) { b.cyl(0.235, 0.25, 0.028, color, 0, 0, 0, 28); b.cyl(0.2, 0.2, 0.006, '#ffffff', 0, 0.028, 0, 28); }
    b.at(0, disc ? 0.032 : 0, 0, 0, () => x.at(0, disc ? 0.032 : 0, 0, 0, () => t.make(b, x), 0.92), 0.92);
    const g = new T.Group(); g.add(b.mesh(paint)); if (x.p.length) { const m = x.mesh(sheer, false); m.renderOrder = 2; g.add(m); }
    return g;
  }
  const heading = (piece, side) => (M.TOKENS[piece.token].drives ? Math.PI - side * Math.PI / 2 : -Math.PI / 2 - side * Math.PI / 2 + 0.35);
  const SPREAD = [[[0, 0]], [[0, 0]], [[-0.23, 0], [0.23, 0]], [[-0.3, 0.06], [0.3, 0.06], [0, -0.22]], [[-0.25, 0.08], [0.25, 0.08], [-0.25, -0.3], [0.25, -0.3]], [[-0.3, 0.08], [0.02, 0.08], [0.32, 0.08], [-0.16, -0.3], [0.2, -0.3]], [[-0.32, 0.08], [0, 0.08], [0.32, 0.08], [-0.32, -0.3], [0, -0.3], [0.32, -0.3]]];
  function spot(i, stuck, slot, count) { // where a piece stands on space i
    const side = sideOf(i); let x, z;
    if (stuck) { x = H - 1.075 + [0, -0.2, 0.2, 0, -0.2, 0.2][slot]; z = H - 1.075 + 0.18 - (slot > 2 ? 0.2 : 0); return turned(1, x, z).concat(1); }
    const o = SPREAD[Math.max(1, count)][slot] || [0, 0];
    if (i % 10) { x = cellX(i) + o[0]; z = H - 0.27 + o[1]; }
    else { x = H - 0.3 - [0, 0.46, 0.92, 0, 0.46, 0.92][slot]; z = H - 0.27 - (slot > 2 ? 0.42 : 0); }
    return turned(side, x, z).concat(side);
  }
  function arrange(moving, slow) { // make room for each other
    const by = {}; seats.forEach((s, i) => { if (!s.out) (by[(s.stuck ? 'j' : '') + s.pos] = by[(s.stuck ? 'j' : '') + s.pos] || []).push(i); });
    const jobs = [];
    Object.keys(by).forEach(k => by[k].forEach((i, slot) => {
      const g = pieces[i]; if (!g || i === moving) return;
      const [x, z, side] = spot(seats[i].pos, seats[i].stuck, slot, by[k].length), size = by[k].length > 3 ? 0.86 : 1, ry = heading(g, side);
      if (!slow || Math.hypot(g.o.position.x - x, g.o.position.z - z) < 0.01) { g.o.position.set(x, 0.01, z); g.o.rotation.y = ry; g.o.scale.setScalar(size); return; }
      const x0 = g.o.position.x, z0 = g.o.position.z, r0 = g.o.rotation.y, dr = wrap(ry - r0);
      jobs.push(tween(220, q => { g.o.position.set(x0 + (x - x0) * q, 0.01, z0 + (z - z0) * q); g.o.rotation.y = r0 + dr * q; g.o.scale.setScalar(size); }));
    }));
    wake(true); return Promise.all(jobs);
  }

  /* ---------- dice and marker ---------- */

  const dice = [];
  function makeDice() {
    const face = n => { const c = mk(128, 128), g = c.getContext('2d'); g.fillStyle = '#fffdf4'; g.fillRect(0, 0, 128, 128); const p = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [2, 0], [2, 2], [1, 1]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[n]; p.forEach(([x, y]) => { g.fillStyle = n === 1 ? '#c22c1f' : '#1c2a2c'; g.beginPath(); g.arc(34 + x * 30, 34 + y * 30, n === 1 ? 17 : 11.5, 0, 7); g.fill(); }); return new T.MeshLambertMaterial({ map: texture(c) }); };
    const mats = [2, 5, 1, 6, 3, 4].map(face), geo = M.softBox(0.4, 0.4, 0.4, 0.065);
    for (let i = 0; i < 2; i++) { const m = new T.Mesh(geo, mats); m.castShadow = true; m.visible = false; scene.add(m); dice.push(m); }
  }
  const FACE = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [0, 0, Math.PI / 2], 5: [0, 0, -Math.PI / 2], 3: [-Math.PI / 2, 0, 0], 4: [Math.PI / 2, 0, 0] };

  const marker = new T.Group();
  function makeMarker() {
    const m = new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95 });
    for (const [w, d, x, z] of [[1.02, 0.05, 0, -0.55], [1.02, 0.05, 0, 0.55], [0.05, 1.1, -0.5, 0], [0.05, 1.1, 0.5, 0]]) { const b = new T.Mesh(new T.BoxGeometry(w, 0.03, d), m); b.position.set(x, 0.02, z); marker.add(b); }
    marker.visible = false; scene.add(marker);
  }

  /* ---------- time ---------- */

  const tweens = new Set(); const born = performance.now(); let raf = 0, dirty = true, shadows = true, last = 0, awake = 0, pace = 1, W = 1, HH = 1, spin = 0;
  const now = () => performance.now();
  function wake(shade) { dirty = true; if (shade) shadows = true; if (!raf) raf = requestAnimationFrame(tick); }
  function tween(ms, step, ease) {
    if (document.hidden) { step(1); wake(true); return Promise.resolve(); }
    return new Promise(done => { tweens.add({ t0: now(), ms: Math.max(1, (still ? ms * 0.35 : ms) / pace), step, ease: ease || inOut, done }); wake(true); });
  }
  const wait = ms => new Promise(r => setTimeout(r, document.hidden ? 0 : (still ? ms * 0.6 : ms) / pace));
  function finishAll() { tweens.forEach(t => { t.step(1); t.done(); }); tweens.clear(); wake(true); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) finishAll(); else { stir(); wake(true); } });
  function stir() { awake = now() + (fest ? 75000 : 40000); wake(); }

  function tick(t) {
    raf = 0; t = now();
    const busy = tweens.size > 0 || showing, alive = !still && t < awake;
    if (!busy && !dirty && alive && t - last < 32) { raf = requestAnimationFrame(tick); return; }
    tweens.forEach(w => { const k = Math.min(1, (t - w.t0) / w.ms); w.step(w.ease(k), k); if (k >= 1) { tweens.delete(w); w.done(); } });
    if (alive) movers.forEach(f => f(t / 1000));
    if (fire && (showing || (fest && alive) || fire.busy)) festival(t, Math.min(0.05, (t - last) / 1000), showing || (fest && alive));
    if (spin && !drag && alive && now() > hold) { const w = Math.sin((t - born) * 0.00028) * 0.24; view.az += (w - view.az) * 0.06; }
    aim();
    if (tweens.size || shadows) { gl.shadowMap.needsUpdate = true; shadows = false; }
    dirty = false; last = t;
    gl.render(scene, camera);
    if (tweens.size || dirty || ((alive || showing || (fire && fire.busy)) && !document.hidden)) raf = raf || requestAnimationFrame(tick);
  }

  /* ---------- camera ---------- */

  const view = { az: 0, el: 0.9, dist: 38, x: 0, z: 0, zoom: 1 }; let free = { x: 0, y: 0, w: 1, h: 1 }, goal = { kind: 'all', side: 0 }, drag = null, hold = 0;
  function aim() {
    const d = view.dist / view.zoom, ce = Math.cos(view.el);
    camera.position.set(view.x + Math.sin(view.az) * ce * d, Math.sin(view.el) * d, view.z + Math.cos(view.az) * ce * d);
    camera.lookAt(view.x, 0, view.z);
    camera.setViewOffset(W, HH, W / 2 - (free.x + free.w / 2), HH / 2 - (free.y + free.h / 2), W, HH);
    camera.updateMatrixWorld();
  }
  function fits(v, pts, pad) { // smallest distance that keeps every point inside the free part of the screen
    const keep = Object.assign({}, view); let lo = 8, hi = 120; const p = new T.Vector3();
    Object.assign(view, v, { zoom: 1 });
    for (let i = 0; i < 18; i++) {
      view.dist = (lo + hi) / 2; aim();
      const ok = pts.every(q => { p.set(q[0], q[1], q[2]).project(camera); const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * HH; return x > free.x + pad && x < free.x + free.w - pad && y > free.y + pad && y < free.y + free.h - pad; });
      if (ok) hi = view.dist; else lo = view.dist;
    }
    Object.assign(view, keep); return hi;
  }
  function target() {
    const wide = free.w / free.h > 1.25, R = H + 0.62;
    if (goal.kind === 'all') {
      const v = { az: -goal.side * Math.PI / 2, el: wide ? 0.86 : 1.02, x: 0, z: 0 };
      v.dist = fits(v, [[-R, 0, -R], [R, 0, -R], [-R, 0, R], [R, 0, R], [0, 1.4, 0]], spin ? 26 : 8); return v;
    }
    // follow a piece: big enough to read, turned so its side of the board faces you (and leaning back a little when there are fireworks to see)
    const i = goal.at, side = goal.stuck ? 1 : sideOf(i), px = Math.max(74, Math.min(104, free.w / 5.1)) * (fest ? 0.93 : 1);
    const across = Math.max(-3.6, Math.min(3.6, i % 10 ? cellX(i) : 5.3)), half = free.w / px / 2, room = Math.max(0, R - half * 0.8);
    const [x, z] = turned(side, Math.max(-room, Math.min(room, across)), Math.max(1.2, 5.45 - free.h / px * (fest ? 0.42 : 0.36)));
    const v = { az: -side * Math.PI / 2, el: fest ? 0.8 : 0.92, x, z }; v.dist = HH / (2 * Math.tan(camera.fov * Math.PI / 360) * px);
    return v;
  }
  function look(ms) {
    if (drag || now() < hold) return Promise.resolve();
    const to = target(); if (!ms) { Object.assign(view, to, { zoom: 1 }); wake(); return Promise.resolve(); }
    return fly(to, ms);
  }
  function fly(to, ms) {
    const from = Object.assign({}, view), da = wrap(to.az - from.az), z0 = view.zoom;
    const turnMs = ms + Math.abs(da) * 260;
    return tween(turnMs, k => { view.az = from.az + da * k; for (const q of ['el', 'dist', 'x', 'z']) view[q] = from[q] + (to[q] - from[q]) * k; view.zoom = z0 + (1 - z0) * k; });
  }

  const touches = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, moved: 0 }; pinch = 0; stir(); });
  canvas.addEventListener('pointermove', e => {
    if (!touches.has(e.pointerId) || !drag) return;
    const [px, py] = touches.get(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view.zoom = Math.max(0.6, Math.min(3.4, view.zoom * d / pinch)); pinch = d; drag.moved = 99; hold = now() + 6000; wake(); return; }
    drag.moved += Math.abs(e.clientX - px) + Math.abs(e.clientY - py);
    if (drag.moved > 7) { view.az -= (e.clientX - px) * 0.006; view.el = Math.max(0.38, Math.min(1.45, view.el + (e.clientY - py) * 0.005)); hold = now() + 6000; wake(); }
  });
  const lift = e => { touches.delete(e.pointerId); if (!drag) return; const tap = drag.moved < 8 && !touches.size; if (!touches.size) drag = null; if (tap && e.type === 'pointerup') poke(e); };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoom = Math.max(0.6, Math.min(3.4, view.zoom * Math.exp(-e.deltaY * 0.0012))); hold = now() + 6000; stir(); wake(); }, { passive: false });
  const ray = new T.Raycaster();
  function poke(e) {
    const r = canvas.getBoundingClientRect(); aim();
    ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
    const o = ray.ray.origin, d = ray.ray.direction, t = -o.y / d.y, x = o.x + d.x * t, z = o.z + d.z * t, far = Math.max(Math.abs(x), Math.abs(z));
    if (fest && far < LAND + 0.1) { const y = 1.05, back = y / Math.tan(view.el); fire.launch({ x: x + Math.sin(view.az) * back, y, z: z + Math.cos(view.az) * back }); stir(); return; }
    if (far > H || far < IN || !hooks.pick) return;
    for (let s = 0; s < 4; s++) { let a = x, b = z; for (let i = 0; i < s; i++) [a, b] = [b, -a]; if (b >= IN && a >= -IN) return hooks.pick(a >= IN ? s * 10 : s * 10 + Math.min(9, Math.max(1, Math.ceil(IN - a)))); }
  }
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => wake(true));

  /* ---------- New Year ---------- */

  let fire = null, fest = false, gloom = false, nextUp = 0, showing = false; const eye = new T.Vector3(), span = (a, b) => a + Math.random() * (b - a);
  function dusk() { // while there are fireworks it is night over the map, and every burst lights it up for a moment
    const on = fest || showing, b = !on ? [1, 1, 1] : gloom ? [0.1, 0.13, 0.26] : [0.04, 0.058, 0.135], f = on ? fire.glow : [0, 0, 0], q = gloom ? 0.16 : 0.085;
    landPaint.color.setRGB(b[0] + f[0] * q, b[1] + f[1] * q, b[2] + f[2] * q); lit.soil.color.copy(landPaint.color);
    if (on) landGlow.color.set(0xffd072); else landGlow.color.copy(glow.color); lit.birds.visible = !on;
  }
  function openSky() { // a point on this screen that shows the map, and a height that keeps the rocket's foot on it
    const bx = Math.sin(view.az), bz = Math.cos(view.az), far = (x, z) => Math.max(Math.abs(x), Math.abs(z));
    for (let i = 0; i < 40; i++) {
      const X = span(0.08, 0.92), Y = span(0.1, 0.88); if (showing === 'spelt' && Math.abs(X - 0.5) < 0.4 && Math.abs(Y - 0.55) < 0.27) continue;
      ray.setFromCamera(eye.set((free.x + X * free.w) / W * 2 - 1, 1 - (free.y + Y * free.h) / HH * 2, 0), camera);
      const o = ray.ray.origin, d = ray.ray.direction, t = (TOP - o.y) / d.y, x = o.x + d.x * t, z = o.z + d.z * t; if (far(x, z) > 2.95) continue;
      let y = span(0.5, 1.7), s = y / Math.tan(view.el); while (y > 0.3 && far(x + bx * s, z + bz * s) > 3.05) { y *= 0.8; s = y / Math.tan(view.el); }
      return { x: x + bx * s, y, z: z + bz * s };
    }
    return null;
  }
  function festival(t, dt, more) {
    if (more && t > nextUp && !document.hidden) { // somewhere over the map that this screen can actually see
      nextUp = t + (showing === 'spelt' ? span(380, 620) : showing ? span(170, 320) : span(620, 1500));
      const p = openSky(); if (p) fire.launch(p);
    }
    fire.step(dt, gl.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360))); dusk();
  }

  /* ---------- build it ---------- */

  frame(); country(); letterBoard(); furnish(); makeDice(); makeMarker();

  const api = {
    letterBoard, stir, wait, finishAll,
    size(w, h, rect) {
      const same = W === w && HH === h && free.x === rect.x && free.y === rect.y && free.w === rect.w && free.h === rect.h; if (same) return;
      const fresh = W !== w || HH !== h; W = w; HH = h; free = rect;
      if (fresh) { gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      look(0);
    },
    party(on) { // the season: on from New Year's Eve, off by itself afterwards
      if (still || !window.makeFireworks) return; fire = fire || window.makeFireworks(lit.land, small ? 1500 : 3200, (k, big) => { if (showing && hooks.sound) hooks.sound(k, big); });
      if (fest === on) return; fest = on; dusk(); stir(); look(0);
    },
    async newYear(year) { // the big one: fly to the map, write the year over Cairo, then everything at once
      if (!fire || showing) return; const nap = ms => new Promise(r => setTimeout(r, ms)), quarter = Math.PI / 2;
      const to = { az: Math.round(view.az / quarter) * quarter, el: 0.8, x: 0, z: 0 }; to.dist = fits(to, [[-3.2, 0, -3.2], [3.2, 0, -3.2], [-3.2, 0, 3.2], [3.2, 0, 3.2], [0, 2.1, 0]], 4);
      showing = true; hold = now() + 11800; stir(); fly(to, 900); await nap(700);
      [-1.7, 0, 1.7].forEach(x => fire.launch({ x, y: 1.5, z: 0 }, true)); await nap(1150);
      const m = camera.matrixWorld.elements; showing = 'spelt'; fire.spell(String(year), [Math.sin(view.az) * 1.35, 1.5, Math.cos(view.az) * 1.35], [m[0], m[1], m[2]], [m[4], m[5], m[6]], 4.9); await nap(4100);
      showing = true; await nap(1800); for (const x of [-2.2, -1.1, 0, 1.1, 2.2]) { fire.launch({ x, y: span(1.2, 1.9), z: span(-1, 0.6) }, true); await nap(130); }
      await nap(1500); showing = false; hold = 0; dusk(); await look(900);
    },
    night(on) {
      gloom = on;
      sky.color.set(on ? 0xb4c8e6 : 0xffffff).convertSRGBToLinear(); sky.groundColor.set(on ? 0x5f6d86 : 0xffe9c9).convertSRGBToLinear(); sky.intensity = on ? 0.74 : 0.68;
      sun.color.set(on ? 0xbcd2ff : 0xfff1d6).convertSRGBToLinear(); sun.intensity = on ? 0.36 : 0.62; glow.color.set(on ? 0xffd072 : 0x6f93a3); if (!on) glow.color.convertSRGBToLinear();
      if (fire) dusk(); else landGlow.color.copy(glow.color); wake(true);
    },
    pace(k) { pace = k; },
    spin(k) { spin = k; if (k) { stir(); look(0); } },
    set(players, palette) { // lay out the pieces for a new table
      pieces.forEach(p => { scene.remove(p.o); p.o.traverse(m => m.geometry && m.geometry.dispose()); }); colors = palette.slice();
      pieces = players.map((p, i) => { const o = tokenMesh(p.token, palette[i], true); scene.add(o); return { o, token: p.token }; });
    },
    sync(st) {
      seats = st.players.map(p => ({ pos: p.pos, stuck: p.stuck, out: p.out })); built = JSON.parse(JSON.stringify(st.own));
      pieces.forEach((p, i) => { p.o.visible = !st.players[i].out; }); arrange(-1); rebuild();
    },
    follow(p, ms) { const s = seats[p]; if (!s) return Promise.resolve(); goal = { kind: 'follow', at: s.pos, stuck: s.stuck }; return look(ms); },
    all(side, ms) { goal = { kind: 'all', side: side || 0 }; return look(ms); },
    release() { hold = 0; },
    show(i) { // ring the space in play
      marker.visible = i >= 0 && i % 10 !== 0; if (!marker.visible) { wake(); return; }
      const [x, z] = turned(sideOf(i), cellX(i), IN + 0.53); marker.position.set(x, 0, z); marker.rotation.y = -sideOf(i) * Math.PI / 2; wake();
    },
    async roll(d, p) {
      const s = seats[p] || { pos: 0 }, side = goal.kind === 'all' ? goal.side : s.stuck ? 1 : sideOf(s.pos), near = goal.kind === 'all' ? 1.1 : Math.max(-1.6, Math.min(3.2, s.pos % 10 ? cellX(s.pos) : 3.2));
      const jobs = dice.map((m, i) => {
        const [ex, ez] = turned(side, near - 0.34 + i * 0.68 + (Math.random() - 0.5) * 0.12, 3.8 + (Math.random() - 0.5) * 0.3), [sx, sz] = turned(side, near + 3.2 + i * 0.4, 4.6 + i * 0.5);
        const end = new T.Quaternion().setFromEuler(new T.Euler(0, (Math.random() - 0.5) * 1.3 - side * Math.PI / 2, 0)).multiply(new T.Quaternion().setFromEuler(new T.Euler(...FACE[d[i]])));
        const [ax, az] = turned(side, 0.35, -1), axis = new T.Vector3(ax, (Math.random() - 0.5) * 0.5, az).normalize(), spins = 9 + Math.random() * 4 + i;
        m.visible = true;
        return tween(880 + i * 130, (_, k) => {
          const go = out(k); m.position.set(sx + (ex - sx) * go, 0.2 + Math.abs(Math.cos(k * Math.PI * 3.5)) * 1.25 * Math.pow(1 - k, 1.6), sz + (ez - sz) * go);
          m.quaternion.setFromAxisAngle(axis, spins * Math.pow(1 - k, 1.7)).multiply(end);
        });
      });
      if (hooks.sound) hooks.sound('dice');
      await Promise.all(jobs);
    },
    hideDice() { dice.forEach(m => { m.visible = false; }); wake(true); },
    async move(p, from, by, follow) {
      const g = pieces[p]; if (!g) return;
      const n = Math.abs(by), dir = Math.sign(by), quick = n > 12 ? 65 : n > 7 ? 118 : 145; seats[p].stuck = 0; g.o.scale.setScalar(1); api.show(-1);
      for (let k = 1; k <= n; k++) {
        const at = (from + dir * k + 40) % 40; seats[p].pos = at; const [x, z, side] = spot(at, 0, 0, 1), x0 = g.o.position.x, z0 = g.o.position.z, r0 = g.o.rotation.y, dr = wrap(heading(g, side) - r0);
        if (hooks.sound) hooks.sound('step');
        if (follow) { goal = { kind: 'follow', at, stuck: 0 }; const to = target(), f = Object.assign({}, view), da = wrap(to.az - f.az); if (!drag && now() > hold) tween(quick * 1.5, q => { view.az = f.az + da * q; for (const a of ['el', 'dist', 'x', 'z']) view[a] = f[a] + (to[a] - f[a]) * q; view.zoom += (1 - view.zoom) * 0.2; }, q => q); }
        await tween(quick, (_, q) => { g.o.position.set(x0 + (x - x0) * q, 0.01 + Math.sin(q * Math.PI) * 0.16, z0 + (z - z0) * q); g.o.rotation.y = r0 + dr * q; });
        if (hooks.pass) hooks.pass(p, at);
      }
      await arrange(-1, true);
    },
    async jam(p) {
      const g = pieces[p]; if (!g) return; const x0 = g.o.position.x, z0 = g.o.position.z, r0 = g.o.rotation.y; seats[p].pos = 10; seats[p].stuck = 1; api.show(-1);
      const mates = seats.filter((s, i) => s.stuck && i !== p && !s.out).length, [x, z, side] = spot(10, 1, mates, 1), dr = wrap(heading(g, side) - r0) + Math.PI * 2;
      await tween(900, (_, k) => { const q = inOut(k); g.o.position.set(x0 + (x - x0) * q, 0.01 + Math.sin(k * Math.PI) * 2.3, z0 + (z - z0) * q); g.o.rotation.y = r0 + dr * q; });
      await arrange(-1, true);
    },
    free(p) { if (seats[p]) seats[p].stuck = 0; return arrange(-1, true); },
    leave(p) { if (seats[p]) seats[p].out = 1; const g = pieces[p]; if (!g) return Promise.resolve(); return tween(500, k => { g.o.scale.setScalar(Math.max(0.01, 1 - k)); g.o.position.y = k * 0.8; }).then(() => { g.o.visible = false; }); },
    async own(s, p, m) {
      const old = built[s]; if (p < 0) { delete built[s]; rebuild(); return; }
      built[s] = { p, f: old ? old.f : 0, m: m || 0 }; rebuild({ flag: s });
      const b = new M.Bag(), at = plot(s); flagAt(b, built[s], colors[p]); const g = b.mesh(paint); g.position.set(at.x, 0, at.z); g.rotation.y = at.ry; scene.add(g);
      await tween(420, k => { g.position.y = (1 - k) * 1.1; g.scale.setScalar(0.4 + 0.6 * k); }, bounce); scene.remove(g); g.geometry.dispose(); rebuild();
    },
    mort(s, on) { if (built[s]) { built[s].m = on; rebuild(); } },
    async floor(s, f, up) {
      if (!built[s]) return; built[s].f = f; if (!up || !f) { rebuild(); return; }
      rebuild({ s, f: f === 5 ? 0 : f - 1 }); M.reseed(90 + s);
      const b = new M.Bag(), g = new M.Bag(), at = plot(s), c = colors[built[s].p]; if (f === 5) borg(b, g, c); else floorAt(b, g, f - 1, c);
      const o = new T.Group(); o.add(b.mesh(paint)); if (g.p.length) o.add(g.mesh(glow, false)); o.position.set(at.x, 0, at.z); o.rotation.y = at.ry; scene.add(o); if (hooks.sound) hooks.sound('build');
      if (f === 5) await tween(700, k => { o.scale.set(1, Math.max(0.02, k), 1); }, out); else await tween(480, k => { o.position.y = (1 - k) * 1.3; }, bounce);
      scene.remove(o); o.children.forEach(m => m.geometry.dispose()); rebuild();
    },
    portrait(i, color) { // a little picture of a token, for the player list
      const S = 288, s2 = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 10), rt = new T.WebGLRenderTarget(S, S); rt.texture.encoding = T.sRGBEncoding;
      s2.add(new T.HemisphereLight(0xffffff, 0xe8dcc8, 0.75)); const l = new T.DirectionalLight(0xffffff, 0.6); l.position.set(-1, 2, 2.4); s2.add(l);
      const o = tokenMesh(i, color || '#ffffff', false); o.rotation.y = M.TOKENS[i].drives ? -0.62 : -1.15; s2.add(o); const box = new T.Box3().setFromObject(o), mid = box.getCenter(new T.Vector3()), r = box.getSize(new T.Vector3()).length() / 2;
      cam.position.set(mid.x, mid.y + r * 1.9, mid.z + r * 4.35); cam.lookAt(mid);
      const px = new Uint8Array(S * S * 4); gl.setRenderTarget(rt); gl.setClearColor(0x000000, 0); gl.clear(); gl.render(s2, cam); gl.readRenderTargetPixels(rt, 0, 0, S, S, px); gl.setRenderTarget(null); rt.dispose(); o.traverse(m => m.geometry && m.geometry.dispose());
      const c = mk(S, S), g = c.getContext('2d'), im = g.createImageData(S, S); for (let y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4); g.putImageData(im, 0, 0);
      const c2 = mk(96, 96), g2 = c2.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(c, 0, 0, 96, 96); return c2.toDataURL('image/png');
    }
  };
  api.night(false);
  return api;
};
})();
