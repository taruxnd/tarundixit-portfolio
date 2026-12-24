"use client";
import { useEffect, useRef, useState } from "react";
import { geistSerif, instrumentSans } from "@/lib/heroFonts";
import { RESUME_DOWNLOAD_URL } from "@/components/resume/launchResumePlane";
import { Pause, Play, ArrowUpRight, Volume2, VolumeX } from "lucide-react";
import ShootingStarsBackground from "@/components/ShootingStarsBackground";
import Meadow from "./Meadow";
import Link from "next/link";
import { preload } from "react-dom";
import { assetUrl } from "@/lib/cdnAssets";
import { vergeMaps } from "./garden";
import { mount } from "./scene";
import "./moon.css";

function Thought() {
  return (
    <span className="thought" aria-hidden="true">
      <svg viewBox="0 0 1536 1024" fill="white" stroke="black" strokeWidth="10">
        <ellipse cx="96" cy="952" rx="21" ry="20" />
        <ellipse cx="152" cy="891" rx="34" ry="33" />
        <ellipse cx="225" cy="812" rx="48" ry="46" />
      </svg>
      <span className="thought-cloud" />
    </span>
  );
}

export default function MoonlitHero() {
  const root = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(true);
  // Start the foliage requests with the HTML, before the canvases mount.
  for (const path of vergeMaps)
    preload(assetUrl(path), { as: "image", crossOrigin: "anonymous" });
  const visitor = useRef<HTMLButtonElement>(null);
  const thor = useRef<HTMLButtonElement>(null);
  const storm = useRef<HTMLCanvasElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLAnchorElement>(null);
  const grip = useRef<HTMLCanvasElement>(null);
  const lantern = useRef<HTMLButtonElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [failed, setFailed] = useState(false);
  const stopped = paused || !visible;
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "-1px 0px 0px" },
    );
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPaused(media.matches);
    sync();
    media.addEventListener("change", sync);
    let live = true,
      dispose: (() => void) | undefined;
    // Defer WebGL setup past the development Strict Mode cleanup.
    Promise.resolve()
      .then(() => {
        if (
          live &&
          canvas.current &&
          sky.current &&
          lantern.current &&
          visitor.current &&
          thor.current &&
          storm.current &&
          light.current &&
          action.current &&
          grip.current
        )
          dispose = mount(
            canvas.current,
            sky.current,
            lantern.current,
            visitor.current,
            {
              thor: thor.current,
              storm: storm.current,
              light: light.current,
              action: action.current,
              grip: grip.current,
            },
          );
      })
      .catch((error) => {
        console.error(error);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
      dispose?.();
      media.removeEventListener("change", sync);
    };
  }, []);
  return (
    <section
      ref={root}
      aria-label="Introduction"
      className={"moonlit " + instrumentSans.variable}
    >
      <canvas className="sky" ref={sky} aria-hidden />
      {!stopped && (
        <div className="moonlit-meteors" aria-hidden>
          <ShootingStarsBackground starCount={0} parallax={false} />
        </div>
      )}
      <canvas className="storm-sky" ref={storm} hidden aria-hidden />
      <Meadow paused={stopped} />
      <canvas
        ref={canvas}
        data-variant="lantern"
        data-paused={stopped}
        data-muted={muted}
        aria-hidden
      />
      <div className="storm-light" ref={light} hidden aria-hidden />
      <button
        ref={lantern}
        type="button"
        hidden={failed}
        className="lantern-trigger"
        aria-label="Release fireflies"
        title="Release fireflies"
      />
      <button
        ref={visitor}
        className="say-hi"
        aria-label="Iron Man. Double tap me to fly! Or press Enter."
      >
        <Thought />
      </button>
      <button
        ref={thor}
        hidden
        className="say-hi thor"
        aria-label="Thor. Double tap for thunder! Or press Enter."
      >
        <Thought />
      </button>
      <nav aria-label="Main navigation">
        <a href="/#top">Home</a>
        <a href="/#about">About</a>
        <a href={RESUME_DOWNLOAD_URL}>Resume</a>
        <Link href="/guestbook">Guestbook</Link>
        <a href="/#contact">Contact</a>
      </nav>
      <section className={geistSerif.className}>
        <div className="greeting">
          नमस्ते <i /> I’m Tarun Dixit
        </div>
        <h1>
          <span className="by-design">I design what you see.</span>
          <br />
          <span className="by-code">I code how it feels.</span>
        </h1>
        <div className="actions">
          <a href="/#work" ref={action}>
            View my work <ArrowUpRight size={17} />
          </a>
          <a download href={RESUME_DOWNLOAD_URL}>
            Resume
          </a>
        </div>
      </section>
      <canvas className="grip" ref={grip} hidden aria-hidden />
      {failed ? (
        <small>3D preview unavailable. Enable WebGL 2 to see the garden.</small>
      ) : (
        <div className="scene-controls" role="group" aria-label="Garden scene">
          <button
            type="button"
            className="motion-toggle storm-sound"
            aria-label={muted ? "Enable storm sounds" : "Mute storm sounds"}
            onClick={() => setMuted(!muted)}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            type="button"
            className="motion-toggle"
            aria-label={paused ? "Play animation" : "Pause animation"}
            onClick={() => setPaused(!paused)}
          >
            {paused ? <Play size={15} /> : <Pause size={15} />}
          </button>
        </div>
      )}
    </section>
  );
}
