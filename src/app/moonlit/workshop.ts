import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { createSeededRandom } from "@/components/hero-garden/plants";
import { fingers, limb, reach } from "./hands";
import { group, shape } from "./walker";
import { hammerCharge } from "./hammerCharge";
import { beats, flyer } from "./stormPlan";

// Everything here is measured in Thor's own height: he is one unit tall,
// stands on y = 0 and faces +z. scripts/rig-thor.mjs builds the model.
const { clamp, lerp, smoothstep, smootherstep: ease } = T.MathUtils;

/** How far in front of him the hive stands. */
const REACH = 0.37;
const LANDING = 0.95;

/** One moment of the upper body, in radians. The left hand works by reach. */
const channels = [
  "chestX", "chestY", "headX", "headY", "headZ",
  "armX", "armY", "armZ", "elbowX", "wristX", "wristZ",
  "steady", "drop",
] as const;
type Channel = (typeof channels)[number];
type Pose = Record<Channel, number>;

const contact: Pose = {
  chestX: 0.24, chestY: 0.16, headX: 0.2, headY: 0, headZ: 0.03,
  armX: -0.62, armY: 0.2, armZ: 0.42, elbowX: -0.7, wristX: 0.62, wristZ: -0.22,
  steady: 1, drop: 0.012,
};
const raised: Pose = {
  chestX: 0.07, chestY: -0.17, headX: 0.27, headY: 0.17, headZ: -0.03,
  armX: -0.62, armY: -0.32, armZ: 0.3, elbowX: -1.72, wristX: -0.12, wristZ: -0.12,
  steady: 1, drop: 0.004,
};
const resting: Pose = {
  chestX: 0.04, chestY: 0.05, headX: 0.22, headY: 0.1, headZ: 0.1,
  armX: 0.02, armY: 0.05, armZ: 0.3, elbowX: -0.32, wristX: 0.62, wristZ: -0.1,
  steady: 0, drop: 0,
};
const falling: Pose = {
  chestX: 0.1, chestY: -0.12, headX: 0.1, headY: 0.1, headZ: 0,
  armX: -1.75, armY: -0.1, armZ: 0.2, elbowX: -0.6, wristX: 0.6, wristZ: 0,
  steady: 0, drop: 0,
};
const skyward: Pose = {
  chestX: -0.04, chestY: -0.1, headX: -0.3, headY: 0.1, headZ: 0,
  armX: -2.05, armY: -0.1, armZ: 0.16, elbowX: -0.4, wristX: 0.68, wristZ: 0,
  steady: 0, drop: 0,
};
const levelled: Pose = {
  chestX: 0.06, chestY: 0.3, headX: -0.42, headY: -0.1, headZ: 0,
  armX: -1.78, armY: 0.05, armZ: 0.2, elbowX: -0.2, wristX: 0.85, wristZ: 0,
  steady: 0, drop: 0,
};
const hovering: Pose = {
  chestX: 0.02, chestY: 0.1, headX: -0.08, headY: 0.3, headZ: 0.06,
  armX: -0.15, armY: 0, armZ: 0.12, elbowX: -0.4, wristX: 0.6, wristZ: -0.1,
  steady: 0, drop: 0,
};
const change = (pose: Pose, by: Partial<Pose>): Pose => ({ ...pose, ...by });
const rebound = change(contact, { armX: -0.65, elbowX: -0.77, wristX: 0.51, chestX: 0.225 });
// Clear of the roof, on the way to and from his side.
const over = change(contact, { armX: -0.6, armZ: 0.34, elbowX: -1.2, wristX: 0.35, chestX: 0.14, armY: 0, steady: 0.8 });
const wound = change(raised, { armX: -0.66, elbowX: -1.8, wristX: -0.2, chestX: 0.05 });
const admiring = change(resting, { headX: 0.2, headY: 0.2, headZ: -0.1, chestY: 0.1, armX: -0.02 });

