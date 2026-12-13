import * as T from "three";
import { useRef, useEffect, useState } from "react";
import HeroGarden from "@/components/hero-garden/HeroGarden";
import {
  spawnSprites,
  densityForWidth,
  WIND_STRENGTH,
  type Sprite,
} from "@/components/hero-garden/plants";
import { projectPlants } from "@/components/hero-garden/projection";
import { vergeMaps } from "./garden";
import { assetUrl } from "@/lib/cdnAssets";

// One quad per plant in the original back-to-front order. Select the
// texture per instance so grouping by species cannot change occlusion.
function bedGeometry(
  sprites: Sprite[],
  width: number,
  height: number,
  images: HTMLImageElement[],
) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const box: number[] = [],
    motion: number[] = [],
    species: number[] = [];
  projectPlants(
    width,
    height,
    sprites,
    0,
    (plant, x, y, size, depth, scale) => {
      const id = plant.type === 1 ? 0 : 1 + (plant.imgIndex % 2);
      const w = images[id].width * size * 0.05,
        h = images[id].height * size * 0.05;
      const wind = WIND_STRENGTH * depth * 0.2 * scale;
      const tilt = Math.abs(plant.rotation) + (0.01 * WIND_STRENGTH) / 50;
      const reach = w / 2 + h * tilt + wind + 2;
      if (
        x + reach < 0 ||
        x - reach > width ||
        y - h - (w * tilt) / 2 > height + 2
      )
        return;
      box.push(x, y, w, h);
      motion.push(plant.rotation, plant.swaySpeed, plant.swayPhase, wind);
      species.push(id);
    },
  );
  geometry.instanceCount = species.length;
  geometry.setAttribute(
    "box",
    new T.InstancedBufferAttribute(new Float32Array(box), 4),
  );
  geometry.setAttribute(
    "motion",
    new T.InstancedBufferAttribute(new Float32Array(motion), 4),
  );
  geometry.setAttribute(
    "species",
    new T.InstancedBufferAttribute(new Float32Array(species), 1),
  );
  return geometry;
}
function mount(
  canvas: HTMLCanvasElement,
  images: HTMLImageElement[],
  renderer: T.WebGLRenderer,
) {
  const scene = new T.Scene(),
    camera = new T.Camera();
  // Stack unscaled source pixels in one atlas. Keep a transparent gutter
  // between neighbouring images so linear filtering cannot cross rows.
  const atlas = document.createElement("canvas");
  atlas.width = Math.max(...images.map((img) => img.width)) + 2;
  atlas.height = images.reduce((h, img) => h + img.height + 2, 0);
  const ctx = atlas.getContext("2d")!;
  let row = 1;
  const regions = images.map((img) => {
    ctx.drawImage(img, 1, row);
    const region = new T.Vector4(
      1 / atlas.width,
      1 - (row + img.height) / atlas.height,
      img.width / atlas.width,
      img.height / atlas.height,
    );
    row += img.height + 2;
    return region;
  });
  const texture = new T.CanvasTexture(atlas);
  texture.premultiplyAlpha = true;
  texture.minFilter = T.LinearFilter;
  texture.generateMipmaps = false;
  const uniforms = {
    clock: { value: 0 },
    sizePx: { value: new T.Vector2() },
    bend: { value: (0.01 * WIND_STRENGTH) / 50 },
    atlas: { value: texture },
    regions: { value: regions },
  };
  const material = new T.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    uniforms,
    vertexShader: `
 attribute vec4 box,motion;
 attribute float species;
 varying vec2 coord;
 uniform vec4 regions[3];
 uniform vec2 sizePx;
 uniform float clock,bend;
 void main(){
   vec4 region=regions[int(species)];
   coord=region.xy+position.xy*region.zw;
   float sway=sin(clock*motion.y+motion.z);
   float angle=motion.x+sway*bend;
   float c=cos(angle),s=sin(angle);
   vec2 corner=vec2(position.x-.5,-position.y)*box.zw;
   vec2 pixel=box.xy+vec2(sway*motion.w,0.)+mat2(c,s,-s,c)*corner;
   gl_Position=vec4(pixel/sizePx*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
 }`,
    fragmentShader: `
 varying vec2 coord;
 uniform sampler2D atlas;
 void main(){
   gl_FragColor=texture2D(atlas,coord);
 }`,
  });
  const mesh = new T.Mesh(new T.InstancedBufferGeometry(), material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let disposed = false,
    preparing = true,
    frame = 0,
    sprites: Sprite[] | undefined;
  function draw() {
    if (disposed || preparing || document.hidden || !sprites) return;
    const paused = canvas.dataset.paused === "true";
    if (!paused) uniforms.clock.value += 0.052;
    renderer.render(scene, camera);
    if (!paused) frame = requestAnimationFrame(draw);
  }
  function start() {
    cancelAnimationFrame(frame);
    draw();
  }
  function resize() {
    const w = canvas.offsetWidth,
      h = canvas.offsetHeight,
      dpr = Math.min(devicePixelRatio || 1, 2);
    if (w < 2 || h < 2) return;
    sprites ??= spawnSprites(densityForWidth(w));
    if (
      canvas.width !== Math.floor(w * dpr) ||
      canvas.height !== Math.floor(h * dpr)
    )
      renderer.setDrawingBufferSize(w, h, dpr);
    uniforms.sizePx.value.set(canvas.width / dpr, canvas.height / dpr);
    mesh.geometry.dispose();
    mesh.geometry = bedGeometry(sprites, w, h, images);
    if (!preparing) start();
    else {
      const current = mesh.geometry;
      const ready = () => {
        if (disposed || mesh.geometry !== current) return;
        preparing = false;
        start();
      };
      renderer.compileAsync(scene, camera).then(ready, ready);
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const pause = new MutationObserver(start);
  pause.observe(canvas, { attributes: true, attributeFilter: ["data-paused"] });
  document.addEventListener("visibilitychange", start);
  return () => {
    disposed = true;
    observer.disconnect();
    pause.disconnect();
    document.removeEventListener("visibilitychange", start);
    cancelAnimationFrame(frame);
    texture.dispose();
    mesh.geometry.dispose();
    material.dispose();
  };
}
export default function Meadow({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    let live = true,
      dispose: (() => void) | undefined;
    let renderer: T.WebGLRenderer | undefined;
    // Create both GL contexts before either one queues shader compilation.
    Promise.resolve()
      .then(() => {
        if (!live || !ref.current) return;
        renderer = new T.WebGLRenderer({ canvas: ref.current, alpha: true });
        // Resizing a WebGL buffer can synchronously wait on outstanding GPU
        // work. Allocate it before the main scene starts compiling shaders.
        renderer.setDrawingBufferSize(
          ref.current.offsetWidth,
          ref.current.offsetHeight,
          Math.min(devicePixelRatio || 1, 2),
        );
        renderer.debug.checkShaderErrors =
          process.env.NODE_ENV !== "production";
        return Promise.all(
          vergeMaps.map(async (path) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.src = assetUrl(path);
            await img.decode();
            return img;
          }),
        );
      })
      .then((images) => {
        if (live && ref.current && renderer && images)
          dispose = mount(ref.current, images, renderer);
      })
      .catch(() => {
        if (live) {
          renderer?.dispose();
          renderer = undefined;
          setFallback(true);
        }
      });
    return () => {
      live = false;
      dispose?.();
      renderer?.dispose();
    };
  }, []);
  return fallback ? (
    <HeroGarden paused={paused} />
  ) : (
    <div className="hero-garden hero-garden--hero" aria-hidden>
      <canvas data-paused={paused} ref={ref} className="hero-garden__canvas" />
    </div>
  );
}
