"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { paintStamp, type StampDesign } from "./stamp-art";
import { FlatStampScene } from "./stamp-scene-flat";
import styles from "./reading-passport.module.css";

export type StampSceneProps = { design: StampDesign; pressId: number; saved: boolean; reducedMotion?: boolean };

export default function StampScene({ design, pressId, saved, reducedMotion = false }: StampSceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const inputs = useRef({ design, pressId, saved });
  const update = useRef<(() => void) | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  inputs.current = { design, pressId, saved };

  useEffect(() => {
    if (unavailable || reducedMotion || !host.current) return;
    const container = host.current;
    // Own a fresh canvas per effect. React StrictMode immediately restarts
    // effects, so a deliberately lost old context must not poison a new one.
    const element = document.createElement("canvas");
    element.className = styles.canvas;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: element, antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      setUnavailable(true);
      return;
    }
    container.appendChild(element);
    let disposed = false;
    let frame = 0;
    let startedAt: number | null = null;
    let previousPress = inputs.current.pressId;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const geometry = <T extends THREE.BufferGeometry>(value: T) => { geometries.add(value); return value; };
    const material = <T extends THREE.Material>(value: T) => { materials.add(value); return value; };
    const texture = (value: THREE.Texture) => { textures.add(value); value.colorSpace = THREE.SRGBColorSpace; return value; };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, .1, 30);
    camera.position.set(3.7, 4.2, 5.6);
    camera.lookAt(0, .65, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    scene.add(new THREE.HemisphereLight(0xfffbef, 0xa09b87, 2.9));
    const light = new THREE.DirectionalLight(0xffefce, 4);
    light.position.set(-3, 6, 4);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.left = light.shadow.camera.bottom = -4;
    light.shadow.camera.right = light.shadow.camera.top = 4;
    light.shadow.normalBias = .04;
    light.shadow.bias = -.0002;
    scene.add(light);

    const woodCanvas = document.createElement("canvas");
    woodCanvas.width = 256; woodCanvas.height = 256;
    const woodContext = woodCanvas.getContext("2d");
    if (woodContext) {
      woodContext.fillStyle = "#b77b40"; woodContext.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 65; i++) {
        woodContext.strokeStyle = `rgba(81,40,12,${.04 + (i % 7) * .01})`;
        woodContext.lineWidth = .6 + (i % 3) * .6;
        woodContext.beginPath();
        for (let y = 0; y <= 256; y += 8) {
          const x = i * 4 + Math.sin(y / 70 + i * .6) * 5;
          if (y === 0) woodContext.moveTo(x, y); else woodContext.lineTo(x, y);
        }
        woodContext.stroke();
      }
    }
    const woodMap = texture(new THREE.CanvasTexture(woodCanvas));
    const wood = material(new THREE.MeshStandardMaterial({ map: woodMap, roughness: .5, metalness: 0 }));
    const rim = material(new THREE.MeshStandardMaterial({ color: 0x87562e, roughness: .6 }));
    const rubber = material(new THREE.MeshStandardMaterial({ color: 0x293c42, roughness: .95 }));
    const paperMaterial = material(new THREE.MeshStandardMaterial({ color: 0xfffcf4, roughness: 1 }));
    const shadowMaterial = material(new THREE.ShadowMaterial({ opacity: .16 }));
    const ground = new THREE.Mesh(geometry(new THREE.PlaneGeometry(20, 20)), shadowMaterial);
    ground.rotation.x = -Math.PI / 2; ground.position.y = -.035; ground.receiveShadow = true; scene.add(ground);
    const paper = new THREE.Mesh(geometry(new THREE.BoxGeometry(3.5, .055, 2.5)), paperMaterial);
    paper.position.y = .005; paper.receiveShadow = true; paper.castShadow = true; paper.rotation.y = -.09; scene.add(paper);
    const paperEdge = new THREE.LineSegments(
      geometry(new THREE.EdgesGeometry(paper.geometry)),
      material(new THREE.LineBasicMaterial({ color: 0xd5c8b2, transparent: true, opacity: .35 })),
    );
    paperEdge.position.copy(paper.position); paperEdge.rotation.copy(paper.rotation); scene.add(paperEdge);

    const stamp = new THREE.Group();
    stamp.position.set(.18, .7, -.06);
    const base = new THREE.Mesh(geometry(new THREE.CylinderGeometry(.61, .65, .23, 64)), wood);
    base.position.y = .15; base.castShadow = true; stamp.add(base);
    const lowerRim = new THREE.Mesh(geometry(new THREE.CylinderGeometry(.65, .65, .055, 64)), rim);
    lowerRim.position.y = .055; lowerRim.castShadow = true; stamp.add(lowerRim);
    const foot = new THREE.Mesh(geometry(new THREE.CylinderGeometry(.6, .6, .035, 64)), rubber);
    foot.position.y = .011; stamp.add(foot);
    const points = [[.31,.255],[.29,.32],[.21,.41],[.17,.58],[.17,.79],[.23,.97],[.34,1.09],[.39,1.22],[.36,1.37],[.24,1.47],[0,1.5]].map(([x,y]) => new THREE.Vector2(x,y));
    const handle = new THREE.Mesh(geometry(new THREE.LatheGeometry(points, 64)), wood);
    handle.castShadow = true; handle.receiveShadow = true; stamp.add(handle);
    scene.add(stamp);

    const inkCanvas = document.createElement("canvas"); inkCanvas.width = inkCanvas.height = 512;
    const inkContext = inkCanvas.getContext("2d");
    const inkMap = texture(new THREE.CanvasTexture(inkCanvas));
    const inkMaterial = material(new THREE.MeshBasicMaterial({ map: inkMap, transparent: true, depthWrite: false, opacity: .9, toneMapped: false }));
    const ink = new THREE.Mesh(geometry(new THREE.PlaneGeometry(1.28, 1.28)), inkMaterial);
    ink.rotation.x = -Math.PI / 2; ink.position.set(.18, .036, -.06); ink.rotation.z = -.12;
    ink.visible = inputs.current.saved; scene.add(ink);
    let painted: StampDesign | null = null;

    function draw(time = performance.now()) {
      if (disposed) return;
      frame = 0;
      const current = inputs.current;
      if (painted !== current.design && inkContext) {
        paintStamp(inkContext, current.design); inkMap.needsUpdate = true; painted = current.design;
      }
      if (current.pressId !== previousPress) { previousPress = current.pressId; startedAt = time; }
      const elapsed = startedAt === null ? 1 : Math.min(1, (time - startedAt) / 780);
      let elevation = .7;
      if (startedAt !== null) {
        if (elapsed < .36) { const t = elapsed / .36; elevation = .7 - .66 * (1 - Math.pow(1 - t, 3)); }
        else if (elapsed < .5) elevation = .04;
        else { const t = (elapsed - .5) / .5; elevation = .04 + .66 * (1 - Math.pow(1 - t, 3)); }
      }
      stamp.position.y = elevation;
      stamp.rotation.z = -.12 * Math.max(0, (elevation - .04) / .66);
      ink.visible = current.saved && (startedAt === null || elapsed >= .36);
      renderer.render(scene, camera);
      if (startedAt !== null && elapsed < 1 && !document.hidden) frame = requestAnimationFrame(draw);
      else if (elapsed >= 1) startedAt = null;
    }
    function invalidate() { if (!frame && !disposed && !document.hidden) frame = requestAnimationFrame(draw); }
    function resize() {
      if (!host.current || disposed) return;
      const { width, height } = host.current.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix(); invalidate();
    }
    function visibility() {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; startedAt = null; }
      else invalidate();
    }
    function contextLost(event: Event) { event.preventDefault(); if (!disposed) setUnavailable(true); }
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    element.addEventListener("webglcontextlost", contextLost);
    document.addEventListener("visibilitychange", visibility);
    update.current = invalidate;
    resize();
    return () => {
      disposed = true; cancelAnimationFrame(frame); update.current = null;
      observer.disconnect(); element.removeEventListener("webglcontextlost", contextLost);
      document.removeEventListener("visibilitychange", visibility);
      for (const item of geometries) item.dispose();
      for (const item of materials) item.dispose();
      for (const item of textures) item.dispose();
      light.shadow.map?.dispose(); renderer.renderLists.dispose(); renderer.dispose(); renderer.forceContextLoss();
      element.remove();
      scene.clear();
    };
  }, [unavailable, reducedMotion]);

  useEffect(() => { update.current?.(); }, [design, pressId, saved]);
  if (unavailable || reducedMotion) return <FlatStampScene design={design} saved={saved} />;
  return <div ref={host} className={styles.scene} aria-hidden="true" />;
}
