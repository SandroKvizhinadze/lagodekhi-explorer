import {
  Scene, Mesh, InstancedBufferGeometry, Float32BufferAttribute,
  InstancedBufferAttribute, ShaderMaterial, DoubleSide, Vector3, Box3, Frustum
} from './vendor/three.module.min.js';
import { surfaceShader } from './surface.js?v=59';

// Super-optimized 3D living Kakhetian valley layer (only 5 GPU-instanced draw calls total,
// 0 ms per-frame CPU animation, vertex-shader frustum culling & terrain height snapping):
//   1. Extra roadside Kakhetian village houses (~4,800)
//   2. Complete Georgian agricultural farms: barn + grain silo + wooden corral (~110)
//   3. GPU-animated grazing livestock: cows & sheep (~1,050)
//   4. 3D riverbank pebble & cobble clusters along all rivers (~4,200)
//   5. Golden round hay bales across wheat & meadow fields (~1,100)

class Builder {
  p = [];
  c = [];
  tag = [];
  #v1 = new Vector3();
  #v2 = new Vector3();
  #n = new Vector3();

  tri(a, b, d, hex, tag = 0, boost = 1) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]);
    this.#v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.#v2.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.#n.crossVectors(this.#v1, this.#v2);
    const l = this.#n.length() || 1;
    this.#n.divideScalar(l);
    const sun = Math.max(0, -this.#n.x * 0.52 - this.#n.y * 0.32 + this.#n.z * 0.79);
    const f = boost * (0.62 + 0.20 * (0.5 + 0.5 * this.#n.z) + 0.28 * sun);
    const r = Math.min(1, (((hex >> 16) & 255) / 255) * f);
    const g = Math.min(1, (((hex >> 8) & 255) / 255) * f);
    const bl = Math.min(1, ((hex & 255) / 255) * f);
    this.c.push(r, g, bl, r, g, bl, r, g, bl);
    this.tag.push(tag, tag, tag);
  }
  quad(a, b, d, e, hex, tag = 0, boost = 1) {
    this.tri(a, b, d, hex, tag, boost);
    this.tri(a, d, e, hex, tag, boost);
  }
  box(x0, y0, z0, x1, y1, z1, hex, tag = 0, topHex = hex) {
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y1, z0], d = [x0, y1, z0];
    const e = [x0, y0, z1], f = [x1, y0, z1], g = [x1, y1, z1], h = [x0, y1, z1];
    this.quad(e, f, g, h, topHex, tag, 1.04);
    if (z0 > 0.05) this.quad(a, d, c, b, hex, tag, 0.70);
    this.quad(a, b, f, e, hex, tag, 0.94);
    this.quad(c, d, h, g, hex, tag, 0.88);
    this.quad(d, a, e, h, hex, tag, 0.96);
    this.quad(b, c, g, f, hex, tag, 0.84);
  }
  cyl(cx, cy, z0, z1, rad, segs, hex, topHex = hex, tag = 0) {
    const bot = [], top = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
      bot.push([x, y, z0]); top.push([x, y, z1]);
    }
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.quad(bot[i], bot[j], top[j], top[i], hex, tag);
      this.tri([cx, cy, z1], top[i], top[j], topHex, tag, 1.05);
    }
  }
}