/** A slow lift, a breath at the top, then the hammer's own weight. */
type Move = "ease" | "strike" | "bounce";
const HITS = [1.95, 4.5];
const script: [number, Pose, Move][] = [
  [0, contact, "ease"],
  [0.3, contact, "ease"],
  [1.42, raised, "ease"],
  [1.6, wound, "ease"],
  [HITS[0], contact, "strike"],
  [2.13, rebound, "bounce"],
  [2.6, contact, "ease"],
  [2.85, contact, "ease"],
  [3.97, raised, "ease"],
  [4.15, wound, "ease"],
  [HITS[1], contact, "strike"],
  [4.68, rebound, "bounce"],
  [5.15, contact, "ease"],
  [5.55, contact, "ease"],
  [6.35, over, "ease"],
  [7.7, resting, "ease"],
  [9.4, admiring, "ease"],
  [10.7, over, "ease"],
  [11.5, contact, "ease"],
];
const LOOP = script[script.length - 1][0];

// The trunk leads and the wrist follows, so each swing uncoils like a whip.
const lag: Record<Channel, number> = {
  chestX: 0.85, chestY: 0.85, headX: 0.9, headY: 0.9, headZ: 1,
  armX: 1, armY: 1, armZ: 1, elbowX: 1.15, wristX: 1.45, wristZ: 1.3,
  steady: 0.9, drop: 1,
};
function act(clock: number, out: Pose) {
  let i = 1;
  while (i < script.length - 1 && clock > script[i][0]) i++;
  const [start, from] = script[i - 1],
    [end, to, move] = script[i];
  const u = clamp((clock - start) / (end - start), 0, 1);
  for (const c of channels) {
    const v =
      move === "strike"
        ? u ** (2.1 * lag[c])
        : move === "bounce"
          ? 1 - (1 - u) ** 2
          : ease(u ** lag[c], 0, 1);
    out[c] = lerp(from[c], to[c], v);
  }
  return out;
}

const aim = new T.Vector3(),
  turnTop = new T.Quaternion();

/** Turns the left hand from rest so it points along `d` with its palm at `n`. */
function facing(d: T.Vector3, n: T.Vector3) {
  const basis = (a: T.Vector3, b: T.Vector3) => {
    const x = a.clone().normalize();
    const y = b.clone().addScaledVector(x, -b.dot(x)).normalize();
    return new T.Matrix4().makeBasis(x, y, x.clone().cross(y));
  };
  const from = basis(new T.Vector3(0.307, -0.952, 0), new T.Vector3(-0.952, -0.307, 0));
  return new T.Quaternion().setFromRotationMatrix(basis(d, n).multiply(from.invert()));
}

