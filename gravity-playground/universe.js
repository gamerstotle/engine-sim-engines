'use strict';
{
const { toC, planetC, power, density, draws, HEAD, QUAD, SRC, LINEV, palPix, palAt, program, mini } = FX;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Scales ----------
   One unit is the playground's unit: a star is about 50 across, a system about 500.
   Positions are 64-bit, and everything is drawn relative to the camera, so nothing jitters. */
const RG = 8e8, RC = 1.2e6, HALO = 7000;                   // radius of the galaxy, a cluster, a star's ice halo
const NC = 100000, NS = 220;                               // clusters in the galaxy, stars in a cluster
const NEAR = RG * .06;                                     // closer than this, clusters are placed on the CPU
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (a, b, c = 0) => { let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b + 0x7F4A7C15, 0xC2B2AE35) ^ Math.imul(c + 0x165667B1, 0x27D4EB2F); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); return (h ^ h >>> 13) >>> 0; };
const SYL = ['va', 'ro', 'ke', 'li', 'san', 'tor', 'mi', 'ael', 'dra', 'ne', 'phi', 'os', 'ul', 'zen', 'ca', 'ri', 'bel', 'ath', 'ju', 'mon', 'sei', 'quo', 'ny', 'ex'];
function name(h) { const r = rng(h); let s = ''; for (let i = 0, n = 2 + (r() < .55); i < n; i++) s += SYL[Math.floor(r() * SYL.length)]; return s[0].toUpperCase() + s.slice(1); }

const U = { seed: 1, T: 0, speed: 1, trails: true, pause: false, tool: 'look', amt: .4, edits: {}, drift: [] };
const cam = { x: 0, y: 0, h: RG };                         // h = half the short side of the screen, in units
let time = 0, W = 1, H = 1, dpr = 1, S = 1;                // S = CSS pixels per unit

/* ---------- Galaxy: 100,000 clusters along a Julia set ---------- */
const GTH = [.62, 1.29, 1.62, 1.8, 2.06, 2.31, 2.69];
const gx = new Float32Array(NC), gy = new Float32Array(NC), gc = new Uint8Array(NC * 4), GX = new Float64Array(NC), GY = new Float64Array(NC);
let gth = 0, gpa = 0, placedT = NaN;
function makeGalaxy() {
  const r = rng(hash(U.seed, 11)); gth = GTH[Math.floor(r() * GTH.length)]; gpa = [0, 4, 6, 2][Math.floor(r() * 4)];
  const p = draws(density(toC(1.025, gth), 520), NC, r);
  for (let i = 0; i < NC; i++) {
    let x = p[i * 3], y = p[i * 3 + 1]; const t = p[i * 3 + 2], q = Math.hypot(x, y);
    if (q < .05) { x *= .05 / (q || 1) * (1 + r()); y *= .05 / (q || 1) * (1 + r()); }          // leave room for the black hole
    gx[i] = x; gy[i] = y;
    const u = r(), c = u < .035 ? [255, 96, 130] : palAt(gpa, .2 + t * .4 + (r() - .5) * .08), w = .25 * (1 - ss(0, .5, q));
    gc[i * 4] = mix(c[0], 255, w); gc[i * 4 + 1] = mix(c[1], 214, w); gc[i * 4 + 2] = mix(c[2], 160, w); gc[i * 4 + 3] = 255 * r() ** 3;
  }
  clusters.clear(); systems.clear(); placedT = NaN;
}
// The disc turns, and its arms gently wind and unwind. (Real winding would erase the fractal.)
const turn = () => [(U.T * .045) % TAU, .55 * Math.sin(U.T * .05)];
function place() {
  if (placedT === U.T) return; placedT = U.T; const [a, b] = turn();
  for (let i = 0; i < NC; i++) { const x = gx[i], y = gy[i], t = a + b * (.8 - Math.sqrt(x * x + y * y)), c = Math.cos(t), s = Math.sin(t); GX[i] = (x * c - y * s) * RG; GY[i] = (x * s + y * c) * RG; }
}

/* ---------- Clusters: 220 stars along another Julia set ---------- */
const clusters = new Map(), systems = new Map(), dens = [];
const clusterTh = i => { const a = Math.atan2(gy[i], gx[i]); return .5 + 2.5 * Math.abs(a) / Math.PI; };   // place in the galaxy picks the pattern
function cluster(i) {
  let c = clusters.get(i); if (c) { clusters.delete(i); clusters.set(i, c); return c; }
  const r = rng(hash(U.seed, i, 1)), k = Math.round(clusterTh(i) * 16), p = draws(dens[k] ||= density(toC(1.025, k / 16), 130), NS, r), a = r() * TAU, C = Math.cos(a), s = Math.sin(a);
  c = { x: new Float64Array(NS), y: new Float64Array(NS), m: new Float64Array(NS), c: new Uint8Array(NS * 3), th: k / 16 };
  for (let j = 0; j < NS; j++) {
    const x = p[j * 3], y = p[j * 3 + 1]; c.x[j] = (x * C - y * s) * RC; c.y[j] = (x * s + y * C) * RC;
    const h = r() ** (j < 12 ? .7 : 2.4); c.m[j] = 3e5 * 12 ** h;                                  // the first dozen are the bright ones
    const q = h < .4 ? [255, mix(120, 196, h / .4), mix(70, 120, h / .4)] : [mix(255, 150, (h - .4) / .6), mix(196, 190, (h - .4) / .6), mix(120, 255, (h - .4) / .6)];
    c.c.set(q, j * 3);
  }
  clusters.set(i, c); if (clusters.size > 2600) clusters.delete(clusters.keys().next().value);
  return c;
}

/* ---------- Star systems ----------
   Built from the seed on arrival, then run with real gravity while in view. */
