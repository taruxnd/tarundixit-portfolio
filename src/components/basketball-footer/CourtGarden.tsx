"use client";

import { useEffect, useRef, useState } from "react";
import HeroGarden from "@/components/hero-garden/HeroGarden";
import "@/components/hero-garden/hero-garden.css";
import { densityForWidth, spawnSprites } from "@/components/hero-garden/plants";
import { useTheme } from "@/components/ThemeController";
import { assetUrl } from "@/lib/cdnAssets";

const IMAGES = ["flower-2", "leaves"].map((name) => assetUrl(`garden/${name}.png`));

const VERTEX = `
attribute vec2 corner;
attribute vec4 plant; // x (0..1), base offset, width, height
attribute vec4 motion; // sway speed, phase, u offset, u width
attribute float tall; // share of the atlas height this image fills
uniform vec2 size;
uniform float time;
varying vec2 uv;
void main() {
  float a = sin(time * motion.x + motion.y) * .025;
  vec2 p = vec2((corner.x - .5) * plant.z, (corner.y - 1.) * plant.w);
  vec2 at = vec2(plant.x * size.x, size.y + plant.y) + mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
  uv = vec2(motion.z + corner.x * motion.w, corner.y * tall);
  gl_Position = vec4(at / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const FRAGMENT = `
precision mediump float;
uniform sampler2D atlas;
varying vec2 uv;
void main() { gl_FragColor = texture2D(atlas, uv); }`;

/** Gap between images in the atlas, so mipmaps don't bleed into each other. */
const GUTTER = 32;

function mount(canvas: HTMLCanvasElement, images: HTMLImageElement[], still: boolean) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);

  const atlas = document.createElement("canvas");
  atlas.width = images.reduce((sum, image) => sum + image.naturalWidth + GUTTER, 0);
  atlas.height = Math.max(...images.map((image) => image.naturalHeight)) + GUTTER;
  const paint = atlas.getContext("2d")!;
  let left = 0;
  const regions = images.map((image) => {
    paint.drawImage(image, left, 0);
    const region = { u: left / atlas.width, w: image.naturalWidth / atlas.width, h: image.naturalHeight / atlas.height, ratio: image.naturalHeight / image.naturalWidth };
    left += image.naturalWidth + GUTTER;
    return region;
  });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // The same plants, in the same back-to-front order, as HeroGarden's "court".
  const plants = spawnSprites(densityForWidth(canvas.offsetWidth))
    .filter((_, index) => index % 8 === 0)
    .sort((a, b) => b.zOffset - a.zOffset);
  const buffer = (name: string, width: number, divisor: number) => {
    const handle = gl.createBuffer();
    const location = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, handle);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, width, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(location, divisor);
    return (data: number[]) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, handle);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    };
  };
  buffer("corner", 2, 0)([0, 0, 1, 0, 0, 1, 1, 1]);
  const setPlants = buffer("plant", 4, 1),
    setMotion = buffer("motion", 4, 1),
    setTall = buffer("tall", 1, 1);
  const sizeAt = gl.getUniformLocation(program, "size"),
    timeAt = gl.getUniformLocation(program, "time");

  let time = 0,
    frame = 0,
    visible = false;
  const draw = () => {
    gl.uniform1f(timeAt, time);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, plants.length);
  };
  const loop = () => {
    time += 0.052;
    draw();
    frame = requestAnimationFrame(loop);
  };
  const start = () => {
    cancelAnimationFrame(frame);
    if (visible && !still && !document.hidden) frame = requestAnimationFrame(loop);
  };
  const resize = () => {
    const width = canvas.offsetWidth,
      height = canvas.offsetHeight;
    if (width < 2 || height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const scale = width < 768 ? 0.75 : 1;
    const boxes: number[] = [],
      motion: number[] = [],
      tall: number[] = [];
    for (const plant of plants) {
      // Daisy clusters with leaves between them.
      const { u, w, h, ratio } = regions[plant.type];
      const depth = 1 - plant.zOffset;
      const across = (plant.type === 0 ? 52 : 85) * (0.55 + depth * 0.9) * plant.scaleOffset * scale;
      boxes.push((plant.x + 1) / 2, (18 + depth * 24 - plant.zOffset * 28) * scale, across, across * ratio);
      motion.push(plant.swaySpeed, plant.swayPhase, u, w);
      tall.push(h);
    }
    setPlants(boxes);
    setMotion(motion);
    setTall(tall);
    gl.uniform2f(sizeAt, width, height);
    draw();
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    start();
  });
  seen.observe(canvas);
  document.addEventListener("visibilitychange", start);
  return () => {
    cancelAnimationFrame(frame);
    sizes.disconnect();
    seen.disconnect();
    document.removeEventListener("visibilitychange", start);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}

/**
 * The footer's flower bed, drawn by the GPU in one call. HeroGarden paints
 * the same 1,250 plants one at a time on the page's main thread, which cost
 * about half of every frame down here; it stays as the fallback.
 */
export default function CourtGarden() {
  const { reducedMotion } = useTheme();
  const host = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let live = true;
    let dispose: (() => void) | null = null;
    // A canvas can't get its GL context back once lost, so each mount owns one.
    const canvas = document.createElement("canvas");
    canvas.className = "hero-garden__canvas";
    element.append(canvas);
    Promise.all(
      IMAGES.map(async (src) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.src = src;
        await image.decode();
        return image;
      }),
    )
      .then((images) => {
        if (!live) return;
        dispose = mount(canvas, images, reducedMotion);
        if (!dispose) setFallback(true);
      })
      .catch(() => {
        if (live) setFallback(true);
      });
    return () => {
      live = false;
      dispose?.();
      canvas.remove();
    };
  }, [reducedMotion, fallback]);
  if (fallback) return <HeroGarden placement="court" />;
  return <div ref={host} className="hero-garden hero-garden--court" aria-hidden />;
}
