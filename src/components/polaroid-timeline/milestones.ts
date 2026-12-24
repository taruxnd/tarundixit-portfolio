/** The journey, one polaroid per moment, oldest first. */
export type Milestone = {
  /**
   * File names in public/timeline, without the extension. Each photo needs two
   * files: `name.webp` (640px, enlarged view) and `name-400.webp` (the card).
   * More than one photo switches every five seconds.
   */
  photos: string[];
  title: string;
  /** Handwritten line on the front. */
  caption: string;
  date: string;
  /** Text on the back. */
  story: string;
  /** Resting angle in degrees. */
  tilt: number;
};

export const milestones: Milestone[] = [
  {
    photos: ["born"],
    title: "Hello, world",
    caption: "Where it started",
    date: "2004",
    story: "I used to cry a lot as a kid. Like, a lot.",
    tilt: 3.696,
  },
  {
    photos: ["run-to-thrive"],
    title: "The first banner",
    caption: "Class 9",
    date: "2018",
    story:
      "I designed banners, t-shirts and flyers for my brother's marathons. Didn't know that was called design.",
    tilt: -1.85,
  },
  {
    photos: ["samosa-durex", "samosa-ganesh"],
    title: "Posts nobody asked for",
    caption: "Featured by Social Samosa",
    date: "2018 – 22",
    story: "I made posts for brands nobody asked me to. Social Samosa shared one, and I got serious.",
    tilt: -4.909,
  },
  {
    photos: ["btech-campus"],
    title: "B.Tech",
    caption: "Where I found UX",
    date: "2022 – 2026",
    story:
      "I came in doing graphics and found UX on the way. Engineering is why I can build what I design.",
    tilt: 1.46,
  },
  {
    photos: ["caradvice"],
    title: "CarAdvice.in",
    caption: "One cold DM",
    date: "2022",
    story: "I cold-DMed Faisal Khan, and somehow ended up building CarAdvice.in.",
    tilt: -0.979,
  },
  {
    photos: ["spaarks"],
    title: "Spaarks",
    caption: "My first product team",
    date: "2023",
    story: "I designed for Spaarks, an app to meet people, join groups and find jobs nearby.",
    tilt: 4.244,
  },
  {
    photos: ["nerolac"],
    title: "Nerolac",
    caption: "Internal tools",
    date: "2023 – 24",
    story: "A year inside a paint giant, designing the internal tools their teams use every day.",
    tilt: -1.288,
  },
  {
    photos: ["kumba"],
    title: "Kumba AI",
    caption: "Founding product designer",
    date: "2025 – now",
    story: "First designer here. I shaped how 2,000+ brands go from one idea to a full campaign.",
    tilt: -4.321,
  },
];
