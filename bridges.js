import {
  Scene, Mesh, InstancedBufferGeometry, Float32BufferAttribute,
  InstancedBufferAttribute, ShaderMaterial, DoubleSide, Color, Vector3
} from './vendor/three.module.min.js';
import { surfaceShader } from './surface.js?v=59';

// Handcrafted low-poly 3D bridges placed at every real road x river crossing in Lagodekhi:
//   0: Steel Truss Highway Bridge (trunk / major secondary)
//   1: Classic Georgian Stone Arch Bridge (historic town / village / river crossings)
//   2: Modern Concrete Girder Village Bridge (minor / secondary / tertiary)
//   3: Timber Forestry & Rural Track Bridge (track)
//   4: Alpine Cable Suspension Footbridge (hiking paths)
// One GPU-instanced draw call per bridge type (5 draws total for all 255 bridges).

class MeshBuilder {
  p = [];
  c = [];
  #v1 = new Vector3();
  #v2 = new Vector3();
  #n = new Vector3();
  #col = new Color();

  tri(a, b, d, hex, boost = 1) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], d[0], d[1], d[2]);
    this.#v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    this.#v2.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.#n.crossVectors(this.#v1, this.#v2);
    const len = this.#n.length() || 1;
    this.#n.divideScalar(len);
    // Warm WNW directional sunlight + cool ambient fill matching Lagodekhi terrain
    const sun = Math.max(0, -this.#n.x * 0.55 - this.#n.y * 0.32 + this.#n.z * 0.77);
    const up = 0.5 + 0.5 * this.#n.z;
    const f = boost * (0.64 + 0.22 * up + 0.28 * sun);
    // Keep colors in sRGB space (matching ShaderMaterial output & countryside.js)
    const r = Math.min(1, (((hex >> 16) & 255) / 255) * f);
    const g = Math.min(1, (((hex >> 8) & 255) / 255) * f);
    const bl = Math.min(1, ((hex & 255) / 255) * f);
    this.c.push(r, g, bl, r, g, bl, r, g, bl);
  }

  quad(a, b, d, e, hex, boost = 1) {
    this.tri(a, b, d, hex, boost);
    this.tri(a, d, e, hex, boost);
  }

  // Axis-aligned box in bridge coordinates (x: span [-.5..+.5], y: width [-.5..+.5], z: real metres)
  box(x0, y0, z0, x1, y1, z1, hex, topHex = hex) {
    const a = [x0, y0, z0], b = [x1, y0, z0], c = [x1, y1, z0], d = [x0, y1, z0];
    const e = [x0, y0, z1], f = [x1, y0, z1], g = [x1, y1, z1], h = [x0, y1, z1];
    this.quad(e, f, g, h, topHex, 1.04); // top
    this.quad(a, d, c, b, hex, 0.72);    // bottom
    this.quad(a, b, f, e, hex, 0.94);    // -y side
    this.quad(c, d, h, g, hex, 0.90);    // +y side
    this.quad(d, a, e, h, hex, 0.98);    // -x side
    this.quad(b, c, g, f, hex, 0.86);    // +x side
  }

  // Slanted structural beam / cable between two 3D points with cross-section (hx, hy, hz)
  strut(p0, p1, halfW, halfH, hex) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const L = Math.hypot(dx, dy, dz) || 1;
    // Perpendicular vectors in bridge space
    let px = -dy, py = dx, pz = 0;
    const pl = Math.hypot(px, py);
    if (pl > 0.001) { px = (px / pl) * halfW; py = (py / pl) * halfW; }
    else { px = 0; py = halfW; }
    // Vertical-ish normal perpendicular to both beam and side
    const qx = 0, qy = 0, qz = halfH;
    const ring = (p) => [
      [p[0] - px - qx, p[1] - py - qy, p[2] - qz],
      [p[0] + px - qx, p[1] + py - qy, p[2] - qz],
      [p[0] + px + qx, p[1] + py + qy, p[2] + qz],
      [p[0] - px + qx, p[1] - py + qy, p[2] + qz],
    ];
    const r0 = ring(p0), r1 = ring(p1);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(r0[i], r1[i], r1[j], r0[j], hex);
    }
  }

  // Sloped roadway ramp connecting terrain at xGround (z=-0.25) smoothly up to deck at xDeck (z=zDeck)
  ramp(xGround, xDeck, yHalf, zDeck, deckHex, wallHex) {
    const z0 = -0.25, zBot = -4.0;
    const xMin = Math.min(xGround, xDeck), xMax = Math.max(xGround, xDeck);
    const zL = xGround < xDeck ? z0 : zDeck, zR = xGround < xDeck ? zDeck : z0;
    this.quad([xMin, -yHalf, zL], [xMax, -yHalf, zR], [xMax, yHalf, zR], [xMin, yHalf, zL], deckHex, 1.02);
    this.quad([xMin, -yHalf, zBot], [xMax, -yHalf, zBot], [xMax, -yHalf, zR], [xMin, -yHalf, zL], wallHex, 0.92);
    this.quad([xMax, yHalf, zBot], [xMin, yHalf, zBot], [xMin, yHalf, zL], [xMax, yHalf, zR], wallHex, 0.88);
  }
}

