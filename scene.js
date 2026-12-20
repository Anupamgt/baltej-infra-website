/**
 * Light 3D river valley and stone viaduct for the homepage hero.
 * Decorative only. The Cropsey plate remains the readable fallback.
 */
import * as THREE from 'three';

const canvas = document.getElementById('hero-canvas');
const stage = document.getElementById('hero-stage');

if (canvas && stage) {
  initScene();
}

function motionOff() {
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.body.getAttribute('data-reduced-motion') === 'true'
  );
}

function initScene() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    stage.classList.add('hero-stage-fallback');
    return;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xd7e4dc);
  scene.fog = new THREE.Fog(0xd7e4dc, 18, 42);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  camera.position.set(0.4, 3.1, 13.6);
  camera.lookAt(0, 1.7, 0);

  renderer.setClearColor(0xd7e4dc, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene.add(new THREE.HemisphereLight(0xf4f7f2, 0x8aa08c, 1.15));
  const sun = new THREE.DirectionalLight(0xfff4df, 1.55);
  sun.position.set(8, 12, 6);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xb9cfe0, 0.45);
  fill.position.set(-8, 4, -3);
  scene.add(fill);

  const world = new THREE.Group();
  scene.add(world);

  const stone = new THREE.MeshStandardMaterial({
    color: 0xcfc6b4,
    roughness: 0.78,
    metalness: 0.04,
  });
  const stoneDark = new THREE.MeshStandardMaterial({
    color: 0xb7ad9a,
    roughness: 0.82,
    metalness: 0.03,
  });
  const grass = new THREE.MeshStandardMaterial({
    color: 0x7f9a72,
    roughness: 0.95,
    metalness: 0,
  });
  const hill = new THREE.MeshStandardMaterial({
    color: 0x6d8a68,
    roughness: 0.92,
    metalness: 0,
  });
  const water = new THREE.MeshStandardMaterial({
    color: 0x6f97ad,
    roughness: 0.18,
    metalness: 0.28,
  });
  const trunk = new THREE.MeshStandardMaterial({
    color: 0x6a5340,
    roughness: 0.9,
  });
  const leaf = new THREE.MeshStandardMaterial({
    color: 0x4f7348,
    roughness: 0.86,
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(48, 48, 36, 36), grass);
  ground.rotation.x = -Math.PI / 2;
  const groundPos = ground.geometry.attributes.position;
  for (let i = 0; i < groundPos.count; i += 1) {
    const x = groundPos.getX(i);
    const y = groundPos.getY(i);
    const ridge = Math.sin(x * 0.18) * 0.35 + Math.cos(y * 0.14) * 0.28;
    groundPos.setZ(i, ridge);
  }
  ground.geometry.computeVertexNormals();
  world.add(ground);

  const river = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 36, 1, 24), water);
  river.rotation.x = -Math.PI / 2;
  river.position.set(0.2, 0.08, 0);
  world.add(river);

  [-11, 11].forEach((x, index) => {
    const mound = new THREE.Mesh(new THREE.SphereGeometry(5.4, 20, 14), hill);
    mound.scale.set(1.35, 0.42 + index * 0.08, 1.1);
    mound.position.set(x, 0.2, -4.5 - index);
    world.add(mound);
  });

  const viaduct = new THREE.Group();
  world.add(viaduct);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.32, 2.05), stone);
  deck.position.set(0, 3.05, 0);
  viaduct.add(deck);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.18, 0.14), stoneDark);
  rail.position.set(0, 3.3, 0.94);
  viaduct.add(rail);
  const railBack = rail.clone();
  railBack.position.z = -0.94;
  viaduct.add(railBack);

  for (let i = 0; i < 8; i += 1) {
    const x = -7.7 + i * 2.2;
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.9, 1.7), stoneDark);
    pier.position.set(x, 1.45, 0);
    viaduct.add(pier);

    if (i < 7) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.92, 0.18, 10, 20, Math.PI),
        stone
      );
      arch.rotation.z = Math.PI;
      arch.position.set(x + 1.1, 1.85, 0.86);
      viaduct.add(arch);
      const archBack = arch.clone();
      archBack.position.z = -0.86;
      viaduct.add(archBack);
    }
  }

  const approach = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.26, 1.9), stone);
  approach.position.set(-11.1, 2.55, 0.1);
  approach.rotation.z = 0.14;
  viaduct.add(approach);

  [
    [-8.4, 1.1, 4.2],
    [-9.6, 0.8, 2.4],
    [8.8, 1.2, 3.6],
    [10.2, 0.9, 1.8],
    [6.4, 0.7, -5.2],
    [-5.8, 0.75, -4.6],
  ].forEach(([x, y, z], index) => {
    const tree = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.9, 6), trunk);
    stem.position.y = 0.45;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.55 + (index % 3) * 0.08, 1.5, 7), leaf);
    crown.position.y = 1.45;
    tree.add(stem, crown);
    tree.position.set(x, y, z);
    world.add(tree);
  });

  const pointer = { x: 0, y: 0 };
  window.addEventListener('pointermove', (event) => {
    if (motionOff()) return;
    const rect = stage.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  });

  const timer = new THREE.Timer();
  timer.connect(document);

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  resize();

  let visible = true;
  const visibility = new IntersectionObserver(
    (entries) => {
      visible = entries[0] ? entries[0].isIntersecting : true;
    },
    { threshold: 0.05 }
  );
  visibility.observe(stage);

  function renderFrame() {
    timer.update();
    const elapsed = timer.getElapsed();
    const still = motionOff();

    if (!still) {
      river.position.y = 0.08 + Math.sin(elapsed * 0.7) * 0.015;
      world.rotation.y += (pointer.x * 0.08 - world.rotation.y) * 0.04;
      camera.position.x = 0.4 + Math.sin(elapsed * 0.12) * 0.45 + pointer.x * 0.55;
      camera.position.y = 3.1 + pointer.y * -0.16;
      camera.lookAt(0, 1.7, 0);
    }

    renderer.render(scene, camera);
  }

  function tick() {
    if (visible) renderFrame();
  }

  if (motionOff()) {
    renderFrame();
  } else {
    renderer.setAnimationLoop(tick);
  }

  const motionObserver = new MutationObserver(() => {
    if (motionOff()) {
      renderer.setAnimationLoop(null);
      renderFrame();
    } else {
      renderer.setAnimationLoop(tick);
    }
  });
  motionObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['data-reduced-motion'],
  });

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    renderer.setAnimationLoop(null);
    stage.classList.add('hero-stage-fallback');
  });

  stage.classList.add('hero-stage-ready');
}
