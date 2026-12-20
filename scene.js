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
    wideFrame: true,
    scrollCrossing: true,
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

function createStage({ canvas, stage, fallbackSelector, initialModel, interactive, wideFrame = false, scrollCrossing = false }) {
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
  scene.background = new THREE.Color(0xe7ebe6);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 240);
  camera.position.set(28, 14, 36);

  renderer.setClearColor(0xe7ebe6, 1);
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
    new THREE.CircleGeometry(420, 72),
    new THREE.MeshStandardMaterial({
      color: 0xdfe4de,
      roughness: 0.72,
      metalness: 0.04,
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
    look: new THREE.Vector3(0, 2, 0),
    pointer: { x: 0, y: 0 },
    crossing: 0,
    span: 12,
    axis: 'x',
    deckY: 2,
    road: null,
    visible: true,
    ready: false,
  };

  const fallback = stage.querySelector(fallbackSelector);

  function resize() {
    const width = canvas.clientWidth || stage.clientWidth;
    const height = canvas.clientHeight || stage.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderFrame();
  }

  function frameModel(object) {
    if (crossingActive()) object.rotation.y = 0;
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    object.position.x -= center.x;
    object.position.z -= center.z;
    object.position.y -= box.min.y;

    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const radius = Math.max(sphere.radius, Math.max(size.x, size.z) * 0.62);
    const aspectFit = camera.aspect < 1.05 ? 1.12 : 1;
    const narrowHero = wideFrame && window.innerWidth < 981;
    const pull = narrowHero ? 2.35 : wideFrame ? 3.35 : 3.3;
    const distance = Math.max(radius * pull, size.y * (narrowHero ? 3.2 : 4.8)) * aspectFit;
    state.baseCamera.set(distance * 0.62, size.y * 0.48 + 5.2, distance * 1.18);
    state.lookY = size.y * 0.28;
    state.span = Math.max(size.x, size.z);
    state.axis = size.x >= size.z ? 'x' : 'z';
    state.deckY = size.y * 0.62;
    state.look.set(0, state.lookY, 0);
    if (crossingActive()) applyCrossing(state.crossing);
    else camera.position.copy(state.baseCamera);
    camera.lookAt(state.look);
    placeRoad();
    camera.near = 0.1;
    camera.far = Math.max(distance * 16, 1200);
    camera.updateProjectionMatrix();
  }

  function clearRoad() {
    if (!state.road) return;
    scene.remove(state.road);
    state.road.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
    state.road = null;
  }

  function placeRoad() {
    clearRoad();
    const group = new THREE.Group();
    const spanAlongX = state.axis === 'x';
    const length = state.span * 1.12;
    const width = Math.max(6.4, state.span * 0.26);
    const asphalt = new THREE.Mesh(
      new THREE.BoxGeometry(spanAlongX ? width : length, 0.06, spanAlongX ? length : width),
      new THREE.MeshStandardMaterial({ color: 0x3c4240, roughness: 0.94, metalness: 0.02 })
    );
    asphalt.position.y = 0.03;
    asphalt.receiveShadow = true;
    group.add(asphalt);

    const markMaterial = new THREE.MeshStandardMaterial({ color: 0xe7e2d4, roughness: 0.7 });
    const dashCount = 9;
    for (let i = 0; i < dashCount; i += 1) {
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(spanAlongX ? 0.16 : length / 22, 0.02, spanAlongX ? length / 22 : 0.16),
        markMaterial
      );
      const offset = -length / 2 + (i + 0.5) * (length / dashCount);
      dash.position.set(spanAlongX ? 0 : offset, 0.07, spanAlongX ? offset : 0);
      group.add(dash);
    }

    state.road = group;
    scene.add(group);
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

  function crossingActive() {
    return scrollCrossing && window.innerWidth < 761 && !motionOff();
  }

  function applyCrossing(progress) {
    const p = Math.min(1, Math.max(0, progress));
    const eased = p * p * (3 - 2 * p);
    const travel = state.span * (-0.78 + eased * 0.92);
    const side = state.span * (1.18 - eased * 0.62);
    const height = state.deckY + state.span * (0.34 - eased * 0.1);
    const ahead = Math.min(state.span * 0.28, travel + state.span * 0.26);
    if (state.axis === 'x') {
      state.baseCamera.set(travel, height, side);
      state.look.set(ahead, state.deckY * 0.72, 0);
    } else {
      state.baseCamera.set(side, height, travel);
      state.look.set(0, state.deckY * 0.72, ahead);
    }
    state.lookY = state.look.y;
  }

  function readCrossing() {
    if (!crossingActive()) return;
    const hero = stage.closest('.studio-hero');
    if (!hero) return;
    const rect = hero.getBoundingClientRect();
    const range = Math.max(1, hero.offsetHeight - window.innerHeight);
    state.crossing = Math.min(1, Math.max(0, -rect.top / range));
    applyCrossing(state.crossing);
  }

  function renderFrame() {
    const crossing = crossingActive();
    if (state.model && crossing) state.model.rotation.y = 0;
    else if (state.model && !motionOff()) state.model.rotation.y += 0.0016;
    if (state.road && state.model) state.road.rotation.y = state.model.rotation.y;
    if (crossing) readCrossing();
    const drift = motionOff() || crossing ? 0 : state.pointer.x * 2.4;
    const lift = motionOff() || crossing ? 0 : state.pointer.y * 1.1;
    const follow = crossing ? 0.16 : 0.08;
    camera.position.x += (state.baseCamera.x + drift - camera.position.x) * follow;
    camera.position.y += (state.baseCamera.y + lift - camera.position.y) * follow;
    camera.position.z += (state.baseCamera.z - camera.position.z) * follow;
    camera.lookAt(state.look);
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
  resizeObserver.observe(canvas);
  window.addEventListener('scroll', readCrossing, { passive: true });
  window.addEventListener('resize', readCrossing);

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
  if (!items.length) return;

  const activate = (item) => {
    items.forEach((entry) => entry.classList.toggle('is-active', entry === item));
    const key = item.getAttribute('data-model') || 'overpass';
    workScene.showModel(key);
  };

  let hoverLock = false;
  items.forEach((item) => {
    item.addEventListener('pointerenter', () => {
      hoverLock = true;
      activate(item);
    });
    item.addEventListener('focusin', () => {
      hoverLock = true;
      activate(item);
    });
  });

  const syncActive = () => {
    if (hoverLock) return;
    const focus = window.innerHeight * 0.42;
    let closest = items[0];
    let closestDistance = Infinity;
    items.forEach((item) => {
      const rect = item.getBoundingClientRect();
      if (rect.bottom < 80 || rect.top > window.innerHeight - 40) return;
      const distance = Math.abs(rect.top + rect.height / 2 - focus);
      if (distance < closestDistance) {
        closest = item;
        closestDistance = distance;
      }
    });
    if (closestDistance < Infinity) activate(closest);
  };

  const observer = new IntersectionObserver(syncActive, { threshold: [0, 0.25, 0.5, 0.75, 1] });
  items.forEach((item) => observer.observe(item));
  window.addEventListener(
    'scroll',
    () => {
      hoverLock = false;
      syncActive();
    },
    { passive: true }
  );
}
