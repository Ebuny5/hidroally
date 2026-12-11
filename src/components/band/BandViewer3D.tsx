import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Eye, RotateCcw, ShieldAlert, ZoomIn, ZoomOut } from 'lucide-react';
import type { BiometricReading } from '@/features/band/bandSimulation';

interface BandViewer3DProps {
  reading: BiometricReading;
}

const HOME_CAMERA: [number, number, number] = [4.2, 2.8, 4.5];
const BASE_FOV = 36;
const WIDE_ASPECT = 1.6;
/** Narrow or tall views widen the lens so the whole band stays in frame. */
const fovFor = (aspect: number) =>
  aspect >= WIDE_ASPECT ? BASE_FOV : THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2)) * WIDE_ASPECT) / aspect));
const toolButton =
  'flex min-h-14 min-w-14 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-sm font-medium text-band-soft transition-colors hover:bg-band-edge/70 hover:text-band-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-band-teal';
const zoomButton =
  'flex h-14 w-14 items-center justify-center rounded-xl border border-band-edge/80 bg-band-panel/90 text-band-teal shadow-lg backdrop-blur-md transition-colors hover:bg-band-edge focus-visible:outline focus-visible:outline-2 focus-visible:outline-band-teal';

/**
 * Outside view of the band only: the housing, display and strap.
 * Nothing inside the casing or on the skin side is modelled, and the camera cannot go underneath.
 */