export async function loadThor() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.loadAsync("/models/thor.glb");
  const joint = (name: string) => model.getObjectByName(name)!;
  const chest = joint("Chest"),
    head = joint("Head"),
    cape = joint("Cape"),
    hips = joint("Hips");
  const [arm, elbow, wrist] = ["RArm", "RElbow", "RHand"].map(joint);
  const palm = joint("LHand");
  const left = limb(joint("LArm"), joint("LElbow"), palm.position.clone());
  const legs = [-1, 1].map((s) => {
    const side = s < 0 ? "R" : "L";
    return {
      s,
      leg: limb(joint(side + "Thigh"), joint(side + "Shin"), new T.Vector3(s * 0.012, -0.235, -0.01)),
      // He stands with his left foot toward the hive.
      foot: new T.Vector3(s * 0.108, 0.057, s * 0.055 - 0.02),
    };
  });
  const names = ["Finger"];
  const grasp = fingers(model, "R", names, [0.95, 1.15, 0.75]),
    rest = fingers(model, "L", names, [0.8, 1, 0.6]);
  const textures = new Set<T.Texture>();
  model.traverse((node) => {
    if (!(node instanceof T.Mesh)) return;
    // The renderer sorts by this. Left empty, it poses every vertex to find it.
    if (node instanceof T.SkinnedMesh) {
      node.frustumCulled = false;
      node.geometry.computeBoundingSphere();
      node.boundingSphere = node.geometry.boundingSphere!.clone();
    }
    // Lift his dark armour off the night, as the Iron Man suit is.
    node.material.color.multiplyScalar(1.55);
    if (node.material.map) textures.add(node.material.map);
  });
  // The handle lies through his fist, with the head on the thumb's side.
  const hammer = new T.Group();
  hammer.add(joint("Hammer"));
  hammer.position.set(-0.0145, -0.0546, 0.004);
  hammer.rotation.x = Math.PI / 2;
  wrist.add(hammer);
  grasp(1);

  const target = new T.Vector3(),
    pole = new T.Vector3(),
    trunk = new T.Matrix4(),
    trunkTurn = new T.Quaternion(),
    wanted = new T.Quaternion(),
    twist = new T.Quaternion();
  const forearm = left.lower.clone().normalize();
  // Where the left hand goes: flat on the roof, or loose by his side.
  const onRoof = new T.Vector3(0.105, 0.6, 0.243),
    atSide = new T.Vector3(0.225, 0.545, 0.03);
  const flat = facing(new T.Vector3(-0.12, -0.42, 1), new T.Vector3(-0.25, -1, -0.3)),
    loose = facing(new T.Vector3(0.06, -1, 0.16), new T.Vector3(-1, 0, -0.25));

  /** `fall` is 1 while he is in the air, and `crouch` 1 as he lands. */
  function pose(t: number, p: Pose, fall: number, crouch: number, stream = 0.9 * fall) {
    const breath = Math.sin(t * 1.5);
    hips.position.y = 0.533 - p.drop - 0.055 * crouch;
    hips.position.z = 0.02 * p.chestX - 0.03 * crouch;
    hips.rotation.set(0.14 * crouch + 0.12 * p.chestX, 0.25 * p.chestY, 0);
    chest.rotation.set(
      0.88 * p.chestX + 0.007 * breath + 0.3 * crouch,
      0.75 * p.chestY,
      0.012 * Math.sin(t * 0.7),
    );
    head.rotation.set(
      p.headX - 0.1 * crouch - 0.004 * breath,
      p.headY - 0.5 * p.chestY,
      p.headZ,
    );
    // The cape hangs straight however he leans, and streams up as he drops.
    cape.rotation.set(
      -0.75 * (chest.rotation.x + hips.rotation.x) + 0.07 + (0.022 + 0.05 * fall) * Math.sin(t * (1.1 + 1.6 * fall)) + stream,
      -0.3 * p.chestY,
      0.018 * Math.sin(t * 0.9),
    );
    arm.rotation.set(p.armX - 0.01 * breath, p.armY, p.armZ);
    elbow.rotation.set(p.elbowX, 0.35 * p.armY, 0.2);
    wrist.rotation.set(p.wristX, 0, p.wristZ);

    // Planted boots: the knees give as his weight shifts.
    hips.updateMatrix();
    chest.updateMatrix();
    trunk.copy(hips.matrix).invert();
    for (const { s, leg, foot } of legs) {
      target.copy(foot);
      target.y += fall * (s > 0 ? 0.17 : 0.03);
      target.z += fall * (s > 0 ? 0.1 : -0.12);
      reach(leg, target.applyMatrix4(trunk), pole.set(s * 0.12, 0, 1));
    }

    // The steadying hand stays on the roof while the body moves over it.
    trunk.multiplyMatrices(hips.matrix, chest.matrix).invert();
    trunkTurn.setFromRotationMatrix(trunk);
    const steady = p.steady;
    target.lerpVectors(atSide, onRoof, steady);
    // Lift it clear of the eaves on the way there and back.
    target.y += 0.05 * Math.sin(Math.PI * steady);
    target.lerp(pole.set(0.36, 0.7, 0.05), fall);
    reach(left, target.applyMatrix4(trunk), pole.set(0.75, -0.6, -0.35));
    wanted.slerpQuaternions(loose, flat, steady).premultiply(trunkTurn);
    // Share the turn of the palm between forearm and wrist.
    turnTop.copy(left.top.quaternion).multiply(left.middle.quaternion).invert();
    twist.copy(turnTop).multiply(wanted);
    const along = twist.x * forearm.x + twist.y * forearm.y + twist.z * forearm.z;
    twist.set(0, 0, 0, 1).setFromAxisAngle(forearm, Math.atan2(along, twist.w) * (twist.w < 0 ? -1 : 1));
    left.middle.quaternion.multiply(twist);
    turnTop.copy(left.top.quaternion).multiply(left.middle.quaternion).invert();
    palm.quaternion.copy(turnTop).multiply(wanted);
    rest(0.34 - 0.22 * steady + 0.03 * breath, 0.2);
  }
  pose(0, resting, 0, 0);

  function dispose() {
    model.removeFromParent();
    model.traverse((node) => {
      if (!(node instanceof T.Mesh)) return;
      if (node instanceof T.SkinnedMesh) node.skeleton.dispose();
      node.geometry.dispose();
      node.material.dispose();
    });
    for (const texture of textures) texture.dispose();
  }
  /** The head of the hammer, where the lightning meets it. */
  const tip = new T.Object3D();
  tip.position.set(0, 0.178, 0);
  hammer.add(tip);
  return { model, textures, tip, charge: hammerCharge(tip), pose, dispose };
}
export type Thor = Awaited<ReturnType<typeof loadThor>>;

