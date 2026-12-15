import * as T from "three";

// Keep released drops in path space so the stream falls away from a moving can.
export function watering(path: T.Group, height: number) {
  const pool = Array.from({ length: 128 }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    size: 0,
    delay: 0,
  }));
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(1, 5, 4),
    new T.MeshBasicMaterial({
      color: 0xbceaff,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    }),
    pool.length,
  );
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
  path.add(drops);
  const origin = new T.Vector3(),
    last = new T.Vector3();
  const stamp = new T.Object3D();
  let previous = 0,
    carry = 0,
    index = 0,
    emitting = false;
  return (time: number, nozzle: T.Object3D | undefined, flow: number) => {
    const dt = Math.min(0.08, time - previous);
    previous = time;
    if (nozzle && flow > 0) {
      path.worldToLocal(nozzle.getWorldPosition(origin));
      if (!emitting) last.copy(origin);
      carry += dt * flow * 230;
      while (carry >= 1) {
        carry--;
        const drop = pool[index++ % pool.length];
        const spread = Math.random() - 0.5;
        const age = carry / (flow * 230);
        drop.delay = dt - age;
        drop.p.copy(origin).lerp(last, age / dt);
        drop.p.x += spread * height * 0.023;
        drop.v
          .set(
            0.48 + spread * 0.32,
            -0.32 - Math.random() * 0.22,
            0.38 + Math.random() * 0.32,
          )
          .multiplyScalar(height);
        drop.size = height * (0.002 + Math.random() * 0.0025);
      }
      last.copy(origin);
    }
    emitting = flow > 0;
    let count = 0;
    for (const drop of pool) {
      if (!drop.size) continue;
      const { p, v, size } = drop;
      const step = dt - drop.delay;
      drop.delay = 0;
      p.addScaledVector(v, step);
      p.y -= 2.45 * height * step * step;
      v.y -= 4.9 * height * step;
      if (p.y <= 0) {
        drop.size = 0;
        continue;
      }
      stamp.position.copy(p);
      stamp.rotation.z = Math.atan2(v.x, -v.y);
      stamp.scale.set(size, size * (1.7 - v.y / height), size);
      stamp.updateMatrix();
      drops.setMatrixAt(count++, stamp.matrix);
    }
    drops.count = count;
    drops.visible = count > 0;
    if (count) drops.instanceMatrix.needsUpdate = true;
  };
}
