/* The world of Highway Rush and Moto Rush: materials, road, sky, light, rain, reflections and the final picture. highway-places.js builds the scenery, highway.js runs the game.
   All materials are the normal physical one of Three.js with the same additions: colour and surface per vertex, the same fog, street lights and headlights, and a wet skin.
   World here: the player is near z 0 and drives towards -z. uTravel is how far the run is, so the pattern of the road stays on the road. */
window.HighwayWorld = (() => {
  'use strict';
  const { clamp, lerp, rnd } = GameKit, { Shape, KIND, curve, linear } = HighwayShapes, { PUDDLES, CELL } = Highway, { sin, cos, abs, min, max, floor, PI } = Math, TAU = PI * 2, PERIOD = 1024, LAMP = 32;

  /* What each level of quality gets. far: pieces of 64 m you can see. lod: from where traffic is drawn simpler. mirror: size of the picture for reflections on a wet road (deep: with the scenery, not only lamps and vehicles).
     cube: size of the picture of the surroundings for paint and glass. lamps: how many street lights light one spot. air: cones of light in fog */
  const LEVELS = {
    verylow: { q: 0, far: 5, lod: 16, post: 0, ratio: .55, shadow: 0, mirror: 0, lamps: 0, rain: 400, puffs: 30, ripple: 0, air: 0, size: 128, smooth: 1 },
    low: { q: 0, far: 7, lod: 26, post: 0, ratio: .75, shadow: 0, mirror: 0, lamps: 0, rain: 1000, puffs: 80, ripple: 0, air: 0, size: 256, smooth: 1 },
    medium: { q: 1, far: 10, lod: 42, post: 3, ratio: 1, shadow: 1024, mirror: .34, lamps: 1, rain: 2000, puffs: 260, ripple: 1, air: 0, size: 512, smooth: 4, msaa: 2 },
    high: { q: 2, far: 13, lod: 70, post: 4, ratio: 1.5, shadow: 1536, mirror: .5, deep: 1, cube: 128, lamps: 2, rain: 4600, puffs: 520, ripple: 2, air: 1, size: 512, smooth: 8, msaa: 4 },
    ultra: { q: 3, far: 16, lod: 95, post: 5, ratio: 2, shadow: 2048, mirror: .7, deep: 1, cube: 256, lamps: 2, rain: 9000, puffs: 900, ripple: 3, air: 1, size: 1024, smooth: 16, msaa: 4 },
  };

  /* The single effects, 0 (off) to 3, come from rx() in settings.js: the level decides, unless the player set one by hand. waves: how many, and the grid of the water. ao, rays, blur: samples per pixel */
  const fit = gfx => { const lv = { ...LEVELS[gfx] || LEVELS.high }, x = lv.fx = rx(gfx); lv.puffs = lv.puffs * [.5, .8, 1, 1.25][x.smoke] | 0; lv.cube = x.paint > 1 ? x.paint > 2 ? 256 : 128 : 0; lv.air = x.rays > 1 ? 1 : 0; lv.shadow = [0, 1024, 1536, 2048][x.shadow]; lv.mirror = [0, .34, .5, .7][x.mirror]; lv.deep = x.mirror > 1 ? 1 : 0; lv.msaa = [0, 2, 4, 8][x.aa]; if (S.rx?.res >= 0) lv.ratio = [.75, 1, 1.5, 2][x.res]; if (x.rays || x.ao || x.blur || x.aa) lv.post = max(lv.post, 2); return lv; };

  /* ---------- light and colour of each place, in clear weather ---------- */
  // sky: top, middle, horizon. sun: from where. lit: strength of the sun. lamp: street lights. night: windows and lights on. grade: exposure, contrast, saturation. warm: white balance. shade: colour of the shadows
  const PLACES = {
    coast: { sky: ['#1a59b0', '#62a4de', '#bfd8ea'], power: 1, sun: [-.5, .62, .42], sunlight: '#fff1d6', lit: 3.3, glow: '#fff3d8', lamp: 0, night: 0, grade: [.72, .28, 1.12], warm: [1.02, 1, .98], shade: [0, .008, .02] },
    desert: { sky: ['#3b3f86', '#e2805c', '#ffc37e'], power: .95, sun: [.34, .2, -.92], sunlight: '#ffc294', lit: 2.8, glow: '#ff9a4a', lamp: 0, night: .35, grade: [.86, .3, 1], warm: [1.05, 1, .93], shade: [.016, .004, .024] },
    city: { sky: ['#070b1e', '#16173c', '#3b2a55'], power: .5, sun: [.45, .55, -.5], sunlight: '#9db4ff', lit: .12, glow: '#8fa6ff', lamp: 1, night: 1, grade: [1.05, .2, 1.12], warm: [1, .99, 1.03], shade: [.008, .006, .028] },
    forest: { sky: ['#4a7fb4', '#a9c6d8', '#eadfcc'], power: .9, sun: [-.72, .36, .3], sunlight: '#ffe2b4', lit: 2.7, glow: '#ffe6bd', lamp: 0, night: .1, grade: [.8, .26, 1.08], warm: [1.02, 1, .96], shade: [.004, .012, .012] },
  };

  /* ---------- shader parts shared by everything ---------- */
  const COMMON = `
uniform float uFireX,uTravel,uTime,uWet,uRain,uCloud,uNight,uMirrorOn,uFlash;uniform vec3 uSun,uGlow,uSky0,uSky1,uSky2,uLampCol,uWarm,uShade,uHeadPos,uBeam;uniform vec4 uDisc;uniform float uWind;uniform vec4 uFog,uGrade,uFire,uLit[4];uniform vec3 uFireCol;uniform vec2 uLamp,uTun,uHead,uRes;uniform sampler2D uNoise;
varying vec3 vW,vB;
#define STREET ${LAMP}.
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
#if SKY>1
// sunlight scattered by the air (Rayleigh: blue, all around) and by haze (Mie: white, around the sun), over as much air as lies in that direction. uSunE: the sun's color after its own way through the air
uniform vec3 uBeta,uSunE;uniform vec2 uAtm;
vec3 scatter(vec3 d){float m=1./(max(d.y,0.)+.1),mu=dot(d,uSun);vec3 r=uBeta*m;float h=uAtm.y*m;return (r*.0597*(1.+mu*mu)+h*.0485/pow(1.5776-1.52*mu,1.5))/(r+h)*(1.-exp(-r-h))*uSunE;}
#endif
vec3 skyAt(vec3 d){float h=max(d.y,0.);vec3 c=mix(mix(uSky2,uSky1,smoothstep(0.,.24,h)),uSky0,smoothstep(.14,.8,h));float s=max(dot(d,uSun),0.);
#if SKY>1
c=mix(c,scatter(d),uAtm.x);
#endif
return c+uGlow*(pow(s,5.)*.22+pow(s,48.)*.6)*(1.-uCloud*.92);}
// 1 inside the tunnel
float under(vec3 w){return uTun.x<uTun.y?0.:smoothstep(uTun.x+2.,uTun.x-12.,w.z)*smoothstep(uTun.y-2.,uTun.y+12.,w.z)*step(w.y,7.6)*step(abs(w.x+8.05),17.6);}
vec3 air(vec3 c,vec3 w){vec3 v=w-cameraPosition;float d=length(v);v/=d;float in1=under(cameraPosition),k=d*uFog.x*mix(1.,.3,in1);k*=.55+.45*exp(-max(w.y,0.)*.05);
 vec3 f=skyAt(normalize(vec3(v.x,abs(v.y)*.4+.015,v.z)))*mix(1.,.07,in1);f+=uLampCol*uLamp.x*(.05+.36*uFog.z*uFog.z)*exp(-max(w.y,0.)*.045)+in1*vec3(.1,.075,.045);
#if SKY>0
return mix(f,c,exp(-k*mix(vec3(.68,1.,1.55),vec3(1.),clamp(uFog.z*1.5+in1,0.,1.))));}// clear air swallows blue first: far hills turn blue, fog stays gray
#else
return mix(f,c,exp(-k));}
#endif
vec3 grade(vec3 c){c=c*uGrade.x*uWarm;c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);c=pow(c,vec3(.4545));c=mix(c,c*c*(3.-2.*c),uGrade.y);float l=dot(c,vec3(.25,.65,.1));c=mix(vec3(l),c,uGrade.z);return c+uShade*(1.-l)*(1.-l);}
#ifdef INLINE
#define SHOW(c,w) grade(air(c,w))
#else
#define SHOW(c,w) air(c,w)
#endif
`;
  const VERT = `
uniform float uBend;varying vec3 vW,vB;vec3 bend(vec3 p){float d=abs(p.z),k=min(d,450.);p.x+=uBend*k*(2.*d-k);return p;}`;
  /* Gerstner waves: every point of the water moves in a circle, so crests are sharp and troughs are wide. [length in m, direction, height]. Along the road a wave fits PERIOD a whole number of times, so it never jumps */
  const WAVES = [[41, .5, .2], [23, -.35, .13], [14.3, 1.1, .085], [8.7, -.9, .05], [5.6, .25, .034], [3.5, 1.5, .02], [2.3, -.15, .013], [1.5, .8, .008]].map(([l, a, h]) => { const k = TAU / l, z = Math.round(k * sin(a) * PERIOD / TAU) * TAU / PERIOD, x = k * cos(a), K = Math.hypot(x, z); return [x, z, Math.sqrt(9.81 * K), h]; });
  const SEA = n => `
// depth: how much wave there is; far: only long waves are left far away. xyz: shift, n: slope, w: how much the crest is squeezed (foam)
vec4 swell(vec2 p,float t,float deep,float far,out vec3 n){vec4 o=vec4(0.);vec2 g=vec2(0.);float f,c,s,a;${WAVES.slice(0, n).map(([x, z, w, h], i) => `a=${(h).toFixed(3)}*deep*smoothstep(${(1500 / (i + 1)).toFixed(1)},${(260 / (i + 1)).toFixed(1)},far);f=dot(vec2(${x.toFixed(6)},${z.toFixed(6)}),p)+t*${w.toFixed(4)};c=cos(f);s=sin(f);o.xz+=vec2(${(x / Math.hypot(x, z)).toFixed(5)},${(z / Math.hypot(x, z)).toFixed(5)})*c*a*.85;o.y+=s*a;g+=vec2(${x.toFixed(6)},${z.toFixed(6)})*c*a;o.w+=s*a*${Math.hypot(x, z).toFixed(5)};`).join('\n')}n=normalize(vec3(-g.x,1.-o.w*.6,-g.y));return o;}`;
  /* ---------- the cockpit: highway-cockpit.js fills the uniforms. vL: place in the body of the car (x right, y up, -z ahead) ---------- */
  const CABIN = `
#ifdef CABIN
#ifndef DROPS
#define DROPS 0
#endif
varying vec3 vL;uniform mat4 uCab,uShadeM;uniform vec4 uRoof,uDash,uWipe,uBlade[2];uniform vec3 uDashCol,uAmb,uEyeL,uMirN[3],uGlassO,uGlassX,uGlassY;uniform vec2 uArc[2];uniform mat4 uMirM[3];uniform vec4 uMirT[3];uniform sampler2D uRear,uCabMap;uniform float uShadeOn,uGlassQ,uFlow;
#ifdef HANDS
uniform vec3 uPal[10];uniform float uPat;
#ifdef SLEEVE
uniform sampler2D uGlove,uPanel;
#endif
#endif
// 0 where the roof, the doors or the floor are in the way of direction d. uRoof: height, front edge, rear edge, half width (0: no roof)
float gate(vec3 p,vec3 d){if(uRoof.w<=0.)return 1.;float l=length(d);d/=l;if(d.y<.002)return 0.;vec3 h=p+d*(max(0.,uRoof.x-p.y)/d.y);float in0=smoothstep(.14,-.06,abs(h.x)-uRoof.w)*smoothstep(-.14,.08,h.z-uRoof.y)*smoothstep(.14,-.08,h.z-uRoof.z);return (1.-in0)*smoothstep(-.02,.22,d.y);}
float cabSun(vec3 p,vec3 n){if(uRoof.w<=0.)return 1.;vec3 s0=(uCab*vec4(uSun,0.)).xyz;if(uShadeOn<.5)return gate(p,s0);vec3 c=(uShadeM*vec4(p+n*.014,1.)).xyz*.5+.5;float a=6.283*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),s=0.;for(int j=0;j<TAPS;j++){float i=float(j),r=sqrt((i+.5)/float(TAPS))*.0055,b=i*2.39996+a;s+=step(c.z-.0035,dot(texture2D(uCabMap,c.xy+vec2(cos(b),sin(b))*r),vec4(5.93717e-8,1.51992e-5,.00389099,.99609375)));}return s/float(TAPS);}
vec3 mirrorAt(vec3 p){int i=uRoof.w>0.&&abs(p.x)<.35?0:p.x<0.?1:2;vec3 r=reflect(normalize(p-uEyeL),uMirN[i]);if(uMirT[i].z>0.){vec4 q=uMirM[i]*vec4(p,1.);vec2 t=clamp(q.xy/q.w,-1.,1.);return texture2D(uRear,uMirT[i].xy+(t*.5+.5)*uMirT[i].zw).rgb*vec3(.84,.88,.9)*(1.-.22*smoothstep(.6,1.,max(abs(t.x),abs(t.y))));}
vec3 w=normalize((vec4(r,0.)*uCab).xyz),c=skyAt(vec3(w.x,abs(w.y)+.01,w.z));if(w.y<0.)c=mix(c,vec3(.045)*(uSky1*3.+.15),smoothstep(0.,.05,-w.y));return SHOW(c*.8,vec3(0.,0.,40.)+cameraPosition);}
vec3 bead(vec2 p,float seed,float dens,float big){vec2 id=floor(p),f=fract(p)-.5;float h=hash(id+seed),h2=hash(id+seed+5.3);f-=(vec2(h2,fract(h*7.1))-.5)*.55;float r=(.07+.2*h2*h2)*big,d=length(f*vec2(1.,.86))/r;return vec3(f/r,1.)*smoothstep(1.,.82,d)*step(h,dens);}
// glass: clear, with what the rain leaves on it. The blades wipe it, and the longer ago that was, the more drops there are
vec4 paneAt(vec3 l,vec3 o,vec3 lit,float spec,float fres){vec3 g=normalize(cross(dFdx(o),dFdy(o)));bool front=abs(g.x)<.72&&o.z<uGlassO.z+1.1;vec3 w=normalize(vW-cameraPosition);vec2 q=front?vec2(dot(o-uGlassO,uGlassX),dot(o-uGlassO,uGlassY)):vec2(o.z,o.y);
float a=front?.035:min(vP.z,.24);vec3 c=lit*.5;a=clamp(a+fres*.12+spec*.35,0.,1.);float dust=texture2D(uNoise,q*1.3).g*texture2D(uNoise,q*7.).r,see=max(dot(w,uSun),0.);c=mix(c,uGlow*2.,.0)+uGlow*pow(see,10.)*dust*1.2*(1.-uCloud);a+=dust*(.03+.1*pow(see,10.)*(1.-uCloud));
#if DROPS>0
if(uGlassQ>.01){float since=9.;if(front&&uWipe.w>.5)for(int k=0;k<2;k++){vec2 d=q-uBlade[k].xy;float R=length(d),s=(atan(d.y,d.x)-uArc[k].x)/(uArc[k].y-uArc[k].x);if(R>uBlade[k].z&&R<uBlade[k].w&&s>0.&&s<1.){float u=acos(1.-2.*s)/6.28318;since=min(since,min(fract(uWipe.x-u),fract(uWipe.x+u))*uWipe.y+uWipe.z);}}
float grow=front?clamp(since*.42,0.,1.):1.,near=smoothstep(.0035,.0006,fwidth(q.x));vec2 run=q*vec2(34.,6.);float lane=floor(run.x);run.y-=(front?uFlow*.012:uFlow*.02)*(.5+hash(vec2(lane,2.)))+uTime*(front?-.12:.1);run.x+=sin(run.y*4.+lane)*.14;
vec3 b=bead(q*62.,1.,uGlassQ*.55*grow,1.35*(.45+.55*grow));
#if DROPS>1
vec3 b2=bead(q*135.+3.,2.,uGlassQ*.75*min(1.,grow*1.7),1.5);b=b.z>.4?b:b2;
#endif
#if DROPS>2
vec3 b3=bead(q*27.,3.,uGlassQ*.3*grow,1.);b=b3.z>.4?b3:b;
#endif
{float id=hash(vec2(lane,floor(run.y))),v=fract(run.y),x0=fract(run.x)-.5,on=step(1.-uGlassQ*.4*grow,id)*smoothstep(1.,.95,v)*smoothstep(0.,.9,v),m=smoothstep(.16,.07,abs(x0))*on;if(m>b.z*.5)b=vec3(x0/.16,(v-.9)*3.,m*.8);}
b.z*=near;if(b.z>.02){vec3 rd=normalize(w-(uGlassX*b.x+uGlassY*b.y)*.95);vec3 k=rd.y>0.?skyAt(rd):mix(skyAt(vec3(rd.x,.03,rd.z))*.55,vec3(.05)*(uSky1*2.+.1),smoothstep(0.,-.4,rd.y));k+=uLampCol*uLamp.x*.22*smoothstep(-.2,.9,b.y)*(1.-under(vW));
for(int i=0;i<4;i++)if(uLit[i].w!=0.){vec3 L=uLit[i].xyz-vW;float d2=dot(L,L);k+=(uLit[i].w>0.?vec3(1.,.95,.85):vec3(1.,.05,.03))*abs(uLit[i].w)*(.5+.5*b.y)*6./(d2+40.);}
float r0=length(b.xy);k*=1.-.55*smoothstep(.55,1.,r0);k+=(uSky2*1.3+uLampCol*uLamp.x*.5)*smoothstep(.32,.1,length(b.xy-vec2(-.25,.42)));c=mix(c,k,b.z);a=mix(a,.82,b.z);}}
#endif
return vec4(SHOW(c,vW),a);}
#endif`;
  // leather, suede, carpet, wood; on the arms fabric and leather of the glove. outer: 1 for what stands outside of the windows. sheen: soft light at the edges of cloth
  const CABIN_LOOK = `float outer=0.,sheen=0.;vec2 slope=vec2(0.);{vec3 g=abs(normalize(cross(dFdx(vO),dFdy(vO))));vec2 q=g.y>.62?vO.xz:g.x>.62?vO.zy:vO.xy;float w=fwidth(q.x)+fwidth(q.y),near=smoothstep(.0032,.0007,w);
#ifdef HANDS
int k=kind-20;wet=0.;
#ifdef SLEEVE
// the glove: pictures from above and from below (highway-glove.js), joined by a seam along the sides
if(k==1){vec2 m=(vO.xz-vec2(GLOVE_BOX.xy))/GLOVE_BOX.zw*vec2(.5,1.),mx=dFdx(m),my=dFdy(m);float e=vN0.y+.12,f=fwidth(e),under1=e<0.?1.:0.,edge=smoothstep(0.,.10+f,abs(e));m.x+=under1*.5;vec4 R=textureGrad(uGlove,m,mx,my),A=textureGrad(uPanel,m,mx,my);slope=(R.xy-.5)*4.;
float stripe=0.;if(uPat>.5&&under1<.5){float x=abs(vO.x-.004),w1=fwidth(vO.x);stripe=uPat<1.5?smoothstep(.0035-w1,.0035+w1,x)*smoothstep(.0105+w1,.0105-w1,x)*step(vO.z,0.):step(.5,fract(floor(vO.x*125.)*.5+floor(vO.z*125.)*.5+.01))*step(vO.z,-.03)*step(-.088,vO.z);}
vec3 skin=mix(mix(uPal[1],uPal[2],max(A.r,stripe)),uPal[3],A.g);float leather=A.g;skin=mix(skin,uPal[2]*.55+uPal[3]*.5+.012,A.a*.9);skin=mix(skin,uPal[4]*.55,A.b*.8);skin*=(1.-.75*R.a)*(.55+.45*edge)*(.62+.76*R.b);base*=skin;rough=mix(.8,.5,leather)-A.a*.1-A.b*.12;
#if CABMAT>0
{vec2 p=q*900.;float n=texture2D(uNoise,q*3.).g,n2=texture2D(uNoise,q*11.).r,worn=texture2D(uNoise,q*1.1).b,t=sin(p.x)*sin(p.y+1.57*floor(p.x/3.14159)),cloth1=(1.-leather)*(1.-A.b);dent=(t*.012*cloth1+n2*.03*leather*(1.-A.a))*near;base*=(.84+.32*n)*(1.+.2*t*near*cloth1);base=mix(base,base*1.5+.004,smoothstep(.55,.85,worn)*leather*.45);rough=clamp(rough+(n2-.5)*.18*leather-smoothstep(.55,.9,worn)*.12*leather,.25,1.);sheen=.45*cloth1;}
#endif
k=0;}
else if(k==5||k==6)k=abs(atan(vO.y,vO.x)-.35)<.2||vO.z<.058?6:5;
#endif
if(k==1&&uPat>.5){float x=abs(vO.x+.002),e=fwidth(vO.x),s=uPat<1.5?smoothstep(.0035-e,.0035+e,x)*smoothstep(.0105+e,.0105-e,x):step(.5,fract(floor(vO.x*125.)*.5+floor(vO.z*125.)*.5+.01))*step(vO.z,-.03)*step(-.062,vO.z);k=s>.5?2:1;}if(k>0)base*=uPal[k];
#if CABMAT>0
if(k==1||k==2||k==5||k==6){vec2 p=q*(k<3?620.:430.);float n=texture2D(uNoise,q*2.).g,t=sin(p.x)*sin(p.y+1.57*floor(p.x/3.14159));dent=t*.012*near;base*=(.8+.4*n)*(1.+.08*t*near);sheen=k<3?.5:.35;}
else if(k==3){float n=texture2D(uNoise,q*5.).r,n2=texture2D(uNoise,q*1.6).g;dent=n*.05*near;base*=.8+.35*n2+.2*(n-.5);rough+=(n-.5)*.2;}
#endif
if(k==9){vec2 p=vec2(vO.x+vO.y,vO.z)*330.;float t=step(2.,mod(floor(p.x)+floor(p.y),4.));base*=mix(1.,.5+t,near);coat=.8;}
#else
if(kind!=6&&kind!=7&&vP.z>.5)outer=1.;else wet=0.;
#if CABMAT>0
if(outer<.5){if(kind==10){float n=texture2D(uNoise,q*3.1).r,n2=texture2D(uNoise,q*.9).g;dent=n*.018*near;base*=.84+.3*n2+.14*(n-.5);rough=clamp(rough+(n-.5)*.16+(n2-.5)*.12,.2,1.);sheen=.12;}
else if(kind==11){float n=texture2D(uNoise,q*1.1).g,n2=texture2D(uNoise,q*6.).r;base*=.7+.45*n+.3*(n2-.5)*near;sheen=.75;}
else if(kind==14){float n=texture2D(uNoise,q*4.).r;base*=.5+n;dent=n*.1*near;sheen=.4;}
else if(kind==15){vec4 a=texture2D(uNoise,vec2(q.x*.35,q.y*5.)),b=texture2D(uNoise,vec2(q.x*1.5,q.y*30.));float l=.5+.5*sin(q.y*210.+a.b*16.);base*=.35+a.g*.5+b.r*.45+l*.3;rough+=(b.r-.5)*.2;coat=.4;}
else if(kind==0&&metal<.5){float n=texture2D(uNoise,q*4.4).r;dent=n*.02*near;rough=clamp(rough+(n-.5)*.14,.1,1.);}}
#endif
#endif
}`;
  const PROJECT = `vec4 wp=vec4(transformed,1.);
#ifdef USE_INSTANCING
wp=instanceMatrix*wp;
#endif
wp=modelMatrix*wp;
#if WATER>1&&defined(K_SOLID)
if(abs(pbr.w*16.-13.)<.4){vec3 n;vec2 p=vec2(wp.x,uTravel-wp.z);vec4 o=swell(p,uTime,wp.y>-5.?smoothstep(41.,80.,wp.x):.8,length(wp.xz),n);wp.xyz+=vec3(o.x,o.y,-o.z);}
#endif
#if defined(K_SOLID)||defined(K_LEAF)||defined(K_SIGN)
// scenery rises out of the haze at the edge of the view, so no piece appears at once. The mountains behind it stay
{float d=length(wp.xz);if(wp.y>0.&&d<uFog.w*1.06)wp.y*=1.-smoothstep(uFog.w*.8,uFog.w*.98,d);}
#endif
vW=wp.xyz;vB=bend(vW);vec4 mvPosition=viewMatrix*vec4(vB,1.);gl_Position=projectionMatrix*mvPosition;
#ifdef CABIN
// the cockpit is closer than the near edge of the world: it gets the first slice of the depth for itself, from 3 cm on
vL=(uCab*vec4(vW,1.)).xyz;gl_Position.z=(12.03*gl_Position.w-.72)/11.97*.14-.86*gl_Position.w; /* no division: triangles that reach behind the eye stay whole */
#endif`;

  /* ---------- pictures made from numbers ---------- */
  const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function field(n, grid, d) { const v = Float32Array.from({ length: grid * grid }, d), out = new Float32Array(n * n), f = t => t * t * (3 - 2 * t); for (let y = 0; y < n; y++) { const Y = y / n * grid, j = floor(Y), b = f(Y - j), j0 = j * grid, j1 = (j + 1) % grid * grid; for (let x = 0; x < n; x++) { const X = x / n * grid, i = floor(X), a = f(X - i), k = (i + 1) % grid, t = v[j0 + i], u = v[j1 + i]; out[y * n + x] = (t + (v[j0 + k] - t) * a) * (1 - b) + (u + (v[j1 + k] - u) * a) * b; } } return out; }
  const sum = (n, grids, d) => { const o = new Float32Array(n * n); let total = 0; for (const [g, a] of grids) { const f = field(n, g, d); total += a; for (let i = 0; i < o.length; i++) o[i] += f[i] * a; } for (let i = 0; i < o.length; i++) o[i] /= total; return o; };
  function textures(R, lv) {
    const T = THREE, tex = (data, w, h) => { const t = new T.DataTexture(data, w, h, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = min(lv.smooth, R.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; };
    // noise: fine grain, middle, large, cracks
    const n = min(512, lv.size), d = dice(77), a = sum(n, [[n / 4, 1], [n / 2, .8], [n / 8, .5]], d), b = sum(n, [[8, 1], [16, .6], [32, .35], [64, .2]], d), c = sum(n, [[4, 1], [9, .5], [20, .25]], d), e = sum(n, [[6, 1], [14, .5], [40, .3]], d), N = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { N[i * 4] = a[i] * 255; N[i * 4 + 1] = clamp((b[i] - .5) * 1.9 + .5, 0, 1) * 255; N[i * 4 + 2] = clamp((c[i] - .5) * 1.9 + .5, 0, 1) * 255; N[i * 4 + 3] = clamp(1 - abs(e[i] - .5) * 28, 0, 1) * 255; }
    // asphalt: direction of the surface, height, and how light each stone is
    const m = lv.size, g = sum(m, [[m / 4, 1], [m / 8, .9], [m / 2, .5]], d), s = field(m, m / 5 | 0, d), A = new Uint8Array(m * m * 4), h = g.map((v, i) => clamp((v - .36) * 2.6, 0, 1)); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const i = y * m + x, dx = h[y * m + (x + 1) % m] - h[y * m + (x + m - 1) % m], dy = h[(y + 1) % m * m + x] - h[(y + m - 1) % m * m + x]; A[i * 4] = clamp(.5 - dx * .7, 0, 1) * 255; A[i * 4 + 1] = clamp(.5 - dy * .7, 0, 1) * 255; A[i * 4 + 2] = h[i] * 255; A[i * 4 + 3] = clamp(.25 + h[i] * .35 + (s[i] - .5) * .8, 0, 1) * 255; }
    // what years of traffic left on the road, 15.5 m wide and 64 m long: red cracks and tar, green repairs, blue tire marks
    const q = document.createElement('canvas'), W = q.width = 512, H = q.height = 1024, x = q.getContext('2d', { willReadFrequently: true }), r = (lo, hi) => lo + d() * (hi - lo), px = W / 15.5, py = H / 64; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { x.fillStyle = `rgb(0,${r(90, 200) | 0},0)`; const w = r(1.2, 3.3) * px, l = r(2, 9) * py, X = (floor(r(0, 4)) * 3.5 + .75 + r(.1, 1)) * px, Y = r(40, H - 200); x.fillRect(X, Y, w, l); x.strokeStyle = '#a00000'; x.lineWidth = 1.6; x.strokeRect(X, Y, w, l); }
    const crack = (X, Y, a, len, w) => { x.beginPath(); x.moveTo(X, Y); for (let i = 0; i < len; i++) { a += r(-.5, .5); X += cos(a) * 7; Y += sin(a) * 7; x.lineTo(X, Y); if (d() < .07 && len > 12) { x.stroke(); crack(X, Y, a + r(-1, 1), len / 3, w * .7); x.beginPath(); x.moveTo(X, Y); } } x.lineWidth = w; x.stroke(); }; for (let i = 0; i < 16; i++) { x.strokeStyle = `rgb(${r(110, 240) | 0},0,0)`; crack(r(20, W - 20), r(60, H - 60), d() < .5 ? r(-.3, .3) : PI / 2 + r(-.3, .3), r(10, 34), r(1, 2.6)); }
    for (let i = 0; i < 9; i++) { const X = (floor(r(0, 4)) * 3.5 + 1.6 + r(0, .9)) * px, Y = r(30, H - 360), l = r(90, 320), drift = r(-16, 16); for (const e of [0, 1.5 * px]) { const f = x.createLinearGradient(0, Y, 0, Y + l), c = r(70, 190) | 0; f.addColorStop(0, 'rgb(0,0,0)'); f.addColorStop(.25, `rgb(0,0,${c})`); f.addColorStop(.9, `rgb(0,0,${c})`); f.addColorStop(1, 'rgb(0,0,0)'); x.strokeStyle = f; x.lineWidth = 6.5; x.beginPath(); x.moveTo(X + e, Y); x.quadraticCurveTo(X + e, Y + l / 2, X + e + drift, Y + l); x.stroke(); } }
    const scars = tex(new Uint8Array(x.getImageData(0, 0, W, H).data.buffer), W, H), pool = new T.DataTexture(new Float32Array(PUDDLES.flat()), PUDDLES.length, 1, T.RGBAFormat, T.FloatType); pool.minFilter = pool.magFilter = T.NearestFilter; pool.needsUpdate = true;
    return { noise: tex(N, n, n), asphalt: tex(A, m, m), scars, pool };
  }

  /* ---------- the world ---------- */
  function create(R, o) {
    const T = THREE, lv = fit(o.gfx), fx = lv.fx; if (!R.extensions.has('EXT_color_buffer_float') && !R.extensions.has('EXT_color_buffer_half_float')) { lv.post = lv.mirror = lv.cube = 0; lv.deep = 0; fx.ao = fx.rays = fx.blur = 0; } // cannot draw into pictures brighter than white: everything straight to the screen
    const place = PLACES[o.place], scene = new T.Scene(), sky = o.sky, V3 = T.Vector3, col = (c, k = 1) => new T.Color(...linear(c)).multiplyScalar(k), trash = [], keep = t => (trash.push(t), t), u = v => ({ value: v }), tx = o.tex;
    const U = { uBeam: u(new V3(0, 0, 1)), uDisc: u(new T.Vector4(0, 0, 0, 0)), uTravel: u(0), uTime: u(0), uBend: u(0), uWet: u(0), uRain: u(0), uCloud: u(0), uNight: u(place.night), uFlash: u(0), uMirrorOn: u(0), uSun: u(new V3(...place.sun).normalize()), uGlow: u(col(place.glow)), uSky0: u(col(place.sky[0])), uSky1: u(col(place.sky[1])), uSky2: u(col(place.sky[2])), uLampCol: u(col('#ffd2a0')), uWarm: u(new V3(...place.warm)), uShade: u(new V3(...place.shade)), uHeadPos: u(new V3(0, .65, -2)), uFog: u(new T.Vector4(.001, 1, 0, 0)), uGrade: u(new T.Vector4(...place.grade, 0)), uLamp: u(new T.Vector2(0, 9)), uTun: u(new T.Vector2(0, 1)), uHead: u(new T.Vector2(0, 0)), uRes: u(new T.Vector2(1, 1)), uNoise: u(tx.noise), uAsphalt: u(tx.asphalt), uScars: u(tx.scars), uPool: u(tx.pool), uMirror: u(null), uStreak: u(null), uBloom: u(.5), uGain: u(1), uFireX: u(0), uFire: u(new T.Vector4()), uFireCol: u(new V3(1, .5, .15)), uLit: u([0, 1, 2, 3].map(() => new T.Vector4())), uCube: u(null), uCubeOn: u(0), uCab: u(new T.Matrix4()), uCabOn: u(0), uRoof: u(new T.Vector4(9, 0, 0, 0)), uDash: u(new T.Vector4()), uDashCol: u(new V3(1, 1, 1)), uAmb: u(new V3()), uEyeL: u(new V3()), uRear: u(null), uMirM: u([0, 1, 2].map(() => new T.Matrix4())), uMirT: u([0, 1, 2].map(() => new T.Vector4())), uMirN: u([0, 1, 2].map(() => new V3(0, 0, 1))), uCabMap: u(null), uShadeM: u(new T.Matrix4()), uShadeOn: u(0), uWipe: u(new T.Vector4(0, 1, 9, 0)), uBlade: u([0, 1].map(() => new T.Vector4())), uArc: u([0, 1].map(() => new T.Vector2())), uGlassO: u(new V3()), uGlassX: u(new V3(1, 0, 0)), uGlassY: u(new V3(0, 1, 0)), uGlassQ: u(1), uFlow: u(0), uLod: u(lv.lod), uWind: u(0), uBeta: u(new V3(.046, .108, .265)), uSunE: u(new V3()), uAtm: u(new T.Vector2(0, .03)) };
    { // the sun as it arrives, strong enough that the scattered sky is as bright as the palette of the place
      const b = U.uBeta.value, s = U.uSun.value, h = .03, E = [b.x, b.y, b.z].map(v => Math.exp(-(v + h) / (max(s.y, 0) + .02))), S = [b.x, b.y, b.z].map((v, i) => (v * .0597 + h * .0485 / 1.98) / (v + h) * (1 - Math.exp(-(v + h) / .35)) * E[i]), mid = col(place.sky[1]), L = c => c[0] * .25 + c[1] * .65 + c[2] * .1; U.uSunE.value.set(...E).multiplyScalar(L([mid.r, mid.g, mid.b]) / L(S));
    }
    const INLINE = lv.post ? '' : '#define INLINE\n', LEVEL = `#define Q ${lv.q}\n#define LAMPS ${lv.lamps}\n#define RIPPLE ${lv.ripple}\n#define SKY ${fx.sky}\n#define SMOKE ${fx.smoke}\n#define WATER ${fx.water}\n#define MAT ${fx.paint}\n#define GLOW ${fx.glow}\n#define FLAME ${fx.flame}\n#define TAPS ${[4, 5, 8, 14][lv.q]}\n${lv.post && fx.blur ? '#define BLUR\n' : ''}#define LEAF ${[0, 45, 60, 95][fx.leaf]}\n`, SIG = Object.values(fx).join('') + lv.post;

    /* the physical material with our additions. kind: solid, car, shell, glass, leaf, sign or road */
    function lit(kind, set = {}, own = {}) {
      const m = keep(new T.MeshStandardMaterial({ roughness: 1, metalness: 1, ...set })); m.fog = false; m.toneMapped = false; if (set.transparent) Object.assign(m, { blending: T.CustomBlending, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); m.defines = { ...m.defines, ['K_' + kind.toUpperCase()]: '' }; m.extensions = { derivatives: true }; m.customProgramCacheKey = () => kind + o.gfx + SIG; m.own = { uTint: u(new T.Color(1, 1, 1)), uState: u(new T.Vector4(0, 0, 0, 0)), uFin: u(new V3(.6, 0, 0)), uTail: u(new T.Vector4(9, 10, 9, 0)), ...own };
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U, m.own);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
${LEVEL}${VERT}${kind == 'solid' && fx.water > 1 ? 'uniform float uTravel;' + SEA([0, 3, 5, 8][fx.water]) : ''}attribute vec3 tint;attribute vec4 pbr;varying vec3 vT,vTint;varying vec4 vP,vS;varying vec3 vO;varying float vTurn;
#ifdef CABIN
varying vec3 vL;uniform mat4 uCab;uniform vec3 uSun;
#endif
#ifdef HANDS
flat varying float vK;varying vec3 vN0;
#ifdef SLEEVE
uniform vec3 uJoint[18];
#endif
#endif
#if defined(K_CAR)||defined(K_SHELL)
attribute vec3 hub;
#endif
#if defined(K_SHELL)||defined(K_GLASS)
attribute vec4 sd;varying vec4 vD;
#endif
#if defined(K_LEAF)||defined(K_SOLID)||defined(K_SIGN)
varying vec2 vQ;attribute vec2 uv;uniform float uTime,uRain,uWind;uniform vec4 uFog;
#endif
#ifdef K_GRASS
// one tuft of blades, drawn again and again. iAt: where and how high. iTurn: direction, random number
attribute vec4 iAt;attribute vec2 iTurn;attribute vec3 iHue;varying float vH;uniform float uTime,uRain,uTravel,uWind;
#endif
#ifdef K_LEAF
attribute vec4 mid;
#endif
#ifdef USE_INSTANCING
attribute vec3 iTint;attribute vec4 iState;
#else
uniform vec3 uTint;uniform vec4 uState;
#endif`.replace('attribute vec2 uv;', ''))
          .replace('#include <beginnormal_vertex>', `vec3 objectNormal=normal;
#ifdef USE_INSTANCING
vS=iState;vTint=iTint;
#else
vS=uState;vTint=uTint;
#endif
vT=tint;vP=pbr;vO=position;
#ifdef USE_INSTANCING
vTurn=sign(instanceMatrix[0][0]);
#else
vTurn=sign(modelMatrix[0][0]);
#endif

#ifdef HANDS
vK=pbr.w;vN0=normal;
#endif
#if defined(USE_INSTANCING)&&(defined(K_CAR)||defined(K_SHELL))
float wa=-iState.w*hub.z,wc=cos(wa),wz=sin(wa);if(hub.z>.5)objectNormal.yz=mat2(wc,wz,-wz,wc)*objectNormal.yz;
#endif
#if defined(K_SHELL)||defined(K_GLASS)
vD=sd;
#endif
#if defined(K_LEAF)||defined(K_SOLID)||defined(K_SIGN)
vQ=uv;
#endif`)
          .replace('#include <begin_vertex>', `vec3 transformed=position;
#if defined(USE_INSTANCING)&&(defined(K_CAR)||defined(K_SHELL))
if(hub.z>.5)transformed.yz=mat2(wc,wz,-wz,wc)*(transformed.yz-hub.xy)+hub.xy;
#endif
#ifdef K_LEAF
// far away a third of the leaves grow and the others shrink to nothing; only then the piece is drawn with fewer. Grass (2) shrinks sooner
{float z=-(modelMatrix*vec4(mid.xyz,1.)).z;transformed=mid.xyz+(transformed-mid.xyz)*(mid.w>1.5?1.-smoothstep(float(Q>1?95:45),float(Q>1?125:68),z):mid.w>.5?1.+.72*smoothstep(110.,190.,z):mid.w<-.5?1.-smoothstep(110.,190.,z):1.);}
{float y=min(max(0.,position.y-.1),7.),g=sin(uTime*.7+position.z*.05-position.x*.08)*.5+.5;transformed.x+=(sin(uTime*1.3+position.z*.35+position.x*.6)*.6+g*.9)*(.01+.022*uRain+.004*abs(uWind))*y;transformed.y+=sin(uTime*5.+dot(position,vec3(7.,3.,5.)))*(.008+.02*uRain)*min(y,1.);} // the crown sways in gusts, every leaf trembles
#endif
#ifdef K_GRASS
{float z=-(modelMatrix*vec4(iAt.xyz,1.)).z,range=float(LEAF),keep=smoothstep(iTurn.y*range+8.,iTurn.y*range-4.,abs(z)-range*.25),c=cos(iTurn.x),s=sin(iTurn.x);vec3 b=position*vec3(1.+abs(z)*.02,1.,1.+abs(z)*.02);b.xz=mat2(c,-s,s,c)*b.xz;b*=iAt.w*keep;
float Z=uTravel+z,g=sin(uTime*1.1+Z*.11+iAt.x*.23)+.5*sin(uTime*2.3+Z*.31),h=position.y*position.y*iAt.w*keep;b.x+=(g*.09+sin(uTime*6.+iTurn.y*40.)*.02)*(1.+1.5*uRain+.25*abs(uWind))*h;transformed=iAt.xyz+b;vT=iHue;vH=position.y;vP=vec4(0.);}
#endif`)
          .replace('#include <skinning_vertex>', `#if defined(USE_SKINNING)&&defined(SLEEVE)
// a bent joint keeps its thickness: the mix of both bones is made a clean turn again, around the joint they share
{mat4 M=boneMatX*skinWeight.x+boneMatY*skinWeight.y;vec3 J=uJoint[int(max(skinIndex.x,skinIndex.y)+.5)],a=normalize(M[0].xyz),b=normalize(M[1].xyz-a*dot(a,M[1].xyz)),c=cross(a,b);c*=sign(dot(c,M[2].xyz));transformed=(bindMatrixInverse*vec4(mat3(a,b,c)*(transformed-J)+(M*vec4(J,1.)).xyz,1.)).xyz;}
#else
#include <skinning_vertex>
#endif`).replace('#include <project_vertex>', PROJECT).replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
#if defined(CABIN)&&defined(USE_SHADOWMAP)
worldPosition.xyz+=uSun*3.;// past our own roof: what is left are trees, bridges and trucks
#endif`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
${LEVEL}${INLINE}${COMMON}${kind == 'solid' && fx.water ? SEA([0, 3, 5, 8][fx.water]) : ''}
#ifdef K_GRASS
varying float vH;
#endif
varying vec3 vT,vTint,vO;varying vec4 vP,vS;varying float vTurn;
#ifdef HANDS
flat varying float vK;varying vec3 vN0;
#endif
#if defined(K_SHELL)||defined(K_GLASS)
varying vec4 vD;
#endif
#if defined(K_LEAF)||defined(K_SOLID)||defined(K_SIGN)
varying vec2 vQ;
#endif
${kind == 'sign' || kind == 'leaf' ? 'uniform sampler2D uAtlas;' : ''}
#if defined(NEARER)||defined(FARTHER)
uniform float uLod;
#endif
#ifdef CUBE
uniform samplerCube uCube;uniform float uCubeOn;
#endif
#ifdef K_ROAD
uniform sampler2D uAsphalt,uScars,uPool,uMirror,uStreak;
vec2 drop(vec2 p,float t){vec2 c=floor(p),f=fract(p)-.5;float h=hash(c),T1=fract(t+h);f-=(vec2(h,hash(c+7.))-.5)*.5;float d=length(f)+1e-4,r=d-T1*.42;return f/d*sin(r*40.)*(1.-smoothstep(0.,.1,abs(r)))*smoothstep(.05,.3,T1)*(1.-T1)*(1.-T1);}
#endif
#if (defined(K_CAR)||defined(K_SHELL))&&!defined(USE_INSTANCING)
uniform vec3 uFin;uniform vec4 uTail;
#endif
vec3 bumpy(vec3 n,float h,float k){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),a=cross(sy,n),b=cross(n,sx);float det=dot(sx,a);vec3 g=sign(det)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(det)*n-g*k);}
vec3 toView(vec3 d){return normalize((viewMatrix*vec4(d,0.)).xyz);}
${CABIN}
// our own headlights: bright in the middle, cut off above
float beam(vec3 w){vec3 v=w-uHeadPos;float f=max(-v.z,.01);float a=v.x/(f+1.2)-uBeam.x*smoothstep(2.,22.,f),b=v.y/f-uBeam.y*.055;return uHead.x*(1.+uBeam.y*.35)*step(.2,-v.z)*(exp(-a*a*14.)*1.1+exp(-a*a*2.6)*.35)*smoothstep(.075,-.01,b)*smoothstep(-.9,-.12,b)*1./(1.+f*f*.0016)*smoothstep(150.+uBeam.y*90.,40.,f);}`)
          .replace('#include <color_fragment>', `
#if defined(NEARER)||defined(FARTHER)
{float k=smoothstep(uLod,uLod+12.,-vW.z),h=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
#ifdef NEARER
if(h<k)discard;
#else
if(h>=k)discard;
#endif
}
#endif
vec3 base=vT*vT;float rough=vP.x,metal=vP.y,glow=vP.z*8.,coat=0.;
#ifdef HANDS
int kind=int(vK*16.+.5)+20;
#else
int kind=int(vP.w*16.+.5);
#endif
vec3 shine=vec3(0.),lampN=vec3(0.);float paintM=.45,satin=0.,far=length(vViewPosition),inT=under(vW),wet=uWet*(1.-inT*.8),ao=1.,grain=0.,dent=0.,glowW=0.;vec3 sea=vec3(0.);
#if defined(K_CAR)||defined(K_SHELL)||defined(K_GLASS)
if(kind==1){base*=vTint;coat=1.;}
if(kind==7){rough=.03;metal=0.;coat=1.4;}
else if(kind==8){vec2 p=vO.xy*44.;p.x+=.5*mod(floor(p.y),2.);vec2 f=abs(fract(p)-.5);float w=max(fwidth(vO.x),fwidth(vO.y))*44.;base*=mix(mix(.15,2.2,smoothstep(.3-w*.5,.42+w*.5,max(f.x,f.y))),.8,smoothstep(.4,1.2,w));}
else if(kind==9){
#ifdef CABIN
vec2 p=vec2(vO.z+vO.y*.3,vO.x+vO.y)*480.;float mild=.35;
#else
vec2 p=vec2(vO.z,vO.x+vO.y)*190.;float mild=.5;
#endif
float w=max(fwidth(p.x),fwidth(p.y)),t=step(2.,mod(floor(p.x)+floor(p.y),4.));base*=mix(mix(1.-mild,1.+mild,t),1.,smoothstep(.35,1.1,w));coat=.7;}
#ifdef CABIN
if(kind==2||kind==14)shine=base*(uNight*.9+.25+vS.x*7.);else if(kind==3){shine=vec3(1.,.95,.86)*(.25+uHead.y*5.);rough=.1;}else if(kind==4)shine=base*vS.y*7.;else if(kind==5)shine=base*vS.z*7.;
#else
// a lamp: housing, light strip along the edge, and behind the lens reflectors with an LED each (head) or rows of LEDs (tail, signals). What is behind the lens moves with the point of view
if(kind>1&&kind<6||kind==10||kind==14){
 bool red=kind==2||kind==14;
 vec2 hs=floor(vP.xy*255.+.5)/255.*.25,lu=vT.xy*2.-1.;float ed=vT.z*.04,mn=min(hs.x,hs.y),run=kind==14?.04:uNight*.9+.25,on=kind==3?uHead.y:red?vS.x:kind==4?vS.y:kind==5?vS.z:0.;
 if(kind==4||kind==5){float out1=.5+.5*lu.x*sign(vO.x);on*=smoothstep(out1*.9-.1,out1*.9+.02,on);} // runs from the inside to the outside
 vec3 hue=kind==3?vec3(1.,.95,.86):red?vec3(1.,.022,.03):kind==10?vec3(.9,.95,1.):vec3(1.,.3,.02);bool white=kind==3||kind==10;
 rough=.06;metal=0.;coat=1.2;base=white?vec3(.5):hue*.3;
#ifndef USE_INSTANCING
 // turn signal inside a red lamp: that part turns amber, the rest goes on as tail and brake light
 if(kind==2&&vO.z>0.&&abs(vO.x)>uTail.x&&vO.y<uTail.z){float sd=vO.x<0.?vS.y:vS.z,f=(abs(vO.x)-uTail.x)/(uTail.y-uTail.x),am=sd<=0.?0.:uTail.w>.5?smoothstep(f*.9-.1,f*.9+.02,sd):1.;hue=mix(hue,vec3(1.,.3,.02),am);on=mix(on,.5,am);run*=1.-am;}
#endif
 // a strip thinner than 16 mm is one light guide: brightest along its middle, where it is almost white when braking
 if(mn<.008){float g=smoothstep(0.,max(mn,.002),ed);shine=white?hue*(.25+on*5.):hue*(run*(.45+.9*g)+on*(3.+5.*g))+mix(hue,vec3(1.),.3)*on*g*g*1.3;}
 else{
#if Q>0
 
#ifndef USE_INSTANCING
 if(kind==3)on*=smoothstep(.65,1.,uBeam.z);
#endif
 vec3 E=normalize(cameraPosition-vW);float turn=sign(vTurn);E.xz*=turn;
 vec2 q=lu*hs-E.xy/max(abs(E.z),.4)*min(mn*.6,white?.03:.014),N=max(floor(2.*hs/(white?clamp(mn*2.,.02,.13):.021)+.5),vec2(1.)),cs=2.*hs/N,c=(fract((q+hs)/cs)-.5)*cs;float half1=min(cs.x,cs.y)*.5,r,w=max(fwidth(vO.x)+fwidth(vO.z)*.5,fwidth(vO.y));bool bar=!white&&hs.x>.249&&hs.y<.05;if(bar){cs.x=.024;c.x=(fract((vO.x-E.x/max(abs(E.z),.4)*min(mn*.6,.014))/.024)-.5)*.024;half1=min(cs.x,cs.y)*.5;}r=length(c)/half1;float soft=smoothstep(.35,1.1,w/half1),aa=w/half1;
#else
 vec2 c=vec2(0.);float r=.5,w=.002,soft=1.,aa=.1,half1=1.;bool bar=!white&&hs.x>.249&&hs.y<.05;
#endif
 float frame=smoothstep(.0025-w,.0035+w,ed),strip=mn>.016?smoothstep(.004-w,.0055+w,ed)*(1.-smoothstep(.0105-w,.012+w,ed)):0.;strip=mix(strip,.25,smoothstep(.004,.012,w));
#ifndef USE_INSTANCING
 strip*=smoothstep(-.02,.1,uBeam.z*1.15-(.5+.5*lu.x*sign(vO.x)));
#endif
 if(white){
  float core=mix(smoothstep(.36+aa,.3-aa,r),.12,soft),ring=mix(smoothstep(.36-aa,.4+aa,r)*(1.-smoothstep(.46-aa,.5+aa,r)),.1,soft),bowl=1.-smoothstep(.9-aa,1.+aa,r);
  base=mix(vec3(.02),vec3(.82,.84,.88),mix(bowl,.7,soft)*(1.-ring*.9));metal=bowl*(1.-core)*(kind==10?.7:.95);rough=mix(kind==10?.34:.16,.03,core);base=mix(base,vec3(.05,.06,.08),core);
  lampN=vec3(c.x,c.y,0.)/max(half1,.001)*(core>.5?-1.6:1.5)*(1.-soft);lampN+=vec3(cos(atan(c.y,c.x)*9.),0.,0.)*.18*(1.-core)*(1.-soft);if(kind==10)lampN*=.3;
  lampN.x*=sign(vTurn);
  if(kind==3)shine=hue*(core*(.15+on*15.)+(1.-core)*bowl*(1.-r*.55)*on*1.7+strip*(1.1+on*2.6));
 }else{
  float dots=mix(smoothstep(.72+aa,.4-aa,r),.35,soft);base=hue*(.1+.12*dots);
  if(red&&bar){float gd=exp(-lu.y*lu.y*4.);shine=hue*(run*(gd*1.5+dots*.5+.12)+on*(gd*4.+dots*3.5+1.))+mix(hue,vec3(1.),.3)*on*gd*gd*.5;}else
  shine=red?hue*(run*(strip*2.4+dots*.3+.07)+on*(dots*11.+strip*4.+1.)):hue*on*(dots*12.+1.5);
 }
 base*=frame;shine*=frame;metal*=frame;rough=mix(.25,rough,frame);}
}
#endif
#ifndef USE_INSTANCING
if(uDisc.w>.01&&kind==0){float r=length(vO.yz);if(r>uDisc.y&&r<uDisc.z&&abs(abs(vO.x)-uDisc.x)<.012)shine=vec3(1.,.07+uDisc.w*.09,.012)*uDisc.w*uDisc.w*2.6*smoothstep(uDisc.y,uDisc.y+.02,r);}
#endif
#endif
#if defined(K_CAR)||defined(K_SHELL)||defined(K_GLASS)
if(kind==6)shine=base*glow;else if(kind==15)shine=base*glow*(.25+uNight);
#ifndef USE_INSTANCING
else if(kind==12){vec2 p=abs(fract(vO.xy*vec2(62.,62.))-.5);float led=smoothstep(.46,.2,max(p.x,p.y));shine=vec3(1.,.02,.015)*vS.w*(2.+16.*led);base=vec3(.05,.004,.004);rough=.2;coat=1.;}
#endif
#endif
#ifdef CABIN
${CABIN_LOOK}
#endif
#ifdef K_SHELL
{float fw=fwidth(vD.x)+1e-5,g=smoothstep(0.,fw*1.5,vD.x);
#ifdef CUT
if(vD.x>.001)discard;
#endif
float t=smoothstep(-.03-fw,-.03,vD.x)*(1.-g);base=mix(base,vec3(.008),t);rough=mix(rough,.5,t);metal*=1.-t;coat*=1.-t;
vec2 s=abs(vD.yz),w1=max(fwidth(vD.yz),vec2(.0035));vec2 l=(1.-smoothstep(vec2(.0),w1*1.2,s))*clamp(.0055/w1,0.,1.);float seam=max(l.x,l.y)*(1.-g);base*=1.-seam*.9;coat*=1.-seam;rough=mix(rough,.9,seam);
base=mix(base,vec3(.012,.016,.02),g);rough=mix(rough,.03,g);metal=mix(metal,.0,g);coat=mix(coat,1.4,g);
float e=smoothstep(0.,fwidth(vD.w)+1e-5,vD.w),rim=1.-smoothstep(.004,.02+fwidth(vD.w),vD.w);if(vO.z<0.){base=mix(base,vec3(.045,.05,.055),e);rough=mix(rough,.06,e);metal=mix(metal,.2,e);shine=mix(shine,vec3(1.,.96,.9)*(.06+uHead.y*.5+rim*(.5+uHead.y*4.)),e);}
else{float turn=step(.55,abs(vO.x)),on=vO.x>0.?vS.z:vS.y;base=mix(base,vec3(.3,.006,.01),e);rough=mix(rough,.08,e);metal*=1.-e;float bars=.55+.45*step(.5,fract(vO.x*26.));vec3 red=vec3(1.,.03,.025);shine=mix(shine,red*(.08+uNight*(.5+rim*1.4)+vS.x*5.)*bars+vec3(1.,.36,.02)*turn*on*7.,e);}
coat=mix(coat,1.,e);}
#endif
#ifdef K_GLASS
if(vD.x<.001)discard;base=vec3(.01,.014,.017);rough=.03;metal=0.;coat=1.4;
#endif
#if defined(K_CAR)||defined(K_SHELL)
if(kind==1){float dirt=texture2D(uNoise,vO.zy*.9+vO.x*.3).g;dirt=smoothstep(.55,.0,vO.y)*dirt*.55;base=mix(base,vec3(.09,.075,.06),dirt*.5*(1.-wet*.5));rough=mix(rough,.75,dirt*.7);coat*=1.-dirt;
#if Q>0
 // the finish under the clear coat: metal flakes (x), a second color at flat angles (y), satin instead of gloss (z). Traffic gets its own by color
#ifdef USE_INSTANCING
 float fh=hash(vTint.xy*91.+vTint.z);vec3 fin=fh>.86?vec3(.3,0.,.8):fh>.3?vec3(.75,0.,0.):vec3(.15,0.,0.);
#else
 vec3 fin=uFin;
#endif
 vec3 see1=normalize(vViewPosition);float flat2=1.-abs(dot(normalize(vNormal),see1));base=mix(base,base*.45+base.brg*.55+dot(base,vec3(.08)),fin.y*smoothstep(.15,.95,flat2)*.8);base*=1.-fin.x*.28*flat2; // metallic paint goes darker at the edges
#if Q>1
 float near2=smoothstep(4.5,1.5,far)*fin.x;if(near2>.01){vec3 fc=floor(vO*1100.);float flake=hash(fc.zy+fc.x),spark=step(.9,flake)*pow(max(0.,sin(flake*900.+dot(see1,vec3(37.,53.,29.)))),6.);base*=1.+((flake-.5)*.16+spark*1.1)*near2;}
#endif
 paintM=.06+.62*fin.x;coat*=1.-fin.z*.85;satin=fin.z;
#endif
}
#if Q>1
if(wet>.05&&far<14.&&metal<.95
#ifdef CABIN
&&outer>.5
#endif
){float flat1=step(.6,abs(normalize(cross(dFdx(vO),dFdy(vO))).y)),near=smoothstep(14.,7.,far);vec2 q=mix(vO.zy*vec2(1.,-1.),vO.xz,flat1),p=q*27.;vec2 c=floor(p),f=fract(p)-.5;float h=hash(c);f-=vec2(hash(c+3.),hash(c+9.))*.5-.25;dent=smoothstep(.17,.05,length(f))*step(1.-wet*.55,h);
 vec2 r=q*vec2(15.,2.6);float lane=floor(r.x);r.y-=(uTime*.25+uTravel*.11*flat1)*(.5+hash(vec2(lane,2.)));r.x+=sin(r.y*5.+lane)*.16;float id=hash(vec2(lane,floor(r.y))),v=fract(r.y),run=smoothstep(.2,.06,abs(fract(r.x)-.5))*smoothstep(1.,.93,v)*v*v*step(1.-uRain*.6,id);dent=max(dent,run)*near;}
#endif
if(kind==1){metal=mix(metal,paintM,max(coat,satin));rough=mix(mix(rough,.34,.5*coat),.46,satin);}rough=mix(rough,min(rough,.22),wet*.7);if(kind==0)base*=1.-wet*.3*(1.-metal);
#endif
#ifdef K_SOLID
if(kind==6)shine=base*glow;else if(kind==12)shine=uLampCol*uLamp.x*9.;
else if(kind==7&&vQ.x>-90.){vec2 g=vQ/vec2(1.9,3.2),id=floor(g),f=fract(g),w=fwidth(g);float seed=dot(vT,vec3(7.,13.,29.)),mx=smoothstep(.1-w.x,.1+w.x,f.x)*smoothstep(.1-w.x,.1+w.x,1.-f.x),my=smoothstep(.28-w.y,.28+w.y,f.y)*smoothstep(.16-w.y,.16+w.y,1.-f.y),win=mix(mx*my,.45,smoothstep(.35,1.1,max(w.x,w.y)));
 float r=hash(id+floor(seed*9.)),on=step(.62+.2*sin(seed*5.+id.y*.7),r)*uNight;vec3 room=mix(vec3(1.,.72,.4),vec3(.65,.82,1.),step(.8,fract(r*17.)))*(.1+.6*fract(r*31.)*fract(r*53.));on=mix(on,.5*uNight,smoothstep(.6,1.6,max(w.x,w.y)));
 base=mix(base*(.8+.3*texture2D(uNoise,vQ*.06).g),vec3(.02,.03,.04),win);rough=mix(.85,.07,win);metal=mix(0.,.35,win);coat=win*.8;shine=room*on*win*1.25*(.5+.5*f.y);}
else if(kind==8||kind==14){vec2 p=vec2(vW.x,uTravel-vW.z),k=vec2(p.x+p.y,p.y-p.x);vec4 n1=texture2D(uNoise,p/32.),n2=texture2D(uNoise,k/16.+.3),n3=texture2D(uNoise,p/2.),n4=texture2D(uNoise,k/128.+.17);float soft=smoothstep(20.,90.,far);grain=mix(n3.r,.5,soft);
 if(kind==14){vec4 v=texture2D(uNoise,vec2(p.y+vW.y*.6,vW.y*1.7-p.y*.25)/16.),v2=texture2D(uNoise,vec2(p.y-vW.y+vW.x,p.y*.5+vW.y*1.3)/8.);float lay=sin(vW.y*2.1+v.b*7.+v2.g*2.);base*=.5+v.b*.55+v2.g*.3+lay*.09;base=mix(base,base*vec3(.72,.86,.6),smoothstep(.5,.8,v.g)*.6);grain=v2.g*.55+v2.r*.2+v.g*.25+lay*.06;base*=.72+grain*.55;dent=grain*.3;}
 else{float b=n1.g*.45+n2.g*.3+n4.b*.25;base=mix(base,base*vec3(1.3,1.1,.72),smoothstep(.46,.72,n4.b*.6+n2.b*.4)*.75);base=mix(base,base*vec3(.58,.72,.55),smoothstep(.5,.75,n4.g*.5+n1.b*.5)*.7);base*=.5+b*.75+(n2.r-.5)*.35+(grain-.5)*.95;dent=grain*.05+n2.g*.09;
  // gravel and dust where the ground meets the road
  float d=vW.x>0.?vW.x-7.75:-23.85-vW.x,g=smoothstep(2.3,.5,d+(n2.g-.5)*2.4+(n3.g-.5)*.8);vec3 st=vec3(.16,.15,.135)*(.55+n3.r*.9+n3.g*.3);base=mix(base,mix(st,vec3(.16)*b*2.,soft),g*.85);dent+=g*n3.r*.03*(1.-soft);}
 rough=.95;base*=1.-wet*.45;rough=mix(rough,.55,wet*.6);}
else if(kind==9){vec2 p=vec2(uTravel-vW.z,vW.y+vW.x);vec4 a=texture2D(uNoise,p/8.),b=texture2D(uNoise,vec2(p.x/4.,p.y/64.));grain=texture2D(uNoise,p/2.).r;base*=.72+a.g*.3+(grain-.5)*.25-smoothstep(.55,.9,b.g)*.22*smoothstep(0.,1.5,vW.y);dent=grain*.008*smoothstep(25.,8.,far);base*=1.-wet*.42;rough=mix(.88,.42,wet*.8);}
else if(kind==11){vec2 p=vec2(uTravel-vW.z,vW.y+vW.x);vec4 a=texture2D(uNoise,p/4.);base*=.75+a.g*.4;rough=clamp(rough+(a.r-.5)*.3-wet*.15,.08,1.);}
else if(kind==13){vec2 p=vec2(vW.x,uTravel-vW.z);float t=uTime*.03;dent=(texture2D(uNoise,p/32.+t).g+texture2D(uNoise,p.yx/16.-t*1.3).g*.5+texture2D(uNoise,p/8.+t*2.).r*.12)*.35*smoothstep(260.,20.,far);rough=.09;
#if WATER>0
 {vec3 n;float deep=vW.y>-5.?smoothstep(41.,80.,vW.x):.8;vec4 o=swell(p,uTime,max(deep,.12),far,n);sea=n;dent*=.22;float calm1=smoothstep(60.,700.,far);rough=mix(.05,.24,calm1)+uRain*.1;
 float lump=texture2D(uNoise,p/24.+t*.4).g,fine=texture2D(uNoise,p/5.-t).r*.6+texture2D(uNoise,p/2.3+t*1.7).r*.4,foam=smoothstep(.34,.62,o.w+lump*.22)*smoothstep(.42,.62,fine);
 if(vW.y>-5.){float s=vW.x+lump*9.-4.,roll=sin(s*.55+uTime*.75+lump*5.);foam=max(foam,smoothstep(62.,42.,s)*smoothstep(.55,1.,roll)*smoothstep(.36,.56,fine));base=mix(base*vec3(1.3,2.,1.7),base,smoothstep(42.,95.,s));} // lighter over the sand, with lines of foam that run in
#if WATER>1
 glowW=max(0.,o.y*1.6+.1)*pow(max(dot(normalize(vW-cameraPosition),normalize(uSun+vec3(0.,-.3,0.))),0.),3.); // light shines through the crests
#endif
 base=mix(base,vec3(.75,.8,.82),foam*.85);rough=mix(rough,.8,foam);}
#endif
 }
else if(kind==0){float n=texture2D(uNoise,vec2(uTravel-vW.z,vW.y+vW.x)/8.).g;base*=.85+.3*n;base*=1.-wet*.3*(1.-metal);rough=mix(rough,rough*.55,wet);}
#endif
#ifdef K_LEAF
vec4 tl=texture2D(uAtlas,vQ);vec2 tw=fwidth(vQ)*512.;if(tl.a*(1.+.45*max(0.,log2(max(tw.x,tw.y))))<.42)discard;base*=tl.rgb*tl.rgb*1.35;rough=.62;metal=0.;base*=1.-wet*.25;
#endif
#ifdef K_GRASS
base*=mix(.3,1.25,vH);rough=.72;metal=0.;glow=0.;kind=0;base*=1.-wet*.25;
#endif
#if MAT>0&&!defined(K_ROAD)&&!defined(K_LEAF)&&!defined(K_GRASS)&&!defined(K_GLASS)
// no surface is equally rough everywhere: smudges on glass, brushed metal, worn rubber, patches on concrete
if(kind!=13&&kind!=8&&kind!=14&&kind!=12){
#if defined(K_CAR)||defined(K_SHELL)
 vec4 rn=texture2D(uNoise,vO.zy*1.3+vO.x*.7),rm=texture2D(uNoise,vec2(vO.z*.4,vO.y*9.+vO.x*9.));float clean=coat>.01?.35:1.;
#else
 vec4 rn=texture2D(uNoise,vec2(uTravel-vW.z,vW.y+vW.x)/3.),rm=texture2D(uNoise,vec2((uTravel-vW.z)/16.,(vW.y+vW.x)*2.));float clean=1.;
#endif
 rough=clamp(rough+((rn.g-.5)*.28+(rn.b-.5)*.14)*clean*smoothstep(0.,.25,rough+.1)+(rm.r-.5)*.16*metal,.03,1.);if(rough>.75&&metal<.1)base*=.9+.2*rn.g;}
#endif
#ifdef K_SIGN
vec4 tl=texture2D(uAtlas,vQ);base=tl.rgb*tl.rgb;rough=.45;metal=0.;
#endif
#ifdef K_ROAD
float side=step(vW.x,-8.05),X=side>.5?-(vW.x+16.1):vW.x,Zr=uTravel-vW.z;vec2 rp=vec2(vW.x,Zr);vec3 nw=vec3(0.,1.,0.);float pool=0.,film=0.,F=0.;
{vec4 a=texture2D(uAsphalt,rp/4.),b=texture2D(uNoise,rp.yx/64.),c=texture2D(uNoise,rp/vec2(21.,128.));float cell=floor(Zr/64.),fl=hash(vec2(cell,side+3.)),sx=X/15.5+.5;vec4 s=texture2D(uScars,vec2(fl>.5?sx:1.-sx,fract(fl*7.)>.5?Zr/64.:-Zr/64.));s*=.35+.65*smoothstep(.1,.4,hash(vec2(cell,9.))+.15);
 float lane=fract((X+7.)/3.5)-.5,rut=exp(-pow((abs(lane)-.235)*9.,2.)),oil=exp(-pow(lane*8.,2.)),in7=step(abs(X),7.);rut*=in7;oil*=in7;float near=smoothstep(70.,8.,far);
#if Q>0
 vec4 a2=texture2D(uAsphalt,rp.yx/16.);a=mix(a,a2,.35);
#endif
 float tone=.74+b.g*.2+c.b*.16+(a.a-.42)*mix(.2,.62,near);base=vec3(.098,.1,.104)*tone;base*=1.-rut*.14-oil*.17*(.5+b.b);base=mix(base,vec3(.046,.047,.05)*(.7+a.a*.7),s.g*.75);base=mix(base,vec3(.012),s.r*.8);base=mix(base,vec3(.02),s.b*.75);
 rough=.9-rut*.1-s.r*.35-s.g*.05;nw.xz=(a.xy*2.-1.)*vec2(1.,-1.)*.26*near*(1.-s.r*.8);
 // paint on the road: dashes 3 m long every 12 m, a yellow line by the median, a white one at the side
 float fx=fwidth(X)+1e-4,fz=fwidth(Zr)+1e-4,d=abs(fract(X/3.5+.5)-.5)*3.5,line=(1.-smoothstep(.07-fx*.5,.07+fx,d))*step(abs(X),5.2)*min(1.,.14/fx),dz=mod(Zr,12.),dash=smoothstep(0.,fz,dz)*(1.-smoothstep(3.,3.+fz,dz));dash=mix(dash,.25,smoothstep(3.,9.,fz));float edge=(1.-smoothstep(.075-fx*.5,.075+fx,abs(abs(X)-7.)))*min(1.,.15/fx),wear=smoothstep(.16,.5,a.b*.55+b.r*.25+c.g*.5-rut*.2),pt=max(line*dash,edge)*(.35+.65*wear);
 base=mix(base,X<-6.?vec3(.62,.36,.035):vec3(.62,.62,.58),pt*.92);rough=mix(rough,.6,pt);nw.xz*=1.-pt*.5;
 // rain: first a dark film, then water in the low places and the puddles
 float id=mod(floor(Zr/32.),32.);vec4 pd=texture2D(uPool,vec2((id+.5)/32.,.5));vec2 pq=(vec2(X,mod(Zr,32.))-pd.xy)/pd.zw;float w1=(c.g-.5)*.5+(b.r-.5)*.25;pool=clamp(1.5-1.5*length(pq)+w1*1.3,0.,1.)*(1.-side);pool=max(pool,smoothstep(.5,.78,c.b*.55+b.g*.4)*(.35+.6*rut));pool=smoothstep(.22,.72,pool*1.25-(1.-wet)*.85)*step(.01,wet); // the more water, the further the puddles spread
 float damp=clamp(.62+c.g*.55+(b.g-.5)*.5+rut*.2,0.,1.);film=clamp(wet*1.5*damp-a.b*.2*(1.-wet*.6),0.,1.);base*=1.-film*.56-pool*.2;rough=mix(rough,mix(.38,.24,damp),film); // some stretches drain better than others
rough=mix(rough,.05,pool);nw.xz*=1.-film*.72;nw.xz*=1.-pool;
#if RIPPLE>0
 if(uRain>.02&&far<34.&&inT<.5){vec2 k=drop(rp*3.1,uTime*1.5)+drop(rp.yx*2.3+5.,uTime*1.2+.4);
#if RIPPLE>1
 k+=drop(rp*4.7+9.,uTime*1.9+.7);
#endif
 nw.xz+=k*uRain*(.02+pool*.2)*film*smoothstep(26.,7.,far);}
#endif
 kind=-1;}
#endif
diffuseColor.rgb=base;`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rough,.03,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metal;')
          .replace('#include <normal_fragment_maps>', `
#ifdef K_ROAD
normal=toView(normalize(nw));geometryNormal=vec3(0.,0.,1.);
#elif !defined(K_LEAF)
if(sea.y!=0.)normal=toView(vec3(sea.x,sea.y,-sea.z));

#ifdef CABIN
if(slope!=vec2(0.)){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),a=cross(sy,normal),b=cross(normal,sx);float det=dot(sx,a);normal=normalize(abs(det)*normal-sign(det)*(dot(slope,dFdx(vO.xz))*a+dot(slope,dFdy(vO.xz))*b));}
#endif
if(dent!=0.)normal=bumpy(normal,dent,${kind == 'solid' ? '1.' : '.012'});
if(lampN!=vec3(0.)){normal=normalize(normal+(viewMatrix*vec4(lampN,0.)).xyz);roughnessFactor=min(1.,roughnessFactor+length(fwidth(normal))*.6);}
#endif
#ifdef K_LEAF
normal=normalize(mix(normal,toView(vec3(0.,1.,0.)),.45));
#endif
#ifdef K_GRASS
normal=normalize(mix(normal,toView(vec3(0.,1.,0.)),.75));
#endif`)
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=shine;')
          .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
reflectedLight.directDiffuse*=1.-inT;reflectedLight.directSpecular*=1.-inT;
#ifdef CABIN
{float s=outer>.5?1.:cabSun(vL,normalize((uCab*vec4((vec4(geometryNormal,0.)*viewMatrix).xyz,0.)).xyz));reflectedLight.directDiffuse*=s;reflectedLight.directSpecular*=s;}
#endif
#if WATER>1&&defined(K_SOLID)&&NUM_DIR_LIGHTS>0
if(glowW>0.)reflectedLight.directDiffuse+=vec3(.05,.3,.26)*glowW*directionalLights[0].color*.5*(1.-inT);
#endif
#if GLOW>0&&(defined(K_LEAF)||defined(K_GRASS))&&NUM_DIR_LIGHTS>0
// light that comes through: from behind the leaf, yellower than what it reflects, strongest when you look towards the sun
{vec3 L=directionalLights[0].direction,thru=material.diffuseColor*directionalLights[0].color*(1.-inT);float back=max(0.,-dot(normal,L))*.34;
#if GLOW>1
float see=pow(max(dot(geometry.viewDir,-normalize(L+normal*.35)),0.),3.),open=1.;
#if GLOW>2&&NUM_DIR_LIGHT_SHADOWS>0&&defined(USE_SHADOWMAP)
open=.35+.65*(receiveShadow?getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]):1.);
#endif
back=(back+see*.95+.06)*open;
#endif
reflectedLight.directDiffuse+=thru*back*vec3(1.05,1.15,.35);}
#endif
{float road2=vW.x<-8.05?1.:0.,x1=road2>.5?-(vW.x+16.1):vW.x;
if(uLamp.x>.01&&inT<.9){float S=uTravel-vW.z,c0=floor(S/STREET)*STREET+STREET*.5;
#if LAMPS>0
 float c1=S>c0?c0+STREET:c0-STREET;for(int i=0;i<LAMPS;i++){float cz=i==0?c0:c1;for(int j=0;j<2;j++){if(j==1&&road2>.5)break;vec3 L=vec3((j==0?-4.7:5.9)-x1,uLamp.y-vW.y,S-cz);if(L.y<.1)continue;if(road2>.5)L.x=-L.x;float d2=dot(L,L),d1=sqrt(d2),c=L.y/d1;directLight.direction=toView(L);directLight.color=uLampCol*(uLamp.x*92.*c*c*smoothstep(.2,.5,c)/(d2+4.))
#ifdef CABIN
*(outer>.5?1.:gate(vL,(uCab*vec4(L,0.)).xyz))
#endif
;directLight.visible=true;RE_Direct(directLight,geometry,material,reflectedLight);}}
#else
 vec2 L=vec2(max(0.,abs(x1)-4.),S-c0);float up=max(0.,dot(normal,toView(vec3(0.,1.,0.))))*.7+.3;reflectedLight.directDiffuse+=material.diffuseColor*uLampCol*uLamp.x*up*1.25/(1.+dot(L,L)*.011)*step(vW.y,uLamp.y);
#endif
}
if(inT>.01){float S=mod(uTravel-vW.z,8.)-4.;float up=dot(normal,toView(vec3(0.,1.,0.)));reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.83,.6)*inT*(.75+.45*up)*(.8+.4*exp(-S*S*.3));
#if LAMPS>0
 for(int j=0;j<2;j++){vec3 L=vec3((j==0?-3.5:3.5)-x1,6.2-vW.y,S);if(road2>.5)L.x=-L.x;directLight.direction=toView(L);directLight.color=vec3(1.,.83,.6)*inT*5./(dot(L,L)+6.);RE_Direct(directLight,geometry,material,reflectedLight);}
#endif
}
#ifndef K_CAR
if(uHead.x>.001){float E=beam(vW);vec3 L=toView(uHeadPos-vW);reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.95,.85)*E*(.3+.7*max(0.,dot(normal,L)));if(kind==10)totalEmissiveRadiance+=base*E*1.6;
#ifdef K_SIGN
totalEmissiveRadiance+=base*(E*1.2+uLamp.x*.5+uNight*.12);
#endif
}
#endif
if(uFire.w>.001){vec3 L=uFire.xyz-vW;L.x+=clamp((vW.x-uFire.x)*1.8,-uFireX,uFireX);float d2=dot(L,L);if(d2<260.){directLight.direction=toView(L);directLight.color=uFireCol*(uFire.w*(1.-d2/260.)/(d2+.35)*(1.-smoothstep(.2,.55,vW.y-uFire.y)*smoothstep(9.,3.,d2)));RE_Direct(directLight,geometry,material,reflectedLight);}}
if(uFlash>.001)reflectedLight.directDiffuse+=material.diffuseColor*uFlash*vec3(.7,.8,1.)*(1.-inT);}`)
          .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#ifdef USE_ENVMAP
{float k=mix(1.,.05,inT);radiance*=k;iblIrradiance*=k;
#ifdef CABIN
if(outer<.5){vec3 rl=(uCab*vec4((vec4(reflect(-geometry.viewDir,normal),0.)*viewMatrix).xyz,0.)).xyz,nl=(uCab*vec4((vec4(normal,0.)*viewMatrix).xyz,0.)).xyz;float g=gate(vL,rl);radiance*=mix(.07,1.,g);iblIrradiance*=uRoof.w>0.?2.1+1.2*gate(vL,nl+vec3(0.,.15,-.5)):1.;
 iblIrradiance+=uAmb*(.35+.65*smoothstep(.9,.2,vL.y))*3.14;
 if(uDash.w>.001){vec3 L=uDash.xyz-vL;float d2=dot(L,L);iblIrradiance+=uDashCol*uDash.w*(.25+.75*max(0.,dot(nl,L)/sqrt(d2)))/(d2*14.+.35);}}
#endif
radiance+=inT*vec3(.34,.27,.18)*smoothstep(-.2,.8,(vec4(reflect(-geometry.viewDir,normal),0.)*viewMatrix).y);
#ifdef K_ROAD
iblIrradiance*=.9;
#endif
}
#endif`)
          .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if defined(USE_ENVMAP)&&!defined(K_ROAD)&&!defined(K_LEAF)&&!defined(K_GRASS)
