import { thrusters, type flightAt } from "./thrusters";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export const suitHeight = 3.28;
export const stride = suitHeight * 0.67;
export async function loadArmor() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const accessory = (name: string) =>
    loader
      .loadAsync(`/models/${name}.glb`)
      .then(({ scene }) => scene)
      .catch((error) => {
        console.warn("Accessory unavailable", name, error);
      });
  const [{ scene }, hat, can] = await Promise.all([
    loader.loadAsync("/models/iron-man.glb"),
    accessory("christmas_hat"),
    accessory("dirty_watering_can"),
  ]);
  return rigArmor(scene, hat || undefined, can || undefined);
}
export function rigArmor(model: T.Group, hat?: T.Group, can?: T.Group) {
  const joint = (name: string) => model.getObjectByName(name)!;
  const hips = joint("Hips"),
    chest = joint("Chest"),
    helmet = joint("Helmet");
  const limbs = ["R", "L"].map((side) => ({
    thigh: joint(side + "Thigh"),
    shin: joint(side + "Shin"),
    boot: joint(side + "Boot"),
    arm: joint(side + "Arm"),
    elbow: joint(side + "Elbow"),
  }));
  model.traverse((node) => {
    if (node instanceof T.SkinnedMesh) {
      node.frustumCulled = false;
      // The renderer sorts by this. Left empty, it poses every vertex to find it.
      node.geometry.computeBoundingSphere();
      node.boundingSphere = node.geometry.boundingSphere!.clone();
      node.material.emissiveIntensity = 1.6;
      // Lift the suit against the dark meadow without changing scene lights.
      node.material.color.multiplyScalar(1.38);
    }
  });
  // The source hat is pitched forward in its own armature space.
  const tip = hat?.getObjectByName("Hat2_02");
  const rest = tip?.quaternion.clone();
  const bounce = new T.Quaternion();
  const axis = new T.Vector3(1, 0, 0);
  if (hat) {
    const brim = new T.Group();
    helmet.add(brim);
    brim.position.set(0, 0.081, 0.012);
    brim.rotation.set(0.44, 0.64, -0.04, "YXZ");
    brim.scale.setScalar(0.53);
    hat.position.set(0, -1.076, 0.017);
    brim.add(hat);
    hat.traverse((node) => {
      if (node instanceof T.SkinnedMesh) {
        node.frustumCulled = false;
        node.material.color.setScalar(1.4);
      }
    });
  }
  const nozzle = can && new T.Object3D();
  if (can && nozzle) {
    nozzle.position.set(3.04, 1.79, 0);
    can.add(nozzle);
  }
  const grip = new T.Group();
  const tilt = new T.Euler();
  const level = new T.Quaternion();
  if (can) {
    limbs[0].elbow.add(grip);
    grip.position.set(-0.052, -0.197, 0.05);
    can.scale.setScalar(0.049);
    can.position.y = -3.53 * can.scale.y;
    can.rotation.y = -1.81;
    can.traverse((node) => {
      if (node instanceof T.Mesh) {
        node.material.metalness = 0.35;
        node.material.color.setScalar(1.65);
      }
    });
    grip.add(can);
  }
  const engines = thrusters(limbs.map((l) => l.boot));
  model.scale.setScalar(suitHeight);
  const smooth = T.MathUtils.smootherstep;
  function pose(
    time: number,
    cycle: number,
    weight: number,
    turn: number,
    back: boolean,
    hello: number,
    flight: ReturnType<typeof flightAt>,
    reach: number,
    pour: number,
  ) {
    const { air, crouch, power } = flight;
    engines.update(time, power);
    const phase = cycle * Math.PI * 2;
    const pivot = Math.sin(turn * Math.PI);
    // Lower the pelvis at heel strike, then rise as the stance leg straightens.
    hips.position.y =
      0.534 -
      0.025 * weight * (0.5 + 0.5 * Math.cos(2 * phase - 0.5)) -
      0.012 * pivot -
      0.084 * crouch -
      0.032 * reach;
    hips.position.x = -0.022 * Math.sin(phase - 0.2) * weight;
    chest.rotation.y = 0.114 * Math.cos(phase - 0.16) * weight;
    chest.rotation.x = 0.04 * weight + 0.009 * Math.sin(time * 2.6);
    helmet.rotation.y =
      -chest.rotation.y * 0.8 +
      (back ? 1 : -1) * (0.22 * (1 - hello) * (1 - 2 * turn) - 0.26 * pivot);
    helmet.rotation.x =
      -chest.rotation.x + 0.025 * Math.cos(phase * 2) * weight + 0.038 * hello;
    chest.rotation.x += 0.32 * crouch + 0.06 * air;
    helmet.rotation.x -= 0.33 * air + 0.21 * crouch;
    // Look down first, then shift weight over bent knees and reach out.
    chest.rotation.x += 0.28 * reach;
    const sweep = pour * Math.sin(time * 2.3);
    chest.rotation.y += 0.32 * reach + 0.065 * sweep;
    helmet.rotation.x += 0.36 * Math.sin((reach * Math.PI) / 2);
    helmet.rotation.y += 0.04 * reach - 0.09 * sweep;
    limbs.forEach(({ thigh, shin, boot, arm, elbow }, i) => {
      const side = i === 0 ? -1 : 1;
      const u = (cycle + i * 0.5) % 1;
      const passing =
        Math.sin(Math.PI * T.MathUtils.clamp((u - 0.58) / 0.42, 0, 1)) ** 2;
      const pitch =
        weight *
        (0.19 * (1 - smooth(u, 0, 0.13) + smooth(u, 0.81, 0.985)) -
          0.43 * (smooth(u, 0.42, 0.615) - smooth(u, 0.63, 0.855)));
      const footTurn = smooth(turn, i * 0.5, i * 0.5 + 0.5);
      const delta = (back ? 1 : -1) * (footTurn - turn) * 2.24;
      const tip = pitch > 0 ? -0.064 : 0.114;
      // Match the planted boot to the distance traveled. Bend at the knee
      // to put the ankle above the heel or toe during each roll.
      const advance =
        (stride / suitHeight) *
        (0.29 - u + T.MathUtils.smoothstep(u, 0.58, 1)) *
        weight;
      const z =
        advance +
        tip * (1 - Math.cos(pitch)) -
        0.054 * Math.sin(pitch) -
        side * 0.061 * Math.sin(delta);
      const lift =
        0.048 * passing * weight + 0.038 * Math.sin(Math.PI * footTurn);
      const drop =
        hips.position.y -
        0.054 -
        lift +
        tip * Math.sin(pitch) -
        0.054 * (Math.cos(pitch) - 1);
      const a = 0.205,
        b = 0.281;
      const bend = Math.acos(
        T.MathUtils.clamp(
          (z * z + drop * drop - a * a - b * b) / (2 * a * b),
          -1,
          1,
        ),
      );
      thigh.rotation.x =
        -Math.atan2(z, drop) -
        Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
      thigh.rotation.z = side * (-0.05 * weight) - hips.position.x / 0.48;
      shin.rotation.x = bend;
      boot.rotation.set(
        -pitch - thigh.rotation.x - bend,
        delta,
        -thigh.rotation.z,
        "XYZ",
      );
      const swing = Math.cos(2 * Math.PI * (u - 0.045)) * weight;
      arm.rotation.set(0.295 * swing + 0.06, 0, -side * 0.125);
      elbow.rotation.x = -0.19 + 0.12 * swing;
      thigh.rotation.x = T.MathUtils.lerp(
        thigh.rotation.x,
        -0.09 + side * 0.065,
        air,
      );
      shin.rotation.x = T.MathUtils.lerp(
        shin.rotation.x,
        0.15 - side * 0.045,
        air,
      );
      boot.rotation.x = T.MathUtils.lerp(boot.rotation.x, 0.025, air);
      arm.rotation.z += side * (0.36 * air + 0.17 * crouch);
      arm.rotation.x += 0.14 * air + 0.45 * crouch;
      elbow.rotation.x -= 0.43 * crouch;
      arm.rotation.x += (i === 0 ? -1.05 : 0.46) * reach;
      elbow.rotation.x -= (i === 0 ? 0.23 : 0.12) * reach;
      arm.rotation.z += side * (0.18 * reach + 0.12 * sweep);
    });
    if (tip && rest) {
      const flutter = 0.12 * weight * Math.sin(phase * 2 - 0.7) + 0.3 * air;
      tip.quaternion
        .copy(rest)
        .multiply(bounce.setFromAxisAngle(axis, flutter));
    }
    if (can) {
      const { arm, elbow } = limbs[0];
      arm.rotation.x -= 0.19 + 0.15 * weight * Math.cos(phase - 0.28);
      // Counter the joint rotations so the can hangs from the handle.
      grip.quaternion
        .copy(chest.quaternion)
        .multiply(arm.quaternion)
        .multiply(elbow.quaternion)
        .invert();
      tilt.set(
        0.085 * weight * Math.sin(phase) +
          0.2 * air +
          1.02 * pour +
          0.04 * sweep,
        0.22 * pour + 0.17 * sweep,
        -0.04 + 0.18 * pour,
        "YXZ",
      );
      grip.quaternion.multiply(level.setFromEuler(tilt));
    }
  }
  function dispose() {
    engines.dispose();
    model.removeFromParent();
    const resources = new Set<T.Texture>();
    model.traverse((node) => {
      if (node instanceof T.Mesh) {
        if (node instanceof T.SkinnedMesh) node.skeleton.dispose();
        node.geometry.dispose();
        for (const value of Object.values(node.material))
          if (value instanceof T.Texture) resources.add(value);
        node.material.dispose();
      }
    });
    for (const tex of resources) {
      tex.dispose();
      if (
        typeof ImageBitmap !== "undefined" &&
        tex.image instanceof ImageBitmap
      )
        tex.image.close();
    }
  }
  return { model, nozzle, pose, dispose };
}
