"use client";

import { useEffect, useRef, useState } from "react";
import * as T from "three";
import { release, type Gather } from "@/app/moonlit/skyDetails";
import { buildOak } from "./FireflyOak";
import { getTreeLayout } from "./courtGeometry";

const sparks = [
  [0.16, 0.59],
  [0.28, 0.76],
  [0.37, 0.63],
  [0.22, 0.88],
  [0.67, 0.68],
  [0.77, 0.8],
  [0.87, 0.54],
  [0.88, 0.72],
  [0.13, 0.68],
  [0.73, 0.59],
];

/** The hero's rhythm: 11 seconds of flight, then a two-second rest. */
const FLIGHT = 11,
  RELEASE_EVERY = 13;
/** The fireflies fly in the hero's units; this many fit the footer's height. */
const STAGE_UNITS = 9;

export default function TreeHouseScene() {
  const host = useRef<HTMLDivElement>(null);
  const ravenButton = useRef<HTMLButtonElement>(null);
  const lanternButton = useRef<HTMLButtonElement>(null);
  const [comment, setComment] = useState("");
  useEffect(() => {
    const element = host.current,
      button = ravenButton.current,
      lamp = lanternButton.current;
    if (!element || !button || !lamp) return;
    const canvas = element.querySelector("canvas")!;
    const renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    // Reading shader logs back from the GPU blocks the page.
    renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(0, 1, 1, 0, 0.1, 1000);
    camera.position.z = 500;
    const key = new T.DirectionalLight(0xffdfaa, 2.45);
    key.position.set(-4, 7, 4);
    const rim = new T.DirectionalLight(0xffc068, 3);
    rim.position.set(-2, 4, -5);
    scene.add(key, rim, new T.HemisphereLight(0xfff3ed, 0x9995ad, 1.45));
    const sky = new T.Group();
    scene.add(sky);
    let oak: ReturnType<typeof buildOak> | undefined,
      swarm: ReturnType<typeof release> | undefined,
      builtFor = "";
    const dispose = (root: T.Object3D) =>
      root.traverse((part) => {
        if (!(part instanceof T.Mesh)) return;
        part.geometry.dispose();
        part.material.dispose();
        if (part instanceof T.InstancedMesh) part.dispose();
      });
    const clear = () => {
      if (!oak) return;
      scene.remove(oak.tree);
      oak.relief.dispose();
      dispose(oak.tree);
      dispose(sky);
      sky.clear();
      oak = undefined;
    };
    // Fireflies leave the lantern, circle the photos, then settle in the flowers.
    const photos = element.parentElement!.querySelectorAll<HTMLElement>(
      ".footer-note-portrait",
    );
    const spots: Gather[] = Array.from(photos, () => ({ x: 0, y: 0 }));
    const findPhotos = () => {
      const stage = element.getBoundingClientRect();
      const unit = sky.scale.x;
      photos.forEach((photo, i) => {
        const box = photo.getBoundingClientRect();
        const x = box.left + box.width / 2 - stage.left;
        const y = stage.bottom - box.top - box.height / 2;
        // Undo the hero's camera tilt, which release() allows for.
        spots[i].x = (x - sky.position.x) / unit;
        spots[i].y = ((y - sky.position.y) / unit - 0.15) * 0.988936;
        spots[i].rx = (photo.offsetWidth * 0.62) / unit;
        spots[i].ry = (photo.offsetHeight * 0.62) / unit;
      });
    };
    const flies = element.querySelectorAll<HTMLElement>(".oak-spark");
    const layoutScene = () => {
      const width = element.clientWidth,
        height = element.clientHeight;
      if (!width || !height) return;
      const layout = getTreeLayout(width, height);
      const scale = layout.scale;
      // Leave room for the whole lantern on narrow screens.
      const right = Math.min(44, (width - layout.x) / scale - 10);
      const key = `${width}x${height}`;
      if (key !== builtFor) {
        builtFor = key;
        clear();
        oak = buildOak(right, scale);
        oak.tree.position.x = layout.x;
        oak.tree.scale.setScalar(scale);
        scene.add(oak.tree);
        const unit = Math.min(height, 540) / STAGE_UNITS;
        sky.position.set(width / 2, -0.7 * unit, 100);
        sky.scale.setScalar(unit);
        swarm = release(sky, width / unit, 1.1, spots);
        renderer.setSize(width, height, false);
        camera.right = width;
        camera.top = height;
        camera.updateProjectionMatrix();
      }
      const x = (u: number) => layout.x + (u - 0.5) * 140 * scale;
      const y = (v: number) => height - (1 - v) * 129 * scale;
      flies.forEach((fly, i) => {
        fly.style.left = x(sparks[i][0]) + "px";
        fly.style.top = y(sparks[i][1]) + "px";
      });
      button.style.width = 26 * scale + "px";
      button.style.height = 22 * scale + "px";
      button.style.left = layout.x - 36 * scale + "px";
      button.style.top = height - 74 * scale + "px";
      button.hidden = false;
      lamp.style.width = lamp.style.height = Math.max(46, 20 * scale) + "px";
      lamp.style.left = layout.x + right * scale + "px";
      lamp.style.top = height - 68 * scale + "px";
      lamp.hidden = false;
    };

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const source = new T.Vector3();
    let frame = 0,
      previous = 0,
      time = 0,
      visible = false,
      hover = 0,
      released = -Infinity,
      nextRelease = 1.5,
      reactionStart = -Infinity;
    /** Draw one frame. Time only moves while the footer is on screen. */
    const draw = (now: number) => {
      const still = media.matches;
      if (!still && previous) time += Math.min(0.08, (now - previous) / 1000);
      previous = now;
      if (!oak || !swarm) return;
      if (!still && time >= nextRelease) {
        released = nextRelease;
        nextRelease += RELEASE_EVERY;
        findPhotos();
      }
      const age = time - released;
      const lit = lamp.matches(":hover, :focus-visible") ? 1 : 0;
      hover += (lit - hover) * (still ? 1 : 0.14);
      oak.animate(time, age < FLIGHT ? age : -1, hover);
      oak.lamp.getWorldPosition(source);
      sky.worldToLocal(source);
      swarm(age < FLIGHT ? age : -1, source);
      const t = Math.min(1, Math.max(0, (now - reactionStart) / 950));
      if (!still) {
        oak.face.rotation.z =
          -0.38 *
          Math.sin(t * Math.PI) *
          (1 - 0.42 * Math.cos(t * 4 * Math.PI));
        oak.bird.rotation.z = Math.sin(t * Math.PI * 2) * 0.063 * (1 - t);
      }
      renderer.render(scene, camera);
    };
    const loop = (now: number) => {
      draw(now);
      if (visible && !media.matches && !document.hidden)
        frame = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      previous = 0;
      if (visible && !document.hidden) frame = requestAnimationFrame(loop);
    };
    const trigger = () => {
      // A still picture of the swarm stands in for motion.
      if (media.matches)
        released = time - released < FLIGHT ? -Infinity : time - 5.45;
      else if (time - released > 1.2) released = time;
      findPhotos();
      nextRelease =
        released === -Infinity ? time + 1.5 : released + RELEASE_EVERY;
      start();
    };
    lamp.addEventListener("click", trigger);
    lamp.addEventListener("pointerenter", start);
    media.addEventListener("change", start);
    document.addEventListener("visibilitychange", start);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      start();
    });
    seen.observe(element);
    const resize = new ResizeObserver(() => {
      layoutScene();
      if (oak) draw(performance.now());
    });
    resize.observe(element);
    let commentTimer = 0,
      lastComment = -Infinity;
    const speak = (text: string, force = false) => {
      const now = performance.now();
      if (!force && now - lastComment < 7000) return;
      lastComment = now;
      setComment(text);
      window.clearTimeout(commentTimer);
      commentTimer = window.setTimeout(() => setComment(""), 3500);
      reactionStart = now;
    };
    const onBasket = (event: Event) => {
      const score = (event as CustomEvent<{ score: number }>).detail.score;
      speak(
        score === 1
          ? "Beginner’s luck."
          : score === 3
            ? "Suspiciously good for a Muggle."
            : score % 3 === 0
              ? "Ten points to your house."
              : "That one counts. I checked.",
      );
    };
    let missCount = 0;
    const onMiss = () => {
      const insults = [
        "Even a wand wouldn’t save that.",
        "The tree isn’t the basket, genius.",
        "All that confidence. None of the aim.",
        "I’ve seen better shots from a potato.",
      ];
      speak(insults[missCount++ % insults.length], true);
    };
    const onClick = () => speak("I’m supervising.", true);
    window.addEventListener("portfolio:raven-basket", onBasket);
    window.addEventListener("portfolio:raven-miss", onMiss);
    window.addEventListener("portfolio:raven-click", onClick);
    return () => {
      cancelAnimationFrame(frame);
      lamp.removeEventListener("click", trigger);
      lamp.removeEventListener("pointerenter", start);
      media.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", start);
      seen.disconnect();
      resize.disconnect();
      clear();
      renderer.dispose();
      window.clearTimeout(commentTimer);
      window.removeEventListener("portfolio:raven-basket", onBasket);
      window.removeEventListener("portfolio:raven-miss", onMiss);
      window.removeEventListener("portfolio:raven-click", onClick);
    };
  }, []);
  return (
    <>
      <div className="basketball-tree" ref={host} aria-hidden="true">
        <canvas />
        {sparks.map((_, i) => (
          <span
            key={i}
            className="oak-spark"
            style={{
              animationDelay: -i * 1.71 + "s",
              animationDuration: 5 + (i % 4) + "s",
            }}
          />
        ))}
      </div>
      <button
        type="button"
        ref={lanternButton}
        hidden
        className="basketball-lantern"
        aria-label="Release fireflies"
        title="Release fireflies"
      />
      <button
        type="button"
        ref={ravenButton}
        hidden
        className="basketball-raven"
        aria-label="Talk to the raven"
        onClick={() => window.dispatchEvent(new Event("portfolio:raven-click"))}
      >
        <span className="basketball-raven-comment" role="status">
          {comment}
        </span>
      </button>
    </>
  );
}
