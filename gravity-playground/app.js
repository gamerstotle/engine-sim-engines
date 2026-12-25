'use strict';
{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

const { toC, planetC, galaxyC, power, sample, QUAD, SRC, DOTV, LINEV, palPix, palAt, program, mini } = FX;

/* ---------- Bodies ----------
   k: p planet (Julia), s star (Multibrot), g galaxy core (Mandelbrot). e = softening length. */
const G = { pause: false, speed: 1, trails: true, map: false, tool: 'p', amt: .4, scene: 'home' };
let bodies = [], ids = 1, sel = null, follow = false, time = 0;
const cam = { x: 0, y: 0, s: .6 };
function shape(b) {
  if (b.k === 'p') { b.r = 4 * Math.cbrt(b.m); b.e = b.r * .5; }
  if (b.k === 's') { b.r = 48 * Math.cbrt(b.m / 8e5); b.e = b.r * .4; b.n = power(b.m); }
  if (b.k === 'g') { b.r = b.R * .1; b.e = b.R * .7; }
  return b;
}
function add(k, x, y, vx, vy, o = {}) {
  const b = shape({ k, id: ids++, x, y, vx, vy, ax: 0, ay: 0, spin: rnd(0, 6), rate: rnd(.12, .3), tilt: rnd(-.5, .5), d: rnd(-.25, .25),
    pa: Math.floor(rnd(0, 8)), pb: 0, mix: 0, th: 0, R: 0, dir: 1, trail: [], born: time, m: 100, ...o });
  bodies.push(b);
  if (k === 'g') fill(b, Math.round(3200 + 1800 * clamp((b.R - 280) / 260, 0, 1)));
  forces(); chrome(); return b;
}
const sized = (k, t) => k === 'p' ? { m: 60 * 12 ** t } : k === 's' ? { m: 3e5 * 12 ** t }
  : (R => ({ R, m: 1e7 * (R / 420) ** 2, th: GALS[Math.floor(rnd(0, GALS.length))], dir: Math.random() < .5 ? 1 : -1, pa: [0, 4, 3, 2][Math.floor(rnd(0, 4))] }))(280 + 260 * t);
const GALS = [.62, 1.15, 1.62, 2.02, 2.5, 2.86];          // directions whose Julia sets spiral well

function forces() {
  for (const b of bodies) b.ax = b.ay = 0;
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const a = bodies[i], b = bodies[j], x = b.x - a.x, y = b.y - a.y, q = x * x + y * y + a.e * a.e + b.e * b.e, f = 1 / (q * Math.sqrt(q));
    a.ax += x * f * b.m; a.ay += y * f * b.m; b.ax -= x * f * a.m; b.ay -= y * f * a.m;
  }
}
function step(h) {                                         // leapfrog: keeps orbits from drifting
  for (const b of bodies) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; b.x += b.vx * h; b.y += b.vy * h; }
  forces();
  for (const b of bodies) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; b.spin += b.rate * h; }
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const a = bodies[i], b = bodies[j], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (a.k === 'g' && b.k === 'g' && d < (a.R + b.R) * .8) {   // drag between galaxies, standing in for their dark matter
      const k = 1 - Math.exp(-.35 * h), M = a.m + b.m, vx = (b.vx - a.vx) * k, vy = (b.vy - a.vy) * k;
      a.vx += vx * b.m / M; a.vy += vy * b.m / M; b.vx -= vx * a.m / M; b.vy -= vy * a.m / M;
    }
    if (d < (a.r + b.r) * .85) { const [w, l] = a.m >= b.m ? [a, b] : [b, a]; merge(w, l); j = i; if (l === a) { i--; break; } }
  }
}
const mixAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
function merge(w, l) {
  const M = w.m + l.m, t = l.m / M, hx = (w.x * w.r + l.x * l.r) / (w.r + l.r), hy = (w.y * w.r + l.y * l.r) / (w.r + l.r);
  const rel = Math.hypot(w.vx - l.vx, w.vy - l.vy);
  w.x += (l.x - w.x) * t; w.y += (l.y - w.y) * t; w.vx += (l.vx - w.vx) * t; w.vy += (l.vy - w.vy) * t; w.m = M;
  if (w.k === 'p') { w.d = mixAngle(w.d, l.d, t); if (w.mix < .5) w.pb = l.pa; w.mix = clamp(w.mix * (1 - t) + t, 0, .5); w.spin = mixAngle(w.spin, l.spin, t); }
  if (w.k === 'g' && l.k === 'g') {                        // the two galaxies' patterns blend into a new one
    w.th = mixAngle(w.th, l.th, t); w.R = Math.min(760, Math.max(w.R, l.R) * 1.12);
    for (let i = 0; i < pn; i++) if (own[i] === l.id) own[i] = w.id;
    rehome(w);
  }
  shape(w);
  flashes.push({ x: hx, y: hy, r: l.r * (l.k === 'g' ? 5 : 4) + 20, t: 0 });
  if (l.k !== 'g') debris(hx, hy, w.vx, w.vy, l, clamp(rel * .5, 30, 260));
  drop(l, w);
}
function drop(b, into) {
  bodies = bodies.filter(x => x !== b);
  if (b.k === 'g' && !into) for (let i = pn - 1; i >= 0; i--) if (own[i] === b.id) kill(i);
  if (sel === b) pick(into && into.k === b.k ? into : null);
  forces(); chrome();
}

