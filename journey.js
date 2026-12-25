/**
 * Scroll journey for the homepage.
 * Drive view, bridge elevation, back in the car, then the power corridor.
 * Models are decorative illustrations, not Baltej sites.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CHAPTERS = [
  { until: 0.24, label: 'On the road' },
  { until: 0.6, label: 'Bridge section' },
  { until: 0.78, label: 'Back in the car' },
  { until: 1.01, label: 'Power corridor' },
];

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.42 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 color = texel.rgb;
      color = (color - 0.16) * 1.06 + 0.16;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(color, color * vec3(0.90, 0.97, 1.05), (1.0 - smoothstep(0.02, 0.28, luma)) * 0.28);
      color = mix(color, color * vec3(1.05, 1.01, 0.94), smoothstep(0.42, 1.15, luma) * 0.22);
      float vig = smoothstep(0.92, 0.28, length(vUv - 0.5));
      color *= mix(1.0, vig, uVignette);
      gl_FragColor = vec4(color, texel.a);
    }
  `,
};

function softwareRenderer(renderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const label = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '') : '';
  return /swiftshader|llvmpipe|softpipe|software/i.test(label);
}

function motionOff() {
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.body.getAttribute('data-reduced-motion') === 'true'
  );
}

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function driveDistance(progress) {
  if (progress < 0.22) return (progress / 0.22) * 16;
  if (progress < 0.48) return 16 + ((progress - 0.22) / 0.26) * 12;
  if (progress < 0.66) return 28 + ((progress - 0.48) / 0.18) * 28;
  return 56 + ((progress - 0.66) / 0.34) * 130;
}

export function createJourney({ canvas, stage }) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    stage.classList.add('is-fallback');
    return null;
  }

  const software = softwareRenderer(renderer);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9c7cf);
  scene.fog = new THREE.Fog(0xc5d0d4, 70, 260);

  const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 420);
  const rendererTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: software ? 0 : 4,
  });

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.72;

  scene.add(new THREE.HemisphereLight(0xe7eef2, 0x8d8374, 0.85));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(-28, 42, 18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(software ? 1024 : 2048, software ? 1024 : 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 140;
  sun.shadow.camera.left = -40;
  sun.shadow.camera.right = 40;
  sun.shadow.camera.top = 40;
  sun.shadow.camera.bottom = -40;
  sun.shadow.bias = -0.00025;
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xd5e2ea, 0.45);
  fill.position.set(16, 10, -12);
  scene.add(fill);

  const cabinLight = new THREE.PointLight(0xfff1dc, 8, 5, 1.2);
  cabinLight.position.set(-0.15, 1.42, 0.2);
  scene.add(cabinLight);

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(280, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x8eafc0) },
        horizonColor: { value: new THREE.Color(0xe7dcc8) },
        groundColor: { value: new THREE.Color(0xcfc3ae) },
        sunDirection: { value: new THREE.Vector3(-0.45, 0.62, 0.28).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunDirection;
        varying vec3 vWorld;
        void main() {
          vec3 dir = normalize(vWorld);
          float h = dir.y;
          vec3 color = mix(horizonColor, topColor, smoothstep(0.02, 0.55, h));
          color = mix(groundColor, color, smoothstep(-0.18, 0.04, h));
          float sun = pow(max(dot(dir, sunDirection), 0.0), 180.0);
          float glow = pow(max(dot(dir, sunDirection), 0.0), 8.0);
          color += vec3(1.0, 0.93, 0.78) * sun * 1.4;
          color += vec3(1.0, 0.86, 0.62) * glow * 0.18;
          gl_FragColor = vec4(color, 1.0);
        }
      `,
    })
  );
  scene.add(sky);

  const roadUniforms = {
    uScroll: { value: 0 },
  };
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(11.2, 420, 1, 1),
    new THREE.ShaderMaterial({
      uniforms: roadUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorld;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uScroll;
        varying vec2 vUv;
        varying vec3 vWorld;
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
        }
        void main() {
          vec2 p = vec2(vWorld.x, vWorld.z + uScroll);
          float grain = noise(p * 3.4) * 0.55 + noise(p * 14.0) * 0.45;
          vec3 asphalt = vec3(0.145, 0.150, 0.148) + grain * 0.045;
          float across = abs(vWorld.x);
          float edge = smoothstep(4.55, 4.85, across) * (1.0 - smoothstep(5.15, 5.45, across));
          float dash = step(0.55, fract(p.y * 0.18)) * (1.0 - smoothstep(0.07, 0.12, abs(vWorld.x)));
          vec3 paint = vec3(0.86, 0.82, 0.72);
          asphalt = mix(asphalt, paint, edge * 0.9);
          asphalt = mix(asphalt, paint, dash);
          float shoulder = smoothstep(5.2, 5.6, across);
          asphalt = mix(asphalt, vec3(0.42, 0.38, 0.30), shoulder);
          gl_FragColor = vec4(asphalt, 1.0);
        }
      `,
    })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.01, 80);
  road.receiveShadow = true;
  scene.add(road);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 460),
    new THREE.MeshStandardMaterial({ color: 0xb7aa90, roughness: 0.96, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, 80);
  ground.receiveShadow = true;
  scene.add(ground);

  const world = new THREE.Group();
  scene.add(world);

  const composer = new EffectComposer(renderer, rendererTarget);
  const renderPass = new RenderPass(scene, camera);
  const gradePass = new ShaderPass(GradeShader);
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(gradePass);
  composer.addPass(outputPass);

  const ktx2Loader = new KTX2Loader()
    .setTranscoderPath('./vendor/addons/libs/basis/')
    .detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2Loader).setMeshoptDecoder(MeshoptDecoder);

  const state = {
    progress: 0,
    drive: 0,
    ready: false,
    visible: true,
    car: null,
    bridge: null,
    bridgeCenter: new THREE.Vector3(0, 4, 62),
    look: new THREE.Vector3(),
    eye: new THREE.Vector3(),
  };

  const chapter = document.getElementById('journey-chapter');

  function targetRatio() {
    const mobile = window.innerWidth < 760;
    if (software) return 1;
    if (mobile) return 1.5;
    return 2;
  }

  let renderRatio = targetRatio();
  let slowFrames = 0;
  let fastFrames = 0;
  let adapting = false;

  function resize() {
    const width = canvas.clientWidth || stage.clientWidth;
    const height = canvas.clientHeight || stage.clientHeight;
    if (!width || !height) return;
    const ratio = renderRatio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    canvas.dataset.renderScale = String(ratio);
    renderFrame();
  }

  function noteFrame(ms) {
    if (software || adapting) return;
    if (ms > 34) {
      slowFrames += 1;
      fastFrames = 0;
      if (slowFrames >= 3 && renderRatio > 1) {
        renderRatio = Math.max(1, renderRatio - 0.5);
        slowFrames = 0;
        adapting = true;
        resize();
        adapting = false;
      }
      return;
    }
    if (ms < 18) {
      fastFrames += 1;
      slowFrames = 0;
      const target = targetRatio();
      if (fastFrames >= 40 && renderRatio < target) {
        renderRatio = Math.min(target, renderRatio + 0.5);
        fastFrames = 0;
        adapting = true;
        resize();
        adapting = false;
      }
    }
  }

  function prepareModel(root) {
    root.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        if (!material) return;
        const name = `${child.name} ${material.name || ''}`.toLowerCase();
        if (name.includes('windshield') || child.name === 'glass_windshield') {
          child.visible = false;
        } else if (name.includes('glass') || material.transmission > 0) {
          material.transparent = true;
          material.opacity = Math.min(material.opacity ?? 1, 0.18);
          material.depthWrite = false;
          material.roughness = 0.04;
        }
      });
    });
  }

  function sitOnGround(object) {
    const box = new THREE.Box3().setFromObject(object);
    object.position.y -= box.min.y;
  }

  async function loadModels() {
    const [carGltf, bridgeGltf, pylonGltf] = await Promise.all([
      loader.loadAsync('models/family-sedan.glb'),
      loader.loadAsync('models/highway-overpass.glb'),
      loader.loadAsync('models/power-pylon.glb'),
    ]);

    const car = carGltf.scene;
    prepareModel(car);
    car.scale.x = -1;
    sitOnGround(car);
    scene.add(car);
    state.car = car;

    const bridge = bridgeGltf.scene;
    prepareModel(bridge);
    const bridgeBox = new THREE.Box3().setFromObject(bridge);
    const bridgeSize = bridgeBox.getSize(new THREE.Vector3());
    const span = Math.max(bridgeSize.x, bridgeSize.z);
    const scale = 34 / Math.max(span, 1);
    bridge.scale.multiplyScalar(scale);
    if (bridgeSize.x < bridgeSize.z) bridge.rotation.y = Math.PI / 2;
    sitOnGround(bridge);
    bridge.position.z = 40;
    world.add(bridge);
    state.bridge = bridge;
    const placed = new THREE.Box3().setFromObject(bridge);
    placed.getCenter(state.bridgeCenter);

    for (let i = 0; i < 4; i += 1) {
      const pylon = pylonGltf.scene.clone(true);
      prepareModel(pylon);
      sitOnGround(pylon);
      pylon.position.set(16.5, pylon.position.y, 96 + i * 54);
      pylon.rotation.y = Math.PI / 2;
      world.add(pylon);
    }

    state.ready = true;
    stage.classList.remove('is-fallback');
    stage.classList.add('is-ready');
    renderFrame();
  }

  function readProgress() {
    const hero = stage.closest('.studio-journey') || stage.closest('.studio-hero');
    if (!hero || motionOff()) {
      state.progress = 0;
      return;
    }
    const rect = hero.getBoundingClientRect();
    const range = Math.max(1, hero.offsetHeight - window.innerHeight);
    state.progress = Math.min(1, Math.max(0, -rect.top / range));
  }

  function chapterFor(progress) {
    return CHAPTERS.find((item) => progress < item.until)?.label || 'Power corridor';
  }

  function applyCamera(progress) {
    const driveOut = smoothstep(0.2, 0.34, progress);
    const bridgeHold = smoothstep(0.3, 0.4, progress) * (1 - smoothstep(0.46, 0.58, progress));
    const backIn = smoothstep(0.46, 0.6, progress);
    const power = smoothstep(0.66, 0.82, progress);
    const outside = Math.max(driveOut * (1 - backIn), bridgeHold);

    const bob = motionOff() ? 0 : Math.sin(state.drive * 0.35) * 0.012;
    const cabinEye = new THREE.Vector3(-0.33, 1.17 + bob, 0.16);
    const cabinLook = new THREE.Vector3(-0.02, 1.04, 32);

    const narrow = camera.aspect < 0.85;
    const bridgeEye = new THREE.Vector3(
      state.bridgeCenter.x + (narrow ? 20 : 18),
      Math.max(narrow ? 5.4 : 6.5, state.bridgeCenter.y + (narrow ? 1.6 : 3.2)),
      state.bridgeCenter.z - (narrow ? 16 : 14)
    );
    const bridgeLook = state.bridgeCenter.clone();
    bridgeLook.y += narrow ? -0.6 : 1.2;

    const powerLook = new THREE.Vector3(7.5, 4.2, 36);

    state.eye.copy(cabinEye).lerp(bridgeEye, outside);
    state.look.copy(cabinLook).lerp(bridgeLook, outside);
    state.look.lerp(powerLook, power * (1 - outside));

    camera.position.copy(state.eye);
    camera.lookAt(state.look);
    camera.fov = lerp(52, 40, outside);
    camera.updateProjectionMatrix();

    if (state.car) state.car.visible = outside < 0.82;
    cabinLight.visible = outside < 0.45;
  }

  function renderFrame() {
    readProgress();
    const progress = state.progress;
    state.drive = motionOff() ? 0 : driveDistance(progress);
    world.position.z = -state.drive;
    world.updateMatrixWorld(true);
    roadUniforms.uScroll.value = state.drive;
    if (state.bridge) {
      new THREE.Box3().setFromObject(state.bridge).getCenter(state.bridgeCenter);
    }
    if (chapter) chapter.textContent = chapterFor(progress);
    applyCamera(progress);
    sky.position.copy(camera.position);
    composer.render();
  }

  let queued = false;

  function scheduleRender() {
    if (queued || !state.visible) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (!state.visible || document.body.dataset.pauseJourney === 'true') return;
      const started = performance.now();
      renderFrame();
      noteFrame(performance.now() - started);
    });
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  resizeObserver.observe(canvas);
  window.addEventListener('scroll', scheduleRender, { passive: true });
  window.addEventListener('resize', () => {
    renderRatio = Math.min(renderRatio, targetRatio());
    resize();
  });

  const visibility = new IntersectionObserver((entries) => {
    state.visible = entries.some((entry) => entry.isIntersecting);
    if (state.visible) scheduleRender();
  });
  visibility.observe(stage);

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stage.classList.add('is-fallback');
  });

  const motionToggle = document.getElementById('toggle-motion');
  motionToggle?.addEventListener('change', () => {
    resize();
    scheduleRender();
  });

  const pauseObserver = new MutationObserver(() => {
    if (document.body.dataset.pauseJourney !== 'true') scheduleRender();
  });
  pauseObserver.observe(document.body, { attributes: true, attributeFilter: ['data-pause-journey'] });

  resize();
  loadModels().catch((error) => {
    console.error('Journey models could not be loaded:', error);
    stage.classList.add('is-fallback');
  }).then(scheduleRender);

  return { resize };
}
