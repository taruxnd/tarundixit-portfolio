/**
 * Gives the static Sketchfab Thor a small skeleton and compresses him.
 *
 *   TOOLS=<dir with @gltf-transform/*, meshoptimizer, sharp> \
 *     node scripts/rig-thor.mjs <thor_textured_no_rig.glb> public/models/thor.glb
 *
 * The result is one unit tall, stands on y = 0, faces +z, and every bone rests
 * unrotated. The hammer is a separate node whose origin is where he grips it.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const require = createRequire(pathToFileURL(`${process.env.TOOLS}/x.js`));
const load = (name) => import(pathToFileURL(require.resolve(name)));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { weld, textureCompress, meshopt, prune } = await load("@gltf-transform/functions");
const { MeshoptEncoder } = await load("meshoptimizer");
const sharp = require("sharp");
await MeshoptEncoder.ready;

const [, , source, output] = process.argv;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(source);
const root = doc.getRoot();

const HEIGHT = 72.2;
const place = ([x, y, z]) => [(x + 32.8) / HEIGHT, (z + 25.06) / HEIGHT, (104 - y) / HEIGHT];
const turn = ([x, y, z]) => [x, z, -y];
const step = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Bone name → parent and resting position. Mirrored pairs are added below.
const bones = {
  Hips: [null, [0, 0.54, 0]],
  Chest: ["Hips", [0, 0.6, 0]],
  Head: ["Chest", [0, 0.865, 0]],
  Cape: ["Chest", [0, 0.84, -0.06]],
};
for (const [side, s] of [["R", -1], ["L", 1]]) {
  bones[`${side}Arm`] = ["Chest", [s * 0.145, 0.8, -0.02]];
  bones[`${side}Elbow`] = [`${side}Arm`, [s * 0.235, 0.675, -0.035]];
  bones[`${side}Hand`] = [`${side}Elbow`, [s * 0.318, 0.605, -0.035]];
  // All four fingers share three joints. That is enough to make a fist.
  bones[`${side}Finger1`] = [`${side}Hand`, [s * 0.347, 0.574, -0.03]];
  bones[`${side}Finger2`] = [`${side}Finger1`, [s * 0.3544, 0.5512, -0.03]];
  bones[`${side}Finger3`] = [`${side}Finger2`, [s * 0.3606, 0.5321, -0.03]];
  bones[`${side}Thumb`] = [`${side}Hand`, [s * 0.312, 0.572, 0.004]];
  bones[`${side}Thigh`] = ["Hips", [s * 0.065, 0.52, -0.01]];
  bones[`${side}Shin`] = [`${side}Thigh`, [s * 0.085, 0.29, -0.005]];
}
const names = Object.keys(bones);
const along = (p, from, to) => {
  const [a, b] = [bones[from][1], bones[to][1]];
  const d = b.map((v, i) => v - a[i]);
  const length = Math.hypot(...d);
  return p.reduce((sum, v, i) => sum + ((v - a[i]) * d[i]) / length, 0);
};

/** How much each bone moves the point `p`. */
function influence(p, cape) {
  const [x, y] = p;
  const w = {};
  if (cape && y < 0.92) {
    w.Cape = 1 - step(0.68, 0.85, y);
    w.Chest = 1 - w.Cape;
    return w;
  }
  const side = x < 0 ? "R" : "L";
  const edge = y > 0.63 ? 0.105 : 0.2;
  const arm = step(edge, edge + 0.055, Math.abs(x));
  const elbow = step(-0.035, 0.035, along(p, `${side}Elbow`, `${side}Hand`));
  const hand = step(-0.02, 0.025, along(p, `${side}Elbow`, `${side}Hand`) - 0.1086);
  w[`${side}Arm`] = arm * (1 - elbow);
  w[`${side}Elbow`] = arm * elbow * (1 - hand);
  let palm = arm * elbow * hand;
  if (palm > 0.9) {
    if (Math.abs(x) < 0.329 && p[2] > -0.003) {
      const thumb = 1 - step(0.562, 0.58, y);
      w[`${side}Thumb`] = palm * thumb;
      palm *= 1 - thumb;
    } else {
      const s = along(p, `${side}Finger1`, `${side}Finger3`);
      const [a, b, c] = [step(-0.005, 0.006, s), step(0.019, 0.028, s), step(0.04, 0.048, s)];
      w[`${side}Finger1`] = palm * a * (1 - b);
      w[`${side}Finger2`] = palm * b * (1 - c);
      w[`${side}Finger3`] = palm * c;
      palm *= 1 - a;
    }
  }
  w[`${side}Hand`] = palm;
  const body = 1 - arm;
  const head = Math.abs(x) < 0.09 ? step(0.835, 0.885, y) : 0;
  const chest = step(0.53, 0.63, y);
  const leg = 1 - step(0.46, 0.55, y);
  const shin = 1 - step(0.25, 0.33, y);
  const left = step(-0.02, 0.02, x);
  w.Head = body * head;
  w.Chest = body * (1 - head) * chest;
  w.Hips = body * (1 - chest) * (1 - leg);
  for (const [name, share] of [["R", 1 - left], ["L", left]]) {
    w[`${name}Thigh`] = body * (1 - chest) * leg * share * (1 - shin);
    w[`${name}Shin`] = body * (1 - chest) * leg * share * shin;
  }
  return w;
}

