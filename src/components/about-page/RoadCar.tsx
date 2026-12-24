"use client";

import { useCallback, useEffect, useRef } from "react";
import sheets from "./road/roadCars.json";

export type CarSheet = keyof typeof sheets.cars;

/** Radians per second at cruise speed, same as the 3D renderer that made the frames. */
const WHEEL_SPIN = Math.PI * 2.15;
const FRAME_STEP = (Math.PI * 2) / sheets.frames;

export const carSheetUrl = (sheet: CarSheet) => `/about/cars/${sheet}.webp`;

/**
 * One car on the about-road. The road only shows cars side-on with their
 * wheels turning, so instead of running the 3D model here we play frames
 * photographed from it (see scripts/bake-cars/bake.mjs).
 */
export default function RoadCar({
  sheet,
  className,
  animate = true,
  speedRef,
  innerRef,
}: {
  sheet: CarSheet;
  /** CSS modifiers for size and reduced-motion position. */
  className: string;
  /** False while the road is off-screen. */
  animate?: boolean;
  /** Current road speed / cruise speed, written by the traffic controller. */
  speedRef?: { current: number };
  /** Receives the host element so the traffic controller can drive it. */
  innerRef?: (el: HTMLDivElement | null) => void;
}) {
  const { width, height, wheels } = sheets.cars[sheet];
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef<((frame: number) => void) | null>(null);
  const setHost = useCallback(
    (el: HTMLDivElement | null) => {
      hostRef.current = el;
      innerRef?.(el);
    },
    [innerRef],
  );

  useEffect(() => {
    const host = hostRef.current;
    const ctx = canvasRef.current?.getContext("2d");
    if (!host || !ctx) return;
    let live = true;
    const image = new Image();
    image.src = carSheetUrl(sheet);
    image
      .decode()
      .then(() => {
        if (!live) return;
        const cellWidth = wheels[0][2] + wheels[1][2];
        const cellHeight = Math.max(wheels[0][3], wheels[1][3]);
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(image, 0, 0, width, height, 0, 0, width, height);
        let shown = 0;
        drawRef.current = (frame) => {
          if (frame === shown) return;
          shown = frame;
          let sx = (frame % sheets.columns) * cellWidth;
          const sy = height + Math.floor(frame / sheets.columns) * cellHeight;
          for (const [x, y, w, h] of wheels) {
            ctx.clearRect(x, y, w, h);
            ctx.drawImage(image, sx, sy, w, h, x, y, w, h);
            sx += w;
          }
        };
        host.dataset.ready = "true";
        host.classList.add("is-ready");
      })
      .catch(() => {
        if (live) console.error(`[RoadCar:${sheet}] failed to load`);
      });
    return () => {
      live = false;
      drawRef.current = null;
      delete host.dataset.ready;
      host.classList.remove("is-ready");
    };
  }, [sheet, width, height, wheels]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let last: number | null = null;
    let angle = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (last !== null) {
        angle += Math.min((now - last) / 1000, 0.1) * WHEEL_SPIN * (speedRef?.current ?? 1);
        drawRef.current?.(Math.round(angle / FRAME_STEP) % sheets.frames);
      }
      last = now;
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      last = null;
      host.classList.toggle("is-reduced-motion", query.matches);
      if (animate && !query.matches) raf = requestAnimationFrame(tick);
    };
    sync();
    query.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(raf);
      query.removeEventListener("change", sync);
      host.classList.remove("is-reduced-motion");
    };
  }, [animate, speedRef]);

  return (
    <div ref={setHost} className={`about-road__glb-car ${className}`} aria-hidden>
      <canvas ref={canvasRef} width={width} height={height} className="about-road__car-sheet" />
    </div>
  );
}