/* ---------- Particles ----------
   Galaxy stars and debris. They feel every star and core, but not each other. */
const PMAX = 24000, px = new Float32Array(PMAX), py = new Float32Array(PMAX), pvx = new Float32Array(PMAX), pvy = new Float32Array(PMAX),
  hx = new Float32Array(PMAX), hy = new Float32Array(PMAX), sx = new Float32Array(PMAX), sy = new Float32Array(PMAX), tone = new Float32Array(PMAX), life = new Float32Array(PMAX),
  hue = new Uint8Array(PMAX), own = new Int32Array(PMAX);
let pn = 0, flashes = [], reform = null;
function kill(i) { pn--; for (const a of [px, py, pvx, pvy, hx, hy, sx, sy, tone, life, hue, own]) a[i] = a[pn]; }
function orbitV(i, g) {
  const x = px[i] - g.x, y = py[i] - g.y, w = Math.sqrt(g.m / (x * x + y * y + g.e * g.e) ** 1.5) * g.dir;
  pvx[i] = g.vx + y * w; pvy[i] = g.vy - x * w;
}
function fill(g, n) {
  n = Math.min(n, PMAX - 1500 - pn); if (n <= 0) return;
  const s = sample(galaxyC(g), n);
  for (let q = 0; q < n; q++) {
    const i = pn++; hx[i] = s[q * 3]; hy[i] = s[q * 3 + 1]; tone[i] = s[q * 3 + 2]; own[i] = g.id; life[i] = 1e9; hue[i] = g.pa;
    px[i] = g.x + hx[i] * g.R; py[i] = g.y + hy[i] * g.R; orbitV(i, g);
  }
}
function rehome(g) {
  let n = 0; for (let i = 0; i < pn; i++) if (own[i] === g.id) n++;
  const s = sample(galaxyC(g), n); let q = 0;
  for (let i = 0; i < pn; i++) if (own[i] === g.id) { hx[i] = s[q++]; hy[i] = s[q++]; q++; }
}
const bits = sample([-.123, .745], 600);
function debris(x, y, vx, vy, l, v) {                      // wreckage flies out in the shape of a Julia set
  const n = l.k === 's' ? 420 : 170, r = rnd(0, TAU), c = Math.cos(r), s = Math.sin(r);
  for (let q = 0; q < n && pn < PMAX; q++) {
    const i = pn++, k = (q % 600) * 3, a = bits[k] * c - bits[k + 1] * s, b = bits[k] * s + bits[k + 1] * c;
    px[i] = x + a * l.r; py[i] = y + b * l.r; pvx[i] = vx + a * v * 1.6; pvy[i] = vy + b * v * 1.6;
    own[i] = 0; life[i] = rnd(3, 9); tone[i] = rnd(.3, 1); hue[i] = l.k === 's' ? 1 : l.pa;
  }
}
function particles(h) {
  const src = bodies.filter(b => b.k !== 'p'), n = src.length, X = src.map(b => b.x), Y = src.map(b => b.y), M = src.map(b => b.m * h), E = src.map(b => b.e * b.e + 60);
  if (reform) {
    reform.t += h; const u = clamp(reform.t / 1.5, 0, 1), k = u * u * (3 - 2 * u), at = new Map(bodies.map(b => [b.id, b]));
    for (let i = 0; i < pn; i++) { const g = at.get(own[i]); if (!g) continue;
      px[i] = sx[i] * (1 - k) + (g.x + hx[i] * g.R) * k; py[i] = sy[i] * (1 - k) + (g.y + hy[i] * g.R) * k; if (u >= 1) orbitV(i, g); }
    if (u >= 1) reform = null;
  }
  for (let i = pn - 1; i >= 0; i--) {
    if (!own[i] && (life[i] -= h) < 0) { kill(i); continue; }
    if (reform && own[i]) continue;
    let ax = 0, ay = 0; const x = px[i], y = py[i];
    for (let j = 0; j < n; j++) { const a = X[j] - x, b = Y[j] - y, q = a * a + b * b + E[j], f = M[j] / (q * Math.sqrt(q)); ax += a * f; ay += b * f; }
    px[i] = x + (pvx[i] += ax) * h; py[i] = y + (pvy[i] += ay) * h;
  }
}

