import * as T from "three";

/**
 * Closing fingers. `splay` is how far each finger fans out at rest, so a fist
 * can draw them together. `curl` is how far the three joints bend when closed.
 */
export function fingers(
  model: T.Object3D,
  side: "R" | "L",
  names: string[],
  curl: [number, number, number],
  splay = [0],
) {
  const s = side === "R" ? 1 : -1;
  const chains = names.map((name, i) => ({
    joints: [1, 2, 3].map((k) => model.getObjectByName(side + name + k)!),
    // Bend across the finger, whichever way it points.
    axis: new T.Vector3(0, Math.sin(splay[i]), Math.cos(splay[i])),
    fan: splay[i],
  }));
  const thumb = model.getObjectByName(side + "Thumb")!;
  const across = new T.Vector3(0, 0, 1),
    sideways = new T.Vector3(1, 0, 0),
    gather = new T.Quaternion();
  return function close(amount: number, thumbAmount = amount) {
    for (const { joints, axis, fan } of chains) {
      joints[0].quaternion
        .setFromAxisAngle(across, s * curl[0] * amount)
        .multiply(gather.setFromAxisAngle(sideways, 0.8 * fan * amount));
      joints[1].quaternion.setFromAxisAngle(axis, s * curl[1] * amount);
      joints[2].quaternion.setFromAxisAngle(axis, s * curl[2] * amount);
    }
    thumb.rotation.set(0.5 * thumbAmount, 0, -0.52 * s * thumbAmount);
  };
}

export type Limb = {
  top: T.Object3D;
  middle: T.Object3D;
  root: T.Vector3;
  upper: T.Vector3;
  lower: T.Vector3;
};
export const limb = (top: T.Object3D, middle: T.Object3D, lower: T.Vector3): Limb => ({
  top,
  middle,
  root: top.position.clone(),
  upper: middle.position.clone(),
  lower,
});

const up = new T.Vector3(),
  aim = new T.Vector3(),
  bend = new T.Vector3(),
  turnTop = new T.Quaternion(),
  turnMiddle = new T.Quaternion();

/** Two-bone reach, in the parent's space. `pole` is where the joint points. */
export function reach(l: Limb, target: T.Vector3, pole: T.Vector3) {
  const a = l.upper.length(),
    b = l.lower.length();
  aim.subVectors(target, l.root);
  const d = T.MathUtils.clamp(aim.length(), Math.abs(a - b) + 0.001, a + b - 0.0015);
  aim.normalize();
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  bend.copy(pole).addScaledVector(aim, -pole.dot(aim)).normalize();
  const upper = up
    .copy(aim)
    .multiplyScalar(a * cos)
    .addScaledVector(bend, a * Math.sqrt(Math.max(0, 1 - cos * cos)));
  const lower = bend.copy(aim).multiplyScalar(d).sub(upper).normalize();
  upper.normalize();
  turnTop.setFromUnitVectors(aim.copy(l.upper).normalize(), upper);
  turnMiddle.setFromUnitVectors(aim.copy(l.lower).normalize(), lower);
  l.top.quaternion.copy(turnTop);
  l.middle.quaternion.copy(turnTop.invert().multiply(turnMiddle));
}
