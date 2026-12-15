import { watering } from "./watering";
import { flightAt, flightDuration } from "./thrusters";
import * as T from "three";
import { createSeededRandom } from "@/components/hero-garden/plants";
import { group, oval } from "./walker";
import { loadArmor, stride, suitHeight } from "./armor";
type Armor = Awaited<ReturnType<typeof loadArmor>>;
import { skyDetails } from "./skyDetails";
import { loadVergeTextures, road } from "./garden";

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
  const target = width * (width < 7 ? 0.245 : 0.285);
  const cycles = Math.round((target * 2) / (scale * stride));
  const facing = 1.12;
  const span = (cycles * scale * stride * Math.sin(facing)) / 2;
  const ramp = 0.62;
  const duration = cycles / 0.765 + ramp;
  const shower = watering(path, scale * suitHeight);
  const walkerAnchor = new T.Vector3();
  function draw(
    t: number,
    lantern: boolean,
    age: number,
    highlight: boolean,
    walkTime: number,
    hello: number,
    ageInFlight: number,
  ) {
    details.update(t, lantern, age, highlight);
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
    const side = x < 0 ? -1 : 1;
    const drift = flight.drift * (side * width * (0.394 - 0.056 * wide) - x);
    character.position.set(x + drift, 0.024 + flight.lift, z);
    const weight =
      T.MathUtils.smoothstep(local, 0, ramp) *
      T.MathUtils.smoothstep(duration - local, 0, ramp);
    const face = Math.max(hello, flight.active);
    character.rotation.y =
      (back ? -1 : 1) * (1 - 2 * turn) * facing * (1 - face) -
      side * 0.29 * flight.air;
    character.rotation.z =
      -side * 0.12 * flight.air * Math.sin(flight.drift * Math.PI);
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
    );
    shower(t, armor?.nozzle, ease(pour, 0.68, 0.97));
    walkerAnchor
      .set(x + drift, scale * (suitHeight + 0.21) + flight.lift, z)
      .project(camera);
    shade.visible = !!armor;
    shade.scale.setScalar(1 - 0.95 * flight.air);
    shade.position.set(x, 0.115, z + 0.684);
    bee.position.set(
      width * (0.178 * Math.cos(t * 0.57) + 0.084),
      1.39 + 0.32 * Math.cos(t * 1.72) + 0.52 * beeScale,
      1,
    );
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
          y + 0.19 * Math.sin(t * 0.72 + phase),
          -0.72,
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
    attach(suit: Armor) {
      armor = suit;
      character.add(suit.model);
    },
    dispose() {
      armor?.model.removeFromParent();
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
      visitor.hidden = false;
      start();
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
  function render(now: number) {
    const stop = canvas.dataset.paused === "true";
    const dt = !stop && previous ? Math.min(0.08, (now - previous) / 1000) : 0;
    time += dt;
    const flying = time - launched < flightDuration;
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
    if (!flying) walkTime += dt * (1 - ease);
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
      world.draw(
        time,
        lantern,
        released === -Infinity ? -1 : time - released,
        button.matches(":hover, :focus-visible"),
        walkTime,
        ease,
        flying ? time - launched : 0,
      );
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
    world?.dispose();
    world = build(w, h, sky, textures);
    if (suit) world.attach(suit);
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
  const state = new MutationObserver(start);
  state.observe(canvas, {
    attributes: true,
    attributeFilter: ["data-paused", "data-variant"],
  });
  document.addEventListener("visibilitychange", start);
  return () => {
    disposed = true;
    visitor.removeEventListener("pointerleave", resumeHover);
    visitor.removeEventListener("click", tap);
    button.removeEventListener("click", trigger);
    window.clearTimeout(resizeTimer);
    observer.disconnect();
    state.disconnect();
    document.removeEventListener("visibilitychange", start);
    cancelAnimationFrame(frame);
    world?.dispose();
    suit?.dispose();
    for (const texture of textures) texture.dispose();
    renderer.dispose();
  };
}
