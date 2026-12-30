/* Haiku: everything that is modelled, built from simple solids.
   A Bag gathers many small shapes into one mesh, so the whole country draws in a few calls. */
(function () {
'use strict';
const T = window.THREE;
if (!T) return;

const tint = hex => new T.Color(hex).convertSRGBToLinear();
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = a => a[Math.floor(rnd() * a.length)];

/* ---------- Bag ---------- */

const UP = new T.Vector3(1, 1, 1), tmpV = new T.Vector3(), tmpN = new T.Matrix3(), tmpE = new T.Euler(), tmpQ = new T.Quaternion();
class Bag {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = new T.Matrix4(); }
  at(x, y, z, ry, fn, s) { // draw fn() somewhere else, turned by ry, scaled by s
    const keep = this.m.clone(), k = s || 1;
    this.m.multiply(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry || 0, 0)), new T.Vector3(k, k, k)));
    fn(this);
    this.m = keep;
    return this;
  }
  add(geo, color, x, y, z, rx, ry, rz, sx, sy, sz) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal;
    const m = new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0),
      tmpQ.setFromEuler(tmpE.set(rx || 0, ry || 0, rz || 0)), sx ? new T.Vector3(sx, sy || sx, sz || sx) : UP);
    m.premultiply(this.m); tmpN.getNormalMatrix(m);
    const c = color.isColor ? color : tint(color);
    for (let i = 0; i < P.count; i++) {
      tmpV.fromBufferAttribute(P, i).applyMatrix4(m); this.p.push(tmpV.x, tmpV.y, tmpV.z);
      tmpV.fromBufferAttribute(N, i).applyMatrix3(tmpN).normalize(); this.n.push(tmpV.x, tmpV.y, tmpV.z);
      this.c.push(c.r, c.g, c.b);
    }
    return this;
  }
  /* y is always the underside, which makes stacking easy */
  box(w, h, d, color, x, y, z, ry, rx, rz) { return this.add(new T.BoxGeometry(w, h, d), color, x, (y || 0) + h / 2, z, rx, ry, rz); }
  soft(w, h, d, r, color, x, y, z, ry, rx, rz) { return this.add(softBox(w, h, d, r), color, x, (y || 0) + h / 2, z, rx, ry, rz); }
  cyl(top, bottom, h, color, x, y, z, seg, rx, rz) { return this.add(new T.CylinderGeometry(top, bottom, h, seg || 14), color, x, (y || 0) + h / 2, z, rx, 0, rz); }
  ball(r, color, x, y, z, sx, sy, sz, seg) { return this.add(new T.SphereGeometry(r, seg || 14, Math.max(6, (seg || 14) - 4)), color, x, y, z, 0, 0, 0, sx || 1, sy || sx || 1, sz || sx || 1); }
  bar(x1, y1, z1, x2, y2, z2, r, color) { // a thin rod between two points
    const a = new T.Vector3(x1, y1, z1), b = new T.Vector3(x2, y2, z2), g = new T.CylinderGeometry(r, r, a.distanceTo(b), 5);
    const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    return this.add(g, color, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, e.x, e.y, e.z);
  }
  geo() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    return g;
  }
  mesh(mat, shadow) { const m = new T.Mesh(this.geo(), mat); if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; } return m; }
}

/* a box with rounded edges; faces keep flat uvs so dice can carry pips */
function softBox(w, h, d, r) {
  const g = new T.BoxGeometry(w, h, d, 5, 5, 5), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
  const size = [w, h, d], v = new T.Vector3(), c = new T.Vector3(), face = new T.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); face.fromBufferAttribute(N, i);
    ['x', 'y', 'z'].forEach((k, j) => {
      const s = size[j], n = Math.round((v[k] / s + 0.5) * 5);
      v[k] = [-s / 2, -s / 2 + r * 0.45, -s / 2 + r, s / 2 - r, s / 2 - r * 0.45, s / 2][n];
      c[k] = Math.max(-s / 2 + r, Math.min(s / 2 - r, v[k]));
    });
    if (Math.abs(face.x) > 0.5) U.setXY(i, v.z / d + 0.5, v.y / h + 0.5);
    else if (Math.abs(face.y) > 0.5) U.setXY(i, v.x / w + 0.5, v.z / d + 0.5);
    else U.setXY(i, v.x / w + 0.5, v.y / h + 0.5);
    v.sub(c).normalize(); N.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(r).add(c); P.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/* ---------- street furniture ---------- */

