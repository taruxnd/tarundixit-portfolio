"use client";

import { launchResumePlane } from "@/components/resume/launchResumePlane";
import { BookOpen, BriefcaseBusiness, Mail, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { instrumentSans } from "@/lib/heroFonts";
import { navLinks } from "./data";
import LiquidGlass from "./LiquidGlass";
import { useNavbarScroll } from "./useNavbarScroll";
import "./navbar.css";

const DOCK_LINKS = [
  { href: "/#work", label: "Work", icon: BriefcaseBusiness },
  { href: "/#about", label: "About", icon: UserRound },
  { href: "/guestbook", label: "Guestbook", icon: BookOpen },
  { href: "/#contact", label: "Contact", icon: Mail },
] as const;

/** Home-page sections the dock can point at, in page order. */
const HOME_SECTIONS = ["about", "contact"] as const;

/**
 * On the home page, which section is on screen: the last one whose top has
 * passed 40% of the viewport (or the last section once the page bottoms
 * out), or "" while still in the hero / work.
 */
function useHomeSection(pathname: string) {
  const [section, setSection] = useState("");

  useEffect(() => {
    if (pathname !== "/") return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.4;
      let active = "";
      for (const id of HOME_SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) active = id;
      }
      // The footer is shorter than a screen, so it never reaches the line:
      // at the very bottom of the page, the last section wins.
      const atBottom =
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
      if (atBottom) active = HOME_SECTIONS[HOME_SECTIONS.length - 1];
      setSection(active);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  return pathname === "/" ? section : "";
}

function isCurrent(href: string, pathname: string, section: string) {
  if (href === "/#work") return (pathname === "/" && !section) || pathname === "/moonlit";
  if (href.startsWith("/#")) return pathname === "/" && href.slice(2) === section;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function FlipLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      // A PDF, not a page: prefetching it would download it on every visit.
      prefetch={href.endsWith(".pdf") ? false : undefined}
      onClick={(event) => {
        if (label === "Resume") launchResumePlane(event);
      }}
      data-cursor="interactive"
      className="portfolio-navbar__link"
    >
      <span className="portfolio-navbar__link-mask">
        <span className="portfolio-navbar__link-stack">
          <span className="portfolio-navbar__link-line">{label}</span>
          <span className="portfolio-navbar__link-line portfolio-navbar__link-line--hover">
            {label}
          </span>
        </span>
      </span>
    </Link>
  );
}

export default function PortfolioNavbar({ dockOnly = false }: { dockOnly?: boolean }) {
  const scrolled = useNavbarScroll();
  const pathname = usePathname();
  const section = useHomeSection(pathname);
  const active = DOCK_LINKS.findIndex(({ href }) => isCurrent(href, pathname, section));

  return (
    <>
      {!dockOnly && (
        <header className={`portfolio-navbar ${instrumentSans.variable}`} data-scrolled={scrolled ? "true" : undefined}>
          <nav aria-label="Main navigation" className="portfolio-navbar__shell">
            <div className="portfolio-navbar__glow" aria-hidden>
              <div className="portfolio-navbar__glow-beam" />
              <div className="portfolio-navbar__glow-floor" />
            </div>

            <LiquidGlass className="portfolio-navbar__pill">
              <div className="portfolio-navbar__row">
                <div className="portfolio-navbar__links">
                  {navLinks.map((link) => (
                    <FlipLink key={link.href} href={link.href} label={link.label} />
                  ))}
                </div>
              </div>
            </LiquidGlass>
          </nav>
        </header>
      )}

      <nav aria-label="Main navigation" className="portfolio-dock">
        <div className="portfolio-dock__row">
          <span
            aria-hidden
            className="portfolio-dock__indicator"
            style={{ transform: `translateX(${active * 100}%)`, opacity: active < 0 ? 0 : 1 }}
          />
          {DOCK_LINKS.map(({ href, label, icon: Icon }, index) => (
            <Link
              key={href}
              href={href}
              className="portfolio-dock__item"
              aria-current={index === active ? (href.includes("#") ? "location" : "page") : undefined}
            >
              <Icon size={19} strokeWidth={1.7} aria-hidden />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
