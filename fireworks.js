/* Haiku: fireworks for New Year. Only the sparks live here; scene.js decides where and when.
   One cloud of points, redrawn each frame, so a full sky costs a single draw. */
(function () {
'use strict';
const T = window.THREE;
if (!T) return;

const GOLD = [1, 0.7, 0.24], HUES = [GOLD, [1, 0.26, 0.16], [0.2, 0.95, 0.78], [1, 0.36, 0.72], [0.4, 0.58, 1], [0.58, 1, 0.36], [1, 0.93, 0.8]];
const any = a => a[Math.floor(Math.random() * a.length)], span = (a, b) => a + Math.random() * (b - a);

window.makeFireworks = function (parent, MAX, hear) {
  const pos = new Float32Array(MAX * 3), tint = new Float32Array(MAX * 3), size = new Float32Array(MAX), geo = new T.BufferGeometry();
  const at = (name, a, n) => { const b = new T.BufferAttribute(a, n); b.setUsage(T.DynamicDrawUsage); geo.setAttribute(name, b); return b; };
  const bufs = [at('position', pos, 3), at('tint', tint, 3), at('size', size, 1)];
  const mat = new T.ShaderMaterial({
    uniforms: { k: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec3 tint; attribute float size; uniform float k; varying vec3 v; void main() { v = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = max(1.5, size * k / -p.z); }',
    fragmentShader: 'varying vec3 v; void main() { float d = 1.0 - min(1.0, length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(v * (d * 1.5 + pow(d, 6.0) * 1.6), d); }'
  });
  const cloud = new T.Points(geo, mat); cloud.frustumCulled = false; cloud.renderOrder = 5; cloud.visible = false; parent.add(cloud);

  let sparks = [], rockets = []; const glow = [0, 0, 0];
  const spark = (x, y, z, vx, vy, vz, life, hue, more) => { if (sparks.length < MAX) sparks.push(Object.assign({ x, y, z, vx, vy, vz, life, hue, age: 0, size: 0.1, drag: 3, fall: 0.5, tail: 0, shy: Math.random() * 6 }, more)); };
  const flash = (hue, k) => { for (let i = 0; i < 3; i++) glow[i] = Math.min(1, glow[i] + hue[i] * k); };

  function burst(x, y, z, big) {
    const kind = Math.random(), a = any(HUES), b = any(HUES), v = big ? 2.9 : span(1.8, 2.3), n = big ? 130 : 78;
    const ball = (hue, speed, count, more) => { for (let i = 0; i < count; i++) { const u = span(-1, 1), t = span(0, 6.283), r = Math.sqrt(1 - u * u), s = speed * span(0.88, 1.04); spark(x, y, z, Math.cos(t) * r * s, u * s, Math.sin(t) * r * s, span(0.95, 1.5), hue, more); } };
    if (kind < 0.42) ball(a, v, n, { tail: 2 });
    else if (kind < 0.62) { ball(a, v, Math.round(n * 0.65), { tail: 2 }); ball(b, v * 0.5, Math.round(n * 0.4), { size: 0.12 }); }
    else if (kind < 0.8) ball(GOLD, v * 0.9, n, { life: span(1.7, 2.1), drag: 2.4, fall: 0.95, tail: 2, blink: 1 });          // willow
    else { const tx = span(-0.7, 0.7), tz = span(-0.7, 0.7); for (let i = 0; i < 46; i++) { const t = i / 46 * 6.283, s = v * 1.05; spark(x, y, z, Math.cos(t) * s, (Math.cos(t) * tx + Math.sin(t) * tz) * s, Math.sin(t) * s, 1.25, a, { tail: 2, size: 0.12 }); } ball(b, v * 0.42, 24); }
    flash(a, big ? 0.9 : 0.5); if (hear) hear('boom', big);
  }

  return {
    glow,
    get busy() { return sparks.length > 0 || rockets.length > 0; },
    launch(p, big) { rockets.push({ p, big, t: 0, T: span(0.42, 0.62), x: p.x + span(-0.25, 0.25), z: p.z + span(-0.1, 0.25) }); },
    /* sparks fly out of one point and settle into the shape of some lettering, facing whoever is looking */
    spell(text, c, right, up, wide) {
      const w = 240, h = 76, k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d');
      g.font = '900 78px Cairo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const fit = Math.min(1, (w - 6) / g.measureText(text).width); g.translate(w / 2, h / 2 + 3); g.scale(fit, fit); g.fillText(text, 0, 0);
      const d = g.getImageData(0, 0, w, h).data, hold = 3.9;
      for (let y = 1; y < h; y += 3) for (let x = 1 + (y % 6 > 2 ? 1.5 : 0); x < w; x += 3) {
        if (d[(y * w + Math.round(x)) * 4 + 3] < 128) continue;
        const u = (x / w - 0.5) * wide, v = (0.5 - y / h) * wide * h / w, to = [0, 1, 2].map(i => c[i] + right[i] * u + up[i] * v + span(-0.008, 0.008));
        spark(c[0], c[1], c[2], 0, 0, 0, hold + span(0.7, 1.4), x / w < 0.5 ? GOLD : [1, 0.86, 0.5], { to, from: c.slice(), hold, size: 0.108, drag: 1.4, fall: 0.8, blink: 0.35 });
      }
      flash(GOLD, 1.1); if (hear) hear('boom', true);
    },
    step(dt, k) {
      mat.uniforms.k.value = k; for (let i = 0; i < 3; i++) glow[i] *= Math.exp(-4.5 * dt);
      rockets = rockets.filter(r => {
        r.t += dt; const q = Math.min(1, r.t / r.T), e = 1 - (1 - q) * (1 - q), x = r.x + (r.p.x - r.x) * e, y = 0.08 + (r.p.y - 0.08) * e, z = r.z + (r.p.z - r.z) * e;
        spark(x, y, z, 0, 0, 0, 0.09, [1, 0.95, 0.8], { size: 0.15 }); for (let i = 0; i < 2; i++) spark(x, y - i * 0.03, z, span(-0.12, 0.12), span(-0.5, -0.1), span(-0.12, 0.12), span(0.2, 0.42), GOLD, { size: 0.065 });
        if (q < 1) return true; burst(r.p.x, r.p.y, r.p.z, r.big); return false;
      });
      let n = 0; const dot = (x, y, z, s, b, s0) => { if (n >= MAX) return; const i = n * 3, white = Math.max(0, 1 - s.age / (s.life * 0.16)) * 0.45; pos[i] = x; pos[i + 1] = y; pos[i + 2] = z; for (let j = 0; j < 3; j++) tint[i + j] = (s.hue[j] + (1 - s.hue[j]) * white) * b; size[n++] = s0; };
      sparks = sparks.filter(s => {
        s.age += dt; if (s.age >= s.life) return false;
        if (s.to && s.age < s.hold) { const q = Math.min(1, s.age / 0.6), e = 1 - Math.pow(1 - q, 3); [s.x, s.y, s.z] = s.to.map((v, i) => s.from[i] + (v - s.from[i]) * e); }
        else { const f = Math.exp(-s.drag * dt); s.vx *= f; s.vy = s.vy * f - s.fall * dt; s.vz *= f; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < 0.05) return false; }
        const old = s.to ? Math.max(0, (s.age - s.hold) / (s.life - s.hold)) : s.age / s.life; let b = Math.pow(1 - old, 1.25); if (s.blink) b *= 1 - s.blink * 0.5 + s.blink * 0.5 * Math.sin(s.age * 26 + s.shy);
        dot(s.x, s.y, s.z, s, b, s.size); for (let i = 1; i <= s.tail; i++) dot(s.x - s.vx * 0.034 * i, s.y - s.vy * 0.034 * i, s.z - s.vz * 0.034 * i, s, b * 0.5 / i, s.size * (1 - i * 0.17));
        return true;
      });
      geo.setDrawRange(0, n); cloud.visible = n > 0; bufs.forEach(b => { b.needsUpdate = true; });
    },
    clear() { sparks = []; rockets = []; cloud.visible = false; }
  };
};
})();
