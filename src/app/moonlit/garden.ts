import { assetUrl } from "@/lib/cdnAssets";
import * as T from "three";
import { createSeededRandom } from "@/components/hero-garden/plants";
import { shape } from "./walker";

type Random = () => number;

// The camera looks down at a slight angle. Bending the path in depth keeps
// the ground level, so the soles can stay planted on the same walking plane.
function pathDepth(x: number, width: number) {
  const u = (2 * x) / width;
  return 1.32 - Math.min(7.6, width * 0.67) * u * u;
}

function slab(x: number, width: number, half: number, random: Random) {
  const points: number[] = [],
    indices: number[] = [];
  const n = 36;
  const phase = random() * Math.PI * 2;
  const depth = 0.91 + random() * 0.43;
  const skew = (random() - 0.5) * 0.13;
  const shift = (random() - 0.5) * 0.38;
  // Rounded but irregular outlines, with a shallow worn lip and broken sides.
  const rings = [
    [0.002, 0.018],
    [0.47, 0.019],
    [0.79, 0.018],
    [0.91, 0.012],
    [0.98, -0.028],
    [1, -0.089],
    [0.94, -0.218],
  ];
  for (const [ring, [scale, y]] of rings.entries()) {
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      const rounded = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.6);
      const rough =
        0.994 +
        0.023 * Math.sin(3 * a + phase) +
        0.019 * Math.sin(7 * a - phase) +
        0.013 * Math.sin(11 * a + phase);
      const dx =
        scale * (half * rounded(Math.cos(a)) * rough + skew * Math.sin(a));
      const z =
        scale *
        depth *
        rounded(Math.sin(a)) *
        (rough + 0.068 * Math.sin(4 * a + phase));
      const chip = ring > 3 ? random() * 0.028 : random() * 0.006;
      points.push(x + dx, y - chip, pathDepth(x + dx, width) + z + shift);
      if (ring > 0) {
        const b = ring * n + i,
          c = ring * n + ((i + 1) % n);
        indices.push(b - n, c, b, b - n, c - n, c);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function sandstone(shader: T.WebGLProgramParametersWithUniforms) {
  shader.vertexShader =
    "varying vec3 stone;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n stone=position;",
    );
  shader.fragmentShader =
    `
 varying vec3 stone;
 float grain(vec2 p){
   vec3 q=fract(vec3(p.xyx)*.1031);
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
 }
 float noise2d(vec2 p){
   vec2 i=floor(p),f=smoothstep(0.,1.,fract(p));
   return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),mix(grain(i+vec2(0,1)),grain(i+vec2(1)),f.x),f.y);
 }
 ` +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
 #include <color_fragment>
 vec2 p=stone.xz+vec2(stone.y*.4,stone.y*2.);
 float n=noise2d(p*4.)*.46+noise2d(p*14.)*.42+noise2d(p*66.)*.45;
 float seam=1.-smoothstep(.0,.045,abs(noise2d(p*3.+n*.22)-.46));
 float side=smoothstep(-.21,.012,stone.y);
 diffuseColor.rgb*= (.21+n*n*1.12)*(1.-.58*seam)*(.18+.82*side)*(.48+.71*noise2d(p*1.67));
 `,
    );
}

// Foreground plants reuse the meadow sprites. Only this narrow border is
// composited over the path; the homepage garden still paints independently.
function verge(
  parent: T.Object3D,
  width: number,
  texture: T.Texture,
  layer: number,
  random: Random,
) {
  const clock = { value: 0 };
  const leaves = layer === 0;
  const count = Math.ceil(width * (leaves ? 7 : 2.9));
  const material = new T.MeshBasicMaterial({
    map: texture,
    alphaTest: 0.39,
    side: T.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = clock;
    shader.vertexShader =
      "uniform float windTime;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
   #include <begin_vertex>
   transformed.x+=.016*sin(windTime*1.45+instanceMatrix[3].x*3.)*uv.y*uv.y;
   `,
      );
  };
  const border = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    material,
    count,
  );
  const dummy = new T.Object3D();
  for (let i = 0; i < count; i++) {
    const x = ((i + random()) / count - 0.5) * (width + 1);
    const edge = Math.min(1, Math.abs((x * 2) / width));
    const large = !leaves && i % 6 === 0;
    const size = (0.64 + random() * 0.82) * Math.min(1, width / 8 + 0.31);
    const h = leaves ? 0.54 * size : (large ? 2.52 : 1.25) * size;
    const z = leaves ? 1.53 : large ? 3.6 : 2.35;
    const top =
      (leaves ? -0.213 : -0.32) +
      0.71 * edge ** 5 +
      0.089 * Math.sin(x * 3) +
      random() * 0.185 -
      (large ? 0.21 : 0);
    // Compensate for the projected depth of each layer.
    dummy.position.set(
      x,
      top + z * 0.15 - h / 2,
      pathDepth(x, width) + z + random() * 0.18,
    );
    dummy.rotation.set(0, 0, (random() - 0.5) * 0.36);
    dummy.scale.set(h * (leaves ? 2.35 : 0.94), h, 1);
    dummy.updateMatrix();
    border.setMatrixAt(i, dummy.matrix);
    border.setColorAt(
      i,
      new T.Color().setScalar((leaves ? 0.54 : 0.81) + random() * 0.17),
    );
  }
  parent.add(border);
  return clock;
}

