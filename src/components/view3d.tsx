"use client";
// 3D view of the same model as the drawings. It draws only when something
// changes, and falls back to a message if the device cannot show 3D.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { pitchedRoof, planting, solids, type Material } from "@/drawings/solid";
import type { BuildingModel } from "@/model/schema";
import { useDark } from "./theme-toggle";

const COLOR: Record<Material, string> = {
  outer: "#d9c3a3", outerAlt: "#f1ece1", timber: "#a8744a", inner: "#f6f3ec", slab: "#c9a987", wet: "#b9c9cc", glass: "#8fb4c4", roof: "#8b8a84", green: "#86a565", parking: "#a5a39c", terrace: "#c9b79b",
  trim: "#faf7f0", frame: "#38393a", door: "#7a4a2c", stone: "#9b9081", path: "#cfc5b2", car: "#7f96a8", tyre: "#25282b",
  wood: "#a97b50", fabric: "#7d8f8a", soft: "#e9e1d3", white: "#fbfaf7", rug: "#c9b8a0", dark: "#3a3d40",
};
const SHINE: Partial<Record<Material, { roughness: number; metalness?: number }>> = { glass: { roughness: 0.12, metalness: 0.35 }, car: { roughness: 0.35, metalness: 0.4 }, frame: { roughness: 0.5 } };

