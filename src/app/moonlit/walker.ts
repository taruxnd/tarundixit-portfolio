import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createSeededRandom } from "@/components/hero-garden/plants";

export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
export function shape(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
) {
  const m = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ color, roughness: 0.78 }),
  );
  parent.add(m);
  m.position.set(x, y, z);
  return m;
}
// Batch builders transform vertices in place, so each oval needs its own
// buffers, but they can all copy the same precomputed sphere.
const unitOval = new T.SphereGeometry(1, 20, 14);
export function oval(
  parent: T.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = shape(
    parent,
    new T.BufferGeometry().copy(unitOval),
    color,
    x,
    y,
    z,
  );
  mesh.scale.set(w, h, d);
  return mesh;
}
function box(
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r: number,
) {
  return shape(p, new RoundedBoxGeometry(w, h, d, 3, r), c, x, y, z);
}
type Point = [number, number, number];
function cord(p: T.Object3D, c: number, r: number, ...points: Point[]) {
  const curve = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
  return shape(p, new T.TubeGeometry(curve, 15, r, 8), c, 0, 0, 0);
}
const tau = 2 * Math.PI;
export const stride = 1.76;
export function walker(scene: T.Object3D) {
  const root = group(scene),
    hips = group(root),
    body = group(hips),
    head = group(body, 0.049, 1.392);
  const skin = 0xe99362,
    black = 0x191519,
    cloth = 0x29242a,
    denim = 0x443838,
    gold = 0xe69818,
    cream = 0xfff4df;

  oval(hips, denim, 0, 0.02, 0, 0.29, 0.2, 0.32);
  oval(body, cloth, 0, 0.454, 0, 0.35, 0.54, 0.39);
  oval(body, cloth, 0.015, 0.235, 0, 0.37, 0.25, 0.416);
  oval(body, black, 0, 0.09, 0, 0.33, 0.105, 0.38);
  oval(body, skin, 0.03, 0.99, 0, 0.18, 0.21, 0.18);
  oval(body, cloth, -0.17, 0.896, 0, 0.4, 0.192, 0.46).rotation.z = -0.42;
  oval(body, 0x393034, -0.13, 0.937, 0, 0.417, 0.139, 0.47).rotation.z = -0.36;
  const pack = group(body, -0.465, 0.478);
  box(pack, 0x9b5212, 0, 0, 0, 0.395, 0.78, 0.71, 0.145);
  box(pack, gold, -0.044, 0.02, 0, 0.389, 0.755, 0.695, 0.142);
  box(pack, 0xbd7115, -0.242, -0.109, 0, 0.14, 0.362, 0.57, 0.066);
  box(pack, gold, -0.269, -0.128, 0, 0.12, 0.29, 0.55, 0.055);
  cord(
    pack,
    0xc57f20,
    0.033,
    [-0.08, 0.36, -0.11],
    [-0.08, 0.47, 0],
    [-0.08, 0.36, 0.11],
  );
  const arms: T.Group[] = [],
    legs: { thigh: T.Group; shin: T.Group; foot: T.Group }[] = [];
  head.scale.setScalar(0.78);
  sculptHead(head);
  for (const s of [-1, 1]) {
    const arm = group(body, 0, 0.739, 0.352 * s);
    oval(arm, cloth, -0.036, -0.172, 0, 0.153, 0.294, 0.144).rotation.z = -0.21;
    oval(arm, 0x31292b, -0.09, -0.359, 0, 0.14, 0.11, 0.154);
    oval(arm, cloth, 0.036, -0.469, 0, 0.262, 0.135, 0.14).rotation.z = -0.635;
    oval(arm, black, 0.199, -0.581, -0.02 * s, 0.102, 0.122, 0.133).rotation.z =
      -0.62;
    arms.push(arm);
    cord(
      body,
      gold,
      0.053,
      [-0.4, 0.8, s * 0.24],
      [-0.08, 0.962, s * 0.292],
      [0.182, 0.814, s * 0.29],
      [0.222, 0.61, s * 0.296],
      [0.13, 0.34, s * 0.31],
    );
    cord(
      body,
      0x605352,
      0.012,
      [0.207, 0.873, 0.125 * s],
      [0.321, 0.676, 0.158 * s],
      [0.346, 0.485, 0.136 * s],
    );
    box(pack, 0xbf7214, -0.01, -0.154, 0.356 * s, 0.25, 0.314, 0.102, 0.045);
    box(pack, 0xffb431, -0.014, -0.051, 0.367 * s, 0.255, 0.113, 0.111, 0.039);
    const thigh = group(hips, 0, 0, 0.146 * s),
      shin = group(thigh, 0, -0.596),
      foot = group(shin, 0, -0.596);
    oval(thigh, denim, 0, -0.272, 0, 0.186, 0.414, 0.169);
    oval(shin, denim, 0, -0.2, 0, 0.147, 0.349, 0.139);
    box(shin, 0x584943, 0, -0.445, 0, 0.301, 0.125, 0.289, 0.04);
    oval(shin, skin, 0, -0.542, 0, 0.096, 0.134, 0.096);
    box(foot, cream, 0.101, -0.092, 0, 0.536, 0.103, 0.275, 0.049);
    box(foot, 0xf4e6cf, 0.095, -0.026, 0, 0.514, 0.145, 0.261, 0.07);
    oval(foot, cream, -0.003, 0.018, 0, 0.162, 0.095, 0.135);
    for (let l = 0; l < 3; l++)
      oval(
        foot,
        0xd0c1b1,
        0.099 + 0.041 * l,
        0.085 - l * 0.017,
        0,
        0.016,
        0.016,
        0.103,
      );
    legs.push({ thigh, shin, foot });
  }
  const zAxis = new T.Vector3(0, 0, 1),
    ankle = new T.Quaternion();
  return {
    root,
    pose(
      t: number,
      cycle: number,
      weight: number,
      turn: number,
      returning: boolean,
      hello = 0,
    ) {
      const phase = tau * (cycle - 0.048);
      const step = 2 * phase;
      const pivot = Math.sin(turn * Math.PI);
      const direction = returning ? 1 : -1;
      // Shift the centre of mass over the supporting foot. The head and
      // backpack follow the pelvis with successively longer delays.
      const sway =
        -0.041 * Math.sin(phase) * weight + 0.045 * Math.sin(turn * tau);
      const bob = 0.036 * (1 - Math.cos(step + 0.134)) * weight;
      hips.position.set(
        0,
        1.226 + 0.069 * (1 - weight) + bob - 0.021 * pivot,
        sway,
      );
      body.rotation.z =
        -0.024 - 0.026 * weight + 0.011 * Math.sin(step - 0.35) * weight;
      body.rotation.y =
        -0.108 * Math.cos(phase - 0.21) * weight + direction * 0.18 * pivot;
      body.rotation.x = -sway * 0.44;
      head.rotation.z =
        0.18 +
        hello * 0.085 +
        0.044 * Math.sin(t * 1.35) +
        0.015 * Math.sin(step - 0.88) * weight -
        0.072 * pivot;
      head.rotation.y =
        -0.43 * Math.cos(root.rotation.y) +
        0.044 * Math.sin(t * 0.91) -
        body.rotation.y +
        direction * 0.35 * pivot;
      head.rotation.x = -body.rotation.x * 0.65;
      head.rotation.x += 0.105 * hello;
      head.position.y = 1.392 - 0.012 * Math.cos(step - 1.19) * weight;
      pack.position.y = 0.478 - 0.019 * Math.cos(step - 1.32) * weight;
      pack.rotation.z = 0.073 + 0.032 * Math.sin(step - 0.62) * weight;
      body.scale.y = 1 + 0.006 * Math.sin(t * 2.5);
      legs.forEach(({ thigh, shin, foot }, i) => {
        const u = (cycle + i * 0.5) % 1;
        // 58% stance leaves two short double-support intervals per cycle.
        // The return curve has zero velocity at both ends
        // relative to the ground, so a planted sneaker does not skate.
        const ease = T.MathUtils.smootherstep;
        const swing = T.MathUtils.smoothstep(u, 0.58, 1);
        const passing =
          Math.sin(Math.PI * T.MathUtils.clamp((u - 0.58) / 0.42, 0, 1)) ** 2;
        const heel = 0.235 * (1 - ease(u, 0, 0.12) + ease(u, 0.81, 0.98));
        const toe = 0.48 * (ease(u, 0.405, 0.615) - ease(u, 0.642, 0.846));
        const pitch = (heel - toe) * weight;
        // Compensate the ankle for the heel/toe pivot using the sole's
        // actual contact points, including the rounded trim.
        const pivotX = pitch > 0 ? -0.119 : 0.32;
        const dx = pivotX * (1 - Math.cos(pitch)) - 0.095 * Math.sin(pitch);
        const dy = -pivotX * Math.sin(pitch) + 0.095 * (Math.cos(pitch) - 1);
        // During a turn one foot steps through first, then the other catches up.
        const footTurn = ease(turn, i * 0.5, i * 0.5 + 0.5);
        const delta = direction * (footTurn - turn) * (Math.PI - 0.26);
        const lift = 0.093 * Math.sin(Math.PI * footTurn);
        const offset = (i ? 1 : -1) * 0.146;
        const x =
          stride * (0.29 - u + swing) * weight + dx + offset * Math.sin(delta);
        const z = offset * (Math.cos(delta) - 1) - sway;
        const y = 0.144 + dy + 0.09 * passing * weight + lift - hips.position.y;
        const bend = Math.acos(Math.min(1, Math.hypot(x, y, z) / 1.192));
        thigh.rotation.x = Math.atan2(-z, -y);
        thigh.rotation.z = Math.atan2(x, Math.hypot(y, z)) + bend;
        shin.rotation.z = -2 * bend;
        foot.rotation.set(-thigh.rotation.x, delta, pitch, "XYZ");
        foot.quaternion.premultiply(
          ankle.setFromAxisAngle(zAxis, -thigh.rotation.z - shin.rotation.z),
        );
        arms[i].rotation.z = -0.092 * Math.cos(tau * (u - 0.07)) * weight;
      });
    },
  };
}