// These maps belong to the mounted hero, so rebuilding the path after
// resizing does not briefly strip the flowers off the stones.
export const vergeMaps = ["leaves", "flower-1", "flower-2"].map(
  (name) => `/garden/${name}.png`,
);
export function loadVergeTextures(refresh: () => void) {
  const loader = new T.TextureLoader();
  return vergeMaps.map((local) => {
    const url = assetUrl(local);
    const tex = loader.load(url, refresh, undefined, () => {
      if (url === local) return;
      new T.ImageLoader().load(local, (image) => {
        tex.image = image;
        tex.needsUpdate = true;
        refresh();
      });
    });
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  });
}

export function road(scene: T.Object3D, width: number, textures: T.Texture[]) {
  const random = createSeededRandom(753);
  const unit = Math.min(1, width / 9 + 0.31);
  let left = -width / 2 - 0.58 * unit;
  const joints: number[] = [];
  while (left < width / 2) {
    const size = unit * (1.06 + random() * 0.87);
    const rock = shape(
      scene,
      slab(left + size / 2, width, (size - 0.033) / 2, random),
      [0x94765c, 0xa58766, 0x897159, 0xa8825e][Math.floor(random() * 4)],
      0,
      0,
      0,
    );
    rock.material.onBeforeCompile = sandstone;
    left += size;
    joints.push(left);
  }
  const ground = new T.PlaneGeometry(width, 3.7, 96, 1);
  ground.rotateX(-Math.PI / 2);
  const pos = ground.attributes.position;
  for (let i = 0; i < pos.count; i++)
    pos.setZ(i, pos.getZ(i) + pathDepth(pos.getX(i), width));
  const bed = new T.Mesh(
    ground,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 coord; void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 coord; void main(){gl_FragColor=vec4(.065,.075,.014,.89*(1.-smoothstep(.17,.49,abs(coord.y-.5))));}",
    }),
  );
  bed.position.y = -0.047;
  scene.add(bed);
  grass(scene, width, joints, createSeededRandom(312));
  nearFlowers(scene, width, createSeededRandom(86));
  const clocks = textures.map((tex, i) => verge(scene, width, tex, i, random));
  return {
    depth: (x: number) => pathDepth(x, width),
    update(t: number) {
      for (const clock of clocks) clock.value = t;
    },
  };
}

