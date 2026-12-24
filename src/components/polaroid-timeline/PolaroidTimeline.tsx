"use client";

import { useRef } from "react";
import dynamic from "next/dynamic";
const TimelineBee=dynamic(()=>import("@/components/hero-bee/HeroBee"),{ssr:false});

import { contentContainerClassName } from "@/lib/sectionLayout";
import { stripFontClassName } from "@/lib/heroFonts";
import { useNear } from "@/lib/useNear";
import JourneyString from "./JourneyString";
import "./polaroid-timeline.css";

/** Home section: the journey as polaroids pinned along a string that draws itself on scroll. */
export default function PolaroidTimeline() {
  const section = useRef<HTMLElement>(null);
  const near = useNear(section, "60% 0px");
  return (
    <section
      ref={section}
      className={`polaroid-timeline-embed theme-transition ${stripFontClassName}`}
      aria-labelledby="polaroid-timeline-heading"
    >
      {near ? <TimelineBee placement="timeline" /> : null}
      <div className={`${contentContainerClassName} polaroid-timeline-embed__inner`}>
        <header className="polaroid-timeline-embed__header">
          <h2
            id="polaroid-timeline-heading"
            className="polaroid-timeline-embed__heading"
          >
            A few frames from the journey.
          </h2>
          <p className="polaroid-timeline-embed__subline">
            Tap or hover a polaroid to flip it.
          </p>
        </header>
        <JourneyString />
      </div>
    </section>
  );
}
