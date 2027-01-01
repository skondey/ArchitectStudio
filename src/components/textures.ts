// Paints each finish once into a small repeating picture for the 3D view.
import * as THREE from "three";
import { finishOf, type Finish } from "@/model/catalog";
import { shade } from "@/drawings/look";

const PX = 512, store = new Map<string, THREE.CanvasTexture | null>();
/** Metres covered by one repeat of the picture. */
export const repeatOf = (f: Finish) => f.size ?? 1;
export function textureOf(id: string): THREE.CanvasTexture | null {
  if (store.has(id)) return store.get(id)!;
  const f = finishOf(id), made = f && f.texture !== "plain" ? paint(f) : null; store.set(id, made); return made;
}
function paint(f: Finish): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = c.height = PX; const g = c.getContext("2d")!, line = f.line ?? shade(f.color, 0.75), k = PX / repeatOf(f);
  let s = f.name.length * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, tint = (spread: number) => { const v = 1 + (rnd() - 0.5) * spread; return shade(f.color, v); };
  g.fillStyle = f.color; g.fillRect(0, 0, PX, PX);
  /** Draws a mark again on the far side when it crosses an edge, so repeats have no seam. */
  const wrap = (x: number, y: number, r: number, draw: (x: number, y: number) => void) => { for (const dx of new Set([0, x < r ? PX : x > PX - r ? -PX : 0])) for (const dy of new Set([0, y < r ? PX : y > PX - r ? -PX : 0])) draw(x + dx, y + dy); };
  const specks = (n: number, r: number, colors: string[], alpha = 1) => { g.globalAlpha = alpha; for (let i = 0; i < n; i++) { const q = r * (0.4 + rnd() * 0.8); g.fillStyle = colors[i % colors.length]; wrap(rnd() * PX, rnd() * PX, q, (x, y) => { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); }); } g.globalAlpha = 1; };
  const stones = (n: number, r: number, colors: string[]) => { for (let i = 0; i < n; i++) { const q = r * (0.5 + rnd() * 0.7), a = rnd() * 6, pts = Array.from({ length: 7 }, (_, j) => [Math.cos(a + (j / 7) * 6.283) * q * (0.75 + rnd() * 0.35), Math.sin(a + (j / 7) * 6.283) * q * (0.6 + rnd() * 0.3)]); g.fillStyle = colors[i % colors.length]; g.strokeStyle = shade(line, 0.7); g.lineWidth = 1.4; wrap(rnd() * PX, rnd() * PX, q, (x, y) => { g.beginPath(); pts.forEach(([p, t], j) => (j ? g.lineTo(x + p, y + t) : g.moveTo(x + p, y + t))); g.closePath(); g.fill(); g.stroke(); }); } };
  /** Cells in rows, each with its own shade. "half" shifts every second row. */
  const cells = (w: number, h: number, joint: number, half: boolean, spread: number) => { const nx = Math.max(1, Math.round(PX / (w * k))), ny = Math.max(2, Math.round(PX / (h * k) / 2) * 2), cw = PX / nx, ch = PX / ny, j = Math.max(1, joint * k); g.fillStyle = line; g.fillRect(0, 0, PX, PX); for (let y = 0; y < ny; y++) for (let x = 0; x <= nx; x++) { if (x === nx && !(half && y % 2)) continue; const px = x * cw - (half && y % 2 ? cw / 2 : 0); g.fillStyle = tint(spread); g.fillRect(px + j / 2, y * ch + j / 2, cw - j, ch - j); } };
  const grain = (across: boolean, n: number) => { g.strokeStyle = line; for (let i = 0; i < n; i++) { const p = rnd() * PX, at = rnd() * PX, l = PX * (0.15 + rnd() * 0.4); g.globalAlpha = 0.08 + rnd() * 0.16; g.lineWidth = 0.6 + rnd(); g.beginPath(); if (across) { g.moveTo(at, p); g.lineTo(Math.min(PX, at + l), p + (rnd() - 0.5) * 3); } else { g.moveTo(p, at); g.lineTo(p + (rnd() - 0.5) * 3, Math.min(PX, at + l)); } g.stroke(); } g.globalAlpha = 1; };
  switch (f.texture) {
    case "wood": cells(0.9, 0.15, 0.004, true, 0.2); grain(true, 260); break;
    case "boards": { const n = Math.round(PX / (0.15 * k)), w = PX / n; for (let i = 0; i < n; i++) { g.fillStyle = tint(0.22); g.fillRect(i * w, 0, w, PX); } grain(false, 240); g.fillStyle = line; for (let i = 0; i < n; i++) g.fillRect(i * w, 0, Math.max(1.5, 0.008 * k), PX); } break;
    case "slats": { const n = Math.round(PX / (0.08 * k)), w = PX / n; g.fillStyle = shade(line, 0.5); g.fillRect(0, 0, PX, PX); for (let i = 0; i < n; i++) { g.fillStyle = tint(0.16); g.fillRect(i * w, 0, w * 0.62, PX); } grain(false, 120); break; }
    case "siding": { const n = Math.round(PX / (0.2 * k)), h = PX / n; for (let i = 0; i < n; i++) { g.fillStyle = tint(0.03); g.fillRect(0, i * h, PX, h); g.fillStyle = line; g.fillRect(0, (i + 1) * h - 5, PX, 5); } break; }
    case "metal": { const n = Math.max(2, Math.round(PX / (0.42 * k))), w = PX / n; for (let i = 0; i < n; i++) { g.fillStyle = shade(f.color, 1.25); g.fillRect(i * w, 0, 8, PX); g.fillStyle = line; g.fillRect(i * w + 8, 0, 7, PX); } break; }
    case "tile": cells(repeatOf(f) / 2, repeatOf(f) / 2, 0.006, false, 0.06); break;
    case "brick": cells(0.225, 0.075, 0.011, true, 0.3); specks(500, 1.4, [line, shade(f.color, 0.7)], 0.3); break;
    case "block": cells(0.4, 0.2, 0.014, true, 0.14); specks(600, 1.6, [shade(f.color, 0.75)], 0.35); break;
    case "rooftile": cells(0.28, 0.32, 0, true, 0.22); { const ny = Math.round(PX / (0.32 * k) / 2) * 2, h = PX / ny; for (let y = 0; y < ny; y++) { const q = g.createLinearGradient(0, y * h, 0, (y + 1) * h); q.addColorStop(0, "rgba(0,0,0,.32)"); q.addColorStop(0.18, "rgba(0,0,0,0)"); q.addColorStop(1, "rgba(255,255,255,.1)"); g.fillStyle = q; g.fillRect(0, y * h, PX, h); } } break;
    case "stone": { const n = Math.round(PX / (0.28 * k)), h = PX / n; g.fillStyle = line; g.fillRect(0, 0, PX, PX); for (let y = 0; y < n; y++) { const w = [0.3, 0.45, 0.25, 0.5, 0.35].map((v) => v * (0.8 + rnd() * 0.5)), sum = w.reduce((a, b) => a + b, 0); let x = 0; const shift = rnd() * PX; for (const v of w) { const q = (v / sum) * PX; for (const o of [0, -PX]) { g.fillStyle = tint(0.3); g.fillRect(x + shift + o + 2, y * h + 2, q - 4, h - 4); } x += q; } } specks(700, 1.6, [shade(f.color, 0.75), shade(f.color, 1.25)], 0.4); break; }
    case "marble": g.strokeStyle = line; for (let i = 0; i < 9; i++) { let x = rnd() * PX, y = rnd() * PX; g.globalAlpha = 0.12 + rnd() * 0.3; g.lineWidth = 0.8 + rnd() * 3; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 9; j++) { x += (rnd() - 0.3) * 70; y += (rnd() - 0.35) * 60; g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1; break;
    case "terrazzo": specks(620, 5, [line, "#f7f3ea", "#5f6a68", "#c7a27e", "#b9b6ae"]); break;
    case "concrete": specks(70, 46, [shade(f.color, 0.9), shade(f.color, 1.15)], 0.13); specks(1500, 1.5, [line, shade(f.color, 1.3)], 0.5); if (f.name === "Concrete") stones(120, 8, [shade(f.color, 1.25), line, shade(f.color, 0.85)]); break;
    case "render": specks(2600, 1.5, [line, shade(f.color, 1.25)], 0.45); break;
    case "carpet": specks(9000, 1.7, [line, shade(f.color, 1.2), shade(f.color, 0.85)], 0.55); break;
    case "soil": specks(60, 40, [line, shade(f.color, 1.2)], 0.16); specks(2400, 2, [line, shade(f.color, 1.25), shade(line, 0.7)], 0.65); stones(26, 8, [shade(f.color, 1.2), line]); break;
    case "gravel": specks(1200, 2.4, [line, shade(line, 0.7)], 0.7); stones(230, 19, [shade(f.color, 1.25), line, f.color, shade(f.color, 0.8)]); break;
    case "grass": g.lineWidth = 1.2; for (let i = 0; i < 6000; i++) { g.strokeStyle = [line, shade(f.color, 1.2), shade(f.color, 0.85)][i % 3]; g.globalAlpha = 0.5; const x = rnd() * PX, y = rnd() * PX; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 5, y - 5 - rnd() * 4); g.stroke(); } g.globalAlpha = 1; break;
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