// Each ring describes the jaw, cheeks and forehead from bottom to top.
// All details use this same surface so the brows and smile hug the face.
function sculptHead(head: T.Group) {
  const profile = new T.CatmullRomCurve3([
    // height, centre along the facing axis, horizontal radius
    new T.Vector3(-0.478, 0.11, 0.001),
    new T.Vector3(-0.448, 0.105, 0.212),
    new T.Vector3(-0.365, 0.075, 0.374),
    new T.Vector3(-0.22, 0.048, 0.46),
    new T.Vector3(-0.11, 0.026, 0.494),
    new T.Vector3(0.04, 0.004, 0.488),
    new T.Vector3(0.24, -0.03, 0.5),
    new T.Vector3(0.45, -0.056, 0.371),
    new T.Vector3(0.57, -0.06, 0.001),
  ]);
  function point(v: number, a: number): Point {
    const { x: y, y: cx, z: r } = profile.getPoint(v);
    const cheek = Math.exp(
      -(((y + 0.123) / 0.13) ** 2 + ((Math.abs(a) - 0.66) / 0.38) ** 2),
    );
    const nose = Math.exp(-(((y + 0.085) / 0.058) ** 2 + (a / 0.125) ** 2));
    const bridge = Math.exp(-(((y - 0.005) / 0.122) ** 2 + (a / 0.103) ** 2));
    return [
      cx + r * Math.cos(a) + 0.031 * cheek + 0.051 * nose + 0.02 * bridge,
      y,
      r * Math.sin(a) * 0.99,
    ];
  }
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const base = new T.Color(0xffbd92),
    flush = new T.Color(0xff6052),
    shade = new T.Color(0xb85836);
  const rings = 80,
    segments = 128;
  for (let j = 0; j <= rings; j++)
    for (let k = 0; k <= segments; k++) {
      const a = tau * (k / segments - 0.5);
      const p = point(j / rings, a);
      vertices.push(...p);
      const blush = Math.exp(
        -(((p[1] + 0.119) / 0.105) ** 2 + ((Math.abs(a) - 0.65) / 0.32) ** 2),
      );
      const tone = base
        .clone()
        .lerp(flush, blush * 0.54)
        .lerp(
          shade,
          0.56 * T.MathUtils.smoothstep(Math.abs(a), 0.96, 2.25) +
            0.26 * T.MathUtils.smoothstep(p[1], 0.12, 0.29),
        );
      colors.push(tone.r, tone.g, tone.b);
      if (j && k) {
        const i = j * (segments + 1) + k;
        indices.push(
          i - segments - 2,
          i - 1,
          i,
          i - segments - 2,
          i,
          i - segments - 1,
        );
      }
    }
  const face = new T.BufferGeometry();
  face.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  face.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  face.setIndex(indices);
  face.computeVertexNormals();
  const skin = shape(head, face, 0xffffff, 0, 0, 0).material;
  skin.vertexColors = true;
  skin.emissive.setHex(0x77351c);
  skin.emissiveIntensity = 0.38;
  function detail(v: number, a: number): Point {
    const [x, y, z] = point(v, a);
    return [x + 0.006, y, z];
  }
  tapered(head, 0x802b24, 0.014, [
    detail(0.369, -0.367),
    detail(0.347, -0.29),
    detail(0.326, 0),
    detail(0.347, 0.29),
    detail(0.369, 0.367),
  ]);
  for (const s of [-1, 1]) {
    const ear = group(head, -0.046, -0.126, s * 0.466);
    ear.rotation.z = -0.32;
    oval(ear, 0xffab7a, 0, 0, 0, 0.11, 0.139, 0.068);
    oval(ear, 0xc35536, 0.006, 0.006, s * 0.051, 0.069, 0.082, 0.024);
    oval(ear, 0xf69e6d, 0.012, -0.039, 0.065 * s, 0.048, 0.046, 0.022);
    tapered(head, 0x21151d, 0.029, [
      detail(0.515, 0.247 * s),
      detail(0.573, 0.332 * s),
      detail(0.578, 0.457 * s),
      detail(0.565, 0.583 * s),
      detail(0.52, 0.664 * s),
    ]);
    tapered(head, 0x301c1c, 0.031, [
      detail(0.67, 0.22 * s),
      detail(0.707, 0.371 * s),
      detail(0.715, 0.526 * s),
      detail(0.679, 0.696 * s),
    ]);
  }
  curls(head);
}