/* ---------- WebGL ---------- */
const cv = $('view'), gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
let pr = {}, pal, vaoQ, vaoP, bufP, bufC, lost = false, W = 1, H = 1, dpr = 1;
function setupGL() {
  for (const k in SRC) pr[k] = program(gl, k === 'dot' ? DOTV : k === 'line' ? LINEV : QUAD, SRC[k]);
  pal = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, pal);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, palPix);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  vaoQ = gl.createVertexArray(); vaoP = gl.createVertexArray(); bufP = gl.createBuffer(); bufC = gl.createBuffer();
  gl.bindVertexArray(vaoP);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufP); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufC); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DITHER);
}
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = cv.width = Math.max(1, Math.round(cv.clientWidth * dpr)); H = cv.height = Math.max(1, Math.round(cv.clientHeight * dpr));
}
const vx = () => 2 * cam.s * dpr / W, vy = () => -2 * cam.s * dpr / H;       // world to clip
function quad(name, x, y, r, set) {
  const X = (x - cam.x) * vx(), Y = (y - cam.y) * vy(), w = r * vx(), h = -r * vy();
  if (Math.abs(X) > 1 + w || Math.abs(Y) > 1 + h) return;
  const { p, u } = pr[name]; gl.useProgram(p); gl.uniform4f(u.box, X, Y, w, h); set(u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
const VN = 60000, vp = new Float32Array(VN * 2), vc = new Uint8Array(VN * 4); let vn = 0;
function vert(x, y, c, a) { if (vn >= VN) return; vp[vn * 2] = x; vp[vn * 2 + 1] = y; vc[vn * 4] = c[0]; vc[vn * 4 + 1] = c[1]; vc[vn * 4 + 2] = c[2]; vc[vn * 4 + 3] = a * 255; vn++; }
function flush(name, mode, set) {
  if (!vn) return; const { p, u } = pr[name]; gl.useProgram(p); gl.bindVertexArray(vaoP);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufP); gl.bufferData(gl.ARRAY_BUFFER, vp.subarray(0, vn * 2), gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, bufC); gl.bufferData(gl.ARRAY_BUFFER, vc.subarray(0, vn * 4), gl.DYNAMIC_DRAW);
  gl.uniform4f(u.view, cam.x, cam.y, vx(), vy()); set(u, () => gl.drawArrays(mode, 0, vn)); gl.bindVertexArray(vaoQ); vn = 0;
}
const shown = b => b.k === 'g' ? Math.max(b.r, 5 / cam.s) : Math.max(b.r, (b.k === 's' ? 4 : 3.5) / cam.s);     // never too small to see
function sun(b) { let best = null, f = 0; for (const s of bodies) if (s.k !== 'p') { const g = s.m / ((s.x - b.x) ** 2 + (s.y - b.y) ** 2 + 1); if (g > f) { f = g; best = s; } } return best; }

function draw() {
  gl.viewport(0, 0, W, H); gl.bindVertexArray(vaoQ); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pal);
  { const { p, u } = pr.sky; gl.useProgram(p); gl.uniform4f(u.box, 0, 0, 1, 1); gl.uniform2f(u.half_, 1 / vx(), -1 / vy()); gl.uniform2f(u.cam, cam.x, -cam.y);
    gl.uniform1f(u.map, G.map ? .8 : 0); gl.uniform1f(u.dpr, dpr); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  for (const b of bodies) if (b.k === 'g') quad('glow', b.x, b.y, b.R * .95, u => { const c = palAt(b.pa, .35); gl.uniform4f(u.col, c[0] / 255, c[1] / 255, c[2] / 255, .2); });
  if (pn) {
    for (let i = 0; i < pn; i++) { const t = tone[i], o = own[i], c = (hue[i] * 256 + ((.22 + t * .42) * 256 | 0)) * 4, f = o ? 1 : clamp(life[i] / 2, 0, 1);
      vp[vn * 2] = px[i]; vp[vn * 2 + 1] = py[i]; vc[vn * 4] = palPix[c] * f; vc[vn * 4 + 1] = palPix[c + 1] * f; vc[vn * 4 + 2] = palPix[c + 2] * f; vc[vn * 4 + 3] = 60 + (i * 37 % 195); vn++; }
    const s = dpr * clamp(cam.s * 3.4, 1.15, 5);
    flush('dot', gl.POINTS, (u, go) => { gl.uniform1f(u.size, s * 6); gl.uniform1f(u.gain, .045); go(); gl.uniform1f(u.size, s); gl.uniform1f(u.gain, .85); go(); });
  }
  if (G.trails) {
    for (const b of bodies) { const T = b.trail; if (b.k === 'g' || T.length < 6) continue;
      const c = b.k === 's' ? [255, 170, 100] : palAt(b.pa, .4), n = T.length / 2, w = Math.min(shown(b) * .3, 2.6 / cam.s);
      let lx, ly, qx, qy;
      for (let i = 0; i < n; i++) {
        const x = T[i * 2], y = T[i * 2 + 1], j = Math.min(i + 1, n - 1), k = Math.max(j - 1, 0), dx = T[j * 2] - T[k * 2], dy = T[j * 2 + 1] - T[k * 2 + 1], l = Math.hypot(dx, dy) || 1, a = i / n, e = w * a;
        const ex = x - dy / l * e, ey = y + dx / l * e, fx = x + dy / l * e, fy = y - dx / l * e;
        if (i) { const A = a * a * .5; vert(lx, ly, c, A); vert(qx, qy, c, A); vert(ex, ey, c, A); vert(qx, qy, c, A); vert(ex, ey, c, A); vert(fx, fy, c, A); }
        lx = ex; ly = ey; qx = fx; qy = fy;
      } }
    flush('line', gl.TRIANGLES, (u, go) => go());
  }
  const R = { g: 0, s: 1, p: 2 };
  for (const b of [...bodies].sort((a, c) => R[a.k] - R[c.k])) {
    const pop = clamp((time - b.born) * 4 + .2, .2, 1), r = shown(b) * pop;
    if (b.k === 'g') quad('core', b.x, b.y, r * 4, u => { gl.uniform1f(u.spin, b.spin * .8); gl.uniform1f(u.t, time); });
    else if (b.k === 's') {
      const heat = clamp(Math.log(b.m / 3e5) / Math.log(12), 0, 1);
      quad('glow', b.x, b.y, r * 7, u => gl.uniform4f(u.col, heat > .7 ? .5 : 1, .5, heat > .7 ? 1 : .22, .28));
      quad('star', b.x, b.y, r * 3.4, u => { gl.uniform1f(u.n, b.n); gl.uniform1f(u.spin, b.spin * .5); gl.uniform1f(u.t, time); gl.uniform1f(u.heat, heat); });
    } else { const c = planetC(b), s = sun(b); planet(b.x, b.y, r, b, c, s ? [s.x - b.x, b.y - s.y] : [-1, 1]); }
    if (b === sel && r * cam.s < 70) quad('ring', b.x, b.y, (b.k === 'g' ? r * 2.2 : r * 1.45) + 6 / cam.s, u => { gl.uniform4f(u.col, 1, .95, .9, .8); gl.uniform1f(u.w, 2 / (r * 1.45 * cam.s + 6)); });
  }
  for (const f of flashes) quad('glow', f.x, f.y, f.r * (1 + f.t * 3), u => gl.uniform4f(u.col, 1, .86, .66, 1.6 * (1 - f.t) ** 2));
  if (aim) {
    aim.path.forEach((q, i) => vert(q[0], q[1], [255, 226, 205], 1 - i / aim.path.length * .8));
    flush('dot', gl.POINTS, (u, go) => { gl.uniform1f(u.size, 4 * dpr); gl.uniform1f(u.gain, 1); go(); });
    quad('ring', aim.x, aim.y, 26 / cam.s, u => { gl.uniform4f(u.col, 1, .54, .36, 1); gl.uniform1f(u.w, .12); });
  }
}
function planet(x, y, r, b, c, l) {
  const k = Math.hypot(...l) || 1;
  quad('planet', x, y, r * 1.3, u => { gl.uniform2f(u.c, ...c); gl.uniform2f(u.lit, l[0] / k, l[1] / k); gl.uniform1f(u.spin, b.spin); gl.uniform1f(u.tilt, b.tilt);
    gl.uniform1f(u.pa, b.pa); gl.uniform1f(u.pb, b.pb); gl.uniform1f(u.mixv, b.mix); gl.uniform1f(u.px, 1 / (r * cam.s * dpr)); });
}

/* ---------- Launching ---------- */
const circ = (M, r, e) => Math.sqrt(M * r * r / (r * r + e * e) ** 1.5);
function tapAdd(k, x, y) {                                 // a tap drops the object into a round orbit
  const o = sized(k, G.amt), s = k === 'g' ? null : sun({ x, y });
  if (!s) return add(k, x, y, 0, 0, o);
  const m = o.m, dx = x - s.x, dy = y - s.y, r = Math.hypot(dx, dy) || 1, heavy = m > .03 * s.m, e = Math.hypot(s.e, shape({ k, ...o }).e), v = circ(s.m + (heavy ? m : 0), r, e);
  const t = heavy ? s.m / (s.m + m) : 1, ux = dy / r * v, uy = -dx / r * v, b = add(k, x, y, s.vx + ux * t, s.vy + uy * t, o);
  if (heavy) { s.vx -= ux * (1 - t); s.vy -= uy * (1 - t); }
  return b;
}
function aimAt(x, y, dx, dy) {
  const s = sun({ x, y }), k = .6, bvx = s ? s.vx : 0, bvy = s ? s.vy : 0; aim = { x, y, vx: bvx + dx * k, vy: bvy + dy * k, path: [] };
  const S = bodies.filter(b => b.k !== 'p').map(b => ({ ...b })); let X = x, Y = y, U = aim.vx, V = aim.vy; const h = 1 / 40;
  for (let i = 0; i < 480; i++) {
    let ax = 0, ay = 0, hit = false;
    for (const b of S) { const a = b.x - X, c = b.y - Y, q = a * a + c * c + b.e * b.e; ax += a * b.m / q ** 1.5; ay += c * b.m / q ** 1.5; if (a * a + c * c < b.r * b.r) hit = true;
      let p = 0, w = 0; for (const o of S) if (o !== b) { const m = o.x - b.x, n = o.y - b.y, z = (m * m + n * n + b.e * b.e + o.e * o.e) ** 1.5; p += m * o.m / z; w += n * o.m / z; } b.vx += p * h; b.vy += w * h; }
    U += ax * h; V += ay * h; X += U * h; Y += V * h; for (const b of S) { b.x += b.vx * h; b.y += b.vy * h; }
    if (hit) break; if (i % 8 === 7) aim.path.push([X, Y]);
  }
}
let aim = null;
const room = k => k === 'g' ? bodies.filter(b => b.k === 'g').length < 4 || toast('Four galaxies is the limit. Remove one first.') : bodies.length < 50 || toast('Space is full. Remove something first.');

/* ---------- Scenes ---------- */
const orb = (r, a, m, pa, o = {}) => { const s = bodies[0], v = circ(s.m, r, Math.hypot(s.e, 4 * Math.cbrt(m) * .5)); return add('p', s.x + r * Math.cos(a), s.y + r * Math.sin(a), s.vx + Math.sin(a) * v, s.vy - Math.cos(a) * v, { m, pa, ...o }); };
const SCENES = {
  home: ['Four worlds', 'One star, patterns changing as they orbit', 330, () => { add('s', 0, 0, 0, 0, { m: 8e5 }); orb(118, .6, 110, 1); orb(182, 2.7, 260, 0); orb(258, 5.1, 420, 2); orb(340, 1.5, 620, 4); }],
  twin: ['Twin suns', 'Two stars and the planets around both', 460, () => {
    const m = 7e5, d = 72, e = 48 * Math.cbrt(m / 8e5) * .4, v = circ(m, 2 * d, e * Math.SQRT2) / Math.SQRT2; add('s', -d, 0, 0, v, { m }); add('s', d, 0, 0, -v, { m });
    for (const [r, a, q, p] of [[350, 1.2, 300, 3], [540, 4, 500, 6]]) { const w = circ(2 * m, r, 0) * 1.03; add('p', r * Math.cos(a), r * Math.sin(a), Math.sin(a) * w, -Math.cos(a) * w, { m: q, pa: p }); } }],
  crash: ['Galaxy crash', 'Two fractal spirals on a collision course', 860, () => {
    add('g', -470, -330, 62, -8, { ...sized('g', .55), th: 1.62, dir: 1, pa: 0 }); add('g', 470, 330, -62, 8, { ...sized('g', .4), th: 2.5, dir: 1, pa: 4 }); }],
  rain: ['Planet pile-up', 'Small worlds that collide and blend', 330, () => { add('s', 0, 0, 0, 0, { m: 1.6e6 }); for (let i = 0; i < 16; i++) { const b = orb(150 + 11 * i, i * 2.4, 70 + 25 * (i % 4), i % 8); if (i % 3 === 0) { b.vx *= -.95; b.vy *= -.95; } } }],
  one: ['Lone galaxy', 'Watch the fractal slowly wind up', 560, () => add('g', 0, 0, 0, 0, { ...sized('g', .9), th: 1.62, dir: 1, pa: 0 })],
  empty: ['Empty space', 'Start from nothing', 330, () => {}],
};
function load(k) {
  G.scene = k; bodies = []; pn = 0; flashes = []; reform = null; aim = null; pick(null);
  SCENES[k][3](); cam.x = cam.y = 0; cam.s = Math.min(cv.clientWidth, cv.clientHeight * .75) / 2 / SCENES[k][2];
  time += 1; for (const b of bodies) b.trail = []; chrome(); hint();
}

/* ---------- Saving between visits ---------- */
const KEY = 'fractal-gravity';
function save() { try { localStorage.setItem(KEY, JSON.stringify({ G, cam, bodies: bodies.map(({ trail, ...b }) => ({ ...b, trail: [] })) })); } catch {} }
function restore() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY)), B = o.bodies;
    if (!Array.isArray(B) || !B.length || !B.every(b => 'psg'.includes(b.k) && ['x', 'y', 'vx', 'vy', 'm', 'R', 'th', 'd', 'spin', 'pa', 'pb', 'mix', 'dir'].every(k => Number.isFinite(b[k])))) return false;
    if (![o.cam.x, o.cam.y, o.cam.s].every(Number.isFinite) || !(o.cam.s > 0)) return false;
    for (const k in G) if (typeof o.G[k] === typeof G[k]) G[k] = o.G[k];
    if (!Object.hasOwn(SCENES, G.scene)) G.scene = 'home'; G.pause = false;
    for (const b of B) add(b.k, b.x, b.y, b.vx, b.vy, { ...b, id: ids++, born: -9, trail: [], ax: 0, ay: 0 });
    Object.assign(cam, o.cam); return true;
  } catch { bodies = []; pn = 0; return false; }
}