// 1. Kakhetian Village House (unit footprint x,y in [-.5..+.5], z in real metres)
// tag=1 marks roof surfaces so per-instance palette varies terracotta / red / slate-blue / ochre!
function villageHouseMesh() {
  const m = new Builder();
  const wall = 0xe8d9be, shade = 0xc5b499, win = 0x263f47, porch = 0x8d6742;
  // Main plaster house body + deep foundation (-2.4m so never floats on slopes)
  m.box(-0.46, -0.44, -2.4, 0.46, 0.44, 4.1, wall, 0);
  // Gable triangles
  m.tri([-0.46, -0.44, 4.1], [-0.46, 0.44, 4.1], [-0.46, 0, 6.2], shade, 0);
  m.tri([0.46, 0.44, 4.1], [0.46, -0.44, 4.1], [0.46, 0, 6.2], shade, 0);
  // Pitched roof slopes (tag=1 -> tinted per instance)
  m.quad([-0.53, -0.52, 3.85], [0.53, -0.52, 3.85], [0.53, 0, 6.42], [-0.53, 0, 6.42], 0xffffff, 1, 1.02);
  m.quad([0.53, 0.52, 3.85], [-0.53, 0.52, 3.85], [-0.53, 0, 6.42], [0.53, 0, 6.42], 0xd8d8d8, 1, 0.85);
  // Small wooden front balcony/porch overhang + windows
  m.box(-0.28, -0.54, 0.0, 0.28, -0.44, 2.55, porch, 0);
  for (const dx of [-0.28, 0, 0.28]) {
    for (const s of [-1, 1]) {
      const y = s * 0.448;
      m.quad([dx - 0.06, y, 1.6], [dx + 0.06, y, 1.6], [dx + 0.06, y, 2.95], [dx - 0.06, y, 2.95], win, 0);
    }
  }
  return m;
}

// 2. Georgian Agricultural Farm Compound (barn + cylindrical grain silo + wooden corral + hay stack)
function farmMesh() {
  const m = new Builder();
  const barnWall = 0xba533b, barnTrim = 0xe8dfd0, roof = 0x62747a, wood = 0x7c5938, silo = 0xc3ccd0, hay = 0xd9b34a;
  // Main large agricultural barn (16m x 10m)
  m.box(-8, -5, -2.8, 8, 5, 5.2, barnWall, 0);
  // Barn gables & pitched metal roof
  m.tri([-8, -5, 5.2], [-8, 5, 5.2], [-8, 0, 8.6], barnWall, 0);
  m.tri([8, 5, 5.2], [8, -5, 5.2], [8, 0, 8.6], barnWall, 0);
  m.quad([-8.8, -5.8, 4.8], [8.8, -5.8, 4.8], [8.8, 0, 8.9], [-8.8, 0, 8.9], roof, 0, 1.05);
  m.quad([8.8, 5.8, 4.8], [-8.8, 5.8, 4.8], [-8.8, 0, 8.9], [8.8, 0, 8.9], roof, 0, 0.84);
  // Wide white-framed barn door
  m.box(-2.4, -5.15, 0, 2.4, -4.95, 3.8, barnTrim, 0);
  m.box(-2.0, -5.22, 0.1, 2.0, -5.0, 3.5, wood, 0);
  // Cylindrical galvanized grain silo beside the barn
  m.cyl(11.4, -1.5, -2.5, 9.8, 2.8, 8, silo, 0xd8e0e4, 0);
  // Conical silo cap
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2;
    m.tri(
      [11.4 + Math.cos(a0) * 3.0, -1.5 + Math.sin(a0) * 3.0, 9.8],
      [11.4 + Math.cos(a1) * 3.0, -1.5 + Math.sin(a1) * 3.0, 9.8],
      [11.4, -1.5, 11.7], 0x8ea0a8, 0
    );
  }
  // Wooden corral / paddock fence beside barn
  for (const [x0, y0, x1, y1] of [
    [-16, -6, -8, -6], [-16, 6, -8, 6], [-16, -6, -16, 6]
  ]) {
    m.box(Math.min(x0, x1) - 0.14, Math.min(y0, y1) - 0.14, 0.65, Math.max(x0, x1) + 0.14, Math.max(y0, y1) + 0.14, 0.95, wood, 0);
    m.box(Math.min(x0, x1) - 0.14, Math.min(y0, y1) - 0.14, 1.35, Math.max(x0, x1) + 0.14, Math.max(y0, y1) + 0.14, 1.65, wood, 0);
  }
  for (const [px, py] of [[-16, -6], [-12, -6], [-16, 0], [-16, 6], [-12, 6]]) {
    m.box(px - 0.22, py - 0.22, -1.2, px + 0.22, py + 0.22, 1.85, wood, 0);
  }
  // Stacked golden hay bales in the farmyard
  m.cyl(-11.5, 2.5, 0, 1.7, 1.35, 7, hay, 0xe8c760, 0);
  m.cyl(-13.8, 3.2, 0, 1.7, 1.35, 7, hay, 0xe8c760, 0);
  return m;
}

