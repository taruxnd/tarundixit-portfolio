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
        // Face the plume across the projected ankle axis even when the boot
        // turns sideways. The flame length still follows the sole in 3D.
        vec4 at=modelViewMatrix*vec4(0.,position.y*(.085+.5*power),0.,1.);
        vec2 axis=modelViewMatrix[1].xy;
        float span=length(axis);
        vec2 across=span>.0001?vec2(axis.y,-axis.x)/span:vec2(1.,0.);
        at.xy+=across*position.x*length(modelViewMatrix[0].xyz);
        gl_Position=projectionMatrix*at;
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float power,clock;
      void main(){
        float y=max(p.y,0.);
        // Hot nozzle, pressure diamonds and a turbulent, translucent exhaust.
        float phase=clock*18.+gl_FragCoord.x*.012;
        float eddy=sin(32.*y-phase)+.40*sin(63.*y-phase*1.9)+.23*sin(127.*y-phase*2.7);
        float x=abs(p.x+.042*y*eddy);
        float cells=.5+.5*cos(35.*y-2.*sin(phase*.3));
        float radius=.165*(1.-.58*y)+.032*cells+.022*eddy*y;
        float core=exp(-pow(x/max(radius,.038),2.))*(1.-smoothstep(.04,.72,y));
        float exhaust=exp(-x*(5.8-2.5*y))*(1.-smoothstep(.12,.94,y));
        float flare=exp(-6.8*length(vec2(x*.68,2.4*p.y)));
        float heat=exp(-x*14.)*pow(cells,4.)*(1.-smoothstep(.08,.58,y));
        vec3 color=vec3(.11,.42,1.)*exhaust+vec3(.44,.85,1.)*core;
        color+=vec3(.94,.99,1.)*(core*.72+heat*.86+flare*1.7);
        float fade=smoothstep(-.055,.008,p.y)*(1.-smoothstep(.66,1.,x));
        vec3 light=color*power*1.32*fade;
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