/* ---------- Touch, mouse, keys ---------- */
const ptr = new Map(); let g = null;
const at = e => ({ x: e.clientX - cv.clientWidth / 2, y: e.clientY - cv.clientHeight / 2 });
const world = p => [cam.x + p.x / cam.s, cam.y + p.y / cam.s];
const two = () => { const [a, b] = [...ptr.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
function zoom(f, p = { x: 0, y: 0 }) { const s = clamp(cam.s * f, .06, 16); if (!follow) { cam.x += p.x / cam.s - p.x / s; cam.y += p.y / cam.s - p.y / s; } cam.s = s; }
function pan(dx, dy) { if (dx || dy) { follow = false; cam.x = clamp(cam.x - dx / cam.s, -9000, 9000); cam.y = clamp(cam.y - dy / cam.s, -9000, 9000); } }
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); if (ptr.size >= 2) return; cv.setPointerCapture(e.pointerId); sheet(false);
  ptr.set(e.pointerId, at(e));
  if (ptr.size === 1) g = { p: at(e), w: world(at(e)), far: 0, multi: false }; else { g.multi = true; aim = null; g.q = two(); }
});
cv.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId); if (!o || !g) return; const p = at(e); ptr.set(e.pointerId, p);
  if (ptr.size === 2) { const a = g.q, b = two(); if (!follow) pan(b.x - a.x, b.y - a.y); zoom(b.d / a.d, b); g.q = b; return; }
  if (g.multi) return;
  g.far = Math.max(g.far, Math.hypot(p.x - g.p.x, p.y - g.p.y)); if (g.far < 9) return;
  if (G.tool === 'look') pan(p.x - o.x, p.y - o.y);
  else { const w = world(g.p); g.v = [p.x - g.p.x, p.y - g.p.y]; aimAt(w[0], w[1], g.v[0] / cam.s, g.v[1] / cam.s); }
});
function up(e) {
  if (!ptr.delete(e.pointerId) || !g || ptr.size) return; const q = g, a = aim; g = aim = null;
  if (e.type === 'pointercancel' || q.multi) return;
  if (a) { if (room(G.tool)) { add(G.tool, a.x, a.y, a.vx, a.vy, sized(G.tool, G.amt)); used(); } return; }
  if (q.far >= 9) return;
  const w = world(q.p); let best = null, d0 = 1e9;
  for (const b of bodies) { const d = Math.hypot(b.x - w[0], b.y - w[1]) - Math.max(shown(b) * 1.1, 20 / cam.s); if (d < 0 && d < d0) { best = b; d0 = d; } }
  if (best) return pick(best);
  if (sel) return pick(null);
  if (G.tool !== 'look' && room(G.tool)) { tapAdd(G.tool, ...w); used(); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
// stops the tap's follow-up click from landing on the card that has just opened under the finger
cv.addEventListener('touchend', e => e.preventDefault(), { passive: false });
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -80, 80) * (e.ctrlKey ? .012 : .004)), at(e)); }, { passive: false });
for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
cv.addEventListener('keydown', e => {
  const m = { ArrowLeft: [50, 0], ArrowRight: [-50, 0], ArrowUp: [0, 50], ArrowDown: [0, -50] }[e.key];
  if (m) pan(...m); else if (e.key === '+' || e.key === '=') zoom(1.25); else if (e.key === '-') zoom(.8); else if (e.key === ' ') $('pause').click(); else if (e.key === 'Escape') pick(null); else return;
  e.preventDefault();
});

