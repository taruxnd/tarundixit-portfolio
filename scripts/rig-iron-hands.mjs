/**
 * Adds wrists and closing fingers to the walking Iron Man rig.
 *
 *   TOOLS=<dir with @gltf-transform/*, meshoptimizer> \
 *     node scripts/rig-iron-hands.mjs <iron-man.glb without hands> public/models/iron-man.glb
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const require = createRequire(pathToFileURL(`${process.env.TOOLS}/x.js`));
const load = (name) => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { dequantize, meshopt } = await load("@gltf-transform/functions");
const { MeshoptDecoder, MeshoptEncoder } = await load("meshoptimizer");
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);

const [, , source, output] = process.argv;
const doc = await new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder })
  .read(source);
await doc.transform(dequantize());
const root = doc.getRoot();
const skin = root.listSkins()[0];
const joints = skin.listJoints();
if (joints.some((j) => j.getName() === "RHand")) throw new Error("Hands are already rigged");
const index = (name) => skin.listJoints().findIndex((j) => j.getName() === name);
const step = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Every bone rests unrotated, so mesh → model space is one scale and offset.
const inverse = skin.getInverseBindMatrices();
const matrices = joints.map((_, i) => inverse.getElement(i, []));
const hips = joints[0].getWorldTranslation();
const size = matrices[0][0];
const offset = [0, 1, 2].map((k) => matrices[0][12 + k] + hips[k]);
// Each finger: knuckle height, tip height, and where it sits front to back at
// both. They hinge near the back of the hand, like the real plates would.
const fingers = [
  [0.503, 0.46, 0.035, 0.049, 0.2185],
  [0.501, 0.454, 0.02, 0.0225, 0.222],
  [0.502, 0.458, 0.003, -0.003, 0.2185],
  [0.509, 0.471, -0.008, -0.0225, 0.2095],
];
const hinge = [0, 0.34, 0.66];
const rest = {};
for (const [side, s] of [["R", -1], ["L", 1]]) {
  rest[`${side}Hand`] = [`${side}Elbow`, [s * 0.2, 0.55, 0.012]];
  fingers.forEach(([top, tip, z0, z1, x], f) =>
    hinge.forEach((u, k) => {
      const parent = k ? `${side}Finger${f + 1}${k}` : `${side}Hand`;
      rest[`${side}Finger${f + 1}${k + 1}`] = [
        parent,
        [s * x, top + (tip - top) * u, z0 + (z1 - z0) * u],
      ];
    }),
  );
  rest[`${side}Thumb`] = [`${side}Hand`, [s * 0.198, 0.532, 0.042]];
}
for (const [name, [parent, at]] of Object.entries(rest)) {
  const above = skin.listJoints()[index(parent)];
  const from = above.getWorldTranslation();
  const node = doc.createNode(name).setTranslation(at.map((v, k) => v - from[k]));
  above.addChild(node);
  skin.addJoint(node);
  matrices.push([size, 0, 0, 0, 0, size, 0, 0, 0, 0, size, 0, ...offset.map((v, k) => v - at[k]), 1]);
}
inverse.setArray(new Float32Array(matrices.flat()));

/** Groups vertices into the separate armour plates they belong to. */
function plates(prim) {
  const position = prim.getAttribute("POSITION"),
    indices = prim.getIndices().getArray();
  const seen = new Map();
  const parent = Array.from({ length: position.getCount() }, (_, i) => {
    const key = position.getElement(i, []).map((v) => Math.round(v * 1e6)).join();
    if (!seen.has(key)) seen.set(key, i);
    return seen.get(key);
  });
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = find(indices[i]);
    parent[find(indices[i + 1])] = a;
    parent[find(indices[i + 2])] = find(a);
  }
  const groups = new Map();
  for (let i = 0; i < parent.length; i++) {
    const p = position.getElement(i, []).map((v, k) => v * size + offset[k]);
    const id = find(i);
    const g = groups.get(id) ?? { lo: [9, 9, 9], hi: [-9, -9, -9], n: 0 };
    p.forEach((v, k) => {
      g.lo[k] = Math.min(g.lo[k], v);
      g.hi[k] = Math.max(g.hi[k], v);
    });
    g.n++;
    groups.set(id, g);
  }
  return { of: (i) => groups.get(find(i)), groups };
}

let moved = 0;
for (const mesh of root.listMeshes())
  for (const prim of mesh.listPrimitives()) {
    const position = prim.getAttribute("POSITION");
    const bones = prim.getAttribute("JOINTS_0"),
      weights = prim.getAttribute("WEIGHTS_0");
    const plate = plates(prim);
    if (process.env.DEBUG)
      for (const g of plate.groups.values())
        if (g.hi[0] < -0.165 && g.lo[1] < 0.53 && g.lo[1] > 0.44)
          console.log(g.n, g.lo.map((v) => v.toFixed(3)).join(), g.hi.map((v) => v.toFixed(3)).join());
    for (let i = 0; i < position.getCount(); i++) {
      let [x, y, z] = position.getElement(i, []).map((v, k) => v * size + offset[k]);
      const side = x < 0 ? "R" : "L";
      const out = Math.abs(x);
      if (y > 0.565 || out < 0.165) continue;
      const j = bones.getElement(i, []),
        w = weights.getElement(i, []);
      if (!j.some((b, k) => b === index(`${side}Elbow`) && w[k] > 0.9)) continue;
      moved++;
      const hand = 1 - step(0.54, 0.562, y);
      const share = {};
      const { lo, hi } = plate.of(i);
      const middle = lo.map((v, k) => (v + hi[k]) / 2);
      const finger = hi[1] < 0.516 && Math.max(Math.abs(lo[0]), Math.abs(hi[0])) < 0.2285;
      // The thumb leaves the palm forward and inward. The back plate is rigid.
      if (z > 0.041 && y > 0.503 && out < 0.208) {
        const thumb = step(0.041, 0.047, z) * (1 - step(0.532, 0.545, y));
        share.Thumb = thumb;
        share.Hand = 1 - thumb;
      } else if (finger && y < 0.514) {
        // Small plates turn as one piece. Only the sleeves beneath them bend.
        const rigid = hi[1] - lo[1] < 0.027;
        const [my, mz] = rigid ? [middle[1], middle[2]] : [y, middle[2]];
        const f = mz > 0.0285 ? 0 : mz > 0.0115 ? 1 : mz > -0.0045 ? 2 : 3;
        const [knuckle, tip] = fingers[f];
        const u = (knuckle - my) / (knuckle - tip);
        const soft = rigid ? 0.001 : 0.07;
        const [a, b, c] = hinge.map((h) => step(h - soft, h + soft, u));
        share[`Finger${f + 1}1`] = (rigid ? 1 : a) * (1 - b);
        share[`Finger${f + 1}2`] = b * (1 - c);
        share[`Finger${f + 1}3`] = c;
        share.Hand = rigid ? 0 : 1 - a;
      } else share.Hand = 1;
      const top = [["Elbow", 1 - hand], ...Object.entries(share).map(([n, v]) => [n, v * hand])]
        .filter(([, v]) => v > 0.002)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      const total = top.reduce((sum, [, v]) => sum + v, 0);
      while (top.length < 4) top.push(null);
      bones.setElement(i, top.map((t) => (t ? index(side + t[0]) : 0)));
      weights.setElement(i, top.map((t) => (t ? t[1] / total : 0)));
    }
  }
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
await new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder })
  .write(output, doc);
console.log(output, moved, "vertices", Math.round(fs.statSync(output).size / 1024) + " KB");
