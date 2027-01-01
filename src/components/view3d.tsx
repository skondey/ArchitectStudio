"use client";
// 3D view of the same model as the drawings, and a place to edit it. A click
// selects a room, wall, opening or piece of furniture. A drag moves it, and the
// drop becomes the same edit command the plan and the inspector use.
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { lookOf } from "@/drawings/look";
import { cutBoxes, groundSolids, pitchedRoof, planting, solids, type Box, type Material } from "@/drawings/solid";
import { CATALOG, finishOf, type ItemKind } from "@/model/catalog";
import type { Edit } from "@/model/edit";
import { hostWall, indexModel, isHorizontal, openingSegment, segmentLength, type Face } from "@/model/geometry";
import { itemsIn } from "@/model/furniture";
import { emptySite, type BuildingModel, type Site } from "@/model/schema";
import { ITEM_MIME } from "./selection";
import { repeatOf, textureOf } from "./textures";
import { useDark } from "./theme-toggle";

const COLOR: Record<Material, string> = {
  outer: "#d9c3a3", outerAlt: "#f1ece1", timber: "#a8744a", inner: "#f6f3ec", slab: "#c9a987", wet: "#b9c9cc", glass: "#8fb4c4", roof: "#8b8a84", green: "#86a565", parking: "#a5a39c", terrace: "#c9b79b",
  trim: "#faf7f0", frame: "#38393a", door: "#7a4a2c", stone: "#9b9081", path: "#cfc5b2", car: "#7f96a8", tyre: "#25282b",
  wood: "#a97b50", fabric: "#7d8f8a", soft: "#e9e1d3", white: "#fbfaf7", rug: "#c9b8a0", dark: "#3a3d40", metal: "#b9bdc0", leaf: "#5f7f45", mirror: "#c8d6dc", paint: "#e4dac8",
};
const SHINE: Partial<Record<Material, { roughness: number; metalness?: number }>> = { glass: { roughness: 0.08, metalness: 0.35 }, car: { roughness: 0.35, metalness: 0.4 }, frame: { roughness: 0.5 }, metal: { roughness: 0.3, metalness: 0.75 }, mirror: { roughness: 0.05, metalness: 0.7 }, white: { roughness: 0.45 } };
export type Mode3D = "outside" | "inside" | "stand" | "cut";
const MODES: [Mode3D, string][] = [["outside", "Outside"], ["inside", "Look inside"], ["stand", "Stand in the room"], ["cut", "Cut through"]];
const PRESETS: [string, [number, number, number]][] = [["Front", [0, 0.22, 1]], ["Back", [0, 0.22, -1]], ["Left", [-1, 0.22, 0]], ["Right", [1, 0.22, 0]], ["Top", [0, 1, 0.001]]];