// Contract each full cross-section about its centreline; the tube has a
// duplicated seam vertex in every ring, including the final one.
function tapered(
  parent: T.Group,
  color: number,
  r: number,
  points: Point[],
  hair = false,
) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  const steps = 24,
    sides = 10;
  const geo = new T.TubeGeometry(path, steps, r, sides);
  const pos = geo.attributes.position,
    v = new T.Vector3();
  for (let j = 0; j <= steps; j++) {
    const u = j / steps,
      c = path.getPointAt(u);
    const radius = hair
      ? (0.64 + 0.36 * Math.sin(Math.PI * u)) * (1 - u ** 3)
      : 0.09 + 0.91 * Math.sin(Math.PI * u) ** 0.6;
    for (let k = 0; k <= sides; k++) {
      const i = j * (sides + 1) + k;
      v.fromBufferAttribute(pos, i).lerp(c, 1 - radius);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const m = shape(parent, geo, color, 0, 0, 0);
  m.material.roughness = 0.53;
  return m;
}

function curls(head: T.Group) {
  const random = createSeededRandom(187);
  oval(head, 0x191419, -0.13, 0.304, 0, 0.576, 0.434, 0.547);
  oval(head, 0x1c1317, -0.334, 0.083, 0, 0.362, 0.485, 0.459);
  const locks = group(head);
  function lock(points: Point[], radius: number) {
    const c = [0x1f171b, 0x27191c, 0x17141b, 0x251c20][
      Math.floor(random() * 4)
    ];
    tapered(locks, c, radius, points, true);
  }
  for (const s of [-1, 1]) {
    // Shaggy nape and swept sideburns, leaving the ear exposed.
    for (let j = 0; j < 10; j++) {
      const a = j * 0.158,
        dx = -Math.cos(a),
        dz = s * Math.sin(a);
      const y = 0.22 + random() * 0.13;
      lock(
        [
          [-0.24, y + 0.12, 0],
          [-0.2 + dx * 0.41, y, dz * 0.46],
          [-0.17 + dx * 0.47, 0.05, dz * 0.5],
          [-0.21 + dx * 0.48, -0.124, dz * 0.47],
          [-0.23 + dx * 0.41, -0.308, dz * 0.39],
          [-0.312 + dx * 0.39, -0.294 + random() * 0.106, dz * 0.36],
        ],
        0.107,
      );
    }
    for (let j = 0; j < 3; j++) {
      const z = s * (0.474 + j * 0.024);
      lock(
        [
          [0.01, 0.495, z * 0.64],
          [0.176, 0.333, z],
          [0.144, 0.161, z],
          [0.128, 0.034, z],
          [0.21, -0.055 + j * 0.03, z * 0.91],
        ],
        0.083,
      );
    }
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < 6; j++) {
        const x = 0.414 - j * 0.165 - row * 0.04 + random() * 0.056;
        const z = s * (0.51 - 0.9 * (x + 0.045) ** 2 + 0.025 * random());
        const y = 0.227 + row * 0.15 + random() * 0.124 - 0.064 * j;
        lock(
          [
            [x - 0.04, y + 0.264, z * 0.63],
            [x + 0.043, y + 0.145, z * 0.92],
            [x - 0.021, y + 0.041, z * 1.12],
            [x - 0.129, y - 0.021, z * 1.095],
            [x - 0.213, y + 0.024 + random() * 0.095, z * 1.03],
            [x - 0.18, y + 0.146, z],
          ],
          0.076 + random() * 0.036,
        );
      }
  }
  for (let i = 0; i < 13; i++) {
    const z = (i - 6) * 0.068,
      y = 0.78 - 1.17 * z * z + 0.15 * random();
    const x = 0.344 - Math.abs(z) * 0.27 + 0.13 * random();
    lock(
      [
        [-0.49, y - 0.412, z * 0.79],
        [-0.333, y - 0.181, z],
        [-0.02, y - 0.165, z],
        [x - 0.15, y - 0.018, z],
        [x + 0.034, y - 0.06, z],
        [x + 0.14, y - 0.2, z],
        [x + 0.075, y - 0.27 - random() * 0.095, z],
      ],
      0.092 + random() * 0.039,
    );
  }
  // Sweep a loose curl over the forehead.
  lock(
    [
      [0.32, 0.55, -0.18],
      [0.51, 0.43, -0.1],
      [0.519, 0.29, -0.045],
      [0.53, 0.2, 0.04],
      [0.492, 0.164, 0.166],
      [0.47, 0.195, 0.218],
    ],
    0.071,
  );
  // Small loose strands pick up the warm backlight around the silhouette.
  for (let j = 0; j < 19; j++) {
    const x = random() * 0.942 - 0.44,
      y = 0.829 - 0.82 * (x - 0.136) ** 2 + 0.104 * random(),
      z = random() * 0.53 - 0.265;
    lock(
      [
        [x - 0.161, y - 0.124, z],
        [x - 0.09, y + 0.011, z],
        [x + 0.022, y + 0.026, z],
        [x + 0.079, y - 0.062, z],
      ],
      0.012,
    );
  }
  // The hair moves as a single unit; batch the locks into one draw call.
  const parts: T.BufferGeometry[] = [];
  for (const child of locks.children) {
    if (!(child instanceof T.Mesh)) continue;
    const count = child.geometry.attributes.position.count;
    const color = new T.BufferAttribute(new Float32Array(count * 3), 3);
    const { r, g, b } = child.material.color;
    for (let i = 0; i < count; i++) color.setXYZ(i, r, g, b);
    child.geometry.setAttribute("color", color);
    parts.push(child.geometry);
    child.material.dispose();
  }
  locks.clear();
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  const hair = shape(locks, merged, 0xffffff, 0, 0, 0).material;
  hair.roughness = 0.51;
  hair.vertexColors = true;
  hair.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
        float edge=pow(1.0-abs(dot(normal,normalize(vViewPosition))),3.0);
        outgoingLight+=vec3(1.,.43,.095)*edge*smoothstep(-.16,.88,normal.y)*.79;
        #include <opaque_fragment>`,
    );
  };
}