// A few near-camera daisies sit out of focus. Bake the soft petal edges
// once per resize instead of applying a blur pass to the whole hero.
function nearFlowers(parent: T.Object3D, width: number, random: Random) {
  const pixels = Math.min(144, Math.floor(4096 / width));
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * pixels);
  canvas.height = 2 * pixels;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(pixels, pixels);
  const factor = Math.min(1, width / 11);
  for (const [centre, count] of [
    [0.013, 4],
    [0.109, 2],
    [0.312, 2],
    [0.584, 3],
    [0.827, 2],
    [0.986, 4],
  ]) {
    for (let j = 0; j < Math.ceil(count * factor); j++) {
      const x = centre * width + (random() - 0.5) * Math.min(1, width * 0.115);
      const side = Math.abs((2 * x) / width - 1);
      const r =
        (0.21 + random() * 0.32 + side ** 6 * 0.39) * (0.44 + 0.56 * factor);
      const y = 2.24 - 0.29 * random() - 0.52 * side ** 6 * factor;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((random() - 0.5) * 1.6);
      ctx.filter = "blur(" + (0.9 + 3.7 * r) + "px)";
      ctx.strokeStyle = "#495016";
      ctx.lineWidth = 0.042;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-0.12, 0.38, 0, 1.5);
      ctx.stroke();
      ctx.scale(r, r * (0.49 + 0.45 * random()));
      const gold = random() < 0.61;
      const petal = ctx.createLinearGradient(0, 0, 0, -1);
      petal.addColorStop(0, gold ? "#814009" : "#aa7f39");
      petal.addColorStop(0.5, gold ? "#fdb014" : "#efdec3");
      petal.addColorStop(1, gold ? "#ffde55" : "#fff4e4");
      for (let k = 0; k < 11; k++) {
        ctx.rotate((Math.PI * 2) / 11);
        ctx.fillStyle = petal;
        ctx.beginPath();
        ctx.ellipse(
          0,
          -0.54,
          0.17 + random() * 0.092,
          0.41 + random() * 0.12,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.fillStyle = "#d68104";
      ctx.beginPath();
      ctx.arc(0, 0, 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const flowers = new T.Mesh(
    new T.PlaneGeometry(width, 2),
    new T.MeshBasicMaterial({
      map: tex,
      color: 0xfff9ee,
      transparent: true,
      depthWrite: false,
    }),
  );
  flowers.position.set(0, 0.58, 5.5);
  flowers.renderOrder = 3;
  parent.add(flowers);
}

// Tufts grow through the joints and interrupt the front lip of the stones.
function grass(
  parent: T.Object3D,
  width: number,
  joints: number[],
  random: Random,
) {
  const points: number[] = [],
    colors: number[] = [];
  function tuft(x: number, z: number, size: number) {
    for (let i = 0; i < 14; i++) {
      const root = x + (random() - 0.5) * size;
      const bottom = pathDepth(root, width) + z + random() * 0.065;
      const tip = root + (random() - 0.5) * size * 1.6;
      const h = size * (0.25 + random() * 0.75);
      const w = size * 0.08;
      const mid = root * 0.76 + tip * 0.24;
      points.push(
        root - w,
        -0.095,
        bottom,
        root + w,
        -0.095,
        bottom,
        mid + w,
        h * 0.56 - 0.095,
        bottom,
        root - w,
        -0.095,
        bottom,
        mid + w,
        h * 0.56 - 0.095,
        bottom,
        mid - w,
        h * 0.56 - 0.095,
        bottom,
        mid - w,
        h * 0.56 - 0.095,
        bottom,
        mid + w,
        h * 0.56 - 0.095,
        bottom,
        tip,
        h - 0.095,
        bottom,
      );
      const shade = 0.37 + 0.63 * random();
      for (const b of [0.12, 0.12, 0.46, 0.12, 0.46, 0.46, 0.46, 0.46, 1])
        colors.push(0.31 * shade * b, 0.41 * shade * b, 0.027 * b);
    }
  }
  for (const x of joints) {
    tuft(x, 0.52, 0.16 + random() * 0.095);
    tuft(x, -0.54, 0.14 + random() * 0.08);
  }
  for (let i = 0; i < width * 22; i++) {
    const x = width * (random() - 0.5);
    tuft(
      x,
      random() < 0.64 ? 1.05 + random() * 0.33 : -1.16,
      0.09 + random() * 0.21,
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  parent.add(
    new T.Mesh(
      g,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    ),
  );
}
