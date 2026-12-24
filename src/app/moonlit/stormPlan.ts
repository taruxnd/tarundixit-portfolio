import { MathUtils } from "three";

const { lerp, clamp, smootherstep: ease } = MathUtils;

/**
 * Double tapping Thor plays one scene, in seconds from the tap: both heroes
 * lift off, he calls the storm, their beams meet over the headline, and the
 * burst writes a message before it fades.
 */
export const beats = {
  /** The headline steps aside. */
  dim: 4.5,
  clash: 5.4,
  burst: 8.35,
  /** The words let go. */
  settle: 14.3,
  /** Thor lets himself drop. */
  drop: 15.2,
  touchdown: 16.6,
  /** The headline returns, charged by both of them. */
  home: 15.9,
  /** Iron Man lets go of his watering can, and later calls it back. */
  release: 0.3,
  recall: 16.65,
  caught: 17.25,
  /** Both are back at work. */
  free: 17.6,
  /** The glow leaves the headline two seconds after it returns. */
  calm: 18.1,
  end: 18.4,
};

export type Flyer = {
  /** 0 on the ground, 1 in place in the sky. */
  up: number;
  /** Centre of the body, on the hero's 10-unit-high screen. */
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  crouch: number;
  /** How far the arm is raised to the sky, then levelled at the other hero. */
  raise: number;
  aim: number;
  /** How far the watering can hand has opened. */
  empty: number;
  /** The lights in Iron Man's palms. */
  palms: number;
};

const recoil = (a: number) =>
  a > beats.burst ? Math.exp(-2.4 * (a - beats.burst)) * ease(a, beats.burst, beats.burst + 0.14) : 0;

export function flyer(a: number, width: number, who: "thor" | "iron"): Flyer {
  const thor = who === "thor";
  const side = thor ? -1 : 1;
  // Iron Man follows a beat behind, and walks off his landing.
  const late = thor ? 0 : 0.22;
  const aim = ease(a, 4.6, 5.35) * (1 - ease(a, beats.burst + 0.1, 9.6));
  const near = ease(a, 4.4, 5.4) * (1 - ease(a, 8.6, 10.2));
  const push = a > beats.clash && a < beats.burst ? 1 : 0;
  const strain = push * ease(a, beats.clash, beats.burst);
  return {
    up: ease(a, 0.5 + late, 2.2 + late) * (thor ? 1 : 1 - ease(a, 14.7, 16.6)),
    x:
      side * width * lerp(0.335, 0.3, near) +
      side * 0.75 * recoil(a) +
      0.16 * push * Math.sin((a - beats.clash) * 2.1) * ease(a, 5.4, 6.2) * (1 - ease(a, 7.7, 8.35)) +
      0.018 * strain * Math.sin(a * 71),
    y:
      lerp(3.95, 4.62, near) +
      0.1 * Math.sin(a * 1.7 + late * 6) * (1 - near) +
      0.012 * strain * Math.sin(a * 63),
    yaw: -side * lerp(lerp(0.55, 1.36, aim), 0.62, ease(a, 9, 10)),
    pitch: 0.5 * aim - 0.22 * recoil(a) + 0.1 * ease(a, 0.6, 1.2) * (1 - ease(a, 1.8, 2.6)),
    crouch:
      ease(a, 0.05 + late, 0.42 + late) * (1 - ease(a, 0.5 + late, 0.8 + late)) +
      (thor ? 0 : 0.8 * ease(a, 16.3, 16.6) * (1 - ease(a, 16.6, 17.2))),
    raise: thor ? ease(a, 0.45, 1.25) * (1 - ease(a, 8.6, 9.7)) : aim,
    aim,
    empty: ease(a, 0.1, 0.42) * (1 - ease(a, 16.95, 17.4)),
    palms: ease(a, beats.clash - 0.24, beats.clash) * (1 - ease(a, beats.burst, beats.burst + 0.28)),
  };
}

/** Seconds at which lightning crosses the sky, never more than two a second. */
export const strikes = [
  2.3, 2.85, 3.45, 3.95, 4.55, 5.1, 5.75, 6.35, 6.95, 7.55, 8.1,
];

/** How brightly the storm lights the meadow, from 0 to 1. */
export function flash(a: number) {
  let light = 0;
  for (const at of strikes) {
    const age = a - at;
    if (age > 0 && age < 1)
      light = Math.max(light, clamp(age / 0.05, 0, 1) * Math.exp(-5.2 * age) * (at < 5.2 ? 1 : 0.5));
  }
  return light;
}
