/* The place the pack opens in: a painted sky, a floor that catches shadows, and light shafts. Each rarity has its own. */
const T = window.THREE;
const lin = c => new T.Color(c).convertSRGBToLinear();
const NOISE = `float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}`;

// p is the view direction seen from the front: x right, y up. e is how charged the scene is, 0 to 1 and above.
const SKY = [
  // Common: a quiet photo studio
  'c=deep*(.5+.6*exp(-dot(p,p)*1.6))+mainC*.1*exp(-dot(p-vec2(0,.1),p-vec2(0,.1))*3.)*(1.+e);',
  // Uncommon: slow green curtains of light through a canopy
  'float a=fbm(vec2(p.x*3.+t*.05,p.y*.7-t*.03));float w=smoothstep(.35,.85,a)*smoothstep(-.7,.5,p.y);c=deep*.7+mainC*w*(.22+.3*e)+accent*pow(w,3.)*.3;',
  // Rare: ice facets with light running along their edges
  'vec2 q=p*3.2;float k=0.;for(int i=0;i<3;i++){float a=float(i)*1.05+.3;float l=abs(fract(dot(q,vec2(cos(a),sin(a)))+n(q*.4+float(i))*.6)-.5);k+=smoothstep(.035,0.,l)*(.35+.65*sin(t*.8+float(i)*2.+q.y));}c=deep*(.7+.5*fbm(q))+mainC*max(0.,k)*(.12+.35*e)+accent*exp(-dot(p,p)*3.)*(.08+.25*e);',
  // Epic: a storm turning around a dark rift
  'float r=length(p)+.001,a=atan(p.y,p.x);float a1=a+3.2/(r+.35)-t*.22,a2=-a+2./(r+.3)-t*.18;float s=fbm(vec2(cos(a1),sin(a1))*1.7+r*1.6-t*.12);float s2=fbm(vec2(cos(a2),sin(a2))*1.5+r*2.2+9.);c=deep*.6+mainC*smoothstep(.42,.95,s)*(.3+.7*e)+accent*smoothstep(.55,1.,s2)*(.25+.6*e);c*=smoothstep(.02,.55,r);c+=hot*step(.997,h(floor(vec2(t*9.,2.))))*smoothstep(.7,.72,n(vec2(a*6.,floor(t*9.))))*.25*e;',
  // Legendary: a throne hall with shafts of gold from above
  'float a=atan(p.x,1.5-p.y);float s=fbm(vec2(a*9.+t*.06,1.))*.6+fbm(vec2(a*22.-t*.1,4.))*.4;float f=smoothstep(-1.1,.9,p.y);c=deep*(.45+.4*f)+mainC*pow(s,2.2)*f*(.7+1.6*e)+accent*exp(-pow(p.y+.55,2.)*14.)*(.1+.35*e);float col=smoothstep(.46,.5,abs(fract(p.x*1.6+.5)-.5))*smoothstep(.35,.9,abs(p.x));c*=1.-col*.7;',
  // ARCADIUM: a galaxy that bends around the pack
  'float r=length(p)+.001,a=atan(p.y,p.x)+1.4/(r+.22)-t*.09;float arm=pow(.5+.5*sin(a*2.+fbm(p*3.)*3.),2.);float g=fbm(vec2(cos(a),sin(a))*r*4.+t*.03);vec3 rb=.5+.5*cos(6.283*(a*.16+r*.5-t*.05+vec3(0.,.33,.67)));c=deep*.35+mix(mainC,accent,.5+.5*sin(a+t*.2))*arm*g*exp(-r*.9)*(.6+1.3*e)+rb*exp(-pow((r-.62)*5.,2.))*(.07+.4*e);for(int i=0;i<2;i++){vec2 q=p*(i==0?46.:83.)+float(i)*17.3,o=floor(q);float k=h(o);c+=hot*step(.93,k)*smoothstep(.13,0.,length(fract(q)-.5-(vec2(h(o+3.),h(o+7.))-.5)*.7))*(.6+.4*sin(t*2.+k*400.))*1.6;}',
];

function floorPattern(rarity, cfg) { // lines that light up on the floor as the pack charges
  const c = document.createElement('canvas'), s = c.width = c.height = 1024, x = c.getContext('2d'), m = s / 2; x.fillStyle = '#000'; x.fillRect(0, 0, s, s); x.translate(m, m); x.strokeStyle = cfg.main; x.fillStyle = cfg.main; x.lineWidth = 3;
  const ring = (r, w = 3, dash = []) => { x.lineWidth = w; x.setLineDash(dash); x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); x.setLineDash([]); }, spokes = (n, a, b, f) => { for (let i = 0; i < n; i++) { x.save(); x.rotate(i / n * 6.2832); f(a, b, i); x.restore(); } }, line = (a, b) => { x.beginPath(); x.moveTo(0, a); x.lineTo(0, b); x.stroke(); };
  if (rarity == 0) { ring(150, 2); ring(300, 1); }
  if (rarity == 1) { ring(130); spokes(12, 140, 300, (a, b) => { x.beginPath(); x.moveTo(0, a); x.quadraticCurveTo(46, (a + b) / 2, 0, b); x.quadraticCurveTo(-46, (a + b) / 2, 0, a); x.stroke(); }); ring(320, 2, [6, 14]); }
  if (rarity == 2) { spokes(6, 60, 380, (a, b) => { line(a, b); for (const k of [150, 220, 290]) { x.beginPath(); x.moveTo(-50, k + 50); x.lineTo(0, k); x.lineTo(50, k + 50); x.stroke(); } }); ring(120, 5); }
  if (rarity == 3) { for (let k = 0; k < 5; k++) { x.save(); x.rotate(k * 1.2566); x.beginPath(); for (let i = 0; i < 90; i++) { const a = i * .075, r = 40 + i * 4; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.stroke(); x.restore(); } ring(110, 6); ring(400, 2, [3, 22]); }
  if (rarity == 4) { ring(170, 8); ring(200, 2); ring(360, 5); spokes(24, 215, 345, (a, b, i) => { x.lineWidth = i % 2 ? 2 : 7; line(a, i % 2 ? b - 50 : b); }); spokes(8, 0, 0, () => { x.beginPath(); x.moveTo(0, 380); x.lineTo(14, 410); x.lineTo(0, 440); x.lineTo(-14, 410); x.fill(); }); }
  if (rarity == 5) { ['#ff4fd8', '#3ee6ff', '#ffd34d'].forEach((q, i) => { x.strokeStyle = q; ring(140 + i * 90, 4, [60 - i * 14, 16, 6, 16]); spokes(3 + i * 3, 150 + i * 90, 215 + i * 90, line); }); x.strokeStyle = '#fff'; for (const k of [0, 1]) { x.save(); x.rotate(k * Math.PI); x.beginPath(); for (let i = 0; i < 3; i++) x.lineTo(Math.cos(i * 2.0944) * 400, Math.sin(i * 2.0944) * 400); x.closePath(); x.lineWidth = 2; x.stroke(); x.restore(); } }
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
}
const fadeOut = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 10, 128, 128, 128); g.addColorStop(0, '#fff'); g.addColorStop(.45, '#aaa'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); return new T.CanvasTexture(c); };

