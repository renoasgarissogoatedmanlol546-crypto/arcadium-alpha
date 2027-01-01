/* Final picture: bloom, lens effects, vignette, and the glow around the screen edge in the pack's own colours. */
const T = window.THREE;
const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const BRIGHT = 'uniform sampler2D t;varying vec2 vUv;void main(){vec3 c=clamp(texture2D(t,vUv).rgb,0.,24.);float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.85,1.9,l),1.);}';
const BLUR = `uniform sampler2D t;uniform vec2 d;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb*.2270270;
c+=(texture2D(t,vUv+d*1.3846154).rgb+texture2D(t,vUv-d*1.3846154).rgb)*.3162162;c+=(texture2D(t,vUv+d*3.2307692).rgb+texture2D(t,vUv-d*3.2307692).rgb)*.0702703;gl_FragColor=vec4(c,1.);}`;
const FINAL = `uniform sampler2D t,b0,b1,b2;uniform vec2 res,center;uniform vec3 deep,hot,flashColor;uniform float bloom,vignette,edge,flash,split,shock,time,fade;varying vec2 vUv;
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 asp=vec2(res.x/res.y,1.),uv=vUv,q=(uv-center)*asp;float r=length(q);
float ring=shock*(1.-shock)*4.*(1.-shock)*exp(-pow((r-shock*1.5)*8.,2.));uv-=normalize(q+1e-5)/asp*ring*.07;
vec2 o=(uv-.5)*(split*.022+ring*.03);vec3 c=vec3(texture2D(t,uv+o).r,texture2D(t,uv).g,texture2D(t,uv-o).b);
c+=(texture2D(b0,uv).rgb*.55+texture2D(b1,uv).rgb*.7+texture2D(b2,uv).rgb*.95)*bloom+hot*ring*.35;
float v=smoothstep(.32,1.08,length((vUv-.5)*vec2(min(1.25,asp.x),1.15)*1.5));c*=1.-v*.82*vignette;
float b=min(min(vUv.x,1.-vUv.x)*asp.x,min(vUv.y,1.-vUv.y));float n=.8+.2*sin(time*1.7+vUv.x*5.)*sin(time*1.1+vUv.y*7.);
c+=(deep*.75*exp(-b*11.)+hot*.22*exp(-b*60.))*edge*n;c+=flashColor*flash*.42;
c=pow(aces(c),vec3(1./2.2));c+=(fract(sin(dot(vUv*res+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.028;gl_FragColor=vec4(c*fade,1.);}`;

export function createPost(renderer, cfg) {
  const gl2 = renderer.capabilities.isWebGL2, opts = { type: gl2 ? T.HalfFloatType : T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  const make = samples => gl2 && samples ? Object.assign(new T.WebGLMultisampleRenderTarget(4, 4, opts), { samples }) : new T.WebGLRenderTarget(4, 4, opts);
  const main = make(4), small = [4, 8, 16].map(() => [make(0), make(0)]);
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const mat = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const color = c => new T.Color(c).convertSRGBToLinear(), u = v => ({ value: v });
  const bright = mat(BRIGHT, { t: u(null) }), blur = mat(BLUR, { t: u(null), d: u(new T.Vector2()) });
  const final = mat(FINAL, { t: u(main.texture), b0: u(small[0][0].texture), b1: u(small[1][0].texture), b2: u(small[2][0].texture), res: u(new T.Vector2()), center: u(new T.Vector2(.5, .5)), deep: u(color(cfg.main).lerp(color(cfg.deep), .55)), hot: u(color(cfg.main)), flashColor: u(color(cfg.hot)), bloom: u(cfg.post.bloom), vignette: u(0), edge: u(0), flash: u(0), split: u(0), shock: u(0), time: u(0), fade: u(1) });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(scene, camera); };
  return {
    target: main, uniforms: final.uniforms, parts: () => [[bright, blur, final].reduce((s, m) => s.add(new T.Mesh(quad.geometry, m)), new T.Scene()), camera],
    resize(w, h) { main.setSize(w, h); small.forEach((p, i) => p.forEach(t => t.setSize(Math.max(2, w >> (i + 2)), Math.max(2, h >> (i + 2))))); final.uniforms.res.value.set(w, h); },
    render(world, view) {
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(world, view); bright.uniforms.t.value = main.texture; pass(bright, small[0][0]);
      small.forEach(([a, b], i) => {
        blur.uniforms.t.value = i ? small[i - 1][0].texture : a.texture; blur.uniforms.d.value.set(1 / a.width, 0); pass(blur, b);
        blur.uniforms.t.value = b.texture; blur.uniforms.d.value.set(0, 1 / a.height); pass(blur, a);
      });
      pass(final, null);
    },
    dispose() { [main, ...small.flat()].forEach(t => t.dispose()); [bright, blur, final].forEach(m => m.dispose()); quad.geometry.dispose(); },
  };
}
