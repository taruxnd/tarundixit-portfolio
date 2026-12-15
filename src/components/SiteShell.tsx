"use client";

import { usePathname } from "next/navigation";
import ClickSounds from "@/components/ClickSounds";
import CustomCursor from "@/components/CustomCursor";
import GridBackground from "@/components/GridBackground";
import Navbar from "@/components/Navbar";
import { ThemeController } from "@/components/ThemeController";
import { useEffect, useState, type ReactNode } from "react";

// The opening scene has its own navigation and pointer interactions.
function PortfolioChrome({ home }: { home: boolean }) {
  const [pastHero, setPastHero] = useState(false);
  useEffect(() => {
    if (!home) return;
    const hero = document.querySelector("#top > .moonlit");
    if (!hero) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setPastHero(!entry.isIntersecting);
      },
      { rootMargin: "-1px 0px 0px" },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, [home]);

  const inHero = home && !pastHero;
  return (
    <>
      {!inHero && <CustomCursor />}
      <Navbar dockOnly={inHero} />
    </>
  );
}

export default function SiteShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === "/moonlit") return <ThemeController><Navbar dockOnly />{children}</ThemeController>;

  return (
    <ThemeController>
      <GridBackground />
      <ClickSounds />
      <PortfolioChrome
        key={path === "/" ? "home" : "page"}
        home={path === "/"}
      />
      <div className="relative z-10">{children}</div>
    </ThemeController>
  );
}
