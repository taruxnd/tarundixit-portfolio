const FLOWER_COUNT = 5000;
const LEAF_COUNT = 5000;
const GARDEN_THICKNESS = 240;
export const WIND_STRENGTH = 37;
export type Sprite = {
  type: 0 | 1;
  /** Normalized horizontal position in [-1, 1]; scaled by current width when painting. */
  x: number;
  yOffset: number;
  zOffset: number;
  imgIndex: number;
  scaleOffset: number;
  rotation: number;
  swayPhase: number;
  swaySpeed: number;
  relativeZ: number;
};

export function densityForWidth(width: number) {
  if (width < 800) return 0.3;
  if (width < 1200) return 0.6;
  return 1;
}

/** Fixed seed so reload / resize always recreate the same garden layout. */
const SPAWN_SEED = 0x7a7a004d;

export function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function spawnSprites(density: number): Sprite[] {
  const flowers = Math.floor(FLOWER_COUNT * density);
  const leaves = Math.floor(LEAF_COUNT * density);
  const sprites: Sprite[] = [];
  const random = createSeededRandom(SPAWN_SEED);

  const make = (type: 0 | 1, index: number): Sprite => {
    const raw = (random() - 0.5) * 2;
    const x = Math.sign(raw) * Math.abs(raw) ** 1.2;
    const depth = 1 - (1 - random()) ** 1.2;
    return {
      type,
      x,
      yOffset: (random() - 0.5) * GARDEN_THICKNESS,
      zOffset: depth,
      imgIndex: index,
      scaleOffset: random() * 0.8 + 0.4,
      rotation: (random() - 0.5) * 0.2,
      swayPhase: random() * Math.PI * 2,
      swaySpeed: random() * 0.3 + 0.7,
      relativeZ: 0,
    };
  };

  for (let i = 0; i < flowers; i++) sprites.push(make(0, i));
  for (let i = 0; i < leaves; i++) sprites.push(make(1, i));
  return sprites;
}
