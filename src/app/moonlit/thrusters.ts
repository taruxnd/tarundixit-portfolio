import * as T from "three";

export const flightDuration = 5.4;
const ease = T.MathUtils.smootherstep;

// Fire builds before liftoff. A slower second burn brakes the descent.
export function flightAt(age: number, hoverHeight: number) {
  const active = ease(age, 0, 0.42) * (1 - ease(age, 4.96, flightDuration));
  const launch = ease(age, 0.36, 1.32);
  const burst = Math.max(0, (age - 1.56) / 1.02);
  const returnTime = Math.max(0, (3.85 - age) / 1.25);
  const lift =
    age < 2.6
      ? hoverHeight * launch + 9 * burst ** 2
      : hoverHeight * (1 - ease(age, 4.04, 4.95)) + 9 * returnTime ** 2;
  const air = ease(lift, 0, 1);
  const crouch =
    ease(age, 0.04, 0.29) * (1 - ease(age, 0.29, 0.54)) +
    0.78 * ease(age, 4.72, 4.98) * (1 - ease(age, 4.98, 5.37));
  const power =
    ease(age, 0.12, 0.4) *
    (1 - ease(age, 4.84, 5.13)) *
    (0.6 +
      0.4 * ease(age, 1.43, 1.82) * (1 - ease(age, 3.23, 3.94)) +
      0.22 * Math.exp(-((age - 4.68) ** 2) / 0.054));
  return {
    active,
    lift,
    air,
    crouch,
    power,
    drift: ease(age, 0.32, 1.55) * (1 - ease(age, 3.88, 4.94)),
  };
}

// Each jet follows its boot's local sole, including ankle pitch and banking.
export function thrusters(boots: T.Object3D[]) {
  const geometry = new T.PlaneGeometry(0.29, 1).translate(0, -0.44, 0);
  const uniforms = { clock: { value: 0 }, power: { value: 0 } };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    premultipliedAlpha: true,
    vertexShader: `
      varying vec2 p;
      uniform float power;
      void main(){
        p=vec2(uv.x*2.-1.,.94-uv.y);
        vec3 v=position;
        v.y*=.085+.5*power;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float power,clock;
      void main(){
        float y=max(p.y,0.);
        float ripple=sin(54.*y-33.*clock)+.45*sin(103.*y-52.*clock);
        float x=abs(p.x+.035*y*ripple);
        float width=.21*(1.-y)+.012*ripple+.012;
        float plume=exp(-x*x/(width*width))*smoothstep(-.05,0.,p.y)*(1.-smoothstep(.15,.88,y));
        float bloom=exp(-5.*length(vec2(x,2.7*p.y)));
        float mist=exp(-x*5.)*(1.-smoothstep(.0,.91,y))*smoothstep(-.05,.0,p.y);
        vec3 color=vec3(.15,.52,1.)*(mist+1.6*bloom)+vec3(.74,.95,1.)*plume*1.9;
        float fade=smoothstep(-.06,-.01,p.y)*(1.-smoothstep(.76,1.,x));
        vec3 light=color*power*1.55*fade;
        gl_FragColor=vec4(light,min(1.,light.g));
      }`,
  });
  material.forceSinglePass = true;
  const jets = boots.map((boot) => {
    const jet = new T.Mesh(geometry, material);
    jet.position.set(0, -0.05, 0.022);
    jet.visible = false;
    boot.add(jet);
    return jet;
  });
  return {
    update(t: number, power: number) {
      uniforms.clock.value = t;
      uniforms.power.value = power * (1 + 0.045 * Math.sin(37 * t));
      for (const jet of jets) jet.visible = power > 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