if(coat>.01){vec3 cn=lampN==vec3(0.)?normal:geometryNormal;float f=(.095+.905*pow(1.-saturate(dot(cn,geometry.viewDir)),5.))*coat;vec3 r=getLightProbeIndirectRadiance(geometry.viewDir,cn,.04,maxMipLevel)*mix(1.,.05,inT);
vec3 rd=(vec4(reflect(-geometry.viewDir,cn),0.)*viewMatrix).xyz;
#ifdef CABIN
if(outer<.5)r*=mix(.06,1.,gate(vL,(uCab*vec4(rd,0.)).xyz));else
#endif
#if Q>0
{
 // what really stands around the car, or else trees, walls and a road made up for it; the sun leaves a hard sparkle in the clear coat
#ifdef CUBE
 if(uCubeOn>.5)r=textureCubeLodEXT(uCube,rd,.3+4.*smoothstep(.1,.9,roughnessFactor)).rgb;else
#endif
 {float sx=sign(rd.x)*12.5,t=(sx-vW.x)/(rd.x+sign(rd.x)*.001);vec3 h=vW+rd*t;vec4 a=texture2D(uNoise,vec2((uTravel-h.z)/70.,.31+.2*step(0.,rd.x)));float top=1.+a.g*a.g*15.,m=smoothstep(top+1.2,top-1.2,h.y)*smoothstep(260.,60.,t)*(1.-inT);r=mix(r,uSky2*(.1+.12*a.r)+uLampCol*uLamp.x*.05,m*.8);r=mix(r,vec3(.05,.052,.055)*(uSky1*1.6+.1)+uLampCol*uLamp.x*.03,smoothstep(.0,-.12,rd.y)*.75*(1.-inT));}
 // the lamps of the cars nearby
 for(int i=0;i<4;i++)if(uLit[i].w!=0.){vec3 L=uLit[i].xyz-vW;float d2=dot(L,L),k=pow(max(dot(rd,L)/sqrt(d2),0.),500.)*min(1.,90./d2);r+=(uLit[i].w>0.?vec3(1.,.95,.85):vec3(1.,.05,.03))*abs(uLit[i].w)*k*16.;}
#if NUM_DIR_LIGHTS>0
 r+=directionalLights[0].color*pow(max(dot(rd,uSun),0.),1400.)*14.*(1.-inT);
#endif
}
#elif defined(CABIN)
{}
#endif
#if LAMPS>0
 // street lights and tunnel lights glide over the body
#ifdef CUBE
 if(uCubeOn<.5)
#endif
 if(rd.y>.05){if(uLamp.x>.01){vec3 h=vW+rd*((uLamp.y-vW.y)/rd.y);vec2 q=vec2(min(abs(h.x+4.7),abs(h.x-5.9)),abs(mod(uTravel-h.z,STREET)-STREET*.5));r+=uLampCol*uLamp.x*6.*smoothstep(1.5,.2,length(q*vec2(1.,.7)))*(1.-inT);}
 if(inT>.01){vec3 h=vW+rd*((6.3-vW.y)/rd.y);vec2 q=vec2(abs(abs(h.x)-3.5),abs(mod(uTravel-h.z,8.)-4.));r+=vec3(1.,.83,.6)*inT*5.*smoothstep(.5,.15,q.x)*smoothstep(2.,1.5,q.y);}}
#endif
reflectedLight.indirectSpecular=reflectedLight.indirectSpecular*(1.-min(1.,f))+r*f;}
#endif
#ifdef K_ROAD
{float f=pow(1.-saturate(dot(toView(vec3(0.,1.,0.)),geometry.viewDir)),5.);F=(.02+.98*f);
#ifdef MIRROR
// standing water shows a clear picture. A thin film on rough stone draws every light out into a long streak: sharp from side to side, long towards the eye
if(uMirrorOn>.01&&film>.01){vec2 s=gl_FragCoord.xy/uRes;s.x=1.-s.x;vec2 w=nw.xz*vec2(-.05,.09);float grit=mix(1.,.55+.9*texture2D(uAsphalt,rp/4.).b,smoothstep(60.,8.,far)*(.35+.65*uNight));
vec3 clear=texture2D(uMirror,s+w*.8,.4).rgb,line=texture2D(uStreak,s+vec2(w.x*.55,w.y)).rgb*grit,m=mix(line,clear,pool*.85);float k=mix(clamp(.03+.14*uNight+mix(.95,1.3,uNight)*f,0.,.85),clamp(.06+.1*uNight+1.1*f,0.,.95),pool);
reflectedLight.directSpecular*=1.-uMirrorOn*film*.6;reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,min(m,vec3(9.))*k,uMirrorOn*max(smoothstep(0.,.55,film)*.95,pool));}
#endif
}
#endif`)
          .replace('#include <tonemapping_fragment>', `
#ifdef CABIN
if(outer<.5)gl_FragColor.rgb+=sheen*(iblIrradiance*RECIPROCAL_PI+reflectedLight.directDiffuse*.5)*base;
if(kind==13)gl_FragColor.rgb=mirrorAt(vL);else
#endif
gl_FragColor.rgb=SHOW(gl_FragColor.rgb,vB);
// how much of our speed a thing has in the eye of the camera (motion blur): the player none, traffic some
#if defined(BLUR)&&(defined(K_CAR)||defined(K_SHELL))&&!defined(K_PANE)
#if defined(NEARER)||defined(FARTHER)
gl_FragColor.a=.35;
#else
gl_FragColor.a=0.;
#endif
#endif
#if defined(K_PANE)&&defined(CABIN)
gl_FragColor=paneAt(vL,vO,gl_FragColor.rgb,dot(reflectedLight.indirectSpecular+reflectedLight.directSpecular,vec3(.25)),pow(1.-saturate(dot(normal,geometry.viewDir)),5.));
#elif defined(K_PANE)
gl_FragColor.a=clamp(vP.z+pow(1.-saturate(dot(normal,geometry.viewDir)),5.)*.5+dot(reflectedLight.indirectSpecular+reflectedLight.directSpecular,vec3(.25)),0.,1.);
#endif
#ifdef K_GLASS
float fg=pow(1.-saturate(dot(normal,geometry.viewDir)),5.);gl_FragColor.a=clamp(.42+fg*.5+dot(reflectedLight.indirectSpecular+reflectedLight.directSpecular,vec3(.25)),0.,1.);
#endif`).replace('#include <encodings_fragment>', '');
      }; return m;
    }
    const raw = (vertexShader, fragmentShader, set = {}, own = {}) => keep(new T.ShaderMaterial({ vertexShader: LEVEL + vertexShader, fragmentShader: LEVEL + INLINE + COMMON + fragmentShader, uniforms: { ...U, ...own }, toneMapped: false, fog: false, ...set })), add = (g, m, order = 0) => { const q = new T.Mesh(keep(g), m); q.frustumCulled = false; q.renderOrder = order; scene.add(q); return q; };

    /* ---------- sky ---------- */
    const skyMat = raw('varying vec3 vW,vB,vD;void main(){vD=position;vW=vB=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}', `varying vec3 vD;void main(){vec3 d=normalize(vD);vec3 c=skyAt(d);float up=max(d.y,0.);
if(uNight>.5&&up>.02){vec2 p=d.xz/(d.y+.25)*90.;float s=step(.9965,hash(floor(p)))*smoothstep(.35,.1,length(fract(p)-.5));c+=s*vec3(.8,.9,1.)*(1.-uCloud)*up*1.6;}
float disc=dot(d,uSun);c+=uGlow*smoothstep(.99955,.9998,disc)*(uNight>.5?5.:26.)*(1.-min(1.,uCloud*1.15));
if(up>.005){vec2 p=d.xz/(d.y+.11);p+=uTime*.004;float n=texture2D(uNoise,p*.11).b*.62+texture2D(uNoise,p*.37+.2).g*.3+texture2D(uNoise,p*1.3).g*.12,e=mix(.66,.3,uCloud),m=smoothstep(e,e+.26,n)*smoothstep(.005,.12,up);float k=texture2D(uNoise,p*.11+uSun.xz*.03).b;vec3 lit=mix(uSky2,uGlow,.45)*(1.25-k*.5)*(1.-uCloud*.35)+uGlow*pow(max(disc,0.),8.)*.6*(1.-uCloud),dark=uSky1*(.62-.2*uCloud);
#if SKY>2
vec2 sd=normalize(uSun.xz+1e-4)*.5;float th=texture2D(uNoise,(p+sd)*.11).b*.62+texture2D(uNoise,(p+sd)*.37+.2).g*.3,lt=exp(-max(0.,th-e+.12)*4.);lit*=.55+.75*lt;lit+=uGlow*lt*pow(max(disc,0.),24.)*(1.-m)*2.*(1.-uCloud);// clouds shade each other, and their edges shine near the sun
#endif
c=mix(c,mix(lit,dark,smoothstep(e+.05,e+.5,n)*.8+uCloud*.25),m*mix(.75,1.,uCloud));}
c+=uFlash*vec3(.35,.4,.55)*(.4+up);c=mix(c,skyAt(normalize(vec3(d.x,.02,d.z))),exp(-up*mix(30.,2.2,uFog.z)));c+=uLampCol*uLamp.x*(.05*exp(-up*9.)+.36*uFog.z*uFog.z*exp(-up*4.));gl_FragColor=vec4(
#ifdef INLINE
grade(c)
#else
c
#endif
,1.);}`, { side: T.BackSide, depthWrite: false }), dome = add(new T.SphereGeometry(1, 32, 20), skyMat, -10);
    // the same sky, baked for reflections on paint, glass and water. Made again when the weather has changed enough.
    const envScene = new T.Scene(), envSky = new T.Mesh(dome.geometry, raw('varying vec3 vW,vB,vD;void main(){vD=position;vW=vB=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', `varying vec3 vD;void main(){vec3 d=normalize(vD),c=skyAt(d);if(d.y<0.)c=mix(c*.5,mix(uSky2*.22,vec3(.05),.5),smoothstep(0.,-.18,d.y));else{float n=texture2D(uNoise,d.xz/(d.y+.11)*.11).b;c=mix(c,mix(uSky2,uGlow,.3)*1.1,smoothstep(mix(.66,.3,uCloud),.9,n)*.7*smoothstep(0.,.2,d.y));}gl_FragColor=vec4(c,1.);
#include <encodings_fragment>
}`, { side: T.BackSide })); envSky.scale.setScalar(50); envScene.add(envSky); let env = null, baked = [-9, 0], eased = 0;
    const bake = now => { if (env && (abs(sky.cloud - baked[0]) < .12 || now - baked[1] < 2.5)) return; baked = [sky.cloud, now]; const p = new T.PMREMGenerator(R), t = p.fromScene(envScene, .02); p.dispose(); env?.dispose(); env = t; scene.environment = t.texture; };

    /* ---------- sun and its shadow ---------- */
    const sun = new T.DirectionalLight('#ffffff', 1), shade = lv.shadow && place.lit > 1; sun.layers.enableAll(); scene.add(sun, sun.target); R.shadowMap.enabled = !!shade; R.shadowMap.type = lv.q > 1 ? T.PCFSoftShadowMap : T.PCFShadowMap; R.shadowMap.autoUpdate = false;
    if (shade) { sun.castShadow = true; sun.shadow.mapSize.set(lv.shadow, lv.shadow); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 40, bottom: -40, near: 10, far: 190 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; }

    /* ---------- road ---------- */
    const strip = () => { const s = Shape(), at = i => i < 5 ? [-230, -150, -95, -65, -45][i] : i < 17 ? -30 + (i - 5) * 5 : 30 + (i - 17) ** 1.55 * 7.2; s.paint('#808080', .9); for (const [a, b] of [[-7.8, 7.8], [-23.9, -8.3]]) s.grid(43, 2, (q, v, i) => [lerp(a, b, v), 0, at(i)], { dir: [0, 1, 0] }); return s.geometry(); }, roadMat = lit('road'); if (lv.mirror) roadMat.defines.MIRROR = ''; const road = add(strip(), roadMat, -5); road.receiveShadow = true; road.layers.enable(5);

    /* ---------- soft shapes on the ground: contact shadows, pools of light, their reflection on a wet road ---------- */
    const quads = (n, sizes, geo) => { const g = new T.InstancedBufferGeometry(); geo = geo || new T.PlaneGeometry(1, 1); g.index = geo.index; g.attributes.position = geo.attributes.position; const a = {}; for (const k in sizes) { a[k] = new T.InstancedBufferAttribute(new Float32Array(n * sizes[k]), sizes[k]).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a[k]); } g.instanceCount = 0; return { g, a, n, i: 0 }; };
    const list = (n, sizes, mat, order) => { const q = quads(n, sizes), names = Object.keys(sizes), m = add(q.g, mat, order); m.visible = false; return { m, clear() { q.i = 0; }, put(...v) { if (q.i >= n) return; let k = 0; for (const s of names) { const l = sizes[s], a = q.a[s].array; for (let j = 0; j < l; j++) a[q.i * l + j] = v[k++]; } q.i++; }, send() { q.g.instanceCount = q.i; m.visible = q.i > 0; for (const s of names) { q.a[s].updateRange.count = q.i * sizes[s]; q.a[s].needsUpdate = true; } } }; };
    const over = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation };
    // at: x, z, half width, half length. look: colour and darkness. soft: how soft the edge is, 9 a round pool, 10 the streak of a lamp on a wet road
    const decal = list(460, { iAt: 4, iLook: 4, iSoft: 1 }, raw(`${VERT}attribute vec4 iAt,iLook;attribute float iSoft;varying vec2 vQ;varying vec4 vL;varying float vS;void main(){vQ=position.xy*2.;vL=iLook;vS=iSoft;vW=vec3(iAt.x+vQ.x*iAt.z,.012,iAt.y-vQ.y*iAt.w);vB=bend(vW);gl_Position=projectionMatrix*viewMatrix*vec4(vB,1.);gl_Position.z-=.0006*gl_Position.w;}`, 'varying vec2 vQ;varying vec4 vL;varying float vS;void main(){vec2 a=abs(vQ);float k=vS>9.5?exp(-vQ.x*vQ.x*5.)*(1.-a.x)*pow(1.-a.y,1.5)*(.7+.6*texture2D(uNoise,vec2(vW.x*.5,(uTravel-vW.z)*.11)).r):vS>8.?pow(max(0.,1.-dot(vQ,vQ)),2.):smoothstep(1.,1.-vS,a.x)*smoothstep(1.,1.-vS*.7,a.y);if(k<.003)discard;float f=exp(-length(vB-cameraPosition)*uFog.x);vec3 c=vL.rgb*k*f;gl_FragColor=vec4(\n#ifdef INLINE\nc*.6\n#else\nc\n#endif\n,vL.a*k*f);}', over), 1);
    /* ---------- lamps seen directly: a soft glow that grows in fog. A size below 0 has no bright middle: many of them side by side make the glow of a long lamp ---------- */
    const flare = list(560, { iAt: 4, iCol: 3 }, raw(`${VERT}attribute vec4 iAt;attribute vec3 iCol;varying vec2 vQ;varying vec3 vC;varying float vSoft;uniform vec4 uFog;uniform float uGain;void main(){vSoft=step(iAt.w,0.);vQ=position.xy*2.;vC=iCol*uGain*(1.-smoothstep(uFog.w*.8,uFog.w,-iAt.z));vW=iAt.xyz;vB=bend(vW);vec4 p=viewMatrix*vec4(vB,1.);float s=abs(iAt.w)*(1.+uFog.z*1.6);s=max(s,-p.z*(uGain>1.5?.0062:.0032));p.xy+=vQ*s;gl_Position=projectionMatrix*p;p.z=min(p.z+min(1.3,s*1.6+.2),-.4);vec4 n=projectionMatrix*p;gl_Position.z=n.z/n.w*gl_Position.w;}`, 'varying vec2 vQ;varying vec3 vC;varying float vSoft;void main(){float d=length(vQ);if(d>1.)discard;float k=vSoft>.5?exp(-d*d*4.5)*(1.-d*d):pow(1.-d,3.)*.5+exp(-d*d*60.)*1.6;float f=exp(-length(vB-cameraPosition)*uFog.x*.55);vec3 c=vC*k*f;gl_FragColor=vec4(\n#ifdef INLINE\nmin(c,vec3(1.))*.7\n#else\nc\n#endif\n,0.);}', over), 6);

    /* ---------- fire from the exhaust ---------- */
    /* kind 1: what shoots out of a pipe in a backfire, 2: the steady jet of the nitro; 0 and 3: the same two seen from behind, along the pipe, where the long shape would shrink to a line.
       at: place and length, col: the vehicle's own color, form: half width, seed, strength, kind, dir: the way the pipe points and the age from 0 to 1 */
    const flame = list(72, { iAt: 4, iCol: 3, iForm: 4, iDir: 4 }, raw(`${VERT}attribute vec4 iAt,iForm,iDir;attribute vec3 iCol;varying vec2 vQ;varying vec3 vC;varying vec4 vF;varying float vU;uniform float uGain;
void main(){vQ=position.xy*2.;vC=iCol;vF=iForm;vU=iDir.w;vW=iAt.xyz;vec4 a=viewMatrix*vec4(bend(vW),1.);float k=iForm.w;
if(k>.5&&k<2.5){vec4 b=viewMatrix*vec4(bend(vW+iDir.xyz*iAt.w),1.);vec2 d=b.xy-a.xy;float seen=clamp(length(d)/iAt.w*2.2,0.,1.);d=length(d)<.002?vec2(0.,-1.):normalize(d);vF.z*=seen;a=mix(a,b,vQ.y*.5+.5);a.xy+=vec2(d.y,-d.x)*vQ.x*iForm.x;}
else{a.xy+=vQ*iForm.x;vF.z*=smoothstep(.45,.95,abs(dot(normalize((viewMatrix*vec4(iDir.xyz,0.)).xyz),normalize(a.xyz))));}vB=vW;gl_Position=projectionMatrix*a;a.z=min(a.z+.3,-.4);vec4 n=projectionMatrix*a;gl_Position.z=n.z/n.w*gl_Position.w;}`,`varying vec2 vQ;varying vec3 vC;varying vec4 vF;varying float vU;uniform float uGain;
// from dark red over orange to pale yellow, as hot gas glows
vec3 fire(float h){return vec3(2.6,.34,.02)*smoothstep(0.,.35,h)+vec3(.5,1.15,.06)*smoothstep(.25,.8,h)+vec3(.2,.9,.9)*smoothstep(.7,1.25,h);}
void main(){float s=vF.y,u=vU,f,core;vec3 c;
if(vF.w>.5&&vF.w<2.5){float y=clamp(vQ.y*.5+.5,0.,1.),x=vQ.x; // at the edge of the picture y can lie just outside, and a root of that is no number
 if(vF.w<1.5){
  float n=texture2D(uNoise,vec2(x*.16+s,y*.34-u*.5-s)).g,n2=texture2D(uNoise,vec2(x*.5-s,y*.95-u*1.1+s)).r,n3=.5;
#if FLAME>1
  n3=texture2D(uNoise,vec2(x*1.3+s*2.,y*2.3-u*2.)).g;
#endif
  float X=x+(n-.5)*1.5*y+(n2-.5)*.8*y+(n3-.5)*.35*(.2+y),w=mix(.2,.95,pow(y,.65))*sqrt(max(0.,1.-y)),tip=smoothstep(1.02,.45,y+(n2-.35)*.75+(n3-.5)*.5+u*.25);
  f=(1.-smoothstep(w*.15,w,abs(X)))*tip*smoothstep(u*1.5-.75,u*1.5-.35,y+(n-.5)*.4); // late in its life it lets go of the pipe
  f*=(.5+n2*.6+(n3-.5)*.8)*smoothstep(-.01,.07,y-x*x*.5);f=min(f,.82);core=(1.-smoothstep(0.,.2+y*.12,abs(x+(n-.5)*.5*y)))*(1.-smoothstep(.05,.5,y+u*.5))*(1.-u);
 }else{
  float n=texture2D(uNoise,vec2(x*.2+s,y*.5-uTime*3.1)).g,w=.62*pow(max(0.,1.-y),.7)*(.3+.7*smoothstep(0.,.12,y))+.02;f=(1.-smoothstep(0.,w,abs(x+(n-.5)*.35*y)))*pow(1.-y,.8)*(.6+n*.7);
  float knot=pow(.5+.5*cos(y*27.),3.)*exp(-y*3.4);core=(1.-smoothstep(0.,.1+.12*knot,abs(x)))*(knot*1.3+.35*exp(-y*5.)); // the bright knots of a fast jet
 }
}else{float r=length(vQ);if(r>1.)discard;
 if(vF.w<.5){vec2 q=vQ/(.35+r);float n=texture2D(uNoise,q*.22+s).g,n2=texture2D(uNoise,vQ*.34-s-u*.2).r;float e=r/(.34+.95*n*(.5+u*.6));f=smoothstep(1.,.25,e+(n2-.5)*.7)*smoothstep(u*.95-.6,u*.95-.1,r+n2*.35)*(.5+n2*.9);core=smoothstep(.26,.0,r)*(1.-u)*(1.-u);
 }else{float n=texture2D(uNoise,vec2(r*.3-uTime*2.,s+abs(vQ.x)*.1)).g;f=pow(max(0.,1.-r*(1.1-.25*n)),2.6);core=smoothstep(.24,.03,r);}
}
if(vF.w>1.5)c=vC*f+vec3(1.3,1.9,3.2)*core;
else c=mix(fire(f)*min(1.,f*2.),vC*f*.8,.38*smoothstep(.25,.8,f))+vec3(.55,1.2,3.3)*core; // the vehicle's color only in the hot middle, the ragged edge always burns orange
c*=vF.z*min(uGain,2.2);gl_FragColor=vec4(
#ifdef INLINE
vec3(1.)-exp(-c*.8)
#else
c
#endif
,0.);}`,over),6);

    /* ---------- spray, smoke, sparks: born here, moved by the graphics card ---------- */
    const P = quads(lv.puffs, { iPos: 4, iVel: 4, iLook: 4 }), puffMesh = add(P.g, raw(`${VERT}attribute vec4 iPos,iVel,iLook;uniform float uTime,uTravel,uGo,uWind;varying vec2 vQ;varying vec4 vL;varying vec3 vLit;varying float vK;uniform vec4 uFire,uLit[4];uniform vec3 uFireCol;void main(){float t=uTime-iPos.w,k=t/iVel.w;vQ=position.xy*2.;vK=k;vL=iLook;float spark=step(iLook.w,-.5);vec3 p=iPos.xyz;p.z+=uGo;p.x+=spark>.5?0.:uWind*.22*t*min(1.,t*.6);float drag=spark>.5?t:(1.-exp(-t*1.8))/1.8;p+=iVel.xyz*drag;p.y+=(spark>.5?-4.9:.25)*t*t;p.y=max(p.y,.02);vW=p;vB=bend(p);vLit=vec3(0.);for(int i=0;i<4;i++){vec3 L=uLit[i].xyz-p;vLit+=(uLit[i].w>0.?vec3(1.,.95,.85):vec3(1.,.05,.03))*abs(uLit[i].w)*1.4/(dot(L,L)+2.5);}vec3 L0=uFire.xyz-p;vLit+=uFireCol*uFire.w*.5/(dot(L0,L0)+.6);vec4 v=viewMatrix*vec4(vB,1.);if(k<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}float s=mod(abs(iLook.w),10.);if(spark>.5){vec3 d=(viewMatrix*vec4(iVel.xyz+vec3(0.,-9.8*t,0.),0.)).xyz;vec2 a=normalize(d.xy+1e-4);v.xy+=a*vQ.y*(.04+length(d.xy)*.012)+vec2(-a.y,a.x)*vQ.x*.012;}else v.xy+=vQ*s*(.4+k*2.3)*vec2(1.,.72);gl_Position=projectionMatrix*v;if(spark<.5){v.z=min(v.z+min(1.1,s*(.4+k*2.3)),-.4);vec4 n=projectionMatrix*v;gl_Position.z=n.z/n.w*gl_Position.w;}}`, `varying vec2 vQ;varying vec4 vL;varying vec3 vLit;varying float vK;void main(){if(vL.w<-.5){vec3 c=vL.rgb*(1.-vK)*6.;gl_FragColor=vec4(\n#ifdef INLINE\nmin(c,vec3(1.))\n#else\nc\n#endif\n,0.);return;}float d=dot(vQ,vQ);if(d>1.)discard;float n=texture2D(uNoise,vQ*.16+vL.xy*3.+vL.w*7.+vec2(0.,vK*.22)).g,n2=texture2D(uNoise,vQ*.5+vL.w*13.-vec2(0.,vK*.4)).r,thick=(1.-d)*(.25+n*1.2+n2*.35),a=smoothstep(.16,1.15,thick)*smoothstep(0.,.1,vK)*(1.-vK)*(1.-vK*.5)*smoothstep(0.,.4,1.-d)*(vL.w>9.?.4:1.);vec3 sunny=vec3(0.);
#if SMOKE>1
// thicker towards the sun means more shade here: gives the cloud a bright and a dark side
{vec2 L=normalize((viewMatrix*vec4(uSun,0.)).xy+1e-4);float shade=0.;
#if SMOKE>2
for(int i=1;i<4;i++){vec2 q=vQ+L*float(i)*.26;shade+=max(0.,1.-dot(q,q))*(.25+1.2*texture2D(uNoise,q*.16+vL.xy*3.+vL.w*7.+vec2(0.,vK*.22)).g)*.5;}
#else
{vec2 q=vQ+L*.45;shade=max(0.,1.-dot(q,q))*(.25+1.2*texture2D(uNoise,q*.16+vL.xy*3.+vL.w*7.+vec2(0.,vK*.22)).g)*1.3;}
#endif
float mu=max(dot(normalize(vB-cameraPosition),uSun),0.);sunny=uGlow*(1.-uCloud*.95)*(1.-uNight*.7)*exp(-shade*1.5)*(.35+1.1*pow(mu,6.))*(1.-under(vW));}
#endif
vec3 c=vL.rgb*(sunny+skyAt(vec3(0.,.08,0.))*.95+uLampCol*uLamp.x*.3+under(vW)*.35+beam0(vW)+vLit);a=min(a*.3,1.);gl_FragColor=vec4(SHOW(c,vB)*a,a);}`.replace('void main', 'float beam0(vec3 w){vec3 v=w-uHeadPos;return uHead.x*step(0.,-v.z)*exp(-v.x*v.x*.2)*.25/(1.+v.z*v.z*.01);}void main'), over, { uGo: u(0) }), 5); P.g.instanceCount = lv.puffs; for (let i = 0; i < lv.puffs; i++) P.a.iPos.array[i * 4 + 3] = -99; let born = 0, base0 = 0, lo = 1e9, hi = -1;
    // x, y, z (ahead), speed (vx, vy, v ahead in the world), life, colour, size; size -1 is a spark, 10 more than the real size a thin haze
    const puff = (x, y, z, vx, vy, vz, life, c, size) => { const i = born = (born + 1) % lv.puffs, a = P.a; a.iPos.array.set([x, y, -(travelNow - base0 + z), U.uTime.value], i * 4); a.iVel.array.set([vx, vy, -vz, life], i * 4); a.iLook.array.set([...c, size], i * 4); lo = min(lo, i); hi = max(hi, i); };

    /* ---------- rain: streaks in a box around the camera. Their direction is the speed of the drops as the camera sees it ---------- */
    const drops = quads(lv.rain, { iSeed: 4 }); for (let i = 0; i < lv.rain * 4; i++) drops.a.iSeed.array[i] = Math.random(); drops.g.instanceCount = lv.rain;
    const rainMat = raw(`${VERT}attribute vec4 iSeed;uniform float uTime,uTravel,uRain;uniform vec3 uFall,uDrift;uniform vec2 uTun;varying float vA;varying vec2 vQ;void main(){vQ=position.xy*2.;vA=0.;vec3 box=vec3(26.,13.,44.);float big=iSeed.w;if(iSeed.y>uRain*1.02){gl_Position=vec4(2.,2.,2.,1.);return;}
bool hit=fract(iSeed.w*37.)<.16;vec3 c=cameraPosition;if(hit){float T=uTime*2.6+iSeed.x*9.,n=floor(T),k=fract(T);vec2 h=fract(sin(vec2(n*12.9+iSeed.z*78.,n*39.3+iSeed.x*53.))*43758.5);vec3 p=vec3(mix(-8.,8.,h.x),.02,-mix(-5.,26.,h.y)+k*uDrift.z*.385);vec4 v=viewMatrix*vec4(p,1.);v.xy+=vec2(vQ.x*(.015+k*.06),(vQ.y+1.)*.022*sin(k*3.14));vA=(1.-k)*(1.-k)*.2*smoothstep(-26.,-8.,p.z);vW=vB=p;gl_Position=projectionMatrix*v;return;}
float sp=.75+.5*big;vec3 seed=vec3(iSeed.x,fract(iSeed.y*71.3),iSeed.z),o=mod(seed*box+vec3(uDrift.xy*sp-c.xy,mod(uTravel,44.)),box);vec3 w=vec3(c.x+o.x-13.,c.y+o.y-5.5,c.z+4.-44.+o.z);if(w.y<0.||(uTun.x>uTun.y&&w.z<uTun.x&&w.z>uTun.y)){gl_Position=vec4(2.,2.,2.,1.);return;}
vec3 dir=vec3(uFall.x,uFall.y*sp,min(uFall.z,9.+uFall.z*.25))*.026;vec4 a=viewMatrix*vec4(w,1.),b=viewMatrix*vec4(w-dir,1.);if(a.z>-.35||b.z>-.35){gl_Position=vec4(2.,2.,2.,1.);return;}vec2 s=normalize(a.xy/-a.z-b.xy/-b.z+1e-5);float d=-a.z,wd=max(.0035+.003*big,d*.0012);vec4 q=vQ.y>0.?a:b;q.xy+=vec2(-s.y,s.x)*vQ.x*wd;vA=(Q>0?1.:2.2)*(.1+.3*big*big)*min(1.,.0075/wd*1.8)*smoothstep(40.,26.,d)*smoothstep(.35,1.6,d);vW=vB=w;gl_Position=projectionMatrix*q;}`, 'varying float vA;varying vec2 vQ;void main(){float e=(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y*.7);vec3 v=vW-uHeadPos;float h=uHead.x*step(0.,-v.z)*exp(-v.x*v.x*.06)*.9/(1.+v.z*v.z*.006);float S=mod(uTravel-vW.z,STREET)-STREET*.5;vec3 c=skyAt(vec3(0.,.1,0.))*1.15+.03+uLampCol*uLamp.x*.5*exp(-S*S*.012)+h*.6;float a=vA*e;gl_FragColor=vec4(\n#ifdef INLINE\ngrade(c)*a\n#else\nc*a*1.25\n#endif\n,a*.3);}', { ...over, side: T.DoubleSide }, { uFall: u(new V3(0, -9, 0)), uDrift: u(new V3()) }), rain = add(drops.g, rainMat, 7); rain.visible = false; const drift = new V3();

    /* ---------- cones of light under the lamps and in front of the player, only in fog or rain ---------- */
    let cones = null, beams = null; if (lv.air) {
      const c = new T.CylinderGeometry(.25, 1, 1, 20, 6, true); c.translate(0, -.5, 0); const fr = 'varying vec3 vN,vE;varying float vY;uniform float uPower;void main(){float e=abs(dot(normalize(vN),normalize(vE)));float k=pow(e,2.2)*(1.-vY)*(1.-vY)*uPower*exp(-length(vB-cameraPosition)*uFog.x*.6);gl_FragColor=vec4((WARM)*k,0.);}';
      if (place.lamp) { const g = quads(14, { iAt: 2 }, c); g.g.attributes.normal = c.attributes.normal; for (let i = 0; i < 14; i++) g.a.iAt.array.set([i % 2 ? 5.9 : -4.7, (i >> 1) * LAMP], i * 2); g.g.instanceCount = 14; cones = add(g.g, raw(`${VERT}attribute vec2 iAt;uniform float uTravel;varying vec3 vN,vE;varying float vY;void main(){vY=-position.y;vec3 p=position*vec3(6.,8.9,6.);p+=vec3(iAt.x,8.95,-(iAt.y+${LAMP / 2}.-mod(uTravel,${LAMP}.)));vW=p;vB=bend(p);vN=normal;vE=cameraPosition-vB;gl_Position=projectionMatrix*viewMatrix*vec4(vB,1.);}`, fr.replace('WARM', 'uLampCol*uLamp.x'), { ...over, side: T.DoubleSide }, { uPower: u(0) }), 4); }
      const b = c.clone(); beams = add(b, raw(`${VERT}varying vec3 vN,vE;varying float vY;uniform vec3 uHeadPos;void main(){vY=-position.y;vec3 p=vec3(position.x*3.4,position.z*1.1-vY*.5,position.y*26.)+uHeadPos;vW=p;vB=bend(p);vN=normalize(vec3(normal.x,normal.z,.1));vE=cameraPosition-vB;gl_Position=projectionMatrix*viewMatrix*vec4(vB,1.);}`, fr.replace('WARM', 'vec3(1.,.95,.85)*uHead.x'), { ...over, side: T.DoubleSide }, { uPower: u(0) }), 4);
    }

    /* ---------- reflection of the scene on the wet road ---------- */
    const mirrorCam = new T.PerspectiveCamera(), flipY = new T.Matrix4().makeScale(1, -1, 1), flipX = new T.Matrix4().makeScale(-1, 1, 1); mirrorCam.matrixAutoUpdate = false; mirrorCam.updateMatrixWorld = () => { }; mirrorCam.layers.set(1); mirrorCam.layers.enable(4); if (lv.deep) mirrorCam.layers.enable(2); let mirror = null, lines = null, around = null, rig = null, face = 0; if (lv.mirror) { mirror = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true }); lines = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false })); U.uMirror.value = mirror.texture; U.uStreak.value = lines[0].texture; } for (const m of [dome, flare.m, flame.m]) m.layers.enable(1);
    // layers: 1 lamps, sky and traffic, 2 scenery, 4 the player's vehicle, 5 the road as seen in paint
    if (lv.cube) { around = new T.WebGLCubeRenderTarget(lv.cube, { format: T.RGBAFormat, type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true }); rig = new T.CubeCamera(.4, 420, around); rig.layers.set(1); rig.layers.enable(2); rig.layers.enable(5); U.uCube.value = around.texture; }

    /* ---------- the last step: bloom, colours, edges ---------- */
    let post = null; if (lv.post) {
      const opt = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }, main = Object.assign(new T.WebGLMultisampleRenderTarget(4, 4, opt), { samples: lv.msaa || 0 }), deep = !!(fx.ao || fx.rays || fx.blur), small = Array.from({ length: lv.post }, () => [0, 1].map(() => new T.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: false }))), s2 = new T.Scene(), c2 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), full = new T.Mesh(keep(new T.PlaneGeometry(2, 2))); full.frustumCulled = false; s2.add(full); if (deep) { main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType); main.depthTexture.minFilter = main.depthTexture.magFilter = T.NearestFilter; }
      /* Ambient occlusion and sun shafts, at half size, from the depth of the picture, never wider than 960 pixels. r: how open a point is, g: light in the air, b: depth in m.
         uEye: size of the view at 1 m (x, y), near, far. uSunAt: where the sun is in the picture, and how strong */
      const own = { z: u(main.depthTexture || null), uEye: u(new T.Vector4(1, 1, .3, 2300)), uSunAt: u(new V3()), uSoft: u(deep ? 1 : 0) }, half = fx.ao || fx.rays ? new T.WebGLRenderTarget(4, 4, { ...opt, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }) : null, DEPTH = 'uniform sampler2D z;uniform vec4 uEye;uniform vec3 uSunAt;uniform float uCabOn;float deep(vec2 p){float d=texture2D(z,p).r;if(uCabOn>.5&&d<.1402)return .72/(12.03-(d*2.-.14)/.14*11.97);return uEye.z*uEye.w/(uEye.w-d*(uEye.w-uEye.z));}vec3 at3(vec2 p,float d){return vec3((p*2.-1.)*uEye.xy*d,-d);}float dots(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';      const vs = 'varying vec2 vUv;varying vec3 vW,vB;void main(){vUv=uv;vW=vB=position;gl_Position=vec4(position.xy,0.,1.);}', bright = raw(vs, 'uniform sampler2D t;varying vec2 vUv;void main(){vec3 c=min(texture2D(t,vUv).rgb*uGrade.x,vec3(18.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.1,2.6,l),1.);}', { depthTest: false }, { t: u(main.texture) }), blur = raw(vs, 'uniform sampler2D t;uniform vec2 d;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*.227027;c+=(texture2D(t,vUv+d*1.3846).rgb+texture2D(t,vUv-d*1.3846).rgb)*.316216;c+=(texture2D(t,vUv+d*3.2308).rgb+texture2D(t,vUv-d*3.2308).rgb)*.07027;gl_FragColor=vec4(c,1.);}', { depthTest: false }, { t: u(null), d: u(new T.Vector2()) });
      const soft = half && raw(vs, `${DEPTH}varying vec2 vUv;void main(){float d=deep(vUv),open=1.,light=0.,n=dots(gl_FragCoord.xy);
#if ${fx.ao}>0
if(d<110.){vec2 e=1./uRes;vec3 P=at3(vUv,d),l=P-at3(vUv-vec2(e.x,0.),deep(vUv-vec2(e.x,0.))),r=at3(vUv+vec2(e.x,0.),deep(vUv+vec2(e.x,0.)))-P,b=P-at3(vUv-vec2(0.,e.y),deep(vUv-vec2(0.,e.y))),t=at3(vUv+vec2(0.,e.y),deep(vUv+vec2(0.,e.y)))-P;vec3 N=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
bool close=uCabOn>.5&&texture2D(z,vUv).r<.1402;float R=close?.13:.55+d*.022,size=min(.5*R/(uEye.y*d),.16),sum=0.,least=close?.0022:.018*d*.35+.012;const float S=${[0, 6, 10, 18][fx.ao]}.;for(float i=0.;i<S;i++){float a=(i+n)*2.39996,k=(i+.5+n*.5)/(S+.5);vec2 q=vUv+vec2(cos(a)*uEye.y/uEye.x,sin(a))*size*k;vec3 v=at3(q,deep(q))-P;float vv=dot(v,v);sum+=max(0.,dot(v,N)-least)/(vv+.03*R)*max(0.,1.-vv/(R*R));}
open=mix(pow(max(0.,1.-sum/S*1.5*R),2.),1.,smoothstep(70.,110.,d));}
#endif
#if ${fx.rays}>0
if(uSunAt.z>.001){vec2 s=uSunAt.xy-vUv,a=vec2(uRes.x/uRes.y,1.);float r=length(s*a),w=1.,sum=0.;const float S=${[1, 10, 18, 32][fx.rays]}.;for(float i=0.;i<S;i++){vec2 q=vUv+s*min(1.,.9/max(r,.001))*(i+n)/S;vec2 b=step(vec2(0.),q)*step(q,vec2(1.));sum+=step(.9999,texture2D(z,q).r)*b.x*b.y*w;w*=.965;}light=sum/S*exp(-r*2.1)*uSunAt.z*smoothstep(4.,60.,d);}
#endif
gl_FragColor=vec4(open,light,d,1.);}`, { depthTest: false }, own);
      // the mirror picture drawn out from top to bottom only
      const line = lv.mirror && raw(vs, 'uniform sampler2D t;uniform float d;varying vec2 vUv;void main(){vec3 c=min(texture2D(t,vUv).rgb,vec3(90.));float s=1.;for(int i=1;i<8;i++){float f=float(i)/8.,k=(1.-f*f)*(1.-f*f)*exp(-f*1.6);vec2 o=vec2(0.,f*d);c+=(min(texture2D(t,vUv+o).rgb,vec3(90.))+min(texture2D(t,vUv-o).rgb,vec3(90.)))*k;s+=2.*k;}gl_FragColor=vec4(c/s,1.);}', { depthTest: false }, { t: u(null), d: u(0) });
      const last = raw(vs, `${DEPTH}uniform sampler2D half0;uniform mat4 uThen;uniform vec3 uMove;uniform vec2 uHalf;uniform float uSoft;
uniform sampler2D t${small.map((_, i) => ',b' + i).join('')};uniform float uBloom,uRush,uLens;uniform vec4 uHaze;varying vec2 vUv;
// drops on the camera, towards the edges only: the road stays clear
vec2 drops(vec2 uv,vec2 n,float s){vec2 g=uv*n,id=floor(g);float h=hash(id+s),t=uTime*(.1+.12*h)+h*9.,k=floor(t),a=fract(t);vec2 f=fract(g)-vec2(hash(id+k*3.1),hash(id+k*5.7+s))*.6-.2;f.y+=a*a*.12;float r=.06+.1*hash(id+k),d=length(f)/r;return -f/n*step(hash(id+k*1.7),uLens*.4)*smoothstep(1.,.75,d)*smoothstep(1.,.6,a)*(1.6+d*d*2.)*smoothstep(.24,.52,length(uv-.5));}
void main(){vec2 q=vUv-.5,at=vUv;if(uHaze.w>.01){vec2 h=(vUv-uHaze.xy)/uHaze.z*vec2(1.33,1.);float k=exp(-h.x*h.x*3.-(h.y-.5)*(h.y-.5)*1.6)*uHaze.w;if(k>.01)at+=vec2(sin(vUv.y*310.-uTime*23.+sin(vUv.x*90.)*2.),cos(vUv.x*250.+uTime*17.))*k*uHaze.z*.007;}if(uLens>.02)at+=drops(vUv,vec2(13.,9.),0.)+drops(vUv+.07,vec2(23.,17.),7.);vec4 c0=texture2D(t,at);vec3 c=c0.rgb;if(uRush>.01){vec2 o=q*dot(q,q)*.016*uRush;c.r=texture2D(t,at-o).r;c.b=texture2D(t,at+o).b;}
if(uSoft>.5){float d=deep(at);
#if ${fx.blur}>0
// where this point was a moment ago: the ground moved by uMove (our own travel), the camera by uThen. Blurred along that line; our own vehicle (alpha 0) is left out
if(uMove.z>.0){vec4 then=uThen*vec4(at3(at,d),1.);vec2 v=(at-(then.xy/then.w*.5+.5))*uMove.z*c0.a;float l=length(v*vec2(1.,uRes.y/uRes.x));v*=min(1.,.05/max(l,1e-5));if(l*uRes.x>1.){float n=dots(gl_FragCoord.xy)-.5,w=1.;const float S=${[1, 5, 8, 14][fx.blur]}.;vec3 sum=c;for(float i=0.;i<S;i++){vec4 m=texture2D(t,at+v*((i+.5+n)/S-.5));float k=smoothstep(.0,.3,m.a);sum+=min(m.rgb,vec3(30.))*k;w+=k;}c=sum/w;}}
#endif
#if ${fx.ao || fx.rays ? 1 : 0}
{vec2 s=uHalf,f=floor(at*s-.5);vec2 sum=vec2(0.);float w=1e-4;for(int i=-1;i<3;i++)for(int j=-1;j<3;j++){vec3 m=texture2D(half0,(f+vec2(float(i),float(j))+.5)/s).rgb;float k=1./(1.+abs(m.b-d)*12./(.5+d*.12));sum+=m.rg*k;w+=k;}sum/=w;
c*=mix(mix(sum.x,1.,smoothstep(1.2,4.,max(c.r,max(c.g,c.b)))),1.,1.-exp(-d*uFog.x*1.5));c+=uGlow*sum.y;}
#endif
}vec3 b=${small.map((_, i) => `texture2D(b${i},vUv).rgb*${[.5, .44, .4, .34, .3][i]}`).join('+')};c=grade(c+b*uBloom/uGrade.x);c*=1.-dot(q,q)*.42;c+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.014;gl_FragColor=vec4(c,1.);}`, { depthTest: false }, { t: u(main.texture), ...Object.fromEntries(small.map((s, i) => ['b' + i, u(s[0].texture)])), uRush: u(0), uLens: u(0), uHaze: u(new T.Vector4(0, 0, 0, 0)), ...own, half0: u(half && half.texture), uThen: u(new T.Matrix4()), uMove: u(new V3()), uHalf: u(new T.Vector2(1, 1)) }), past = new T.Matrix4(), here = new T.Matrix4(), sunAt = new V3(); let seen = false;
      const pass = (m, to) => { full.material = m; R.setRenderTarget(to); R.render(s2, c2); };
      post = { main, last, parts: [s2, c2, full, [bright, blur, last, line, soft].filter(Boolean)], rest() { own.uSoft.value = 0; },
        // where the sun is, and how the picture moved since the last one. go: meters travelled, shut: how long the shutter is open, as part of that time
        eye(cam, go, dt, dim) { if (!deep) return; const e = cam.projectionMatrix.elements; own.uEye.value.set(1 / e[0], 1 / e[5], cam.near, cam.far); cam.updateMatrixWorld(); sunAt.copy(U.uSun.value).multiplyScalar(1000).add(cam.position).applyMatrix4(cam.matrixWorldInverse); const ahead = sunAt.z < 0; sunAt.applyMatrix4(cam.projectionMatrix); const out = max(abs(sunAt.x), abs(sunAt.y)); own.uSunAt.value.set(sunAt.x * .5 + .5, sunAt.y * .5 + .5, ahead ? dim * .16 * clamp((2.2 - out) / 1.2, 0, 1) : 0);
          here.makeTranslation(0, 0, -go).multiply(cam.matrixWorld); last.uniforms.uThen.value.multiplyMatrices(past, here); last.uniforms.uMove.value.z = seen && dt > 0 && !calm() ? min(1.5, [0, .003, .005, .008][fx.blur] / dt) * (w.blur ?? 1) : 0; past.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); seen = true; },
        streaks() { line.uniforms.t.value = mirror.texture; line.uniforms.d.value = .5 / 64; pass(line, lines[1]); line.uniforms.t.value = lines[1].texture; line.uniforms.d.value = 4.2 / 64; pass(line, lines[0]); }, size(w, h) { main.setSize(w, h); if (half) { const k = max(2, w / 960); half.setSize(max(2, w / k | 0), max(2, h / k | 0)); last.uniforms.uHalf.value.set(half.width, half.height); } small.forEach((p, i) => p.forEach(t => t.setSize(max(2, w >> i + 2), max(2, h >> i + 2)))); }, draw() { if (half && own.uSoft.value) pass(soft, half); pass(bright, small[0][0]); small.forEach(([a, b], i) => { blur.uniforms.t.value = (i ? small[i - 1][0] : a).texture; blur.uniforms.d.value.set(1 / a.width, 0); pass(blur, b); blur.uniforms.t.value = b.texture; blur.uniforms.d.value.set(0, 1 / a.height); pass(blur, a); }); pass(last, null); }, free() { [main, half, ...small.flat()].filter(Boolean).forEach(t => t.dispose()); } };
    }

    /* ---------- every frame ---------- */
    let travelNow = 0, lastTravel = 0, moved = 0, took = 0, flash = 0, storm = rnd(6, 14); const grey = new T.Color(), skies = place.sky.map(c => col(c)), sunCol = col(place.sunlight), glow0 = col(place.glow);
    const w = {
      scene, lv, U, lit, puff, decal, flare, flame, place, raw, cabin: false, get mirrored() { return !!mirror && eased < 2; }, road, sun, post,
      // a device that cannot keep up: first no edge smoothing, no live surroundings in the paint and only lamps and vehicles in the wet road, then no mirror at all. No shader changes, so no hitch
      ease() { if (++eased > 1) return post?.rest(); mirrorCam.layers.disable(2); U.uCubeOn.value = 0; if (post) { post.main.dispose(); post.main.samples = 0; } },
      size(W, H) { U.uRes.value.set(W, H); post?.size(W, H); if (mirror) { mirror.setSize(max(2, W * lv.mirror | 0), max(2, H * lv.mirror | 0)); lines.forEach(t => t.setSize(mirror.width, max(2, mirror.height >> 1))); } },
      ground: fx.leaf > 0 && lit('grass', { side: T.DoubleSide }),
      // s: {travel (m), speed (m/s), bend, lights (0..1), rush}
      update(s, dt) {
        travelNow = s.travel; if (s.travel - base0 > 4000) { base0 += 4000; for (let i = 0; i < lv.puffs; i++) P.a.iPos.array[i * 4 + 2] += 4000; lo = 0; hi = lv.puffs - 1; }
        const t = U.uTime.value += dt, c = sky.cloud, r = sky.rain, f = sky.fog, night = place.night > .6, go = s.travel - lastTravel; lastTravel = s.travel; moved = go; took = dt; U.uTravel.value = s.travel % PERIOD; U.uBend.value = s.bend; U.uWet.value = sky.wet; U.uRain.value = r; U.uCloud.value = c; puffMesh.material.uniforms.uGo.value = s.travel - base0;
        // clouds take the colour and the light away
        const lum = [.34, .5, .62].map(v => v * place.power * (night ? .07 : 1) * (1 - r * .38)); ['uSky0', 'uSky1', 'uSky2'].forEach((k, i) => { const m = skies[i], g = (m.r * .25 + m.g * .65 + m.b * .1) * .5 + lum[i] * .5; grey.setRGB(g * .95, g * 1, g * 1.07); U[k].value.copy(m).lerp(grey, c * (night ? .6 : .88)); });
        const dim = (1 - c * .95) * place.lit; sun.color.copy(sunCol); sun.intensity = dim; U.uGlow.value.copy(glow0).multiplyScalar(night ? .35 : 1); U.uNight.value = max(place.night, night ? 1 : c * .45 * (.4 + r)); const dusk = max(place.lamp, (r * .5 + f * .4) * .55); U.uLamp.value.x = place.lamp ? 1 : 0; w.lights = clamp(max(place.night * 1.2, r * .9, f, s.tunnel ? 1 : 0, c * .5), 0, 1); U.uHead.value.set((night ? 1.9 : w.lights * .55 * (place.night > .2 ? 1.6 : 1)) * s.lights, w.lights * .9 + .1);
        // fog: thicker in rain, always thin enough to see the next cars
        U.uWind.value = sky.wind || 0; U.uAtm.value.set(fx.sky > 1 ? (1 - c * .95) * (night ? .12 : .5) * (1 - f) : 0, .03 + f * .2); U.uFog.value.set(lerp(night ? .00105 : .0007, .0092, f ** 1.5) + r * .0011, 1, clamp(f * .8 + r * .35, 0, 1), lv.far * 64); const g = place.grade; U.uGrade.value.set(g[0] * (1 + c * (night ? .12 : .22)) * (1 + (s.inside || 0) * .55), g[1] * (1 - f * .35), lerp(g[2], g[2] * .84, c), 0); U.uBloom.value = .42 + f * .3 + (night ? .22 : 0) + r * .1;
        if (r > .85 && !calm() && (storm -= dt) < 0) { storm = rnd(7, 18); flash = 1; s.thunder?.(); } flash = max(0, flash - dt * 2.6); U.uFlash.value = flash > 0 ? flash * flash * (sin(t * 70) * .3 + .7) * 1.4 : 0;
        bake(t); const fall = rainMat.uniforms.uFall.value.set(sky.wind, -9.5, s.speed); drift.x += fall.x * dt; drift.y += fall.y * dt; rainMat.uniforms.uDrift.value.set(drift.x % 2600, drift.y % 1300, s.speed); rain.visible = r > .02 && !s.inside;
        if (cones) { const k = clamp(f * 1.1 + r * .55, 0, 1); cones.visible = k > .08; cones.material.uniforms.uPower.value = k * .2; } if (beams) { const k = clamp(f + r * .5, 0, 1) * (night ? 1 : .45); beams.visible = k > .06 && s.lights > 0 && U.uHead.value.x > .05; beams.material.uniforms.uPower.value = k * (.16 - .145 * (w.aside || 0)); }
        if (hi >= 0) { for (const k of ['iPos', 'iVel', 'iLook']) { const a = P.a[k]; a.updateRange.offset = lo * 4; a.updateRange.count = (hi - lo + 1) * 4; a.needsUpdate = true; } lo = 1e9; hi = -1; }
        sun.target.position.set(-4, 0, -26); sun.position.copy(U.uSun.value).multiplyScalar(95).add(sun.target.position); R.shadowMap.needsUpdate = shade && dim > .25; decal.send(); flare.send(); flame.send(); if (post) { post.last.uniforms.uRush.value = s.rush || 0; post.last.uniforms.uLens.value = lv.q > 1 && !eased && !s.inside && !w.cabin ? r : 0; } return go;
      },
      draw(cam) {
        w.before?.(cam);
        const wet = w.mirrored ? clamp(sky.wet * 2.4, 0, 1) : 0; U.uMirrorOn.value = wet; if (wet > .01) {
          cam.updateMatrixWorld(); mirrorCam.matrixWorld.multiplyMatrices(flipY, cam.matrixWorld); mirrorCam.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, flipY); mirrorCam.projectionMatrix.multiplyMatrices(flipX, cam.projectionMatrix); mirrorCam.projectionMatrixInverse.copy(mirrorCam.projectionMatrix).invert(); const n = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; U.uMirror.value = null; U.uGain.value = 16; R.setRenderTarget(mirror); R.clear(); R.render(scene, mirrorCam); post.streaks(); U.uMirror.value = mirror.texture; U.uGain.value = 1; R.shadowMap.needsUpdate = n;
        }
        // one side of the surroundings per picture, all six at the start
        if (rig && !eased) { const n = R.shadowMap.needsUpdate, on = U.uMirrorOn.value; R.shadowMap.needsUpdate = false; U.uMirrorOn.value = 0; U.uGain.value = 2.5; rig.position.set(w.at || 0, .8, 0); rig.updateMatrixWorld(); for (let i = U.uCubeOn.value ? 1 : 6; i--;) { face = (face + 1) % 6; R.setRenderTarget(around, face); R.clear(); R.render(scene, rig.children[face]); } U.uCubeOn.value = 1; U.uGain.value = 1; U.uMirrorOn.value = on; R.shadowMap.needsUpdate = n; }
        post?.eye(cam, moved, took, place.night > .6 ? 0 : sun.intensity / 3); R.setRenderTarget(post ? post.main : null); R.clear(); R.render(scene, cam); w.after?.(); if (post) post.draw();
      },
      // what has to be compiled before the first picture
      parts(cam) { const l = [[scene, cam], [envScene, cam]]; if (post) { const s = new T.Scene(); post.parts[3].forEach(m => s.add(new T.Mesh(post.parts[2].geometry, m))); l.push([s, post.parts[1]]); } return l; },
      free() { trash.forEach(t => t.dispose()); env?.dispose(); mirror?.dispose(); lines?.forEach(t => t.dispose()); around?.dispose(); post?.free(); sun.shadow.map?.dispose(); sun.shadow.map = null; },
    }; return w;
  }
  return { create, textures, LEVELS, PLACES, LAMP };
})();