function sky(dark: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d")!, f = g.createLinearGradient(0, 0, 0, 256);
  for (const [at, col] of dark ? [[0, "#101c2a"], [0.22, "#4a5a5c"], [1, "#4a5a5c"]] as const : [[0, "#86b6dc"], [0.22, "#dbe8ee"], [1, "#eef0e6"]] as const) f.addColorStop(at, col);
  g.fillStyle = f; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** Triangles in plan coordinates to a mesh shape, with tile rows running level along each slope. */
function surface(v: number[], repeat: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < v.length; i += 9) {
    const p = [0, 3, 6].map((k) => [v[i + k], v[i + k + 2], v[i + k + 1]] as const);
    a.set(...p[0]); b.set(...p[1]).sub(a); c.set(...p[2]).sub(a); const n = b.cross(c).normalize(), run = Math.max(0.2, Math.hypot(n.x, n.z));
    for (const q of p) { pos.push(...q); uv.push((Math.abs(n.x) > Math.abs(n.z) ? q[2] : q[0]) / repeat, q[1] / run / repeat); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
/** Many boxes as one shape. The picture on each side keeps its real size, and 12 triangles in a row belong to one box. */
function merged(list: Box[], repeat: number): THREE.BufferGeometry {
  const pos = new Float32Array(list.length * 72), nor = new Float32Array(list.length * 72), uv = new Float32Array(list.length * 48), index = new Uint32Array(list.length * 36); let p = 0, u = 0, q = 0;
  const side = (o: number[], a: number[], b: number[], n: number[], ua: (v: number[]) => [number, number]) => { const start = p / 3; for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const v = [0, 1, 2].map((k) => o[k] + a[k] * i + b[k] * j); pos.set(v, p); nor.set(n, p); p += 3; const [s, t] = ua(v); uv[u++] = s / repeat; uv[u++] = t / repeat; } index.set([start, start + 1, start + 2, start, start + 2, start + 3], q); q += 6; };
  for (const b of list) {
    const x = b.x, y = b.z, z = b.y, w = b.w, h = b.h, d = b.d, flat = (v: number[]): [number, number] => [v[0], v[2]], front = (v: number[]): [number, number] => [v[0], v[1]], end = (v: number[]): [number, number] => [v[2], v[1]];
    side([x, y, z + d], [w, 0, 0], [0, h, 0], [0, 0, 1], front); side([x + w, y, z], [-w, 0, 0], [0, h, 0], [0, 0, -1], front);
    side([x + w, y, z + d], [0, 0, -d], [0, h, 0], [1, 0, 0], end); side([x, y, z], [0, 0, d], [0, h, 0], [-1, 0, 0], end);
    side([x, y + h, z + d], [w, 0, 0], [0, 0, -d], [0, 1, 0], flat); side([x, y, z], [w, 0, 0], [0, 0, d], [0, -1, 0], flat);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}
/** The outside wall of a room and a wall lining both stand for the thing a person means to pick. */
const meaning = (ref: string) => (ref.startsWith("lining:") ? `room:${ref.slice(7)}` : ref);
const same = (ref: string | undefined, sel: string) => !!ref && (ref === sel || (sel.startsWith("face:") && ref.startsWith("face:") && ref.split(":")[1] === sel.split(":")[1]) || (sel.startsWith("wall:") && ref.startsWith("wall:") && ref.split(":").sort().join() === sel.split(":").sort().join()));

interface Api { gl: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; ctl: OrbitControls; draw: () => void; move: (fn: (v: THREE.Vector3) => void) => void }
type Grab = { ref: string; plane: THREE.Plane; from: THREE.Vector3; x: number; y: number; on: boolean; by: { x: number; y: number }; axis: "x" | "y" | "both" };
const snap = (v: number) => Math.round(v / 0.05) * 0.05, r2 = (v: number) => Math.round(v * 100) / 100;

export default function View3D({ model, site, topIndex, label, selected = null, onSelect, onEdit, simple = false }: { model: BuildingModel; site?: Site; topIndex: number; label: string; selected?: string | null; onSelect?: (ref: string | null) => void; onEdit?: (edits: Edit[]) => void; simple?: boolean }) {
  const host = useRef<HTMLDivElement>(null), api = useRef<Api | null>(null), group = useRef<THREE.Group | null>(null), boxes = useRef<Box[]>([]), grab = useRef<Grab | null>(null), ghost = useRef<THREE.LineSegments | null>(null);
  const dark = useDark(), [failed, setFailed] = useState(false), [mode, setMode] = useState<Mode3D>("outside"), [hour, setHour] = useState(15), [cut, setCut] = useState(0.5), [tip, setTip] = useState(""), frame = useRef("");
  const ix = useMemo(() => indexModel(model), [model]), level = model.levels.find((l) => l.index === topIndex) ?? model.levels[0], plate = useMemo(() => model.levels.reduce((x, y) => (y.width > x.width ? y : x)), [model]);
  const [kind, ident] = selected?.split(":") ?? [], floorRooms = ix.byLevel.get(level.id)!;
  const itemRoom = kind === "item" ? floorRooms.find((r) => ident.startsWith(`${r.id}.`) || model.furniture.some((i) => i.id === ident && i.roomId === r.id)) : undefined;
  const room = itemRoom ?? (kind === "room" ? floorRooms.find((r) => r.id === ident) : undefined) ?? floorRooms.find((r) => r.role === "room" && r.category === "living") ?? floorRooms.find((r) => r.role === "room") ?? floorRooms[0];

  useEffect(() => {
    const el = host.current!; let gl: THREE.WebGLRenderer;
    try { gl = new THREE.WebGLRenderer({ antialias: true }); } catch { queueMicrotask(() => setFailed(true)); return; }
    gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.shadowMap.enabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping; gl.localClippingEnabled = true; el.append(gl.domElement); gl.domElement.setAttribute("aria-hidden", "true");
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.5, 4000), ctl = new OrbitControls(cam, gl.domElement);
    ctl.maxPolarAngle = Math.PI / 2 - 0.03; let queued = 0;
    const draw = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; gl.render(scene, cam); }); };
    ctl.addEventListener("change", draw);
    const size = new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; gl.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); draw(); }); size.observe(el);
    const move = (fn: (v: THREE.Vector3) => void) => { const v = cam.position.clone().sub(ctl.target); fn(v); cam.position.copy(ctl.target).add(v); ctl.update(); draw(); };
    api.current = { gl, scene, cam, ctl, draw, move };
    return () => { size.disconnect(); ctl.dispose(); cancelAnimationFrame(queued); gl.dispose(); gl.forceContextLoss(); gl.domElement.remove(); api.current = null; };
  }, []);

  // The building. Rebuilt when the design, the floor or the kind of view changes.
  useEffect(() => {
    const a = api.current; if (!a) return;
    const { scene } = a, g = new THREE.Group(), trash: { dispose(): void }[] = [], open = mode === "inside", shownTop = open ? topIndex : 99, look = lookOf(model), full = Math.max(...model.levels.map((l) => l.elevation + l.height)), cutAt = Math.max(0.3, plate.depth * cut);
    const air = sky(dark); trash.push(air); scene.background = air;
    let list = solids(model, shownTop, open || mode === "stand");
    // Standing in a room needs a ceiling, so the floors above are drawn as well.
    if (mode === "stand") list = solids(model, 99, false);
    if (mode === "cut") list = [...cutBoxes(list, "y", cutAt).filter((b) => b.m !== "green"), ...groundSolids(model, site ?? emptySite(), "y", cutAt)];
    boxes.current = list;
    const groups = new Map<string, Box[]>(); for (const b of list) { const k = `${b.m}|${b.f ?? ""}|${b.c ?? ""}|${b.shape && b.shape !== "box" ? b.shape : ""}`; const have = groups.get(k); if (have) have.push(b); else groups.set(k, [b]); }
    const M = new THREE.Matrix4();
    for (const [key, own] of groups) {
      const [m, f, c, shape] = key.split("|") as [Material, string, string, string], finish = finishOf(f), map = f ? textureOf(f) : null;
      const mat = new THREE.MeshStandardMaterial({ color: map ? "#ffffff" : finish?.color ?? (c || COLOR[m]), map, roughness: 0.9, ...SHINE[m], ...(finish && /marble|tile|terrazzo/.test(finish.texture) ? { roughness: 0.35 } : {}), ...(m === "glass" ? { transparent: true, opacity: mode === "stand" ? 0.28 : 0.55 } : {}) });
      let mesh: THREE.Mesh;
      if (shape) {
        const geo = shape === "ball" ? new THREE.IcosahedronGeometry(0.5, 2) : new THREE.CylinderGeometry(0.5, 0.5, 1, 24), many = new THREE.InstancedMesh(geo, mat, own.length);
        own.forEach((b, i) => many.setMatrixAt(i, M.makeScale(b.w, b.h, b.d).setPosition(b.x + b.w / 2, b.z + b.h / 2, b.y + b.d / 2))); trash.push(geo, many); mesh = many;
      } else { const geo = merged(own, finish ? repeatOf(finish) : 1); trash.push(geo); mesh = new THREE.Mesh(geo, mat); }
      mesh.userData.boxes = own; mesh.castShadow = m !== "glass"; mesh.receiveShadow = true; trash.push(mat); g.add(mesh);
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), cutAt - plate.depth / 2), clip = mode === "cut" ? { clippingPlanes: [plane], clipShadows: true } : {};
    const pitch = open ? { roof: [], wall: [] } : pitchedRoof(model, shownTop);
    for (const [v, id, color] of [[pitch.roof, look?.id.roof, "#a65f42"], [pitch.wall, look?.id.wall, COLOR[model.levels.some((l) => l.index > 0) ? "outerAlt" : "outer"]]] as const) {
      if (!v.length) continue; const f = finishOf(id), map = id ? textureOf(id) : textureOf(v === pitch.roof ? "claytile" : ""), geo = surface(v, f ? repeatOf(f) : 1.4), mat = new THREE.MeshStandardMaterial({ color: map ? "#ffffff" : f?.color ?? color, map, roughness: 0.85, side: THREE.DoubleSide, ...clip }), mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = mesh.receiveShadow = true; mesh.userData.ref = v === pitch.roof ? "roof" : undefined; trash.push(geo, mat); g.add(mesh);
    }
    if (shownTop >= 0) {
      const plants = planting(model).filter((p) => mode !== "cut" || (p.y + p.r < cutAt && p.y - p.r > -3.4 && p.x - p.r > -3.4 && p.x + p.r < plate.width + 3.4)), leaf = new THREE.IcosahedronGeometry(1, 2), stem = new THREE.CylinderGeometry(0.09, 0.14, 1, 7), bark = new THREE.MeshStandardMaterial({ color: "#6d5340", roughness: 1 }), leaves = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, flatShading: true });
      const trees = plants.filter((p) => p.tree), blobs: [number, number, number, number, string][] = [], greens = ["#5f7f45", "#6f8f4e", "#557541", "#7c9a58"];
      plants.forEach((p, i) => { const c = greens[i % 4]; if (!p.tree) { blobs.push([p.x, p.r * 0.6, p.y, p.r, c]); return; } const y = p.h + p.r * 0.6; blobs.push([p.x, y, p.y, p.r, c], [p.x + p.r * 0.6, y - p.r * 0.25, p.y + p.r * 0.25, p.r * 0.68, greens[(i + 1) % 4]], [p.x - p.r * 0.55, y - p.r * 0.1, p.y - p.r * 0.3, p.r * 0.72, greens[(i + 2) % 4]], [p.x + p.r * 0.05, y + p.r * 0.55, p.y - p.r * 0.1, p.r * 0.66, c]); });
      const crown = new THREE.InstancedMesh(leaf, leaves, blobs.length), trunk = new THREE.InstancedMesh(stem, bark, trees.length), col = new THREE.Color();
      blobs.forEach(([x, y, z, r, c], i) => { crown.setMatrixAt(i, M.makeScale(r, r * 0.88, r).setPosition(x, y, z)); crown.setColorAt(i, col.set(c)); });
      trees.forEach((p, i) => trunk.setMatrixAt(i, M.makeScale(1, p.h + 0.6, 1).setPosition(p.x, (p.h + 0.6) / 2 - 0.2, p.y)));
      for (const q of [crown, trunk]) { q.castShadow = true; q.receiveShadow = true; q.raycast = () => {}; } trash.push(leaf, stem, bark, leaves, crown, trunk); g.add(crown, trunk);
    }
    g.position.set(-plate.width / 2, 0, -plate.depth / 2); scene.add(g); group.current = g;
    const span = Math.max(plate.width, plate.depth, full) + 8, extra: THREE.Object3D[] = [];
    if (shownTop >= 0 && mode !== "cut") { const geo = new THREE.CircleGeometry(span * 9, 64), mat = new THREE.MeshStandardMaterial({ color: dark ? "#56693f" : "#93a96d", roughness: 1 }), land = new THREE.Mesh(geo, mat); land.rotation.x = -Math.PI / 2; land.position.y = -0.1; land.receiveShadow = true; trash.push(geo, mat); extra.push(land); }
    scene.fog = new THREE.Fog(dark ? "#4a5a5c" : "#dbe8ee", span * 3, span * 10);
    extra.push(new THREE.HemisphereLight("#dfeefc", mode === "stand" ? "#e6e2da" : "#a59a80", (dark ? 1.3 : 2) * (mode === "stand" ? 1.15 : 1))); scene.add(...extra); a.draw();
    return () => { scene.remove(g, ...extra); trash.forEach((t) => t.dispose()); group.current = null; };
  }, [model, site, topIndex, dark, mode, cut, plate]);

  // Sunlight. Moving it does not rebuild the building.
  useEffect(() => {
    const a = api.current; if (!a) return; const span = Math.max(plate.width, plate.depth, ...model.levels.map((l) => l.elevation + l.height)) + 8, t = ((hour - 6) / 12) * Math.PI, high = Math.max(0.12, Math.sin(t));
    const sun = new THREE.DirectionalLight(new THREE.Color("#ffb36b").lerp(new THREE.Color("#fff3df"), Math.min(1, high * 1.4)), (dark ? 2 : 3.4) * Math.min(1, 0.45 + high)); sun.position.set(Math.cos(t) * span * 1.3, high * span * 1.3, span * 0.75); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
    Object.assign(sun.shadow.camera, { left: -span * 1.1, right: span * 1.1, top: span * 1.1, bottom: -span * 1.1, near: 0.5, far: span * 5 }); a.scene.add(sun); a.draw(); return () => { a.scene.remove(sun); sun.dispose(); };
  }, [hour, dark, plate, model.levels]);

  // The camera. The user's viewpoint is kept unless the kind of view or the size of the building changes.
  const stand = mode === "stand" ? `${room.id}` : "", shape = `${plate.width.toFixed(0)}|${plate.depth.toFixed(0)}|${model.levels.length}|${mode}|${stand}`;
  useEffect(() => {
    const a = api.current; if (!a || frame.current === shape) return; frame.current = shape; const { cam, ctl } = a, X = (x: number) => x - plate.width / 2, Z = (y: number) => y - plate.depth / 2;
    ctl.enablePan = ctl.enableZoom = mode !== "stand"; ctl.rotateSpeed = mode === "stand" ? -0.45 : 1; ctl.maxPolarAngle = mode === "stand" ? Math.PI * 0.85 : mode === "cut" ? Math.PI * 0.62 : Math.PI / 2 - 0.03; cam.near = mode === "stand" ? 0.05 : 0.5; cam.fov = mode === "stand" ? 68 : 34; cam.updateProjectionMatrix();
    if (mode === "stand") {
      // Eye level in the corner furthest from the doors, looking across the room.
      const eye = level.elevation + 1.6, e = Math.min(0.4, room.w / 3, room.d / 3), doors = model.openings.filter((o) => o.kind === "door" && (o.roomId === room.id || o.other === room.id)).flatMap((o) => { const s = openingSegment(model, indexModel(model), o); return s ? [[(s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2]] : []; }), corners = [[room.x + e, room.y + e], [room.x + room.w - e, room.y + room.d - e], [room.x + e, room.y + room.d - e], [room.x + room.w - e, room.y + e]], clear = ([x, y]: number[]) => Math.min(99, ...doors.map(([a, b]) => Math.hypot(a - x, b - y)));
      const [cx, cy] = corners.sort((a, b) => clear(b) - clear(a))[0], at = new THREE.Vector3(X(cx), eye, Z(cy)), to = new THREE.Vector3(X(2 * room.x + room.w - cx), eye - 0.6, Z(2 * room.y + room.d - cy)), dir = to.sub(at).normalize().multiplyScalar(0.05);
      cam.position.copy(at); ctl.target.copy(at).add(dir); ctl.update(); a.draw(); return;
    }
    const tall = Math.max(3, mode === "inside" ? level.elevation + level.height : Math.max(...model.levels.map((l) => l.elevation + l.height))), r = Math.max(plate.width, plate.depth, tall * 1.5) + 4;
    ctl.target.set(0, mode === "cut" ? tall * 0.25 : tall * 0.42, 0); cam.position.set(...((mode === "inside" ? [-r * 0.35, r * 1.35, r * 1.05] : mode === "cut" ? [-r * 0.5, tall * 0.35 + r * 0.22, r * 1.55] : [-r * 0.72, tall * 0.5 + r * 0.32, r * 1.4]) as [number, number, number])); ctl.update(); a.draw();
  }, [shape, mode, plate, model, level, room]);

  // An outline around whatever is selected.
  useEffect(() => {
    const a = api.current, g = group.current; if (!a || !g || !selected) return; const own = boxes.current.filter((b) => same(b.ref, selected) && (kind !== "room" || b.h < 0.3)); if (!own.length) return;
    const box = new THREE.Box3(); for (const b of own) box.expandByPoint(new THREE.Vector3(b.x, b.z, b.y)).expandByPoint(new THREE.Vector3(b.x + b.w, b.z + b.h, b.y + b.d)); box.expandByScalar(0.03);
    const size = box.getSize(new THREE.Vector3()), solid = new THREE.BoxGeometry(size.x, size.y, size.z), geo = new THREE.EdgesGeometry(solid), mat = new THREE.LineBasicMaterial({ color: "#ff7a1a", depthTest: mode === "stand" }), line = new THREE.LineSegments(geo, mat); box.getCenter(line.position); line.renderOrder = 9; line.raycast = () => {}; g.add(line); ghost.current = line; a.draw();
    return () => { g.remove(line); solid.dispose(); geo.dispose(); mat.dispose(); ghost.current = null; a.draw(); };
  }, [selected, kind, model, mode, cut, topIndex, dark]);

  const ray = (e: { clientX: number; clientY: number }) => { const a = api.current!, r = a.gl.domElement.getBoundingClientRect(), c = new THREE.Raycaster(); c.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), a.cam); return c; };
  const pick = (e: { clientX: number; clientY: number }, want?: string): { ref: string; at: THREE.Vector3 } | null => {
    const g = group.current; if (!g) return null;
    for (const h of ray(e).intersectObjects(g.children, false)) {
      const own = h.object.userData.boxes as Box[] | undefined, ref = own ? own[h.instanceId ?? Math.floor((h.faceIndex ?? 0) / 12)]?.ref : (h.object.userData.ref as string | undefined);
      if (ref && (!want || ref.startsWith(want))) return { ref: meaning(ref), at: h.point.clone() }; if (!want && !ref) return null;
    } return null;
  };
  const down = (e: React.PointerEvent) => {
    grab.current = null; if (e.button > 0 || !onSelect || (e.target as Element).tagName !== "CANVAS") return; const p = pick(e); if (!p) { grab.current = { ref: "", plane: new THREE.Plane(), from: new THREE.Vector3(), x: e.clientX, y: e.clientY, on: false, by: { x: 0, y: 0 }, axis: "both" }; return; }
    const [k, id] = p.ref.split(":"), chosen = !!selected && same(p.ref, selected), canDrag = !!onEdit && (k === "item" || (chosen && (k === "open" || k === "face")));
    let axis: Grab["axis"] = "both"; if (k === "face") axis = id === "E" || id === "W" ? "x" : "y"; else if (k === "open") { const o = model.openings.find((q) => q.id === id), w = o && hostWall(model, ix, o); if (w) axis = isHorizontal(w) ? "x" : "y"; }
    grab.current = { ref: p.ref, plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -p.at.y), from: p.at, x: e.clientX, y: e.clientY, on: false, by: { x: 0, y: 0 }, axis };
    if (canDrag) { api.current!.ctl.enabled = false; if (k === "item") onSelect(p.ref); } else grab.current.ref = `!${p.ref}`;
  };
  const drag = (e: React.PointerEvent) => {
    const d = grab.current, a = api.current; if (!d || !a) return; if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return; d.on = true; if (!d.ref || d.ref.startsWith("!")) return;
    const at = ray(e).ray.intersectPlane(d.plane, new THREE.Vector3()); if (!at) return; d.by = { x: d.axis === "y" ? 0 : snap(at.x - d.from.x), y: d.axis === "x" ? 0 : snap(at.z - d.from.z) };
    if (ghost.current) { const base = (ghost.current.userData.base ??= ghost.current.position.clone()) as THREE.Vector3; ghost.current.position.set(base.x + d.by.x, base.y, base.z + d.by.y); a.draw(); }
    setTip(d.axis === "both" ? `${d.by.x.toFixed(2)} m across, ${d.by.y.toFixed(2)} m along` : `${(d.axis === "x" ? d.by.x : d.by.y).toFixed(2)} m`);
  };
  const up = () => {
    const d = grab.current, a = api.current; grab.current = null; if (a) a.ctl.enabled = true; setTip(""); if (!d) return;
    if (!d.on) { onSelect?.(d.ref.replace("!", "") || null); return; }
    if (!d.ref || d.ref.startsWith("!") || !onEdit) return;
    const back = () => { if (ghost.current?.userData.base) { ghost.current.position.copy(ghost.current.userData.base as THREE.Vector3); a?.draw(); } }, [k, id] = d.ref.split(":"); if (!d.by.x && !d.by.y) { back(); return; } back();
    onSelect?.(k === "face" ? `face:${id}` : `${k}:${id}`);
    if (k === "item") { for (const r of model.rooms) if (id.startsWith(`${r.id}.`) || model.furniture.some((i) => i.id === id && i.roomId === r.id)) { const i = itemsIn(model, ix, r).find((q) => q.id === id); if (i) onEdit([{ type: "setItem", itemId: id, x: r2(i.x + d.by.x), y: r2(i.y + d.by.y) }]); return; } }
    else if (k === "open") { const o = model.openings.find((q) => q.id === id), w = o && hostWall(model, ix, o); if (o && w) onEdit([{ type: "setOpening", openingId: id, at: Math.min(1, Math.max(0, o.at + (d.axis === "x" ? d.by.x : d.by.y) / segmentLength(w))) }]); }
    else if (k === "face") onEdit([{ type: "moveFace", face: id as Face, by: r2(id === "E" ? d.by.x : id === "W" ? -d.by.x : id === "S" ? d.by.y : -d.by.y) }]);
  };
  const drop = (e: React.DragEvent) => { const item = e.dataTransfer.getData(ITEM_MIME) as ItemKind; if (!item || !(item in CATALOG) || !onEdit) return; e.preventDefault(); const p = pick(e, "room:"); if (!p) { setTip("Drop it on a floor."); return; } setTip(""); onEdit([{ type: "addItem", roomId: p.ref.slice(5), kind: item, x: r2(p.at.x + plate.width / 2), y: r2(p.at.z + plate.depth / 2) }]); };
  const cancel = () => { if (api.current) api.current.ctl.enabled = true; grab.current = null; setTip(""); };
  const walk = (k: number) => { const a = api.current; if (!a) return; const f = a.ctl.target.clone().sub(a.cam.position); f.y = 0; f.normalize().multiplyScalar(k); const x = Math.min(Math.max(a.cam.position.x + f.x + plate.width / 2, room.x + 0.25), room.x + room.w - 0.25) - plate.width / 2, z = Math.min(Math.max(a.cam.position.z + f.z + plate.depth / 2, room.y + 0.25), room.y + room.d - 0.25) - plate.depth / 2, by = new THREE.Vector3(x - a.cam.position.x, 0, z - a.cam.position.z); a.cam.position.add(by); a.ctl.target.add(by); a.ctl.update(); a.draw(); };
  const face = ([x, y, z]: [number, number, number]) => { const a = api.current; if (!a) return; const l = a.cam.position.distanceTo(a.ctl.target); a.move((v) => v.set(x, y, z).normalize().multiplyScalar(l)); };
  const turn = (k: number) => api.current?.move((v) => v.applyAxisAngle(new THREE.Vector3(0, 1, 0), mode === "stand" ? -k : k));

  if (failed) return <p className="note warn">This device or browser cannot show 3D. The plans and elevations show the same design.</p>;
  return <div className="col tight">
    <div className="row" style={{ gap: 6 }} role="group" aria-label="3D view">{MODES.map(([k, t]) => <button key={k} type="button" className="btn slim" aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>)}
      {mode === "stand" ? <><button type="button" className="btn slim" onClick={() => walk(0.6)}>Step forward</button><button type="button" className="btn slim" onClick={() => walk(-0.6)}>Step back</button><span className="small muted">In {room.name}. Drag to look around.</span></> : !simple && PRESETS.map(([t, v]) => <button key={t} type="button" className="btn slim quiet" onClick={() => face(v)}>{t}</button>)}</div>
    <div ref={host} className="view3d" role="img" aria-label={label} onPointerDownCapture={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={cancel} onDragOver={(e) => { if (onEdit && e.dataTransfer.types.includes(ITEM_MIME)) e.preventDefault(); }} onDrop={drop}>{tip && <span className="tip" role="status">{tip}</span>}</div>
    <div className="row" style={{ gap: 6 }}><button type="button" className="btn slim" onClick={() => turn(0.35)}>Turn left</button><button type="button" className="btn slim" onClick={() => turn(-0.35)}>Turn right</button>{mode !== "stand" && <><button type="button" className="btn slim" onClick={() => api.current?.move((v) => v.multiplyScalar(0.8))}>Closer</button><button type="button" className="btn slim" onClick={() => api.current?.move((v) => v.multiplyScalar(1.25))}>Further</button></>}
      <label className="slide"><span>Sun, {String(Math.floor(hour)).padStart(2, "0")}:00</span><input type="range" min={7} max={17} step={1} value={hour} onChange={(e) => setHour(Number(e.target.value))} /></label>
      {mode === "cut" && <label className="slide"><span>Cut, {(plate.depth * cut).toFixed(1)} m from the back</span><input type="range" min={0.05} max={1} step={0.025} value={cut} onChange={(e) => setCut(Number(e.target.value))} /></label>}
      <span className="small muted">{mode === "cut" ? "Slab layers, footings and soil are concept values for an engineer to design." : "The sun is for the picture, not a sun study."}</span></div>
  </div>;
}