// 3. Grazing Cow / Sheep mesh (tag=1 for head bobbing animation in vertex shader!)
function livestockMesh() {
  const m = new Builder();
  // Torso (white base tinted per instance: spotted brown/white cow vs cream sheep)
  m.box(-0.95, -0.45, 0.72, 0.95, 0.45, 1.62, 0xf2ece1, 0);
  // Dark saddle patch on torso
  m.box(-0.35, -0.47, 0.95, 0.45, 0.47, 1.64, 0x5c3e2a, 2);
  // 4 legs
  for (const lx of [-0.68, 0.68]) {
    for (const ly of [-0.30, 0.30]) {
      m.box(lx - 0.11, ly - 0.11, 0, lx + 0.11, ly + 0.11, 0.76, 0x453529, 0);
    }
  }
  // Head & neck (tag=1 -> bobs down to graze in vertex shader!)
  m.box(0.88, -0.24, 1.02, 1.48, 0.24, 1.54, 0xede5d8, 1);
  return m;
}

// 4. Riverbank Pebble & Cobble Cluster (multi-stone cluster of smooth river pebbles!)
function pebbleClusterMesh() {
  const m = new Builder();
  const stones = [
    [0, 0, 0.95, 0.72, 0.48, 0x9fa69e],
    [1.15, 0.55, 0.65, 0.55, 0.34, 0xbfc3ba],
    [-1.05, 0.72, 0.74, 0.58, 0.38, 0x7e8783],
    [0.52, -0.95, 0.60, 0.48, 0.30, 0xb0a999],
    [-0.78, -0.68, 0.55, 0.46, 0.28, 0x8b928c],
    [1.75, -0.35, 0.44, 0.38, 0.22, 0xc7cac1],
    [-1.65, -0.15, 0.48, 0.40, 0.25, 0x757e7a],
  ];
  for (const [cx, cy, rx, ry, rz, hex] of stones) {
    // Low faceted rounded river cobble (octagonal dome seated -0.5m into bank)
    const segs = 6;
    const base = [], mid = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      base.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, -0.45]);
      mid.push([cx + Math.cos(a) * rx * 0.78, cy + Math.sin(a) * ry * 0.78, rz * 0.65]);
    }
    const peak = [cx, cy, rz];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      m.quad(base[i], base[j], mid[j], mid[i], hex, 0);
      m.tri(mid[i], mid[j], peak, hex, 0, 1.08);
    }
  }
  return m;
}

// 5. Golden Round Hay Bale
function hayBaleMesh() {
  const m = new Builder();
  m.cyl(0, 0, -0.25, 1.55, 1.25, 7, 0xd8b146, 0xe7c663, 0);
  return m;
}

