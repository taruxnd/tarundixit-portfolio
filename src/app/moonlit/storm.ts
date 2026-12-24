import * as T from "three";
import { createSeededRandom } from "@/components/hero-garden/plants";
import { lettering } from "./lettering";
import { beats, flash, strikes } from "./stormPlan";

// Loaded the first time someone reaches for Thor. Everything lives in the
// camera's own space: x from -width/2 to width/2, y from -1.25 to 8.75.
const { lerp, clamp, smootherstep: ease } = T.MathUtils;
const top = 8.75;
const meet = new T.Vector2(0, 4.62);

const noise = `
float hash(float n){return fract(sin(n)*43758.5453);}
float wave(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hash(i),hash(i+1.),f)*2.-1.;}
float rough(float x){return wave(x)*.55+wave(x*2.3+7.)*.28+wave(x*5.1+3.)*.17;}
`;
/** Adds light. A low alpha keeps the meadow behind it visible. */
const glow = (
  vertexShader: string,
  fragmentShader: string,
  uniforms: Record<string, T.IUniform>,
) =>
  new T.ShaderMaterial({
    vertexShader,
    fragmentShader: noise + fragmentShader,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: T.AdditiveBlending,
  });

/**
 * One side of the clash, from a hero to the point where the beams meet. All of
 * its light fades with distance from the beam itself, so its plane never shows.
 */
