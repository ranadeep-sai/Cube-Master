import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CUBE_COLOR_META, CubeColor, CubeStateMap, FaceId } from '../types/cube';

export interface Cube3DHandle {
  animateMove: (notation: string, reverse?: boolean) => Promise<void>;
  resetCamera: () => void;
  focusFace: (face: FaceId) => void;
}

interface Cube3DViewportProps {
  cubeState: CubeStateMap;
  highlightFace?: FaceId | null;
  highlightDirection?: 'CW' | 'CCW' | 'DOUBLE' | null;
  speedMultiplier?: number;
  darkMode?: boolean;
  onAnimationStateChange?: (animating: boolean) => void;
}

interface CubieEntry {
  group: THREE.Group;
  gridPos: THREE.Vector3;
  stickerMeshes: Partial<Record<FaceId, THREE.Mesh>>;
}

const CUBIE_STEP = 1.04;

function getMoveTransform(notation: string, reverse = false): {
  face: FaceId;
  axis: THREE.Vector3;
  angle: number;
} {
  const face = notation[0] as FaceId;
  const mod = notation.slice(1);
  let sign = 1;
  let turns = 1;
  if (mod === "'") sign = -1;
  else if (mod === '2') turns = 2;
  if (reverse) sign *= -1;

  // Outward normal of each face; CW looking at face = -90 deg around outward normal
  switch (face) {
    case 'R':
      return { face, axis: new THREE.Vector3(1, 0, 0), angle: (-Math.PI / 2) * sign * turns };
    case 'L':
      return { face, axis: new THREE.Vector3(-1, 0, 0), angle: (-Math.PI / 2) * sign * turns };
    case 'U':
      return { face, axis: new THREE.Vector3(0, 1, 0), angle: (-Math.PI / 2) * sign * turns };
    case 'D':
      return { face, axis: new THREE.Vector3(0, -1, 0), angle: (-Math.PI / 2) * sign * turns };
    case 'F':
      return { face, axis: new THREE.Vector3(0, 0, 1), angle: (-Math.PI / 2) * sign * turns };
    case 'B':
      return { face, axis: new THREE.Vector3(0, 0, -1), angle: (-Math.PI / 2) * sign * turns };
  }
}

function getStickerColorFromState(
  state: CubeStateMap,
  x: number,
  y: number,
  z: number,
  face: FaceId,
): CubeColor {
  switch (face) {
    case 'U':
      return state.U[(z + 1) * 3 + (x + 1)];
    case 'D':
      return state.D[(1 - z) * 3 + (x + 1)];
    case 'F':
      return state.F[(1 - y) * 3 + (x + 1)];
    case 'B':
      return state.B[(1 - y) * 3 + (1 - x)];
    case 'R':
      return state.R[(1 - y) * 3 + (1 - z)];
    case 'L':
      return state.L[(1 - y) * 3 + (z + 1)];
  }
}

