import { useEffect, useState, type RefObject } from "react";

/** True from the moment the element comes within `margin` of the screen. */
export function useNear(ref: RefObject<Element | null>, margin = "120% 0px") {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || near) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
      },
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, near, margin]);
  return near;
}