function beam(age: T.IUniform<number>, electric: boolean) {
  const uniforms = {
    age,
    from: { value: new T.Vector2() },
    to: { value: new T.Vector2() },
    grow: { value: 0 },
    power: { value: 0 },
  };
  const material = glow(
    `uniform vec2 from,to;varying vec2 at;varying float span;
    void main(){
      vec2 d=to-from;span=length(d);d/=max(span,.001);
      at=vec2(mix(-.8,span+.8,uv.x),(uv.y*2.-1.)*.8);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(from+d*at.x+vec2(-d.y,d.x)*at.y,0.,1.);
    }`,
    `uniform float age,grow,power;varying vec2 at;varying float span;
    void main(){
      float s=at.x,past=s-clamp(s,0.,min(grow,1.)*span);
      float near=length(vec2(past,at.y)),u=clamp(s/span,0.,1.);
      vec3 light=vec3(0.);
      ${
        electric
          ? `float held=pow(max(0.,sin(3.14159*u)),.66),jump=floor(age*12.);
      float surge=pow(.5+.5*cos(8.*s-32.*age),6.);
      float axis=.032*held*rough(s*4.-age*9.);
      float channel=length(vec2(past,at.y-axis));
      float width=.048+.031*held+.012*surge;
      light+=vec3(.06,.33,1.)*exp(-channel*5.4)*(.76+surge*.36);
      light+=vec3(.2,.72,1.)*exp(-channel*12.)*1.15;
      light+=vec3(.88,.98,1.)*(1.-smoothstep(.008,width,channel))*1.65;
      for(int i=0;i<5;i++){
        float k=float(i),reach=(i==0?.18:.2+.09*k)*held;
        float y=rough(s*(1.5+.35*k)+hash(jump+k*9.)*40.+age*2.)*reach;
        y+=wave(s*26.+jump+k)*held*.035;
        float d=length(vec2(past,at.y-y)),w=i==0?1.:.34*step(.32,hash(jump*1.7+k));
        light+=w*(vec3(.2,.42,1.)*.034/(d+.03)+vec3(.75,.88,1.)*(1.-smoothstep(0.,i==0?.036:.016,d))*1.5);
      }`
          : `float swell=1.27+.12*sin(s*5.-age*22.);
      light+=vec3(1.,.96,.78)*smoothstep(.08*swell,.02,near)*1.4;
      light+=vec3(1.,.56,.12)*(.058/(near+.05));
      for(int i=0;i<2;i++){
        float twist=s*3.4-age*13.+float(i)*3.1416;
        float d=length(vec2(past,at.y-.15*sin(twist)*min(1.,u*6.)));
        light+=vec3(1.,.7,.24)*(.012/(d+.018))*(.6+.4*cos(twist));
      }`
      }
      float fade=1.-smoothstep(.09,.76,near);
      light*=power*fade*fade;
      gl_FragColor=vec4(light,min(.75,light.g*.6));
    }`,
    uniforms,
  );
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

const billboard = `uniform vec2 at;uniform float size;varying vec2 p;
void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(at+p*size,0.,1.);}`;

/** Where the beams meet: electric on Thor's side, golden on Iron Man's. */
function core(age: T.IUniform<number>) {
  const uniforms = {
    age,
    at: { value: meet.clone() },
    size: { value: 4.4 },
    power: { value: 0 },
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    glow(
      billboard,
      `uniform float age,power;varying vec2 p;
      void main(){
        float r=length(p),a=atan(p.y,p.x);
        float rays=pow(.5+.5*rough(a*5.+3.*sin(age*.8)),3.)*pow(.5+.5*rough(a*13.-age*2.+9.),2.);
        vec3 tint=mix(vec3(.36,.5,1.),vec3(1.,.5,.22),smoothstep(-.6,.6,cos(a)));
        // Blue and gold meet through a soft rose, never green.
        tint=mix(tint,vec3(.92,.7,.8),.85*(1.-smoothstep(.1,.75,abs(cos(a)))));
        vec3 light=vec3(1.,.97,.88)*.028/(r*r+.012);
        light+=tint*(.05/(r+.05))*1.1;
        light+=mix(tint,vec3(1.,.8,.45),.4)*rays*2.6*exp(-3.6*r)*smoothstep(.02,.12,r);
        light*=power*smoothstep(1.,.35,r);
        // Bright light turns white evenly instead of clipping one colour first.
        float most=max(light.r,max(light.g,light.b))+.0001,held=1.-exp(-1.25*most);
        light=mix(light*held/most,vec3(held),smoothstep(.35,2.2,most));
        gl_FragColor=vec4(light,min(.85,light.g*.55));
      }`,
      uniforms,
    ),
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** The charge gathering in the hammer and in Iron Man's palm. */
function charge(age: T.IUniform<number>, color: string) {
  const uniforms = {
    age,
    at: { value: new T.Vector2() },
    size: { value: 0.8 },
    power: { value: 0 },
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    glow(
      billboard,
      `uniform float age,power;varying vec2 p;
      void main(){
        float r=length(p),a=atan(p.y,p.x);
        float spokes=pow(.5+.5*rough(a*4.+floor(age*17.)*3.7),4.);
        vec3 light=${color}*(.05/(r+.06)+spokes*1.3*exp(-4.5*r))+vec3(1.)*.004/(r*r+.008);
        light*=power*smoothstep(1.,.3,r);
        gl_FragColor=vec4(light,min(.7,light.g*.5));
      }`,
      uniforms,
    ),
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Sparks fly out of the burst, write the words, then fall and go out. */
function sparks(age: T.IUniform<number>, width: number, pixels: number) {
  const random = createSeededRandom(2412);
  const words = lettering();
  const sheet = Math.min(8.6, width * 0.52);
  const loose = 620;
  // Two sparks share each dot: one crisp, one slightly astray for the glow.
  const count = words.length * 2 + loose;
  const seed = new Float32Array(count * 4),
    target = new Float32Array(count * 3),
    land = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = random();
    const n = i >> 1;
    const word = words[n];
    if (word) {
      const stray = i % 2 ? 0.05 : 0.008;
      target[i * 3] = word.x * sheet + (random() - 0.5) * stray;
      target[i * 3 + 1] = 4.55 + word.y * sheet + (random() - 0.5) * stray;
      target[i * 3 + 2] = n / words.length;
    } else target[i * 3 + 2] = -1;
    land[i * 2] = (target[i * 3] || 0) * 1.25 + (random() - 0.5) * 1.6;
    land[i * 2 + 1] = 0.4 + random() * 1.2;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(target, 3));
  geometry.setAttribute("seed", new T.BufferAttribute(seed, 4));
  geometry.setAttribute("land", new T.BufferAttribute(land, 2));
  const material = glow(
    `uniform float age,pixels;uniform vec2 meet;attribute vec4 seed;attribute vec2 land;
    varying float light;varying float cool;
    ${noise}
    float ease(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*x*(x*(x*6.-15.)+10.);}
    void main(){
      float t=age-${beats.burst.toFixed(2)},word=step(0.,position.z);
      float a=seed.x*6.2832,far=.6+4.6*seed.y*seed.y+1.6*seed.z;
      vec2 fly=meet+vec2(cos(a)*1.25,sin(a)*.8)*far*(1.-exp(-2.6*t));
      fly.y-=.17*t*t;
      fly+=.16*vec2(wave(t*1.7+seed.w*50.),wave(t*1.5+seed.y*70.))*min(t,1.);
      // Written in the order a pen would.
      float start=.8+1.75*position.z+.25*seed.w,go=word*ease(start,start+1.,t);
      vec2 p=mix(fly,position.xy,go);
      p+=vec2(-sin(a),cos(a))*.42*sin(3.1416*go);
      p+=.009*vec2(sin(age*3.+seed.x*40.),cos(age*2.6+seed.y*40.))*go;
      float leave=${(beats.settle - beats.burst).toFixed(2)}+.6*seed.z;
      float fall=word*ease(leave,leave+1.3+.4*seed.w,t);
      p.x=mix(p.x,land.x,fall)+.5*sin(6.2832*fall+a)*sin(3.1416*fall);
      p.y=mix(p.y,land.y,fall*fall*(1.6-.6*fall));
      float twinkle=.72+.28*sin(age*(2.+4.*seed.y)+seed.w*30.);
      float written=go*(1.-fall);
      light=mix(1.5*exp(-.75*t),1.05*twinkle,go);
      // They burn out in the air, before they reach the garden.
      light*=1.-smoothstep(.12,.62,fall);
      light*=smoothstep(0.,.05,t);
      light*=mix(1.-smoothstep(1.2,3.4,t+seed.w),1.,word);
      cool=step(.5,-cos(a))*step(seed.w,.55)*(1.-smoothstep(.2,1.3,t));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,-32.,1.);
      gl_PointSize=pixels*(.1+.07*seed.z)*mix(1.45,mix(.92,1.35,fall),max(go,fall))*(1.+.12*written);
    }`,
    `varying float light;varying float cool;
    void main(){
      float d=length(gl_PointCoord-.5)*2.;
      if(d>1.||light<.004)discard;
      vec3 c=mix(vec3(1.,.55,.13),vec3(.35,.6,1.),cool)*exp(-4.6*d)*1.15;
      c+=vec3(1.,.93,.72)*smoothstep(.3,.05,d);
      c*=light*smoothstep(1.,.6,d);
      gl_FragColor=vec4(c,min(.8,c.g*.7));
    }`,
    { age, pixels: { value: pixels }, meet: { value: meet } },
  );
  material.depthTest = true;
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

function snow(age: T.IUniform<number>, width: number, pixels: number) {
  const random = createSeededRandom(77);
  const count = Math.round(width * 13);
  const seed = new Float32Array(count * 3).map(() => random());
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(seed, 3));
  const points = new T.Points(
    geometry,
    glow(
      `uniform float age,pixels;varying float light;
      void main(){
        float t=age-${(beats.burst + 0.4).toFixed(2)};
        float y=9.+position.y*8.-(.75+.75*position.z)*max(t,0.);
        y+=10.5*floor(max(0.,-1.4-y)/10.5+step(y,-1.4));
        float x=(position.x-.5)*${(width * 1.05).toFixed(2)}+.3*sin(t*.8+position.z*30.);
        light=(.3+.5*position.z)*smoothstep(0.,.6,t)*(1.-smoothstep(${(beats.settle - beats.burst).toFixed(2)},${(beats.home - beats.burst).toFixed(2)},t));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,0.,1.);
        gl_PointSize=pixels*(.035+.05*position.z*position.z);
      }`,
      `varying float light;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float a=light*smoothstep(1.,.25,d);
        gl_FragColor=vec4(vec3(.9,.95,1.)*a,a);
      }`,
      { age, pixels: { value: pixels } },
    ),
  );
  points.frustumCulled = false;
  return points;
}

/** Petals torn loose by each take-off, then by the burst above the meadow. */
function petals(age: T.IUniform<number>, width: number) {
  const random = createSeededRandom(505);
  const each = 38,
    count = each * 2 + 46;
  const geometry = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1, 1);
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.attributes.position);
  geometry.setAttribute("uv", quad.attributes.uv);
  const seed = new Float32Array(count * 4),
    from = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = random();
    const who = i < each ? 0 : i < each * 2 ? 1 : 2;
    const x = (random() - 0.5) * width * 0.8;
    // Origin, start, and whose take-off this belongs to.
    from.set(
      who === 2
        ? [x, 0.35 + 6.2 * (x / width) ** 2, beats.burst + 0.08, 2]
        : [(random() - 0.5) * 0.9, random() * 0.25, who ? 0.86 : 0.6, who],
      i * 4,
    );
  }
  geometry.setAttribute("seed", new T.InstancedBufferAttribute(seed, 4));
  geometry.setAttribute("from", new T.InstancedBufferAttribute(from, 4));
  geometry.instanceCount = count;
  const uniforms = {
    age,
    thor: { value: new T.Vector2() },
    iron: { value: new T.Vector2() },
  };
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `uniform float age;uniform vec2 thor,iron;attribute vec4 seed,from;varying vec2 p;varying vec4 tint;
      void main(){
        p=uv*2.-1.;
        float t=age-from.z-seed.w*.12;
        vec2 o=from.xy+(from.w<.5?thor:from.w<1.5?iron:vec2(0.));
        float out_=from.w<1.5?sign(from.x)*(.6+2.6*seed.x):(from.x)*.12+(seed.x-.5)*1.4;
        vec2 v=vec2(out_,1.5+2.7*seed.y);
        float slow=(1.-exp(-1.7*t))/1.7;
        o+=v*slow+vec2(.22*sin(t*2.6+seed.z*20.),-.2*t*t);
        float spin=seed.z*6.28+t*(2.+3.*seed.x),roll=cos(t*(3.+3.*seed.y)+seed.w*6.);
        float s=.055+.055*seed.w;
        vec2 q=vec2(p.x*s,p.y*s*.62*(.25+.75*abs(roll)));
        q=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*q;
        float show=step(0.,t)*(1.-smoothstep(2.4,3.8,t+seed.x*.6));
        vec3 c=seed.z<.55?vec3(1.,.76,.1):seed.z<.82?vec3(1.,.98,.92):vec3(1.,.52,.07);
        tint=vec4(c*(.7+.3*abs(roll)),show);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(o+q,0.,1.);
        if(show<=0.)gl_Position=vec4(2.,2.,2.,1.);
      }`,
      fragmentShader: `varying vec2 p;varying vec4 tint;
      void main(){
        float edge=length(vec2(p.x,p.y*(1.25+.5*p.x)));
        gl_FragColor=vec4(tint.rgb*(1.-.18*p.x),tint.a*(1.-smoothstep(.8,1.,edge)));
      }`,
    }),
  );
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

