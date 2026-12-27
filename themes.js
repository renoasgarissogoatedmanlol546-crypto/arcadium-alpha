/* Website themes. Live ones are drawn by a small WebGL program on one canvas behind the page: about 30 pictures a second on High,
   a single still picture on Low or with reduced motion, and paused in games, in pack openings and in hidden tabs.
   Add a theme here and it appears in Settings. card, side, a: card, left menu and accent colours. bg: shown until the picture is ready. */
const Themes = (() => {
  'use strict';
  const list = [
    { id: 'aurora', name: 'Northern Lights', card: '#0d1f2deb', side: '#071521d9', a: '#7dffc4', bg: '#04101c', bg2: '#0f5a55' },
    { id: 'synth', name: 'Sunset Grid', card: '#241046eb', side: '#180932d9', a: '#ffb84d', bg: '#14062e', bg2: '#c22e86' },
    { id: 'ocean', name: 'Deep Sea', card: '#06283ceb', side: '#041c2dd9', a: '#6fe8ff', bg: '#021322', bg2: '#0b6c88' },
    { id: 'magma', name: 'Magma', card: '#26120eeb', side: '#1a0b09d9', a: '#ffa04d', bg: '#0f0504', bg2: '#b83a0c' },
    { id: 'warp', name: 'Hyperspace', card: '#12163aeb', side: '#0a0d28d9', a: '#a9c2ff', bg: '#02030d', bg2: '#3148b8' },
    { id: 'hole', name: 'Black Hole', card: '#1c1512eb', side: '#120d0bd9', a: '#ffc98a', bg: '#040203', bg2: '#a4551c' },
    { id: 'city', name: 'Rainy City', card: '#1a1a34eb', side: '#101024d9', a: '#ff8fd0', bg: '#080816', bg2: '#5a2f86' },
    { id: 'sakura', name: 'Cherry Night', card: '#331a3aeb', side: '#241029d9', a: '#ffb7d5', bg: '#1c0f2b', bg2: '#8d3f78' },
    { id: 'forest', name: 'Firefly Forest', card: '#10261deb', side: '#0a1a14d9', a: '#e6f07a', bg: '#04100d', bg2: '#1f5a43' },
    { id: 'blocks', name: 'Falling Blocks', card: '#151a3ceb', side: '#0d102ad9', a: '#ffd84d', bg: '#070919', bg2: '#3846a8' },
    { id: 'code', name: 'Code Rain', card: '#07200feb', side: '#04150ad9', a: '#6dff9a', bg: '#010a04', bg2: '#0c6a30' },
    { id: 'sky', name: 'Daydream', card: '#ffffffee', side: '#e8f4ffd9', a: '#0b5cc4', ink: '#10233f', light: true, bg: '#9fd0f7', bg2: '#ffffff' },
  ].map(x => ({ ...x, live: true }));
  const still = [ // the first seven are styled in index.html
    { id: '', name: 'Midnight', bg: '#0d0f1a', bg2: '#5b3df5', card: '#171a2b', a: '#ffc53d' }, { id: 'space', name: 'Space', bg: '#03040c', bg2: '#28346e', card: '#141a36', a: '#ffc53d' }, { id: 'black', name: 'Black', bg: '#000', bg2: '#1c1c1c', card: '#121212', a: '#ffc53d' }, { id: 'white', name: 'White', bg: '#f4f4f9', bg2: '#fff', card: '#fff', a: '#5b34e0', light: true },
    { id: 'grey', name: 'Grey', bg: '#36393f', bg2: '#4a4d55', card: '#4a4d55', a: '#ffc53d' }, { id: 'pink', name: 'Pink', bg: '#5c1741', bg2: '#8f2f68', card: '#7a2455', a: '#ffb3d9' }, { id: 'purple', name: 'Purple', bg: '#2c1560', bg2: '#4d2b96', card: '#3d2178', a: '#d8b4ff' },
    { id: 'ember', name: 'Ember', bg: '#1d0d12', bg2: '#8c2a1f', card: '#35181a', side: '#260f13', a: '#ff9d6b', css: true }, { id: 'lagoon', name: 'Lagoon', bg: '#04211f', bg2: '#0c6b62', card: '#0a3532', side: '#062826', a: '#7ff0d2', css: true }, { id: 'royal', name: 'Royal', bg: '#0a1238', bg2: '#2a3fa8', card: '#16215a', side: '#0d1644', a: '#ffd166', css: true },
  ];
  const all = [...still, ...list], css = document.createElement('style');
  css.textContent = [...list, ...still.filter(x => x.css)].map(x => `:root[data-site=${x.id}] body{--card:${x.card};--side:${x.side};--a:${x.a};${x.ink ? `--ink:${x.ink};--on:#fff;color:var(--ink);` : ''}background:radial-gradient(110% 90% at 80% -10%,${x.bg2}66,transparent 70%),${x.bg};background-attachment:fixed}` + (x.light ? `:root[data-site=${x.id}] :is(button,input,select,.panel,.cab,.tier){border-color:#10233f2a}` : '')).join('\n')
    + '\n#live{position:fixed;inset:0;width:100%!important;height:100%;max-width:none!important;border-radius:0!important;z-index:-1;pointer-events:none;opacity:0;transition:opacity .7s}#live.on{opacity:1}:root:has(#live.on) #ambient{display:none!important}';
  document.head.append(css);

  /* ---------- the pictures. Each sets c from: u (0-1 across the screen), p (centred, height 1), t (seconds), m (pointer, -0.5 to 0.5) ---------- */
  const HEAD = `precision highp float;uniform vec2 r,m;uniform float t;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h(vec2 v){v=fract(v*vec2(.1031,.1030));v+=dot(v,v.yx+33.33);return fract((v.x+v.y)*v.x);}
vec2 h2(vec2 v){return vec2(h(v),h(v+71.7));}
float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 v){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(v);v=mat2(1.6,1.2,-1.2,1.6)*v+3.7;a*=.5;}return s;}
mat2 rot(float a){float s=sin(a),k=cos(a);return mat2(k,-s,s,k);}
float stars(vec2 v,float k){vec2 g=v*k,i=floor(g),o=h2(i);float d=length(fract(g)-.2-.6*o);return smoothstep(.11*o.x,0.,d)*step(.72,h(i+9.))*(.65+.35*sin(t*(1.+o.y*2.)+o.x*40.));}
`, ART = {
    aurora: `c=mix(vec3(.012,.04,.09),vec3(.02,.1,.13),1.-u.y);c+=stars(p+m*.01,26.)*.7*u.y;
for(int i=0;i<3;i++){float k=float(i),x=p.x*(1.1+k*.25)+k*3.7+m.x*.06*(k+1.),w=n(vec2(x*1.3+t*.05,t*.04+k*9.)),b=-.12+k*.11+.34*(w-.5)+.05*sin(x*4.+t*.2),y=p.y-b,s=.45+.75*n(vec2(x*9.+w*7.-t*.12,t*.1+k));float f=smoothstep(-.03,.03,y)*exp(-max(y,0.)*(3.6-k*.5))*s;c+=f*mix(vec3(.1,.85,.5),vec3(.45,.2,.85),clamp(y*2.1+k*.12,0.,1.))*(.5-k*.09);}
float hill=-.33+.13*n(vec2(p.x*2.2+4.+m.x*.05,1.))+.035*n(vec2(p.x*11.,3.));c=mix(c,vec3(.012,.035,.05),smoothstep(.004,-.004,p.y-hill));float hill2=-.43+.1*n(vec2(p.x*3.+9.+m.x*.1,5.));c=mix(c,vec3(.006,.018,.028),smoothstep(.004,-.004,p.y-hill2));`,
    synth: `float H=-.06;vec2 s=p-vec2(m.x*.03,.14);c=mix(vec3(.5,.1,.38),vec3(.05,.015,.16),smoothstep(H,.42,p.y));c+=stars(p,22.)*.6*smoothstep(.05,.4,p.y);
float d=length(s),cut=step(.0,sin((s.y+.02)*95.+t*.5)+ .25+s.y*9.);c=mix(c,mix(vec3(.95,.16,.42),vec3(1.,.72,.22),smoothstep(-.2,.2,s.y))*.72,smoothstep(.232,.228,d)*cut);c+=vec3(.8,.18,.4)*exp(-max(d-.22,0.)*7.)*.22;
float mt=H+.17*n(vec2(p.x*3.5+2.,2.))*smoothstep(.12,.75,abs(p.x))+.03*n(vec2(p.x*15.,7.))*smoothstep(.2,.6,abs(p.x));c=mix(c,vec3(.09,.02,.2),smoothstep(.004,-.004,p.y-mt));
if(p.y<H){float z=.16/(H-p.y+.002),x=(p.x-m.x*.05)*z,w=.018*z+.012,f=exp(-z*.13);float gx=smoothstep(.0065*z,0.,abs(fract(x*2.2+.5)-.5)/2.2),gz=smoothstep(w*1.3,0.,abs(fract(z*1.3+t*.42)-.5)/1.3);c=vec3(.05,.012,.12)+max(gx,gz)*f*mix(vec3(.15,.75,.95),vec3(.95,.2,.8),smoothstep(0.,.5,abs(p.x)))*.62;c+=vec3(.7,.2,.4)*exp(-(H-p.y)*16.)*.35;}`,
    ocean: `c=mix(vec3(.004,.035,.075),vec3(.02,.26,.36),pow(u.y,1.6));vec2 o=vec2(p.x-m.x*.1+.25,.95-p.y);float a=o.x/o.y;float ray=n(vec2(a*7.+t*.1,t*.07))*n(vec2(a*17.-t*.13,3.));c+=vec3(.16,.62,.66)*ray*pow(u.y,1.5)*.9;
vec2 q=p*5.+vec2(t*.1,0.);float w=abs(n(q+n(q*1.7+t*.3)*1.4)-.5);c+=vec3(.3,.85,.85)*smoothstep(.09,0.,w)*smoothstep(.25,.62,p.y)*.35;
for(int i=0;i<3;i++){float k=float(i)+1.;vec2 g=(p+m*.03*k)*(3.+k*2.2);g.y-=t*(.16+.05*k);g.x+=sin(g.y*1.4+k)*.16;vec2 id=floor(g),j=h2(id+k*17.);float on=step(.66,h(id+k*5.)),R=.05+.09*j.x,D=length(fract(g)-.25-.5*j);c+=on*vec3(.45,.9,1.)*(smoothstep(.018,0.,abs(D-R))*.32+smoothstep(R,0.,D)*.05+smoothstep(.03,0.,length(fract(g)-.25-.5*j-vec2(-R,R)*.38))*.4)*(1.1-.25*k);}
c+=stars(p+vec2(sin(t*.07)*.1,-t*.012),16.)*vec3(.3,.7,.7)*.4;float bed=-.41+.07*n(vec2(p.x*3.+m.x*.1,8.));c=mix(c,vec3(.003,.03,.05),smoothstep(.02,-.02,p.y-bed));for(int i=0;i<9;i++){float k=float(i),x=(k-4.)*.22+.09*h1(k),y=p.y+.5,s=.12+.2*h1(k+3.),X=p.x-x-sin(y*9.-t*.8+k)*.028*y*5.;c=mix(c,vec3(.004,.05,.055),smoothstep(.011,.004,abs(X)+.012*y/s)*step(y,s));}`,
    magma: `vec2 q=p*2.3+m*.12;vec2 w=vec2(fbm(q+t*.035),fbm(q+vec2(5.2,1.3)-t*.03));float f=fbm(q*1.2+w*2.1+vec2(0.,t*.05)),e=abs(f-.47),g=exp(-e*30.);float rock=fbm(q*5.);c=vec3(.055,.022,.02)*(.5+rock);c+=vec3(.75,.16,.02)*exp(-e*11.)*.42+vec3(1.,.42,.06)*g*.62+vec3(1.,.8,.35)*exp(-e*90.)*.28;c*=.6+.4*n(q*.8+t*.15);
for(int i=0;i<2;i++){float k=float(i)+1.;vec2 s=p*(6.+k*3.);s.y-=t*(.45+.2*k);s.x+=sin(s.y*.8+t*.3)*.35;vec2 id=floor(s),j=h2(id+k*31.);float D=length(fract(s)-.2-.6*j);c+=step(.8,h(id+k*3.))*vec3(1.,.5,.12)*exp(-D*22.)*(.5+.5*sin(t*3.+j.x*30.))*.9;}`,
    warp: `vec2 q=p-m*.12;float a=atan(q.y,q.x),d=length(q);c=vec3(.008,.012,.04)+vec3(.07,.11,.34)*exp(-d*3.2)+vec3(.12,.05,.25)*fbm(vec2(a*1.6+sin(a),d*2.-t*.12))*smoothstep(0.,.8,d)*.4;
for(int i=0;i<7;i++){float k=float(i),sec=70.+k*28.,A=a/6.28318*sec,id=floor(A),j=h1(id+k*53.),j2=h1(id*1.7+k*11.),z=fract(j-t*(.09+.07*j2)),R=.035/(z+.02)*(.4+j2),len=.02+.2*R*R,w=abs(fract(A)-.5)/sec*6.28318*d;float s=smoothstep(.0032+.002*R,0.,w)*smoothstep(R-len,R,d)*smoothstep(R+.006,R,d);c+=s*mix(vec3(.55,.7,1.),vec3(1.,.8,.95),j)*(1.-z)*step(.2,j2)*1.15;}`,
    hole: `vec2 q=(p-vec2(.16,.03)-m*.05)*rot(.32);float d=length(q);vec2 ln=q*(1.-.03/(d*d+.012));c=stars(ln+t*.002,20.)*vec3(.8,.75,.7)*.7+vec3(.05,.022,.03)*fbm(ln*2.5+1.);
vec2 e=vec2(q.x,q.y*4.4);float D=length(e),A=atan(e.y,e.x),sw=fbm(vec2(D*13.-t*.16,0.)+vec2(cos(A+D*5.-t*.35),sin(A+D*5.-t*.35))*1.8);float disc=smoothstep(.19,.25,D)*smoothstep(.72,.27,D)*(.3+1.1*sw)*(1.05-.65*q.x/max(D,.1));vec3 hot=mix(vec3(.85,.26,.05),vec3(1.,.82,.52),smoothstep(.5,.2,D));
float halo=smoothstep(.17,.185,d)*exp(-(d-.185)*17.);c+=hot*halo*(.55+.55*fbm(vec2(A*2.,t*.2)))*.8;c*=smoothstep(.15,.168,d);c+=vec3(1.,.85,.6)*exp(-abs(d-.163)*230.)*.6;float front=smoothstep(.012,-.012,q.y+.012*sin(A));c+=hot*disc*mix(smoothstep(.13,.2,d),1.,front)*.72;`,
    city: `vec2 v=p;vec2 dz=vec2(0.);float trail=0.,wet=0.,shine=0.;for(int i=0;i<2;i++){float k=float(i),S=7.+k*6.;vec2 g=vec2(v.x*S,v.y*S*.42);float col=floor(g.x);g.y+=t*(.1+.12*h1(col+k*9.))+h1(col)*9.;vec2 id=floor(g),f=fract(g)-.5;float j=h(id+k*7.),x=(j-.5)*.55+.06*sin(g.y*9.+j*20.),y=.32*sin(t*.55+j*6.28)*.5;vec2 D=(f-vec2(x,y))/vec2(1.,.42*1.);float R=.13+.09*j,dr=smoothstep(R,R*.25,length(D))*step(.5,h(id+3.3));dz+=D*dr*2.2;wet+=dr;shine+=dr*smoothstep(.2,.9,(D.y-D.x*.5)/R)+smoothstep(R*.35,0.,length(D-vec2(-.3,.35)*R))*dr;float tr=smoothstep(.05,.0,abs(f.x-x))*smoothstep(y-.0,y+.06,f.y)*smoothstep(.5,.1,f.y)*step(.5,h(id+3.3));trail+=tr*.55;wet+=tr*.35;}
vec2 b=v+dz*.35+m*.04;c=mix(vec3(.075,.03,.13),vec3(.015,.018,.055),smoothstep(-.35,.4,b.y));c+=vec3(.25,.08,.25)*exp(-abs(b.y+.12)*5.)*.5;
for(int i=0;i<3;i++){float k=float(i),S=3.2+k*2.1;vec2 g=b*S+vec2(k*3.3+t*.015*(k+1.),k*1.7);vec2 id=floor(g),j=h2(id+k*13.);float R=.14+.17*j.x,D=length(fract(g)-.5-(j-.5)*.34),hu=h(id+k*29.);vec3 col=hu<.3?vec3(1.,.36,.62):hu<.55?vec3(.3,.75,1.):hu<.8?vec3(1.,.7,.3):vec3(.62,.4,1.);float bl=smoothstep(R,R-.05,D)*(.55+.45*smoothstep(R-.12,R,D));c+=col*bl*step(.42,h(id+k*3.))*exp(-pow((b.y+.1)*2.5,2.))*(.3-.05*k)*(.8+.2*sin(t*.6+hu*50.));}
c=mix(c,c*1.25+vec3(.035,.04,.075),min(wet,1.));c+=shine*vec3(.5,.5,.68)*.6;`,
    sakura: `c=mix(vec3(.36,.13,.32),vec3(.075,.04,.16),smoothstep(-.4,.45,p.y));vec2 s=p-vec2(.38,.17)-m*.02;float d=length(s);c+=vec3(.95,.62,.7)*exp(-max(d-.15,0.)*5.5)*.2;c=mix(c,vec3(.9,.76,.74)*(.72+.16*fbm(s*9.+2.)),smoothstep(.153,.149,d));c=mix(c,vec3(.42,.2,.38),smoothstep(.45,.75,fbm(vec2(p.x*2.-t*.02,p.y*7.)))*.35);
for(int i=0;i<3;i++){float k=float(i),y=-.2-.1*k+.12*n(vec2(p.x*(1.6+k)+k*5.+m.x*.06*(k+1.),k));c=mix(c,mix(vec3(.24,.09,.25),vec3(.06,.025,.1),k*.5),smoothstep(.005,-.005,p.y-y));}
for(int i=0;i<4;i++){float k=float(i)+1.,S=9.-k*1.55;vec2 g=(p+m*.03*k)*S;g.y+=t*(.22+.09*k);g.x+=t*.16*k*.6+sin(g.y*.7+k)*.6;vec2 id=floor(g),j=h2(id+k*19.);vec2 f=(fract(g)-.3-.4*j)*rot(t*(.5+j.x)+j.y*6.28);f.y*=1.5+1.1*sin(t*(1.+j.y)+j.x*9.);float w=.085+.035*j.x,D=length(vec2(f.x,f.y+f.x*f.x*2.5));c=mix(c,mix(vec3(.98,.62,.76),vec3(1.,.84,.88),j.x)*(.5+.1*k),smoothstep(w,w-.03-.02*k*.5,D)*step(.6,h(id+k*7.))*.82);}`,
    forest: `c=mix(vec3(.05,.17,.14),vec3(.01,.04,.055),smoothstep(-.35,.45,p.y));c+=vec3(.3,.45,.3)*exp(-length(p-vec2(-.25,.3))*3.4)*.35;
for(int i=0;i<4;i++){float k=float(i),S=5.5-k*1.05,x=p.x*S+k*7.3+m.x*.12*(k+1.),id=floor(x),j=h1(id+k*13.),w=.05+.07*j+.015*sin(p.y*7.+j*9.),bend=.05*sin(p.y*2.+j*6.);float T=smoothstep(w+.012,w,abs(fract(x)-.5-(j-.5)*.5+bend));float lv=smoothstep(.0,.06,p.y-.2-.1*k*.4-.2*fbm(vec2(x*1.7,k+p.y*2.)));vec3 tc=mix(vec3(.028,.105,.09),vec3(.004,.018,.017),k/3.);c=mix(c,tc,max(T,lv*.85));c+=vec3(.12,.26,.2)*fbm(vec2(p.x*2.-t*.03*(k+1.),p.y*4.+k*3.))*smoothstep(.05,-.42,p.y)*.13;}
float gr=-.4+.06*n(vec2(p.x*5.,3.))+.03*n(vec2(p.x*42.+sin(t*.6)*.3,1.));c=mix(c,vec3(.004,.02,.016),smoothstep(.006,-.006,p.y-gr));
for(int i=0;i<16;i++){float k=float(i),a=h1(k),b=h1(k+40.);vec2 o=vec2((a-.5)*1.9+.14*sin(t*(.13+.12*b)+k*2.),-.3+.5*b+.09*sin(t*(.21+.1*a)+k*5.))+m*.05*(a+.3);float d=length(p-o),bk=pow(.5+.5*sin(t*(.5+.7*a)+k*3.),2.);c+=vec3(.86,.95,.36)*(exp(-d*65.)*1.05+exp(-d*13.)*.2)*bk;}`,
    blocks: `c=mix(vec3(.022,.028,.085),vec3(.05,.06,.17),u.y);vec2 gg=abs(fract((p+m*.01)*18.)-.5);c+=vec3(.12,.15,.36)*smoothstep(.46,.5,max(gg.x,gg.y))*.24;
for(int L=0;L<2;L++){float k=float(L),S=11.+k*6.;vec2 g=(p+m*(.05-.025*k))*S+vec2(k*2.3,0.);float lane=floor(g.x/4.),sp=.55+.5*h1(lane+k*31.);g.y+=t*sp+h1(lane+k*7.)*40.;float row=floor(g.y/7.);vec2 f=vec2(mod(g.x,4.),mod(g.y,7.)),b=floor(f),e=fract(f);float j=h(vec2(lane,row)+k*17.),ty=floor(j*6.),on=0.;
if(ty<1.)on=step(b.y,0.5);else if(ty<2.)on=step(b.x,1.5)*step(b.y,1.5);else if(ty<3.)on=step(b.x,2.5)*step(b.y,.5)+step(abs(b.x-1.),.1)*step(abs(b.y-1.),.1);else if(ty<4.)on=step(b.x,2.5)*step(b.y,.5)+step(b.x,.1)*step(abs(b.y-1.),.1);else if(ty<5.)on=step(b.x,1.5)*step(b.y,.5)+step(.5,b.x)*step(b.x,2.5)*step(abs(b.y-1.),.1);else on=step(b.x,2.5)*step(b.y,.5)+step(1.5,b.x)*step(b.x,2.5)*step(abs(b.y-1.),.1);
on=min(on,1.)*step(.28,h(vec2(row,lane)+5.));vec3 col=ty<1.?vec3(.2,.8,.95):ty<2.?vec3(1.,.8,.22):ty<3.?vec3(.7,.36,1.):ty<4.?vec3(.28,.46,1.):ty<5.?vec3(.25,.88,.52):vec3(1.,.36,.45);float bev=(e.y>1.-min(e.x,1.-e.x)&&e.y>.5)?1.3:(e.y<min(e.x,1.-e.x)&&e.y<.5)?.55:.88;vec2 in2=step(vec2(.16),e)*step(e,vec2(.84));if(in2.x*in2.y>.5)bev=.98;vec2 ed=step(vec2(.035),e)*step(e,vec2(.965));c=mix(c,col*bev*(k<.5?.5:.2),on*ed.x*ed.y);}`,
    code: `c=vec3(.004,.022,.01)+vec3(.0,.05,.02)*(1.-u.y);for(int L=0;L<2;L++){float k=float(L),S=20.+k*16.;vec2 g=vec2((p.x+m.x*(.04-.02*k))*S,p.y*S*.72);vec2 id=floor(g),f=fract(g);float sp=2.2+5.*h1(id.x+k*37.),len=9.+16.*h1(id.x+3.),y=mod(id.y+floor(t*sp+h1(id.x*1.3)*90.),len+7.),B=y/len;float ch=floor(t*(.4+2.*h(id))+h(id+2.)*20.);vec2 q=floor(vec2(f.x*6.,f.y*7.));float bit=step(.47,h(vec2(min(q.x,5.-q.x)*(h(id)>.5?1.:2.3)+ch*3.1,q.y+ch*7.7)+id*.37))*step(.5,q.x)*step(q.x,4.5)*step(.5,q.y)*step(q.y,5.5);float b=B<1.?pow(1.-B,1.6):0.;vec3 col=mix(vec3(.05,.75,.28),vec3(.75,1.,.82),smoothstep(.14,.0,B));c+=bit*b*col*(k<.5?.62:.24);}`,
    sky: `c=mix(vec3(.8,.92,1.),vec3(.42,.7,.96),smoothstep(-.45,.5,p.y));vec2 s=p-vec2(.52,.3);c=mix(c,vec3(1.,.96,.84),exp(-length(s)*3.2)*.9);for(int i=0;i<3;i++){float k=float(i);vec2 q=vec2(p.x*(1.5+k*.55)+t*(.014+.009*k)+k*4.+m.x*.05*(k+1.),p.y*(2.9+k*.7)+k*2.);float f=fbm(q+fbm(q*1.8)*.55),a=smoothstep(.47,.74,f);float lit=clamp((f-fbm(q+vec2(.12,.16)))*3.+.55,0.,1.);c=mix(c,mix(vec3(.79,.86,.95),vec3(1.),lit),a*(.88-.16*k));}c=mix(c,vec3(.93,.97,1.),.16);`,
  };

  const frag = id => HEAD + 'void main(){vec2 u=gl_FragCoord.xy/r,p=(gl_FragCoord.xy-.5*r)/r.y;vec3 c=vec3(0.);' + ART[id] + '\nc+=(h(gl_FragCoord.xy+fract(t)*61.)-.5)/160.;gl_FragColor=vec4(clamp(c,0.,1.),1.);}';
  // one WebGL canvas and the programs compiled on it. null when WebGL is missing: the page then keeps the plain colours.
  function painter(o = {}) {
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', ...o }); if (!gl) return null;
    const wait = gl.getExtension('KHR_parallel_shader_compile'), made = {}, make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // starts compiling in the background; true once it can be drawn
    const ready = id => {
      let q = made[id]; if (!q) { q = made[id] = { p: gl.createProgram() }; gl.attachShader(q.p, make(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); q.f = make(gl.FRAGMENT_SHADER, frag(id)); gl.attachShader(q.p, q.f); gl.bindAttribLocation(q.p, 0, 'a'); gl.linkProgram(q.p); if (wait) return false; }
      if (q.ok === undefined) { if (wait && !gl.getProgramParameter(q.p, wait.COMPLETION_STATUS_KHR)) return false; q.ok = gl.getProgramParameter(q.p, gl.LINK_STATUS); if (!q.ok) console.error('Theme ' + id + ': ' + (gl.getShaderInfoLog(q.f) || gl.getProgramInfoLog(q.p))); q.u = ['r', 't', 'm'].map(k => gl.getUniformLocation(q.p, k)); } return q.ok;
    };
    return { cv, gl, ready, get lost() { return gl.isContextLost(); }, draw(id, w, h, t, mx = 0, my = 0) { if (cv.width != w || cv.height != h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); const q = made[id]; gl.useProgram(q.p); gl.uniform2f(q.u[0], w, h); gl.uniform1f(q.u[1], t); gl.uniform2f(q.u[2], mx, my); gl.drawArrays(gl.TRIANGLES, 0, 3); }, free() { gl.getExtension('WEBGL_lose_context')?.loseContext(); cv.remove(); } };
  }

  /* ---------- the background ---------- */
  let art, now = '', raf = 0, nap = 0, clock = 40, last = 0, mx = 0, my = 0, tx = 0, ty = 0, drawn = false; const FPS = { medium: 24, high: 30, ultra: 60 }, SIZE = { low: .45, medium: .5, high: .7, ultra: 1 };
  const busy = () => document.hidden || document.body.classList.contains('playing') || !!document.querySelector('#cine'), moves = () => !Motion.calm() && Motion.on('world') && !!FPS[S.gfx];
  function frame(time) {
    raf = 0; if (!now || !art) return; if (art.lost) return drop(); const gap = 1000 / (FPS[S.gfx] || 30); if (time - last < gap - 2) return loop();
    if (!art.ready(now)) return loop(); if (busy() && drawn) { if (!nap) nap = setTimeout(() => { nap = 0; wake(); }, 400); return; }
    const dt = Math.min(.1, (time - last) / 1000); last = time; if (moves()) { clock += dt; mx += (tx - mx) * Math.min(1, dt * 2.5); my += (ty - my) * Math.min(1, dt * 2.5); }
    const k = Math.min(SIZE[S.gfx] || .7, Math.sqrt(1.5e6 / (innerWidth * innerHeight))); art.draw(now, Math.max(1, innerWidth * k | 0), Math.max(1, innerHeight * k | 0), clock, mx, my); if (!drawn) { drawn = true; art.cv.classList.add('on'); }
    if (moves()) loop();
  }
  const loop = () => { if (!raf) raf = requestAnimationFrame(frame); }, wake = () => { if (now) loop(); };
  function drop() { cancelAnimationFrame(raf); raf = 0; art?.free(); art = null; now = ''; drawn = false; }
  // called whenever settings change
  function set(id) {
    const live = ART[id] ? id : ''; if (!live) return drop(); if (live != now) { drop(); art = painter(); if (!art) return; now = live; art.cv.id = 'live'; art.cv.setAttribute('aria-hidden', 'true'); document.body.prepend(art.cv); } loop();
  }
  addEventListener('resize', wake); addEventListener('pointermove', e => { tx = e.clientX / innerWidth - .5; ty = .5 - e.clientY / innerHeight; }, { passive: true }); document.addEventListener('visibilitychange', wake);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', wake);
  return { all, set, wake, painter, get running() { return !!raf; } };
})();
