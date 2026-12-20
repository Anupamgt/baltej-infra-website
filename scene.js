/**
 * Studio scenes for the homepage.
 * Loads CC0 highway and bridge models. Decorative only.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MODELS = {
  overpass: {
    url: 'models/highway-overpass.glb',
    fallback: 'images/models/highway-overpass.webp',
  },
  truss: {
    url: 'models/steel-truss-bridge.glb',
    fallback: 'images/models/steel-truss-bridge.webp',
  },
  arch: {
    url: 'models/stone-arch-bridge.glb',
    fallback: 'images/models/stone-arch-bridge.webp',
  },
};

const heroCanvas = document.getElementById('hero-canvas');
const heroStage = document.getElementById('hero-stage');
const workCanvas = document.getElementById('work-canvas');
const workStage = document.getElementById('work-stage');

if (heroCanvas && heroStage) {
  createStage({
    canvas: heroCanvas,
    stage: heroStage,
    fallbackSelector: '.hero-fallback',
    initialModel: 'overpass',
    interactive: true,
  });
}

if (workCanvas && workStage) {
  const workScene = createStage({
    canvas: workCanvas,
    stage: workStage,
    fallbackSelector: '.work-fallback',
    initialModel: 'overpass',
    interactive: true,
  });
  bindWorkModels(workScene);
}

function motionOff() {
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.body.getAttribute('data-reduced-motion') === 'true'
  );
}

function createStage({ canvas, stage, fallbackSelector, initialModel, interactive }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    stage.classList.add('is-fallback');
    return null;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8e8ea);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 240);
  camera.position.set(28, 14, 36);

  renderer.setClearColor(0xe8e8ea, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  scene.add(new THREE.HemisphereLight(0xf7f7f8, 0xb9b9c0, 1.05));
  const sun = new THREE.DirectionalLight(0xfff6ea, 2.15);
  sun.position.set(18, 28, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -36;
  sun.shadow.camera.right = 36;
  sun.shadow.camera.top = 36;
  sun.shadow.camera.bottom = -36;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xdfe7f2, 0.55);
  fill.position.set(-16, 10, -8);
  scene.add(fill);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(48, 64),
    new THREE.MeshStandardMaterial({
      color: 0xdedee2,
      roughness: 0.38,
      metalness: 0.18,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const ktx2Loader = new KTX2Loader()
    .setTranscoderPath('./vendor/addons/libs/basis/')
    .detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2Loader).setMeshoptDecoder(MeshoptDecoder);

  const state = {
    renderer,
    scene,
    camera,
    canvas,
    stage,
    loader,
    model: null,
    modelKey: null,
    baseCamera: new THREE.Vector3(28, 14, 36),
    lookY: 2,
    pointer: { x: 0, y: 0 },
    visible: true,
    ready: false,
  };

  const fallback = stage.querySelector(fallbackSelector);

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderFrame();
  }

  function frameModel(object) {
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.z -= center.z;
    object.position.y -= box.min.y;

    const radius = Math.max(size.x, size.z) * 0.62;
    const distance = Math.max(radius * 2.45, size.y * 3.6);
    state.baseCamera.set(distance * 0.78, size.y * 0.62 + 5.2, distance * 1.02);
    state.lookY = size.y * 0.28;
    camera.position.copy(state.baseCamera);
    camera.lookAt(0, state.lookY, 0);
    camera.near = 0.1;
    camera.far = distance * 8;
    camera.updateProjectionMatrix();
  }

  function clearModel() {
    if (!state.model) return;
    scene.remove(state.model);
    state.model.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        if (!material) return;
        Object.values(material).forEach((value) => {
          if (value && value.isTexture) value.dispose();
        });
        material.dispose();
      });
    });
    state.model = null;
  }

  async function showModel(key) {
    const spec = MODELS[key] || MODELS.overpass;
    if (state.modelKey === key && state.model) return;
    state.modelKey = key;
    if (fallback) fallback.src = spec.fallback;
    try {
      const gltf = await loader.loadAsync(spec.url);
      if (state.modelKey !== key) return;
      clearModel();
      const model = gltf.scene;
      model.traverse((child) => {
        if (!child.isMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
      });
      scene.add(model);
      state.model = model;
      frameModel(model);
      state.ready = true;
      stage.classList.remove('is-fallback');
      stage.classList.add('is-ready');
      renderFrame();
    } catch (error) {
      console.error('3D model could not be loaded:', error);
      stage.classList.add('is-fallback');
    }
  }

  function renderFrame() {
    const drift = motionOff() ? 0 : state.pointer.x * 2.4;
    const lift = motionOff() ? 0 : state.pointer.y * 1.1;
    camera.position.x += (state.baseCamera.x + drift - camera.position.x) * 0.08;
    camera.position.y += (state.baseCamera.y + lift - camera.position.y) * 0.08;
    camera.position.z += (state.baseCamera.z - camera.position.z) * 0.08;
    camera.lookAt(0, state.lookY, 0);
    renderer.render(scene, camera);
  }

  function tick() {
    if (!state.visible) return;
    renderFrame();
    if (!motionOff()) requestAnimationFrame(tick);
  }

  function start() {
    if (motionOff()) {
      renderFrame();
      return;
    }
    requestAnimationFrame(tick);
  }

  if (interactive) {
    stage.addEventListener('pointermove', (event) => {
      const rect = stage.getBoundingClientRect();
      state.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      state.pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    });
    stage.addEventListener('pointerleave', () => {
      state.pointer.x = 0;
      state.pointer.y = 0;
    });
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);

  const visibility = new IntersectionObserver((entries) => {
    state.visible = entries.some((entry) => entry.isIntersecting);
    if (state.visible) start();
  });
  visibility.observe(stage);

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stage.classList.add('is-fallback');
  });

  resize();
  showModel(initialModel).then(start);

  return { showModel, stage };
}

function bindWorkModels(workScene) {
  if (!workScene) return;
  const items = [...document.querySelectorAll('.work-item')];
  const note = document.getElementById('work-model-note');
  if (!items.length) return;

  const activate = (item) => {
    items.forEach((entry) => entry.classList.toggle('is-active', entry === item));
    const key = item.getAttribute('data-model') || 'overpass';
    workScene.showModel(key);
    if (note) note.textContent = item.getAttribute('data-note') || '';
  };

  items.forEach((item) => {
    item.addEventListener('pointerenter', () => activate(item));
    item.addEventListener('focusin', () => activate(item));
  });

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) activate(visible.target);
    },
    { threshold: [0.45, 0.7] }
  );
  items.forEach((item) => observer.observe(item));
}