const key = (i, j) => i + ':' + j;
const circ = (M, r, e) => Math.sqrt(M * r * r / (r * r + e * e) ** 1.5);
function shape(b) {
  if (b.k === 'p') { b.r = 4 * Math.cbrt(b.m); b.e = b.r * .5; } else { b.r = 48 * Math.cbrt(b.m / 8e5); b.e = b.r * .4; b.n = power(b.m); }
  return b;
}
const body = (k, o) => shape({ k, x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, m: 100, spin: 0, rate: .2, tilt: 0, d: 0, pa: 0, pb: 0, mix: 0, name: '', trail: [], ...o });
function system(i, j) {
  const id = key(i, j); let s = systems.get(id); const c = cluster(i);
  if (s) { systems.delete(id); systems.set(id, s); s.x = GX[i] + c.x[j]; s.y = GY[i] + c.y[j]; return s; }   // the galaxy may have turned since
  const h = hash(U.seed, i, j + 7), r = rng(h), nm = name(h), saved = U.edits[id];
  s = { id, i, j, name: nm, bodies: [], ext: 500, flashes: [], x: GX[i] + c.x[j], y: GY[i] + c.y[j], n: power(c.m[j]), ang: r() * TAU };
  if (saved) s.bodies = saved.map(b => body(b.k, b));
  else {
    const sun = body('s', { m: c.m[j], name: nm, spin: r() * TAU, rate: .12 + r() * .15 }), base = Math.atan2(c.y[j], c.x[j]);
    s.bodies.push(sun); let q = sun.r * 2.1 + 50 + r() * 40; const n = 2 + Math.floor(r() * 5), dir = r() < .5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const m = 60 * 12 ** (r() * .55 + .45 * Math.sin((k + .5) / n * Math.PI) * r()), b = body('p', { m }), a = r() * TAU, v = circ(sun.m, q, Math.hypot(sun.e, b.e)) * dir;
      Object.assign(b, { x: q * Math.cos(a), y: q * Math.sin(a), vx: -Math.sin(a) * v, vy: Math.cos(a) * v, spin: r() * TAU, rate: .12 + r() * .2, tilt: r() - .5, d: base + (r() - .5) * .6, pa: Math.floor(r() * 8), name: nm + ' ' + 'bcdefghijk'[k] });
      const back = Math.min(2.6, 420 * v / q * dir / 60);                                         // a ready-made trail
      for (let t = 90; t > 0; t--) { const w = a - dir * back * t / 90; b.trail.push(q * Math.cos(w), q * Math.sin(w)); }
      s.bodies.push(b); q = q * (1.3 + r() * .28) + 26;
    }
  }
  s.ext = Math.max(260, ...s.bodies.map(b => Math.hypot(b.x, b.y) + b.r * 2)); s.ext = Math.min(s.ext, 1500);
  forces(s.bodies); systems.set(id, s);
  if (systems.size > 60) for (const [k, o] of systems) if (o !== here && !live.includes(o) && !(o.awake > time)) { systems.delete(k); break; }
  return s;
}
function edited(s) {
  s.awake = time + 240; const o = gone.get(s.i) || new Set(); s.bodies.some(b => b.k === 's') ? o.delete(s.j) : o.add(s.j); gone.set(s.i, o);   // starless systems lose their dot
  if (!s.bodies.length) U.edits[s.id] = [];
  else U.edits[s.id] = s.bodies.map(({ trail, ax, ay, r, e, n, ...b }) => b);
  const k = Object.keys(U.edits); if (k.length > 60) delete U.edits[k.find(q => q !== s.id)];
}
function forces(B) {
  for (const b of B) b.ax = b.ay = 0;
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], x = b.x - a.x, y = b.y - a.y, q = x * x + y * y + a.e * a.e + b.e * b.e, f = 1 / (q * Math.sqrt(q));
    a.ax += x * f * b.m; a.ay += y * f * b.m; b.ax -= x * f * a.m; b.ay -= y * f * a.m;
  }
}
const mixAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
function step(s, h) {
  const B = s.bodies;
  for (const b of B) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; b.x += b.vx * h; b.y += b.vy * h; }
  forces(B);
  for (const b of B) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; b.spin += b.rate * h; }
  let hit = false;
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j]; if (Math.hypot(a.x - b.x, a.y - b.y) > (a.r + b.r) * .85) continue;
    const [w, l] = a.m >= b.m ? [a, b] : [b, a], M = w.m + l.m, t = l.m / M;
    s.flashes.push({ x: (w.x * w.r + l.x * l.r) / (w.r + l.r), y: (w.y * w.r + l.y * l.r) / (w.r + l.r), r: l.r * 4 + 20, t: 0 });
    for (const k of ['x', 'y', 'vx', 'vy']) w[k] += (l[k] - w[k]) * t;
    if (w.k === 'p') { w.d = mixAngle(w.d, l.d, t); if (w.mix < .5) w.pb = l.pa; w.mix = clamp(w.mix * (1 - t) + t, 0, .5); }
    w.m = M; shape(w); B.splice(B.indexOf(l), 1); if (sel === l) pick(w); hit = true; i = -1; break;
  }
  for (const b of B) if (b.x * b.x + b.y * b.y > LEAVE * LEAVE && b.x * b.vx + b.y * b.vy > 0) { B.splice(B.indexOf(b), 1); depart(s, b); hit = true; break; }
  if (hit) { forces(B); edited(s); }
}

/* ---------- Between the stars ----------
   Anything that escapes its system flies on here. It feels every star nearby, and joins the
   next system it falls into. Time runs faster the further it is from a star, which leaves
   the path unchanged but spares you the wait. */
const LEAVE = 2500, ENTER = 2400, REACH = 6e4, gone = new Map();
let adrift = [];                                           // each: { rogue, ci, x, y, bodies: [one body] }, placed relative to a cluster
const warp = d => 1 + (Math.max(0, d - ENTER) / 1500) ** 1.3;
function nearby(x, y, reach) {                             // stars around a point, with where they are right now
  const out = []; let ci = 0, bd = 1e99; place();
  for (let i = 0; i < NC; i++) {
    const X = GX[i] - x, Y = GY[i] - y, d = X * X + Y * Y; if (d < bd) { bd = d; ci = i; }
    if (Math.abs(X) > RC * 1.45 + reach || Math.abs(Y) > RC * 1.45 + reach) continue;
    const c = cluster(i);
    for (let j = 0; j < NS; j++) {
      const sx = GX[i] + c.x[j], sy = GY[i] + c.y[j]; if (Math.abs(sx - x) > reach || Math.abs(sy - y) > reach) continue;
      const id = key(i, j), B = systems.has(id) ? systems.get(id).bodies : U.edits[id], S0 = B ? B.filter(b => b.k === 's') : [{ x: 0, y: 0, m: c.m[j] }];
      out.push({ i, j, sx, sy, stars: S0.map(b => ({ x: sx + b.x, y: sy + b.y, m: b.m })) });
    }
  }
  return { list: out, ci, x, y };
}
// Moves a group (a lone body, or a stray star with its planets) by dt seconds. Bodies here use absolute positions.
function cruise(M, dt, N, tries = 400) {
  const pull = () => { for (const a of M) { let ax = 0, ay = 0; a.near = 1e9;
    for (const q of N.list) for (const t of q.stars) { const x = t.x - a.x, y = t.y - a.y, d2 = x * x + y * y + 400, d = Math.sqrt(d2), f = t.m / (d2 * d); ax += x * f; ay += y * f; if (d < a.near) a.near = d; }
    for (const b of M) if (b !== a) { const x = b.x - a.x, y = b.y - a.y, d2 = x * x + y * y + a.e * a.e + b.e * b.e, f = b.m / (d2 * Math.sqrt(d2)); ax += x * f; ay += y * f; }
    a.ax = ax; a.ay = ay; } };
  pull();
  while (dt > 1e-6 && tries-- > 0) {
    const w = Math.min(600, warp(Math.min(M[0].near, REACH))); let h = dt * w;
    for (const a of M) { h = Math.min(h, .03 * Math.min(a.near, REACH) / (Math.hypot(a.vx, a.vy) + 1)); for (const b of M) if (b !== a) { const d2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + a.e * a.e + b.e * b.e; h = Math.min(h, .05 * Math.sqrt(d2 * Math.sqrt(d2) / (a.m + b.m))); } }
    for (const a of M) { a.vx += a.ax * h / 2; a.vy += a.ay * h / 2; a.x += a.vx * h; a.y += a.vy * h; } pull();
    for (const a of M) { a.vx += a.ax * h / 2; a.vy += a.ay * h / 2; } dt -= h / w;
    for (const a of M) for (const q of N.list) { const x = a.x - q.sx, y = a.y - q.sy; if (x * x + y * y < ENTER * ENTER && x * a.vx + y * a.vy < 0) return { a, q }; }
    if (Math.hypot(M[0].x - N.x, M[0].y - N.y) > REACH * .4) return { far: true, dt };
  }
  return null;
}
function forecast(b, x, y, path, secs = 90) {              // which system will this end up in?
  const a = { x, y, vx: b.vx, vy: b.vy, m: b.m, e: 0 }; let N = nearby(x, y, REACH);
  for (let t = 0, k = 0; t < secs; t += .25, k++) { const o = cruise([a], .25, N, 60); if (path && k % 2) path.push([a.x, a.y]); if (o && o.q) return o.q; if (o && o.far) N = nearby(a.x, a.y, REACH); }
  return null;
}
const sysName = q => name(hash(U.seed, q.i, q.j + 7));
const shift = (b, dx, dy) => { b.x += dx; b.y += dy; for (let i = 0; i < b.trail.length; i += 2) { b.trail[i] += dx; b.trail[i + 1] += dy; } };
const stray = (b, ci) => ({ rogue: true, ci, x: GX[ci], y: GY[ci], bodies: [b], ext: 500, flashes: [], dx: 0, dy: 0, N: null, goal: null });
// Names in a pop-up are links: a planet is caught up with and followed, a star is flown to
const toStar = (q, text) => ({ text, go: () => goStar(q.i, q.j) }), toBody = b => ({ text: b.name, go: () => chase(b) });
const ownerOf = b => adrift.find(o => o.bodies[0] === b) || [...systems.values()].find(s => s.bodies.includes(b));
function whereIs(b) {                                      // absolute position, wherever it is by now
  const o = ownerOf(b); if (!o) return null; place(); if (o.rogue) return [GX[o.ci] + b.x, GY[o.ci] + b.y];
  const c = cluster(o.i); return [GX[o.i] + c.x[o.j] + b.x, GY[o.i] + c.y[o.j] + b.y];
}
function chase(b) {
  const p = whereIs(b); if (!p) return toast(`${b.name} is gone. It hit something.`); if (sel === b) return;
  const h = b.r * short() / 2 / 62; flyTo(p[0], p[1], h, () => { const o = ownerOf(b); if (o) pick(b, o); }, () => whereIs(b));
}
function depart(s, b) {
  place(); b.far = [b.x, b.y]; const q = forecast(b, s.x + b.x, s.y + b.y), o = stray(b, s.i); o.goal = q && sysName(q); shift(b, s.x - o.x, s.y - o.y);
  adrift.push(o); if (adrift.length > 40) { const x = adrift.shift(); if (sel === x.bodies[0]) pick(null); }
  if (sel === b) selSys = o; s.awake = time + 240;
  const P = toBody(b), A = toStar(s, s.name);
  toast(...(q && q.i === s.i && q.j === s.j ? [P, ' is on a long loop around ', A] : [P, ' left ', A, ...(q ? [', heading for ', toStar(q, sysName(q))] : [', bound for deep space'])]));
}
function arrive(o, q) {
  const b = o.bodies[0], s = system(q.i, q.j), a = Math.atan2(-b.far[1], b.far[0]); shift(b, o.x - s.x, o.y - s.y);
  b.d += a - Math.atan2(-b.y, b.x); delete b.far; adrift.splice(adrift.indexOf(o), 1);          // keep its pattern unbroken as the map changes
  s.bodies.push(b); forces(s.bodies); edited(s); if (sel === b) selSys = s; toast(toBody(b), ' has reached ', toStar(s, s.name));
}
function roam(dt) {
  const left = new Set(adrift), at0 = new Map(adrift.map(o => [o, [o.x + o.bodies[0].x, o.y + o.bodies[0].y]]));
  for (const o of [...adrift].sort((a, b) => b.bodies[0].m - a.bodies[0].m)) {
    if (!left.delete(o)) continue; const G = [o], b = o.bodies[0];
    if (b.k === 's') for (const p of left) if (Math.hypot(p.x + p.bodies[0].x - o.x - b.x, p.y + p.bodies[0].y - o.y - b.y) < 3000) { G.push(p); left.delete(p); }
    let t = dt;
    for (let n = 0; n < 4 && t > 0; n++) {
      if (!o.N || time - o.N.t > 4 || Math.hypot(o.x + b.x - o.N.x, o.y + b.y - o.N.y) > REACH * .4) { o.N = nearby(o.x + b.x, o.y + b.y, REACH); o.N.t = time; for (const p of G) { const c = o.N.ci; shift(p.bodies[0], p.x - GX[c], p.y - GY[c]); p.ci = c; p.x = GX[c]; p.y = GY[c]; } }
      const M = G.map(p => Object.assign(p.bodies[0], { x: p.x + p.bodies[0].x, y: p.y + p.bodies[0].y })), res = cruise(M, t, o.N);
      G.forEach(p => { p.bodies[0].x -= p.x; p.bodies[0].y -= p.y; });
      if (res && res.a) { arrive(G[M.indexOf(res.a)], res.q); break; } if (!res) break; t = res.dt;
    }
  }
  for (const o of adrift) { const b = o.bodies[0], q = at0.get(o); b.spin += b.rate * dt; if (q) { o.dx = o.x + b.x - q[0]; o.dy = o.y + b.y - q[1]; } }
}
const pattern = b => planetC(b.far ? { x: b.far[0], y: b.far[1], d: b.d } : b);

