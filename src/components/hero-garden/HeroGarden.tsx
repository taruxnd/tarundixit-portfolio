"use client";

// @refresh reset

import { useTheme } from "@/components/ThemeController";
import { assetUrl } from "@/lib/cdnAssets";
import { useEffect, useRef, useState } from "react";
import "./hero-garden.css";
import { projectPlants } from "./projection";
import { densityForWidth, spawnSprites, WIND_STRENGTH, type Sprite } from "./plants";

const FLOWER_URLS = [
  assetUrl("garden/flower-1.png"),
  assetUrl("garden/flower-2.png"),
];
const LEAF_URLS = [assetUrl("garden/leaves.png")];

const SCROLL_SPEED = 1.25;
function loadImages(
  urls: string[],
  bucket: HTMLImageElement[],
  onReady: () => void,
) {
  bucket.length = 0;
  urls.forEach((src) => {
    const image = new Image();
    image.src = src;
    image.onload = () => {
      bucket.push(image);
      onReady();
    };
  });
}

const courtPlantCache = new WeakMap<Sprite[], Sprite[]>();
function paintFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sprites: Sprite[],
  flowers: HTMLImageElement[],
  leaves: HTMLImageElement[],
  time: number,
  travel: number,
  court = false,
  /** 0 = calm, 1 = monsoon: plants bow with the rain and sway harder. */
  gust = 0,
) {
  ctx.clearRect(0, 0, width, height);
  if (width < 2 || height < 2) return;

  if (court) {
    // Reuse the hero sprites as individual plants, rooted at the court floor.
    // Far plants are shorter; foreground leaves naturally cover resting balls.
    let plants = courtPlantCache.get(sprites);
    if (!plants) {
      plants = sprites.filter((_, index) => index % 8 === 0).sort((a,b) => b.zOffset - a.zOffset);
      courtPlantCache.set(sprites, plants);
    }
    const daisies = flowers.find(image => image.src.includes("flower-2.png"));
    const scale = width < 768 ? .75 : 1;
    for (const plant of plants) {
      const source = plant.type === 0 ? flowers : leaves;
      // Favor the white daisy clusters in the footer garden.
      const image = plant.type === 0 && plant.imgIndex % 5 !== 0 && daisies
        ? daisies
        : source[plant.imgIndex % Math.max(1,source.length)];
      if (!image?.complete || !image.naturalWidth) continue;
      const depth = 1 - plant.zOffset;
      const plantWidth = (plant.type === 0 ? 52 : 85) * (0.55 + depth * .9) * plant.scaleOffset * scale;
      const plantHeight = plantWidth * image.naturalHeight / image.naturalWidth;
      const x = (plant.x + 1) * width / 2;
      const base = height + (18 + depth * 24 - plant.zOffset * 28) * scale;
      ctx.save();ctx.translate(x,base);
      ctx.rotate(Math.sin(time * plant.swaySpeed + plant.swayPhase) * .025);
      ctx.drawImage(image,-plantWidth/2,-plantHeight,plantWidth,plantHeight);
      ctx.restore();
    }
    return;
  }

  projectPlants(width,height,sprites,travel,(sprite,x,drawY,size,perspective,layoutScale)=>{
    const sway = Math.sin(time * sprite.swaySpeed + sprite.swayPhase) * (1 + gust * 1.6);
    const source = sprite.type === 0 ? flowers : leaves;
    if (!source.length) return;
    const spriteImage = source[sprite.imgIndex % source.length];
    if (!spriteImage?.complete) return;

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.translate(
      x + (sway - gust * 1.2) * WIND_STRENGTH * perspective * 0.2 * layoutScale,
      drawY,
    );
    ctx.rotate(sprite.rotation + sway * 0.01 * (WIND_STRENGTH / 50) - gust * 0.2);
    ctx.drawImage(
      spriteImage,
      -(spriteImage.width * size * 0.05) / 2,
      -(spriteImage.height * size * 0.05),
      spriteImage.width * size * 0.05,
      spriteImage.height * size * 0.05,
    );
    ctx.restore();
  });
}

