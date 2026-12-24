import { thrusters, type flightAt } from "./thrusters";
import { fingers, limb, reach as stretch } from "./hands";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/** Whatever takes him away from the watering: a storm, or a few pull-ups. */
export type Act = {
  raise?: number;
  aim?: number;
  /** The can hand has let go, and both hands are flat with their lights on. */
  empty: number;
  flat: number;
  palms: number;
  /** Hanging from something: where each wrist goes, in the world. */
  bar?: { wrists: [T.Vector3, T.Vector3]; hold: number; pull: number; up: number; strain: number };
};

/**
 * A copy of just his fingers, on layer 1. The page draws it over the button he
 * hangs from, so his palms stay hidden behind it.
 */
function fingersOnly(model: T.Object3D) {
  const suits: T.SkinnedMesh[] = [];
  model.traverse((node) => {
    if (node instanceof T.SkinnedMesh) suits.push(node);
  });
  for (const suit of suits) {
    const { skinIndex, skinWeight } = suit.geometry.attributes;
    const finger = suit.skeleton.bones.map((bone) => /^[RL]Finger\d/.test(bone.name));
    const isFinger = (v: number) => {
      let share = 0;
      for (let k = 0; k < 4; k++)
        if (finger[skinIndex.getComponent(v, k)]) share += skinWeight.getComponent(v, k);
      return share > 0.5;
    };
    const all = suit.geometry.index;
    if (!all) continue;
    const kept: number[] = [];
    for (let i = 0; i < all.count; i += 3) {
      const face = [all.getX(i), all.getX(i + 1), all.getX(i + 2)];
      if (face.every(isFinger)) kept.push(...face);
    }
    if (!kept.length) continue;
    const geometry = new T.BufferGeometry();
    for (const [name, attribute] of Object.entries(suit.geometry.attributes))
      geometry.setAttribute(name, attribute);
    geometry.setIndex(kept);
    const copy = new T.SkinnedMesh(geometry, suit.material);
    copy.position.copy(suit.position);
    copy.quaternion.copy(suit.quaternion);
    copy.scale.copy(suit.scale);
    copy.bind(suit.skeleton, suit.bindMatrix);
    copy.frustumCulled = false;
    copy.boundingSphere = new T.Sphere(new T.Vector3(), 10);
    copy.layers.set(1);
    suit.parent!.add(copy);
  }
}

