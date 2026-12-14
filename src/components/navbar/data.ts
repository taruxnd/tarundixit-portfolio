import { NOTES_VISIBLE } from "@/lib/workInProgress";

const allNavLinks = [
  { href: "/", label: "Home" },
  { href: "/#about", label: "About" },
  { href: "/tarun-dixit-resume.pdf", label: "Resume" },
  { href: "/guestbook", label: "Guestbook" },
  { href: "/#contact", label: "Contact" },
  { href: "/notes", label: "Notes" },
] as const;

/** Notes link off in the nav for now; the /notes pages still work. Flip to bring it back. */
const NOTES_IN_NAV = false;

/** Notes drop out of the nav while they're hidden (see lib/workInProgress). */
export const navLinks = allNavLinks.filter(
  (link) => (NOTES_VISIBLE && NOTES_IN_NAV) || link.href !== "/notes",
) as unknown as typeof allNavLinks;