export const FLOOR = -2.55;
export function createEnvironment(scene, rarity, cfg) {
  const u = { t: { value: 0 }, e: { value: 0 }, dim: { value: 1 }, deep: { value: lin(cfg.deep) }, mainC: { value: lin(cfg.main) }, hot: { value: lin(cfg.hot) }, accent: { value: lin(cfg.accent) } };
  const sky = new T.Mesh(new T.SphereGeometry(30, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, toneMapped: false, uniforms: u, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float t,e,dim;uniform vec3 deep,mainC,hot,accent;varying vec3 d;${NOISE}void main(){vec3 v=normalize(d);vec2 p=v.xy/max(.25,-v.z)*1.15;vec3 c;${SKY[rarity]}c*=smoothstep(2.6,.7,length(p));c=max(c,0.);gl_FragColor=vec4(c/(1.+max(c.r,max(c.g,c.b))*.9)*.62*dim,1.);}` })); sky.renderOrder = -10;
  const alpha = fadeOut(), floorMat = new T.MeshStandardMaterial({ color: lin(cfg.deep).lerp(lin('#0a0a12'), .5), metalness: .3, roughness: .62, envMapIntensity: .25, emissive: '#ffffff', emissiveMap: floorPattern(rarity, cfg), emissiveIntensity: .1, alphaMap: alpha, transparent: true });
  const floor = new T.Mesh(new T.CircleGeometry(8, 72), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR; floor.receiveShadow = true; floor.renderOrder = -5;
  // shafts: a cone that rises out of the opening, and a wheel of rays behind the reward
  const shaft = (geo, body) => { const m = new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false, uniforms: { t: u.t, amount: { value: 0 }, a: { value: lin(cfg.main) }, b: { value: lin(cfg.hot) }, r5: { value: rarity == 5 ? 1 : 0 } }, vertexShader: 'varying vec2 vUv;varying float wy;void main(){vUv=uv;wy=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float t,amount,r5;uniform vec3 a,b;varying vec2 vUv;varying float wy;${NOISE}void main(){vec2 p=vUv*2.-1.;float k;vec3 q=a;${body}gl_FragColor=vec4(q*k*amount,1.);}` })); m.visible = false; m.renderOrder = 5; return m; };
  const cone = shaft(new T.PlaneGeometry(5, 4.6).translate(0, 2.3, 0), 'float y=clamp(vUv.y,0.,1.),w=.16+y*.8,x=p.x/w;float s=.45+.75*n(vec2(x*5.,t*.5))*n(vec2(x*11.+3.,t*.3))*2.;k=max(0.,1.-x*x)*pow(1.-y,1.5)*s;q=mix(a,b,pow(1.-y,4.)*.6);k*=.7;');
  const wheel = shaft(new T.PlaneGeometry(13, 13), 'float r=length(p),g=atan(p.y,p.x);vec2 v=p/(r+.001);float s=n(v*5.+t*.12)*n(v*9.-t*.17+7.)*1.9+n(v*4.-t*.1+3.)*.12;k=s*smoothstep(1.,.05,r)*smoothstep(.02,.2,r)*smoothstep(-2.6,-.6,wy)*.6;q=mix(a,b,exp(-r*5.));q=mix(q,.5+.5*cos(6.283*(g*.32+t*.06+vec3(0.,.33,.67))),r5*.8);'); wheel.position.z = -1.4;
  scene.add(sky, floor, cone, wheel);
  return {
    rig: { energy: 0, dim: 0, cone: 0, wheel: 0, coneY: 1.03, floor: .1 }, cone, wheel,
    update(time, pack, card) { const r = this.rig; u.t.value = time; u.e.value = r.energy; u.dim.value = r.dim; floorMat.emissiveIntensity = r.floor + r.energy * .55; cone.visible = r.cone > .003; cone.material.uniforms.amount.value = r.cone; cone.position.set(pack.x, pack.y + r.coneY * pack.s, pack.z); cone.rotation.z = pack.rz; wheel.visible = r.wheel > .003; wheel.material.uniforms.amount.value = r.wheel; wheel.position.set(card.x, card.y, Math.min(-1, card.z - 1.4)); wheel.rotation.z = time * .05; },
  };
}
