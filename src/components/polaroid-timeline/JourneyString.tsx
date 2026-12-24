"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { milestones, type Milestone } from "./milestones";
import Polaroid from "./Polaroid";
import PolaroidLightbox from "./PolaroidLightbox";

const COUNT = milestones.length;
/** Card (250) plus the gap under it (60). Matches .journey__row in the CSS. */
const ROW_HEIGHT = 310;
const STRING_TOP = 40;
const STRING_LENGTH = COUNT * ROW_HEIGHT;
const PIN_GAP = STRING_LENGTH / (COUNT - 1);
const SWING = 180;

/** Pins sit at the end of each curve, so their positions need no measuring. */
const pinY = (i: number) => STRING_TOP + i * PIN_GAP;

/** Drawn around x = 0, so the same path is right at every container width. */
const STRING_PATH = milestones.slice(1).reduce((d, _, i) => {
  const x = i % 2 === 0 ? SWING : -SWING;
  const [from, to] = [pinY(i), pinY(i + 1)];
  return `${d} C ${x},${(from + PIN_GAP * 0.25).toFixed(2)} ${x},${(from + PIN_GAP * 0.75).toFixed(2)} 0,${to.toFixed(2)}`;
}, `M 0,${STRING_TOP}`);

/** Overdamped spring that lets the string trail the scroll slightly. */
const STIFFNESS = 300;
const DAMPING = 60;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export default function JourneyString() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [reached, setReached] = useState(1);
  const [enlarged, setEnlarged] = useState<{ milestone: Milestone; photo: string } | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const threads = root.querySelectorAll<SVGPathElement>(".journey__thread");
    const rows = root.querySelectorAll<HTMLElement>(".journey__row");
    let value = 0;
    let velocity = 0;
    let frame = 0;
    let last = 0;

    // 0 when the section's top enters the screen, 1 when its bottom leaves.
    const measure = () => {
      const rect = root.getBoundingClientRect();
      return clamp01((window.innerHeight - rect.top) / (rect.height + window.innerHeight));
    };

    const paint = () => {
      const drawn = clamp01((value - 0.1) / 0.7);
      // Set on the elements themselves: a shared CSS variable would restyle
      // every card on every frame of a scroll.
      const left = 1 - drawn;
      for (const thread of threads) thread.style.strokeDashoffset = left.toFixed(4);
      rows.forEach((row, i) => {
        row.style.transform = `translateY(${((i % 2 ? -8 : 8) * left).toFixed(2)}px)`;
      });
      setReached(Math.min(COUNT, Math.floor((drawn * STRING_LENGTH) / PIN_GAP + 1e-6) + 1));
    };

    const step = (now: number) => {
      const target = measure();
      let dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      while (dt > 0) {
        const h = Math.min(dt, 1 / 240);
        velocity += (STIFFNESS * (target - value) - DAMPING * velocity) * h;
        value += velocity * h;
        dt -= h;
      }
      const settled = Math.abs(target - value) < 0.0002 && Math.abs(velocity) < 0.002;
      if (settled) {
        value = target;
        velocity = 0;
      }
      paint();
      frame = settled ? 0 : requestAnimationFrame(step);
    };

    const mounted = performance.now();
    const follow = () => {
      // The router restores the scroll position just after mounting: that's a
      // jump to catch up with, not a scroll to trail behind.
      const restored = performance.now() - mounted < 1000 && Math.abs(measure() - value) > 0.1;
      if (reduceMotion.matches || restored) {
        sync();
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    };

    // Jump straight to the right state: on load, and when the browser brings
    // the page back from another tab or its back/forward cache.
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      value = measure();
      velocity = 0;
      paint();
    };
    const onVisible = () => {
      if (!document.hidden) sync();
    };

    sync();
    window.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const scrollToPin = (index: number) => {
    const root = rootRef.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const progress = ((index * PIN_GAP) / STRING_LENGTH + 0.001) * 0.7 + 0.1;
    const offset = progress * (rect.height + window.innerHeight) - window.innerHeight;
    window.scrollTo({ top: window.scrollY + rect.top + offset, behavior: "smooth" });
  };

  const open = useCallback(
    (milestone: Milestone, photo: string) => setEnlarged({ milestone, photo }),
    [],
  );
  const close = useCallback(() => setEnlarged(null), []);

  return (
    <div id="polaroid-timeline-host" className="polaroid-timeline-embed__host">
      <div ref={rootRef} className="journey">
        <svg className="journey__string" aria-hidden="true">
          <path className="journey__trail" d={STRING_PATH} />
          <path className="journey__thread" d={STRING_PATH} pathLength={1} />
          <path className="journey__thread journey__thread--edge" d={STRING_PATH} pathLength={1} />
        </svg>

        <div className="journey__pins" aria-hidden="true">
          {milestones.map((milestone, i) => (
            <div
              key={milestone.title}
              className="journey__pin"
              data-active={i < reached || undefined}
              style={{ top: pinY(i) }}
              onClick={() => scrollToPin(i)}
            >
              <div className="journey__pin-glow" />
              <div className="journey__pin-head" />
              <div className="journey__pin-needle" />
              <div className="journey__pin-tip" />
            </div>
          ))}
        </div>

        <div className="journey__rows">
          {milestones.map((milestone, i) => (
            <div key={milestone.title} className="journey__row">
              <Polaroid milestone={milestone} index={i} active={i < reached} onOpen={open} />
            </div>
          ))}
        </div>
      </div>
      {enlarged && <PolaroidLightbox {...enlarged} onClose={close} />}
    </div>
  );
}