/** Sawn planks: long soft grain with the odd darker streak. */
function grain(shader: T.WebGLProgramParametersWithUniforms) {
  shader.vertexShader =
    "attribute float plank;varying vec4 wood;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n wood=vec4(uv,plank,position.z);",
    );
  shader.fragmentShader =
    "varying vec4 wood;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      vec2 q=vec2(wood.x*3.,wood.y*9.+wood.z*17.);
      float wave=sin(q.y*2.3+sin(q.x*1.7+wood.z*5.)*.9);
      float line=sin(q.y*7.+wave*2.+sin(q.x*3.)*.4);
      diffuseColor.rgb*=.86+.1*wave+.09*line+.12*fract(sin(wood.z*91.7)*43.);`,
    );
}

/** Joins boxes into one mesh. Each is [size, position, tilt about z]. */
type Plank = [[number, number, number], [number, number, number], number?];
function planks(parent: T.Object3D, color: number, list: Plank[]) {
  const points: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    ids: number[] = [],
    index: number[] = [];
  const matrix = new T.Matrix4(),
    tilt = new T.Quaternion(),
    one = new T.Vector3(1, 1, 1);
  list.forEach(([size, at, angle = 0], id) => {
    const box = new T.BoxGeometry(...size);
    tilt.setFromAxisAngle(aim.set(0, 0, 1), angle);
    box.applyMatrix4(matrix.compose(new T.Vector3(...at), tilt, one));
    const start = points.length / 3;
    points.push(...box.attributes.position.array);
    normals.push(...box.attributes.normal.array);
    uvs.push(...box.attributes.uv.array);
    for (let i = 0; i < box.attributes.position.count; i++) ids.push(id + 1);
    for (const i of box.index!.array) index.push(start + i);
    box.dispose();
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("plank", new T.Float32BufferAttribute(ids, 1));
  geometry.setIndex(index);
  const mesh = shape(parent, geometry, color, 0, 0, 0);
  mesh.material.onBeforeCompile = grain;
  return mesh;
}

/**
 * A half-built beehive on a post. Its doorway faces +z. The right side is
 * still open: bare rafters, a gap in the boards, and the combs inside.
 */
function beehive(parent: T.Object3D) {
  const hive = group(parent);
  const w = 0.2,
    d = 0.18,
    floor = 0.31,
    wall = 0.17;
  planks(hive, 0x7a4a22, [[[0.05, 0.4, 0.05], [0, 0.12, 0]]]);
  const box = group(hive, 0, floor, 0);
  const rows = 4,
    tall = wall / rows - 0.003,
    thick = 0.014;
  const row = (i: number) => 0.009 + (wall / rows) * (i + 0.5);
  // The front boards stop short of the right corner, each at its own length.
  const reach = [w, 0.146, 0.128, 0.138];
  planks(box, 0xc98a45, [
    [[w + 0.05, 0.018, d + 0.075], [0, 0, 0.012]],
    ...reach.map((long, i): Plank => [[long, tall, thick], [(long - w) / 2, row(i), (d - thick) / 2]]),
    ...reach.map((_, i): Plank => [[thick, tall, d - 0.03], [-(w - thick) / 2, row(i), 0]]),
    [[thick, tall, d - 0.03], [(w - thick) / 2, row(0), 0]],
    [[w, tall, thick], [0, row(0), -(d - thick) / 2]],
    [[w, tall, thick], [0, row(1), -(d - thick) / 2]],
  ]);
  const slope = 0.68,
    ridge = wall + 0.098;
  // The frame everything is nailed to.
  const rafter = (side: number, z: number): Plank => [
    [0.158, 0.014, 0.014],
    [side * 0.066, ridge - 0.0535, z],
    -side * slope,
  ];
  const frame = d / 2 - 0.01;
  planks(box, 0xe2ae68, [
    ...[-1, 1].flatMap((s): Plank[] => [
      [[0.016, wall, 0.016], [w / 2 - 0.008, wall / 2 + 0.009, s * frame]],
      [[w, 0.014, 0.014], [0, wall + 0.008, s * frame]],
      rafter(-1, s * frame),
      rafter(1, s * frame),
    ]),
    rafter(1, 0),
    [[0.016, 0.016, d + 0.06], [0, ridge, 0]],
  ]);
  const dark = shape(box, new T.BoxGeometry(w - 0.03, wall - 0.02, 0.004), 0x1c1009, 0, wall / 2 + 0.01, -0.062);
  dark.material.roughness = 1;
  const combs = planks(box, 0xf0a821, [
    [[w - 0.045, 0.105, 0.012], [0, 0.08, 0.01]],
    [[w - 0.045, 0.105, 0.012], [0, 0.098, -0.035]],
  ]);
  combs.material.emissive.set(0x7a4300);
  const panel = (side: number): Plank[] =>
    Array.from({ length: 3 }, (_, i): Plank => {
      const along = 0.03 + i * 0.052;
      return [
        [0.056, 0.015, d + 0.055],
        [side * along * Math.cos(slope), -along * Math.sin(slope) + 0.004 * (i % 2), 0],
        -side * slope,
      ];
    });
  // The side nearest him is the piece he is tapping home.
  const loose = group(box, 0, wall + 0.108, 0);
  planks(loose, 0x9a5a2a, panel(-1));
  const door = shape(box, new T.CircleGeometry(0.029, 24), 0x120a05, -0.034, 0.088, d / 2 + 0.002);
  const lip = shape(box, new T.TorusGeometry(0.031, 0.006, 8, 24), 0x7a4a22, -0.034, 0.088, d / 2 + 0.002);
  // What is left to fit leans against the post.
  const spare = group(parent, 0.17, 0, 0.03);
  planks(spare, 0xb57a3c, [
    [[0.045, 0.27, 0.016], [0, 0.12, 0], 0.2],
    [[0.045, 0.23, 0.016], [0.045, 0.1, 0.02], 0.3],
  ]);
  return { hive, box, loose, door, lip };
}

/** Flowers in front of his boots, so he stands in the meadow, not on it. */
function posies(parent: T.Object3D, textures: T.Texture[], size: number) {
  const random = createSeededRandom(4117);
  const dummy = new T.Object3D();
  textures.forEach((map, kind) => {
    const count = kind ? 20 : 18;
    const flowers = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map, alphaTest: 0.39, side: T.DoubleSide }),
      count,
    );
    for (let i = 0; i < count; i++) {
      const h = (kind ? 0.25 : 0.2) + random() * 0.14;
      const row = random();
      dummy.position.set(
        ((i + random()) / count - 0.5) * 1.35 + 0.16,
        h * 0.4 - 0.1 - row * 0.03,
        0.3 + row * 0.32,
      );
      dummy.rotation.z = (random() - 0.5) * 0.4;
      dummy.scale.set(h * (kind ? 0.94 : 1.6), h, 1);
      dummy.updateMatrix();
      flowers.setMatrixAt(i, dummy.matrix);
      flowers.setColorAt(i, new T.Color().setScalar(0.72 + random() * 0.24));
    }
    flowers.scale.setScalar(size);
    parent.add(flowers);
  });
}

/**
 * Thor's corner of the garden. The half-built hive is there from the start.
 * He drops in once his model has loaded, long after the hero is on screen.
 */
export function workshop(
  parent: T.Object3D,
  x: number,
  z: number,
  size: number,
  textures: T.Texture[],
) {
  const facing = 0.98;
  const place = group(parent, x, 0.02, z);
  const stand = group(place);
  stand.scale.setScalar(size);
  const bench = group(
    place,
    Math.sin(facing) * REACH * size,
    0,
    Math.cos(facing) * REACH * size,
  );
  bench.scale.setScalar(size);
  /** Just outside the hive's door, for the bee. */
  const door = bench.position
    .clone()
    .add(place.position)
    .add(new T.Vector3(0.1 * size, 0.4 * size, 0.26 * size));
  bench.rotation.y = 0.32;
  const { box, loose } = beehive(bench);
  posies(place, textures, size);
  stand.rotation.y = facing;

  // Wood chips, thrown from the roof by each tap.
  const random = createSeededRandom(77);
  const chips = new T.InstancedMesh(
    new T.BoxGeometry(0.014, 0.005, 0.009),
    new T.MeshBasicMaterial({ color: 0xffc16b }),
    9,
  );
  chips.frustumCulled = false;
  chips.visible = false;
  bench.add(chips);
  const flights = Array.from({ length: chips.count }, () => ({
    x: -0.1 - random() * 0.35,
    y: 0.45 + random() * 0.5,
    z: (random() - 0.3) * 0.5,
    spin: 6 + random() * 12,
  }));
  const chip = new T.Object3D();
  const now = { ...resting };

  let thor: Thor | undefined,
    arrived = 0,
    held = 0,
    aloft = false;
  // Where he drops from, relative to where he stands.
  const entry = new T.Vector3(-0.9 * size, 3.6 * size, 0);
  const above = entry.clone();
  const spin = new T.Euler(0, 0, 0, "YXZ"),
    centre = new T.Vector3();
  stand.rotation.order = "YXZ";

  /** His part of the storm, `a` seconds after the double tap. */
  function fly(t: number, a: number, width: number) {
    const f = flyer(a, width, "thor");
    act(held, now);
    const levels: [Pose, number][] = [
      [skyward, f.raise],
      [levelled, f.aim],
      [hovering, ease(a, 8.6, 10)],
      [falling, ease(a, beats.drop - 0.9, beats.drop)],
    ];
    for (const [to, share] of levels)
      for (const c of channels) now[c] = lerp(now[c], to[c], share);
    spin.set(f.pitch * f.up, lerp(facing, f.yaw, ease(a, 0.4, 1.6)), 0);
    spin.y = lerp(spin.y, facing, ease(a, beats.drop - 1.4, beats.drop));
    stand.rotation.set(spin.x, spin.y, 0);
    // Turn him about his middle, not his boots. The camera looks down a little.
    centre.set(0, 0.5 * size, 0).applyEuler(spin);
    above.set(
      f.x - place.position.x,
      (f.y + 0.1483 * place.position.z) / 0.988936 - place.position.y + 0.06,
      0,
    ).sub(centre);
    stand.position.copy(above).multiplyScalar(f.up);
    const air = ease(a, 0.5, 1.1);
    thor!.pose(t, now, air, f.crouch, (0.42 + 0.4 * ease(a, 0.5, 1) * (1 - ease(a, 1.6, 2.6)) - 0.1 * f.aim + 0.09 * f.aim * Math.sin(a * 7.3)) * air);
    box.rotation.z = 0;
    chips.visible = false;
  }

  function update(t: number, storm = -1, width = 0) {
    if (!thor) return;
    const charge = thor.charge.update(t, storm);
    if (storm >= 0 && storm < beats.drop) {
      if (!aloft) held = (Math.max(0, t - arrived - LANDING) + 8.1) % LOOP;
      aloft = true;
      arrived = t - storm + beats.drop;
      fly(t, storm, width);
      return charge;
    }
    aloft = false;
    stand.rotation.set(0, facing, 0);
    const age = t - arrived;
    const returning = storm >= beats.drop;
    const duration = returning ? beats.touchdown - beats.drop : LANDING;
    const fall = 1 - clamp(age / duration, 0, 1);
    const landed = Math.max(0, age - duration);
    // Ease out of hover, brake above the flowers, then absorb the last
    // bit of momentum through his knees. Finish drifting before foot contact.
    const u = 1 - fall;
    const brace = returning ? ease(u, .68, 1) : 0;
    const crouch = returning
      ? (.20 * brace + .8 * smoothstep(landed, 0, .14)) * (1 - ease(landed, .15, .77))
      : Math.exp(-3 * landed) * smoothstep(landed, 0, .12);
    const height = returning ? 1 - u*u*(2.65 - 1.65*u) : 1 - u*u;
    stand.position.copy(above).multiplyScalar(height);
    if (returning) {
      const drift = 1 - ease(u, 0, .92);
      stand.position.x = above.x * drift;
      stand.position.z = above.z * drift;
    }

    // He gathers himself and looks the hive over before the first swing.
    const clock = (landed + 8.1) % LOOP;
    act(clock, now);
    const air = returning ? 1 - ease(u, .25, 1) : 1 - ease(landed, 0.02, 0.85);
    for (const c of channels) now[c] = lerp(now[c], falling[c], air);
    const legs = returning ? 1 - ease(u, .57, 1) : 1 - smoothstep(landed, 0, .22);
    const cape = returning ? (.42 + .35 * Math.sin(u * Math.PI)) * (1 - ease(landed, 0, .65)) : .9 * legs;
    thor.pose(t, now, legs, crouch, cape);

    // Each tap shakes the hive and drives the loose half of the roof down.
    const struck = HITS.filter((hit) => clock >= hit).length;
    const since = struck ? clock - HITS[struck - 1] : -1;
    const jolt = since >= 0 ? Math.exp(-13 * since) * Math.sin(since * 62) : 0;
    const thud = age > duration ? Math.exp(-6 * landed) * Math.sin(landed * 40) : 0;
    box.rotation.z = 0.02 * jolt + 0.05 * thud;
    const seat = struck ? smoothstep(since, 0, 0.05) : 0;
    const slack = struck
      ? 1 - (struck - 1 + seat) / HITS.length + ease(clock, 8, 9.4)
      : 1;
    loose.rotation.z = -0.05 * slack;

    chips.visible = since >= 0 && since < 0.42;
    if (chips.visible) {
      flights.forEach((f, i) => {
        chip.position.set(
          -0.06 + f.x * since,
          0.56 + f.y * since - 2.3 * since * since,
          0.06 + f.z * since,
        );
        chip.rotation.set(f.spin * since, i, f.spin * since * 0.7);
        chip.scale.setScalar(1 - since / 0.42);
        chip.updateMatrix();
        chips.setMatrixAt(i, chip.matrix);
      });
      chips.instanceMatrix.needsUpdate = true;
    }
    return charge;
  }
  return {
    update,
    door,
    tip: () => thor?.tip,
    /** The middle of his standing body. */
    middle: new T.Vector3(x, 0.5 * size, z),
    size,
    /** `at` is the scene time he arrives; -Infinity if he should just be there. */
    attach(model: Thor, at: number) {
      thor = model;
      arrived = at === -Infinity ? -1000 : at;
      stand.add(model.model);
    },
    detach() {
      thor?.model.removeFromParent();
    },
  };
}