/* ---------- WebGL ---------- */
const GALV = HEAD + `layout(location=0) in vec2 at; layout(location=1) in vec4 rgba; uniform vec2 rot,cam_,sc; uniform float size,gain; out vec4 v;
void main(){ float t=rot.x+rot.y*(.8-length(at)),c=cos(t),s=sin(t); vec2 p=vec2(at.x*c-at.y*s,at.x*s+at.y*c)-cam_;
  gl_Position=vec4(p*sc,0,1); gl_PointSize=size*(.6+rgba.a); v=vec4(rgba.rgb,gain*(.45+.55*rgba.a)); }`;
const SPARKV = HEAD + `layout(location=0) in vec3 at; layout(location=1) in vec4 rgba; uniform vec2 sc; uniform float dpr; out vec4 v;
void main(){ gl_Position=vec4(at.xy*sc,0,1); gl_PointSize=at.z*dpr; v=rgba; }`;
// A starfield with no scale of its own: layers grow and are replaced, so every zoom level has depth
const SKY = HEAD + `in vec2 p; out vec4 o; uniform vec2 px,drift; uniform float z,amt; uniform vec3 tint;
float h(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 c=vec3(.037,.030,.045)+tint*(1.-.4*length(p));
  for(int k=0;k<4;k++){
    float a=z+float(k)*.25,f=fract(a),id=floor(a)*7.+float(k)*3.,s=mix(26.,150.,f*f); vec2 q=(p*px+drift*(.3+f))/s,i=floor(q),g=fract(q)-.5; float r=h(i+mod(id,97.)*1.7);
    vec2 j=vec2(h(i+3.1+mod(id,97.)),h(i+7.7+mod(id,89.)))-.5; float d=length(g-j*.8)*s;
    c+=amt*step(.6,r)*(r-.5)*sin(f*3.14159)*mix(vec3(1.,.82,.68),vec3(.75,.85,1.),h(i+9.))*smoothstep(1.4,.2,d);
  }
  o=vec4(c+(h(gl_FragCoord.xy)-.5)/200.,1);          // a little noise hides colour banding
}`;
const cv = $('view'), gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
let pr = {}, pal, vaoQ, vaoG, vaoS, vaoL, bufG, bufGC, bufS, bufSC;
function attrs(n0, n1, a, b) { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, n0, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, n1, gl.UNSIGNED_BYTE, true, 0, 0); return v; }
function setupGL() {
  pr = { sky: program(gl, QUAD, SKY), gal: program(gl, GALV, SRC.dot), spark: program(gl, SPARKV, SRC.dot), line: program(gl, LINEV, SRC.line) };
  for (const k of ['planet', 'star', 'core', 'glow', 'ring']) pr[k] = program(gl, QUAD, SRC[k]);
  pal = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, pal); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, palPix);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  [bufG, bufGC, bufS, bufSC] = [0, 0, 0, 0].map(() => gl.createBuffer());
  vaoQ = gl.createVertexArray(); vaoG = attrs(2, 4, bufG, bufGC); vaoS = attrs(3, 4, bufS, bufSC); vaoL = attrs(2, 4, bufS, bufSC);
  gl.bindVertexArray(vaoQ); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DITHER);
}
function loadGalaxy() {
  const a = new Float32Array(NC * 2); for (let i = 0; i < NC; i++) { a[i * 2] = gx[i]; a[i * 2 + 1] = gy[i]; }
  gl.bindBuffer(gl.ARRAY_BUFFER, bufG); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, bufGC); gl.bufferData(gl.ARRAY_BUFFER, gc, gl.STATIC_DRAW);
}
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2); W = cv.width = Math.max(1, Math.round(cv.clientWidth * dpr)); H = cv.height = Math.max(1, Math.round(cv.clientHeight * dpr));
}
const short = () => Math.min(cv.clientWidth, cv.clientHeight), scale = () => { S = short() / 2 / cam.h; };
const cx = () => 2 * dpr / W, cy = () => -2 * dpr / H;     // CSS px from the centre, to clip
function quad(n, x, y, r, set) {                           // all in CSS px from the centre
  const X = x * cx(), Y = y * cy(), w = r * cx(), h = -r * cy(); if (Math.abs(X) > 1 + w || Math.abs(Y) > 1 + h) return;
  const { p, u } = pr[n]; gl.useProgram(p); gl.uniform4f(u.box, X, Y, w, h); set(u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
const VN = 70000, vp = new Float32Array(VN * 3), vc = new Uint8Array(VN * 4); let vn = 0;
function spark(x, y, size, r, g, b, a) { if (vn >= VN || a <= .004) return; vp[vn * 3] = x; vp[vn * 3 + 1] = y; vp[vn * 3 + 2] = size; vc[vn * 4] = r; vc[vn * 4 + 1] = g; vc[vn * 4 + 2] = b; vc[vn * 4 + 3] = clamp(a, 0, 1) * 255; vn++; }
function upload(n) { gl.bindBuffer(gl.ARRAY_BUFFER, bufS); gl.bufferData(gl.ARRAY_BUFFER, vp.subarray(0, vn * n), gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, bufSC); gl.bufferData(gl.ARRAY_BUFFER, vc.subarray(0, vn * 4), gl.DYNAMIC_DRAW); }
function sparks() {
  if (!vn) return; const { p, u } = pr.spark; gl.useProgram(p); gl.bindVertexArray(vaoS); upload(3);
  gl.uniform2f(u.sc, cx(), cy()); gl.uniform1f(u.dpr, dpr); gl.drawArrays(gl.POINTS, 0, vn); gl.bindVertexArray(vaoQ); vn = 0;
}
function vert(x, y, c, a) { if (vn >= VN) return; vp[vn * 2] = x; vp[vn * 2 + 1] = y; vc[vn * 4] = c[0]; vc[vn * 4 + 1] = c[1]; vc[vn * 4 + 2] = c[2]; vc[vn * 4 + 3] = a * 255; vn++; }

/* ---------- Drawing, level by level ----------
   Each level fades into the next: galaxy dot, cluster, star, planets. */
let live = [], here = null, near = null, stars = [], drift = [0, 0];
const look = () => { const t = ss(Math.log(RG), Math.log(NEAR), Math.log(cam.h)); return { size: mix(1.15, 2.3, t), gain: mix(.42, .95, t) }; };   // same for both ways of drawing clusters
function draw() {
  scale(); gl.viewport(0, 0, W, H); gl.bindVertexArray(vaoQ); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pal);
  const hw = cv.clientWidth / 2, hh = cv.clientHeight / 2, far = cam.h > NEAR, L = look();
  { const { p, u } = pr.sky, c = palAt(gpa, .35), t = .05 * (1 - ss(NEAR, RG * .5, cam.h)); gl.useProgram(p); gl.uniform4f(u.box, 0, 0, 1, 1); gl.uniform2f(u.px, hw, -hh); gl.uniform2f(u.drift, ...drift);
    gl.uniform1f(u.z, ((-Math.log(cam.h) * .16) % 500 + 500) % 500); gl.uniform1f(u.amt, 1); gl.uniform3f(u.tint, c[0] / 255 * t, c[1] / 255 * t, c[2] / 255 * t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  const deep = ss(RG * .004, RG * .03, cam.h);           // the core's light fades as you leave it behind
  if (deep > 0) quad('glow', -cam.x * S, -cam.y * S, RG * .55 * S, u => gl.uniform4f(u.col, 1, .72, .45, .22 * deep));
  live = []; stars = []; near = null;
  if (far) {
    const { p, u } = pr.gal, [a, b] = turn(), k = RG * S; gl.useProgram(p); gl.bindVertexArray(vaoG);
    gl.uniform2f(u.rot, a, b); gl.uniform2f(u.cam_, cam.x / RG, cam.y / RG); gl.uniform2f(u.sc, k * cx(), k * cy());
    gl.uniform1f(u.size, L.size * dpr * 6); gl.uniform1f(u.gain, .035); gl.drawArrays(gl.POINTS, 0, NC);
    gl.uniform1f(u.size, L.size * dpr); gl.uniform1f(u.gain, L.gain); gl.drawArrays(gl.POINTS, 0, NC); gl.bindVertexArray(vaoQ);
  } else levels(hw, hh, L);
  const cr = RG * .028 * S; if (cr > 1 && deep > 0) quad('core', -cam.x * S, -cam.y * S, cr * 4, u => { gl.uniform1f(u.spin, U.T * .1); gl.uniform1f(u.hide, 1 - deep); gl.uniform1f(u.t, time); });
  for (const s of live) drawSystem(s);
  if (!far) for (const s of adrift) { s.x = GX[s.ci]; s.y = GY[s.ci]; drawSystem(s); }
  if (aim && here) {
    const X = here.x - cam.x, Y = here.y - cam.y; aim.path.forEach((q, i) => spark((X + q[0]) * S, (Y + q[1]) * S, 4.5, 255, 226, 205, 1 - i / aim.path.length * .8)); sparks();
    quad('ring', (X + aim.x) * S, (Y + aim.y) * S, 26, u => { gl.uniform4f(u.col, 1, .54, .36, 1); gl.uniform1f(u.w, .12); });
  }
}
function levels(hw, hh, L) {
  place(); const mx = hw / S + RC, my = hh / S + RC, rp = RC * S, dot = 1 - ss(9, 42, rp), frac = clamp((rp / 95) ** 1.7, 0, 1), show = NS * frac;
  let made = 0, best = 1e99;
  for (let i = 0; i < NC; i++) {
    const X = GX[i] - cam.x, Y = GY[i] - cam.y; if (X > mx || X < -mx || Y > my || Y < -my) continue;
    const a = gc[i * 4 + 3] / 255, ready = rp > 8 && (clusters.has(i) || made++ < 160);
    const d = ready || rp <= 8 ? dot : 1; if (d > 0) spark(X * S, Y * S, L.size * (.6 + a), gc[i * 4], gc[i * 4 + 1], gc[i * 4 + 2], d * L.gain * (.45 + .55 * a));
    const hz = .042 * (1 - ss(70, 420, rp)); if (hz > .004) spark(X * S, Y * S, Math.max(L.size * 6, rp * 2.7), gc[i * 4], gc[i * 4 + 1], gc[i * 4 + 2], hz);
    if (!ready) continue;
    const c = cluster(i), no = gone.get(i), n = Math.min(NS, Math.ceil(show) + 1);
    for (let j = 0; j < n; j++) {
      const x = (X + c.x[j]) * S, y = (Y + c.y[j]) * S; if (Math.abs(x) > hw + 40 + HALO * S || Math.abs(y) > hh + 40 + HALO * S) continue;
      if (no && no.has(j)) { if (HALO * S > 14) live.push(system(i, j)); continue; }
      const h = Math.log(c.m[j] / 3e5) / Math.log(12), r = 48 * Math.cbrt(c.m[j] / 8e5) * S, big = ss(20, 400, rp);
      spark(x, y, (1.9 + 2.6 * h) * mix(.8, 1.7, big), c.c[j * 3], c.c[j * 3 + 1], c.c[j * 3 + 2], clamp(show - j, 0, 1) * (1 - dot * .6) * (.5 + .5 * h) * (1 - ss(2, 8, r)));
      if (big > .5 && h > .25) spark(x, y, 26 * h * big, c.c[j * 3], c.c[j * 3 + 1], c.c[j * 3 + 2], .16 * h * (1 - ss(1, 6, r)));
      const q = x * x + y * y; if (q < best) { best = q; near = { i, j, x, y }; }
      if (rp > 60) stars.push({ i, j, x, y });
      if (HALO * S > 14) live.push(system(i, j));
    }
  }
  sparks();
}
const halo = [];                                           // icy rubble round each star, in the shape of its own Multibrot
function haloFor(n) {
  if (halo[n]) return halo[n]; const N = 150, E = 1.35, r = rng(n), cum = new Float32Array(N * N); let sum = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = (i + .5) / N * 2 * E - E, b = (j + .5) / N * 2 * E - E; let x = 0, y = 0, k = 0;
    while (k < 40 && x * x + y * y < 9) { const l = Math.hypot(x, y) ** n, w = Math.atan2(y, x) * n; x = l * Math.cos(w) + a; y = l * Math.sin(w) + b; k++; }
    sum += k >= 40 ? 0 : Math.max(0, k - 3) ** 1.6; cum[j * N + i] = sum;
  }
  const o = [];
  for (let q = 0; q < 520; q++) { const v = r() * sum; let lo = 0, hi = N * N - 1; while (lo < hi) { const m = lo + hi >> 1; if (cum[m] < v) lo = m + 1; else hi = m; } o.push([((lo % N + r()) / N * 2 - 1), ((lo / N | 0) + r()) / N * 2 - 1, r()]); }
  return halo[n] = o;
}
const sun = (B, b) => { let best = null, f = 0; for (const s of B) if (s.k === 's' && s !== b) { const g = s.m / ((s.x - b.x) ** 2 + (s.y - b.y) ** 2 + 1); if (g > f) { f = g; best = s; } } return best; };
function drawSystem(s) {
  const X = s.x - cam.x, Y = s.y - cam.y, sp = s.ext * S, B = s.bodies, vis = s.rogue ? 1 : ss(9, 45, sp);
  const ha = s.rogue ? 0 : ss(14, 90, HALO * S) * (1 - .75 * ss(150, 700, sp)), C = Math.cos(s.ang + time * .004), D = Math.sin(s.ang + time * .004);
  if (ha > .01) for (const q of haloFor(s.n)) spark((X + (q[0] * C - q[1] * D) * HALO) * S, (Y + (q[0] * D + q[1] * C) * HALO) * S, 1.2 + q[2] * 1.5, 170, 205, 235, ha * (.2 + .5 * q[2]));
  sparks();
  if (U.trails && vis > 0) {
    for (const b of B) { const T = b.trail, n = T.length / 2; if (n < 4) continue;
      const c = b.k === 's' ? [255, 170, 100] : palAt(b.pa, .4), w = clamp(b.r * S * .3, .5, 2.6); let lx, ly, qx, qy;
      for (let i = 0; i < n; i++) {
        const x = (X + T[i * 2]) * S, y = (Y + T[i * 2 + 1]) * S, j = Math.min(i + 1, n - 1), k = Math.max(j - 1, 0), dx = T[j * 2] - T[k * 2], dy = T[j * 2 + 1] - T[k * 2 + 1], l = Math.hypot(dx, dy) || 1, a = i / n, e = w * a;
        const ex = x - dy / l * e, ey = y + dx / l * e, fx = x + dy / l * e, fy = y - dx / l * e, A = a * a * .5 * vis;
        if (i) { vert(lx, ly, c, A); vert(qx, qy, c, A); vert(ex, ey, c, A); vert(qx, qy, c, A); vert(ex, ey, c, A); vert(fx, fy, c, A); }
        lx = ex; ly = ey; qx = fx; qy = fy;
      } }
    if (vn) { const { p, u } = pr.line; gl.useProgram(p); gl.bindVertexArray(vaoL); upload(2); gl.uniform4f(u.view, 0, 0, cx(), cy()); gl.drawArrays(gl.TRIANGLES, 0, vn); gl.bindVertexArray(vaoQ); vn = 0; }
  }
  for (const b of B) if (b.k === 's') {
    const r = b.r * S, x = (X + b.x) * S, y = (Y + b.y) * S, h = clamp(Math.log(b.m / 3e5) / Math.log(12), 0, 1); if (r < .4) continue; const f = ss(.4, 2.5, r);
    quad('glow', x, y, r * 7, u => gl.uniform4f(u.col, h > .7 ? .5 : 1, .5, h > .7 ? 1 : .22, .28 * f));
    if (r > 1.2) quad('star', x, y, r * 3.4, u => { gl.uniform1f(u.n, b.n); gl.uniform1f(u.spin, b.spin * .5); gl.uniform1f(u.t, time); gl.uniform1f(u.heat, h); });
    if (b === sel && r < 45) ring(x, y, r);
  }
  for (const b of B) if (b.k === 'p') {
    const r = b.r * S, x = (X + b.x) * S, y = (Y + b.y) * S, c = palAt(b.pa, .42), t = sun(B, b), l = t ? [t.x - b.x, b.y - t.y] : [-1, 1], k = Math.hypot(...l) || 1;
    spark(x, y, 3.4, c[0], c[1], c[2], .9 * vis * (1 - ss(1.5, 4, r)));
    if (r > 1) quad('planet', x, y, r * 1.3, u => { const C = pattern(b); gl.uniform2f(u.c, ...C); gl.uniform2f(u.lit, l[0] / k, l[1] / k); gl.uniform1f(u.spin, b.spin); gl.uniform1f(u.tilt, b.tilt);
      gl.uniform1f(u.pa, b.pa); gl.uniform1f(u.pb, b.pb); gl.uniform1f(u.mixv, b.mix); gl.uniform1f(u.px, 1 / (r * dpr)); });
    if (b === sel && r < 45) ring(x, y, r); else if (s.rogue && r < 5) quad('ring', x, y, 11, u => { gl.uniform4f(u.col, 1, .7, .5, .55); gl.uniform1f(u.w, .16); });
  }
  sparks();
  for (const f of s.flashes) quad('glow', (X + f.x) * S, (Y + f.y) * S, f.r * (1 + f.t * 3) * S, u => gl.uniform4f(u.col, 1, .86, .66, 1.6 * (1 - f.t) ** 2));
}
function ring(x, y, r) { quad('ring', x, y, r * 1.45 + 6, u => { gl.uniform4f(u.col, 1, .95, .9, .8); gl.uniform1f(u.w, 2 / (r * 1.45 + 6)); }); }

/* ---------- Flying ----------
   Smooth zoom-and-pan path (van Wijk and Nuij): backs out, crosses over, dives in. */
let fly = null, sel = null, selSys = null;
function flyTo(x, y, h, then, track) {                     // track: where a moving target is now
  pick(null); const dx = x - cam.x, dy = y - cam.y, d = Math.hypot(dx, dy), w0 = cam.h, w1 = h, R = 1.35;
  if (calm) { cam.x = x; cam.y = y; cam.h = h; then && then(); return; }
  if (d < w0 * 1e-3 && d < w1) { const L = Math.abs(Math.log(w1 / w0)); fly = { t: 0, d: clamp(L * .5, .5, 9), then, track, x, y, at: u => [x - dx * (1 - u), y - dy * (1 - u), w0 * (w1 / w0) ** u, 1] }; return; }
  const b0 = (w1 * w1 - w0 * w0 + R ** 4 * d * d) / (2 * w0 * R * R * d), b1 = (w1 * w1 - w0 * w0 - R ** 4 * d * d) / (2 * w1 * R * R * d), r0 = -Math.asinh(b0), r1 = -Math.asinh(b1), L = (r1 - r0) / R;
  fly = { t: 0, d: clamp(L * .55, .8, 10), then, track, x, y, at: u => {
    const s = R * u * L + r0, k = w0 / (R * R) * (Math.cosh(r0) * Math.tanh(s) - Math.sinh(r0)) / d, w = w0 * Math.cosh(r0) / Math.cosh(s);
    return u >= 1 ? [x, y, w1, 1] : [cam0.x + dx * k, cam0.y + dy * k, w, k];
  } }; const cam0 = { ...cam };
}
const goCluster = i => { place(); flyTo(GX[i], GY[i], RC * 1.15); };
const goStar = (i, j) => { place(); const s = system(i, j); flyTo(s.x, s.y, s.ext * 1.12); };
function level() { return cam.h > RC * 5 ? 'galaxy' : here ? 'system' : 'cluster'; }

/* ---------- Editing a system ---------- */
const sized = (k, t) => k === 'p' ? { m: 60 * 12 ** t } : { m: 3e5 * 12 ** t };
let aim = null;
function put(k, x, y, vx, vy) {
  const s = here; if (s.bodies.length >= 40) return toast('This system is full. Remove something first.');
  const n = s.bodies.filter(b => b.k === 'p').length;
  s.bodies.push(body(k, { ...sized(k, U.amt), x, y, vx, vy, name: k === 's' ? s.name + ' II' : `${s.name} ${'bcdefghijklmnopqrstuvwxyz'[n] || n}`, spin: Math.random() * 6, rate: .12 + Math.random() * .2, tilt: Math.random() - .5, d: Math.random() - .5, pa: Math.floor(Math.random() * 8) }));
  forces(s.bodies); edited(s); save(); used();
}
function tapAdd(k, x, y) {
  const s = sun(here.bodies, { x, y }), o = body(k, sized(k, U.amt)); if (!s) return put(k, x, y, 0, 0);
  const dx = x - s.x, dy = y - s.y, r = Math.hypot(dx, dy) || 1, heavy = o.m > .03 * s.m, v = circ(s.m + (heavy ? o.m : 0), r, Math.hypot(s.e, o.e)), t = heavy ? s.m / (s.m + o.m) : 1;
  const w = here.bodies.find(b => b.k === 'p'), dir = w && (w.x - s.x) * (w.vy - s.vy) - (w.y - s.y) * (w.vx - s.vx) < 0 ? 1 : -1, ux = dy / r * v * dir, uy = -dx / r * v * dir;   // go round the same way as the others
  const vx = s.vx + ux * t, vy = s.vy + uy * t; if (heavy) { s.vx -= ux * (1 - t); s.vy -= uy * (1 - t); } put(k, x, y, vx, vy);
}
function aimAt(x, y, dx, dy) {
  const s = sun(here.bodies, { x, y }); aim = { x, y, vx: (s ? s.vx : 0) + dx * .6, vy: (s ? s.vy : 0) + dy * .6, path: [] };
  const B = here.bodies.map(b => ({ ...b })), me = body(U.tool, { ...sized(U.tool, U.amt), x, y, vx: aim.vx, vy: aim.vy }), h = 1 / 60, far = B.length > 14 ? 1200 : 3600; B.push(me); forces(B);
  aim.end = 'orbit';
  for (let i = 0; i < far; i++) {                        // look a minute ahead for the outcome, draw the first part
    for (const b of B) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; b.x += b.vx * h; b.y += b.vy * h; } forces(B); for (const b of B) { b.vx += b.ax * h / 2; b.vy += b.ay * h / 2; }
    const hit = B.find(b => b !== me && Math.hypot(b.x - me.x, b.y - me.y) < (b.r + me.r) * .85); if (hit) { aim.end = 'hit ' + hit.name; break; } if (i % 12 === 11 && i < 720) aim.path.push([me.x, me.y]);
    if (Math.hypot(me.x, me.y) > LEAVE && me.x * me.vx + me.y * me.vy > 0) {
      const p = [], q = forecast(me, here.x + me.x, here.y + me.y, p); for (const v of p) aim.path.push([v[0] - here.x, v[1] - here.y]);
      aim.end = !q ? 'void' : q.i === here.i && q.j === here.j ? 'loop' : sysName(q); break;
    }
  }
}
const ENDS = { orbit: 'Stays in this system', void: 'Heading for deep space', loop: 'A long loop, then back here' };
// Names at the edge of the screen show which way the neighbouring stars are
let nb = { id: null, list: [] };
function signs() {
  const on = placing() && !sel && !fly; $('near').hidden = !on; if (!on) return;
  if (nb.id !== here.id) { const L = nearby(here.x, here.y, 2.5e5).list.map(q => ({ q, d: Math.hypot(q.sx - here.x, q.sy - here.y), a: Math.atan2(q.sy - here.y, q.sx - here.x) })).filter(o => o.d > 1).sort((a, b) => a.d - b.d), out = [];
    for (const o of L) if (out.length < 5 && out.every(p => Math.abs(Math.atan2(Math.sin(o.a - p.a), Math.cos(o.a - p.a))) > .6)) out.push(o);
    nb = { id: here.id, list: out }; $('near').replaceChildren(...out.map(o => { const e = document.createElement('span'), i = document.createElement('i'); i.style.transform = `rotate(${o.a}rad)`; e.append(i, sysName(o.q)); return e; })); }
  const X = (here.x - cam.x) * S, Y = (here.y - cam.y) * S, hw = cv.clientWidth / 2, hh = cv.clientHeight / 2, x0 = -hw + 52, x1 = hw - 52, y0 = -hh + 130, y1 = hh - 235;
  nb.list.forEach((o, k) => { const c = Math.cos(o.a), t = Math.sin(o.a); let d = o.d * S; d = Math.min(d, c > 0 ? (x1 - X) / c : c < 0 ? (x0 - X) / c : 1e9, t > 0 ? (y1 - Y) / t : t < 0 ? (y0 - Y) / t : 1e9);
    const e = $('near').children[k]; e.style.opacity = d > 40 ? 1 : 0; e.style.transform = `translate(${hw + X + c * d}px,${hh + Y + t * d}px) translate(-50%,-50%)`; });
}

/* ---------- Touch, mouse, keys ---------- */
const ptr = new Map(); let g = null;
const at = e => ({ x: e.clientX - cv.clientWidth / 2, y: e.clientY - cv.clientHeight / 2 });
const two = () => { const [a, b] = [...ptr.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
function magnet(p) {                                       // zoom towards the nearest dot, so you never end up in empty space
  if (cam.h > NEAR) return p; let q = null, d = 1e99; place();
  if (RC * S < 60) { let b = -1; for (let i = 0; i < NC; i++) { const x = (GX[i] - cam.x) * S - p.x, y = (GY[i] - cam.y) * S - p.y, e = x * x + y * y; if (e < d) { d = e; b = i; } } q = { x: (GX[b] - cam.x) * S, y: (GY[b] - cam.y) * S }; }
  else if (50 * S < 25) for (const s of stars) { const e = (s.x - p.x) ** 2 + (s.y - p.y) ** 2; if (e < d) { d = e; q = s; } }
  return q || p;
}
function zoom(f, p = { x: 0, y: 0 }) {
  scale(); const h = clamp(cam.h / f, 14, RG * 1.6), k = short() / 2;
  if (!sel) {
    const a = f > 1 ? magnet(p) : p; cam.x += a.x * (cam.h - h) / k; cam.y += a.y * (cam.h - h) / k;
    if (a !== p && Math.hypot(a.x - p.x, a.y - p.y) > 40) { const t = (1 - h / cam.h) * .8 * h / k; cam.x += (a.x - p.x) * t; cam.y += (a.y - p.y) * t; }   // draw a distant one in under the fingers
  }
  cam.h = h; scale(); bound();
}
function bound() { const r = Math.hypot(cam.x, cam.y), m = RG * 1.2; if (r > m) { cam.x *= m / r; cam.y *= m / r; } }
function pan(dx, dy) { if (!dx && !dy) return; if (sel) pick(null); scale(); cam.x -= dx / S; cam.y -= dy / S; drift[0] = (drift[0] - dx * .35) % 1e5; drift[1] = (drift[1] - dy * .35) % 1e5; bound(); }
const local = p => [cam.x - here.x + p.x / S, cam.y - here.y + p.y / S];
const placing = () => here && U.tool !== 'look';
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); if (ptr.size >= 2) return; cv.setPointerCapture(e.pointerId); sheet(false); fly = null;
  ptr.set(e.pointerId, at(e)); if (ptr.size === 1) g = { p: at(e), far: 0, multi: false }; else { g.multi = true; aim = null; g.q = two(); }
});
cv.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId); if (!o || !g) return; const p = at(e); ptr.set(e.pointerId, p);
  if (ptr.size === 2) { const a = g.q, b = two(); if (!sel) pan(b.x - a.x, b.y - a.y); zoom(b.d / a.d, b); g.q = b; return; }
  if (g.multi) return; g.far = Math.max(g.far, Math.hypot(p.x - g.p.x, p.y - g.p.y)); if (g.far < 9) return;
  if (placing()) { if (!aim) g.w = local(g.p); g.v = [...g.w, (p.x - g.p.x) / S, (p.y - g.p.y) / S]; if (!aim) aimAt(...g.v); else g.due = true; } else pan(p.x - o.x, p.y - o.y);
});
function up(e) {
  if (!ptr.delete(e.pointerId) || !g || ptr.size) return; const q = g, a = aim; g = aim = null; if (e.type === 'pointercancel' || q.multi) return;
  if (a && here) { if (q.due) { aimAt(...q.v); [q.a, aim] = [aim, null]; } const f = q.a || a; return put(U.tool, f.x, f.y, f.vx, f.vy); }
  if (q.far < 9) tap(q.p);
}
function tap(p) {
  scale();
  if (cam.h < NEAR) { let b = null, d = 26; for (const o of adrift) { const e = Math.hypot((o.x + o.bodies[0].x - cam.x) * S - p.x, (o.y + o.bodies[0].y - cam.y) * S - p.y) - o.bodies[0].r * S; if (e < d) { d = e; b = o; } } if (b) return pick(b.bodies[0], b); }
  if (cam.h > NEAR || RC * S < 45) { place(); let b = -1, d = 46; for (let i = 0; i < NC; i++) { const e = Math.hypot((GX[i] - cam.x) * S - p.x, (GY[i] - cam.y) * S - p.y); if (e < d) { d = e; b = i; } } if (b >= 0) { goCluster(b); used(); } return; }
  if (here) {
    let b = null, d = 0; for (const o of here.bodies) { const e = Math.hypot((here.x + o.x - cam.x) * S - p.x, (here.y + o.y - cam.y) * S - p.y) - Math.max(o.r * S * 1.1, 24); if (e < d) { d = e; b = o; } }
    if (b) return pick(b, here); if (sel) return pick(null);
    if (here.ext * S < 60) return goStar(here.i, here.j);
    if (placing()) return tapAdd(U.tool, ...local(p));
  }
  let s = null, d = 50; for (const o of stars) { const e = Math.hypot(o.x - p.x, o.y - p.y); if (e < d && !(here && here.i === o.i && here.j === o.j)) { d = e; s = o; } }
  if (s) { goStar(s.i, s.j); used(); }
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('touchend', e => e.preventDefault(), { passive: false });
cv.addEventListener('wheel', e => { e.preventDefault(); fly = null; zoom(Math.exp(-clamp(e.deltaY, -80, 80) * (e.ctrlKey ? .012 : .005)), at(e)); }, { passive: false });
for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
cv.addEventListener('keydown', e => {
  const m = { ArrowLeft: [50, 0], ArrowRight: [-50, 0], ArrowUp: [0, 50], ArrowDown: [0, -50] }[e.key];
  if (m) pan(...m); else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); else if (e.key === ' ') $('pause').click(); else if (e.key === 'Escape') pick(null); else return;
  e.preventDefault();
});