// Type 0: Steel Truss Highway Bridge (trunk / major highway river crossings)
function steelTrussBridge() {
  const m = new MeshBuilder();
  const steel = 0x4c717a, steelHi = 0x678e97, concrete = 0x9ca4a0, asphalt = 0x363e42, stripe = 0xdce6e2;
  // Deep abutments & river piers seated solidly into riverbed
  m.box(-0.50, -0.52, -7.5, -0.43, 0.52, 2.25, concrete);
  m.box(0.43, -0.52, -7.5, 0.50, 0.52, 2.25, concrete);
  m.box(-0.20, -0.46, -7.5, -0.16, 0.46, 1.85, concrete);
  m.box(0.16, -0.46, -7.5, 0.20, 0.46, 1.85, concrete);
  // Concrete deck slab + asphalt roadway + side curbs + dashed centerline
  m.box(-0.48, -0.50, 1.65, 0.48, 0.50, 2.22, concrete);
  m.box(-0.49, -0.37, 2.22, 0.49, 0.37, 2.34, asphalt);
  m.box(-0.49, -0.49, 2.22, 0.49, -0.39, 2.52, concrete);
  m.box(-0.49, 0.39, 2.22, 0.49, 0.49, 2.52, concrete);
  for (let i = 0; i < 5; i++) {
    const x0 = -0.40 + i * 0.175;
    m.box(x0, -0.022, 2.34, x0 + 0.095, 0.022, 2.39, stripe);
  }
  // Warren steel truss girders along both sides (y = +/-0.45)
  const bays = 6, xStart = -0.45, xEnd = 0.45, dx = (xEnd - xStart) / bays;
  const zLow = 2.35, zTop = 6.35;
  for (const s of [-1, 1]) {
    const y = s * 0.45;
    // Lower & upper chords
    m.box(xStart, y - 0.028, zLow - 0.15, xEnd, y + 0.028, zLow + 0.18, steel);
    m.box(xStart + dx * 0.5, y - 0.032, zTop - 0.20, xEnd - dx * 0.5, y + 0.032, zTop + 0.22, steelHi);
    for (let i = 0; i < bays; i++) {
      const xa = xStart + i * dx, xm = xa + dx * 0.5, xb = xa + dx;
      m.strut([xa, y, zLow], [xm, y, zTop], 0.026, 0.17, steel);
      m.strut([xm, y, zTop], [xb, y, zLow], 0.026, 0.17, steel);
      if (i > 0) m.box(xa - 0.008, y - 0.024, zLow, xa + 0.008, y + 0.024, zTop - 0.05, steel);
    }
  }
  // Overhead steel cross-bracing portals connecting left & right upper chords
  for (let i = 0; i < bays; i++) {
    const xm = xStart + (i + 0.5) * dx;
    m.box(xm - 0.012, -0.45, zTop - 0.18, xm + 0.012, 0.45, zTop + 0.18, steelHi);
    if (i < bays - 1) {
      const xn = xm + dx;
      m.strut([xm, -0.44, zTop], [xn, 0.44, zTop], 0.015, 0.10, steel);
      m.strut([xm, 0.44, zTop], [xn, -0.44, zTop], 0.015, 0.10, steel);
    }
  }
  // Sloped approach ramps at both ends for seamless car/pedestrian entry
  m.ramp(-0.58, -0.48, 0.44, 2.34, asphalt, concrete);
  m.ramp(0.58, 0.48, 0.44, 2.34, asphalt, concrete);
  return m;
}

