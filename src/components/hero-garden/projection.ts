import type { Sprite } from "./plants";
const FLOWER_SCALE = 10;
const LEAF_SCALE = 7.8;
const TERRAIN = "ushape" as const;
const CAMERA_ANGLE = -47;
const SCENE_DEPTH = 2000;

/** Composition tuned at this size; scales cleanly when leaving fullscreen. */
const LAYOUT_REF_WIDTH = 1440;
const LAYOUT_REF_HEIGHT = 900;

const depthCache = new WeakMap<
  Sprite[],
  { travel: number; visible: Sprite[] }
>();

// Shared by the original 2D painter and the moonlit GPU renderer.
export function projectPlants(
  width: number,
  height: number,
  sprites: Sprite[],
  travel: number,
  visit: (
    sprite: Sprite,
    x: number,
    drawY: number,
    size: number,
    perspective: number,
    layoutScale: number,
  ) => void,
) {
  const centerX = width / 2;
  const pitch = Math.max(0.1, Math.cos((CAMERA_ANGLE * Math.PI) / 180));
  const layoutScale = Math.min(
    1,
    width / LAYOUT_REF_WIDTH,
    height / LAYOUT_REF_HEIGHT,
  );
  const worldSpan = width * 2.5;
  let cached = depthCache.get(sprites);
  if (!cached || cached.travel !== travel) {
    const visible = cached?.visible ?? [];
    visible.length = 0;
    for (const sprite of sprites) {
      sprite.relativeZ =
        (((sprite.zOffset * SCENE_DEPTH - travel) % SCENE_DEPTH) +
          SCENE_DEPTH) %
        SCENE_DEPTH;
      if (sprite.relativeZ > 10 && sprite.relativeZ < SCENE_DEPTH * 0.99)
        visible.push(sprite);
    }
    visible.sort((a, b) => b.relativeZ - a.relativeZ);
    cached = { travel, visible };
    depthCache.set(sprites, cached);
  }
  const visible = cached.visible;

  // Soften only the extreme depth wrap — keep the visible bed fully opaque
  // so soft PNG edges don't read as white/black haze on the silhouette.
  const fadeNearEnd = 48;
  const fadeFarStart = SCENE_DEPTH - 220;
  const fadeFarSpan = SCENE_DEPTH - fadeFarStart;

  for (let i = 0; i < visible.length; i++) {
    const sprite = visible[i];
    const perspective = 400 / Math.max(1, sprite.relativeZ);
    const size =
      perspective *
      (sprite.type === 0 ? FLOWER_SCALE : LEAF_SCALE) *
      sprite.scaleOffset *
      layoutScale;
    const worldX = sprite.x * worldSpan;
    const x = centerX + worldX * perspective;
    let y = height * 0.5;

    if (TERRAIN === "ushape") {
      // Same curve as before: abs(worldX)/(width*1.5), with normalized x.
      y -= (Math.abs(sprite.x) * (5 / 3)) ** 2 * 600 * layoutScale;
    }
    y += sprite.yOffset * layoutScale;

    const drawY = height * 0.78 + y * perspective * pitch;
    let alpha = 1;
    if (sprite.relativeZ < fadeNearEnd) {
      alpha *= (sprite.relativeZ / fadeNearEnd) ** 1.35;
    }
    if (sprite.relativeZ > fadeFarStart) {
      alpha *= 1 - ((sprite.relativeZ - fadeFarStart) / fadeFarSpan) ** 1.5;
    }
    // Drop ghost sprites — translucent paint was causing the silhouette haze.
    if (alpha < 0.72) continue;

    visit(sprite, x, drawY, size, perspective, layoutScale);
  }
}
