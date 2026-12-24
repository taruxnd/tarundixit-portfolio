"use client";

import ShootingStarsBackground from "@/components/ShootingStarsBackground";
import { useTheme } from "@/components/ThemeController";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function GridBackground() {
  const { reducedMotion } = useTheme();
  const path = usePathname();
  const [covered, setCovered] = useState(false);

  // The home hero paints its own sky over this one until you scroll past its top.
  useEffect(() => {
    const hero = path === "/" ? document.querySelector("#top > .moonlit") : null;
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => setCovered(entry.intersectionRatio > 0.995),
      { threshold: [0.99, 0.995, 1] },
    );
    observer.observe(hero);
    return () => {
      observer.disconnect();
      setCovered(false);
    };
  }, [path]);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0"
      style={{ backgroundColor: "#0a0a0a" }}
    >
      <ShootingStarsBackground
        shootingStars
        shootingStarInterval={2}
        meteorsPerBurst={2}
        meteorStyle="streak"
        reducedMotion={reducedMotion}
        covered={covered}
        className="h-full w-full"
      />
    </div>
  );
}