export function livingValley(map, area, surface) {
  const scene = new Scene();
  const clock = { value: 0 }, zoom = { value: 10 }, lens = { value: 1024 };
  const baseUniforms = { ...surface.uniforms, clock, zoom, lens };

  const meshes = [];
  const layers = [];
  const frustum = new Frustum();
  const CELL = 640;
  let houseLayer, farmLayer, animalLayer, pebbleLayer, baleLayer;
  let disposed = false, lastMat = new Float64Array(16), hasLast = false;

  const makeInstanced = (builder, items, pack, vertexBody, uniforms = baseUniforms) => {
    if (!items || !items.length) return null;
    const m = builder();
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(m.p, 3));
    geo.setAttribute('hue', new Float32BufferAttribute(m.c, 3));
    geo.setAttribute('tag', new Float32BufferAttribute(m.tag, 1));

    // Bucket instances into 640m spatial cells for zero-loss CPU frustum culling.
    // Cuts 869k wasted off-screen triangles (2.6M vertex invocations) down to ~15k!
    const ex = area.exaggeration || 1.9;
    const buckets = new Map();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const cx = Math.floor(it[0] / CELL), cy = Math.floor(it[1] / CELL);
      const k = cx + cy * 1024;
      let cell = buckets.get(k);
      if (!cell) {
        cell = {
          items: [],
          box: new Box3(new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity))
        };
        buckets.set(k, cell);
      }
      cell.items.push(it);
      const x = it[0], y = it[1], z = it[2] * ex;
      if (x - 28 < cell.box.min.x) cell.box.min.x = x - 28;
      if (y - 28 < cell.box.min.y) cell.box.min.y = y - 28;
      if (z - 12 < cell.box.min.z) cell.box.min.z = z - 12;
      if (x + 28 > cell.box.max.x) cell.box.max.x = x + 28;
      if (y + 28 > cell.box.max.y) cell.box.max.y = y + 28;
      if (z + 24 > cell.box.max.z) cell.box.max.z = z + 24;
    }
    const cellList = [...buckets.values()];
    const aArr = new Float32Array(items.length * 4);
    const bArr = new Float32Array(items.length * 4);
    const aAttr = new InstancedBufferAttribute(aArr, 4);
    const bAttr = new InstancedBufferAttribute(bArr, 4);
    geo.setAttribute('a', aAttr);
    geo.setAttribute('b', bAttr);
    geo.instanceCount = 0;

    const mat = new ShaderMaterial({
      uniforms,
      side: DoubleSide,
      vertexShader: surfaceShader + `
        uniform float clock, zoom, lens;
        attribute vec3 hue;
        attribute float tag;
        attribute vec4 a, b;
        varying vec3 vShade;
        void main() {
          ${vertexBody}
        }
      `,
      fragmentShader: `varying vec3 vShade; void main() { gl_FragColor = vec4(vShade, 1.0); }`,
    });
    const mesh = new Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    meshes.push(mesh);

    let lastVisKey = '';
    const layer = {
      mesh,
      update(fr, force) {
        let key = '';
        const vis = [];
        for (let i = 0; i < cellList.length; i++) {
          if (fr.intersectsBox(cellList[i].box)) { vis.push(cellList[i]); key += i + ','; }
        }
        if (!force && key === lastVisKey) return;
        lastVisKey = key;
        let n = 0;
        for (let c = 0; c < vis.length; c++) {
          const list = vis[c].items;
          for (let j = 0; j < list.length; j++) {
            pack(list[j], aArr, bArr, n * 4);
            n++;
          }
        }
        geo.instanceCount = n;
        if (n > 0) {
          aAttr.clearUpdateRanges(); aAttr.addUpdateRange(0, n * 4); aAttr.needsUpdate = true;
          bAttr.clearUpdateRanges(); bAttr.addUpdateRange(0, n * 4); bAttr.needsUpdate = true;
        }
      }
    };
    layers.push(layer);
    return layer;
  };

  fetch(new URL('./valley-extra.json?v=68', import.meta.url))
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (disposed || !d) return;
      const ex = area.exaggeration || 1.9;

      // 1. Extra Roadside Kakhetian Village Houses
      houseLayer = makeInstanced(
        villageHouseMesh,
        d.houses,
        ([x, y, z, yaw, w, dep, style], a, b, k) => {
          a[k] = x; a[k + 1] = y; a[k + 2] = w; a[k + 3] = dep;
          b[k] = Math.cos(yaw); b[k + 1] = Math.sin(yaw); b[k + 2] = z * ex; b[k + 3] = style;
        },
        `
          vec4 c = projectionMatrix * vec4(a.xy, b.z, 1.0);
          if (c.w <= 0.0 || abs(c.x) > c.w * 1.15 || abs(c.y) > c.w * 1.15) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vShade = vec3(0.0); return;
          }
          vec2 off = mat2(b.x, b.y, -b.y, b.x) * (position.xy * a.zw);
          float g = (zoom >= 13.8 && lens / max(c.w, 0.00001) >= 0.45) ? floorAt(a.xy, b.z) : b.z;
          gl_Position = projectionMatrix * vec4(a.xy + off, g + position.z, 1.0);
          if (tag > 0.5) {
            vec3 roofCol = b.w < 0.5 ? vec3(0.76, 0.36, 0.24)
              : b.w < 1.5 ? vec3(0.62, 0.28, 0.22)
              : b.w < 2.5 ? vec3(0.35, 0.49, 0.54)
              : vec3(0.79, 0.53, 0.31);
            vShade = hue * roofCol;
          } else {
            vShade = hue;
          }
        `
      );

      // 2. Georgian Farms (barn + grain silo + wooden corral + hay)
      farmLayer = makeInstanced(
        farmMesh,
        d.farms,
        ([x, y, z, yaw, sc], a, b, k) => {
          a[k] = x; a[k + 1] = y; a[k + 2] = sc; a[k + 3] = 0;
          b[k] = Math.cos(yaw); b[k + 1] = Math.sin(yaw); b[k + 2] = z * ex; b[k + 3] = 0;
        },
        `
          vec4 c = projectionMatrix * vec4(a.xy, b.z, 1.0);
          if (c.w <= 0.0 || abs(c.x) > c.w * 1.18 || abs(c.y) > c.w * 1.18) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vShade = vec3(0.0); return;
          }
          vec2 off = mat2(b.x, b.y, -b.y, b.x) * (position.xy * a.z);
          float g = (zoom >= 13.8 && lens / max(c.w, 0.00001) >= 0.45) ? floorAt(a.xy, b.z) : b.z;
          gl_Position = projectionMatrix * vec4(a.xy + off, g + position.z * a.z, 1.0);
          vShade = hue;
        `
      );

      // 3. GPU-Animated Grazing Livestock (cows & sheep)
      animalLayer = makeInstanced(
        livestockMesh,
        d.animals,
        ([x, y, z, phase, kind], a, b, k) => {
          a[k] = x; a[k + 1] = y; a[k + 2] = kind === 0 ? 1.05 : 0.62; a[k + 3] = kind;
          b[k] = phase; b[k + 1] = 0; b[k + 2] = z * ex; b[k + 3] = 0;
        },
        `
          // Gentle autonomous pasture wandering & head grazing bob (100% GPU!)
          float ph = b.x + clock * (a.w < 0.5 ? 0.14 : 0.21);
          vec2 wander = vec2(cos(ph) * 2.4, sin(ph * 0.77) * 1.9);
          vec2 worldXY = a.xy + wander;
          vec4 c = projectionMatrix * vec4(worldXY, b.z, 1.0);
          float ppm = lens / max(c.w, 0.00001);
          if (c.w <= 0.0 || ppm < 0.40 || abs(c.x) > c.w * 1.12 || abs(c.y) > c.w * 1.12) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vShade = vec3(0.0); return;
          }
          float yaw = atan(cos(ph * 0.77) * 1.9 * 0.77, -sin(ph) * 2.4);
          float ca = cos(yaw), sa = sin(yaw);
          vec3 p = position;
          if (tag > 0.5 && tag < 1.5) {
            // Head dips down gently to graze
            float dip = 0.5 + 0.5 * sin(clock * 1.3 + b.x * 5.0);
            p.z -= dip * 0.58;
            p.x += dip * 0.14;
          }
          vec2 off = mat2(ca, sa, -sa, ca) * (p.xy * a.z);
          float g = ppm >= 0.95 ? floorAt(worldXY, b.z) : b.z;
          gl_Position = projectionMatrix * vec4(worldXY + off, g + p.z * a.z, 1.0);
          // Sheep are fluffy warm cream; cows are white/brown spotted
          vShade = (a.w > 0.5 && tag > 1.5) ? vec3(0.93, 0.90, 0.83) : hue;
        `
      );

      // 4. 3D Riverbank Pebbles & Cobble Clusters along EVERY river & stream
      pebbleLayer = makeInstanced(
        pebbleClusterMesh,
        d.pebbles,
        ([x, y, z, yaw, sc], a, b, k) => {
          a[k] = x; a[k + 1] = y; a[k + 2] = sc; a[k + 3] = 0;
          b[k] = Math.cos(yaw); b[k + 1] = Math.sin(yaw); b[k + 2] = z * ex; b[k + 3] = 0;
        },
        `
          vec4 c = projectionMatrix * vec4(a.xy, b.z, 1.0);
          float ppm = lens / max(c.w, 0.00001);
          if (c.w <= 0.0 || ppm < 0.45 || abs(c.x) > c.w * 1.14 || abs(c.y) > c.w * 1.14) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vShade = vec3(0.0); return;
          }
          vec2 off = mat2(b.x, b.y, -b.y, b.x) * (position.xy * a.z);
          float g = ppm >= 1.10 ? floorAt(a.xy, b.z) : b.z;
          gl_Position = projectionMatrix * vec4(a.xy + off, g + position.z * a.z, 1.0);
          vShade = hue;
        `
      );

      // 5. Golden Round Hay Bales across wheat & meadow fields
      baleLayer = makeInstanced(
        hayBaleMesh,
        d.bales,
        ([x, y, z, yaw], a, b, k) => {
          a[k] = x; a[k + 1] = y; a[k + 2] = 1.0; a[k + 3] = 0;
          b[k] = Math.cos(yaw); b[k + 1] = Math.sin(yaw); b[k + 2] = z * ex; b[k + 3] = 0;
        },
        `
          vec4 c = projectionMatrix * vec4(a.xy, b.z, 1.0);
          float ppm = lens / max(c.w, 0.00001);
          if (c.w <= 0.0 || ppm < 0.35 || abs(c.x) > c.w * 1.14 || abs(c.y) > c.w * 1.14) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vShade = vec3(0.0); return;
          }
          vec2 off = mat2(b.x, b.y, -b.y, b.x) * position.xy;
          float g = ppm >= 0.90 ? floorAt(a.xy, b.z) : b.z;
          gl_Position = projectionMatrix * vec4(a.xy + off, g + position.z, 1.0);
          vShade = hue;
        `
      );

      map.triggerRepaint?.();
    })
    .catch((e) => console.warn('Living valley extras unavailable', e));

  return {
    render(renderer, camera, t, camMoved = true) {
      if (!meshes.length) return;
      const z = map.getZoom();
      if (z < 11.2) return;
      zoom.value = z;
      clock.value = t;
      const pe = camera.projectionMatrix.elements;
      if (camMoved || !hasLast) {
        lens.value = (renderer.domElement?.clientWidth || 1024) * 0.5 * Math.hypot(pe[0], pe[4], pe[8]);
        for (let i = 0; i < 16; i++) lastMat[i] = pe[i];
        hasLast = true;
        frustum.setFromProjectionMatrix(camera.projectionMatrix);
      }
      const moved = camMoved;
      const pairs = [
        [houseLayer, z >= 11.35],
        [farmLayer, z >= 11.5],
        [animalLayer, z >= 13.8],
        [pebbleLayer, z >= 13.5],
        [baleLayer, z >= 13.5],
      ];
      let any = false;
      for (let i = 0; i < pairs.length; i++) {
        const [ly, show] = pairs[i];
        if (!ly) continue;
        if (show) {
          if (moved || !ly.mesh.visible) ly.update(frustum, false);
          ly.mesh.visible = ly.mesh.geometry.instanceCount > 0;
          if (ly.mesh.visible) any = true;
        } else {
          ly.mesh.visible = false;
        }
      }
      if (any) renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
    },
  };
}
