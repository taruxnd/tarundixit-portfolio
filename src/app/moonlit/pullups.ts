import { MathUtils } from "three";

const { lerp, smootherstep: ease } = MathUtils;

/**
 * Iron Man passes under "View my work", puts his can down, and does three
 * pull-ups on the button before he goes back to watering. In seconds.
 */
export const gym = {
  /** How long he takes to stop and face front. */
  halt: 0.35,
  release: 0.42,
  jump: 0.95,
  grab: 1.28,
  letGo: 6.85,
  land: 7.12,
  recall: 7.3,
  caught: 7.85,
  end: 8.25,
};
/** Start, top, start of the way down, bottom. The last one is hard work. */
const reps = [
  [1.65, 2.3, 2.45, 3.05],
  [3.15, 3.85, 4, 4.6],
  [4.75, 6.05, 6.3, 6.75],
];

export type Workout = {
  /** 1 while he faces the viewer instead of walking. */
  front: number;
  crouch: number;
  /** 0 standing, 1 hanging at arm's length. */
  up: number;
  /** 0 hanging, 1 with his chin over the button. */
  pull: number;
  /** Hands on the button. */
  hold: number;
  /** How far the arms reach up before he has it. */
  strain: number;
  empty: number;
  flat: number;
  palms: number;
};

/** `from` is how high he was if he had to let go early. */
export function workout(g: number, from = 0): Workout {
  let pull = 0,
    strain = 0;
  reps.forEach(([start, top, turn, end], i) => {
    if (g < start || g > end) return;
    pull = ease(g, start, top) * (1 - ease(g, turn, end));
    if (i < 2) return;
    // He stalls just short of the top, shakes, then makes it.
    pull = (lerp(0.72 * ease(g, start, 5.4), 1, ease(g, 5.55, top)) || 0) * (1 - ease(g, turn, end));
    strain = ease(g, 5, 5.3) * (1 - ease(g, 5.9, top));
  });
  if (g >= gym.letGo) pull = from * (1 - ease(g, gym.letGo, gym.land));
  const falling = Math.min(1, Math.max(0, (g - gym.letGo) / (gym.land - gym.letGo)));
  const rising = Math.min(1, Math.max(0, (g - gym.jump) / (gym.grab - gym.jump)));
  const back = ease(g, gym.recall - 0.2, gym.recall + 0.1) * (1 - ease(g, gym.caught - 0.2, gym.caught));
  return {
    front: ease(g, 0, gym.halt) * (1 - ease(g, gym.end - 0.4, gym.end)),
    crouch:
      ease(g, 0.62, 0.86) * (1 - ease(g, 0.86, 1.05)) +
      0.8 * ease(g, gym.land - 0.06, gym.land + 0.12) * (1 - ease(g, gym.land + 0.12, 7.6)),
    up: (1 - (1 - rising) ** 2) * (1 - falling ** 2),
    pull,
    hold: ease(g, gym.grab - 0.2, gym.grab) * (1 - ease(g, gym.letGo, gym.letGo + 0.22)),
    strain,
    empty: ease(g, 0.24, 0.5) * (1 - ease(g, gym.caught - 0.25, gym.caught + 0.12)),
    flat: back,
    // Ignite while crouching, then cut power just before the fingers close.
    palms: Math.max(back,
      ease(g, gym.jump - 0.32, gym.jump) * (1 - ease(g, gym.jump + 0.08, gym.grab)),
      0.64 * ease(g, gym.letGo, gym.letGo + 0.12) * (1 - ease(g, gym.land, gym.land + 0.16)),
    ),
  };
}

/** How far the button gives under him, in CSS pixels. */
export function sag(g: number, pull: number) {
  if (g < gym.grab) return 0;
  const since = g - gym.grab;
  if (g < gym.letGo) return 3 + 4 * Math.exp(-5 * since) * Math.cos(since * 17) - 1.2 * pull;
  const free = g - gym.letGo;
  return 3 * Math.exp(-6 * free) * Math.cos(free * 26);
}