const BRICK = ['#b4563a', '#a94d34', '#bd6243', '#a55338'], CONCRETE = '#b8b2a6';
const PLASTER = ['#ecdcc0', '#e6cfa9', '#f0e6d4', '#dcc3a0', '#e9c7b2', '#d6d3c6', '#efd9a8'];
const glass = () => { const v = pick([0.12, 0.4, 0.7, 0.85, 1]); return new T.Color(v, v, v); };

function dish(b, x, y, z, s, ry) {
  b.at(x, y, z, ry, q => { q.bar(0, 0, 0, 0, 0.05, 0, 0.005, '#8a8f90'); q.add(new T.SphereGeometry(0.045, 10, 4, 0, Math.PI * 2, 0, 0.9), '#eef0ee', 0, 0.075, -0.012, -0.75, 0, 0); }, s);
}
function tank(b, x, y, z, s) { b.at(x, y, z, 0, q => { q.cyl(0.032, 0.032, 0.055, '#dfe6e6', 0, 0.02, 0, 10); q.box(0.05, 0.02, 0.05, '#8b8478', 0, 0, 0); }, s); }
function laundry(b, x, y, z, w, ry) {
  b.at(x, y, z, ry, q => {
    q.bar(-w / 2, 0, 0, w / 2, 0, 0, 0.003, '#d8d8d8');
    for (let i = 0; i < 4; i++) q.box(w * 0.17, 0.045, 0.006, pick(['#e4e8ea', '#d94f3d', '#3d79b8', '#f2c12e', '#5aa06b', '#e58bb0']), -w * 0.36 + i * w * 0.24, -0.046, 0);
  });
}
function windows(g, w, d, y, h, cols, side, z0) { // one floor of windows on all four faces
  const ww = Math.min(0.05, w / cols * 0.5), hh = h * 0.45;
  for (let i = 0; i < cols; i++) {
    const x = (i + 0.5) / cols * w - w / 2;
    g.box(ww, hh, 0.006, glass(), x, y + h * 0.28, d / 2); g.box(ww, hh, 0.006, glass(), x, y + h * 0.28, -d / 2);
  }
  const n = Math.max(1, side);
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) / n * d - d / 2;
    g.box(0.006, hh, ww, glass(), w / 2, y + h * 0.28, z); g.box(0.006, hh, ww, glass(), -w / 2, y + h * 0.28, z);
  }
}
/* the red-brick building that is never quite finished */
function brickHouse(b, g, x, z, w, d, floors, ry) {
  b.at(x, 0, z, ry, () => g.at(x, 0, z, ry, () => {
    const h = 0.1, c = pick(BRICK);
    for (let f = 0; f < floors; f++) {
      b.box(w, h - 0.012, d, f === floors - 1 && rnd() < 0.4 ? pick(BRICK) : c, 0, f * h, 0);
      b.box(w + 0.014, 0.014, d + 0.014, CONCRETE, 0, (f + 1) * h - 0.013, 0);
      for (const i of [-1, 1]) for (const j of [-1, 1]) b.box(0.018, h, 0.018, CONCRETE, i * w / 2, f * h, j * d / 2);
      windows(g, w, d + 0.004, f * h, h, Math.max(2, Math.round(w / 0.11)), Math.max(1, Math.round(d / 0.13)));
    }
    const top = floors * h;
    for (const i of [-1, 1]) for (const j of [-1, 1]) b.bar(i * w * 0.47, top, j * d * 0.47, i * w * 0.47, top + 0.05, j * d * 0.47, 0.004, '#7c4a34');
    if (rnd() < 0.8) dish(b, -w * 0.25, top, d * 0.15, 0.8, rnd() * 0.6);
    if (rnd() < 0.5) dish(b, w * 0.1, top, d * 0.25, 0.7, rnd() * 0.6);
    if (rnd() < 0.5) tank(b, w * 0.28, top, -d * 0.2, 0.8);
    if (rnd() < 0.4) laundry(b, 0, top + 0.06, 0, w * 0.8, 0);
  }));
}
function flats(b, g, x, z, w, d, floors, ry, color) {
  b.at(x, 0, z, ry, () => g.at(x, 0, z, ry, () => {
    const h = 0.095, c = color || pick(PLASTER);
    b.box(w, floors * h, d, c, 0, 0, 0);
    b.box(w + 0.02, 0.018, d + 0.02, '#cfc4ae', 0, floors * h, 0);
    for (let f = 0; f < floors; f++) {
      windows(g, w, d, f * h, h, Math.max(2, Math.round(w / 0.1)), Math.max(1, Math.round(d / 0.12)));
      if (f) b.box(w * 0.5, 0.012, d + 0.05, '#c9bda5', 0, f * h, 0);
    }
    const top = floors * h + 0.018;
    dish(b, -w * 0.2, top, d * 0.2, 0.7, rnd()); if (rnd() < 0.6) dish(b, w * 0.2, top, d * 0.1, 0.7, rnd());
    if (rnd() < 0.6) tank(b, w * 0.22, top, -d * 0.2, 0.8);
  }));
}
function villa(b, g, x, z, ry, roof) {
  b.at(x, 0, z, ry, () => g.at(x, 0, z, ry, () => {
    b.box(0.15, 0.09, 0.12, '#f7f0e2', 0, 0, 0); b.box(0.09, 0.05, 0.12, '#f1e6d0', -0.03, 0.09, 0);
    b.box(0.165, 0.012, 0.135, roof || '#c9673f', 0, 0.09, 0);
    g.box(0.035, 0.045, 0.004, glass(), 0.035, 0.025, 0.061); g.box(0.035, 0.045, 0.004, glass(), -0.035, 0.025, 0.061);
  }));
}
function palm(b, x, z, s, lean) {
  b.at(x, 0, z, rnd() * 6, q => {
    q.add(new T.CylinderGeometry(0.012, 0.02, 0.3, 6), '#8f6b45', 0.01, 0.15, 0, 0, 0, -(lean || 0.08));
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; q.add(new T.ConeGeometry(0.03, 0.16, 4), i % 2 ? '#3f8f4c' : '#4da45a', 0.025 + Math.cos(a) * 0.065, 0.3, Math.sin(a) * 0.065, Math.sin(a) * 1.9, 0, -Math.cos(a) * 1.9, 1, 1, 0.35); }
    q.ball(0.02, '#a4562b', 0.03, 0.285, 0, 1, 1, 1, 6);
  }, s || 1);
}
function tree(b, x, z, s) { b.at(x, 0, z, rnd() * 6, q => { q.cyl(0.01, 0.014, 0.07, '#7a5a3c', 0, 0, 0, 5); q.ball(0.055, pick(['#4b9a57', '#3d8a4d', '#5bab62']), 0, 0.1, 0, 1, 0.85, 1, 7); q.ball(0.035, '#57a563', 0.035, 0.085, 0.02, 1, 0.9, 1, 6); }, s || 1); }
function umbrella(b, x, z, c, s) {
  b.at(x, 0, z, rnd() * 3, q => {
    q.cyl(0.004, 0.004, 0.13, '#f3efe6', 0, 0, 0, 5);
    for (let i = 0; i < 8; i++) q.add(new T.ConeGeometry(0.075, 0.045, 1 * 3, 1, false, i / 8 * Math.PI * 2, Math.PI / 4), i % 2 ? '#ffffff' : c, 0, 0.14, 0);
    q.box(0.035, 0.012, 0.09, '#fdf6e6', 0.07, 0.008, 0.02, 0.3);
  }, s || 1);
}
function car(b, x, z, ry, c, s, y) {
  if (s < 0.5) return b.at(x, y || 0, z, ry, q => { q.box(0.17, 0.05, 0.08, c, 0, 0.01, 0); q.box(0.09, 0.034, 0.068, '#3a4a52', -0.008, 0.06, 0); q.box(0.07, 0.006, 0.06, c, -0.008, 0.094, 0); }, s); // far away: three boxes will do
  b.at(x, y || 0, z, ry, q => {
    q.soft(0.17, 0.045, 0.08, 0.012, c, 0, 0.014, 0); q.soft(0.09, 0.036, 0.068, 0.012, '#3a4a52', -0.008, 0.056, 0); q.box(0.07, 0.006, 0.06, c, -0.008, 0.09, 0);
    for (const i of [-1, 1]) for (const j of [-1, 1]) q.add(new T.CylinderGeometry(0.017, 0.017, 0.012, 8), '#22282b', i * 0.05, 0.017, j * 0.038, Math.PI / 2, 0, 0);
  }, s || 1);
}
const CAR_COLORS = ['#f4f4f0', '#d7dadb', '#c23f31', '#2f6db0', '#25303a', '#f0c33a', '#8ea3a8', '#e9e2d2', '#7a2e2a'];

