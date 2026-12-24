import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createSeededRandom } from "@/components/hero-garden/plants";
import { group, oval, shape } from "./walker";

type Point = [number, number, number];
const tau = Math.PI * 2;

// The small fixed details share a vertex-coloured mesh per moving part.
function batch(parent: T.Group) {
  const parts: T.BufferGeometry[] = [];
  for (const mesh of [...parent.children]) {
    if (!(mesh instanceof T.Mesh)) continue;
    mesh.updateMatrix();
    const geometry = mesh.geometry as T.BufferGeometry;
    geometry.applyMatrix4(mesh.matrix);
    const { r, g, b } = mesh.material.color;
    const count = geometry.attributes.position.count;
    if (!geometry.hasAttribute("color")) {
      const colors = new T.BufferAttribute(new Float32Array(3 * count), 3);
      for (let i = 0; i < count; i++) colors.setXYZ(i, r, g, b);
      geometry.setAttribute("color", colors);
    }
    geometry.deleteAttribute("uv");
    parts.push(geometry);
    mesh.material.dispose();
    parent.remove(mesh);
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  shape(parent, merged, 0xffffff, 0, 0, 0).material.vertexColors = true;
}

// Each bud is anchored to its parent curve, including on the small forks.
function floweringBranch(parent: T.Group) {
  const rng = createSeededRandom(301);
  const tree = group(parent),
    sprays = group(parent);
  const bark = new T.Color(0x372017),
    highlight = new T.Color(0x946042);
  const point = new T.Vector3(),
    tint = new T.Color();
  function stem(radius: number, ...path: Point[]) {
    const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
    const segments = radius > 0.1 ? 72 : 24,
      sides = 12;
    const geometry = new T.TubeGeometry(curve, segments, radius, sides);
    const pos = geometry.attributes.position;
    const colors = new T.BufferAttribute(new Float32Array(3 * pos.count), 3);
    const seed = tau * rng();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments,
        center = curve.getPointAt(u);
      const taper =
        (1 - 0.94 * u) *
        (1 + 0.084 * Math.sin(23 * u + seed) + 0.044 * Math.cos(49 * u));
      for (let j = 0; j <= sides; j++) {
        const k = i * (sides + 1) + j;
        const grain =
          0.5 +
          0.31 * Math.cos((j * 5 * tau) / sides + 3 * u + seed) +
          0.19 * Math.sin((j * tau) / 3 + 7 * u);
        point
          .fromBufferAttribute(pos, k)
          .lerp(center, 1 - taper * (0.93 + 0.16 * grain));
        pos.setXYZ(k, point.x, point.y, point.z);
        tint.copy(bark).lerp(highlight, grain ** 2);
        colors.setXYZ(k, tint.r, tint.g, tint.b);
      }
    }
    geometry.setAttribute("color", colors);
    geometry.computeVertexNormals();
    shape(tree, geometry, 0xffffff, 0, 0, 0);
    return curve;
  }
  const main = stem(
    0.191,
    [-2.92, -0.67, 0],
    [-2.27, -0.399, 0.05],
    [-1.66, -0.351, 0],
    [-1.18, -0.16, -0.03],
    [-0.65, -0.14, 0.05],
    [0, 0, 0],
    [0.56, 0.044, -0.04],
    [1.02, 0.246, 0],
    [1.45, 0.52, 0.04],
    [1.85, 0.59, 0],
  );
  const forks = [
    stem(
      0.064,
      [-1.65, -0.35, 0],
      [-1.46, 0.016, 0.014],
      [-1.44, 0.38, 0],
      [-1.19, 0.756, 0.02],
      [-1.11, 1.13, 0],
    ),
    stem(
      0.037,
      [-1.456, 0.279, 0],
      [-1.108, 0.398, 0.06],
      [-0.815, 0.379, 0],
      [-0.563, 0.525, 0],
    ),
    stem(
      0.039,
      [-1.13, -0.16, 0],
      [-0.89, -0.4, 0.02],
      [-0.55, -0.47, 0],
      [-0.36, -0.659, 0],
    ),
    stem(
      0.036,
      [0.381, 0.021, 0],
      [0.587, 0.34, 0.02],
      [0.51, 0.637, 0],
      [0.65, 0.909, 0],
    ),
    stem(
      0.028,
      [0.9, 0.171, 0],
      [1.21, 0.112, 0.011],
      [1.47, -0.034, 0.02],
      [1.68, -0.026, 0.06],
    ),
    stem(0.022, [1.192, 0.358, 0], [1.34, 0.685, 0.02], [1.26, 0.88, 0]),
  ];
  function leaf(root: T.Vector3, angle: number, len: number) {
    // Fold both sides about the midrib, then curl the tip away from the viewer.
    const geo = new T.PlaneGeometry(1, 1, 4, 9);
    const pos = geo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const u = pos.getY(j) + 0.5,
        v = pos.getX(j);
      const belly = Math.sin(u * Math.PI) ** 0.81;
      pos.setXYZ(
        j,
        len * (v * 0.48 * belly + 0.083 * u * u),
        len * u,
        len * (0.26 * Math.abs(v) * belly - 0.19 * u * u),
      );
    }
    geo.computeVertexNormals();
    const m = shape(
      sprays,
      geo,
      [0x819125, 0x627510, 0xb3a22e, 0x434e0d][Math.floor(rng() * 4)],
      root.x,
      root.y,
      root.z,
    );
    m.rotation.set((rng() - 0.5) * 0.9, (rng() - 0.5) * 1.25, angle, "ZXY");
  }
  function bloom(root: T.Vector3, size: number) {
    const tilt = tau * rng();
    for (let j = 0; j < 7; j++) {
      const a = tilt + (j * tau) / 7;
      const petal = oval(
        sprays,
        j % 2 ? 0xffbc13 : 0xffd349,
        root.x + size * 0.52 * Math.cos(a),
        root.y + size * 0.52 * Math.sin(a),
        root.z + 0.049,
        size * 0.265,
        size * 0.54,
        size * 0.12,
      );
      petal.rotation.set(0.28 + rng() * 0.32, 0.19, a - Math.PI / 2, "ZXY");
    }
    oval(
      sprays,
      0xbf6308,
      root.x,
      root.y,
      root.z + 0.076,
      size * 0.29,
      size * 0.29,
      0.02,
    );
    for (let j = 0; j < 5; j++)
      oval(
        sprays,
        0xffb920,
        root.x + size * 0.17 * Math.cos((tau * j) / 5),
        root.y + size * 0.17 * Math.sin((tau * j) / 5),
        root.z + 0.093,
        0.009,
        0.009,
        0.009,
      );
  }
  for (const [i, curve] of [main, ...forks].entries()) {
    const count = i === 0 ? 20 : 5;
    for (let j = 1; j <= count; j++) {
      const u = j / count;
      const root = curve.getPointAt(u);
      if (i === 0 && (Math.abs(root.x) < 0.22 || j % 3 === 0)) continue;
      const tangent = curve.getTangentAt(u);
      const direction = Math.atan2(-tangent.x, tangent.y);
      leaf(
        root,
        direction + (j % 2 ? 1 : -1) * (0.48 + rng() * 0.98),
        0.118 + rng() * 0.225,
      );
      if (j === count || (j % 3 === 1 && rng() > 0.49)) {
        leaf(root, direction - (j % 2 ? 1 : -1) * 0.97, 0.19 + rng() * 0.13);
        if (rng() > 0.26) bloom(root, 0.067 + rng() * 0.065);
      }
    }
  }
  batch(tree);
  batch(sprays);
  const foliage = sprays.children[0] as T.Mesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >;
  foliage.material.side = T.DoubleSide;
  const wind = { value: 0 };
  foliage.material.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = wind;
    shader.vertexShader =
      "uniform float breeze;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      transformed.y+=.012*sin(position.x*4.+breeze)*sin(position.y*5.+breeze*.4);
      transformed.x+=.012*cos(position.y*7.+breeze);
    `,
      );
  };
  return (t: number) => {
    wind.value = t * 1.6;
  };
}

function halo(parent: T.Group, r: number, core: number) {
  const mesh = new T.Mesh(
    new T.PlaneGeometry(r * 2, r * 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader:
        "varying vec2 coord;void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec2 coord; void main(){
    float d=length(coord-.5)*2.;
    float light=pow(max(0.,1.-d),3.);
    gl_FragColor=vec4(1.,.48+.48*light,.06+.6*light,light*${core.toFixed(3)});
  }`,
    }),
  );
  parent.add(mesh);
  return mesh;
}

