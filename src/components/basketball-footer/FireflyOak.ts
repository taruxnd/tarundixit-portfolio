import { lantern } from "@/app/moonlit/skyDetails";
import { barkRelief } from "./OakSurface";
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Point = [number, number, number];
const { sin, cos, PI } = Math;

// Bake each rigid part into one vertex-coloured mesh.
function sculpt(keepUV = false) {
  const parts: T.BufferGeometry[] = [];
  function add(g: T.BufferGeometry, color: number) {
    if (!keepUV) g.deleteAttribute("uv");
    if (!g.hasAttribute("color")) {
      const c = new T.Color(color),
        attr = new T.Float32BufferAttribute(
          new Float32Array(g.getAttribute("position").count * 3),
          3,
        );
      for (let i = 0; i < attr.count; i++) attr.setXYZ(i, c.r, c.g, c.b);
      g.setAttribute("color", attr);
    }
    parts.push(g);
  }
  function oval(p: Point, r: Point, color: number, angle = 0) {
    const g = new T.SphereGeometry(1, 16, 12);
    add(
      g
        .scale(...r)
        .rotateZ(angle)
        .translate(...p),
      color,
    );
  }
  function path(
    points: Point[],
    radius: number,
    color: number,
    end = 1,
    bark = false,
  ) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
    );
    // The trunk needs fine rings for its bark; thinner wood gets fewer.
    const [n, m] = !bark
      ? [12, 8]
      : radius > 10
        ? [64, 80]
        : radius > 3
          ? [48, 48]
          : radius > 1.4
            ? [28, 24]
            : [10, 7];
    const g = new T.TubeGeometry(curve, n, radius, m, false);
    if (bark) {
      const uv = g.getAttribute("uv");
      for (let k = 0; k < uv.count; k++) {
        uv.setXY(
          k,
          uv.getY(k) +
            radius * 0.117 +
            0.032 * sin(uv.getX(k) * 13 + uv.getY(k) * PI * 4),
          uv.getX(k) * 0.83 + (radius % 1) * 0.15,
        );
      }
    }
    const pos = g.getAttribute("position"),
      colors = new Float32Array(pos.count * 3),
      base = new T.Color(color);
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        center = curve.getPointAt(t);
      for (let j = 0; j <= m; j++) {
        const k = i * (m + 1) + j,
          a = (j * 2 * PI) / m;
        let grain = 0;
        if (bark) {
          const phase = t * 7 + radius * 0.34;
          const angle =
            a + 0.14 * sin(phase + a * 2) + 0.065 * cos(phase * 3 - 3 * a);
          grain =
            sin(7 * angle + 3 * t + sin(4 * a + t * 14)) * 0.47 +
            sin(13 * angle - t * 7) * 0.24 +
            sin(5 * a + t * 10) * 0.35 +
            sin(22 * angle + sin(11 * a + t * 9) * 1.3 + t * 24) * 0.14;
        }
        const swell = (1 + (end - 1) * t) * (1 + 0.075 * grain);
        pos.setXYZ(
          k,
          center.x + (pos.getX(k) - center.x) * swell,
          center.y + (pos.getY(k) - center.y) * swell,
          center.z + (pos.getZ(k) - center.z) * swell,
        );
        const shade = (1 + 0.38 * grain) * (bark ? 0.78 : 1);
        colors[k * 3] = base.r * shade;
        colors[k * 3 + 1] = base.g * shade;
        colors[k * 3 + 2] = base.b * shade;
      }
    }
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    add(g, color);
  }
  function finish(lit = true) {
    const geo = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    parts.length = 0;
    const options = { vertexColors: true, side: T.DoubleSide };
    return new T.Mesh(
      geo,
      lit
        ? new T.MeshStandardMaterial({ ...options, roughness: 0.77 })
        : new T.MeshBasicMaterial(options),
    );
  }
  return { add, oval, path, finish };
}

