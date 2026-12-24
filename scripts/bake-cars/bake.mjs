/**
 * Photograph the road's 3D cars.
 *
 * The road only ever shows a car from the side, with its wheels turning, so
 * the site doesn't load the models. This script renders them with the real
 * three.js renderers in this folder and saves one sheet per car: the car,
 * then a full wheel turn in 6 degree steps. RoadCar.tsx plays it back.
 *
 *   npm i --no-save puppeteer-core esbuild sharp     (once)
 *   npm run dev                                      (serves /models and /draco)
 *   node scripts/bake-cars/bake.mjs http://localhost:3000
 *
 * New car: compress it with scripts/optimize-car.mjs, add a GLB_CARS spec,
 * list it in entry.tsx and CARS below, run this, then add it to
 * AboutPageRoad.tsx.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
// Lets the three tools live somewhere other than this project's node_modules.
const load = createRequire(path.join(process.env.BAKE_TOOLS ?? root, "noop.js"));
const sharp = load("sharp");
const esbuild = load("esbuild");
const puppeteer = (await import(load.resolve("puppeteer-core"))).default;

const origin = process.argv[2] ?? "http://localhost:3000";
const CARS = ["kia-carens", "wagonr", "maruti-800", "carry"];
const FRAMES = 60;
const COLUMNS = 10;
/** Car height rendered, then halved: 4 sheet px per CSS px on the road. */
const RENDER_HEIGHT = 280;
/** Wheel speed in the renderers: how long one frame step takes. */
const STEP_MS = ((Math.PI * 2) / FRAMES / (Math.PI * 2.15)) * 1000;

const bundle = await esbuild.build({
  entryPoints: [path.join(here, "entry.tsx")],
  bundle: true, write: false, minify: true, jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"', "import.meta.url": JSON.stringify(`${origin}/`) },
});
const code = bundle.outputFiles[0].text;

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--use-angle=metal", "--ignore-gpu-blocklist"],
  defaultViewport: { width: 900, height: 500, deviceScaleFactor: 1 },
});

async function bake(id) {
  const page = await browser.newPage();
  await page.goto(`${origin}/robots.txt`);
  await page.evaluate(() => {
    document.documentElement.innerHTML =
      '<head><style>.about-road__glb-car{width:100%;height:100%}</style></head><body><div id="stage" style="width:200px;height:35px"></div></body>';
    // Step the renderers' clock by hand so every frame is a known wheel angle.
    let queue = [], now = 1000;
    window.requestAnimationFrame = (fn) => queue.push(fn);
    window.cancelAnimationFrame = () => { queue = []; };
    window.step = (ms) => { now += ms; const due = queue; queue = []; due.forEach((fn) => fn(now)); };
    Object.defineProperty(window, "devicePixelRatio", { get: () => 8 / 3 });
  });
  await page.evaluate(code);
  await page.evaluate((car) => window.mountCar(car), id);
  await page.waitForFunction(() => document.querySelector(".is-ready")?.dataset.dims, { polling: 100, timeout: 60000 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const shot = await page.evaluate((frames, ms) => {
    const canvas = document.querySelector("canvas");
    const urls = [];
    for (let i = 0; i < frames; i++) {
      window.step(i ? ms : 0);
      urls.push(canvas.toDataURL("image/png"));
    }
    const [width, height] = document.querySelector(".is-ready").dataset.dims.split(",").map(Number);
    return { urls, width, height, w: canvas.width, h: canvas.height };
  }, FRAMES, STEP_MS);
  await page.close();
  if (shot.h !== RENDER_HEIGHT) throw new Error(`${id}: rendered ${shot.h}px tall, expected ${RENDER_HEIGHT}`);

  // Crop to the car's own frame: the 2% headroom the live camera leaves.
  const w = Math.round((shot.width / shot.height) * RENDER_HEIGHT / 4) * 4;
  const left = Math.round((shot.w - w) / 2);
  const W = w / 2, H = RENDER_HEIGHT / 2;
  const frames = await Promise.all(shot.urls.map(async (url) => {
    const cropped = await sharp(Buffer.from(url.split(",")[1], "base64"))
      .extract({ left, top: 0, width: w, height: RENDER_HEIGHT }).png().toBuffer();
    return sharp(cropped).resize(W, H, { kernel: "lanczos3" }).ensureAlpha().raw().toBuffer();
  }));

  // Everything that changes between frames is a wheel.
  const moves = (x, y) => {
    const i = (y * W + x) * 4;
    return frames.some((f) => [0, 1, 2, 3].some((k) => Math.abs(f[i + k] - frames[0][i + k]) > 3));
  };
  const wheels = [];
  let start = -1;
  for (let x = 0; x <= W; x++) {
    let top = H, bottom = -1;
    if (x < W) for (let y = 0; y < H; y++) if (moves(x, y)) { top = Math.min(top, y); bottom = y; }
    if (bottom >= 0) {
      if (start < 0) { start = x; wheels.push([x, top, 0, bottom]); }
      const box = wheels.at(-1);
      box[1] = Math.min(box[1], top); box[2] = x - start + 1; box[3] = Math.max(box[3], bottom);
    } else start = -1;
  }
  const boxes = wheels.filter((box) => box[2] > 12).map(([x, y, bw, bottom]) => [x, y, bw, bottom - y + 1]);
  if (boxes.length !== 2) throw new Error(`${id}: found ${boxes.length} wheels`);

  const cellW = boxes[0][2] + boxes[1][2], cellH = Math.max(boxes[0][3], boxes[1][3]);
  const raw = { raw: { width: W, height: H, channels: 4 } };
  const parts = [{ input: await sharp(frames[0], raw).png().toBuffer(), left: 0, top: 0 }];
  for (let i = 0; i < FRAMES; i++) {
    let x = (i % COLUMNS) * cellW;
    const y = H + Math.floor(i / COLUMNS) * cellH;
    for (const [bx, by, bw, bh] of boxes) {
      parts.push({ input: await sharp(frames[i], raw).extract({ left: bx, top: by, width: bw, height: bh }).png().toBuffer(), left: x, top: y });
      x += bw;
    }
  }
  const file = path.join(root, `public/about/cars/${id}.webp`);
  await sharp({ create: { width: Math.max(W, cellW * COLUMNS), height: H + cellH * Math.ceil(FRAMES / COLUMNS), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(parts).webp({ quality: 82, alphaQuality: 100, effort: 6 }).toFile(file);
  console.log(id, `${W}x${H}`, `${(fs.statSync(file).size / 1024).toFixed(0)} KB`, JSON.stringify(boxes));
  return [id, { width: W, height: H, wheels: boxes }];
}

fs.mkdirSync(path.join(root, "public/about/cars"), { recursive: true });
const cars = Object.fromEntries(await Promise.all(CARS.map(bake)));
await browser.close();
fs.writeFileSync(path.join(root, "src/components/about-page/road/roadCars.json"), JSON.stringify({ frames: FRAMES, columns: COLUMNS, cars }) + "\n");
