// Rules for profile data and pictures. Plain functions with no server or browser
// code, so the server actions and the tests use the same checks.
import { z } from "zod";
import { COUNTRIES } from "@/model/regions";

export const PROFESSIONS = [
  { value: "homeowner", label: "Homeowner" }, { value: "architect", label: "Architect" }, { value: "engineer", label: "Engineer" },
  { value: "technologist", label: "Building technologist" }, { value: "developer", label: "Developer" }, { value: "contractor", label: "Contractor" }, { value: "other", label: "Other" },
] as const;
export type Profession = (typeof PROFESSIONS)[number]["value"];
/** Common ISO 4217 codes. A fixed list, so nothing else can be stored. */
export const CURRENCIES = [
  ["USD", "US dollar"], ["EUR", "Euro"], ["GBP", "Pound sterling"], ["JPY", "Japanese yen"], ["CNY", "Chinese yuan"], ["INR", "Indian rupee"], ["AUD", "Australian dollar"],
  ["CAD", "Canadian dollar"], ["CHF", "Swiss franc"], ["NZD", "New Zealand dollar"], ["SEK", "Swedish krona"], ["NOK", "Norwegian krone"], ["DKK", "Danish krone"],
  ["ZAR", "South African rand"], ["NGN", "Nigerian naira"], ["GHS", "Ghanaian cedi"], ["KES", "Kenyan shilling"], ["AED", "UAE dirham"], ["BRL", "Brazilian real"],
  ["MXN", "Mexican peso"], ["SGD", "Singapore dollar"],
] as const;
export const isCurrency = (v: string) => CURRENCIES.some(([c]) => c === v);
/** A real country only. The empty string means "not given". */
export const isProfileCountry = (v: string) => v === "" || COUNTRIES.some((c) => c.code === v);

const CONTROL = /[\u0000-\u001f\u007f]/;
const text = (max: number) => z.string().trim().max(max).refine((v) => !CONTROL.test(v), "Remove line breaks and special characters.");
const phone = z.string().trim().max(40).regex(/^[0-9+()\-./\s]*$/, "Use only numbers, spaces and + ( ) - . /");
export const profileSchema = z.object({
  profession: z.enum(PROFESSIONS.map((p) => p.value) as [Profession, ...Profession[]]),
  company: text(120),
});
export const contactSchema = z.object({
  phone, phone_alt: phone,
  country: z.string().trim().refine(isProfileCountry, "Choose a country from the list."),
  address_line: text(120), city: text(120), region: text(120), postal_code: text(120),
});
export const preferencesSchema = z.object({
  units: z.enum(["auto", "metric", "imperial"]),
  currency: z.string().trim().refine(isCurrency, "Choose a currency from the list."),
});

export const PASSWORD_MIN = 10, PASSWORD_MAX = 72;
/** The first problem with a new password, or null when it is acceptable. */
export function passwordProblem(current: string, next: string, again: string): string | null {
  if (!current) return "Type your current password.";
  if (next.length < PASSWORD_MIN) return `Use a new password with at least ${PASSWORD_MIN} letters, numbers or symbols.`;
  if (next.length > PASSWORD_MAX) return `Use a new password with no more than ${PASSWORD_MAX} characters.`;
  if (next === current) return "Choose a password different from your current one.";
  if (next !== again) return "The two new passwords do not match.";
  return null;
}

// Pictures ----------------------------------------------------------------
export const AVATAR_MAX_BYTES = 4 * 1024 * 1024, AVATAR_MAX_SIDE = 4096, AVATAR_MIN_SIDE = 32;
export type ImageKind = "png" | "jpeg" | "webp";
export const IMAGE_TYPES: Record<ImageKind, { mime: string; ext: string }> = { png: { mime: "image/png", ext: "png" }, jpeg: { mime: "image/jpeg", ext: "jpg" }, webp: { mime: "image/webp", ext: "webp" } };
export type ImageCheck = { ok: true; kind: ImageKind; width: number; height: number } | { ok: false; message: string };
const bad = (message: string): ImageCheck => ({ ok: false, message });
const ascii = (b: Uint8Array, at: number, s: string) => s.length + at <= b.length && [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
const be16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1], be32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const le16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8), le24 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);