// Type 1: Classic Georgian Stone Arch Bridge (warm Kakhetian masonry)
function stoneArchBridge() {
  const m = new MeshBuilder();
  const stone = 0x998e7c, stoneDark = 0x7c7263, capstone = 0xb5ab98, cobble = 0x5c5b55;
  const segs = 10;
  // Build curved spandrel wall & arched deck across 10 segments
  for (let i = 0; i < segs; i++) {
    const x0 = -0.5 + i / segs, x1 = -0.5 + (i + 1) / segs;
    const xm = (x0 + x1) * 0.5;
    // Gentle humpback roadway profile
    const deck = (x) => 1.55 + 1.45 * Math.cos(x * Math.PI);
    // Semicircular open arch underside for the rushing water (-0.36..+0.36)
    const arch = (x) => {
      const u = x / 0.36;
      if (Math.abs(u) >= 0.99) return -7.0;
      return -0.35 + 2.55 * Math.sqrt(Math.max(0, 1 - u * u));
    };
    const zTop0 = deck(x0), zTop1 = deck(x1);
    const zBot0 = Math.min(zTop0 - 0.65, arch(x0)), zBot1 = Math.min(zTop1 - 0.65, arch(x1));
    const yW = 0.48;

    // Roadway surface (cobblestone/asphalt)
    m.quad([x0, -yW, zTop0], [x1, -yW, zTop1], [x1, yW, zTop1], [x0, yW, zTop0], cobble);
    // Arch vault soffit underneath
    m.quad([x0, yW, zBot0], [x1, yW, zBot1], [x1, -yW, zBot1], [x0, -yW, zBot0], stoneDark, 0.72);
    // Front & back stone spandrel faces
    const tint = (i % 2) ? stone : stoneDark;
    m.quad([x0, -yW, zBot0], [x1, -yW, zBot1], [x1, -yW, zTop1], [x0, -yW, zTop0], tint);
    m.quad([x1, yW, zBot1], [x0, yW, zBot0], [x0, yW, zTop0], [x1, yW, zTop1], tint);

    // Highlighted stone arch ring (voussoirs) along arch curve
    if (Math.abs(xm) < 0.36) {
      for (const s of [-1, 1]) {
        const yOut = s * (yW + 0.025);
        m.quad(
          [x0, yOut, zBot0], [x1, yOut, zBot1],
          [x1, yOut, zBot1 + 0.38], [x0, yOut, zBot0 + 0.38],
          capstone, 1.05
        );
      }
    }

    // Thick stone parapet walls + limestone capstones on both sides
    for (const s of [-1, 1]) {
      const yA = s * 0.40, yB = s * 0.50;
      const yMin = Math.min(yA, yB), yMax = Math.max(yA, yB);
      const p0 = zTop0 + 1.02, p1 = zTop1 + 1.02;
      m.quad([x0, yMin, zTop0], [x1, yMin, zTop1], [x1, yMin, p1], [x0, yMin, p0], stone);
      m.quad([x1, yMax, zTop1], [x0, yMax, zTop0], [x0, yMax, p0], [x1, yMax, p1], stone);
      m.quad([x0, yMin, p0], [x1, yMin, p1], [x1, yMax, p1], [x0, yMax, p0], capstone, 1.06);
    }
  }
  // End stone buttress piers anchored deep into banks + sloped stone ramps
  m.box(-0.52, -0.54, -7.2, -0.37, 0.54, 1.55, stoneDark, stone);
  m.box(0.37, -0.54, -7.2, 0.52, 0.54, 1.55, stoneDark, stone);
  m.ramp(-0.59, -0.50, 0.46, 1.55, cobble, stoneDark);
  m.ramp(0.59, 0.50, 0.46, 1.55, cobble, stoneDark);
  return m;
}

