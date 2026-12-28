"use client";
// 3D view of the same model as the drawings. It draws only when something
// changes, and falls back to a message if the device cannot show 3D.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { pitchedRoof, solids, type Material } from "@/drawings/solid";
import type { BuildingModel } from "@/model/schema";
import { useDark } from "./theme-toggle";

const COLOR: Record<Material, string> = { outer: "#e6d3b8", outerAlt: "#f3f0e9", inner: "#fafaf7", slab: "#d9d4c8", wet: "#bcd2df", glass: "#7fb0cc", roof: "#8d958f", green: "#8fae72", parking: "#a9adaa", terrace: "#d6bf9c" };
export default function View3D({ model, topIndex, label }: { model: BuildingModel; topIndex: number; label: string }) {
  const host = useRef<HTMLDivElement>(null), api = useRef<{ scene: THREE.Scene; draw: () => void; fit: (s: THREE.Vector3) => void; spin: (a: number) => void; zoom: (k: number) => void } | null>(null);
  const dark = useDark(), [failed, setFailed] = useState(false), frame = useRef("");
  useEffect(() => {
    const el = host.current!; let gl: THREE.WebGLRenderer;
    try { gl = new THREE.WebGLRenderer({ antialias: true }); } catch { queueMicrotask(() => setFailed(true)); return; }
    gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; el.append(gl.domElement); gl.domElement.setAttribute("aria-hidden", "true");
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(40, 1, 0.5, 4000), ctl = new OrbitControls(cam, gl.domElement);
    ctl.maxPolarAngle = Math.PI / 2 - 0.03; let queued = 0;
    const draw = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; gl.render(scene, cam); }); };
    ctl.addEventListener("change", draw);
    const size = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; gl.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(); }); size.observe(el);
    const move = (fn: (v: THREE.Vector3) => void) => { const v = cam.position.clone().sub(ctl.target); fn(v); cam.position.copy(ctl.target).add(v); ctl.update(); draw(); };
    api.current = { scene, draw, spin: (a) => move((v) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), a)), zoom: (k) => move((v) => v.multiplyScalar(k)), fit: (s) => { const r = Math.max(s.x, s.z, s.y * 1.3); ctl.target.set(0, s.y / 2, 0); cam.position.set(r * 0.85, s.y / 2 + r * 0.75, r * 1.35); ctl.update(); draw(); } };
    return () => { size.disconnect(); ctl.dispose(); cancelAnimationFrame(queued); gl.dispose(); gl.domElement.remove(); api.current = null; };
  }, []);
  useEffect(() => {
    const a = api.current; if (!a) return;
    const { scene } = a, group = new THREE.Group(), trash: { dispose(): void }[] = [], g = model.levels.reduce((x, y) => (y.width > x.width ? y : x)), top = Math.max(...model.levels.filter((l) => l.index <= topIndex).map((l) => l.elevation + l.height));
    scene.background = new THREE.Color(dark ? "#22343f" : "#cfe1ec");
    const boxes = solids(model, topIndex), unit = new THREE.BoxGeometry(1, 1, 1); trash.push(unit);
    for (const m of new Set(boxes.map((b) => b.m))) {
      const list = boxes.filter((b) => b.m === m), mat = new THREE.MeshLambertMaterial({ color: COLOR[m], ...(m === "glass" ? { transparent: true, opacity: 0.6 } : {}) }), mesh = new THREE.InstancedMesh(unit, mat, list.length), M = new THREE.Matrix4();
      list.forEach((b, i) => mesh.setMatrixAt(i, M.makeScale(b.w, b.h, b.d).setPosition(b.x + b.w / 2, b.z + b.h / 2, b.y + b.d / 2)));
      mesh.castShadow = m !== "glass"; mesh.receiveShadow = true; trash.push(mat, mesh); group.add(mesh);
    }
    const roof = pitchedRoof(model, topIndex);
    if (roof.length) { const geo = new THREE.BufferGeometry(), v: number[] = []; for (let i = 0; i < roof.length; i += 3) v.push(roof[i], roof[i + 2], roof[i + 1]); geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); geo.computeVertexNormals(); const mat = new THREE.MeshLambertMaterial({ color: COLOR.roof, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; trash.push(geo, mat); group.add(mesh); }
    group.position.set(-g.width / 2, 0, -g.depth / 2); scene.add(group);
    const span = Math.max(g.width, g.depth, top), extra: THREE.Object3D[] = [];
    if (topIndex >= 0) { const geo = new THREE.PlaneGeometry(span * 6, span * 6), mat = new THREE.MeshLambertMaterial({ color: dark ? "#3a4b36" : "#b9c8a4" }), land = new THREE.Mesh(geo, mat); land.rotation.x = -Math.PI / 2; land.position.y = -0.27; land.receiveShadow = true; trash.push(geo, mat); extra.push(land); }
    const sun = new THREE.DirectionalLight("#fff4e0", dark ? 1.7 : 2.4); sun.position.set(span * 0.7, span * 1.6, span * 1.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -span * 1.3, right: span * 1.3, top: span * 1.3, bottom: -span * 1.3, near: 0.5, far: span * 6 }); trash.push(sun);
    extra.push(sun, new THREE.HemisphereLight("#ffffff", "#8a8f80", dark ? 1.1 : 1.7)); scene.add(...extra);
    // Keep the user's viewpoint unless the building's size changed.
    const shape = `${g.width.toFixed(0)}|${g.depth.toFixed(0)}|${model.levels.length}`; if (frame.current !== shape) { frame.current = shape; a.fit(new THREE.Vector3(g.width, Math.max(top, 3), g.depth)); } else a.draw();
    return () => { scene.remove(group, ...extra); trash.forEach((t) => t.dispose()); };
  }, [model, topIndex, dark]);
  if (failed) return <p className="note warn">This device or browser cannot show 3D. The plans and elevations show the same design.</p>;
  return <div className="col"><div ref={host} className="view3d" role="img" aria-label={label} /><div className="row"><button type="button" className="btn" onClick={() => api.current?.spin(0.35)}>Turn left</button><button type="button" className="btn" onClick={() => api.current?.spin(-0.35)}>Turn right</button><button type="button" className="btn" onClick={() => api.current?.zoom(0.8)}>Closer</button><button type="button" className="btn" onClick={() => api.current?.zoom(1.25)}>Further</button><span className="small muted">Colours are for the picture only. No materials are chosen.</span></div></div>;
}