/**
 * The hero's lantern, also hung from the footer tree. `unit` is the lamp's
 * size in world units; its point light is scaled to reach just as far.
 */
export function lantern(scene: T.Group, drop: number, unit = 1) {
  const brass = 0x96571e;
  const antique = 0x543119;
  const mount = group(scene, 0, drop);
  const lamp = group(mount, 0, -drop);
  const frame = group(lamp);
  // A brass collar grips the branch, with linked rings down to the handle.
  for (const x of [-0.034, 0, 0.034]) {
    const loop = shape(
      scene,
      new T.TorusGeometry(0.106, 0.014, 8, 28),
      brass,
      x,
      drop,
      0,
    );
    loop.rotation.y = Math.PI / 2;
  }
  for (let j = 0; j < 5; j++) {
    const ring = shape(
      frame,
      new T.TorusGeometry(0.046, 0.011, 8, 18),
      brass,
      0,
      0.849 + j * 0.077,
      0,
    );
    ring.scale.y = 1.31;
    ring.rotation.y = j % 2 ? 1.21 : 0.22;
  }
  shape(frame, new T.TorusGeometry(0.105, 0.019, 10, 28), brass, 0, 0.729, 0);
  function metal(color: number, profile: [number, number][]) {
    const g = new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      40,
    );
    shape(frame, g, color, 0, 0, 0);
  }
  metal(antique, [
    [0, 0.298],
    [0.427, 0.314],
    [0.433, 0.35],
    [0.328, 0.388],
    [0.196, 0.476],
    [0.128, 0.543],
    [0.122, 0.603],
    [0, 0.631],
  ]);
  metal(antique, [
    [0, -0.567],
    [0.149, -0.511],
    [0.308, -0.443],
    [0.351, -0.392],
    [0.353, -0.337],
    [0, -0.337],
  ]);
  for (const [y, r] of [
    [0.596, 0.126],
    [0.545, 0.142],
    [0.352, 0.426],
    [0.286, 0.337],
    [-0.329, 0.348],
    [-0.393, 0.356],
    [-0.482, 0.224],
  ]) {
    shape(
      frame,
      new T.TorusGeometry(r, 0.018, 8, 36),
      brass,
      0,
      y,
      0,
    ).rotation.x = Math.PI / 2;
  }
  oval(frame, brass, 0, -0.57, 0, 0.065, 0.084, 0.065);
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    shape(
      frame,
      new T.CylinderGeometry(0.019, 0.024, 0.682, 10),
      brass,
      0.33 * Math.cos(a),
      -0.019,
      0.33 * Math.sin(a),
    );
  }
  batch(frame);
  const glass = shape(
    lamp,
    new T.CylinderGeometry(0.32, 0.32, 0.66, 32, 1, true),
    0xffcb65,
    0,
    -0.02,
    0,
  );
  Object.assign(glass.material, {
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    roughness: 0.14,
  });
  const amber = halo(lamp, 1.62, 0.47);
  amber.position.z = -0.44;
  const inner = halo(lamp, 0.58, 0.95);
  inner.position.set(0, -0.092, 0.17);
  const random = createSeededRandom(991);
  const lights = Array.from({ length: 11 }, () => {
    const dot = halo(lamp, 0.105, 2.35);
    return { dot, seed: random() * tau };
  });
  const lampLight = new T.PointLight(0xffae36, 1.05 * unit * unit, 2.35 * unit);
  lampLight.position.set(0, 0, 0);
  lamp.add(lampLight);
  function animate(t: number, elapsed: number, hover: number) {
    const kick =
      elapsed < 0 ? 0 : Math.sin(elapsed * 5.2) * Math.exp(-elapsed * 1.43);
    const flash =
      elapsed < 0 ? 0 : Math.sin(Math.PI * Math.min(1, elapsed / 1.36)) ** 2;
    mount.rotation.z = 0.041 * Math.sin(1.6 * t) + 0.39 * kick;
    lamp.rotation.y = 0.146 * Math.cos(t * 0.76) + 0.41 * kick;
    const glow = 0.11 * hover + 0.66 * flash;
    lampLight.intensity = (0.68 + glow * 2.8) * unit * unit;
    amber.scale.setScalar(1 + 0.06 * Math.sin(2.71 * t) + glow);
    inner.scale.setScalar(
      1 + 0.048 * Math.sin(5 * t) + 0.028 * Math.sin(7.31 * t) + glow,
    );
    lights.forEach(({ dot, seed }) => {
      const phase = seed + t * 0.94;
      dot.position.set(
        0.216 * Math.cos(phase),
        -0.054 + 0.23 * Math.sin(seed * 7 + t * 1.56),
        0.158 * Math.sin(phase),
      );
      dot.scale.setScalar(0.78 + 0.3 * Math.cos(seed + t * 2.8) + glow);
    });
  }
  return { lamp, animate };
}

