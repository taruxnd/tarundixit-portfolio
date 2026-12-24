/** Bundled by bake.mjs: mounts one real 3D car so its frames can be saved. */
import type { ReactElement } from "react";
import { createRoot } from "react-dom/client";
import AboutPageCarry from "./AboutPageCarry";
import AboutPageGlbCar from "./AboutPageGlbCar";
import AboutPageWagonR from "./AboutPageWagonR";

const speedRef = { current: 1 };
const cars: Record<string, ReactElement> = {
  "kia-carens": <AboutPageGlbCar id="kia-carens" speedRef={speedRef} />,
  "maruti-800": <AboutPageGlbCar id="maruti-800" speedRef={speedRef} />,
  wagonr: <AboutPageWagonR speedRef={speedRef} />,
  carry: <AboutPageCarry speedRef={speedRef} />,
};

(window as unknown as { mountCar: (id: string) => void }).mountCar = (id) =>
  createRoot(document.getElementById("stage")!).render(cars[id]);
