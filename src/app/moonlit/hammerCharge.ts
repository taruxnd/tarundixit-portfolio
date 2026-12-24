import * as T from "three";
import { beats, flash } from "./stormPlan";

// Hammer-local corona. Billboarding keeps the discharge visible even edge-on.
export function hammerCharge(tip: T.Object3D) {
  const power = { value: 0 },
    clock = { value: 0 };
  const arc = new T.Mesh(
    new T.PlaneGeometry(0.82, 0.82),
    new T.ShaderMaterial({
      uniforms: { power, clock },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
      premultipliedAlpha: true,
      vertexShader: `
        varying vec2 p;
        void main(){
          p=uv*2.-1.;
          vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
          center.xy+=position.xy*length(modelMatrix[0].xyz);
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader: `
        uniform float power,clock;
        varying vec2 p;
        float hash(float x){return fract(sin(x*35.2)*2311.51);}
        float kink(float x){return mix(hash(floor(x)),hash(floor(x)+1.),fract(x))-.5;}
        void main(){
          float r=length(p);
          if(r>1.)discard;
          float filaments=0.;
          for(int i=0;i<5;i++){
            float seed=float(i)*67.+floor(clock*12.+float(i)*.45);
            float angle=float(i)*1.25664+hash(seed)*1.3;
            vec2 dir=vec2(cos(angle),sin(angle));
            float x=dot(dir,p),y=dot(vec2(-dir.y,dir.x),p);
            float off=(kink(x*9.+seed)*.32+kink(x*31.+seed)*.105)*smoothstep(.04,.32,x);
            float d=abs(y-off);
            float fade=smoothstep(.04,.16,x)*(1.-smoothstep(.22+.33*hash(seed+5.),.93,x));
            filaments+=fade*(exp(-d*130.)+.26*exp(-d*29.));
          }
          vec3 cold=vec3(.13,.48,1.);
          vec3 c=cold*exp(-5.*r)*1.6+vec3(.82,.96,1.)*exp(-19.*r);
          c+=vec3(.52,.87,1.)*filaments*1.7;
          c*=power*(1.-smoothstep(.79,1.,r));
          gl_FragColor=vec4(c,min(.65,c.g*.52));
        }`,
    }),
  );
  arc.renderOrder = 16;
  arc.frustumCulled = false;
  arc.visible = false;
  tip.add(arc);
  let touched = -Infinity;
  const ease = T.MathUtils.smootherstep;
  return {
    tap(time: number) {
      touched = time;
    },
    update(t: number, a: number) {
      const dt = t - touched;
      const tap =
        dt < 0.76
          ? (0.42 + 0.58 * ease(dt, 0, 0.07)) * (1 - ease(dt, 0.08, 0.76))
          : 0;
      const charge =
        a < 0
          ? 0
          : (0.45 * ease(a, 0, 0.38) +
              0.28 * ease(a, 0.4, 1.4) +
              0.46 * flash(a)) *
            (1 - ease(a, beats.burst, beats.burst + 0.28));
      power.value = Math.max(tap, charge);
      arc.visible = power.value > 0.005;
      clock.value = t;
      return power.value;
    },
  };
}
