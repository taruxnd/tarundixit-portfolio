import { stormAudio } from "./stormAudio";
import { watering } from "./watering";
import { flightAt, flightDuration } from "./thrusters";
import * as T from "three";
import { createSeededRandom } from "@/components/hero-garden/plants";
import { group, oval } from "./walker";
import { loadArmor, type Act, stride, suitHeight } from "./armor";
type Armor = Awaited<ReturnType<typeof loadArmor>>;
import { skyDetails } from "./skyDetails";
import { loadVergeTextures, road } from "./garden";
import { loadThor, workshop, type Thor } from "./workshop";
import { beats, flyer } from "./stormPlan";
import { gym, sag, workout } from "./pullups";
import type { Storm } from "./storm";

function night(sky: HTMLCanvasElement, w: number, h: number) {
  sky.width = w;
  sky.height = h;
  const ctx = sky.getContext("2d")!,
    rand = createSeededRandom(6321);
  ctx.fillStyle = "#090809";
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 4700; i++) {
    ctx.fillStyle = "rgba(255,250,220," + rand() * 0.72 + ")";
    ctx.beginPath();
    ctx.arc(w * rand(), h * rand(), rand() * 1.12, 0, Math.PI * 2);
    ctx.fill();
  }
  const x = w * 0.9,
    y = h * 0.137,
    r = Math.min(w * 0.056, h * 0.047);
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
  glow.addColorStop(0, "#ffbd69ad");
  glow.addColorStop(0.3, "#f9b36538");
  glow.addColorStop(1, "#ffa44600");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  // Keep the halo in sky space. The two hemispheres share a border so
  // their surface markings join continuously when the limb turns into view.
  const atlas = document.createElement("canvas");
  const size = Math.ceil(2 * r) + 8;
  atlas.width = 2 * size;
  atlas.height = size;
  const surface = atlas.getContext("2d")!;
  const cx = 4 + (x % 1) + Math.floor(r);
  const cy = 4 + (y % 1) + Math.floor(r);
  surface.fillStyle = "#ffebc7";
  surface.fillRect(0, 0, size, size);
  surface.translate(cx, cy);
  for (let i = 0; i < 1700; i++) {
    const a = rand() * 6.28,
      b = rand() * r;
    surface.fillStyle = i % 2 ? "#ffd38730" : "#ad68340e";
    surface.beginPath();
    surface.arc(
      b * Math.sin(a),
      b * Math.cos(a),
      rand() ** 3 * r * 0.17,
      0,
      6.29,
    );
    surface.fill();
  }
  surface.resetTransform();
  surface.drawImage(atlas, 0, 0, size, size, size, 0, size, size);
  // Vary the far side without painting over the common outer rim.
  for (let i = 0; i < 460; i++) {
    const a = rand() * Math.PI * 2;
    const b = Math.sqrt(rand()) * r * 0.79;
    surface.fillStyle = i % 2 ? "#ffedbc40" : "#ab644017";
    surface.beginPath();
    surface.arc(
      size + cx + b * Math.cos(a),
      cy + b * Math.sin(a),
      rand() ** 2 * r * 0.16,
      0,
      Math.PI * 2,
    );
    surface.fill();
  }

  const map = new T.CanvasTexture(atlas);
  map.colorSpace = T.SRGBColorSpace;
  const radius = (10 * r) / h;
  const globe = new T.Group();
  // Orthographic UVs preserve the original crater positions at rest.
  const material = new T.MeshBasicMaterial({ map, toneMapped: false });
  for (const side of [0, 1]) {
    const hemisphere = new T.SphereGeometry(
      radius,
      48,
      48,
      side * Math.PI,
      Math.PI,
    );
    const { position, uv } = hemisphere.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(
        i,
        (side * size + cx + (position.getX(i) * h) / 10) / atlas.width,
        1 - (cy - (position.getY(i) * h) / 10) / size,
      );
    }
    globe.add(new T.Mesh(hemisphere, material));
  }
  globe.position.set(((x - w / 2) * 10) / h, 8.75 - (y * 10) / h, -20);
  return { globe, map };
}
function build(
  w: number,
  h: number,
  sky: HTMLCanvasElement,
  textures: T.Texture[],
) {
  const scene = new T.Scene(),
    width = (w / h) * 10;

  const camera = new T.OrthographicCamera(
    -width / 2,
    width / 2,
    8.75,
    -1.25,
    0.1,
    80,
  );
  camera.position.set(0, 3, 20);
  camera.lookAt(0, 0, 0);
  const { globe, map } = night(sky, w, h);
  scene.add(camera);
  camera.add(globe);
  const rim = new T.DirectionalLight(0xffae50, 5.7);
  rim.position.set(-2, 4, -4);
  const key = new T.DirectionalLight(0xffe1ba, 2.25);
  key.position.set(4, 5, 3);
  scene.add(rim, key, new T.HemisphereLight(0xfff4ee, 0xe29d76, 1.19));
  const details = skyDetails(scene, width);
  const path = group(scene, 0, -0.06);
  const trail = road(path, width, textures);
  const character = group(path);
  let armor: Armor | undefined;
  const beeScale = Math.min(0.97, width * 0.135);
  const scale = beeScale * 0.79;
  character.scale.setScalar(scale);
  const shade = new T.Mesh(
    new T.PlaneGeometry(1.92 * scale, 0.21 * scale),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 coord; void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 coord;void main(){gl_FragColor=vec4(.045,.017,.006,.83*(1.-smoothstep(.06,.5,length(coord-.5))));}",
    }),
  );
  path.add(shade);
  const bee = group(scene);
  oval(bee, 0x25170c, 0, 0, 0, 0.196, 0.128, 0.131);
  for (const x of [-0.073, 0.057])
    oval(bee, 0xffbd11, x, 0, 0, 0.051, 0.135, 0.137);
  oval(bee, 0x1b1211, -0.16, 0.038, 0, 0.104, 0.11, 0.11);
  const wings = [-1, 1].map((s) => {
    const joint = group(bee, 0, 0.09, 0);
    const wing = oval(
      joint,
      0xffebbd,
      0.06,
      0.107,
      s * 0.058,
      0.069,
      0.15,
      0.018,
    );
    wing.material.transparent = true;
    wing.material.opacity = 0.75;
    return joint;
  });
  bee.scale.setScalar(beeScale);
  const rand = createSeededRandom(42);
  // Identical additive quads share one draw without changing their paths.
  const lights = new T.InstancedMesh(
    new T.PlaneGeometry(0.28, 0.28),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader:
        "varying vec2 coord; void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 coord;void main(){float d=length(coord-.5);gl_FragColor=vec4(1.,.48+.45*exp(-30.*d),.14,exp(-10.*d)+1.-smoothstep(.0,.08,d));}",
    }),
    38,
  );
  lights.instanceMatrix.setUsage(T.DynamicDrawUsage);
  lights.frustumCulled = false;
  scene.add(lights);
  const transform = new T.Matrix4();
  const motes = Array.from({ length: lights.count }, () => {
    const x = (rand() - 0.5) * width;
    return {
      x,
      y: 0.63 + rand() * 1.22 + 7 * (x / width) ** 2,
      phase: rand() * 6.28,
    };
  });
  // Around Thor, the drifting lights stay behind him at the same screen height.
  const behind = (x: number) => !!yard && x < corner + 1.7;
  const target = width * (width < 7 ? 0.245 : 0.285);
  const cycles = Math.round((target * 2) / (scale * stride));
  const facing = 1.12;
  const span = (cycles * scale * stride * Math.sin(facing)) / 2;
  const ramp = 0.62;
  const duration = cycles / 0.765 + ramp;
  const shower = watering(path, scale * suitHeight);
  // Thor builds below the lantern. Portrait screens have no room for him.
  const corner = -width / 2 + Math.min(2.42, width * 0.116) - 0.42;
  const yard =
    width > 12.8
      ? workshop(path, corner, trail.depth(corner) + 0.35, scale * suitHeight * 1.03, textures.slice(1))
      : undefined;
  /** Half the distance between his hands on the button, in his own height. */
  const GRIP = 0.19,
    FINGERS = -0.1,
    // From his wrist up to his knuckles, which rest on the edge.
    HAND = 0.042;
  let bar: { x: number; y: number; width: number } | undefined,
    sagging = 0;
  const wrists: [T.Vector3, T.Vector3] = [new T.Vector3(), new T.Vector3()];
  const nearby = camera.clone();
  const walker = { x: 0, back: false };
  scene.traverse((node) => {
    if (node instanceof T.Light) node.layers.enable(1);
  });
  // Keep the same light count throughout the sequence to avoid shader recompiles.
  const spill = new T.PointLight(0x6bbdff, 0, 3.2, 1.7);
  if (yard) scene.add(spill);
  let weather: Storm | undefined;
  const tip = new T.Vector3(),
    palm = new T.Vector3(),
    centre = new T.Vector3(),
    spin = new T.Euler(0, 0, 0, "YXZ"),
    spot = new T.Vector3(),
    takeoffs: [T.Vector3, T.Vector3] = [new T.Vector3(), new T.Vector3()];
  const hover = new T.Vector3(),
    aside = new T.Vector3();
  const walkerAnchor = new T.Vector3();
  function draw(
    t: number,
    lantern: boolean,
    age: number,
    highlight: boolean,
    walkTime: number,
    hello: number,
    ageInFlight: number,
    storm: number,
    exercise: number,
    from: number,
  ) {
    details.update(t, lantern, age, highlight);
    const charge = yard?.update(t, storm, width) ?? 0;
    const source = yard?.tip();
    if (source) {
      spill.intensity = charge * 2.2;
      if (spill.intensity > 0) {
        source.getWorldPosition(spill.position);
        spill.position.z += 0.34;
      }
    }
    globe.rotation.y = (t * Math.PI * 2) / 180; // One rotation every three minutes.
    const pause = armor?.nozzle ? 4.4 : 0;
    const u =
      (walkTime + (Math.floor(cycles * 0.14) + 0.73) / 0.765 + ramp / 2) %
      (2 * duration + 3.2 + pause);
    // Hold the final planted stride before starting the turn.
    const stopAge = u - duration;
    const back = stopAge >= pause + 1.6;
    const local = u - T.MathUtils.clamp(stopAge, 0, pause) - (back ? duration + 1.6 : 0);
    // Integrate smoothstep velocity so starts and stops have no acceleration jump.
    const elapsed = Math.min(local, duration);
    const rampDistance = (s: number) => ramp * (s ** 3 - 0.5 * s ** 4);
    const d =
      elapsed < ramp
        ? rampDistance(elapsed / ramp)
        : elapsed > duration - ramp
          ? duration - ramp - rampDistance((duration - elapsed) / ramp)
          : elapsed - ramp / 2;
    const turn = T.MathUtils.smootherstep(
      local,
      duration + 0.16,
      duration + 1.44,
    );
    const x = (back ? -1 : 1) * ((d / (duration - ramp)) * 2 - 1) * span;
    trail.update(t);
    const z = trail.depth(x);
    const wide = T.MathUtils.smoothstep(width, 7, 14);
    const flight = flightAt(ageInFlight, 1.19 + 1.23 * wide);
    const f = storm >= 0 && storm < beats.free ? flyer(storm, width, "iron") : undefined;
    if (f) {
      const e = T.MathUtils.smootherstep;
      flight.active = e(storm, 0, 0.45) * (1 - e(storm, beats.free - 0.6, beats.free));
      flight.air = e(f.up, 0.02, 0.4);
      flight.crouch = f.crouch;
      flight.power =
        e(storm, 0.35, 0.7) * (1 - e(storm, 16.45, 16.75)) *
        (0.62 + 0.5 * Math.sin(Math.PI * e(storm, 0.6, 2.4)) + 0.3 * f.aim);
    }
    const reps = bar && exercise >= 0 ? workout(exercise, from) : undefined;
    if (reps) flight.crouch = reps.crouch;
    const side = x < 0 ? -1 : 1;
    // Fly out to the edge, but not into Thor.
    const edge = width * (0.394 - 0.056 * wide);
    const exit = side < 0 && yard ? Math.max(-edge, corner + 2.4) : side * edge;
    const drift = flight.drift * (exit - x);
    character.position.set(x + drift, 0.024 + flight.lift, z);
    const weight =
      T.MathUtils.smoothstep(local, 0, ramp) *
      T.MathUtils.smoothstep(duration - local, 0, ramp);
    const face = Math.max(hello, flight.active, reps?.front ?? 0);
    character.rotation.y =
      (back ? -1 : 1) * (1 - 2 * turn) * facing * (1 - face) -
      side * 0.29 * flight.air;
    character.rotation.z =
      -side * 0.12 * flight.air * Math.sin(flight.drift * Math.PI);
    character.rotation.x = 0;
    if (f) {
      // Take off from wherever he was walking, to his side of the sky.
      const { up } = f;
      spin.set(f.pitch * up, T.MathUtils.lerp(character.rotation.y, f.yaw, up), 0);
      character.rotation.set(spin.x, spin.y, 0, "YXZ");
      centre.set(0, 0.5 * scale * suitHeight, 0).applyEuler(spin);
      const high = (f.y + 0.1483 * z) / 0.988936 + 0.06 - centre.y;
      character.position.set(
        T.MathUtils.lerp(x, f.x - centre.x, up),
        0.024 + high * up,
        z - centre.z * up,
      );
    } else character.rotation.order = "XYZ";
    const act: Act | undefined = f && { ...f, flat: f.empty };
    let hanging: Act | undefined;
    const rail = bar;
    if (reps && rail && armor) {
      const size = scale * suitHeight;
      const wristZ = z + 0.1 * size;
      const edge = (rail.y - sagging + 0.1483 * wristZ) / 0.988936;
      wrists.forEach((w, i) => w.set(rail.x + (i ? 1 : -1) * GRIP * size, edge - HAND * size, wristZ));
      // From full stretch to chin over the edge, measured down from the bar.
      const { armLength, shoulder } = armor;
      const stretch = shoulder.y - 0.03 + 0.95 * Math.sqrt(armLength ** 2 - (GRIP - shoulder.x) ** 2);
      const drop = T.MathUtils.lerp(stretch, 0.775, reps.pull) + 0.004 * reps.strain * Math.sin(t * 38);
      const foot = edge - HAND * size - drop * size + 0.06;
      const glide =
        T.MathUtils.smootherstep(exercise, gym.jump, gym.grab) *
        (1 - T.MathUtils.smootherstep(exercise, gym.letGo, gym.land));
      character.position.x = T.MathUtils.lerp(x, rail.x, glide);
      character.position.y = T.MathUtils.lerp(0.024, foot, reps.up);
      hanging = { empty: reps.empty, flat: reps.flat, palms: reps.palms, bar: { ...reps, wrists } };
    }
    const ease = T.MathUtils.smootherstep;
    const attention = pause && !back ? 1 - face : 0;
    const reach = attention * ease(stopAge, -0.32, 1.04) * (1 - ease(stopAge, 3.22, 4.38));
    const pour = attention * ease(stopAge, 0.63, 1.62) * (1 - ease(stopAge, 2.94, 3.79));
    armor?.pose(
      t,
      d * 0.765 + 0.29,
      weight * (1 - face),
      turn * (1 - flight.active),
      back,
      face,
      flight,
      reach,
      pour,
      act ?? hanging,
    );
    // It lands beside him, on the side he carries it.
    const [since, returned] = f
      ? [storm - beats.release, ease(storm, beats.recall, beats.caught)]
      : reps
        ? [exercise - gym.release, ease(exercise, gym.recall, gym.caught)]
        : [-1, 0];
    armor?.carry(character.parent!, since, returned, spot.set(x - 0.42 * scale * suitHeight * 0.55, 0.05, z + 0.12));
    shower(t, armor?.nozzle, ease(pour, 0.68, 0.97));
    walkerAnchor
      .set(x + drift, scale * (suitHeight + 0.21) + flight.lift, z)
      .project(camera);
    shade.visible = !!armor;
    shade.scale.setScalar(1 - 0.95 * flight.air - 0.35 * (reps?.up ?? 0));
    walker.x = x;
    walker.back = back;
    if (weather) {
      const middle = -0.45 * scale * suitHeight;
      const locate = (o: T.Object3D | undefined, to: T.Vector3) => o && camera.worldToLocal(o.getWorldPosition(to));
      if (storm >= 0 && storm < beats.end) {
        locate(yard?.tip(), tip);
        locate(armor?.palm, palm);
        camera.worldToLocal(takeoffs[1].set(x, 0.1, z));
        if (yard) camera.worldToLocal(takeoffs[0].copy(yard.middle)).y += middle;
      }
      weather.update(storm, tip, palm, takeoffs);
    }
    shade.position.set(x, 0.115, z + 0.684);
    bee.position.set(
      width * (0.178 * Math.cos(t * 0.57) + 0.084),
      1.39 + 0.32 * Math.cos(t * 1.72) + 0.52 * beeScale,
      1,
    );
    if (yard) {
      // Every so often the bee looks in on its new home.
      const c = t % 25;
      const visit = T.MathUtils.smootherstep(c, 9, 11.8) * (1 - T.MathUtils.smootherstep(c, 17, 19.8));
      hover
        .copy(yard.door)
        .add(aside.set(0.2 * Math.sin(t * 1.3), 0.09 * Math.sin(t * 2.9), 0));
      bee.position.lerp(hover, visit);
      bee.position.y += 0.5 * Math.sin(Math.PI * visit);
    }
    bee.rotation.set(0.15, Math.sin(t * 0.57) * 0.55, 0.24 * Math.sin(t * 2.3));
    wings.forEach(
      (g, i) =>
        (g.rotation.x = (i ? 1 : -1) * (0.82 + 0.72 * Math.sin(69 * t))),
    );
    motes.forEach(({ x, y, phase }, i) => {
      const size = 0.65 + 0.42 * Math.sin(phase + t * 1.8);
      transform
        .makeScale(size, size, size)
        .setPosition(
          x + 0.13 * Math.cos(t + phase),
          y + 0.19 * Math.sin(t * 0.72 + phase) - (behind(x) ? 0.76 : 0),
          behind(x) ? -5.8 : -0.72,
        );
      lights.setMatrixAt(i, transform);
    });
    lights.instanceMatrix.needsUpdate = true;
  }
  return {
    scene,
    camera,
    hit: details.hit,
    walkerAnchor,
    scale,
    draw,
    yard,
    walker,
    /** Where he can hang, if this screen puts it within a jump. */
    setBar(at: { x: number; y: number; width: number } | undefined) {
      bar = undefined;
      if (!at || !armor || Math.abs(at.x) > span * 0.75) return;
      const size = scale * suitHeight;
      if (at.width < 2.4 * GRIP * size) return;
      const z = trail.depth(at.x);
      const jump = (at.y + 0.1483 * z) / 0.988936 - (armor.shoulder.y + armor.armLength) * size;
      if (jump > -0.02 * size && jump < 0.8 * size) bar = at;
    },
    bar: () => bar,
    sag(px: number) {
      sagging = px;
    },
    /** Only what is in front of the button: his fingers. */
    get fingers() {
      nearby.copy(camera);
      nearby.far = -camera.worldToLocal(centre.copy(wrists[0])).z - FINGERS * scale * suitHeight;
      nearby.updateProjectionMatrix();
      nearby.layers.set(1);
      return nearby;
    },
    width,
    /** Thor's box on the screen, from 0 to 1. */
    corner: yard && {
      x: 0.5 + corner / width,
      y: (8.75 - camera.worldToLocal(yard.middle.clone()).y) / 10,
      height: (yard.size * 1.08) / 10,
    },
    brew(made: Storm) {
      weather = made;
    },
    attach(suit: Armor) {
      armor = suit;
      character.add(suit.model);
    },
    dispose() {
      armor?.model.removeFromParent();
      yard?.detach();
      weather?.dispose();
      map.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          if (o.material.map !== map && !textures.includes(o.material.map))
            o.material.map?.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
    },
  };
}
export function mount(
  canvas: HTMLCanvasElement,
  sky: HTMLCanvasElement,
  button: HTMLButtonElement,
  visitor: HTMLButtonElement,
  stage: {
    /** The button he does pull-ups on, and the canvas for his fingers. */
    action: HTMLElement;
    grip: HTMLCanvasElement;
    thor: HTMLButtonElement;
    storm: HTMLCanvasElement;
    light: HTMLElement;
  },
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  // Avoid synchronous GPU log reads in production after parallel compilation.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  let disposed = false;
  let suit: Armor | undefined;
  let thor: Thor | undefined,
    thorArrived = -Infinity,
    thorRequested = false;
  /** Fetch and prepare him only once the hero is complete and the page is idle. */
  async function inviteThor() {
    if (thorRequested || !suit || !world?.yard) return;
    thorRequested = true;
    await new Promise<void>((done) => {
      window.setTimeout(() => {
        if ("requestIdleCallback" in window)
          window.requestIdleCallback(() => done(), { timeout: 2000 });
        else done();
      }, 900);
    });
    if (disposed) return;
    const loaded = await loadThor();
    // Hand textures and shaders to the GPU before he is on stage.
    for (const texture of loaded.textures) {
      if (disposed) break;
      renderer.initTexture(texture);
      await new Promise((done) => window.setTimeout(done, 40));
    }
    if (!disposed && world)
      await renderer.compileAsync(loaded.model, world.camera, world.scene);
    if (disposed) {
      loaded.dispose();
      return;
    }
    thor = loaded;
    thorArrived = canvas.dataset.paused === "true" ? -Infinity : time + 0.1;
    world?.yard?.attach(thor, thorArrived);
    stage.thor.hidden = !world?.yard;
    start();
  }
  // The storm's code and shaders wait until someone reaches for Thor.
  let brewing: Promise<typeof import("./storm")> | undefined,
    recipe: typeof import("./storm") | undefined;
  const section = canvas.parentElement!;
  function brew() {
    const view = world;
    if (!recipe || !view?.yard) return;
    view.scene.updateMatrixWorld(true);
    const storm = recipe.createStorm({
      camera: view.camera,
      width: view.width,
      w: viewWidth,
      h: viewHeight,
      pixels: canvas.height / 10,
      sky: stage.storm,
      light: stage.light,
    });
    view.brew(storm);
    return storm;
  }
  function prepareStorm() {
    brewing ??= import("./storm").then(async (loaded) => {
      if (disposed) return loaded;
      recipe = loaded;
      const storm = brew();
      if (storm && world) {
        storm.group.visible = true;
        await renderer.compileAsync(storm.group, world.camera, world.scene);
        storm.group.visible = false;
      }
      return loaded;
    });
    brewing.catch(() => (brewing = undefined));
    return brewing;
  }
  const sound = stormAudio();
  let called = -Infinity,
    calling = false,
    lastKnock = -Infinity;
  const storming = () => time - called < beats.end;
  async function knock(event: MouseEvent) {
    if (!thor || !suit || calling || storming() || canvas.dataset.paused === "true") return;
    thor.charge.tap(time);
    sound.tap();
    const twice = event.detail === 0 || event.timeStamp - lastKnock < 500;
    lastKnock = twice ? -Infinity : event.timeStamp;
    if (!twice) {
      stage.thor.focus({ preventScroll: true });
      prepareStorm().catch(() => {});
      return;
    }
    calling = true;
    stage.thor.dataset.called = "true";
    try {
      await prepareStorm();
    } catch (error) {
      console.error("Could not load the storm", error);
      delete stage.thor.dataset.called;
      calling = false;
    }
  }
  const reachOut = () => void prepareStorm().catch(() => {});
  stage.thor.hidden = true;
  stage.thor.addEventListener("pointerenter", reachOut);
  stage.thor.addEventListener("focus", reachOut);
  stage.thor.addEventListener("click", knock);
  visitor.hidden = true;
  // The rig is loaded once per mount and reattached across scene resizes.
  loadArmor()
    .then((loaded) => {
      if (disposed) {
        loaded.dispose();
        return;
      }
      suit = loaded;
      world?.attach(suit);
      measureBar();
      visitor.hidden = false;
      start();
      inviteThor().catch((error) => console.error("Could not load Thor", error));
    })
    .catch((error) => console.error("Could not load Iron Man", error));
  let preparing = true;
  let world: ReturnType<typeof build> | undefined,
    frame = 0,
    previous = 0,
    time = 0;
  // Use scene time so offscreen and paused heroes keep their place in the loop.
  const releaseInterval = 13; // 11 seconds of flight, then a two-second rest.
  let released = -Infinity;
  let nextRelease = 1.5;
  function trigger() {
    if (canvas.dataset.variant !== "lantern") return;
    // A static halo gives the same interaction a reduced-motion state.
    const paused = canvas.dataset.paused === "true";
    if (paused) released = time - released < 11 ? -Infinity : time - 5.45;
    else if (time - released > 1.2) released = time;
    nextRelease = released === -Infinity ? time + 1.5 : released + releaseInterval;
    start();
  }
  button.addEventListener("click", trigger);
  let lastTap = -Infinity,
    launched = -Infinity;
  function tap(event: MouseEvent) {
    if (
      !suit ||
      calling ||
      storming() ||
      time - launched < flightDuration ||
      canvas.dataset.paused === "true"
    )
      return;
    if (event.detail === 0 || event.timeStamp - lastTap < 400) {
      lastTap = -Infinity;
      launched = time;
      visitor.dataset.flying = "true";
      visitor.blur();
      start();
    } else {
      lastTap = event.timeStamp;
      visitor.focus({ preventScroll: true });
    }
  }
  function resumeHover() {
    if (time - launched >= flightDuration) delete visitor.dataset.landing;
  }
  visitor.addEventListener("pointerleave", resumeHover);
  visitor.addEventListener("click", tap);
  let walkTime = 0,
    hello = 0;
  let exercise = -1,
    gaveUp = 0,
    passed = Infinity;
  const pen = stage.grip.getContext("2d")!;
  /** Finds the button in the scene, and lays the finger canvas over its edge. */
  function measureBar() {
    const outer = canvas.getBoundingClientRect(),
      r = stage.action.getBoundingClientRect();
    const unit = viewHeight / 10;
    const left = r.left - outer.left,
      edge = r.top - outer.top;
    const deep = Math.ceil(unit * 0.32) + 3;
    stage.grip.style.cssText = `left:${left}px;top:${edge - 3}px;width:${r.width}px;height:${deep}px`;
    const ratio = canvas.width / viewWidth;
    stage.grip.width = Math.round(r.width * ratio);
    stage.grip.height = Math.round(deep * ratio);
    world?.setBar({
      x: (left + r.width / 2 - viewWidth / 2) / unit,
      y: 8.75 - edge / unit,
      width: r.width / unit,
    });
  }
  function stopExercise() {
    exercise = -1;
    gaveUp = 0;
    stage.grip.hidden = true;
    stage.action.style.translate = "";
    world?.sag(0);
  }
  /** Draws his fingers over the button, from the part of the scene before it. */
  function drawFingers(sagged: number) {
    if (!world) return;
    const holding = exercise > gym.grab - 0.12 && exercise < gym.letGo + 0.1;
    stage.grip.hidden = !holding;
    if (!holding) return;
    const { grip } = stage;
    const ratio = canvas.width / viewWidth;
    const left = Math.round(parseFloat(grip.style.left) * ratio),
      top = Math.round((parseFloat(grip.style.top) + sagged) * ratio);
    grip.style.translate = `0 ${sagged}px`;
    const { width, height } = grip;
    renderer.setScissorTest(true);
    renderer.setScissor(left / ratio, viewHeight - (top + height) / ratio, width / ratio, height / ratio);
    renderer.render(world.scene, world.fingers);
    renderer.setScissorTest(false);
    pen.clearRect(0, 0, width, height);
    pen.drawImage(canvas, left, top, width, height, 0, 0, width, height);
  }
  function render(now: number) {
    const stop = canvas.dataset.paused === "true";
    const dt = !stop && previous ? Math.min(0.08, (now - previous) / 1000) : 0;
    time += dt;
    const away = time - launched < flightDuration;
    // Wait for Iron Man to land and Thor to arrive before calling the storm.
    if (exercise >= 0) {
      // Called to the storm mid-set, he lets go and lands first.
      if (calling && exercise < gym.release) stopExercise();
      else if (calling && exercise > gym.grab && exercise < gym.letGo) {
        gaveUp = workout(exercise).pull;
        exercise = gym.letGo;
      }
      if (exercise >= 0) exercise += dt * (calling ? 1.5 : 1);
      if (exercise > gym.end) stopExercise();
    }
    const training = exercise >= 0;
    if (calling && recipe && !away && !training && time - thorArrived > 2) {
      calling = false;
      called = time;
      stage.thor.blur();
      visitor.blur();
    }
    const storm = storming() ? time - called : -1;
    if (!stop) sound.sync(storm);
    const flying = away || training || (storm >= 0 && storm < beats.free);
    const act =
      storm < 0 || storm < 0.4 || storm >= beats.calm
        ? ""
        : storm < beats.dim
          ? "rise"
          : storm < beats.home
            ? "clash"
            : "home";
    if ((section.dataset.storm ?? "") !== act) {
      if (act) section.dataset.storm = act;
      else delete section.dataset.storm;
    }
    if (storm < 0 && !calling && stage.thor.dataset.called) delete stage.thor.dataset.called;
    if (flying && !visitor.dataset.flying) visitor.dataset.flying = "true";
    if (!flying && visitor.dataset.flying) {
      delete visitor.dataset.flying;
      // Don't trap the suit under a stationary pointer when it lands.
      if (visitor.matches(":hover")) visitor.dataset.landing = "true";
    }
    const talking =
      !flying &&
      (!visitor.dataset.landing || visitor.matches(":focus")) &&
      visitor.matches(":hover, :focus");
    hello = stop
      ? Number(talking)
      : T.MathUtils.clamp(hello + (talking ? 1 : -1) * dt * 3, 0, 1);
    const ease = T.MathUtils.smoothstep(hello, 0, 1);
    if (training) walkTime += dt * (1 - workout(exercise, gaveUp).front);
    else if (!flying) walkTime += dt * (1 - ease);
    previous = now;
    if (world) {
      const lantern = canvas.dataset.variant === "lantern";
      if (!lantern) {
        released = -Infinity;
        nextRelease = time + 1.5;
      } else if (!stop && time >= nextRelease) {
        released = nextRelease;
        nextRelease += releaseInterval;
      }
      const sagged = training ? sag(exercise, workout(exercise, gaveUp).pull) : 0;
      if (training) stage.action.style.translate = `0 ${sagged}px`;
      world.sag(sagged / (viewHeight / 10));
      world.draw(
        time,
        lantern,
        released === -Infinity ? -1 : time - released,
        button.matches(":hover, :focus-visible"),
        walkTime,
        ease,
        away ? time - launched : 0,
        storm,
        exercise,
        gaveUp,
      );
      if (training) drawFingers(sagged);
      // Under the button on his way to water, he stops for a set.
      const { x: at, back } = world.walker;
      const mark = (world.bar()?.x ?? NaN) - 0.2;
      if (!stop && suit && !flying && !calling && storm < 0 && hello === 0 && !back && passed < mark && at >= mark) {
        measureBar();
        if (world.bar()) exercise = 0;
      }
      passed = back ? Infinity : at;
      renderer.render(world.scene, world.camera);
      const x = ((world.walkerAnchor.x + 1) * viewWidth) / 2;
      const y = ((1 - world.walkerAnchor.y) * viewHeight) / 2;
      visitor.style.transform = `translate3d(${x}px,${y}px,0) translateX(-50%)`;
      // Keep the trail anchored to the helmet even at the right screen edge.
      visitor.style.setProperty("--room", (viewWidth-x-16) + "px");
    }
    if (!stop) frame = requestAnimationFrame(render);
  }
  function start() {
    if (canvas.dataset.paused === "true" || document.hidden) sound.stop();
    cancelAnimationFrame(frame);
    previous = 0;
    if (!preparing && !document.hidden) frame = requestAnimationFrame(render);
  }
  const textures = loadVergeTextures(() => {
    if (disposed) return;
    if (canvas.dataset.paused === "true") start();
  });
  // Keep rendering the existing frame while the window is moving. Rebuild
  // geometry once the new aspect ratio settles, including in paused mode.
  let viewWidth = 0,
    viewHeight = 0;
  let resizeTimer: number | undefined;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h || (w === viewWidth && h === viewHeight)) return;
    viewWidth = w;
    viewHeight = h;
    const pixelBudget = Math.sqrt(8_300_000 / (w * h));
    renderer.setDrawingBufferSize(
      w,
      h,
      Math.min(devicePixelRatio, 1.6, pixelBudget),
    );
    stopExercise();
    passed = Infinity;
    world?.dispose();
    world = build(w, h, sky, textures);
    if (suit) world.attach(suit);
    measureBar();
    if (thor) world.yard?.attach(thor, thorArrived);
    else inviteThor().catch((error) => console.error("Could not load Thor", error));
    if (recipe) brew();
    const { corner } = world;
    stage.thor.hidden = !thor || !corner;
    if (corner) {
      stage.thor.style.height = h * corner.height + "px";
      stage.thor.style.transform = `translate3d(${w * corner.x}px,${h * corner.y}px,0) translate(-50%,-50%)`;
      stage.thor.style.setProperty("--room", w * (1 - corner.x) - 16 + "px");
    }
    visitor.style.height =
      ((h * (suitHeight + 0.21)) / 10) * world.scale + "px";
    button.style.left = world.hit.x * 100 + "%";
    button.style.top = world.hit.y * 100 + "%";
    button.style.width = Math.max(46, h * 0.116 * world.hit.size) + "px";
    button.style.height = Math.max(48, h * 0.155 * world.hit.size) + "px";
    cancelAnimationFrame(frame);
    previous = 0;
    if (!preparing) {
      render(performance.now());
      return;
    }

    // Issue shader compilation together, outside the animation loop. This also
    // prepares the hidden lantern swarm so the first tap needs no new program.
    const initial = world;
    const ready = () => {
      if (disposed || world !== initial) return;
      preparing = false;
      start();
    };
    renderer.compileAsync(initial.scene, initial.camera).then(ready, ready);
  }
  const observer = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const meadowScale = Math.max(1, Math.min(h / 1000, w / 1200));
    canvas.parentElement?.style.setProperty(
      "--meadow-scale",
      String(meadowScale),
    );
    window.clearTimeout(resizeTimer);
    if (!world) resize();
    else resizeTimer = window.setTimeout(resize, 110);
  });
  observer.observe(canvas);
  const state = new MutationObserver((records) => {
    if (records.some(r=>r.attributeName==="data-muted")) sound.mute(canvas.dataset.muted==="true");
    start();
  });
  state.observe(canvas, {
    attributes: true,
    attributeFilter: ["data-paused", "data-variant", "data-muted"],
  });
  document.addEventListener("visibilitychange", start);
  return () => {
    disposed = true;
    sound.dispose();
    visitor.removeEventListener("pointerleave", resumeHover);
    visitor.removeEventListener("click", tap);
    stage.thor.removeEventListener("pointerenter", reachOut);
    stage.thor.removeEventListener("focus", reachOut);
    stage.thor.removeEventListener("click", knock);
    delete section.dataset.storm;
    stopExercise();
    button.removeEventListener("click", trigger);
    window.clearTimeout(resizeTimer);
    observer.disconnect();
    state.disconnect();
    document.removeEventListener("visibilitychange", start);
    cancelAnimationFrame(frame);
    world?.dispose();
    suit?.dispose();
    thor?.dispose();
    for (const texture of textures) texture.dispose();
    renderer.dispose();
  };
}