// Type 2: Modern Concrete Girder Village Bridge (clean concrete + steel guardrails)
function concreteVillageBridge() {
  const m = new MeshBuilder();
  const concrete = 0xb5bbb5, concreteDark = 0x8f9691, asphalt = 0x3d4448, rail = 0x7e9196;
  // Abutments & central pier
  m.box(-0.50, -0.50, -7.0, -0.40, 0.50, 1.95, concreteDark);
  m.box(0.40, -0.50, -7.0, 0.50, 0.50, 1.95, concreteDark);
  m.box(-0.04, -0.42, -7.0, 0.04, 0.42, 1.50, concreteDark);
  // Twin concrete underside girder beams + deck slab + asphalt
  m.box(-0.46, -0.36, 1.25, 0.46, -0.22, 1.75, concreteDark);
  m.box(-0.46, 0.22, 1.25, 0.46, 0.36, 1.75, concreteDark);
  m.box(-0.49, -0.50, 1.75, 0.49, 0.50, 2.15, concrete);
  m.box(-0.50, -0.39, 2.15, 0.50, 0.39, 2.25, asphalt);
  // Concrete curbs & double galvanized steel guardrails
  for (const s of [-1, 1]) {
    const yC = s * 0.445;
    m.box(-0.49, yC - 0.055, 2.15, 0.49, yC + 0.055, 2.42, concrete);
    m.box(-0.48, yC - 0.02, 2.82, 0.48, yC + 0.02, 2.98, rail);
    m.box(-0.48, yC - 0.02, 3.22, 0.48, yC + 0.02, 3.38, rail);
    for (let i = 0; i <= 6; i++) {
      const x = -0.46 + i * (0.92 / 6);
      m.box(x - 0.012, yC - 0.025, 2.40, x + 0.012, yC + 0.025, 3.42, concreteDark);
    }
  }
  m.ramp(-0.58, -0.49, 0.44, 2.25, asphalt, concreteDark);
  m.ramp(0.58, 0.49, 0.44, 2.25, asphalt, concreteDark);
  return m;
}

// Type 3: Timber Rural & Forestry Track Bridge (oak planks + king-post wood rails)
function timberTrackBridge() {
  const m = new MeshBuilder();
  const timber = 0x8a613c, plankLight = 0x9e744b, logDark = 0x5c3f26, stone = 0x7c766c;
  // Riverbank stone gabion abutments
  m.box(-0.51, -0.54, -6.8, -0.40, 0.54, 1.55, stone);
  m.box(0.40, -0.54, -6.8, 0.51, 0.54, 1.55, stone);
  // Heavy longitudinal timber log stringers underneath
  for (const y of [-0.34, 0, 0.34]) {
    m.box(-0.46, y - 0.06, 1.15, 0.46, y + 0.06, 1.65, logDark);
  }
  // Wooden cross-planks with alternating warm weathered hues
  const planks = 12;
  for (let i = 0; i < planks; i++) {
    const x0 = -0.48 + (i / planks) * 0.96;
    const x1 = x0 + (0.96 / planks) * 0.88;
    m.box(x0, -0.48, 1.65, x1, 0.48, 1.88, i % 2 ? timber : plankLight);
  }
  // Timber king-post / diagonal-brace side railings
  for (const s of [-1, 1]) {
    const y = s * 0.46;
    m.box(-0.47, y - 0.032, 2.95, 0.47, y + 0.032, 3.16, plankLight);
    m.box(-0.47, y - 0.024, 2.38, 0.47, y + 0.024, 2.54, timber);
    for (let i = 0; i <= 4; i++) {
      const x = -0.45 + i * 0.225;
      m.box(x - 0.018, y - 0.035, 1.85, x + 0.018, y + 0.035, 3.24, logDark);
    }
    // Diagonal timber king-post braces
    m.strut([-0.45, y, 1.90], [-0.225, y, 3.05], 0.024, 0.12, timber);
    m.strut([0.45, y, 1.90], [0.225, y, 3.05], 0.024, 0.12, timber);
    m.strut([-0.225, y, 3.05], [0, y, 1.95], 0.022, 0.11, timber);
    m.strut([0.225, y, 3.05], [0, y, 1.95], 0.022, 0.11, timber);
  }
  m.ramp(-0.58, -0.48, 0.46, 1.88, timber, stone);
  m.ramp(0.58, 0.48, 0.46, 1.88, timber, stone);
  return m;
}