function createRoundedStickerGeometry(size: number, radius: number): THREE.ExtrudeGeometry {
  const half = size / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-half + radius, -half);
  shape.lineTo(half - radius, -half);
  shape.quadraticCurveTo(half, -half, half, -half + radius);
  shape.lineTo(half, half - radius);
  shape.quadraticCurveTo(half, half, half - radius, half);
  shape.lineTo(-half + radius, half);
  shape.quadraticCurveTo(-half, half, -half, half - radius);
  shape.lineTo(-half, -half + radius);
  shape.quadraticCurveTo(-half, -half, -half + radius, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.025,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  geo.center();
  return geo;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFaceIndicatorRing(colorHex: number): THREE.Group {
  const group = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(1.78, 1.88, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  group.add(ring);

  // Add subtle directional arc ticks
  const arcGeo = new THREE.RingGeometry(1.96, 2.04, 48, 1, 0, Math.PI * 1.4);
  const arcMat = new THREE.MeshBasicMaterial({
    color: 0x3b82f6,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const arc = new THREE.Mesh(arcGeo, arcMat);
  group.add(arc);

  return group;
}

const FACE_CAMERA_POSITIONS: Record<FaceId, [number, number, number]> = {
  U: [2.6, 5.4, 3.2],
  D: [2.6, -5.4, 3.2],
  R: [5.5, 2.6, 3.2],
  L: [-5.5, 2.6, 3.2],
  F: [2.6, 2.6, 5.5],
  B: [-2.6, 2.6, -5.5],
};

export const Cube3DViewport = React.forwardRef<Cube3DHandle, Cube3DViewportProps>(
  function Cube3DViewport(
    {
      cubeState,
      highlightFace = null,
      highlightDirection = null,
      speedMultiplier = 1,
      darkMode = false,
      onAnimationStateChange,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const speedRef = useRef(speedMultiplier);
    speedRef.current = speedMultiplier;

    const animCallbackRef = useRef(onAnimationStateChange);
    animCallbackRef.current = onAnimationStateChange;

    const sceneCtxRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      controls: OrbitControls;
      cubeRoot: THREE.Group;
      pivotGroup: THREE.Group;
      cubies: CubieEntry[];
      materials: Record<CubeColor, THREE.MeshPhysicalMaterial>;
      indicatorGroup: THREE.Group;
      contactShadow: THREE.Mesh;
      requestRender: () => void;
      isAnimating: boolean;
      cameraTargetPos: THREE.Vector3 | null;
      syncFromState: (state: CubeStateMap) => void;
    } | null>(null);

    // Build Three.js scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const width = container.clientWidth || 560;
      const height = container.clientHeight || 460;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(darkMode ? 0x0b0f17 : 0xf4f6f9);

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
      camera.position.set(4.5, 3.8, 5.2);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmremGenerator.dispose();

      // 3-point studio lighting
      const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x334155, 0.75);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
      keyLight.position.set(5, 8, 6);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 25;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
      rimLight.position.set(-6, 3, -5);
      scene.add(rimLight);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.enablePan = false;
      controls.minDistance = 4.6;
      controls.maxDistance = 12;

      // Ground contact shadow plane
      const shadowTex = createContactShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: darkMode ? 0.6 : 0.45,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.y = -2.28;
      scene.add(contactShadow);

      // Materials
      const bodyMaterial = new THREE.MeshPhysicalMaterial({
        color: 0x15181e,
        roughness: 0.42,
        metalness: 0.08,
        clearcoat: 0.15,
        clearcoatRoughness: 0.5,
      });

      const materials: Record<CubeColor, THREE.MeshPhysicalMaterial> = {
        W: new THREE.MeshPhysicalMaterial({
          color: 0xf8fafc,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        }),
        Y: new THREE.MeshPhysicalMaterial({
          color: 0xfacc15,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        }),
        R: new THREE.MeshPhysicalMaterial({
          color: 0xdc2626,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        }),
        O: new THREE.MeshPhysicalMaterial({
          color: 0xf97316,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        }),
        B: new THREE.MeshPhysicalMaterial({
          color: 0x2563eb,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        }),
        G: new THREE.MeshPhysicalMaterial({
          color: 0x16a34a,
          roughness: 0.16,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        }),
      };

      const cubieBodyGeo = new RoundedBoxGeometry(0.97, 0.97, 0.97, 3, 0.085);
      const stickerGeo = createRoundedStickerGeometry(0.79, 0.08);

      const cubeRoot = new THREE.Group();
      scene.add(cubeRoot);

      const pivotGroup = new THREE.Group();
      cubeRoot.add(pivotGroup);

      const indicatorGroup = createFaceIndicatorRing(0x3b82f6);
      indicatorGroup.visible = false;
      cubeRoot.add(indicatorGroup);

      const cubies: CubieEntry[] = [];

      const stickerOffset = 0.492;
      const faceConfigs: {
        face: FaceId;
        pos: [number, number, number];
        rot: [number, number, number];
      }[] = [
        { face: 'U', pos: [0, stickerOffset, 0], rot: [-Math.PI / 2, 0, 0] },
        { face: 'D', pos: [0, -stickerOffset, 0], rot: [Math.PI / 2, 0, 0] },
        { face: 'F', pos: [0, 0, stickerOffset], rot: [0, 0, 0] },
        { face: 'B', pos: [0, 0, -stickerOffset], rot: [0, Math.PI, 0] },
        { face: 'R', pos: [stickerOffset, 0, 0], rot: [0, Math.PI / 2, 0] },
        { face: 'L', pos: [-stickerOffset, 0, 0], rot: [0, -Math.PI / 2, 0] },
      ];

      for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) {
          for (let z = -1; z <= 1; z++) {
            const cubieGroup = new THREE.Group();
            cubieGroup.position.set(x * CUBIE_STEP, y * CUBIE_STEP, z * CUBIE_STEP);

            const body = new THREE.Mesh(cubieBodyGeo, bodyMaterial);
            body.castShadow = !isSoftwareGl;
            body.receiveShadow = !isSoftwareGl;
            cubieGroup.add(body);

            const stickerMeshes: Partial<Record<FaceId, THREE.Mesh>> = {};
            for (const cfg of faceConfigs) {
              const isExterior =
                (cfg.face === 'U' && y === 1) ||
                (cfg.face === 'D' && y === -1) ||
                (cfg.face === 'F' && z === 1) ||
                (cfg.face === 'B' && z === -1) ||
                (cfg.face === 'R' && x === 1) ||
                (cfg.face === 'L' && x === -1);
              if (!isExterior) continue;

              const color = getStickerColorFromState(cubeState, x, y, z, cfg.face);
              const sticker = new THREE.Mesh(stickerGeo, materials[color]);
              sticker.position.set(...cfg.pos);
              sticker.rotation.set(...cfg.rot);
              cubieGroup.add(sticker);
              stickerMeshes[cfg.face] = sticker;
            }

            cubeRoot.add(cubieGroup);
            cubies.push({
              group: cubieGroup,
              gridPos: new THREE.Vector3(x, y, z),
              stickerMeshes,
            });
          }
        }
      }

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const clock = new THREE.Clock();

      function requestRender() {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const delta = Math.min(clock.getDelta(), 0.05);
          const ctx = sceneCtxRef.current;

          if (ctx && ctx.cameraTargetPos) {
            const factor = 1 - Math.exp(-8 * delta);
            camera.position.lerp(ctx.cameraTargetPos, factor);
            if (camera.position.distanceTo(ctx.cameraTargetPos) < 0.03) {
              camera.position.copy(ctx.cameraTargetPos);
              ctx.cameraTargetPos = null;
            } else {
              renderDirty = true;
            }
          }

          const didDamp = controls.update();
          if (didDamp && controls.enableDamping) {
            renderDirty = true;
          }

          renderer.render(scene, camera);
          const done = () => {
            renderBusy = false;
            if (renderDirty && !disposed) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      }

      const syncFromState = (state: CubeStateMap) => {
        if (sceneCtxRef.current?.isAnimating) return;

        // Reset every cubie back to canonical grid positions and update sticker materials
        let idx = 0;
        for (let x = -1; x <= 1; x++) {
          for (let y = -1; y <= 1; y++) {
            for (let z = -1; z <= 1; z++) {
              const entry = cubies[idx++];
              if (!entry) continue;
              cubeRoot.attach(entry.group);
              entry.gridPos.set(x, y, z);
              entry.group.position.set(x * CUBIE_STEP, y * CUBIE_STEP, z * CUBIE_STEP);
              entry.group.quaternion.identity();

              // Rebuild stickers if needed or reassign materials
              // Since cubies reset to identity orientation, original local faces match world faces
              for (const cfg of faceConfigs) {
                const existing = entry.stickerMeshes[cfg.face];
                const shouldExist =
                  (cfg.face === 'U' && y === 1) ||
                  (cfg.face === 'D' && y === -1) ||
                  (cfg.face === 'F' && z === 1) ||
                  (cfg.face === 'B' && z === -1) ||
                  (cfg.face === 'R' && x === 1) ||
                  (cfg.face === 'L' && x === -1);

                if (shouldExist && existing) {
                  const color = getStickerColorFromState(state, x, y, z, cfg.face);
                  existing.material = materials[color];
                }
              }
            }
          }
        }
        requestRender();
      };

      sceneCtxRef.current = {
        scene,
        camera,
        renderer,
        controls,
        cubeRoot,
        pivotGroup,
        cubies,
        materials,
        indicatorGroup,
        contactShadow,
        requestRender,
        isAnimating: false,
        cameraTargetPos: null,
        syncFromState,
      };

      controls.addEventListener('start', () => {
        if (sceneCtxRef.current) {
          sceneCtxRef.current.cameraTargetPos = null;
        }
      });
      controls.addEventListener('change', () => requestRender());

      const resizeObserver = new ResizeObserver(() => {
        if (!container || disposed) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        }
      });
      resizeObserver.observe(container);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
      };
      const handleContextRestored = () => {
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        controls.dispose();
        cubieBodyGeo.dispose();
        stickerGeo.dispose();
        shadowGeo.dispose();
        shadowTex.dispose();
        shadowMat.dispose();
        bodyMaterial.dispose();
        Object.values(materials).forEach((m) => m.dispose());
        envTex.dispose();
        renderer.dispose();
        sceneCtxRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Update theme colors smoothly
    useEffect(() => {
      const ctx = sceneCtxRef.current;
      if (!ctx) return;
      ctx.scene.background = new THREE.Color(darkMode ? 0x0b0f17 : 0xf4f6f9);
      (ctx.contactShadow.material as THREE.MeshBasicMaterial).opacity = darkMode ? 0.65 : 0.42;
      ctx.requestRender();
    }, [darkMode]);

    // Sync cube stickers whenever cubeState updates
    useEffect(() => {
      const ctx = sceneCtxRef.current;
      if (!ctx) return;
      ctx.syncFromState(cubeState);
    }, [cubeState]);

    // Position face highlight ring
    useEffect(() => {
      const ctx = sceneCtxRef.current;
      if (!ctx) return;
      if (!highlightFace) {
        ctx.indicatorGroup.visible = false;
        ctx.requestRender();
        return;
      }

      ctx.indicatorGroup.visible = true;
      const offset = 1.62;
      ctx.indicatorGroup.rotation.set(0, 0, 0);

      switch (highlightFace) {
        case 'U':
          ctx.indicatorGroup.position.set(0, offset, 0);
          ctx.indicatorGroup.rotation.set(-Math.PI / 2, 0, 0);
          break;
        case 'D':
          ctx.indicatorGroup.position.set(0, -offset, 0);
          ctx.indicatorGroup.rotation.set(Math.PI / 2, 0, 0);
          break;
        case 'F':
          ctx.indicatorGroup.position.set(0, 0, offset);
          ctx.indicatorGroup.rotation.set(0, 0, 0);
          break;
        case 'B':
          ctx.indicatorGroup.position.set(0, 0, -offset);
          ctx.indicatorGroup.rotation.set(0, Math.PI, 0);
          break;
        case 'R':
          ctx.indicatorGroup.position.set(offset, 0, 0);
          ctx.indicatorGroup.rotation.set(0, Math.PI / 2, 0);
          break;
        case 'L':
          ctx.indicatorGroup.position.set(-offset, 0, 0);
          ctx.indicatorGroup.rotation.set(0, -Math.PI / 2, 0);
          break;
      }

      if (highlightDirection === 'CCW') {
        ctx.indicatorGroup.scale.set(-1, 1, 1);
      } else {
        ctx.indicatorGroup.scale.set(1, 1, 1);
      }
      ctx.requestRender();
    }, [highlightFace, highlightDirection]);

    useImperativeHandle(ref, () => ({
      resetCamera() {
        const ctx = sceneCtxRef.current;
        if (!ctx) return;
        ctx.cameraTargetPos = new THREE.Vector3(4.5, 3.8, 5.2);
        ctx.requestRender();
      },
      focusFace(face: FaceId) {
        const ctx = sceneCtxRef.current;
        if (!ctx) return;
        const [x, y, z] = FACE_CAMERA_POSITIONS[face];
        ctx.cameraTargetPos = new THREE.Vector3(x, y, z);
        ctx.requestRender();
      },
      animateMove(notation: string, reverse = false): Promise<void> {
        return new Promise((resolve) => {
          const ctx = sceneCtxRef.current;
          if (!ctx || ctx.isAnimating) {
            resolve();
            return;
          }

          ctx.isAnimating = true;
          animCallbackRef.current?.(true);

          const { face, axis, angle } = getMoveTransform(notation, reverse);

          // Select active 9 cubies matching face coordinate
          const activeCubies = ctx.cubies.filter((c) => {
            const p = c.gridPos;
            if (face === 'R') return Math.round(p.x) === 1;
            if (face === 'L') return Math.round(p.x) === -1;
            if (face === 'U') return Math.round(p.y) === 1;
            if (face === 'D') return Math.round(p.y) === -1;
            if (face === 'F') return Math.round(p.z) === 1;
            if (face === 'B') return Math.round(p.z) === -1;
            return false;
          });

          ctx.pivotGroup.position.set(0, 0, 0);
          ctx.pivotGroup.quaternion.identity();
          for (const c of activeCubies) {
            ctx.pivotGroup.attach(c.group);
          }

          const baseDuration = Math.abs(angle) > Math.PI * 0.75 ? 540 : 380;
          const duration = baseDuration / Math.max(0.25, speedRef.current);
          const startTime = performance.now();

          const step = (now: number) => {
            const elapsed = now - startTime;
            const rawT = Math.min(1, elapsed / duration);
            // Smooth cubic ease-in-out
            const eased =
              rawT < 0.5
                ? 4 * rawT * rawT * rawT
                : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

            ctx.pivotGroup.quaternion.setFromAxisAngle(axis, angle * eased);
            ctx.renderer.render(ctx.scene, ctx.camera);

            if (rawT < 1) {
              requestAnimationFrame(step);
            } else {
              ctx.pivotGroup.quaternion.setFromAxisAngle(axis, angle);
              ctx.pivotGroup.updateMatrixWorld(true);

              for (const c of activeCubies) {
                ctx.cubeRoot.attach(c.group);
                // Update logical gridPos without floating-point drift
                c.gridPos.applyAxisAngle(axis, angle);
                c.gridPos.set(
                  Math.round(c.gridPos.x),
                  Math.round(c.gridPos.y),
                  Math.round(c.gridPos.z),
                );
                c.group.position.set(
                  c.gridPos.x * CUBIE_STEP,
                  c.gridPos.y * CUBIE_STEP,
                  c.gridPos.z * CUBIE_STEP,
                );
              }

              ctx.pivotGroup.quaternion.identity();
              ctx.isAnimating = false;
              animCallbackRef.current?.(false);
              ctx.requestRender();
              resolve();
            }
          };

          requestAnimationFrame(step);
        });
      },
    }));

    return (
      <div className="relative w-full h-full min-h-[360px]">
        <div
          ref={mountRef}
          className="w-full h-full cursor-grab active:cursor-grabbing select-none"
          aria-label="Interactive 3D Rubik's Cube viewport"
        />
      </div>
    );
  },
);