function sizeOfPng(b: Uint8Array): [number, number] | null { return b.length >= 24 && ascii(b, 12, "IHDR") ? [be32(b, 16), be32(b, 20)] : null; }
/** Walks the JPEG segments to the frame header, which holds the size. */
function sizeOfJpeg(b: Uint8Array): [number, number] | null {
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i += 1; continue; }
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; }
    if (m === 0xd9 || m === 0xda) return null;
    const len = be16(b, i + 2);
    if (len < 2) return null;
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return i + 9 <= b.length ? [be16(b, i + 7), be16(b, i + 5)] : null;
    i += 2 + len;
  }
  return null;
}
function sizeOfWebp(b: Uint8Array): [number, number] | null {
  const d = 20;
  if (ascii(b, 12, "VP8 ")) return b.length >= d + 10 && b[d + 3] === 0x9d && b[d + 4] === 0x01 && b[d + 5] === 0x2a ? [le16(b, d + 6) & 0x3fff, le16(b, d + 8) & 0x3fff] : null;
  if (ascii(b, 12, "VP8L")) { if (b.length < d + 5 || b[d] !== 0x2f) return null; const v = (b[d + 1] | (b[d + 2] << 8) | (b[d + 3] << 16) | (b[d + 4] << 24)) >>> 0; return [(v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1]; }
  if (ascii(b, 12, "VP8X")) return b.length < d + 10 ? null : [le24(b, d + 4) + 1, le24(b, d + 7) + 1];
  return null;
}
/**
 * Decides from the first bytes of a file whether it is a PNG, JPEG or WebP picture of
 * a sensible size. The file name and the type the browser claims are never used.
 */
export function checkImage(bytes: Uint8Array): ImageCheck {
  if (bytes.length === 0) return bad("That file is empty.");
  if (bytes.length > AVATAR_MAX_BYTES) return bad("That picture is larger than 4 MB. Choose a smaller one.");
  let kind: ImageKind, size: [number, number] | null;
  if (bytes.length > 8 && ascii(bytes, 1, "PNG") && bytes[0] === 0x89 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) { kind = "png"; size = sizeOfPng(bytes); }
  else if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) { kind = "jpeg"; size = sizeOfJpeg(bytes); }
  else if (bytes.length > 12 && ascii(bytes, 0, "RIFF") && ascii(bytes, 8, "WEBP")) { kind = "webp"; size = sizeOfWebp(bytes); }
  else return bad("Use a PNG, JPEG or WebP picture.");
  if (!size) return bad("That picture could not be read. Try saving it again, then upload it.");
  const [width, height] = size;
  if (width < AVATAR_MIN_SIDE || height < AVATAR_MIN_SIDE) return bad(`That picture is too small. Use one at least ${AVATAR_MIN_SIDE} pixels on each side.`);
  if (width > AVATAR_MAX_SIDE || height > AVATAR_MAX_SIDE) return bad(`That picture is too large. Use one no more than ${AVATAR_MAX_SIDE} pixels on each side.`);
  return { ok: true, kind, width, height };
}

/** Up to two capital letters for the fallback avatar. */
export function initials(name: string, email = ""): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const pick = words.length > 1 ? [words[0], words[words.length - 1]] : words.length === 1 ? [words[0]] : [email.trim()];
  return pick.map((w) => [...w][0] ?? "").join("").toUpperCase() || "?";
}

/** The profile columns a person can read about themselves. */
export const PROFILE_COLUMNS = "name,role,paused,profession,company,phone,phone_alt,country,address_line,city,region,postal_code,units,currency,avatar_path";
