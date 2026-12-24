"use client";

import { useEffect, useRef, type VideoHTMLAttributes } from "react";

/**
 * A silent looping clip that behaves like `autoPlay`, but only downloads and
 * decodes while it is on (or nearly on) screen. The poster covers the rest.
 */
export default function LazyVideo(props: VideoHTMLAttributes<HTMLVideoElement>) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void video.play().catch(() => undefined);
        else video.pause();
      },
      { rootMargin: "25% 0px" },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);
  return <video ref={ref} muted loop playsInline preload="none" {...props} />;
}