function mosque(b, x, z, ry) {
  b.at(x, 0, z, ry, q => {
    q.box(0.3, 0.13, 0.26, '#f0e4cb', 0, 0, 0); q.box(0.32, 0.018, 0.28, '#d9c6a0', 0, 0.13, 0);
    q.cyl(0.085, 0.085, 0.045, '#eadbbd', 0, 0.148, 0, 16); q.ball(0.088, '#5fa9a4', 0, 0.193, 0, 1, 1.05, 1, 16); q.bar(0, 0.28, 0, 0, 0.33, 0, 0.004, '#d9a93a');
    for (const i of [-1, 1]) {
      q.cyl(0.022, 0.028, 0.34, '#f0e4cb', i * 0.15, 0, 0.12, 8); q.cyl(0.036, 0.03, 0.02, '#d9c6a0', i * 0.15, 0.3, 0.12, 8);
      q.cyl(0.017, 0.02, 0.09, '#f0e4cb', i * 0.15, 0.32, 0.12, 8); q.ball(0.021, '#5fa9a4', i * 0.15, 0.42, 0.12, 1, 1.4, 1, 8);
    }
    q.box(0.07, 0.085, 0.01, '#6b4a31', 0, 0, 0.131);
  });
}
function church(b, x, z, ry) {
  b.at(x, 0, z, ry, q => {
    q.box(0.2, 0.14, 0.26, '#f3ead7', 0, 0, 0); q.ball(0.07, '#d8c39a', 0, 0.15, -0.03, 1, 0.9, 1, 14);
    for (const i of [-1, 1]) {
      q.box(0.06, 0.25, 0.06, '#efe3ca', i * 0.075, 0, 0.12); q.ball(0.034, '#c99b55', i * 0.075, 0.255, 0.12, 1, 1, 1, 10);
      q.bar(i * 0.075, 0.28, 0.12, i * 0.075, 0.345, 0.12, 0.004, '#8d6a35'); q.bar(i * 0.075 - 0.017, 0.322, 0.12, i * 0.075 + 0.017, 0.322, 0.12, 0.004, '#8d6a35');
    }
    q.box(0.05, 0.08, 0.008, '#6b4a31', 0, 0, 0.131);
  });
}
/* wooden pigeon loft, the kind that stands on half the roofs in Cairo */
function pigeonLoft(b, x, y, z, s) {
  b.at(x, y, z, 0, q => {
    for (const i of [-1, 1]) for (const j of [-1, 1]) q.box(0.012, 0.24, 0.012, '#8d6239', i * 0.045, 0, j * 0.045);
    q.box(0.12, 0.012, 0.12, '#9c6e42', 0, 0.1, 0); q.box(0.11, 0.07, 0.11, '#d8493a', 0, 0.16, 0); q.box(0.112, 0.018, 0.112, '#f3d34b', 0, 0.185, 0); q.box(0.14, 0.012, 0.14, '#8d6239', 0, 0.235, 0);
    q.bar(0, 0.24, 0, 0, 0.33, 0, 0.004, '#8d6239'); q.box(0.05, 0.03, 0.004, '#ffffff', 0.027, 0.3, 0);
  }, s || 1);
}
function crane(b, x, z, h, ry) { // returns nothing; the arm is part of the picture
  b.at(x, 0, z, ry, q => {
    const c = '#f2b51f';
    q.box(0.05, 0.02, 0.05, '#8a8f90', 0, 0, 0); q.box(0.024, h, 0.024, c, 0, 0, 0);
    q.box(0.62, 0.018, 0.018, c, 0.14, h, 0); q.box(0.05, 0.035, 0.04, '#7f8587', -0.14, h - 0.025, 0); q.box(0.034, 0.035, 0.034, '#f7f7f2', 0.02, h - 0.03, 0.02);
    q.bar(0, h, 0, 0, h + 0.09, 0, 0.006, c); q.bar(0, h + 0.09, 0, 0.38, h + 0.012, 0, 0.003, '#6d7375'); q.bar(0, h + 0.09, 0, -0.15, h + 0.012, 0, 0.003, '#6d7375');
    q.bar(0.33, h, 0, 0.33, h - 0.22, 0, 0.003, '#6d7375'); q.box(0.05, 0.02, 0.03, BRICK[0], 0.33, h - 0.24, 0);
  });
}