/* ---------- Interface ---------- */
let toastT, seen = false;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2400); return false; }
const HINT = { look: 'Drag to move. Tap an object to follow it.', p: 'Tap for a planet in orbit. Drag to fling one.', s: 'Tap for a star in orbit. Drag to fling one.', g: 'Tap to drop a galaxy. Drag to send it somewhere.' };
function hint() { $('hint').textContent = HINT[G.tool]; $('hint').style.opacity = seen && G.tool === 'p' ? 0 : 1; }
function used() { seen = true; $('hint').style.opacity = 0; }
const sup = n => '⁰¹²³⁴⁵⁶⁷⁸⁹'[n];
function chrome() {
  $('reform').hidden = !bodies.some(b => b.k === 'g');
  for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.t === G.tool);
  $('size').hidden = G.tool === 'look'; $('amount').value = G.amt;
  $('size').lastElementChild.textContent = G.tool === 's' ? `Power: z${sup(power(sized('s', G.amt).m))} + c` : G.amt < .33 ? 'Small' : G.amt < .67 ? 'Medium' : 'Large';
  $('pause').setAttribute('aria-pressed', G.pause); $('pause').setAttribute('aria-label', G.pause ? 'Play' : 'Pause'); $('picon').setAttribute('d', G.pause ? 'M7 4l13 8-13 8z' : 'M8 5v14M16 5v14');
  $('t-trails').setAttribute('aria-checked', G.trails); $('t-map').setAttribute('aria-checked', G.map);
  $('spd').value = Math.log2(G.speed); $('spd-o').textContent = +G.speed.toFixed(2) + '×';
}
function pick(b) { sel = b; follow = !!b; $('card').hidden = !b; if (b) card(); }
function card() {
  const b = sel, c = b.k === 'p' ? planetC(b) : b.k === 'g' ? galaxyC(b) : null, num = c && `${c[0].toFixed(3)} ${c[1] < 0 ? '−' : '+'} ${Math.abs(c[1]).toFixed(3)}i`;
  $('c-name').textContent = { p: 'Julia planet', s: 'Multibrot star', g: 'Mandelbrot black hole' }[b.k];
  $('c-info').textContent = b.k === 's' ? `z${sup(b.n)} + c, so it has ${b.n - 1}-fold symmetry. Add mass to raise the power.` : b.k === 'p' ? `z² + (${num}). The dot is its place on the Mandelbrot set.` : `Its stars were laid out by the Julia set at ${num}.`;
  $('c-map').hidden = !c; if (!c) return;
  const x = $('c-map').getContext('2d'); x.drawImage(mini, 0, 0, 492, 300); x.beginPath(); x.arc((c[0] + 2.35) / .0145 * 2, (75 - c[1] / .0145) * 2, 11, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#1a1519'; x.stroke();
}
function sheet(on) { $('sheet').classList.toggle('on', on); }
$('scenes').append(...Object.entries(SCENES).map(([k, s]) => { const b = document.createElement('button'), m = document.createElement('small'); m.textContent = s[1]; b.append(s[0], m); b.onclick = () => { load(k); sheet(false); }; return b; }));
for (const b of $('tools').children) b.onclick = () => { G.tool = b.dataset.t; chrome(); $('hint').textContent = HINT[G.tool]; $('hint').style.opacity = 1; setTimeout(() => { if (seen) $('hint').style.opacity = 0; }, 2600); };
$('amount').oninput = e => { G.amt = +e.target.value; chrome(); };
$('pause').onclick = () => { G.pause = !G.pause; chrome(); };
$('reset').onclick = () => load(G.scene);
$('menu').onclick = () => sheet(!$('sheet').classList.contains('on')); $('done').onclick = () => sheet(false);
$('reform').onclick = () => { for (let i = 0; i < pn; i++) { sx[i] = px[i]; sy[i] = py[i]; } reform = { t: 0 }; if (G.pause) { G.pause = false; chrome(); } };
$('t-trails').onclick = () => { G.trails = !G.trails; chrome(); }; $('t-map').onclick = () => { G.map = !G.map; chrome(); };
$('spd').oninput = e => { G.speed = 2 ** +e.target.value; chrome(); };
$('c-close').onclick = () => pick(null); $('c-del').onclick = () => { const b = sel; pick(null); drop(b); };

/* ---------- Main loop ---------- */
let last = 0, raf = 0, tick = 0;
function advance(dt) {
  const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
  for (let i = 0; i < n; i++) step(h);
  const m = Math.ceil(dt * 45); for (let i = 0; i < m; i++) particles(dt / m);
  time += dt;
  for (const f of flashes) f.t += dt * 1.6; flashes = flashes.filter(f => f.t < 1);
  if (++tick % 3 === 0) for (const b of bodies) if (b.k !== 'g') { b.trail.push(b.x, b.y); if (b.trail.length > 360) b.trail.splice(0, 2); }
  for (const b of bodies) if (Math.hypot(b.x, b.y) > 12000) drop(b);
}
function frame(now) {
  raf = requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0, .05); last = now;
  if (!G.pause && !aim) advance(dt * G.speed);                 // time holds while you aim
  if (sel && follow) { const k = 1 - Math.exp(-dt * 7), dx = sel.x - cam.x, dy = sel.y - 50 / cam.s - cam.y; cam.x += dx * k + (G.pause ? 0 : sel.vx * dt * G.speed * (1 - k)); cam.y += dy * k + (G.pause ? 0 : sel.vy * dt * G.speed * (1 - k)); }
  if (sel && tick % 4 === 0) card();
  draw();
}
if (!gl) { $('hint').textContent = 'This browser has no WebGL 2. It needs iOS 15 or later.'; }
else {
  setupGL(); resize(); if (!restore()) load('home'); chrome(); hint();
  const ro = new ResizeObserver(resize); ro.observe(cv);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); });
  cv.addEventListener('webglcontextrestored', () => { lost = false; pr = {}; setupGL(); raf = requestAnimationFrame(frame); });
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  raf = requestAnimationFrame(t => { last = t; frame(t); });
}
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
}
