import {woodland} from './forest.js?v=12';
import {
  AmbientLight, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, DirectionalLight,
  DoubleSide, Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, Camera, Matrix4, Scene, InstancedMesh, TorusGeometry, WebGLRenderer,
} from './vendor/three.module.min.js';

export function mountWaterfall(map, origin, scale, motion) {
  const scene = new Scene();
  const camera = new Camera();
  const modelMatrix = new Matrix4().makeTranslation(origin.x, origin.y, origin.z)
    .scale({ x: scale, y: -scale, z: scale })
    .multiply(new Matrix4().makeRotationX(.54))
    .multiply(new Matrix4().makeRotationY(-.59))
    .multiply(new Matrix4().makeTranslation(0, -.35, -.86));
  scene.add(new HemisphereLight(0xdaf9ff, 0x343d26, 2.25), new AmbientLight(0xd5edd1, .36));
  const sun = new DirectionalLight(0xffecc7, 2.35);
  sun.position.set(-4, 7, 5);
  scene.add(sun);
  const edgeLight = new DirectionalLight(0x6bf4e6, .65);
  edgeLight.position.set(3, 3, -4);
  scene.add(edgeLight);

  const island = new Group();
  scene.add(island);
  const stone = new IcosahedronGeometry(1, 0);
  const cliff = new IcosahedronGeometry(1, 1);
  const soil = new CylinderGeometry(1, .81, .44, 8);
  const pine = new ConeGeometry(1, 1, 5);
  const rockMaterials = [0x526366, 0x627574, 0x364b4c, 0x71827b]
    .map(color => new MeshStandardMaterial({ color, flatShading: true, roughness: .88 }));
  const greens = [0x8cae4b, 0x557738, 0x365e3b, 0x749752]
    .map(color => new MeshStandardMaterial({ color, flatShading: true }));
  const bank = new MeshStandardMaterial({ color: 0x374e3e, flatShading: true });
  const poolMaterial = new MeshStandardMaterial({
    color: 0x22bbba, emissive: 0x096c72, emissiveIntensity: .55, flatShading: true, roughness: .57,
  });
  const surfaceMaterial = new MeshStandardMaterial({
    color: 0x51e4d9, emissive: 0x0f9692, emissiveIntensity: .55, roughness: .48, side: DoubleSide,
  });
  const foamMaterial = new MeshBasicMaterial({ color: 0xc6fff0 });

  function piece(geometry, material, position, scale, angle = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.rotation.y = angle;
    island.add(mesh);
    return mesh;
  }

  piece(soil, bank, [0,.06,.13], [1.9,1,1.55], .30);
  piece(new CylinderGeometry(1, 1.06, .10, 11), poolMaterial, [.12,.30,.61], [1.49,1,.94], .16);
  const columns = [
    [-1.17,.80,-.35,.67,.92,.63,2],
    [-.96,1.67,-.57,.62,1.37,.66,0],
    [-.66,2.30,-.70,.64,1.03,.65,1],
    [.25,1.62,-.68,1.03,1.65,.69,0],
    [.90,1.07,-.31,.65,1.12,.62,2],
    [.86,1.85,-.70,.57,.95,.50,1],
    [.20,2.78,-.94,.85,.56,.58,3],
    [-1.28,.31,.25,.61,.50,.58,3],
    [1.31,.36,.43,.49,.55,.48,2],
    [-.86,.30,1.28,.49,.36,.40,0],
    [1.14,.22,1.19,.37,.30,.33,1],
  ];
  columns.forEach(([x,y,z,w,h,d,m], index) =>
    piece(index < 7 ? cliff : stone, rockMaterials[m], [x,y,z], [w,h,d], index * .86)
  );
  piece(stone, greens[0], [-.8,2.97,-.70], [.65,.25,.55], .3);
  piece(stone, greens[1], [.69,2.53,-.83], [.59,.24,.52], .6);
  piece(stone, greens[0], [-1.22,1.63,-.26], [.44,.15,.38], .7);
  piece(stone, greens[3], [1.14,1.18,-.06], [.40,.17,.31], .1);
  piece(stone, greens[1], [-1.32,.70,.59], [.40,.18,.30], .6);
  piece(stone, greens[0], [1.35,.65,.75], [.29,.14,.29], .85);

  for (const [x,y,z,size] of [[-.99,3.08,-.84,.52],[-.62,3.07,-.96,.44],[.85,2.67,-.92,.46],[-1.32,1.72,-.28,.36],[1.20,1.25,-.12,.33]]) {
    piece(pine, greens[2], [x,y+size*.37,z], [size*.33,size*.85,size*.33], .28);
    piece(pine, greens[3], [x,y+size*.66,z], [size*.25,size*.65,size*.25], .18);
  }

  const waterfall = new BufferGeometry();
  const curtain = [
    [-.42,2.99,-.57, .48,2.99,-.57],
    [-.46,2.83,-.02, .50,2.84,-.02],
    [-.42,2.42,.18, .46,2.40,.18],
    [-.39,1.55,.33, .42,1.55,.33],
    [-.38,.67,.67, .40,.67,.67],
    [-.62,.32,.92, .55,.32,.92],
  ];
  waterfall.setAttribute('position', new BufferAttribute(new Float32Array(curtain.flat()), 3));
  const faces = [];
  for (let t = 0; t < curtain.length - 1; t += 1) {
    const v = t * 2;
    faces.push(v, v+1, v+2, v+1, v+3, v+2);
  }
  waterfall.setIndex(faces);
  waterfall.computeVertexNormals();
  piece(waterfall, surfaceMaterial, [0,0,0], [1,1,1]);

  const streaks = new InstancedMesh(new IcosahedronGeometry(1,0), foamMaterial, 18);
  const spray = new InstancedMesh(new IcosahedronGeometry(1,0), foamMaterial, 14);
  streaks.frustumCulled = false;
  spray.frustumCulled = false;
  island.add(streaks, spray);
  const ripples = [0,1].map(() => {
    const wave = piece(new TorusGeometry(1,.025,4,24), new MeshBasicMaterial({
      color: 0xa1fff2, transparent: true, opacity: .45, depthWrite: false,
    }), [.07,.363,.86], [1,1,1]);
    wave.rotation.x = -Math.PI/2;
    return wave;
  });
  const transform = new Object3D();
  function animateWater(seconds) {
    for (let i = 0; i < streaks.count; i += 1) {
      const t = (seconds*.89 + i*.371) % 1;
      const x = -.35 + (i*37 % 83)*.0084;
      const segment = Math.min(curtain.length-2, Math.floor(t*(curtain.length-1)));
      const along = t*(curtain.length-1)-segment;
      const a = curtain[segment], b = curtain[segment+1];
      transform.position.set(x, a[1]+(b[1]-a[1])*along, a[2]+(b[2]-a[2])*along+.047);
      transform.scale.set(.023,.045+Math.sin(Math.PI*t)*.15,.018);
      transform.updateMatrix();
      streaks.setMatrixAt(i,transform.matrix);
    }
    for (let i = 0; i < spray.count; i += 1) {
      const t = (seconds*1.13 + i*.413) % 1;
      const angle = i*2.39996;
      transform.position.set(Math.cos(angle)*(.13+t*.62),.37+.33*Math.sin(Math.PI*t),.87+Math.sin(angle)*(.15+t*.39));
      transform.scale.setScalar(.035+.046*Math.sin(Math.PI*t));
      transform.updateMatrix();
      spray.setMatrixAt(i,transform.matrix);
    }
    streaks.instanceMatrix.needsUpdate = true;
    spray.instanceMatrix.needsUpdate = true;
    for (const [index, ripple] of ripples.entries()) {
      const t = (seconds*.7 + index*.5) % 1;
      ripple.scale.set(.16+t*.94,.09+t*.43,1);
      ripple.material.opacity = (1-t)*.58;
    }
  }

  const forest=woodland(map,origin,motion);let renderer;
  let timer;
  let inView = false;
  const location = origin.toLngLat();
  function schedule() {
    clearInterval(timer);
    if (inView && !motion.matches && !document.hidden) {
      timer = setInterval(() => map.triggerRepaint(), 1000 / (map.getZoom()<13?10:30));
    }
  }
  function updateVisibility() {
    const visible = map.getZoom()>=6;
    if (visible !== inView) {
      inView = visible;
      schedule();
    }
  }
  map.addLayer({
    id: 'ninoskhevi-waterfall',
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, gl) {
      renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl });
      renderer.autoClear = false;
      map.on('move', updateVisibility);map.on('zoomend',schedule);
      document.addEventListener('visibilitychange', schedule);
      motion.addEventListener('change', schedule);
      updateVisibility();
    },
    render(gl, options) {
      camera.projectionMatrix.fromArray(options.defaultProjectionData.mainMatrix).multiply(modelMatrix);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      animateWater(motion.matches ? 0 : performance.now() / 1000);
      renderer.resetState();renderer.clearDepth();
      forest.render(renderer,options.defaultProjectionData.mainMatrix);renderer.clearDepth();renderer.render(scene, camera);
    },
    onRemove() {
      clearInterval(timer);
      map.off('move', updateVisibility);map.off('zoomend',schedule);
      document.removeEventListener('visibilitychange', schedule);
      motion.removeEventListener('change', schedule);
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      forest.dispose();renderer.dispose();
    },
  });
}