type Bolt = { trunk: Path2D; limbs: Path2D; twigs: Path2D };

/** Forked lightning, drawn behind the meadow so only the night is lit. */
function lightning(canvas: HTMLCanvasElement, width: number, w: number, h: number) {
  const ratio = Math.min(devicePixelRatio, 1.5);
  const ctx = canvas.getContext("2d")!;
  const random = createSeededRandom(911);
  const px = (x: number) => (x / width + 0.5) * w,
    py = (y: number) => ((top - y) / 10) * h;
  function bolt(x0: number, y0: number, x1: number, y1: number): Bolt {
    const made = { trunk: new Path2D(), limbs: new Path2D(), twigs: new Path2D() };
    const grow = (ax: number, ay: number, bx: number, by: number, level: number) => {
      let points = [ax, ay, bx, by];
      let sway = Math.hypot(bx - ax, by - ay) * 0.17;
      while (sway > 1.6) {
        const next = [points[0], points[1]];
        for (let i = 2; i < points.length; i += 2) {
          const [x, y, u, v] = points.slice(i - 2, i + 2);
          const long = Math.hypot(u - x, v - y) || 1;
          const off = (random() - 0.5) * 2 * sway;
          next.push((x + u) / 2 - ((v - y) / long) * off, (y + v) / 2 + ((u - x) / long) * off, u, v);
        }
        points = next;
        sway *= 0.52;
      }
      const path = level === 0 ? made.trunk : level === 1 ? made.limbs : made.twigs;
      path.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
      if (level === 2) return;
      const forks = level ? 2 : 6;
      for (let k = 0; k < forks; k++) {
        const u = (k + 0.2 + random() * 0.7) / forks;
        const i = Math.floor((u * (points.length / 2 - 1))) * 2;
        const angle = Math.atan2(by - ay, bx - ax) + (random() < 0.5 ? -1 : 1) * (0.35 + random() * 0.6);
        const reach = Math.hypot(bx - ax, by - ay) * (level ? 0.35 : 0.26) * (0.6 + random() * 0.8) * (1.15 - 0.4 * u);
        grow(points[i], points[i + 1], points[i] + Math.cos(angle) * reach, points[i + 1] + Math.sin(angle) * reach, level + 1);
      }
    };
    grow(px(x0), py(y0), px(x1), py(y1), 0);
    return made;
  }
  // Build the return stroke in a canonical vertical frame. Pin both ends
  // every frame as the hammer rises, preserving the jagged path in between.
  const leaders = Array.from({length: 6}, () => bolt(0, top, 0, top-4));
  function feed(age:number,tip:T.Vector3,energy:number){
    const x=px(tip.x), y=py(tip.y);
    const unit=h/10;
    const origin=px(-width*.245)+unit*.24*Math.sin(age*1.7);
    const pressure=flash(age);
    const phase=Math.floor(age*3.3);
    const channel=leaders[phase%leaders.length];
    const radius=unit*2.4;
    const clouds=ctx.createRadialGradient(origin,0,0,origin,0,radius);
    clouds.addColorStop(0,`rgba(147,205,255,${energy*(.34+.3*pressure)})`);
    clouds.addColorStop(.32,`rgba(64,122,220,${energy*.23})`);
    clouds.addColorStop(1,'rgba(35,67,172,0)');
    ctx.fillStyle=clouds;
    ctx.fillRect(origin-radius,0,radius*2,radius);
    ctx.save();
    ctx.translate(origin,0);
    ctx.transform(1,0,(x-origin)/(4*unit),Math.max(.12,y/(4*unit)),0,0);
    ctx.translate(-w/2,0);
    // A soft column of ionised air surrounds a much narrower hot channel.
    const intensity=energy*(.78+.22*pressure+.06*Math.sin(age*23));
    const breadth=clamp(unit/80,.7,1.6);
    for(const [path,weight] of [[channel.twigs,.16],[channel.limbs,.34],[channel.trunk,1]] as const){
      ctx.globalAlpha=clamp(intensity*Math.sqrt(weight),0,1);
      ctx.lineWidth=weight*breadth*32;
      ctx.strokeStyle="rgba(43,95,255,.13)";
      ctx.stroke(path);
      ctx.lineWidth=weight*breadth*12;
      ctx.strokeStyle="rgba(44,156,255,.43)";
      ctx.stroke(path);
      ctx.lineWidth=weight*breadth*5.5;
      ctx.strokeStyle="#92deff";
      ctx.stroke(path);
      ctx.lineWidth=weight*breadth*2.8;
      ctx.strokeStyle="white";
      ctx.stroke(path);
    }
    ctx.restore();
  }
  const drawn = new Map<number, Bolt[]>();
  let clean = true;
  /** `tip` is the hammer. Early strikes run through it, later ones roam. */
  function draw(age: number, tip: T.Vector3) {
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    const current = ease(age,.48,1.22)*(1-ease(age,4.77,5.53));
    const live = strikes.map((at, i) => [i, age - at] as const).filter(([, since]) => since >= 0 && since < 0.8);
    // Small arcs keep crackling in the dark between strikes.
    const arcs: number[] = [];
    for (let n = Math.floor(age / 0.16), k = 0; k < 3; k++)
      if ((n - k) * 0.16 > strikes[0] && (n - k) * 0.16 < beats.burst - 0.1) arcs.push(n - k);
    if (!current && !live.length && !arcs.length && clean) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    clean = !current && !live.length && !arcs.length;
    ctx.globalCompositeOperation = "lighter";
    ctx.lineJoin = "round";
    if(current) feed(age,tip,current);
    for (const n of arcs) {
      let [arc] = drawn.get(-n) ?? [];
      if (!arc) {
        const x = (random() - 0.5) * width * 0.96,
          y = 2.6 + random() * 6,
          angle = random() * 6.283,
          far = 1 + random() * 1.8;
        arc = bolt(x, y, x + Math.cos(angle) * far, y + Math.sin(angle) * far * 0.7);
        drawn.set(-n, [arc]);
      }
      const light = 0.42 * (1 - (age - n * 0.16) / 0.48);
      for (const [path, wide] of [[arc.trunk, 1], [arc.limbs, 0.55]] as const) {
        ctx.strokeStyle = `rgba(80,130,255,${0.3 * light})`;
        ctx.lineWidth = 5 * wide;
        ctx.stroke(path);
        ctx.strokeStyle = `rgba(214,229,255,${light})`;
        ctx.lineWidth = 1.2 * wide;
        ctx.stroke(path);
      }
    }
    for (const [i, since] of live) {
      let bolts = drawn.get(i);
      if (!bolts) {
        const half = width / 2;
        const edge = () => (random() - 0.5) * width * 0.9;
        // Keep the charge on the edges while the headline is still present.
        bolts = i < 6
          ? [bolt(half * .68, top + .2, half * (.64 + random() * .35), 2 + random() * 3),
             bolt(-half * .53, top + .2, -half - .2, 4 + random() * 3)]
          : [bolt(0, meet.y, edge(), top + .2),
             bolt(0, meet.y, (i % 2 ? 1 : -1) * half * (.7 + random() * .4), 2 + random() * 6.4)];
        drawn.set(i, bolts);
      }
      // One stroke, a breath, then the afterglow.
      const spark = since < 0.07 ? 1 : since < 0.12 ? 0.45 : 0.95 * Math.exp(-5 * (since - 0.12));
      const soft = i < 6 ? 0.65 : 0.52;
      for (const [k, { trunk, limbs, twigs }] of bolts.entries()) {
        const light = spark * soft * (k ? 0.85 : 1);
        for (const [path, wide] of [[trunk, 1], [limbs, 0.6], [twigs, 0.36]] as const) {
          ctx.strokeStyle = `rgba(56,104,255,${0.13 * light})`;
          ctx.lineWidth = 17 * wide;
          ctx.stroke(path);
          ctx.strokeStyle = `rgba(96,150,255,${0.34 * light})`;
          ctx.lineWidth = 6 * wide;
          ctx.stroke(path);
          ctx.strokeStyle = `rgba(232,242,255,${0.95 * light})`;
          ctx.lineWidth = 2.1 * wide;
          ctx.stroke(path);
        }
      }
      const x = px(i < 6 ? tip.x : 0),
        y = py(i < 6 ? tip.y : meet.y);
      const haze = ctx.createRadialGradient(x, y, 0, x, y, w * 0.62);
      haze.addColorStop(0, `rgba(84,116,205,${0.26 * spark * soft})`);
      haze.addColorStop(0.4, `rgba(44,64,132,${0.13 * spark * soft})`);
      haze.addColorStop(1, "rgba(20,34,90,0)");
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);
    }
  }
  return {
    draw,
    clear() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawn.clear();
      clean = true;
    },
  };
}