/** The round light in a palm: a bright disc in a ring, and its glow. */
function repulsor(hand: T.Object3D, s: number) {
  const power = { value: 0 };
  const palm = new T.Object3D();
  palm.position.set(-s * 0.017, -0.042, 0.002);
  hand.add(palm);
  const layer = (size: number, vertexShader: string, fragmentShader: string) => {
    const mesh = new T.Mesh(
      new T.PlaneGeometry(size, size),
      new T.ShaderMaterial({
        uniforms: { power },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        premultipliedAlpha: true,
        blending: T.AdditiveBlending,
        vertexShader: "varying vec2 p;void main(){p=uv*2.-1.;" + vertexShader + "}",
        fragmentShader: "uniform float power;varying vec2 p;void main(){float r=length(p);" + fragmentShader + "}",
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 15;
    palm.add(mesh);
    return mesh;
  };
  const disc = layer(
    0.05,
    "gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);",
    `float a=smoothstep(.62,.5,r)+smoothstep(.16,.05,abs(r-.84));
    vec3 c=mix(vec3(1.,.8,.42),vec3(1.,.98,.9),smoothstep(.95,.4,r))*a*power;
    gl_FragColor=vec4(c,min(1.,a*power));`,
  );
  disc.rotation.y = (-s * Math.PI) / 2;
  // Faces the viewer, a little nearer than the hand.
  layer(
    0.235,
    `vec4 at=modelViewMatrix*vec4(0.,0.,0.,1.);
    float k=length(modelMatrix[0].xyz);
    at.xy+=position.xy*k;at.z+=.05*k;gl_Position=projectionMatrix*at;`,
    `float g=pow(max(0.,1.-r),2.6);
    vec3 c=(vec3(1.,.66,.24)*g+vec3(1.,.96,.84)*smoothstep(.24,.08,r)*.9)*power;
    gl_FragColor=vec4(c,min(.8,c.g*.8));`,
  );
  return {
    palm,
    light(amount: number) {
      power.value = amount;
      palm.visible = amount > 0.003;
    },
  };
}

const idle: Act = { empty: 0, flat: 0, palms: 0 };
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
    hand: joint(side + "Hand"),
  }));
  const [grasp, relax] = (["R", "L"] as const).map((side) =>
    fingers(
      model,
      side,
      ["Finger1", "Finger2", "Finger3", "Finger4"],
      [1, 1.35, 1],
      [0.36, 0.05, -0.13, -0.37],
    ),
  );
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
  // Hooked over an edge: bent hard at the knuckles, then lying down its face.
  const hooks = (["R", "L"] as const).map((side) =>
    fingers(model, side, ["Finger1", "Finger2", "Finger3", "Finger4"], [1.5, 1.2, 0.3], [0.36, 0.05, -0.13, -0.37]),
  );
  fingersOnly(model);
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
    // The handle runs through his closed fist, across the way he walks.
    limbs[0].hand.add(grip);
    grip.position.set(0.001, -0.047, 0.004);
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
  const grasped = grip.position.clone();
  const lights = limbs.map((l, i) => repulsor(l.hand, i ? 1 : -1));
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
    { raise = 0, aim = 0, empty, flat, palms, bar }: Act = idle,
  ) {
    // How far each hand is flat and bent back, palm to the ground or to Thor.
    const open = [flat, Math.max(flat, flight.air)];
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
    grasp(T.MathUtils.lerp(can ? 1 : 0.35, 0.3, empty) * (1 - open[0]));
    relax((0.3 + 0.05 * Math.sin(phase + 0.6) * weight) * (1 - open[1]));
    const ignition = 1 + 0.045 * Math.sin(time * 27) + 0.025 * Math.sin(time * 43);
    // Only the firing hand charges. Idle palms stay dark in flight.
    lights[0].light((bar ? palms : 0) * ignition);
    lights[1].light(palms * ignition);
    limbs.forEach(({ thigh, shin, boot, arm, elbow, hand }, i) => {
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
      // Wrists trail the swing a little and level out as he reaches.
      hand.rotation.set(
        -0.1 - 0.09 * Math.cos(2 * Math.PI * (u - 0.13)) * weight + 0.12 * reach,
        0,
        side * 0.06,
      );
      if (can && i === 0) {
        // Turn the palm back to take the crosswise handle, half of it in the
        // forearm so the wrist does not wring.
        elbow.rotation.y = 0.62 * (1 - empty);
        hand.rotation.y = 0.71 * (1 - empty);
        hand.rotation.x += 0.22 * pour + 0.05 * sweep;
      } else elbow.rotation.y = 0;
      // Hands out to steady himself, as he does on his jets.
      hand.rotation.z = T.MathUtils.lerp(hand.rotation.z, side * 1.12, open[i]);
      hand.rotation.x = T.MathUtils.lerp(hand.rotation.x, 0, open[i]);
    });
    if (raise) {
      const { arm, elbow, hand } = limbs[1];
      const mix = T.MathUtils.lerp;
      arm.rotation.x = mix(arm.rotation.x, -2.02, raise);
      arm.rotation.y = mix(arm.rotation.y, 0, raise);
      arm.rotation.z = mix(arm.rotation.z, mix(.32, -.12, aim), raise);
      elbow.rotation.x = mix(elbow.rotation.x, mix(-.85, -.07, aim), raise);
      // Turn the forearm so his fingers point up and his palm faces Thor.
      elbow.rotation.y = -0.75 * aim * raise;
      hand.rotation.y = -0.78 * aim * raise;
      hand.rotation.z = mix(hand.rotation.z, mix(0.75, 1.3, aim), raise);
      chest.rotation.y -= 0.3 * aim * raise;
      helmet.rotation.y += 0.25 * aim * raise;
      helmet.rotation.x -= 0.4 * aim * raise;
    }
    if (bar) hang(time, bar);
    if (tip && rest) {
      const flutter =
        0.12 * weight * Math.sin(phase * 2 - 0.7) + 0.3 * air + 0.2 * (bar ? bar.strain * Math.sin(time * 31) : 0);
      tip.quaternion
        .copy(rest)
        .multiply(bounce.setFromAxisAngle(axis, flutter));
    }
    if (can) {
      const { arm, elbow, hand } = limbs[0];
      arm.rotation.x -= (0.19 + 0.15 * weight * Math.cos(phase - 0.28)) * (1 - empty);
      if (grip.parent !== hand) return;
      // Counter the joint rotations so the can hangs from the handle.
      grip.quaternion
        .copy(chest.quaternion)
        .multiply(arm.quaternion)
        .multiply(elbow.quaternion)
        .multiply(hand.quaternion)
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

  const arms = limbs.map((l) => limb(l.arm, l.elbow, l.hand.position.clone()));
  const goal = new T.Vector3(),
    pole = new T.Vector3(),
    trunk = new T.Quaternion(),
    wanted = new T.Quaternion(),
    twist = new T.Quaternion(),
    before = [0, 1, 2].map(() => new T.Quaternion());
  /** Both hands stay on the bar while his body moves below it. */
  function hang(time: number, { wrists, hold, pull, up, strain }: NonNullable<Act["bar"]>) {
    if (!up) return;
    const { lerp } = T.MathUtils;
    const shake = strain * Math.sin(time * 38);
    chest.rotation.x = lerp(chest.rotation.x, -0.1 + 0.16 * pull, up);
    chest.rotation.y += 0.03 * shake;
    // He eyes the bar on the way up, then looks out over it.
    helmet.rotation.x = lerp(helmet.rotation.x, lerp(-0.42, 0.06, smooth(pull, 0.2, 0.85)), up);
    helmet.rotation.y += 0.05 * shake;
    limbs.forEach(({ thigh, shin, boot }, i) => {
      const side = i ? 1 : -1;
      // Legs hang, tuck a little with each pull, and kick on the last one.
      const kick = strain * Math.sin(time * 11 + i * Math.PI);
      const sway = 0.05 * Math.sin(time * 2.4 + i * 0.7);
      thigh.rotation.x = lerp(thigh.rotation.x, -0.1 - 0.22 * pull + sway + 0.34 * kick, up);
      shin.rotation.x = lerp(shin.rotation.x, 0.24 + 0.62 * pull + side * 0.06 + 0.3 * Math.max(0, -kick), up);
      boot.rotation.x = lerp(boot.rotation.x, 0.38, up);
      boot.rotation.y *= 1 - up;
    });
    model.updateWorldMatrix(true, true);
    chest.getWorldQuaternion(trunk).invert();
    limbs.forEach(({ arm, elbow, hand }, i) => {
      const side = i ? 1 : -1;
      const joints = [arm, elbow, hand];
      joints.forEach((j, k) => before[k].copy(j.quaternion));
      chest.worldToLocal(goal.copy(wrists[i]));
      stretch(arms[i], goal, pole.set(side, -0.75, -0.35));
      // Palm toward the viewer, folding over the edge. The forearm takes half the turn.
      wanted.setFromEuler(tilt.set(Math.PI + 0.1, (-side * Math.PI) / 2, 0, "XYZ")).premultiply(trunk);
      const forearm = pole.copy(hand.position).normalize();
      const local = () => twist.copy(arm.quaternion).multiply(elbow.quaternion).invert().multiply(wanted);
      local();
      const along = twist.x * forearm.x + twist.y * forearm.y + twist.z * forearm.z;
      const turn = Math.atan2(along * Math.sign(twist.w || 1), Math.abs(twist.w));
      elbow.quaternion.multiply(level.setFromAxisAngle(forearm, turn));
      hand.quaternion.copy(local());
      joints.forEach((j, k) => j.quaternion.copy(before[k].slerp(j.quaternion, hold)));
    });
    for (const hook of hooks) hook(lerp(0.2, 1, hold), 0.2);
  }
  // Shoulders and reach, in his own height.
  model.updateWorldMatrix(true, true);
  const shoulder = model.worldToLocal(limbs[1].arm.getWorldPosition(new T.Vector3()));
  const armLength = arms[1].upper.length() + arms[1].lower.length();

  const fell = new T.Vector3(),
    turned = new T.Quaternion(),
    upright = new T.Quaternion(),
    palmAt = new T.Vector3();
  let handle = 0;
  /**
   * Drops the can, and brings it back to his hand. `since` is the time since he
   * let go, or negative while he holds it. `spot` is where it comes to rest.
   */
  function carry(world: T.Object3D, since: number, back: number, spot: T.Vector3) {
    if (!can) return;
    const { hand } = limbs[0];
    const gone = since >= 0 && back < 1;
    if (grip.parent !== hand && (!gone || grip.parent !== world)) {
      hand.add(grip);
      grip.position.copy(grasped);
      grip.scale.setScalar(1);
    }
    if (!gone) return;
    if (grip.parent === hand) {
      model.updateWorldMatrix(true, true);
      world.updateWorldMatrix(true, false);
      world.attach(grip);
      fell.copy(grip.position);
      turned.copy(grip.quaternion);
      handle = 3.53 * can.scale.y * grip.scale.y;
    }
    const gravity = 15;
    const rest = spot.y + handle;
    const down = Math.sqrt((2 * Math.max(0.01, fell.y - rest)) / gravity);
    const u = Math.min(1, since / down);
    const after = Math.max(0, since - down);
    // One small bounce, and it rocks until it is still.
    const hop = Math.max(0, 0.2 * gravity * down * after - (gravity * after * after) / 2);
    grip.position.set(
      T.MathUtils.lerp(fell.x, spot.x, u),
      T.MathUtils.lerp(fell.y, rest, u * u) + hop,
      T.MathUtils.lerp(fell.z, spot.z, u),
    );
    upright.setFromEuler(tilt.set(0, 0.35, 0.2 * Math.exp(-5 * after) * Math.sin(after * 17), "YXZ"));
    grip.quaternion.slerpQuaternions(turned, upright, u);
    // It rises to his open palm, as pieces of his suit do.
    if (back) {
      model.updateWorldMatrix(true, true);
      world.worldToLocal(hand.localToWorld(palmAt.copy(grasped)));
      grip.position.lerp(palmAt, back);
    }
  }
  function dispose() {
    limbs[0].hand.add(grip);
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
  return { model, nozzle, palm: lights[1].palm, shoulder, armLength, pose, carry, dispose };
}
