'use strict';
{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Fixed-point numbers ----------
   Positions are BigInts with 160 fractional bits, so the centre of the view
   stays exact far beyond what 64-bit floats can hold. */
const P = 160n, TWO_P = 2 ** 160, ONE = 1n << P;
const fix = x => BigInt(Math.round(x * TWO_P));
const num = b => Number(b) / TWO_P;
const abs = b => b < 0n ? -b : b;
const TEN = 10n ** 45n;
function toDec(b) {
  const s = (abs(b) * TEN >> P).toString().padStart(46, '0');
  return (b < 0n ? '-' : '') + s.slice(0, -45) + '.' + (s.slice(-45).replace(/0+$/, '') || '0');
}
function fromDec(s) {
  const m = /^\s*([+-]?)(\d{1,3})(?:\.(\d{0,60}))?\s*$/.exec(s);
  if (!m) throw Error('bad number');
  const f = m[3] || '', v = (BigInt(m[2] + f) << P) / 10n ** BigInt(f.length);
  return m[1] === '-' ? -v : v;
}

/* ---------- The fractals ---------- 
   s = half the width of the full view; flip = y axis points down.
   places: [name, x, y, magnification] */
const SETS = {
  mandelbrot: { name: 'Mandelbrot', f: 'z² + c', x: -.65, y: 0, s: 1.45, deg: 2, places: [
    ['Seahorse valley', '-0.743643887037151', '0.131825904205330', 900],
    ['Seahorse tail', '-0.743643887037151', '0.131825904205330', 4e8],
    ['Elephant valley', '0.2925755', '-0.0149977', 900],
    ['Hidden twin', '-1.7548776662', '0', 45],
    ['Lightning island', '-0.0452407411', '0.9868162204', 300],
    ['Lace shore', '-0.7269', '0.1889', 150]] },
  julia: { name: 'Julia', f: 'z² + fixed c', x: 0, y: 0, s: 1.6, deg: 2, places: [] },
  ship: { name: 'Burning Ship', f: '(|x| + i|y|)² + c', x: -.45, y: -.5, s: 1.6, deg: 2, flip: 1, places: [
    ['The ship', '-1.7615', '-0.0282', 32],
    ['Twin masts', '-1.8613', '-0.0015', 200],
    ['Harbour towers', '-1.5723', '-0.015', 60],
    ['Little ship', '-1.625', '-0.003', 60]] },
  tricorn: { name: 'Tricorn', f: 'conj(z)² + c', x: -.25, y: 0, s: 1.9, deg: 2, places: [
    ['Left arm', '-1.4', '0', 14],
    ['Upper arm', '0.7', '1.2124', 14],
    ['Hidden twin', '-1.7548776662', '0', 45]] },
  cubic: { name: 'Multibrot', f: 'z³ + c', x: 0, y: 0, s: 1.3, deg: 3, places: [
    ['Upper bud', '0', '1.09', 14],
    ['Side valley', '0.3849', '0', 10],
    ['Deep garden, 10²⁴×', '0.206818538801838462955812663009347779886498495', '-0.986239256545855156876143003807335662336383053', 1e24]] },
  celtic: { name: 'Celtic', f: '|Re z²| fold', x: -.65, y: 0, s: 1.6, deg: 2, places: [
    ['Left spire', '-1.4', '0', 10],
    ['Cliff edge', '-1.25', '0.4', 14]] },
  newton: { name: 'Newton', f: 'roots of z³ − 1', x: 0, y: 0, s: 1.6, kind: 1, places: [
    ['The centre', '0', '0', 12],
    ['Centre, 10²⁴×', '0', '0', 1e24]] },
  triangle: { name: 'Sierpinski', f: 'triangle, cut in 4', x: .5, y: .43, s: .56, kind: 2, base: 2, places: [
    ['Top corner', '0.5', '0.8660254037844386', 32],
    ['Touching corners', '0.25', '0.4330127018922193', 64],
    ['Same again, 10²⁴×', '0.526530550544434696087339108940257906161815852', '0.478065955630444347306688216163481724037827278', 1e24]] },
  carpet: { name: 'Carpet', f: 'square, cut in 9', x: .5, y: .5, s: .56, kind: 2, base: 3, places: [
    ['Window sill', '0.5', '0.3333333333333333333333333333333333333', 20],
    ['Same again, 10²⁴×', '0.470299985043347511886664642900413469782790166', '0.297099984369165468009902740643320064057277813', 1e24]] },
};
const JULIAS = [['Spirals', -.7269, .1889], ['Rabbit', -.123, .745], ['Dragon', -.8, .156], ['Lightning', 0, 1],
  ['Siegel disk', -.390541, -.586788], ['Coral', .285, .01], ['San Marco', -.75, 0], ['Dust', -.4, .6]];
const PALS = {
  Lagoon: ['#04103f', '#1f62c4', '#dff6fa', '#f7a81b', '#5a1a06'],
  Ember: ['#170305', '#8f1414', '#f2541b', '#ffd873', '#5e2a3b'],
  Reef: ['#052a33', '#0f8f8c', '#f4f0d0', '#ff6f59', '#6b1839'],
  Aurora: ['#07131f', '#12664f', '#7be495', '#e8f7c8', '#4b3f91'],
  Orchid: ['#1c0a26', '#7a1f6b', '#f067a6', '#ffe3d8', '#3a4fa0'],
  Candy: ['#ff5d8f', '#ffc145', '#fffbea', '#3ec1d3', '#5a4fcf'],
  Patina: ['#1a120b', '#8a4b2a', '#e2b07e', '#7fc2b0', '#1f4e4a'],
  Ink: ['#060606', '#5b5b5b', '#f5f5f0', '#8d8d8d', '#202020'],
};
const DEEP = 1e-30;            // smallest half-width; 32-bit GPU floats underflow soon after
const MAXN = 60000;

/* ---------- State ---------- */
const S = { set: 'mandelbrot', cx: 0n, cy: 0n, s: 1, jx: -.7269, jy: .1889, pal: 'Lagoon', dens: 1, shift: 0, relief: true, cycle: false, detail: 1, saved: [] };
const def = () => SETS[S.set];
const home = () => { const d = def(); S.cx = fix(d.x); S.cy = fix(d.y); S.s = d.s; };
const iters = (d, s, k = 1) => {
  const z = Math.max(0, Math.log2(d.s / s));
  if (d.kind === 1) return Math.round(clamp((60 + 4 * z) * k, 20, 1500));
  return Math.round(clamp((250 + 120 * z) * k, 60, MAXN));
};
home();

const store = {
  get() { try { return JSON.parse(localStorage.getItem('fractal-explorer') || 'null'); } catch { return null; } },
  put() { try { localStorage.setItem('fractal-explorer', JSON.stringify({ ...S, code: code(), cx: undefined, cy: undefined })); } catch {} },
};
function code() { return ['fx1', S.set, toDec(S.cx), toDec(S.cy), S.s.toExponential(6), S.jx, S.jy].join(' '); }
function readCode(t) {
  const p = t.trim().split(/\s+/);
  if (p[0] !== 'fx1' || !Object.hasOwn(SETS, p[1]) || p.length !== 7) throw Error('bad code');
  const o = { set: p[1], cx: fromDec(p[2]), cy: fromDec(p[3]), s: +p[4], jx: +p[5], jy: +p[6] };
  if (!(o.s > 0) || !isFinite(o.s + o.jx + o.jy)) throw Error('bad code');
  o.s = clamp(o.s, DEEP, SETS[o.set].s * 4);
  return o;
}
{
  const o = store.get();
  if (o && typeof o === 'object') {
    try { Object.assign(S, readCode(o.code)); } catch {}
    if (Object.hasOwn(PALS, o.pal)) S.pal = o.pal;
    for (const k of ['dens', 'shift', 'detail']) if (typeof o[k] === 'number' && isFinite(o[k])) S[k] = o[k];
    for (const k of ['relief', 'cycle']) if (typeof o[k] === 'boolean') S[k] = o[k];
    if (Array.isArray(o.saved)) S.saved = o.saved.filter(x => x && typeof x.code === 'string' && typeof x.name === 'string');
  }
}

/* ---------- Reference orbits ----------
   One exact orbit is computed here on the CPU; the GPU then follows every
   pixel as a tiny difference from it (perturbation theory). */
function stepNum(k, x, y, a, b) {
  switch (k) {
    case 'ship': return [x * x - y * y + a, 2 * Math.abs(x * y) + b];
    case 'tricorn': return [x * x - y * y + a, -2 * x * y + b];
    case 'celtic': return [Math.abs(x * x - y * y) + a, 2 * x * y + b];
    case 'cubic': return [x * (x * x - 3 * y * y) + a, y * (3 * x * x - y * y) + b];
    default: return [x * x - y * y + a, 2 * x * y + b];
  }
}
function stepBig(k, x, y, a, b) {
  const re = (x + y) * (x - y) >> P, im = x * y >> P - 1n;
  switch (k) {
    case 'ship': return [re + a, abs(im) + b];
    case 'tricorn': return [re + a, b - im];
    case 'celtic': return [abs(re) + a, im + b];
    case 'cubic': return [(re * x - im * y >> P) + a, (re * y + im * x >> P) + b];
    default: return [re + a, im + b];
  }
}
function orbit(k, big, x, y, a, b, n, out) {   // appends z0, z1, ... ; always at least two entries
  const start = out.length / 4;
  for (let i = 0; i <= n; i++) {
    const X = big ? num(x) : x, Y = big ? num(y) : y;
    out.push(X, Y, 0, 0);
    if (i && X * X + Y * Y > 16) break;
    [x, y] = big ? stepBig(k, x, y, a, b) : stepNum(k, x, y, a, b);
  }
  return out.length / 4 - start;
}
function makeRef(set, cx, cy, s, n, jx, jy) {
  const d = SETS[set], out = [], big = s < 1e-8, w = v => big ? v : num(v);
  let l1 = 0, l2 = 0;
  if (d.kind === 2) {                          // digits of the position in base 2 or 3
    let u = cx, v = cy;
    if (d.base === 2) { v = cy * fix(2 / Math.sqrt(3)) >> P; u = cx - (v >> 1n); }
    const B = BigInt(d.base);
    for (let i = 0; i < 160; i++) {
      // distance to the nearest grid line, plus that line's number
      const q = t => { const k = t + (ONE >> 1n) >> P; return [num(t - (k << P)), k]; };
      const mod = k => Number((k % B + B) % B), lim = k => clamp(Number(k), -99, 99);
      const a = q(u), b = q(v);
      if (d.base === 2) {                      // three triangle coordinates that sum to 1
        const c = q((1n << BigInt(i)) * ONE - u - v);
        out.push(a[0], b[0], c[0], i ? mod(a[1] + b[1] + c[1]) : lim(a[1]) + 128 + (lim(b[1]) + 128) * 256 + (lim(c[1]) + 128) * 65536);
      } else out.push(a[0], b[0], ...(i ? [mod(a[1]), mod(b[1])] : [lim(a[1]), lim(b[1])]));
      u *= B; v *= B;
    }
    l1 = 160;
  } else if (d.kind === 1) {
    let x = cx, y = cy;
    for (let i = 0; i <= n; i++) {
      const X = num(x), Y = num(y);
      if (!isFinite(X * X * X * X + Y * Y * Y * Y)) break;
      out.push(X, Y, 0, 0); l1++;
      const re = (x + y) * (x - y) >> P, im = x * y >> P - 1n, m = re * re + im * im;   // 1/z² = conj(z²)/|z²|²
      if (m === 0n) break;
      x = (2n * x + (re << 2n * P) / m) / 3n;
      y = (2n * y - (im << 2n * P) / m) / 3n;
    }
  } else if (set === 'julia') {
    const a = big ? fix(jx) : jx, b = big ? fix(jy) : jy, o = big ? 0n : 0;
    l1 = orbit(set, big, w(cx), w(cy), a, b, n, out);
    l2 = orbit(set, big, o, o, a, b, n, out);   // critical orbit, for rebasing
  } else {
    const o = big ? 0n : 0;
    l1 = orbit(set, big, o, o, w(cx), w(cy), n, out);
  }
  return { set, cx, cy, big, n, l1, l2, jx, jy, data: out };
}

/* ---------- Shaders ---------- */
const VS = `#version 300 es
void main(){ gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0,1); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
// Result per pixel: 16-bit whole part + 16-bit fraction packed in RGBA8. 65535 = inside, 65534 = not drawn yet.
const PACK = `
uniform sampler2D orb; uniform vec2 off,res,mid; uniform float px,fy; uniform int N,L1,L2;
out vec4 o;
vec4 ref(int m){ return texelFetch(orb,ivec2(m&1023,m>>10),0); }
vec2 mul(vec2 a,vec2 b){ return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }
float big(vec2 v){ v=abs(v); return max(v.x,v.y); }
void put(int n,float f){ int g=int(clamp(f,0.,.99999)*65536.); o=vec4(n>>8,n&255,g>>8,g&255)/255.; }
void putf(float v){ v=max(v,0.); float n=floor(v); put(int(n),v-n); }
vec2 delta(){ vec2 p=gl_FragCoord.xy-.5*res; p.y*=fy; return off+p*px; }
`;
const STEP = {
  mandelbrot: 'mul(2.*Z+d,d)',
  julia: 'mul(2.*Z+d,d)',
  tricorn: 'mul(2.*Z+d,d)*vec2(1,-1)',
  cubic: 'mul(d,3.*mul(Z,Z+d)+mul(d,d))',
  ship: 'vec2((2.*Z.x+d.x)*d.x-(2.*Z.y+d.y)*d.y, 2.*dabs(Z.x*Z.y,Z.x*d.y+Z.y*d.x+d.x*d.y))',
  celtic: 'vec2(dabs((Z.x-Z.y)*(Z.x+Z.y),(2.*Z.x+d.x)*d.x-(2.*Z.y+d.y)*d.y), 2.*(Z.x*d.y+Z.y*d.x+d.x*d.y))',
};
function computeSrc(set) {
  const d = SETS[set];
  if (d.kind === 2) return HEAD + PACK + `
void main(){
  vec2 d=delta(); float lim=1./px;
  ${d.base === 2 ? 'd.y*=1.1547005; d.x-=.5*d.y;' : ''}
  float w=1.;
  for(int i=0;i<160;i++){
    vec4 R=ref(i);
    ${d.base === 2 ? `vec3 g=floor(R.xyz+vec3(d,-d.x-d.y));
    if(i==0){ int k=int(R.w); g+=vec3(k&255,(k>>8)&255,k>>16)-128.; if(g!=vec3(0)){ put(0,0.); return; } }
    else if(mod(R.w+g.x+g.y+g.z,2.)==0.){ put(i,0.); return; }   // a downward triangle: cut out here`
    : `vec2 g=R.zw+floor(R.xy+d);
    if(i==0){ if(g!=vec2(0)){ put(0,0.); return; } }
    else if(mod(g,3.)==vec2(1)){ put(i,0.); return; }`}
    d*=${d.base}.; w*=${d.base}.; if(w>lim) break;
  }
  put(65535,0.);
}`;
  if (d.kind === 1) return HEAD + PACK + `
vec2 inv(vec2 a){ return vec2(a.x,-a.y)/max(dot(a,a),1e-36); }
void main(){
  vec2 d=delta(), z=ref(0).xy+d; bool pert=true;
  for(int i=0;i<N;i++){
    for(int r=0;r<3;r++){
      vec2 q=z-(r==0?vec2(1,0):r==1?vec2(-.5,.8660254):vec2(-.5,-.8660254));
      float e=dot(q,q);
      if(e<1e-4){ put(i+1+r*4096, 1.-log2(max(log(max(e,1e-30))/log(1e-4),1.))); return; }
    }
    if(pert && (i+1>=L1 || big(d)>.01*big(z))) pert=false;
    vec2 iz=inv(z);                  // divide in small steps: high powers of z leave 32-bit range
    if(pert){
      vec2 Z=ref(i).xy, iZ=inv(Z);
      d=(2.*d-mul(mul(mul(mul(d,iz),mul(2.*Z+d,iz)),iZ),iZ))/3.;
      z=ref(i+1).xy+d;
    } else z=(2.*z+mul(iz,iz))/3.;
  }
  put(65535,0.);
}`;
  const j = set === 'julia';
  return HEAD + PACK + `
float dabs(float c,float d){ return c>=0.?(c+d>=0.?d:-2.*c-d):(c+d>0.?2.*c+d:-d); }
void main(){
  vec2 dc=delta(), d=${j ? 'dc' : 'vec2(0)'}, Z=ref(0).xy, z=Z;
  ${set === 'mandelbrot' ? `if(px>1e-6){ vec2 c=mid+dc-off; float x=c.x-.25,y2=c.y*c.y,q=x*x+y2;
    if(q*(q+x)<.25*y2 || (c.x+1.)*(c.x+1.)+y2<.0625){ put(65535,0.); return; } }` : ''}
  int m=0, end=L1-1; const int base=${j ? 1 : 0};
  for(int i=0;i<N;i++){
    d=${STEP[set]}${j ? '' : '+dc'}; m++;
    Z=ref(m).xy; z=Z+d;
    float r=dot(z,z);
    if(r>1e4){ putf(float(i+1)+1.-log2(log(r)/log(1e4))/${Math.log2(d.deg).toFixed(6)}); return; }
    if(big(z)<big(d) || m==end){ d=z; m=${j ? 'L1' : '0'}; ${j ? 'end=L1+L2-1;' : ''} Z=vec2(0); }
  }
  put(65535,0.);
}`;
}
const SHOW = HEAD + `
uniform sampler2D t0,t1,t2,pal; uniform vec4 m0,m1,m2; uniform vec2 z0,z1,z2,res;  // m = scale, unused, offset
uniform float dens,shift,relief,k0,k1,k2; uniform int kind; uniform bvec3 use;
out vec4 o;
vec2 rd(vec4 c){ c=floor(c*255.+.5); return vec2(c.x*256.+c.y,(c.z*256.+c.w)/65536.); }
vec2 at(sampler2D t,ivec2 p,vec2 z){ return rd(texelFetch(t,clamp(p,ivec2(0),ivec2(z)-1),0)); }
vec3 P(float t){ return texture(pal,vec2(t+shift,.5)).rgb; }
vec3 tint(vec2 v){
  if(kind==2) return v.x>65534.5?P(.47):v.x<.5?P(0.)*.45:P(.62+.11*dens*v.x);
  if(v.x>65534.5) return vec3(0);
  if(kind==1){ float r=floor(v.x/4096.),n=v.x-r*4096.+v.y; return P(.2+r*.3+.01*n*dens)*(.28+.9*exp(-.13*n)); }
  return P(.1*dens*sqrt(v.x+v.y));
}
vec3 smp(sampler2D t,vec2 p,vec2 z,float k){
  vec2 q=p-.5,f=fract(q); ivec2 i=ivec2(floor(q));
  vec3 c;
  if(k>.999&&k<1.001&&abs(f.x-.5)>.49&&abs(f.y-.5)>.49) c=tint(at(t,ivec2(floor(p)),z));
  else c=mix(mix(tint(at(t,i,z)),tint(at(t,i+ivec2(1,0),z)),f.x),mix(tint(at(t,i+ivec2(0,1),z)),tint(at(t,i+1,z)),f.x),f.y);
  if(relief>0.&&kind!=2){
    i=ivec2(floor(p)); vec2 a=at(t,i,z),b=at(t,i+ivec2(1,0),z),e=at(t,i+ivec2(0,1),z);
    if(max(a.x,max(b.x,e.x))<65533.){
      vec2 g=kind==1?vec2(mod(b.x,4096.)-mod(a.x,4096.),mod(e.x,4096.)-mod(a.x,4096.)):vec2(b.x-a.x,e.x-a.x);
      g=(g+vec2(b.y,e.y)-a.y)*k*relief;
      c*=1.+.42*dot(g,vec2(-.6,.8))/sqrt(1.+dot(g,g));
    }
  }
  return c;
}
bool ok(sampler2D t,vec2 p,vec2 z){ return all(greaterThanEqual(p,vec2(0)))&&all(lessThan(p,z))&&at(t,ivec2(p),z).x!=65534.; }
void main(){
  vec2 s=gl_FragCoord.xy-.5*res, p0=s*m0.x+m0.zw+.5*z0, p1=s*m1.x+m1.zw+.5*z1, p2=s*m2.x+m2.zw+.5*z2;
  vec3 c;
  if(use.x&&ok(t0,p0,z0)) c=smp(t0,p0,z0,k0);
  else if(use.y&&ok(t1,p1,z1)) c=smp(t1,p1,z1,k1);
  else if(use.z) c=smp(t2,p2,z2,k2);
  else c=vec3(.04);
  o=vec4(clamp(c,0.,1.),1);
}`;

/* ---------- WebGL ---------- */
const cv = $('view');
const gl = cv.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
let progs, show, palTex, orb, orbT, back, front, prev, small, fence, lost = false;
function program(fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
    const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h));
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p));
  const u = {}, c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < c; i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
function texture(filter, wrap) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, wrap);
  return t;
}
function target(w, h) {
  const t = texture(gl.NEAREST, gl.CLAMP_TO_EDGE), f = gl.createFramebuffer();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, f, w, h, vw: w, vh: h, v: null };
}
const drop = t => { if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } };
function setupGL() {
  progs = {}; fence = null; back = front = prev = null;
  gl.bindVertexArray(gl.createVertexArray());
  gl.disable(gl.DITHER); gl.disable(gl.BLEND);
  show = program(SHOW);
  palTex = texture(gl.LINEAR, gl.REPEAT);
  orb = { t: texture(gl.NEAREST, gl.CLAMP_TO_EDGE), ref: null };
  orbT = { t: texture(gl.NEAREST, gl.CLAMP_TO_EDGE), ref: null };
  small = target(256, 256);
  loadPal();
}
function rgb(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
function loadPal() {
  const c = PALS[S.pal].map(rgb), d = new Uint8Array(512 * 4);
  for (let i = 0; i < 512; i++) {
    const t = i / 512 * c.length, a = Math.floor(t), f = (1 - Math.cos((t - a) * Math.PI)) / 2;
    for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.sqrt((1 - f) * c[a][k] ** 2 + f * c[(a + 1) % c.length][k] ** 2);
    d[i * 4 + 3] = 255;
  }
  gl.bindTexture(gl.TEXTURE_2D, palTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
}
function loadRef(o, ref) {
  const rows = Math.ceil(ref.data.length / 4096), a = new Float32Array(rows * 4096);
  a.set(ref.data); ref.data = null; o.ref = ref;
  gl.bindTexture(gl.TEXTURE_2D, o.t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1024, rows, 0, gl.RGBA, gl.FLOAT, a);
}
function needRef(o, v) {
  const r = o.ref;
  if (r && r.set === v.set && r.n >= v.n && (r.big || v.s >= 1e-8) && (v.set !== 'julia' || (r.jx === v.jx && r.jy === v.jy))
    && Math.max(Math.abs(num(v.cx - r.cx)), Math.abs(num(v.cy - r.cy))) < 8 * v.s) return;
  loadRef(o, makeRef(v.set, v.cx, v.cy, v.s, Math.min(MAXN, Math.round(v.n * 1.3)), v.jx, v.jy));
}
const viewNow = () => ({ set: S.set, cx: S.cx, cy: S.cy, s: S.s, jx: S.jx, jy: S.jy, n: iters(def(), S.s, S.detail) });
// Work out the escape count for view v into target t, at t.vw × t.vh, inside optional rects.
function compute(t, v, o, rects) {
  needRef(o, v);
  const d = SETS[v.set], g = progs[v.set] ||= program(computeSrc(v.set)), r = o.ref, u = g.u;
  gl.useProgram(g.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
  gl.viewport(0, 0, t.vw, t.vh);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t);
  gl.uniform1i(u.orb, 0);
  gl.uniform2f(u.off, num(v.cx - r.cx), num(v.cy - r.cy));
  gl.uniform2f(u.mid, num(v.cx), num(v.cy));
  gl.uniform2f(u.res, t.vw, t.vh);
  gl.uniform1f(u.px, 2 * v.s / Math.min(t.vw, t.vh));
  gl.uniform1f(u.fy, d.flip ? -1 : 1);
  gl.uniform1i(u.N, v.n); gl.uniform1i(u.L1, r.l1); gl.uniform1i(u.L2, r.l2);
  if (rects) {
    gl.enable(gl.SCISSOR_TEST);
    for (const q of rects) { gl.scissor(q[0], q[1], q[2], q[3]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.disable(gl.SCISSOR_TEST);
  } else gl.drawArrays(gl.TRIANGLES, 0, 3);
  t.v = v;
}
const NOT_READY = [255 / 255, 254 / 255, 0, 0];
function clearT(t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.clearColor(...NOT_READY); gl.clear(gl.COLOR_BUFFER_BIT); }
// Colour up to three targets onto the canvas, each re-projected to view v.
function paint(v, w, h, list, phase, h0 = 0) {
  const u = show.u, us = 2 * v.s / Math.min(w, h), fy = SETS[v.set].flip ? -1 : 1, on = [];
  gl.useProgram(show.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, h0, w, h);
  list.forEach((t, i) => {
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t ? t.t : small.t);
    gl.uniform1i(u['t' + i], i);
    on[i] = !!(t && t.v && t.v.set === v.set); if (!on[i]) return;
    const ut = 2 * t.v.s / Math.min(t.vw, t.vh), a = us / ut;
    gl.uniform4f(u['m' + i], a, 0, clamp(num(v.cx - t.v.cx) / ut, -1e6, 1e6), clamp(fy * num(v.cy - t.v.cy) / ut, -1e6, 1e6));
    gl.uniform2f(u['z' + i], t.vw, t.vh); gl.uniform1f(u['k' + i], a);
  });
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, palTex); gl.uniform1i(u.pal, 3);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform3i(u.use, ...on.map(Number));
  gl.uniform2f(u.res, w, h);
  gl.uniform1f(u.dens, S.dens); gl.uniform1f(u.shift, S.shift + phase);
  gl.uniform1f(u.relief, S.relief ? 9 * Math.min(w, h) / 1100 : 0);
  gl.uniform1i(u.kind, SETS[v.set].kind || 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/* ---------- Frame loop ----------
   Moving: a quick preview sized to keep up, over the last sharp frame.
   Still: the sharp frame fills in as tiles from the centre out. Then it sleeps. */
let W = 1, H = 1, dpr = 1, raf = 0, last = 0, moved = -1e9, wantPrev = true, wantDraw = true, done = false;
let tiles = null, ti = 0, batch = 4, q = .4, t0 = 0, job = '', phase = 0;
let fly = null, vel = null, dive = null, saveAt = 0;
const wake = () => { if (!raf && !lost && gl) raf = requestAnimationFrame(frame); };
function touch() { moved = performance.now(); wantPrev = wantDraw = true; done = false; tiles = null; saveAt = moved + 600; wake(); }
function stale() { if (front) front.v = null; touch(); }
function redraw() { wantDraw = true; saveAt = performance.now() + 600; wake(); }
const unit = () => 2 * S.s / Math.min(cv.clientWidth, cv.clientHeight);   // world units per CSS pixel
const sy = () => def().flip ? 1 : -1;                                     // screen y to world y
function pan(dx, dy) { const u = unit(); S.cx -= fix(dx * u); S.cy -= fix(dy * u * sy()); fence_in(); touch(); }
function zoom(f, x = 0, y = 0) {                                          // x, y in CSS px from the centre
  const a = unit(), s = clamp(S.s / f, DEEP, def().s * 4); S.s = s;
  const b = unit(); S.cx += fix(x * (a - b)); S.cy += fix(y * (a - b) * sy()); fence_in(); touch();
}
function fence_in() { const m = fix(4); const c = v => v > m ? m : v < -m ? -m : v; S.cx = c(S.cx); S.cy = c(S.cy); }

function resize() {
  if (!gl || lost) return;
  dpr = Math.min(devicePixelRatio || 1, 3);
  const w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
  if (back && w === W && h === H) return;
  W = cv.width = w; H = cv.height = h;
  [back, front, prev].forEach(drop);
  back = target(W, H); front = target(W, H); prev = target(W, H);
  touch();
}
function makeTiles() {
  const z = 128, a = [];
  for (let y = 0; y < H; y += z) for (let x = 0; x < W; x += z) a.push([x, y, Math.min(z, W - x), Math.min(z, H - y)]);
  const d = r => Math.hypot(r[0] + z / 2 - W / 2, r[1] + z / 2 - H / 2);
  return a.sort((m, n) => d(m) - d(n));
}
function mark(j, now) { fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); t0 = now; job = j; }

function frame(now) {
  raf = 0;
  const dt = clamp(now - last, 1, 50); last = now;
  if (fly) {
    const t = clamp((now - fly.t) / fly.d, 0, 1), e = t * t * (3 - 2 * t);
    if (fly.anchor) { zoom(Math.exp(fly.k * (e - fly.e)), fly.x, fly.y); fly.e = e; }
    else { S.s = Math.exp(fly.a + (fly.b - fly.a) * e); touch(); }
    if (t >= 1) fly = null;
  }
  if (vel) {
    pan(vel.x * dt, vel.y * dt); const k = Math.exp(-dt / 280); vel.x *= k; vel.y *= k;
    if (Math.hypot(vel.x, vel.y) < .02) vel = null;
  }
  if (dive) steer(now, dt);
  if (S.cycle) { phase = (phase + dt * .00005) % 1; wantDraw = true; }

  if (fence) {
    const r = gl.clientWaitSync(fence, 0, 0);
    if (r !== gl.TIMEOUT_EXPIRED) {
      gl.deleteSync(fence); fence = null;
      const ms = now - t0;
      if (job === 'p') q = clamp(ms < 21 ? q * 1.12 : ms > 40 ? q * .75 : q, .1, 1);
      else batch = clamp(ms < 21 ? batch * 1.6 : ms > 45 ? batch * .5 : batch, 1, 64);
      wantDraw = true;
    }
  }
  if (!fence) {
    if (wantPrev) {
      prev.vw = Math.max(8, Math.round(W * q)); prev.vh = Math.max(8, Math.round(H * q));
      compute(prev, viewNow(), orb); wantPrev = false; mark('p', now);
    } else if (!done && now - moved > 130) {
      if (!tiles) { tiles = makeTiles(); ti = 0; back.v = null; clearT(back); }
      const n = Math.round(batch);
      compute(back, viewNow(), orb, tiles.slice(ti, ti + n)); ti += n; mark('t', now); wantDraw = true;
      if (ti >= tiles.length) { [back, front] = [front, back]; back.v = null; tiles = null; done = true; }
    }
  }
  if (wantDraw) {
    wantDraw = false; draw(); label();
  }
  if (saveAt && now > saveAt) { saveAt = 0; store.put(); }
  if (fly || vel || dive || S.cycle || fence || wantPrev || !done || wantDraw || saveAt) wake();
}
function draw() {
  const v = viewNow(); let f = front;
  if (f.v) { const r = v.s / f.v.s; if (!done && (r < .15 || r > 2.5 || (q > .6 && !tiles))) f = null; }
  paint(v, W, H, [tiles ? back : null, f, prev], phase);
}

/* Autopilot: probe a small grid, aim for the busiest spot near the centre, ease towards it. */
function steer(now, dt) {
  if (S.s <= DEEP * 1.01) { setDive(false); toast('That is as deep as this goes'); return; }
  if (!fence && (now > dive.next)) {
    const n = 40; small.vw = small.vh = n;
    const v = viewNow(); compute(small, v, orb);
    const px = new Uint8Array(n * n * 4); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let best = -1, bx = 0, by = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const val = (a, b) => { const i = (Math.min(b, n - 1) * n + Math.min(a, n - 1)) * 4; return px[i] * 256 + px[i + 1]; };
      let c = val(x, y); const kind = def().kind;
      if (kind === 2) c = c === 65535 ? 1 : 0;                    // follow the set itself, not its holes
      else if (c >= 65534) continue;
      else if (kind === 1) {                                      // follow the borders between basins
        const r = c >> 12, edge = r !== val(x + 1, y) >> 12 || r !== val(x, y + 1) >> 12;
        c = edge ? (c & 4095) + 100 : 0;
      }
      const X = (x + .5) / n * 2 - 1, Y = (y + .5) / n * 2 - 1, r = X * X + Y * Y;
      const w = (c + 1) * Math.exp(-r * 1.2);
      if (r < .9 && w > best) { best = w; bx = X; by = Y; }
    }
    dive.x = S.cx + fix(bx * S.s); dive.y = S.cy + fix(by * S.s * (def().flip ? -1 : 1));
    dive.next = now + 900;
  }
  if (dive.x !== undefined && !ptr.size) {
    const k = 1 - Math.exp(-dt / 420), K = BigInt(Math.round(k * 65536));
    S.cx += (dive.x - S.cx) * K >> 16n; S.cy += (dive.y - S.cy) * K >> 16n;
  }
  S.s = Math.max(DEEP, S.s * Math.exp(-dt * .00055)); touch();
}
function setDive(on) {
  dive = on ? { next: 0 } : null; fly = vel = null;
  $('b-dive').setAttribute('aria-pressed', on); $('b-dive').lastElementChild.textContent = on ? 'Stop' : 'Dive'; wake();
}

/* ---------- Touch, mouse, keys ---------- */
const ptr = new Map();
let g = null, tap = null, tapTimer = 0;
const at = e => ({ x: e.clientX - cv.clientWidth / 2, y: e.clientY - cv.clientHeight / 2 });
const pinch = () => { const [a, b] = [...ptr.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); cv.setPointerCapture(e.pointerId);
  if (ptr.size >= 2) return;
  if ($('sheet').classList.contains('on')) openSheet(null);
  const p = at(e), now = performance.now(); fly = vel = null;
  ptr.set(e.pointerId, p);
  if (ptr.size === 1) {
    const second = tap && now - tap.t < 320 && Math.hypot(p.x - tap.x, p.y - tap.y) < 40;
    g = { t: now, x: p.x, y: p.y, far: 0, n: 1, second, log: [] };
    if (second) { clearTimeout(tapTimer); tap = null; }
  } else { g.n = 2; g.second = false; g.p = pinch(); }
});
cv.addEventListener('pointermove', e => {
  const o = ptr.get(e.pointerId); if (!o || !g) return;
  const p = at(e); ptr.set(e.pointerId, p);
  if (ptr.size === 2) {
    const a = g.p, b = pinch();
    g.far = Math.max(g.far, Math.abs(b.d - a.d) + Math.hypot(b.x - a.x, b.y - a.y));
    pan(b.x - a.x, b.y - a.y); zoom(b.d / a.d, b.x, b.y); g.p = b; g.far += Math.abs(Math.log(b.d / a.d)) * 60;
    return;
  }
  g.far = Math.max(g.far, Math.hypot(p.x - g.x, p.y - g.y));
  if (g.second) { zoom(Math.exp((p.y - o.y) * .012), g.x, g.y); return; }   // double-tap, hold and slide
  if (g.n === 1 && g.far < 5) return;
  pan(p.x - o.x, p.y - o.y);
  const now = performance.now(); g.log.push([now, p.x, p.y]); while (g.log[0][0] < now - 90) g.log.shift();
});
function up(e) {
  if (!ptr.delete(e.pointerId) || !g) return;
  if (ptr.size) { g.log = []; return; }
  const now = performance.now(), quick = now - g.t < 280 && g.far < 8, G = g; g = null;
  if (e.type === 'pointercancel') return;
  if (quick && G.n === 2) return glide(1 / 3, 0, 0);
  if (quick && G.second) return glide(3, G.x, G.y);
  if (quick) {
    tap = { t: now, x: G.x, y: G.y };
    tapTimer = setTimeout(() => { document.body.classList.toggle('clean'); }, 330);
    return;
  }
  const a = G.log[0], b = G.log.at(-1);
  if (!calm && !G.second && a && b[0] - a[0] > 12 && now - b[0] < 60) vel = { x: (b[1] - a[1]) / (b[0] - a[0]), y: (b[2] - a[2]) / (b[0] - a[0]) };
  wake();
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
function glide(f, x, y) {
  if (calm) return zoom(f, x, y);
  fly = { anchor: 1, t: performance.now(), d: 320, k: Math.log(f), e: 0, x, y }; wake();
}
cv.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); fly = null; zoom(Math.exp(-clamp(e.deltaY, -80, 80) * (e.ctrlKey ? .012 : .004)), p.x, p.y); }, { passive: false });
for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
cv.addEventListener('keydown', e => {
  const m = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
  if (m) pan(...m); else if (e.key === '+' || e.key === '=') glide(1.6, 0, 0); else if (e.key === '-') glide(1 / 1.6, 0, 0); else return;
  e.preventDefault();
});

/* ---------- Interface ---------- */
let toastT;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2200); }
function magText(m) {
  if (m < 1e6) return (m < 10 ? m.toFixed(1) : Math.round(m).toLocaleString('en-US')) + '×';
  const e = Math.floor(Math.log10(m)), sup = String(e).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  return (m / 10 ** e).toFixed(1) + ' × 10' + sup + '×';
}
function label() {
  $('name').textContent = def().name; $('mag').textContent = magText(def().s / S.s);
  const m = S.set === 'mandelbrot', j = S.set === 'julia', h = $('hint');
  h.hidden = !(m || j) || !!dive; h.textContent = m ? 'Julia set from this point' : 'Change the shape';
  $('cross').hidden = !m || !!dive;
}
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) k.includes('-') || k === 'role' ? e.setAttribute(k, props[k]) : e[k] = props[k]; e.append(...kids); return e; };
const btn = (text, onclick, className = 'act') => el('button', { onclick, className }, text);
function go(set) { setDive(false); S.set = set; home(); stale(); label(); }
function flyTo(o) {
  setDive(false); const same = o.set === S.set; Object.assign(S, o); if (!same) label();
  const top = Math.log(def().s), b = Math.log(o.s);
  if (!calm && top - b > .5) fly = { t: performance.now(), d: clamp(900 + (top - b) * 130, 900, 6000), a: top, b };
  if (fly) S.s = def().s;
  stale();
}
function slider(id, name, min, max, step, val, text, on) {
  const out = el('output', {}, text(val));
  const i = el('input', { type: 'range', id, min, max, step, value: val, oninput() { out.textContent = text(+i.value); on(+i.value); } });
  return el('label', { className: 's' }, name, out, i);
}
function toggle(name, key) {
  const b = el('button', { className: 'tog', role: 'switch', 'aria-checked': S[key], onclick() { S[key] = !S[key]; b.setAttribute('aria-checked', S[key]); redraw(); } }, name);
  return b;
}
let thumbRun = 0;
function thumb(set, c) {
  if (lost) return;
  const d = SETS[set], v = { set, cx: fix(d.x), cy: fix(d.y), s: d.s * 1.05, jx: S.jx, jy: S.jy, n: 200 };
  const z = Math.min(200, W, H); small.vw = small.vh = z; c.width = c.height = z;
  compute(small, v, orbT); paint(v, z, z, [small, null, null], 0);
  c.getContext('2d').drawImage(cv, 0, H - z, z, z, 0, 0, z, z); draw();
}
const SHEETS = {
  sets: ['Fractals', b => {
    const run = ++thumbRun, jobs = [];
    b.append(el('div', { className: 'grid' }, ...Object.entries(SETS).map(([k, d]) => {
      const c = el('canvas'); jobs.push([k, c]);
      return el('button', { 'aria-pressed': k === S.set, onclick() { go(k); openSheet(k === 'julia' ? 'shape' : null); } }, c, d.name, el('small', {}, d.f));
    })));
    const next = () => { if (run !== thumbRun || !jobs.length || lost) return; thumb(...jobs.shift()); requestAnimationFrame(next); };
    requestAnimationFrame(next);
  }],
  shape: ['Julia shape', b => {
    const c = el('canvas', { id: 'pad', width: 680, height: 440 }), x = c.getContext('2d'), img = new ImageData(340, 220);
    const s = 2.9 / 340, ox = -2.15, oy = 110 * s;
    for (let j = 0; j < 220; j++) for (let i = 0; i < 340; i++) {
      const a = ox + i * s, d = oy - j * s; let X = 0, Y = 0, n = 0;
      while (n < 80 && X * X + Y * Y < 16) { const t = X * X - Y * Y + a; Y = 2 * X * Y + d; X = t; n++; }
      const l = n >= 80 ? 0 : 40 + Math.sqrt(n / 80) * 200; img.data.set([l * .85, l * .93, l, 255], (j * 340 + i) * 4);
    }
    const o = el('canvas', { width: 340, height: 220 }); o.getContext('2d').putImageData(img, 0, 0);
    const n = el('p', { className: 'num' });
    const mark = () => {
      x.drawImage(o, 0, 0, 680, 440); x.beginPath(); x.arc((S.jx - ox) / s * 2, (oy - S.jy) / s * 2, 15, 0, 7);
      x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--acc'); x.fill(); x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke();
      n.textContent = `c = ${S.jx.toFixed(5)} ${S.jy < 0 ? '−' : '+'} ${Math.abs(S.jy).toFixed(5)}i`;
    };
    const set = (a, d) => { S.jx = a; S.jy = d; mark(); stale(); };
    const mv = e => { const r = c.getBoundingClientRect(); set(ox + clamp((e.clientX - r.left) / r.width, 0, 1) * 340 * s, oy - clamp((e.clientY - r.top) / r.height, 0, 1) * 220 * s); };
    c.onpointerdown = e => { c.setPointerCapture(e.pointerId); mv(e); }; c.onpointermove = e => { if (c.hasPointerCapture(e.pointerId)) mv(e); };
    b.append(el('p', { className: 'dim' }, 'Drag the dot. Points near the edge of the black shape look best.'), c, n,
      el('h3', {}, 'Classics'), el('div', { className: 'row' }, ...JULIAS.map(([t, a, d]) => btn(t, () => { home(); set(a, d); }, ''))));
    mark();
  }],
  places: ['Places', b => {
    const list = S.set === 'julia' ? JULIAS.map(([t, a, d]) => [t, () => { const v = SETS.julia; flyTo({ set: 'julia', cx: 0n, cy: 0n, s: v.s, jx: a, jy: d }); }])
      : def().places.map(([t, x, y, m]) => [t, () => flyTo({ set: S.set, cx: fromDec(x), cy: fromDec(y), s: def().s / m })]);
    const box = el('div');
    const fill = () => box.replaceChildren(...(S.saved.length ? S.saved.map(p => el('div', { className: 'saved' },
      btn(p.name, () => { try { flyTo(readCode(p.code)); openSheet(null); } catch { toast('That place could not be read'); } }),
      btn('Delete', () => { S.saved = S.saved.filter(q => q !== p); store.put(); fill(); }))) : [el('p', { className: 'dim' }, 'Nothing saved yet. Find a view you like, then save it here.')]));
    fill();
    b.append(btn('Save this view', () => { S.saved.unshift({ name: `${def().name}, ${magText(def().s / S.s)}`, code: code() }); store.put(); fill(); toast('View saved'); }, 'act main'),
      el('h3', {}, `Known spots in ${def().name}`), el('div', { className: 'row' }, ...list.map(([t, f]) => btn(t, () => { f(); openSheet(null); }, ''))),
      el('h3', {}, 'Your saved views'), box);
  }],
  colour: ['Colour', b => {
    const w = el('div', { className: 'pals' }, ...Object.entries(PALS).map(([k, c]) => {
      const i = el('i'); i.style.background = `linear-gradient(90deg,${[...c, c[0]].join()})`;
      const e = el('button', { 'aria-pressed': k === S.pal, onclick() { S.pal = k; for (const x of w.children) x.setAttribute('aria-pressed', x === e); loadPal(); accent(); redraw(); } }, i, k); return e;
    }));
    b.append(w, slider('dens', 'Colour bands', -2, 2, .05, Math.log2(S.dens), v => (2 ** v).toFixed(2) + '×', v => { S.dens = 2 ** v; redraw(); }),
      slider('shift', 'Shift colours', 0, 1, .005, S.shift, v => Math.round(v * 100) + '%', v => { S.shift = v; redraw(); }),
      toggle('Raised relief', 'relief'), toggle('Flowing colours', 'cycle'));
  }],
  more: ['More', b => {
    const inp = el('input', { type: 'text', id: 'code-in', placeholder: 'Paste a view code', autocomplete: 'off', spellcheck: false, 'aria-label': 'View code' });
    b.append(el('div', { className: 'row' }, btn('Make a picture', picture, 'act main'), btn('Copy view code', async () => {
      try { await navigator.clipboard.writeText(code()); toast('View code copied'); } catch { inp.value = code(); inp.select(); toast('Copy it from the box below'); }
    }, '')),
    slider('detail', 'Detail', -2, 3, .25, Math.log2(S.detail), v => { const n = iters(def(), S.s, 2 ** v); return def().kind === 2 ? 'exact' : `${n.toLocaleString('en-US')} steps`; }, v => { S.detail = 2 ** v; stale(); }),
    el('p', { className: 'dim' }, 'Turn this up if dark blobs hide the fine structure. Higher is slower and uses more battery.'),
    el('h3', {}, 'Open a view'), inp, btn('Go to view', () => { try { flyTo(readCode(inp.value)); openSheet(null); } catch { toast('That is not a view code'); } }),
    el('h3', {}, 'Centre of this view'), el('p', { className: 'num' }, toDec(S.cx)), el('p', { className: 'num' }, toDec(S.cy) + (def().kind === 2 ? '' : ' i')),
    el('h3', {}, 'Gestures'), el('dl', {}, ...[['Drag', 'Move around'], ['Pinch', 'Zoom'], ['Double tap', 'Zoom in there'], ['Double tap, hold, slide', 'Zoom with one thumb'], ['Two-finger tap', 'Zoom out'], ['Tap', 'Hide or show the controls']].flatMap(([a, c]) => [el('dt', {}, a), el('dd', {}, c)])));
  }],
};
let open = null;
function openSheet(k) {
  open = k; thumbRun++;
  if (k) { $('title').textContent = SHEETS[k][0]; $('body').replaceChildren(); $('body').scrollTop = 0; SHEETS[k][1]($('body')); }
  else if (document.activeElement && $('sheet').contains(document.activeElement)) document.activeElement.blur();
  $('sheet').classList.toggle('on', !!k);
  // slide the picture up so its middle stays in sight above the panel
  cv.style.transform = k && innerHeight > 480 ? `translateY(-${Math.round($('sheet').offsetHeight / 2)}px)` : '';
  document.body.classList.toggle('panel', !!k);
  for (const n of ['sets', 'places', 'colour', 'more']) $('b-' + n).setAttribute('aria-expanded', n === k);
}
function picture() {
  if (!done) return toast('Still sharpening, try again in a moment');
  draw();
  const url = cv.toDataURL('image/png'); $('shot').querySelector('img').src = url; $('shot').hidden = false;
}
function accent() {
  const c = PALS[S.pal].map(rgb).sort((a, b) => (Math.max(...b) - Math.min(...b)) * (b[0] + b[1] * 2 + b[2] + 200) - (Math.max(...a) - Math.min(...a)) * (a[0] + a[1] * 2 + a[2] + 200))[0];
  const l = (c[0] * .3 + c[1] * .59 + c[2] * .11), k = l < 150 ? (150 - l) / (255 - l) : 0;   // light enough to read on the panel
  document.documentElement.style.setProperty('--acc', `rgb(${c.map(v => Math.round(v + (255 - v) * k))})`);
}
for (const n of ['sets', 'places', 'colour', 'more']) $('b-' + n).onclick = () => openSheet(open === n ? null : n);
$('b-dive').onclick = () => setDive(!dive);
$('close').onclick = () => openSheet(null);
$('unshot').onclick = () => { $('shot').hidden = true; };
$('home').onclick = () => { setDive(false); home(); touch(); };
$('hint').onclick = () => {
  if (S.set === 'mandelbrot') { S.jx = num(S.cx); S.jy = num(S.cy); go('julia'); }
  else openSheet('shape');
};

/* ---------- Start ---------- */
if (!gl) { $('name').textContent = 'This browser has no WebGL 2'; $('mag').textContent = 'It needs iOS 15 or later.'; }
else {
  setupGL(); accent(); label();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; });
  cv.addEventListener('webglcontextrestored', () => { lost = false; setupGL(); resize(); touch(); });
  const ro = new ResizeObserver(resize); ro.observe(cv); resize();
  addEventListener('pagehide', () => store.put());
  document.addEventListener('visibilitychange', () => { if (document.hidden) store.put(); else redraw(); });
}
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch {}
}
