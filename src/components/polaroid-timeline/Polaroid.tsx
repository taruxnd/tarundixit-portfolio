"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import type { Milestone } from "./milestones";

/** How long a card shows its back when it flips itself on scroll. */
const AUTO_FLIP_MS = 2500;
const PHOTO_SWAP_MS = 5000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const TAPES = ["cream", "pink", "blue", "mint", "peach"];

type Props = {
  milestone: Milestone;
  index: number;
  /** The string has reached this card, so it is lit. */
  active: boolean;
  onOpen: (milestone: Milestone, photo: string) => void;
};

function Polaroid({ milestone, index, active, onOpen }: Props) {
  const { photos, title, caption, date, story, tilt } = milestone;
  const cardRef = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const [hovered, setHovered] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [autoFlipped, setAutoFlipped] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const flipped = hovered || tapped || autoFlipped;
  const photo = photos[photoIndex % photos.length];

  // Flip once, by itself, as the card crosses the middle of the screen.
  useEffect(() => {
    const card = cardRef.current;
    if (!card || window.matchMedia(REDUCED_MOTION).matches) return;
    let timer: number | undefined;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watcher.disconnect();
        setAutoFlipped(true);
        timer = window.setTimeout(() => setAutoFlipped(false), AUTO_FLIP_MS);
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    watcher.observe(card);
    return () => {
      watcher.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (photos.length < 2 || window.matchMedia(REDUCED_MOTION).matches) return;
    const timer = window.setInterval(() => setPhotoIndex((i) => i + 1), PHOTO_SWAP_MS);
    return () => window.clearInterval(timer);
  }, [photos.length]);

  const open = () => onOpen(milestone, photo);

  return (
    <div
      ref={cardRef}
      className="polaroid"
      data-active={active || undefined}
      data-flipped={flipped || undefined}
      role="button"
      tabIndex={0}
      aria-label={`${title}, ${date}. ${caption}. ${story}`}
      style={
        {
          "--tilt": `${tilt}deg`,
          "--tape-angle": `${((index * 7) % 12) - 6}deg`,
          "--tape-width": `${45 + ((index * 3) % 15)}px`,
        } as CSSProperties
      }
      onPointerDown={(e) => {
        touched.current = e.pointerType === "touch";
      }}
      // Touch fires enter/leave around every tap, so hover is mouse and pen only.
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") setHovered(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHovered(false);
      }}
      onClick={() => {
        if (touched.current) setTapped((on) => !on);
        else open();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        open();
      }}
    >
      <div className="polaroid__flip">
        <div className="polaroid__face polaroid__front">
          <div className="polaroid__photo">
            {photos.map((name) => (
              // eslint-disable-next-line @next/next/no-img-element -- pre-sized static files, no optimizer round trip
              <img
                key={name}
                src={`/timeline/${name}-400.webp`}
                srcSet={`/timeline/${name}-400.webp 400w, /timeline/${name}.webp 640w`}
                sizes="176px"
                alt=""
                loading="lazy"
                decoding="async"
                draggable={false}
                hidden={name !== photo}
              />
            ))}
          </div>
          <div className="polaroid__caption">{caption}</div>
          <div className={`polaroid__tape polaroid__tape--${TAPES[index % TAPES.length]}`} />
          <div className="polaroid__curl" />
        </div>
        <div className="polaroid__face polaroid__back">
          <h4 className="polaroid__title">{title}</h4>
          <div className="polaroid__date">{date}</div>
          <p className="polaroid__story">{story}</p>
        </div>
      </div>
    </div>
  );
}

export default memo(Polaroid);