function crow() {
  const body = sculpt(),
    head = sculpt();
  const ink = 0x171825;
  for (const x of [-1.6, 1.5]) {
    body.path(
      [
        [x, 4, 0],
        [x + 0.4, 1, 0],
        [x + 2, 0.6, 1],
        [x + 2.3, -0.45, 1],
      ],
      0.43,
      0x4c3930,
      0.25,
    );
    body.path(
      [
        [x, 0.8, 0],
        [x - 1, 0.4, 1],
        [x - 1.3, -0.4, 1],
      ],
      0.31,
      ink,
      0.25,
    );
  }
  for (let i = 0; i < 4; i++)
    body.oval([-7, 4 + i * 0.6, 0], [6.5, 0.85, 1], ink, 0.36 + i * 0.065);
  body.oval([-0.3, 7, 0], [6.2, 6.6, 5], ink, -0.41);
  body.oval([-2.5, 7.2, 3], [6.3, 3.7, 2.5], 0x232738, 0.57);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4; i++)
      body.oval(
        [
          -7.5 + row * 1.9 + i * 0.52,
          4.3 + i * 1.18 + row * 0.4,
          4.45 + row * 0.45,
        ],
        [3.7 - row * 0.72, 0.75, 0.46],
        [0x252937, 0x303548, 0x353b50][row],
        0.43 + i * 0.055,
      );
  // Ribbed wool collar, two draped ends and individual tassels.
  for (let i = 0; i < 3; i++)
    body.oval(
      [1, 10.6 + i * 0.95, 0],
      [6.8, 1.53, 6.05],
      i === 1 ? 0xda1422 : 0xb51020,
      -0.21,
    );
  for (let i = 0; i < 21; i++) {
    const a = (i * PI) / 20,
      x = 1 + 6.52 * cos(a),
      z = 6 * sin(a);
    body.path(
      [
        [x, 13.1 - 0.2 * x, z],
        [x + 0.28, 11.6 - 0.2 * x, z + 0.18],
        [x, 10 - 0.2 * x, z],
      ],
      0.19,
      0xf43432,
    );
  }
  for (const side of [0, 1]) {
    const x = 4 + side * 2.2,
      y = 1.7 + side * 1.6;
    for (let i = 0; i < 7; i++) {
      const u = x + i * 0.39;
      body.path(
        [
          [u - 1, 11, 5],
          [u, 8, 5.1],
          [u - 0.3, y + 2, 5],
          [u + 0.2, y, 5],
        ],
        0.36,
        i % 2 ? 0xa40a1b : 0xd51a24,
      );
      body.path(
        [
          [u + 0.2, y, 5],
          [u + 0.1, y - 0.5, 5],
          [u + 0.4, y - 1.1 - (i % 2) * 0.42, 5],
        ],
        0.16,
        0xc82326,
      );
    }
  }
  head.oval([0, 2.8, 0], [5.6, 5.65, 5.35], 0x1b1c2b);
  head.path(
    [
      [4, 2.8, 0],
      [6, 3, 0],
      [8.8, 2.5, 0],
    ],
    1.42,
    0x605a51,
    0.06,
  );
  head.oval([5.4, 2, 0], [3, 0.57, 1.43], ink, 0.19);
  head.oval([2.3, 4, 4.6], [1.7, 1.83, 0.87], 0x916334);
  head.oval([2.45, 4.12, 4.95], [1.46, 1.59, 0.93], 0x110d0b);
  head.oval([2.9, 4.76, 5.85], [0.51, 0.51, 0.35], 0xffffff);
  const bird = body.finish(),
    face = head.finish();
  face.position.set(2.1, 12, 0);
  bird.add(face);
  return { bird, face };
}

/** Lantern units to tree units, and how far it hangs below its branch. */
const LAMP = 17,
  DROP = 1.24;