export type StormView = {
  camera: T.Camera;
  width: number;
  /** The canvas in CSS pixels, and drawing-buffer pixels per unit. */
  w: number;
  h: number;
  pixels: number;
  sky: HTMLCanvasElement;
  light: HTMLElement;
};

export function createStorm({ camera, width, w, h, pixels, sky, light }: StormView) {
  const age = { value: 0 };
  const group = new T.Group();
  group.position.z = -5;
  group.visible = false;
  camera.add(group);
  const bolt = beam(age, true),
    ray = beam(age, false),
    burst = core(age),
    hammer = charge(age, "vec3(.36,.6,1.)"),
    repulsor = charge(age, "vec3(1.,.6,.18)"),
    loose = petals(age, width),
    words = sparks(age, width, pixels);
  [loose.mesh, snow(age, width, pixels), hammer.mesh, repulsor.mesh, bolt.mesh, ray.mesh, burst.mesh, words].forEach(
    (part, i) => {
      part.renderOrder = 20 + i;
      group.add(part);
    },
  );
  const bolts = lightning(sky, width, w, h);

  /** `tip` and `palm` are where each beam starts, in camera space. */
  function update(a: number, tip: T.Vector3, palm: T.Vector3, feet: [T.Vector3, T.Vector3]) {
    const on = a >= 0 && a < beats.end;
    if (on !== group.visible) {
      group.visible = on;
      sky.hidden = light.hidden = !on;
      if (!on) bolts.clear();
    }
    if (!on) return;
    age.value = a;
    loose.uniforms.thor.value.set(feet[0].x, feet[0].y);
    loose.uniforms.iron.value.set(feet[1].x, feet[1].y);
    bolts.draw(a, tip);
    // The night itself turns stormy, and clears with the burst.
    const gloom = 0.4 * ease(a, 0.5, 2.2) * (1 - 0.45 * ease(a, 5, 6)) * (1 - ease(a, beats.burst, beats.burst + 0.8));
    sky.style.backgroundColor = `rgba(19,27,66,${gloom.toFixed(2)})`;

    const clash = ease(a, beats.clash, beats.clash + 0.12) * (1 - ease(a, beats.burst, beats.burst + 0.22));
    const reach = ease(a, beats.clash, beats.clash + 0.24);
    const strain = ease(a, beats.clash, beats.burst);
    // Neither quite wins: the meeting point shifts between them.
    const slide = 0.34 * Math.sin((a - beats.clash) * 2.1) * (1 - strain);
    burst.uniforms.at.value.set(slide, meet.y);
    for (const [side, from] of [[bolt, tip], [ray, palm]] as const) {
      side.mesh.visible = clash > 0;
      side.uniforms.from.value.set(from.x, from.y);
      side.uniforms.to.value.set(slide, meet.y);
      side.uniforms.grow.value = reach;
      side.uniforms.power.value = clash * (0.8 + 0.35 * strain);
    }
    const flare = a > beats.burst ? Math.exp(-3.4 * (a - beats.burst)) : 0;
    burst.uniforms.power.value =
      ease(a, beats.clash + 0.2, beats.clash + 0.45) * (0.45 + 0.75 * strain) * (a < beats.burst ? 1 + 0.08 * Math.sin(a * 47) : 0) +
      2.6 * flare;
    burst.uniforms.size.value = lerp(2.6, 4.3, strain) + (a > beats.burst ? 4.6 * (1 - flare) : 0);
    burst.mesh.visible = burst.uniforms.power.value > 0.004;

    const release = 1 - ease(a, beats.burst, beats.burst + 0.3);
    hammer.uniforms.at.value.set(tip.x, tip.y);
    hammer.uniforms.power.value = (0.28 * ease(a, 0.25, 0.9) + 0.32 * ease(a, 1.5, 2.4) + 0.8 * flash(a)) * release;
    hammer.uniforms.size.value = 0.7 + 0.5 * ease(a, 2, 5);
    repulsor.uniforms.at.value.set(palm.x, palm.y);
    repulsor.uniforms.power.value = 0.95 * ease(a, beats.clash - .2, beats.clash) * release;
    repulsor.uniforms.size.value = 0.35 + 0.52 * clash;

    // Dodging lifts the flowers and leaves the black sky black.
    const warm = clamp((a - 5.2) * 3, 0, 1);
    const shine = warm
      ? Math.max(0.2 * clash * (0.6 + 0.4 * strain) + 0.16 * flash(a), 0.62 * flare)
      : 0.36 * flash(a);
    light.style.opacity = shine.toFixed(3);
    const tone = warm ? "warm" : "cold";
    if (light.dataset.tone !== tone) light.dataset.tone = tone;
  }
  return {
    group,
    update,
    dispose() {
      group.removeFromParent();
      sky.hidden = light.hidden = true;
      bolts.clear();
      for (const part of group.children as T.Mesh<T.BufferGeometry, T.Material>[]) {
        part.geometry.dispose();
        part.material.dispose();
      }
    },
  };
}
export type Storm = ReturnType<typeof createStorm>;