// Type 4: Alpine Cable Suspension Footbridge (Lagodekhi Reserve hiking trails)
function suspensionFootbridge() {
  const m = new MeshBuilder();
  const wood = 0xa67a4b, woodDark = 0x6b4b2e, tower = 0x566468, cable = 0xd2dde0, stone = 0x7d7a72;
  // Stone cable anchorages on both riverbanks
  m.box(-0.52, -0.58, -6.5, -0.37, 0.58, 1.35, stone);
  m.box(0.37, -0.58, -6.5, 0.52, 0.58, 1.35, stone);
  // Twin portal towers at x = +/-0.39
  for (const sx of [-1, 1]) {
    const xt = sx * 0.39;
    m.box(xt - 0.022, -0.52, 1.30, xt + 0.022, -0.40, 6.25, tower);
    m.box(xt - 0.022, 0.40, 1.30, xt + 0.022, 0.52, 6.25, tower);
    m.box(xt - 0.025, -0.54, 5.95, xt + 0.025, 0.54, 6.32, woodDark);
    m.box(xt - 0.018, -0.46, 4.95, xt + 0.018, 0.46, 5.20, tower);
  }
  // Slightly arched narrow slatted wooden plank walkway
  const slats = 14;
  const deckZ = (x) => 1.35 + 0.55 * Math.cos(x * Math.PI);
  for (let i = 0; i < slats; i++) {
    const x0 = -0.49 + (i / slats) * 0.98;
    const x1 = x0 + (0.98 / slats) * 0.80;
    const z = deckZ((x0 + x1) * 0.5);
    m.box(x0, -0.42, z, x1, 0.42, z + 0.16, i % 2 ? wood : woodDark);
  }
  // Side wooden deck stringers
  for (const sy of [-1, 1]) {
    const y = sy * 0.40;
    for (let i = 0; i < 6; i++) {
      const x0 = -0.48 + (i / 6) * 0.96, x1 = -0.48 + ((i + 1) / 6) * 0.96;
      m.strut([x0, y, deckZ(x0) + 0.05], [x1, y, deckZ(x1) + 0.05], 0.035, 0.09, woodDark);
    }
  }
  // Catenary main steel suspension cables + vertical suspender wires + handrail cable
  const catZ = (x) => {
    const u = Math.min(1, Math.abs(x) / 0.39);
    return 2.65 + 3.45 * u * u;
  };
  for (const sy of [-1, 1]) {
    const y = sy * 0.46;
    // Backstay cables from towers to bank anchors
    m.strut([-0.50, y, 1.35], [-0.39, y, 6.10], 0.022, 0.08, cable);
    m.strut([0.39, y, 6.10], [0.50, y, 1.35], 0.022, 0.08, cable);
    // Main parabolic suspension span between towers
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const x0 = -0.39 + (i / segs) * 0.78;
      const x1 = -0.39 + ((i + 1) / segs) * 0.78;
      m.strut([x0, y, catZ(x0)], [x1, y, catZ(x1)], 0.022, 0.08, cable);
      // Handrail cable ~1.1m above deck
      m.strut([x0, y, deckZ(x0) + 1.15], [x1, y, deckZ(x1) + 1.15], 0.014, 0.05, wood);
      // Vertical steel suspender wire from main cable down to deck
      if (i > 0) {
        m.box(x0 - 0.006, y - 0.014, deckZ(x0) + 0.12, x0 + 0.006, y + 0.014, catZ(x0), cable);
      }
    }
  }
  m.ramp(-0.58, -0.48, 0.42, 1.51, wood, stone);
  m.ramp(0.58, 0.48, 0.42, 1.51, wood, stone);
  return m;
}