/** Rows of roof tiles, drawn once into a small picture that repeats. */
function tiles(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 5; i++) { const x = i * 32 - (row % 2) * 16, y = row * 32, s = 222 + ((row * 7 + i * 13) % 5) * 7; g.fillStyle = `rgb(${s},${s},${s})`; g.fillRect(x + 1, y, 30, 28); g.fillStyle = "rgba(40,20,10,.38)"; g.fillRect(x, y + 28, 32, 4); g.fillRect(x, y, 1.5, 32); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function sky(dark: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d")!, f = g.createLinearGradient(0, 0, 0, 256);
  for (const [at, col] of dark ? [[0, "#101c2a"], [0.22, "#4a5a5c"], [1, "#4a5a5c"]] as const : [[0, "#86b6dc"], [0.22, "#dbe8ee"], [1, "#eef0e6"]] as const) f.addColorStop(at, col);
  g.fillStyle = f; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Triangles in plan coordinates to a mesh shape, with tile rows running level along each slope. */
function surface(v: number[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < v.length; i += 9) {
    const p = [0, 3, 6].map((k) => [v[i + k], v[i + k + 2], v[i + k + 1]] as const);
    a.set(...p[0]); b.set(...p[1]).sub(a); c.set(...p[2]).sub(a); const n = b.cross(c).normalize(), run = Math.max(0.2, Math.hypot(n.x, n.z));
    for (const q of p) { pos.push(...q); uv.push((Math.abs(n.x) > Math.abs(n.z) ? q[2] : q[0]) / 1.4, q[1] / run / 1.4); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}

export default function View3D({ model, topIndex, label }: { model: BuildingModel; topIndex: number; label: string }) {
  const host = useRef<HTMLDivElement>(null), api = useRef<{ scene: THREE.Scene; draw: () => void; fit: (s: THREE.Vector3, above?: boolean) => void; spin: (a: number) => void; zoom: (k: number) => void } | null>(null);
  const dark = useDark(), [failed, setFailed] = useState(false), [inside, setInside] = useState(false), frame = useRef("");
  useEffect(() => {
    const el = host.current!; let gl: THREE.WebGLRenderer;
    try { gl = new THREE.WebGLRenderer({ antialias: true }); } catch { queueMicrotask(() => setFailed(true)); return; }
    gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping; el.append(gl.domElement); gl.domElement.setAttribute("aria-hidden", "true");
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.5, 4000), ctl = new OrbitControls(cam, gl.domElement);
    ctl.maxPolarAngle = Math.PI / 2 - 0.03; let queued = 0;
    const draw = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; gl.render(scene, cam); }); };
    ctl.addEventListener("change", draw);
    const size = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; gl.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(); }); size.observe(el);
    const move = (fn: (v: THREE.Vector3) => void) => { const v = cam.position.clone().sub(ctl.target); fn(v); cam.position.copy(ctl.target).add(v); ctl.update(); draw(); };
    api.current = { scene, draw, spin: (a) => move((v) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), a)), zoom: (k) => move((v) => v.multiplyScalar(k)), fit: (s, above) => { const r = Math.max(s.x, s.z, s.y * 1.5) + 4; ctl.target.set(0, s.y * 0.42, 0); cam.position.set(-r * (above ? 0.35 : 0.72), above ? r * 1.35 : s.y * 0.5 + r * 0.32, r * (above ? 1.05 : 1.4)); ctl.update(); draw(); } };
    return () => { size.disconnect(); ctl.dispose(); cancelAnimationFrame(queued); gl.dispose(); gl.domElement.remove(); api.current = null; };
  }, []);
  useEffect(() => {
    const a = api.current; if (!a) return;
    const { scene } = a, group = new THREE.Group(), trash: { dispose(): void }[] = [], shownTop = inside ? topIndex : 99;
    const g = model.levels.reduce((x, y) => (y.width > x.width ? y : x)), top = Math.max(...model.levels.filter((l) => l.index <= shownTop).map((l) => l.elevation + l.height)), full = Math.max(...model.levels.map((l) => l.elevation + l.height));
    const air = sky(dark); trash.push(air); scene.background = air;
    const boxes = solids(model, shownTop, inside), unit = new THREE.BoxGeometry(1, 1, 1), M = new THREE.Matrix4(); trash.push(unit);
    for (const m of new Set(boxes.map((b) => b.m))) {
      const list = boxes.filter((b) => b.m === m), mat = new THREE.MeshStandardMaterial({ color: COLOR[m], roughness: 0.92, ...SHINE[m], ...(m === "glass" ? { transparent: true, opacity: 0.55 } : {}) }), mesh = new THREE.InstancedMesh(unit, mat, list.length);
      list.forEach((b, i) => mesh.setMatrixAt(i, M.makeScale(b.w, b.h, b.d).setPosition(b.x + b.w / 2, b.z + b.h / 2, b.y + b.d / 2)));
      mesh.castShadow = m !== "glass"; mesh.receiveShadow = true; trash.push(mat, mesh); group.add(mesh);
    }
    const pitch = inside ? { roof: [], wall: [] } : pitchedRoof(model, shownTop);
    if (pitch.roof.length) {
      const geo = surface(pitch.roof), map = tiles(), mat = new THREE.MeshStandardMaterial({ color: "#a65f42", map, roughness: 0.95, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; trash.push(geo, map, mat); group.add(mesh);
    }
    if (pitch.wall.length) { const geo = surface(pitch.wall), mat = new THREE.MeshStandardMaterial({ color: COLOR[model.levels.some((l) => l.index > 0) ? "outerAlt" : "outer"], roughness: 0.92, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; trash.push(geo, mat); group.add(mesh); }
    if (shownTop >= 0) {
      const plants = planting(model), leaf = new THREE.IcosahedronGeometry(1, 2), stem = new THREE.CylinderGeometry(0.09, 0.14, 1, 7), bark = new THREE.MeshStandardMaterial({ color: "#6d5340", roughness: 1 }), leaves = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, flatShading: true });
      const trees = plants.filter((p) => p.tree), blobs: [number, number, number, number, string][] = [], greens = ["#5f7f45", "#6f8f4e", "#557541", "#7c9a58"];
      plants.forEach((p, i) => { const c = greens[i % 4]; if (!p.tree) { blobs.push([p.x, p.r * 0.6, p.y, p.r, c]); return; } const y = p.h + p.r * 0.6; blobs.push([p.x, y, p.y, p.r, c], [p.x + p.r * 0.6, y - p.r * 0.25, p.y + p.r * 0.25, p.r * 0.68, greens[(i + 1) % 4]], [p.x - p.r * 0.55, y - p.r * 0.1, p.y - p.r * 0.3, p.r * 0.72, greens[(i + 2) % 4]], [p.x + p.r * 0.05, y + p.r * 0.55, p.y - p.r * 0.1, p.r * 0.66, c]); });
      const crown = new THREE.InstancedMesh(leaf, leaves, blobs.length), trunk = new THREE.InstancedMesh(stem, bark, trees.length), col = new THREE.Color();
      blobs.forEach(([x, y, z, r, c], i) => { crown.setMatrixAt(i, M.makeScale(r, r * 0.88, r).setPosition(x, y, z)); crown.setColorAt(i, col.set(c)); });
      trees.forEach((p, i) => trunk.setMatrixAt(i, M.makeScale(1, p.h + 0.6, 1).setPosition(p.x, (p.h + 0.6) / 2 - 0.2, p.y)));
      crown.castShadow = trunk.castShadow = crown.receiveShadow = true; trash.push(leaf, stem, bark, leaves, crown, trunk); group.add(crown, trunk);
    }
    group.position.set(-g.width / 2, 0, -g.depth / 2); scene.add(group);
    const span = Math.max(g.width, g.depth, full) + 8, extra: THREE.Object3D[] = [];
    if (shownTop >= 0) { const geo = new THREE.CircleGeometry(span * 9, 64), mat = new THREE.MeshStandardMaterial({ color: dark ? "#56693f" : "#93a96d", roughness: 1 }), land = new THREE.Mesh(geo, mat); land.rotation.x = -Math.PI / 2; land.position.y = -0.1; land.receiveShadow = true; trash.push(geo, mat); extra.push(land); }
    scene.fog = new THREE.Fog(dark ? "#4a5a5c" : "#dbe8ee", span * 3, span * 10);
    const sun = new THREE.DirectionalLight("#ffe9c9", dark ? 2 : 3.4); sun.position.set(-span * 0.95, span * 1.15, span * 0.9); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -span * 1.1, right: span * 1.1, top: span * 1.1, bottom: -span * 1.1, near: 0.5, far: span * 5 }); trash.push(sun);
    extra.push(sun, new THREE.HemisphereLight("#dfeefc", "#a59a80", dark ? 1.3 : 2)); scene.add(...extra);
    // Keep the user's viewpoint unless the building's size changed.
    const shape = `${g.width.toFixed(0)}|${g.depth.toFixed(0)}|${model.levels.length}|${inside}`; if (frame.current !== shape) { frame.current = shape; a.fit(new THREE.Vector3(g.width, Math.max(top, 3), g.depth), inside); } else a.draw();
    return () => { scene.remove(group, ...extra); trash.forEach((t) => t.dispose()); };
  }, [model, topIndex, dark, inside]);
  if (failed) return <p className="note warn">This device or browser cannot show 3D. The plans and elevations show the same design.</p>;
  return <div className="col"><div ref={host} className="view3d" role="img" aria-label={label} /><div className="row"><button type="button" className="btn" aria-pressed={inside} onClick={() => setInside(!inside)}>Look inside</button><button type="button" className="btn" onClick={() => api.current?.spin(0.35)}>Turn left</button><button type="button" className="btn" onClick={() => api.current?.spin(-0.35)}>Turn right</button><button type="button" className="btn" onClick={() => api.current?.zoom(0.8)}>Closer</button><button type="button" className="btn" onClick={() => api.current?.zoom(1.25)}>Further</button><span className="small muted">Colours, furniture and planting are for the picture only. No materials are chosen.</span></div></div>;
}