/** `scale` is the tree's size on screen; the lantern's light needs it. */
export function buildOak(right: number, scale: number) {
  const tree = new T.Group(),
    wood = sculpt(),
    light = sculpt();
  let seed = 77;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const timber = sculpt(true);
  const bough = (p: Point[], r: number, end = 0.07) =>
    timber.path(p, r, 0x9e5a3e, end, true);
  // A bare tree is all twigs: each limb sends out forks that fork again.
  const twig = (from: T.Vector3, angle: number, length: number, r: number) => {
    const bend = (rand() - 0.5) * 0.9,
      z = from.z;
    const at = (t: number): Point => [
      from.x + cos(angle + bend * t) * length * t,
      from.y + sin(angle + bend * t) * length * t,
      z + (rand() - 0.5) * 2 * t,
    ];
    const points = [at(0), at(0.35), at(0.7), at(1)];
    bough(points, r, 0.2);
    if (r < 0.55) return;
    for (const [i, side] of [
      [1, 1],
      [2, -1],
    ])
      twig(
        new T.Vector3(...points[i]),
        angle + bend * 0.6 + side * (0.5 + rand() * 0.45),
        length * (0.5 + rand() * 0.2),
        r * 0.56,
      );
  };
  /** `r` is the wood's radius, `fork` its twigs', which start at `from`. */
  const limb = (
    p: Point[],
    r: number,
    forks = 0,
    fork = Math.max(0.75, r * 0.24),
    from = 0.45,
  ) => {
    bough(p, r);
    const curve = new T.CatmullRomCurve3(p.map((v) => new T.Vector3(...v)));
    for (let i = 0; i < forks; i++) {
      const t = from + ((0.98 - from) * (i + rand() * 0.5)) / forks;
      const along = curve.getTangentAt(t);
      const heading = Math.atan2(along.y, along.x);
      // Reach for the light: lean each fork toward straight up.
      const lean = Math.atan2(sin(PI / 2 - heading), cos(PI / 2 - heading));
      twig(
        curve.getPointAt(t),
        heading + lean * (0.35 + rand() * 0.5),
        9 + rand() * 7,
        fork,
      );
    }
  };
  limb(
    [
      [0, -6, 0],
      [-5, 20, 0],
      [-3, 40, 0],
      [2, 62, 0],
      [0, 80, 0],
      [9, 96, 0],
      [8, 108, 0],
      [3, 116, 1],
      [4, 124, 0],
    ],
    13,
    6,
    1.1,
    0.84,
  );
  for (let i = -3; i <= 3; i++)
    limb(
      [
        [-5, 25, 2],
        [-4 + i * 2, 11, 6],
        [i * 6, 5, 9],
        [i * 11, 1, 12],
      ],
      4.7,
    );
  limb(
    [
      [1, 64, 0],
      [-12, 73, 1],
      [-25, 71, 1],
      [-40, 72, 1],
      [-57, 77, 0],
      [-65, 90, 0],
    ],
    6.6,
    4,
  );
  limb(
    [
      [-50, 75, 0],
      [-58, 83, -1],
      [-55, 94, 0],
    ],
    2.3,
    2,
  );
  limb(
    [
      [6, 88, 0],
      [-8, 99, 0],
      [-28, 105, -3],
      [-43, 99, -2],
      [-58, 106, 0],
    ],
    4.8,
    6,
  );
  limb(
    [
      [-13, 101, 0],
      [-20, 112, 0],
      [-38, 117, 0],
    ],
    2.7,
    4,
  );
  limb(
    [
      [2, 73, 0],
      [right * 0.48, 87, 0],
      [right, 88, 0],
      [right + 16, 96, 0],
    ],
    5.6,
    4,
  );
  limb(
    [
      [9, 96, 0],
      [20, 101, 1],
      [29, 112, -1],
      [41, 117, 0],
    ],
    3.7,
    5,
  );
  const trunk = timber.finish();
  const relief = barkRelief();
  const surface = trunk.material as T.MeshStandardMaterial;
  surface.map = relief;
  surface.bumpMap = relief;
  surface.bumpScale = 1.05;
  surface.roughness = 0.96;
  tree.add(trunk);
  const bulbs: Point[] = [];
  for (const [a, b, h, k, sag] of [
    // Every string is tied from one limb to another.
    [-58, -28, 106, 105, 7],
    [-28, 8, 105, 97, 7],
    [-37, 7, 117, 114, 9],
    [7, 40, 114, 117, 8],
    [20, right + 15, 101, 96, 6],
    [7, right, 87, 88, 9],
  ]) {
    if (b - a < 12) continue;
    const wire = (t: number): Point => [
      a + (b - a) * t,
      h + (k - h) * t - 4 * t * (1 - t) * sag,
      14,
    ];
    wood.path(
      [wire(0), wire(0.25), wire(0.5), wire(0.75), wire(1)],
      0.24,
      0x633c1c,
    );
    for (let i = 0; i < 6; i++) {
      const [x, y, z] = wire((i + 0.5) / 6);
      wood.oval([x, y - 0.5, z], [0.56, 0.9, 0.56], 0x92612a);
      light.oval([x, y - 1.6, z], [0.92, 1.12, 0.92], 0xfff7bc);
      bulbs.push([x, y - 1.6, z + 1.5]);
    }
  }
  tree.add(wood.finish(), light.finish(false));
  const halo = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader:
      "varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec2 v; void main(){float d=length(v-.5);gl_FragColor=vec4(1.,.55,.1,exp(-10.*d)*.95);}",
  });
  const glows = new T.InstancedMesh(
    new T.PlaneGeometry(12, 12),
    halo,
    bulbs.length,
  );
  bulbs.forEach(([x, y, z], i) =>
    glows.setMatrixAt(i, new T.Matrix4().makeTranslation(x, y, z)),
  );
  tree.add(glows);
  const { bird, face } = crow();
  bird.position.set(-35, 74, 11);
  tree.add(bird);
  const branch = new T.Group();
  branch.position.set(right, 88, 6);
  branch.scale.setScalar(LAMP);
  const hanger = new T.Group();
  hanger.position.y = -DROP;
  branch.add(hanger);
  tree.add(branch);
  const { lamp, animate } = lantern(hanger, DROP, LAMP * scale);
  return { tree, bird, face, relief, lamp, animate };
}