// A single draw call for the swarm, including three progressively fainter
// samples of each flight path. All positions use the hero's orthographic units.
// They circle `gather` before drifting down: the hero's moon, unless given other
// spots to share out between them, each with the half-size `rx`, `ry` to clear.
export type Gather = { x: number; y: number; rx?: number; ry?: number };
export function release(
  scene: T.Object3D,
  width: number,
  scale: number,
  gather: Gather[] = [{ x: width * 0.4, y: 7.38 }],
) {
  const count = 42,
    samples = 4;
  const rand = createSeededRandom(144);
  const paths = Array.from({ length: count }, (_, i) => ({
    phase: rand() * tau,
    delay: 0.095 + i * 0.024 + rand() * 0.121,
    duration: 2.95 + rand() * 0.91,
    radius:
      Math.min(0.056 * width, 0.47) +
      (0.175 + rand() * 0.2) * Math.min(1, width * 0.077),
    angle: (tau * i) / count,
    landing: width * (rand() - 0.5) * 0.91,
    height: rand() * 0.87,
    brightness: 0.63 + rand() * 0.64,
  }));
  const swarm = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 coord; varying float intensity;
      void main(){coord=uv;intensity=instanceColor.r;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 coord; varying float intensity;
      void main(){
       float d=length(coord-.5);
       float hot=1.-smoothstep(.016,.079,d);
       float aura=exp(-10.*d)*(1.-smoothstep(.37,.5,d));
       gl_FragColor=vec4(vec3(1.,.46+.46*hot,.055+.56*hot),(aura*.75+hot)*intensity);
      }`,
    }),
    count * samples,
  );
  // The first frame precedes every flight. Bind colour before shader compilation.
  swarm.instanceColor = new T.InstancedBufferAttribute(
    new Float32Array(count * samples * 3),
    3,
  ).setUsage(T.DynamicDrawUsage);
  swarm.count = 0;
  swarm.frustumCulled = false;
  swarm.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(swarm);
  const matrix = new T.Matrix4(),
    color = new T.Color();
  const ease = T.MathUtils.smootherstep,
    mix = T.MathUtils.lerp;
  return (elapsed: number, start: T.Vector3) => {
    swarm.visible = elapsed >= 0 && elapsed < 11;
    if (!swarm.visible) return;
    let index = 0;
    for (const [i, p] of paths.entries()) {
      const spot = gather[i % gather.length];
      const reach = spot.rx === undefined ? 0 : p.height * 0.16;
      const rx = spot.rx === undefined ? p.radius : spot.rx + reach;
      const ry = spot.ry === undefined ? p.radius : spot.ry + reach;
      for (let j = 0; j < samples; j++) {
        const age = elapsed - p.delay - j * 0.042;
        if (age <= 0 || age >= 9.35) continue;
        const flight = ease(age, 0, p.duration);
        const orbit = ease(age, p.duration - 0.76, p.duration + 0.35);
        const descent = ease(age, 5.77 + p.height, 9.14);
        const a = p.angle + age * 1.55 + p.phase * 0.11;
        const curl = p.phase + age * 3.55;
        const arc = Math.sin(flight * Math.PI);
        // Fan out below the navigation, circle the moon, then come down
        // along the outer edge before fanning into the meadow.
        let x =
          mix(start.x, spot.x, flight) + rx * Math.cos(a) * orbit;
        let y =
          mix(start.y, spot.y, flight) -
          arc * (0.14 + p.height * 0.47) +
          ry * Math.sin(a) * orbit;
        x +=
          Math.sin(curl) *
          (0.16 * arc + 0.26 * Math.sin(Math.PI * ease(age, 0, 1.64))) *
          scale;
        y +=
          0.32 * Math.sin(curl * 0.74) * arc +
          0.18 *
            Math.sin(p.phase + age * 5.1) *
            Math.sin(Math.PI * ease(age, 0, 1.6));
        const spread = ease(descent, 0.54, 1);
        x =
          mix(x, p.landing, spread) +
          Math.sin(Math.PI * descent) * 0.059 * width * Math.sin(p.phase);
        y =
          mix(
            y,
            1.16 + p.height * 0.86 + 5 * (p.landing / width) ** 2,
            ease(descent, 0, 0.8),
          ) +
          0.14 * Math.sin(curl) * descent;
        const light =
          p.brightness *
          (0.81 + 0.19 * Math.cos(7.2 * age + p.phase)) *
          ease(age, 0, 0.16) *
          (1 - ease(age, 8.3, 9.35));
        const size =
          (0.125 + 0.209 * scale) *
          (0.9 + 0.16 * Math.cos(curl)) *
          (1 - 0.13 * j);
        matrix.makeScale(size, size, 1);
        matrix.setPosition(x, y / 0.988936 + 0.15, 1);
        swarm.setMatrixAt(index, matrix);
        swarm.setColorAt(index, color.setScalar(light * Math.pow(0.38, j)));
        index++;
      }
    }
    swarm.count = index;
    swarm.instanceMatrix.needsUpdate = true;
    if (swarm.instanceColor) swarm.instanceColor.needsUpdate = true;
  };
}

export function skyDetails(scene: T.Scene, width: number) {
  const left = -width / 2 + Math.min(2.42, width * 0.116);
  const scale = Math.min(1.01, width * 0.083);
  const pivot = group(scene, left, 7.54);
  pivot.scale.setScalar(scale);
  const branchMotion = floweringBranch(pivot);
  const drop = 1.24;
  const hanger = group(pivot, 0, -drop);
  const { lamp, animate } = lantern(hanger, drop);
  const swarm = release(scene, width, scale);
  const source = new T.Vector3();
  const hit = {
    x: 0.5 + left / width,
    y: 0.875 - (pivot.position.y - drop * scale) * 0.0988936,
    size: scale,
  };
  let hover = 0;
  function update(t: number, show: boolean, age: number, highlight: boolean) {
    hanger.visible = show;
    branchMotion(t);
    hover += ((highlight ? 1 : 0) - hover) * 0.14;
    if (show) {
      animate(t, age, hover);
      lamp.getWorldPosition(source);
      source.y = (source.y - 0.15 * source.z) * 0.988936;
    }
    swarm(show ? age : -1, source);
  }
  return { update, hit };
}