export function bridges(map, area, surface) {
  const scene = new Scene();
  const zoom = { value: 10 };
  const uniforms = { ...surface.uniforms, zoom };

  const vertexShader = surfaceShader + `
    uniform float zoom;
    attribute vec3 hue;
    attribute vec4 aPos;   // x, y, span, width
    attribute vec4 aPose;  // cosYaw, sinYaw, baseZ, tilt
    varying vec3 vShade;
    void main() {
      vec4 clip = projectionMatrix * vec4(aPos.xy, aPose.z, 1.0);
      if (clip.w <= 0.0 || abs(clip.x) > clip.w * 1.18 || abs(clip.y) > clip.w * 1.18) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        vShade = vec3(0.0);
        return;
      }
      vec2 dir = aPose.xy;
      vec2 side = vec2(-dir.y, dir.x);
      vec2 localXY = aPos.xy + dir * (position.x * aPos.z) + side * (position.y * aPos.w);
      float g = aPose.z;
      if (zoom >= 11.2) {
        float gMid = floorAt(aPos.xy, aPose.z);
        vec2 endOff = dir * (aPos.z * 0.44);
        float gA = floorAt(aPos.xy - endOff, aPose.z);
        float gB = floorAt(aPos.xy + endOff, aPose.z);
        // Seat bridge deck smoothly across both banks & clear the river channel
        g = max(gMid, (gA + gB) * 0.5) + clamp(gB - gA, -6.0, 6.0) * position.x * 0.85;
      }
      gl_Position = projectionMatrix * vec4(localXY, g + position.z, 1.0);
      vShade = hue;
    }
  `;
  const fragmentShader = `
    varying vec3 vShade;
    void main() { gl_FragColor = vec4(vShade, 1.0); }
  `;

  const material = new ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    side: DoubleSide,
  });

  const builders = [
    steelTrussBridge,
    stoneArchBridge,
    concreteVillageBridge,
    timberTrackBridge,
    suspensionFootbridge,
  ];
  const meshes = [];
  let disposed = false;

  fetch(new URL('./bridges.json?v=77', import.meta.url))
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => {
      if (disposed || !Array.isArray(list) || !list.length) return;
      const ex = area.exaggeration || 1.9;
      const groups = [[], [], [], [], []];
      for (const row of list) {
        const type = row[6] ?? 2;
        if (groups[type]) groups[type].push(row);
      }
      for (let t = 0; t < builders.length; t++) {
        const items = groups[t];
        if (!items.length) continue;
        const m = builders[t]();
        const geo = new InstancedBufferGeometry();
        geo.setAttribute('position', new Float32BufferAttribute(m.p, 3));
        geo.setAttribute('hue', new Float32BufferAttribute(m.c, 3));

        const aPos = new Float32Array(items.length * 4);
        const aPose = new Float32Array(items.length * 4);
        for (let i = 0; i < items.length; i++) {
          const [x, y, z, yaw, span, width] = items[i];
          const k = i * 4;
          aPos[k] = x;
          aPos[k + 1] = y;
          aPos[k + 2] = span;
          aPos[k + 3] = width;
          aPose[k] = Math.cos(yaw);
          aPose[k + 1] = Math.sin(yaw);
          aPose[k + 2] = z * ex;
          aPose[k + 3] = 0;
        }
        geo.setAttribute('aPos', new InstancedBufferAttribute(aPos, 4));
        geo.setAttribute('aPose', new InstancedBufferAttribute(aPose, 4));
        geo.instanceCount = items.length;

        const mesh = new Mesh(geo, material);
        mesh.frustumCulled = false;
        scene.add(mesh);
        meshes.push(mesh);
      }
      map.triggerRepaint?.();
    })
    .catch((e) => console.warn('3D bridges unavailable', e));

  return {
    render(renderer, camera) {
      if (!meshes.length) return;
      const z = map.getZoom();
      if (z < 11.2) return;
      zoom.value = z;
      renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      for (const m of meshes) m.geometry.dispose();
      material.dispose();
    },
  };
}