export default function HeroGarden({
  placement = "hero",
  flowerPalette = "mixed",
  paused,
  storm = false,
}: {
  placement?: "hero" | "footer" | "court";
  flowerPalette?: "mixed" | "white";
  paused?: boolean;
  storm?: boolean;
} = {}) {
  const { reducedMotion: preference } = useTheme();
  const reducedMotion = paused ?? preference;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Read inside the animation loop so toggling rain doesn't restart the garden.
  const stormRef = useRef(storm);
  useEffect(() => {
    stormRef.current = storm;
  }, [storm]);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const flowers: HTMLImageElement[] = [];
    const leaves: HTMLImageElement[] = [];
    let sprites: Sprite[] = [];
    let width = 0;
    let height = 0;
    let spawnDensity = -1;
    let currentDpr = 0;
    let time = 0;
    let gust = 0;
    let travel = 0;
    let scrollSmoothed = 0;
    // Canonical idle frame = travel at first paint (scroll 0 + no idle drift).
    const initialIdleTravel = 0;
    let idleTravel = initialIdleTravel;
    let frame = 0;
    let running = true;
    let inView = placement === "hero";
    const desktopScrollQuery = window.matchMedia("(min-width: 1024px), (min-width: 768px) and (hover: hover) and (pointer: fine)");

    const resize = () => {
      const nextWidth = canvas.offsetWidth;
      const nextHeight = canvas.offsetHeight;
      // Skip dock-minimize / transient 0-size frames so we don't nuke the layout.
      if (nextWidth < 2 || nextHeight < 2) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (width === nextWidth && height === nextHeight && currentDpr === dpr) return;
      width = nextWidth;
      height = nextHeight;
      currentDpr = dpr;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Spawn once — resizing (fullscreen ↔ windowed) only scales the canvas.
      if (spawnDensity < 0) {
        spawnDensity = densityForWidth(width);
        sprites = spawnSprites(spawnDensity);
      }
    };

    const scrollDepth = () => {
      if (placement === "court" || !desktopScrollQuery.matches) return 0;
      return placement === "footer"
        ? Math.max(0, window.innerHeight - canvas.getBoundingClientRect().top)
        : window.scrollY;
    };

    const render = () => {
      if (!running || !inView || document.hidden) return;
      if (!reducedMotion) {
        // Keep idle pinned to the load-time depth; wind/sway keeps moving.
        idleTravel = initialIdleTravel;
        gust += ((stormRef.current ? 1 : 0) - gust) * 0.015;
        time += 0.052 * (1 + gust * 0.9);
      }
      // Touch scrolling should move the page, not scrub the mobile garden.
      // Desktop keeps the existing scroll-linked depth behavior unchanged.
      const scrollTarget = scrollDepth();
      scrollSmoothed += (scrollTarget - scrollSmoothed) * 0.08;
      travel = scrollSmoothed * SCROLL_SPEED + idleTravel;
      paintFrame(ctx, width, height, sprites, flowers, leaves, time, travel, placement === "court", gust);
      if (!reducedMotion) {
        frame = requestAnimationFrame(render);
      }
    };

    const onScroll = () => {
      if (reducedMotion && inView && !document.hidden) {
        scrollSmoothed = scrollDepth();
        travel = scrollSmoothed * SCROLL_SPEED + idleTravel;
        paintFrame(ctx, width, height, sprites, flowers, leaves, time, travel, placement === "court", gust);
      }
    };

    loadImages(flowerPalette === "white" ? [FLOWER_URLS[1]] : FLOWER_URLS, flowers, () => {
      if (reducedMotion) render();
    });
    loadImages(LEAF_URLS, leaves, () => {
      if (reducedMotion) render();
    });

    resize();
    render();

    // All gardens sleep off-screen without changing their rendering settings.
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      const wasVisible = inView;
      inView = entry.isIntersecting;
      if (inView && !wasVisible) render();
      if (!inView) cancelAnimationFrame(frame);
    });
    visibilityObserver.observe(canvas);
    const onVisibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && inView) render();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const observer = new ResizeObserver(() => {
      resize();
      if (reducedMotion) render();
    });
    observer.observe(canvas);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibilityObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("scroll", onScroll);
    };
  }, [reducedMotion, enabled, placement, flowerPalette]);

  // Always render the same markup on server + client to avoid hydration mismatch.
  // The canvas starts after hydration on every viewport.
  return (
    <div className={`hero-garden hero-garden--${placement}`} aria-hidden>
      <canvas ref={canvasRef} className="hero-garden__canvas" />
    </div>
  );
}