/* ---------- the tokens ---------- */

const wheel = (q, x, y, z, r, w) => { q.add(new T.CylinderGeometry(r, r, w, 12), '#20262a', x, y, z, Math.PI / 2, 0, 0); q.add(new T.CylinderGeometry(r * 0.45, r * 0.45, w + 0.006, 10), '#c9cfd1', x, y, z, Math.PI / 2, 0, 0); };

const TOKENS = [
  { key: 'tuktuk', name: 'Tuk-tuk', drives: 1, make(q) {
    q.soft(0.44, 0.06, 0.24, 0.02, '#1d2226', 0, 0.045, 0);
    q.soft(0.17, 0.13, 0.245, 0.025, '#1d2226', -0.13, 0.08, 0); q.box(0.172, 0.022, 0.25, '#f6c21c', -0.13, 0.13, 0);
    q.soft(0.1, 0.15, 0.17, 0.03, '#1d2226', 0.165, 0.07, 0); q.box(0.104, 0.02, 0.174, '#f6c21c', 0.165, 0.12, 0);
    q.soft(0.12, 0.05, 0.2, 0.015, '#b4322a', -0.07, 0.11, 0); q.soft(0.035, 0.11, 0.2, 0.012, '#b4322a', -0.135, 0.17, 0);
    q.box(0.01, 0.1, 0.17, '#a9d2dc', 0.135, 0.215, 0, 0, 0, 0.22);
    for (const j of [-1, 1]) { q.bar(0.16, 0.2, j * 0.095, 0.1, 0.36, j * 0.1, 0.007, '#f6c21c'); q.bar(-0.2, 0.18, j * 0.11, -0.2, 0.36, j * 0.11, 0.007, '#f6c21c'); }
    q.soft(0.36, 0.045, 0.27, 0.02, '#f6c21c', -0.05, 0.345, 0); q.soft(0.03, 0.15, 0.24, 0.01, '#f6c21c', -0.215, 0.2, 0); q.box(0.012, 0.07, 0.15, '#8fbecb', -0.232, 0.25, 0);
    q.ball(0.026, '#fff3c0', 0.218, 0.155, 0, 1, 1, 1, 10); wheel(q, 0.18, 0.045, 0, 0.045, 0.035); wheel(q, -0.14, 0.045, 0.115, 0.045, 0.03); wheel(q, -0.14, 0.045, -0.115, 0.045, 0.03);
  } },
  { key: 'microbus', name: 'Microbus', drives: 1, make(q) {
    q.soft(0.52, 0.24, 0.235, 0.035, '#f6f6f1', 0, 0.05, 0); q.box(0.505, 0.035, 0.24, '#1f6fc0', 0, 0.115, 0); q.box(0.505, 0.012, 0.24, '#e4572e', 0, 0.156, 0);
    q.box(0.37, 0.075, 0.24, '#263a44', -0.045, 0.185, 0); for (const x of [-0.14, -0.03, 0.08]) q.box(0.014, 0.078, 0.243, '#f6f6f1', x, 0.184, 0);
    q.box(0.012, 0.085, 0.19, '#263a44', 0.256, 0.175, 0); q.box(0.008, 0.03, 0.16, '#c7cdd0', 0.26, 0.08, 0);
    for (const j of [-1, 1]) q.ball(0.02, '#fff3c0', 0.255, 0.1, j * 0.085, 0.6, 1, 1, 8);
    for (const x of [-0.18, 0, 0.14]) q.box(0.01, 0.02, 0.2, '#7f8587', x, 0.29, 0); for (const j of [-1, 1]) q.box(0.36, 0.01, 0.01, '#7f8587', -0.02, 0.31, j * 0.095);
    q.soft(0.12, 0.07, 0.14, 0.02, '#a4562b', -0.12, 0.312, 0); q.soft(0.1, 0.055, 0.1, 0.02, '#2f8f8a', 0.03, 0.312, 0.02); q.soft(0.07, 0.04, 0.09, 0.015, '#e9c14b', -0.12, 0.38, 0.01);
    for (const x of [-0.16, 0.16]) for (const j of [-1, 1]) wheel(q, x, 0.048, j * 0.105, 0.048, 0.03);
  } },
  { key: 'taxi', name: 'Old taxi', drives: 1, make(q) {
    q.soft(0.5, 0.1, 0.22, 0.025, '#191d20', 0, 0.05, 0);
    for (const i of [-1, 1]) q.soft(0.13, 0.095, 0.226, 0.022, '#f7f7f3', i * 0.188, 0.05, 0);
    q.soft(0.27, 0.09, 0.19, 0.03, '#191d20', -0.02, 0.14, 0); q.box(0.2, 0.05, 0.194, '#b6d7df', -0.02, 0.155, 0); q.box(0.012, 0.052, 0.198, '#191d20', -0.02, 0.154, 0);
    q.box(0.01, 0.05, 0.15, '#b6d7df', 0.112, 0.155, 0, 0, 0, 0.35); q.box(0.01, 0.05, 0.15, '#b6d7df', -0.152, 0.155, 0, 0, 0, -0.35);
    q.soft(0.06, 0.04, 0.1, 0.01, '#f6c21c', -0.01, 0.228, 0);
    for (const j of [-1, 1]) { q.ball(0.02, '#fff3c0', 0.248, 0.105, j * 0.075, 0.6, 1, 1, 8); q.box(0.008, 0.02, 0.03, '#c5382b', -0.252, 0.09, j * 0.075); }
    q.box(0.02, 0.02, 0.21, '#c7cdd0', 0.25, 0.055, 0); q.box(0.02, 0.02, 0.21, '#c7cdd0', -0.25, 0.055, 0); q.box(0.006, 0.025, 0.09, '#c7cdd0', 0.255, 0.09, 0);
    for (const x of [-0.16, 0.16]) for (const j of [-1, 1]) wheel(q, x, 0.045, j * 0.1, 0.045, 0.03);
  } },
  { key: 'koshary', name: 'Koshary', make(q) {
    q.cyl(0.215, 0.14, 0.13, '#d9dee0', 0, 0.02, 0, 22); q.cyl(0.13, 0.13, 0.02, '#b8bfc2', 0, 0, 0, 22); q.cyl(0.222, 0.222, 0.012, '#eef1f2', 0, 0.143, 0, 22);
    q.ball(0.2, '#b47a43', 0, 0.145, 0, 1, 0.42, 1, 18);
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = 0.05 + rnd() * 0.13; q.add(new T.CylinderGeometry(0.014, 0.014, 0.05, 6), pick(['#f3cf74', '#f7da8c', '#ecc05c']), Math.cos(a) * r, 0.225 - r * r * 2.1, Math.sin(a) * r, 1.3, rnd() * 3, rnd() * 3); }
    q.ball(0.1, '#cf321d', 0.01, 0.215, 0.01, 1.05, 0.38, 0.95, 14);
    for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, r = rnd() * 0.09; q.add(new T.TorusGeometry(0.018, 0.005, 4, 7), pick(['#6b3417', '#84451f', '#542910']), Math.cos(a) * r, 0.258, Math.sin(a) * r, rnd() * 3, rnd() * 3, 0); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28 + rnd() * 0.4; q.ball(0.018, '#e9c878', Math.cos(a) * 0.14, 0.2, Math.sin(a) * 0.14, 1, 1, 1, 7); }
    q.bar(0.08, 0.2, -0.1, 0.25, 0.33, -0.19, 0.008, '#e3e7e8');
  } },
  { key: 'tea', name: 'Glass of tea', make(q, extra) {
    q.cyl(0.2, 0.12, 0.022, '#fbfbf6', 0, 0, 0, 24); q.cyl(0.205, 0.2, 0.008, '#d9493a', 0, 0.022, 0, 24);
    q.cyl(0.098, 0.082, 0.21, '#6f1d09', 0, 0.036, 0, 20); q.cyl(0.099, 0.099, 0.004, '#9c3512', 0, 0.246, 0, 20);
    extra.cyl(0.118, 0.096, 0.3, '#ffffff', 0, 0.026, 0, 22);
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; q.ball(0.04, i % 2 ? '#3e9a4d' : '#56b061', Math.cos(a) * 0.045, 0.285 + (i % 3) * 0.018, Math.sin(a) * 0.045, 1, 0.35, 0.6, 7); }
    q.bar(0, 0.25, 0, 0.005, 0.36, 0.01, 0.006, '#3e9a4d'); q.ball(0.03, '#56b061', 0.005, 0.37, 0.01, 0.7, 1, 0.7, 7);
    q.box(0.035, 0.035, 0.035, '#ffffff', 0.145, 0.03, 0.06, 0.4); q.box(0.035, 0.035, 0.035, '#f3f3ee', 0.13, 0.03, -0.075, 1);
  } },
  { key: 'cat', name: 'Street cat', make(q) {
    const o = '#e58d3a', d = '#bd6420', w = '#fbf3e4';
    q.ball(0.12, o, -0.05, 0.13, 0, 1.05, 1.1, 0.95, 16); q.ball(0.09, o, 0.02, 0.19, 0, 0.95, 1.25, 0.9, 14); q.ball(0.065, w, 0.062, 0.185, 0, 0.7, 1.25, 0.8, 12);
    q.ball(0.098, o, 0.05, 0.345, 0, 1, 0.92, 1.05, 16); q.ball(0.042, w, 0.127, 0.32, 0, 0.8, 0.7, 1.2, 10); q.ball(0.012, '#d56a6a', 0.163, 0.334, 0, 1, 0.8, 1, 6);
    for (const j of [-1, 1]) {
      q.add(new T.ConeGeometry(0.036, 0.075, 4), o, 0.04, 0.445, j * 0.055, j * 0.2, 0.7, 0); q.add(new T.ConeGeometry(0.02, 0.045, 4), '#f3b7a0', 0.052, 0.438, j * 0.055, j * 0.2, 0.7, 0);
      q.ball(0.02, '#cfe36a', 0.13, 0.362, j * 0.044, 0.7, 1, 1, 8); q.ball(0.011, '#1c1a17', 0.143, 0.362, j * 0.045, 0.6, 1.3, 0.7, 6);
      q.cyl(0.028, 0.03, 0.13, o, 0.09, 0.01, j * 0.045, 8); q.ball(0.034, w, 0.105, 0.022, j * 0.045, 1.2, 0.7, 1, 8); q.ball(0.055, o, -0.02, 0.055, j * 0.09, 1.3, 0.9, 0.8, 10);
    }
    for (let i = 0; i < 9; i++) { const a = 2.3 + i * 0.3; q.ball(0.028, i > 6 ? w : i % 3 === 1 ? d : o, -0.03 + Math.cos(a) * 0.17, 0.035, Math.sin(a) * 0.15, 1.2, 1, 1.2, 8); }
    for (const y of [0.13, 0.19]) q.add(new T.TorusGeometry(0.106 - (y - 0.13) * 0.2, 0.01, 5, 12, 2.4), d, -0.055, y, 0, Math.PI / 2, 0, 1.95);
    for (const j of [-0.03, 0, 0.03]) q.box(0.05, 0.012, 0.01, d, 0.045, 0.424 - Math.abs(j) * 0.3, j);
  } },
  { key: 'anbouba', name: 'Anbouba', make(q) {
    const c = '#4f93ad';
    q.cyl(0.115, 0.125, 0.035, '#37677a', 0, 0, 0, 20); q.cyl(0.142, 0.142, 0.17, c, 0, 0.085, 0, 24); q.ball(0.142, c, 0, 0.087, 0, 1, 0.42, 1, 20); q.ball(0.142, c, 0, 0.253, 0, 1, 0.5, 1, 20);
    q.cyl(0.1435, 0.1435, 0.045, '#f3f0e4', 0, 0.15, 0, 24); q.cyl(0.1437, 0.1437, 0.01, '#d9493a', 0, 0.167, 0, 24);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.28 + 0.5; q.bar(Math.cos(a) * 0.075, 0.3, Math.sin(a) * 0.075, Math.cos(a) * 0.085, 0.39, Math.sin(a) * 0.085, 0.01, '#37677a'); }
    q.add(new T.TorusGeometry(0.086, 0.013, 8, 22), '#37677a', 0, 0.395, 0, Math.PI / 2, 0, 0);
    q.cyl(0.022, 0.026, 0.05, '#d3a63c', 0, 0.315, 0, 8); q.box(0.07, 0.014, 0.02, '#d3a63c', 0, 0.363, 0);
    q.bar(0.12, 0.42, 0.1, 0.2, 0.25, 0.16, 0.011, '#aeb6b9');
  } },
  { key: 'fulcart', name: 'Ful cart', drives: 1, make(q) {
    q.soft(0.4, 0.11, 0.21, 0.012, '#c8352a', 0, 0.12, 0); q.box(0.404, 0.022, 0.214, '#f6c21c', 0, 0.13, 0); q.box(0.404, 0.014, 0.214, '#2a7fb8', 0, 0.2, 0); q.soft(0.44, 0.018, 0.24, 0.006, '#d9dee0', 0, 0.23, 0);
    for (const x of [-0.13, 0, 0.13]) q.add(new T.BoxGeometry(0.045, 0.045, 0.218), '#fff6df', x, 0.177, 0, 0, 0, Math.PI / 4);
    q.ball(0.082, '#c1753a', 0.08, 0.3, 0, 1, 0.95, 1, 16); q.cyl(0.036, 0.05, 0.06, '#b5672f', 0.08, 0.355, 0, 14); q.cyl(0.045, 0.045, 0.012, '#dfa05f', 0.08, 0.415, 0, 14);
    for (let i = 0; i < 4; i++) q.cyl(0.04, 0.04, 0.012, '#e0b26c', -0.1, 0.248 + i * 0.013, 0.03, 12); q.cyl(0.025, 0.025, 0.045, '#4f9f55', -0.04, 0.248, -0.06, 10);
    for (const x of [-0.19, 0.19]) for (const j of [-1, 1]) q.box(0.012, 0.29, 0.012, '#8d6239', x, 0.24, j * 0.1);
    for (let i = 0; i < 8; i++) { const x = -0.19 + i * 0.0545; q.box(0.055, 0.012, 0.27, i % 2 ? '#ffffff' : '#2f9a8f', x, 0.53, 0); for (const j of [-1, 1]) q.box(0.055, 0.035, 0.008, i % 2 ? '#ffffff' : '#2f9a8f', x, 0.497, j * 0.133); }
    for (const j of [-1, 1]) { wheel(q, 0.06, 0.085, j * 0.125, 0.085, 0.02); q.bar(-0.2, 0.17, j * 0.08, -0.3, 0.2, j * 0.08, 0.008, '#8d6239'); }
    q.box(0.012, 0.12, 0.012, '#8d6239', -0.17, 0, 0);
  } }
];

window.Models = { Bag, softBox, tint, rnd, pick, reseed: n => { seed = n; }, dish, tank, laundry, windows, glass, brickHouse, flats, villa, palm, tree, umbrella, car,
  mosque, church, pigeonLoft, crane, TOKENS, CAR_COLORS, BRICK, CONCRETE, PLASTER };
})();