/* ---------- Interface ---------- */
let toastT, seen = false; const sup = n => '⁰¹²³⁴⁵⁶⁷⁸⁹'[n], cTxt = c => `${c[0].toFixed(2)} ${c[1] < 0 ? '−' : '+'} ${Math.abs(c[1]).toFixed(2)}i`;
function toast(...parts) {                                 // text, or { text, go } for a name you can tap
  const e = $('toast'), links = parts.some(p => p.go); clearTimeout(toastT);
  e.replaceChildren(...parts.map(p => { if (!p.go) return p; const b = document.createElement('button'); b.textContent = p.text; b.onclick = () => { e.classList.remove('on'); sheet(false); used(); p.go(); }; return b; }));
  e.classList.add('on'); toastT = setTimeout(() => e.classList.remove('on'), links ? 7000 : 2400);
}
function used() { seen = true; }
let shown = '';
function label() {
  const L = level(); let n, i;
  if (L === 'galaxy') { n = name(hash(U.seed, 5)) + ' galaxy'; i = '22 million stars, on a Julia set'; }
  else if (L === 'system') { const p = here.bodies.filter(b => b.k === 'p').length, s = here.bodies.filter(b => b.k === 's').sort((a, b) => b.m - a.m)[0]; n = here.name; i = `${s ? `z${sup(s.n)} + c star` : 'No star'}, ${p} planet${p === 1 ? '' : 's'}`; }
  else if (sel && selSys.rogue) { n = sel.name; i = selSys.goal ? 'Heading for ' + selSys.goal : 'Adrift between the stars'; }
  else if (near && Math.hypot(near.x, near.y) < cv.clientHeight) { const c = cluster(near.i); n = name(hash(U.seed, near.i, 3)) + ' cluster'; i = `220 stars, on Julia set ${cTxt(toC(1.025, c.th))}`; }
  else { n = 'Between the stars'; i = 'Pinch out to find your way'; }
  const h = aim ? ENDS[aim.end] || (aim.end.startsWith('hit ') ? 'Will ' + aim.end : `Heading for ${aim.end}`) : placing() ? { p: 'Tap for a planet in orbit. Drag to fling one.', s: 'Tap for a star in orbit. Drag to fling one.' }[U.tool] : { galaxy: 'Pinch in anywhere, or tap to fly there', cluster: 'Tap a star to visit it', system: 'Tap a planet to follow it' }[L];
  const k = [n, i, h, L, seen, U.tool, !!sel, !!fly, !!aim].join(); if (k === shown) return; shown = k;
  $('h-name').textContent = n; $('h-info').textContent = i; $('hint').textContent = h; $('hint').style.opacity = aim ? 1 : fly || sel || (seen && L !== 'cluster') ? 0 : 1;
  $('dock').hidden = L !== 'system'; $('nav').className = L !== 'system' ? '' : U.tool === 'look' ? 'mid' : 'up'; $('hint').className = L === 'system' ? 'up' : ''; $('out').hidden = L === 'galaxy';
}
function chrome() {
  for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.t === U.tool);
  $('size').hidden = U.tool === 'look'; $('amount').value = U.amt;
  $('size').lastElementChild.textContent = U.tool === 's' ? `Power: z${sup(power(sized('s', U.amt).m))} + c` : U.amt < .33 ? 'Small' : U.amt < .67 ? 'Medium' : 'Large';
  $('pause').setAttribute('aria-pressed', U.pause); $('pause').setAttribute('aria-label', U.pause ? 'Play' : 'Pause'); $('picon').setAttribute('d', U.pause ? 'M7 4l13 8-13 8z' : 'M8 5v14M16 5v14');
  $('t-trails').setAttribute('aria-checked', U.trails); $('spd').value = Math.log2(U.speed); $('spd-o').textContent = +U.speed.toFixed(2) + '×';
}
function pick(b, s) { sel = b; selSys = b ? s || selSys : null; $('card').hidden = !b; if (b) { used(); card(); if (b.r * S < 34) fly = { t: 0, d: calm ? .01 : 1, zoom: [cam.h, b.r * short() / 2 / 62] }; } }
function card() {
  const b = sel, c = b.k === 'p' ? pattern(b) : null; $('c-name').textContent = b.name; $('c-map').hidden = !c;
  $('c-info').textContent = c ? `Julia planet, z² + (${cTxt(c)}). The dot is its place on the Mandelbrot set.` : `Multibrot star, z${sup(b.n)} + c, with ${b.n - 1}-fold symmetry.`; if (!c) return;
  const x = $('c-map').getContext('2d'); x.drawImage(mini, 0, 0, 492, 300); x.beginPath(); x.arc((c[0] + 2.35) / .0145 * 2, (75 - c[1] / .0145) * 2, 11, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#1a1519'; x.stroke();
}
let sure = 0;
function sheet(on) {
  $('sheet').classList.toggle('on', on); if (!on) return; sure = 0; $('fresh').textContent = 'Make a new galaxy';
  const k = Object.keys(U.edits).reverse(); $('saved').replaceChildren(...(k.length ? k.slice(0, 12).map(q => { const [i, j] = q.split(':').map(Number), b = document.createElement('button'); b.className = 'act'; b.textContent = name(hash(U.seed, i, j + 7)); b.onclick = () => { sheet(false); goStar(i, j); }; return b; })
    : [Object.assign(document.createElement('p'), { className: 'dim', textContent: 'None yet. Add a planet to any system and it will be listed here.' })]));
}
$('menu').onclick = () => sheet(!$('sheet').classList.contains('on')); $('done').onclick = () => sheet(false);
$('pause').onclick = () => { U.pause = !U.pause; chrome(); };
$('out').onclick = () => { if (sel && selSys.rogue) return goCluster(selSys.ci); if (sel && here) { flyTo(here.x, here.y, here.ext * 1.12); return; } if (level() === 'system') { flyTo(GX[here.i], GY[here.i], RC * 1.15); } else flyTo(0, 0, RG * .7); };
$('rand').onclick = () => { used(); goStar(Math.floor(Math.random() * NC), Math.floor(Math.random() * 60)); };
for (const b of $('tools').children) b.onclick = () => { U.tool = b.dataset.t; if (U.tool !== 'look') pick(null); chrome(); };
$('amount').oninput = e => { U.amt = +e.target.value; chrome(); }; $('spd').oninput = e => { U.speed = 2 ** +e.target.value; chrome(); };
$('t-trails').onclick = () => { U.trails = !U.trails; chrome(); };
$('c-close').onclick = () => pick(null);
$('c-del').onclick = () => { const b = sel, s = selSys; pick(null); if (s.rogue) { adrift.splice(adrift.indexOf(s), 1); return save(); } s.bodies.splice(s.bodies.indexOf(b), 1); forces(s.bodies); edited(s); save(); };
$('fresh').onclick = () => { if (Object.keys(U.edits).length && !sure++) { $('fresh').textContent = 'Tap again: this erases the systems you changed'; return; } sheet(false); pick(null); here = null; live = []; U.seed = Math.floor(Math.random() * 1e9); U.edits = {}; adrift = []; gone.clear(); nb.id = null; U.T = 0; makeGalaxy(); loadGalaxy(); Object.assign(cam, { x: 0, y: 0, h: RG * .7 }); save(); };

/* ---------- Saving ---------- */
const KEY = 'fractal-universe';
function save() { for (const [k, s] of systems) if (U.edits[k]) { const a = s.awake; edited(s); s.awake = a; } U.drift = adrift.map(o => { const { trail, ax, ay, e, n, r, near, ...b } = o.bodies[0]; return { ci: o.ci, goal: o.goal, b }; }); try { localStorage.setItem(KEY, JSON.stringify({ v: 1, U, cam })); } catch {} }
function restore() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY)); if (!o || o.v !== 1 || !Number.isFinite(o.U.seed) || !Number.isFinite(o.U.T)) return;
    for (const k in U) if (typeof o.U[k] === typeof U[k]) U[k] = o.U[k]; U.pause = false;
    for (const k of Object.keys(U.edits)) { const [i, j] = k.split(':').map(Number), B = U.edits[k]; if (!(i >= 0 && i < NC && j >= 0 && j < NS) || !Array.isArray(B) || !B.every(b => 'ps'.includes(b.k) && ['x', 'y', 'vx', 'vy', 'm', 'd', 'spin', 'pa', 'pb', 'mix'].every(q => Number.isFinite(b[q])))) delete U.edits[k]; }
    const okB = b => b && 'ps'.includes(b.k) && ['x', 'y', 'vx', 'vy', 'm', 'd', 'spin', 'pa', 'pb', 'mix'].every(q => Number.isFinite(b[q]));
    U.drift = Array.isArray(U.drift) ? U.drift.filter(d => d && d.ci >= 0 && d.ci < NC && okB(d.b) && Array.isArray(d.b.far)) : [];
    if (['x', 'y', 'h'].every(k => Number.isFinite(o.cam[k])) && o.cam.h > 0) Object.assign(cam, o.cam);
  } catch {}
}

