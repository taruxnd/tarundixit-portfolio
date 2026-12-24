import * as T from "three";

// Periodic across the circumference so the grain joins along each tube's seam.
function noise(x: number, y: number, period: number) {
  const u = Math.floor(x),
    v = Math.floor(y);
  function value(i: number, j: number) {
    let a = Math.imul(i % period, 374761393) + Math.imul(j, 668265263);
    a = Math.imul(a ^ (a >>> 13), 1274126177);
    return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
  }
  const tx = T.MathUtils.smoothstep(x - u, 0, 1),
    ty = T.MathUtils.smoothstep(y - v, 0, 1);
  return T.MathUtils.lerp(
    T.MathUtils.lerp(value(u, v), value(u + 1, v), tx),
    T.MathUtils.lerp(value(u, v + 1), value(u + 1, v + 1), tx),
    ty,
  );
}

export function barkRelief() {
  const width = 384,
    height = 512;
  const data = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const u = i / width,
        v = j / height;
      const warp =
        (noise(u * 7, v * 5, 7) - 0.5) * 0.083 +
        (noise(u * 31, v * 15, 31) - 0.5) * 0.014;
      const a = u + warp + 1;
      const broad = noise(a * 24, v * 9, 24);
      const fiber = noise(a * 86, v * 27, 86);
      const grit = noise(a * 182, v * 155, 182);
      const crack = Math.abs(broad + 0.17 * (fiber - 0.5) - 0.5);
      const groove = T.MathUtils.smoothstep(crack, 0.01, 0.115);
      const h =
        0.08 + 0.28 * broad + 0.31 * fiber + 0.21 * grit + 0.26 * (groove - 1);
      const k = (j * width + i) * 4;
      const tone = Math.round(255 * T.MathUtils.clamp(h * 1.38, 0, 1));
      data[k] = tone;
      data[k + 1] = tone;
      data[k + 2] = tone;
      data[k + 3] = 255;
    }
  const map = new T.DataTexture(data, width, height);
  map.wrapS = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