export default function BandViewer3D({ reading }: BandViewer3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const oledCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const oledTextureRef = useRef<THREE.CanvasTexture | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const targetCamPosRef = useRef<THREE.Vector3 | null>(null);
  const targetLookAtRef = useRef<THREE.Vector3 | null>(null);
  const [unsupported, setUnsupported] = useState(false);

  const drawDisplay = useCallback((current: BiometricReading) => {
    if (!oledCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      oledCanvasRef.current = c;
    }
    const canvas = oledCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#05070B';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.05)';
    for (let y = 0; y < canvas.height; y += 4) ctx.fillRect(0, y, canvas.width, 1);

    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#0EA5E9';
    ctx.fillText('GIFTOVATE', 28, 42);
    ctx.font = '500 18px monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('98%', 440, 42);

    ctx.strokeStyle = 'rgba(14, 165, 233, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(28, 56);
    ctx.lineTo(484, 56);
    ctx.stroke();

    const critical = current.surgeLevel === 'critical';
    const raised = current.surgeLevel !== 'normal';
    ctx.font = '700 74px monospace';
    ctx.fillStyle = critical ? '#EF4444' : '#F8FAFC';
    ctx.fillText(`${current.heartRate}`, 28, 145);
    ctx.font = '600 20px monospace';
    ctx.fillStyle = '#0EA5E9';
    ctx.fillText('BPM', 155, 115);

    ctx.font = '700 74px monospace';
    ctx.fillStyle = raised ? '#F59E0B' : '#14B8A6';
    ctx.fillText(current.edaConductance.toFixed(1), 260, 145);
    ctx.font = '600 20px monospace';
    ctx.fillStyle = '#14B8A6';
    ctx.fillText('μS', 440, 115);

    if (raised) {
      ctx.fillStyle = critical ? '#EF4444' : '#F59E0B';
      ctx.fillRect(28, 175, 456, 52);
      ctx.font = '700 24px monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText(critical ? 'ALERT: SWEAT SURGE' : 'RISING: STAY READY', 110, 210);
    } else {
      ctx.fillStyle = 'rgba(20, 184, 166, 0.15)';
      ctx.strokeStyle = 'rgba(20, 184, 166, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(28, 175, 456, 52);
      ctx.strokeRect(28, 175, 456, 52);
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillStyle = '#2DD4BF';
      ctx.fillText('STATUS: BASELINE NOMINAL', 95, 209);
    }

    if (oledTextureRef.current) oledTextureRef.current.needsUpdate = true;
  }, []);

  useEffect(() => { drawDisplay(reading); }, [reading, drawDisplay]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
    } catch {
      setUnsupported(true);
      return;
    }

    const width = container.clientWidth || 600;
    const height = container.clientHeight || 400;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080c14);
    scene.fog = new THREE.FogExp2(0x080c14, 0.06);

    const camera = new THREE.PerspectiveCamera(fovFor(width / height), width / height, 0.1, 100);
    camera.position.set(...HOME_CAMERA);
    cameraRef.current = camera;

    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.enablePan = false;
    controls.minDistance = 3;
    controls.maxDistance = 11;
    controls.rotateSpeed = 0.85;
    controls.minPolarAngle = 0.1;
    controls.maxPolarAngle = Math.PI * 0.5; // never below the band
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const keyLight = new THREE.DirectionalLight(0xfff8f0, 2.6);
    keyLight.position.set(5, 7, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0001;
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    fillLight.position.set(-6, -2, -4);
    scene.add(fillLight);
    const topSpot = new THREE.SpotLight(0xffffff, 1.8, 15, Math.PI / 4, 0.4);
    topSpot.position.set(0, 6, 0);
    scene.add(topSpot);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(128, 128, 10, 128, 128, 120);
      grad.addColorStop(0, 'rgba(0,0,0,0.8)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.3)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 256, 256);
    }
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }),
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = -2.2;
    scene.add(shadowMesh);

    const band = new THREE.Group();
    scene.add(band);

    if (!oledCanvasRef.current) drawDisplay(reading);
    const oledTex = new THREE.CanvasTexture(oledCanvasRef.current!);
    oledTex.colorSpace = THREE.SRGBColorSpace;
    oledTextureRef.current = oledTex;

    const graphite = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.35, metalness: 0.25 });
    const accent = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.25, metalness: 0.85 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.75, metalness: 0.05 });

    // Display housing
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.3, 36), graphite);
    bezel.position.y = 1.05;
    bezel.castShadow = true;
    band.add(bezel);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.035, 16, 48), accent);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.12;
    band.add(ring);

    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.85), new THREE.MeshBasicMaterial({ map: oledTex, transparent: true }));
    screen.rotation.x = -Math.PI / 2;
    screen.position.y = 1.21;
    band.add(screen);

    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 1.02, 0.05, 36),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 0.92, opacity: 1, transparent: true, roughness: 0.05, ior: 1.52 }),
    );
    glass.position.y = 1.23;
    band.add(glass);

    // Closed lower casing (outer shell only)
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.05, 0.38, 36), graphite);
    lower.position.y = -1.0;
    lower.castShadow = true;
    band.add(lower);

    // Strap
    const radiusX = 1.85;
    const radiusY = 1.35;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 64; i++) {
      const theta = (i / 64) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(theta) * radiusX, Math.sin(theta) * radiusY, 0));
    }
    const strap = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 72, 0.38, 16, true), strapMat);
    strap.castShadow = true;
    strap.receiveShadow = true;
    band.add(strap);

    const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 28), graphite);
    clasp.rotation.x = Math.PI / 2;
    clasp.position.set(0.1, -1.35, 0.42);
    band.add(clasp);

    const holeMat = new THREE.MeshBasicMaterial({ color: 0x0a0e17 });
    for (let i = -3; i <= 3; i++) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), holeMat);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(i * 0.22 - 0.3, -1.35, 0.42);
      band.add(hole);
    }

    let frame = 0;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      if (targetCamPosRef.current) {
        camera.position.lerp(targetCamPosRef.current, 0.08);
        if (targetLookAtRef.current) controls.target.lerp(targetLookAtRef.current, 0.08);
        if (camera.position.distanceTo(targetCamPosRef.current) < 0.03) {
          targetCamPosRef.current = null;
          targetLookAtRef.current = null;
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resize = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.fov = fovFor(w / h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resize.observe(container);

    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      controls.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => {
          (material as THREE.MeshBasicMaterial).map?.dispose();
          material.dispose();
        });
      });
      renderer.dispose();
      renderer.domElement.remove();
      oledTextureRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
    };
    // The scene is built once; the display texture is redrawn by the effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moveCamera = (position: [number, number, number], lookAt: [number, number, number]) => {
    targetCamPosRef.current = new THREE.Vector3(...position);
    targetLookAtRef.current = new THREE.Vector3(...lookAt);
  };

  const zoom = (delta: number) => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    targetCamPosRef.current = null;
    const offset = camera.position.clone().sub(controls.target);
    const distance = THREE.MathUtils.clamp(offset.length() - delta, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
  };

  return (
    <div className="relative h-full w-full select-none overflow-hidden bg-band-void" data-testid="band-viewer">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {unsupported && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-band-soft">
          The 3D view isn't available on this device. The live readings below still work.
        </div>
      )}

      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col gap-1.5 pr-20">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-band-teal motion-safe:animate-pulse" />
          <span className="font-mono text-xs font-medium uppercase tracking-wider text-band-teal">3D digital twin · Active</span>
        </div>
        <div className="text-sm font-semibold tracking-tight text-band-ink">Giftovate Band</div>
        <div className="text-xs text-band-mute">Drag to turn it around</div>
      </div>

      {!unsupported && (
        <div className="absolute right-4 top-4 z-20 flex flex-col gap-2">
          <button type="button" onClick={() => zoom(1)} className={zoomButton} aria-label="Zoom in"><ZoomIn className="h-5 w-5" /></button>
          <button type="button" onClick={() => zoom(-1)} className={zoomButton} aria-label="Zoom out"><ZoomOut className="h-5 w-5" /></button>
        </div>
      )}

      {reading.surgeLevel === 'critical' && (
        <div className="pointer-events-none absolute bottom-24 left-4 z-10 flex items-center gap-2 rounded-lg border border-band-rose/40 bg-band-deep/85 px-3 py-2 backdrop-blur-md">
          <ShieldAlert className="h-4 w-4 text-band-rose" />
          <div className="font-mono text-xs text-band-ink">Band vibrating · sweat surge</div>
        </div>
      )}

      {!unsupported && (
        <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-band-edge/80 bg-band-deep/85 p-1 shadow-2xl backdrop-blur-xl">
          <button type="button" onClick={() => moveCamera([0.1, 4.6, 2.4], [0, 0.4, 0])} className={toolButton}>
            <Eye className="h-4 w-4 text-band-teal" />
            <span>Wrist view</span>
          </button>
          <button type="button" onClick={() => moveCamera(HOME_CAMERA, [0, 0, 0])} className={toolButton}>
            <RotateCcw className="h-4 w-4 text-band-teal" />
            <span>Reset</span>
          </button>
        </div>
      )}
    </div>
  );
}
