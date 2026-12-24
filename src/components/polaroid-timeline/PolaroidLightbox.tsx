"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Milestone } from "./milestones";

type Props = { milestone: Milestone; photo: string; onClose: () => void };

/** Enlarged view of one polaroid: photo on top, story underneath. */
export default function PolaroidLightbox({ milestone, photo, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return createPortal(
    <div
      className="polaroid-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={milestone.title}
      onClick={onClose}
    >
      <button ref={closeRef} type="button" className="polaroid-lightbox__close" aria-label="Close">
        ✕
      </button>
      <div className="polaroid-lightbox__card" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized static file */}
        <img src={`/timeline/${photo}.webp`} alt={milestone.caption} />
        <div>
          <div className="polaroid-lightbox__date">{milestone.date}</div>
          <h2 className="polaroid-lightbox__title">{milestone.title}</h2>
          <p className="polaroid-lightbox__caption">{milestone.caption}</p>
          <p className="polaroid-lightbox__story">{milestone.story}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
