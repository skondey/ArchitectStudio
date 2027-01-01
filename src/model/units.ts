// Writing lengths and areas the way people on site read them: metres in most
// countries, feet and inches in the US and a few others. The model itself is
// always in metres. Only the text on drawings changes.
import type { Units } from "./regions";
export type { Units } from "./regions";

const FT = 0.3048;
const commas = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
/** 13'-9", to the nearest inch. */
export function feetInches(m: number): string {
  const inches = Math.round(Math.abs(m) / FT * 12), f = Math.floor(inches / 12);
  return `${m < 0 ? "-" : ""}${f}'-${inches % 12}"`;
}
/** A length with its unit: "4.20 m" or 13'-9". */
export const lengthText = (m: number, u: Units, digits = 2) => (u === "imperial" ? feetInches(m) : `${m.toFixed(digits)} m`);
/** A length for a dimension line, where the unit is written once beside the drawing. */
export const bareLength = (m: number, u: Units, digits = 2) => (u === "imperial" ? feetInches(m) : m.toFixed(digits));
export const areaText = (m2: number, u: Units, digits = 1) => (u === "imperial" ? `${commas(Math.round(m2 / (FT * FT)))} ft²` : `${m2.toFixed(digits)} m²`);
/** Width by depth of a room: "4.0 × 3.6 m" or 13'-1" × 11'-10". */
export const sizeText = (w: number, d: number, u: Units) => (u === "imperial" ? `${feetInches(w)} × ${feetInches(d)}` : `${w.toFixed(1)} × ${d.toFixed(1)} m`);
/** Level marker on an elevation or section: +3.20 or +10'-6". */
export const levelText = (z: number, u: Units) => (u === "imperial" ? `${z > 0 ? "+" : ""}${feetInches(z)}` : z ? `${z > 0 ? "+" : ""}${z.toFixed(2)}` : "0.00");
/** The size of a structural member: 300 mm or 12 in. */
export const memberText = (m: number, u: Units) => (u === "imperial" ? `${Math.round(m / 0.0254)} in` : `${Math.round(m * 1000)} mm`);
export const unitName = (u: Units) => (u === "imperial" ? "Feet and inches" : "Metres");
/** Reads a typed length: 3.6, 3600mm, 360 cm, 12', 12'6", 12 ft 6 in, 150in. A bare number is metres, or feet where people use feet. */
export function parseLength(text: string, u: Units): number | null {
  const t = text.trim().toLowerCase().replace(/[’′]/g, "'").replace(/[”″]|''/g, "\"").replace(",", "."), n = String.raw`(\d+(?:\.\d+)?|\.\d+)`;
  const read = (re: string) => new RegExp(`^${re}$`).exec(t); let m: RegExpExecArray | null;
  if ((m = read(`${n}\\s*(mm|cm|m)`))) return Number(m[1]) / (m[2] === "mm" ? 1000 : m[2] === "cm" ? 100 : 1);
  if ((m = read(`${n}\\s*(?:'|ft|feet)\\s*-?\\s*(?:${n}\\s*(?:"|in|inches)?)?`))) return Number(m[1]) * FT + (m[2] ? Number(m[2]) * 0.0254 : 0);
  if ((m = read(`${n}\\s*(?:"|in|inches)`))) return Number(m[1]) * 0.0254;
  if ((m = read(n))) return Number(m[1]) * (u === "imperial" ? FT : 1);
  return null;
}
