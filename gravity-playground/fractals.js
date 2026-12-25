'use strict';
// Shared by the playground (app.js) and the universe (universe.js): the fractal maths, palettes and shaders.
const FX = (() => {
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- The hidden map ----------
   Position in space picks a point beside the Mandelbrot set's main body:
   direction chooses where along its edge, distance how far in or out.
   In this frame (mu) the main body is a round disc. World y points down. */
const MAPR = 230;
const rho = r => r < MAPR ? .82 + .2 * r / MAPR : 1.02 + .2 * (1 - Math.exp(1 - r / MAPR));
const toC = (r, a) => [r * Math.cos(a) / 2 - r * r * Math.cos(2 * a) / 4, r * Math.sin(a) / 2 - r * r * Math.sin(2 * a) / 4];
const planetC = b => toC(rho(Math.hypot(b.x, b.y)), Math.atan2(-b.y, b.x) + b.d);
const galaxyC = b => toC(1.025, b.th);

const power = m => clamp(Math.round(3 + Math.log2(m / 3e5)), 3, 8);

// Pick n points from a Julia set, crowded where the fractal is most intricate. Returns x, y, tone.
function sample(c, n, rng = Math.random, N = 260) { return draws(density(c, N), n, rng); }
function density([a, b], N) {
  const E = 1.55, cum = new Float32Array(N * N), mu = new Float32Array(N * N); let sum = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let x = (i + .5) / N * 2 * E - E, y = (j + .5) / N * 2 * E - E, k = 0;
    while (k < 90 && x * x + y * y < 16) { const t = x * x - y * y + a; y = 2 * x * y + b; x = t; k++; }
    mu[j * N + i] = k; sum += k >= 90 ? .5 : Math.max(0, k - 7) ** 1.7 / 40; cum[j * N + i] = sum;
  }
  return { cum, mu, sum, N };
}
function draws({ cum, mu, sum, N }, n, rng) {
  const out = new Float32Array(n * 3);
  for (let q = 0; q < n; q++) {
    const v = rng() * sum; let lo = 0, hi = N * N - 1;
    while (lo < hi) { const m = lo + hi >> 1; if (cum[m] < v) lo = m + 1; else hi = m; }
    out[q * 3] = ((lo % N + rng()) / N * 2 - 1); out[q * 3 + 1] = -(((lo / N | 0) + rng()) / N * 2 - 1); out[q * 3 + 2] = clamp(mu[lo] / 60, 0, 1);
  }
  return out;
}

/* ---------- Shaders ---------- */
const PALS = [
  ['#04103f', '#1f62c4', '#dff6fa', '#f7a81b', '#5a1a06'], ['#2a0503', '#b3240f', '#ff7a2e', '#ffe09a', '#5e2a3b'],
  ['#052a33', '#0f8f8c', '#f4f0d0', '#ff6f59', '#6b1839'], ['#07231f', '#14785c', '#8be69b', '#f1f7cf', '#4b3f91'],
  ['#1c0a26', '#7a1f6b', '#f067a6', '#ffe3d8', '#3a4fa0'], ['#1a120b', '#8a4b2a', '#e2b07e', '#7fc2b0', '#1f4e4a'],
  ['#2b1a4a', '#5a4fcf', '#9fd8ef', '#fffbea', '#d9789a'], ['#241a12', '#7d6a55', '#e9dcc3', '#c7683d', '#3d2230']];
const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';
const QUAD = HEAD + `uniform vec4 box; out vec2 p;
void main(){ p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; gl_Position=vec4(box.xy+p*box.zw,0,1); }`;
const MUL = 'vec2 mul(vec2 a,vec2 b){ return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }\n';
const SRC = {
  // Far starfield, and the hidden Mandelbrot map when switched on
  sky: HEAD + MUL + `in vec2 p; out vec4 o; uniform vec2 half_,cam; uniform float map,dpr;
float h(vec2 v){ return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 c=vec3(.037,.030,.045); vec2 w=cam+p*half_;
  for(int k=0;k<2;k++){
    vec2 q=gl_FragCoord.xy/dpr/(k==0?34.:61.)+cam*.02*float(k+1)/(k==0?1.:1.8)*.12, i=floor(q), f=fract(q)-.5; float r=h(i+float(k)*17.);
    vec2 j=vec2(h(i+3.1),h(i+7.7))-.5; float d=length(f-j*.8)*(k==0?34.:61.);
    c+=(r>.55?1.:0.)*(r-.4)*mix(vec3(1.,.82,.68),vec3(.75,.85,1.),h(i+9.))*smoothstep(1.2,.2,d);
  }
  if(map>0.){
    float r=length(w)/${MAPR}., R=r<1.?.82+.2*r:1.02+.2*(1.-exp(1.-r)), a=atan(w.y,w.x);
    vec2 m=R*vec2(cos(a),sin(a)), C=m*.5-mul(m,m)*.25, z=vec2(0); float n=0.;
    for(int i=0;i<56;i++){ z=mul(z,z)+C; if(dot(z,z)>64.) break; n++; }
    if(n<55.5){ n-=log2(log2(dot(z,z))*.5)-1.; float t=clamp(n/42.,0.,1.); c+=map*mix(vec3(.10,.05,.10),vec3(.62,.34,.24),t)*(.25+t); } else c*=.35;
  }
  o=vec4(c,1);
}`,
  // Planet: its Julia set wrapped round a globe by stereographic projection
  planet: HEAD + MUL + `in vec2 p; out vec4 o; uniform vec2 c,lit; uniform float spin,tilt,pa,pb,mixv,px; uniform sampler2D pal;
vec3 P(float t){ t=fract(t); return mix(texture(pal,vec2(t,(pa+.5)/8.)).rgb,texture(pal,vec2(t,(pb+.5)/8.)).rgb,mixv); }
void main(){
  vec2 q=p*1.3; float r=dot(q,q);
  vec3 L=normalize(vec3(lit,.5));
  float edge=1.-smoothstep(1.-2.6*px,1.,sqrt(r));
  vec3 air=mix(P(.32),vec3(1),.25);
  float haze=exp(-max(sqrt(r)-1.,0.)*17.)*smoothstep(1.3,1.1,sqrt(r))*(.12+.5*max(dot(vec3(normalize(q+1e-5),0.),L),0.));
  if(r>=1.){ o=vec4(air*haze,0); return; }
  vec3 n=vec3(q,sqrt(1.-r)), s=n;
  float a=cos(tilt),b=sin(tilt); s.xy=vec2(a*s.x+b*s.y,a*s.y-b*s.x);
  a=cos(spin);b=sin(spin); s.xz=vec2(a*s.x-b*s.z,b*s.x+a*s.z);
  vec2 z=s.xy/(1.+abs(s.z))*1.45, d=vec2(1,0); float m=0.,trap=9.; bool out_=false;
  for(int i=0;i<64;i++){
    d=2.*mul(z,d); z=mul(z,z)+c; float e=dot(z,z);
    if(e>256.){ out_=true; break; } trap=min(trap,e); m++;
  }
  vec3 k; float bump=0.;
  if(out_){
    m+=1.-log2(log2(dot(z,z))*.5)+2.; k=P(.08+.17*sqrt(max(m,0.)));
    vec2 u=vec2(z.x*d.x+z.y*d.y,z.y*d.x-z.x*d.y); bump=dot(u/max(length(u),1e-20),vec2(-.6,.8));
  } else k=P(.9-.55*pow(trap,.28))*.85;
  float day=smoothstep(-.12,.75,dot(n,L)+.13*bump);
  k*=.07+1.12*day; k+=air*pow(1.-n.z,3.)*(.08+.6*day);
  o=vec4(k*edge+air*haze*(1.-edge),edge);
}`,
  // Star: a Multibrot set, z^n + c. The power sets how many points it has.
  star: HEAD + `in vec2 p; out vec4 o; uniform float n,spin,t,heat;
void main(){
  vec2 q=p*3.4; float r=length(q),a=atan(q.y,q.x)+spin; vec2 c=r*vec2(cos(a),sin(a))*1.02,z=.10*vec2(cos(t*.9),sin(t*1.3)); float m=0.,trap=9.;
  vec3 cool=mix(vec3(1.,.27,.08),mix(vec3(1.,.62,.16),vec3(.36,.58,1.),smoothstep(.45,1.,heat)),smoothstep(0.,.4,heat)), hot=mix(vec3(1.,.86,.5),vec3(.94,.97,1.),heat);
  bool out_=false;
  for(int i=0;i<30;i++){
    float l=length(z),w=atan(z.y,z.x)*n; z=pow(l,n)*vec2(cos(w),sin(w))+c; l=length(z);
    if(l>6.){ m+=1.-log(log(l)/log(6.))/log(n); out_=true; break; } trap=min(trap,l); m++;
  }
  float fade=smoothstep(3.4,1.2,r);
  if(!out_) o=vec4(mix(hot,cool,smoothstep(.05,1.05,trap+.1*sin(t+trap*14.))*.85)*1.08,1);
  else { float e=clamp(m/11.,0.,1.); vec3 g=mix(cool,hot,e*e)*(e*1.25+.55*exp(-1.5*max(r-.7,0.)))*fade; o=vec4(g,e*.8*fade); }
}`,
  // Galaxy core: a black hole in the shape of the Mandelbrot set
  core: HEAD + MUL + `in vec2 p; out vec4 o; uniform float spin,t,hide;
void main(){
  vec2 q=p*4.; float r=length(q),a=cos(spin),b=sin(spin); vec2 c=vec2(a*q.x-b*q.y,b*q.x+a*q.y)*1.05-vec2(.35,0),z=vec2(0); float m=0.; bool out_=false;
  for(int i=0;i<60;i++){ z=mul(z,z)+c; if(dot(z,z)>64.){ out_=true; break; } m++; }
  float f=smoothstep(4.,.8,r);
  if(!out_){ o=vec4(0,0,0,1.-hide); return; }
  m-=log2(log2(dot(z,z))*.5)-1.; float e=clamp(m/16.,0.,1.);
  vec3 k=mix(vec3(1.,.5,.2),vec3(1.,.95,.85),e)*(e*1.7+.14)*f*(.9+.1*sin(m*2.-t*3.));
  o=vec4(k,e*f)*(1.-hide);
}`,
  glow: HEAD + `in vec2 p; out vec4 o; uniform vec4 col; void main(){ float r=length(p); o=vec4(col.rgb*pow(max(1.-r,0.),2.2)*col.a,0); }`,
  ring: HEAD + `in vec2 p; out vec4 o; uniform vec4 col; uniform float w; void main(){ float r=length(p); o=vec4(col.rgb,1)*col.a*smoothstep(w,0.,abs(r-1.+w*1.2)); }`,
  dot: HEAD + `in vec4 v; out vec4 o; void main(){ float r=length(gl_PointCoord*2.-1.); o=vec4(v.rgb*v.a*smoothstep(1.,.15,r),0); }`,
  line: HEAD + `in vec4 v; out vec4 o; void main(){ o=vec4(v.rgb*v.a,v.a*.6); }`,
};
const DOTV = HEAD + `layout(location=0) in vec2 at; layout(location=1) in vec4 rgba; uniform vec4 view; uniform float size,gain; out vec4 v;
void main(){ gl_Position=vec4((at-view.xy)*view.zw,0,1); gl_PointSize=size*(.6+rgba.a); v=vec4(rgba.rgb,gain*(.45+.55*rgba.a)); }`;
const LINEV = HEAD + `layout(location=0) in vec2 at; layout(location=1) in vec4 rgba; uniform vec4 view; out vec4 v;
void main(){ gl_Position=vec4((at-view.xy)*view.zw,0,1); v=rgba; }`;

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const palPix = new Uint8Array(256 * 8 * 4);
PALS.forEach((p, j) => { const c = p.map(rgb); for (let i = 0; i < 256; i++) {
  const t = i / 256 * c.length, a = Math.floor(t), f = (1 - Math.cos((t - a) * Math.PI)) / 2;
  for (let k = 0; k < 3; k++) palPix[(j * 256 + i) * 4 + k] = Math.sqrt((1 - f) * c[a][k] ** 2 + f * c[(a + 1) % c.length][k] ** 2); palPix[(j * 256 + i) * 4 + 3] = 255; } });
const palAt = (row, t) => { const i = (row * 256 + (Math.floor(t * 256) & 255)) * 4; return [palPix[i], palPix[i + 1], palPix[i + 2]]; };
function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const m = gl.getActiveUniform(p, i).name; u[m] = gl.getUniformLocation(p, m); }
  return { p, u };
}
// The little Mandelbrot in the info card
const mini = document.createElement('canvas'); mini.width = 246; mini.height = 150;
{ const m = mini.getContext('2d'), d = m.createImageData(246, 150);
  for (let j = 0; j < 150; j++) for (let i = 0; i < 246; i++) { const a = -2.35 + i * .0145, b = (75 - j) * .0145; let x = 0, y = 0, n = 0;
    while (n < 90 && x * x + y * y < 16) { const t = x * x - y * y + a; y = 2 * x * y + b; x = t; n++; }
    const l = n >= 90 ? 0 : Math.sqrt(n / 90); d.data.set(n >= 90 ? [10, 8, 12, 255] : [58 + 197 * l, 44 + 130 * l, 54 + 60 * l, 255], (j * 246 + i) * 4); }
  m.putImageData(d, 0, 0); }

return { MAPR, rho, toC, planetC, galaxyC, power, sample, PALS, HEAD, MUL, QUAD, SRC, DOTV, LINEV, palPix, palAt, program, mini, density, draws };
})();
