import {
  Scene, Mesh, InstancedBufferGeometry, Float32BufferAttribute,
  InstancedBufferAttribute, ShaderMaterial, DoubleSide
} from './vendor/three.module.min.js';
import { heightAt } from './world-data.js?v=41';
import { surfaceShader } from './surface.js?v=59';

// Renders ALL real GPS hiking trails (Lagodekhi Protected Areas WGS84 routes)
// as elevated 3D terrain-hugging ribbons directly in WebGL using floorAt(p, base)
// so mountain trails NEVER sink underneath steep ridges, cliffs, snowpack, or trees.
// Also exposes area.trails with exact WGS84 coordinates & cumulative distance for GPS tracking.
// Total cost: 1 GPU-instanced draw call.
function stripMesh() {
  const v = [];
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const a = i / steps, b = (i + 1) / steps;
    v.push(a, -1, 0, b, -1, 0, a, 1, 0, a, 1, 0, b, -1, 0, b, 1, 0);
  }
  return v;
}

export function trails3d(map, area, surface) {
  const scene = new Scene();
  const zoom = { value: 10 };
  const activeId = { value: -1 }; // -1 = none, 0..3 = treks (lake,rocho,meteo,demidov), 4 = ninoskhevi
  const uniforms = { ...surface.uniforms, zoom, activeId };

  const vertexShader = surfaceShader + `
    uniform float zoom;
    uniform float activeId;
    attribute vec4 aSeg;   // x0, y0, x1, y1 (local metres)
    attribute vec4 aMeta;  // z0, z1, distStart, trailId
    varying float vU;
    varying float vV;
    varying float vActive;
    varying float vId;
    void main() {
      vec2 d = aSeg.zw - aSeg.xy;
      float len = max(0.001, length(d));
      vec2 n = vec2(-d.y, d.x) / len;
      bool isSel = abs(aMeta.w - activeId) < 0.25;
      // Scale ribbon width gently with zoom so trails remain razor-clear from z9..z19
      // without turning into giant stripes up close.
      float zScale = pow(2.0, clamp(14.5 - zoom, -2.5, 4.5));
      float halfW = isSel ? clamp(zScale * 1.95, 1.25, 22.0) : clamp(zScale * 0.95, 0.72, 12.0);
      vec2 p = mix(aSeg.xy, aSeg.zw, position.x) + n * (position.y * halfW);
      float base = mix(aMeta.x, aMeta.y, position.x);
      float g = zoom >= 12.0 ? floorAt(p, base) : base;
      // Lift smoothly above DEM, snowpack, and coarse ridge triangles (never buried!)
      float lift = (isSel ? 2.2 : 1.25) + clamp(zScale * 0.55, 0.35, 12.0);
      gl_Position = projectionMatrix * vec4(p, g + lift, 1.0);
      vU = aMeta.z + position.x * len;
      vV = position.y;
      vActive = isSel ? 1.0 : 0.0;
      vId = aMeta.w;
    }
  `;

  const fragmentShader = `
    varying float vU;
    varying float vV;
    varying float vActive;
    varying float vId;
    void main() {
      float edge = abs(vV);
      if (vActive > 0.5) {
        // Active GPS route: crisp high-contrast dashed lime (Ninoskhevi) or violet (legendary)
        float dash = step(0.32, fract(vU / 28.0));
        vec3 core = vId > 3.5 ? vec3(0.863, 0.980, 0.569) : vec3(0.922, 0.741, 1.000);
        vec3 halo = vec3(0.06, 0.09, 0.07);
        vec3 col = mix(core, halo, smoothstep(0.58, 0.76, edge));
        float alpha = (0.35 + 0.65 * dash) * (1.0 - smoothstep(0.88, 1.0, edge));
        if (alpha < 0.05) discard;
        gl_FragColor = vec4(col, alpha);
      } else {
        // Real background hiking trail: warm golden-ochre path with thin dark halo
        // so it pops crisply on BOTH dark green forest and bright white Caucasus snow!
        vec3 core = vec3(0.84, 0.71, 0.45);
        vec3 halo = vec3(0.11, 0.14, 0.12);
        vec3 col = mix(core, halo, smoothstep(0.50, 0.72, edge));
        float alpha = 0.88 * (1.0 - smoothstep(0.84, 1.0, edge));
        if (alpha < 0.05) discard;
        gl_FragColor = vec4(col, alpha);
      }
    }
  `;

  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });

  let mesh = null;
  let built = false;

  function build() {
    if (built || !area.world || !area.local) return;
    built = true;
    const ex = area.exaggeration || 1.9;
    const sampleH = (x, y) => {
      const { left, top, cols, rows } = area.world;
      if (x >= left && y >= top && x < left + cols * 192 - 24 && y < top + rows * 192 - 24) {
        const h = heightAt(area.world, x, y);
        if (Number.isFinite(h)) return h * ex;
      }
      const q = map.queryTerrainElevation(area.coords(x, y));
      return Number.isFinite(q) ? q : 0;
    };

    const routes = [];
    if (area.quests) {
      area.quests.forEach((q, idx) => {
        if (q.trail?.length > 1) routes.push({ id: idx, name: q.id, coords: q.trail });
      });
    }
    if (area.trail?.length > 1) {
      routes.push({ id: 4, name: 'ninoskhevi', coords: area.trail });
    }
    // Expose clean WGS84 trail geometry with cumulative distance for GPS tracking
    area.trails = routes.map(({ id, name, coords }) => {
      let dist = 0;
      const pts = coords.map((ll, i) => {
        const [x, y] = area.local(ll);
        if (i > 0) {
          const [px, py] = area.local(coords[i - 1]);
          dist += Math.hypot(x - px, y - py);
        }
        return [ll[0], ll[1], Math.round(sampleH(x, y) / ex), Math.round(dist)];
      });
      return { id, name, lengthM: Math.round(dist), coords: pts };
    });

    const segs = [];
    const metas = [];
    for (const r of routes) {
      let dist = 0;
      for (let i = 1; i < r.coords.length; i++) {
        const [x0, y0] = area.local(r.coords[i - 1]);
        const [x1, y1] = area.local(r.coords[i]);
        const len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 0.8) continue;
        // Subdivide long spans (>35m) so the ribbon hugs steep mountain ridges tightly
        const n = Math.max(1, Math.ceil(len / 35));
        for (let k = 0; k < n; k++) {
          const f0 = k / n, f1 = (k + 1) / n;
          const ax = x0 + (x1 - x0) * f0, ay = y0 + (y1 - y0) * f0;
          const bx = x0 + (x1 - x0) * f1, by = y0 + (y1 - y0) * f1;
          segs.push(ax, ay, bx, by);
          metas.push(sampleH(ax, ay), sampleH(bx, by), dist + len * f0, r.id);
        }
        dist += len;
      }
    }
    if (!segs.length) return;
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(stripMesh(), 3));
    geo.setAttribute('aSeg', new InstancedBufferAttribute(new Float32Array(segs), 4));
    geo.setAttribute('aMeta', new InstancedBufferAttribute(new Float32Array(metas), 4));
    geo.instanceCount = segs.length / 4;
    mesh = new Mesh(geo, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  return {
    render(renderer, camera) {
      if (!built) build();
      if (!mesh) return;
      zoom.value = map.getZoom();
      activeId.value = area.activeTrailId ?? -1;
      renderer.render(scene, camera);
    },
    dispose() {
      if (mesh) mesh.geometry.dispose();
      material.dispose();
    },
  };
}