await doc.transform(weld());
const buffer = root.listBuffers()[0];
const scene = root.listScenes()[0];
for (const child of scene.listChildren()) scene.removeChild(child);

const nodes = {};
for (const name of names) {
  const [parent, at] = bones[name];
  const from = parent ? bones[parent][1] : [0, 0, 0];
  nodes[name] = doc.createNode(name).setTranslation(at.map((v, i) => v - from[i]));
  (parent ? nodes[parent] : scene).addChild(nodes[name]);
}
const inverse = new Float32Array(names.length * 16);
names.forEach((name, i) => {
  const [x, y, z] = bones[name][1];
  inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16);
});
const skin = doc
  .createSkin("Thor")
  .setSkeleton(nodes.Hips)
  .setInverseBindMatrices(doc.createAccessor().setType("MAT4").setArray(inverse).setBuffer(buffer));
for (const name of names) skin.addJoint(nodes[name]);

const GRIP = [0.4545, 0.28, -0.0595];
const body = doc.createMesh("Body");
for (const mesh of root.listMeshes()) {
  if (mesh === body) continue;
  const hammer = mesh.getName() === "Object_1";
  const cape = mesh.getName() === "Object_3";
  for (const prim of mesh.listPrimitives()) {
    const position = prim.getAttribute("POSITION");
    const normal = prim.getAttribute("NORMAL");
    const joints = new Uint8Array(position.getCount() * 4);
    const weights = new Float32Array(position.getCount() * 4);
    const v = [];
    for (let i = 0; i < position.getCount(); i++) {
      const p = place(position.getElement(i, v));
      position.setElement(i, hammer ? p.map((n, k) => n - GRIP[k]) : p);
      normal.setElement(i, turn(normal.getElement(i, v)));
      const top = Object.entries(influence(p, cape))
        .filter(([, w]) => w > 0.002)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      const total = top.reduce((sum, [, w]) => sum + w, 0);
      top.forEach(([name, w], k) => {
        joints[i * 4 + k] = names.indexOf(name);
        weights[i * 4 + k] = w / total;
      });
    }
    if (hammer) continue;
    prim.setAttribute("JOINTS_0", doc.createAccessor().setType("VEC4").setArray(joints).setBuffer(buffer));
    prim.setAttribute("WEIGHTS_0", doc.createAccessor().setType("VEC4").setArray(weights).setBuffer(buffer));
    mesh.removePrimitive(prim);
    body.addPrimitive(prim);
  }
  if (hammer) scene.addChild(doc.createNode("Hammer").setMesh(mesh));
}
scene.addChild(doc.createNode("Thor").setMesh(body).setSkin(skin));

await doc.transform(
  prune(),
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 86 }),
  meshopt({ encoder: MeshoptEncoder, level: "medium" }),
);
await io.write(output, doc);
console.log(output, Math.round(fs.statSync(output).size / 1024) + " KB");