/* ---------- Main loop ---------- */
let last = 0, raf = 0, tick = 0;
function advance(dt) {
  time += dt; if (!fly && !ptr.size) U.T += dt * ss(NEAR * 1.4, RG * .6, cam.h);       // galaxy time stops as you go in
  if (cam.h < NEAR) placedT !== U.T && place();
  const run = new Set(live); for (const s of systems.values()) if (s.awake > time) run.add(s);      // systems with a new arrival keep going out of sight
  const n = Math.max(1, Math.ceil(dt * 120));
  for (const s of run) { if (s.ext * S > 6 || s.awake > time) for (let i = 0; i < n; i++) step(s, dt / n); for (const f of s.flashes) f.t += dt * 1.6; s.flashes = s.flashes.filter(f => f.t < 1); }
  if (adrift.length && cam.h < NEAR * 1.4) roam(dt);
  if (++tick % 3 === 0) for (const s of [...run, ...adrift]) for (const b of s.bodies) { b.trail.push(b.x, b.y); if (b.trail.length > 360) b.trail.splice(0, 2); }
}
function pickHere() {
  let b = null, d = 1e99; for (const s of live) { const e = Math.hypot(s.x - cam.x, s.y - cam.y) - s.ext; if (e < d) { d = e; b = s; } }
  here = sel && !selSys.rogue ? selSys : b && cam.h < 4500 && d < cam.h * 2 ? b : null;
}
function move(dt) {
  if (fly) {
    fly.t += dt / fly.d; const t = Math.min(1, fly.t), u = t * t * (3 - 2 * t), f = fly;
    if (f.zoom) cam.h = Math.exp(mix(Math.log(f.zoom[0]), Math.log(f.zoom[1]), u)); else { const [x, y, h, k] = f.at(u), p = f.track && f.track(); cam.x = x + (p ? (p[0] - f.x) * k : 0); cam.y = y + (p ? (p[1] - f.y) * k : 0); cam.h = h; }
    if (t >= 1) { fly = null; f.then && f.then(); }
  }
  if (sel) { scale(); const k = 1 - Math.exp(-dt * 7), v = U.pause || aim ? 0 : 1 - k, o = selSys.rogue ? selSys : { dx: sel.vx * dt * U.speed, dy: sel.vy * dt * U.speed }; cam.x += (selSys.x + sel.x - cam.x) * k + o.dx * v; cam.y += (selSys.y + sel.y - 50 / S - cam.y) * k + o.dy * v; }
}
function frame(now) {
  raf = requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0, .05); last = now;
  if (g && g.due && aim && now > (g.next || 0)) { const t = performance.now(); aimAt(...g.v); g.due = false; g.next = now + 3 * (performance.now() - t); }   // never spend more than about a third of the time on the preview
  if (!U.pause && !aim) advance(dt * U.speed); move(dt); draw(); pickHere(); if (sel && tick % 4 === 0) card(); label(); signs();
}
if (!gl) { $('hint').textContent = 'This browser has no WebGL 2. It needs iOS 15 or later.'; }
else {
  U.seed = Math.floor(Math.random() * 1e9); cam.h = RG * .7; restore(); setupGL(); makeGalaxy(); place();
  adrift = U.drift.map(d => Object.assign(stray(body(d.b.k, d.b), d.ci), { goal: typeof d.goal === 'string' ? d.goal : null }));
  for (const k in U.edits) if (!U.edits[k].some(b => b.k === 's')) { const [i, j] = k.split(':').map(Number); gone.set(i, (gone.get(i) || new Set()).add(j)); }
  loadGalaxy(); resize(); chrome();
  const ro = new ResizeObserver(resize); ro.observe(cv);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); cancelAnimationFrame(raf); });
  cv.addEventListener('webglcontextrestored', () => { setupGL(); loadGalaxy(); raf = requestAnimationFrame(frame); });
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  raf = requestAnimationFrame(t => { last = t; frame(t); });
}
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
}
