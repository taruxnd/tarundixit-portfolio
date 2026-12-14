import { thrusters, type flightAt } from "./thrusters";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export const suitHeight = 3.28;
export const stride = suitHeight * 0.67;
export async function loadArmor() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.loadAsync("/models/iron-man.glb");
  return rigArmor(scene);
}
export function rigArmor(model: T.Group) {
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
      node.material.emissiveIntensity = 1.6;
      // Lift the suit against the dark meadow without changing scene lights.
      node.material.color.multiplyScalar(1.38);
    }
  });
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
      0.084 * crouch;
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
    });
  }
  function dispose() {
    engines.dispose();
    model.removeFromParent();
    const resources = new Set<T.Texture>();
    model.traverse((node) => {
      if (node instanceof T.SkinnedMesh) {
        node.skeleton.dispose();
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
  return { model, pose, dispose };
}
