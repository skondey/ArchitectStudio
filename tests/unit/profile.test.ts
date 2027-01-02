// Checks for profile pictures and profile fields. Pictures are tiny synthetic files
// built byte by byte, so no real image is needed.
import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES, checkImage, contactSchema, CURRENCIES, initials, isCurrency, isProfileCountry, passwordProblem, preferencesSchema, profileSchema } from "@/lib/profile-rules";

const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], u16 = (n: number) => [(n >> 8) & 255, n & 255], le16 = (n: number) => [n & 255, (n >> 8) & 255], le24 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const png = (w: number, h: number) => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...u32(13), ...ascii("IHDR"), ...u32(w), ...u32(h), 8, 6, 0, 0, 0, 0, 0, 0, 0]);
const jpeg = (w: number, h: number) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...ascii("JFIF"), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xc0, 0, 17, 8, ...u16(h), ...u16(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
const riff = (chunk: string, data: number[]) => new Uint8Array([...ascii("RIFF"), ...le16(data.length + 12), 0, 0, ...ascii("WEBP"), ...ascii(chunk), ...le16(data.length), 0, 0, ...data]);
const webpLossy = (w: number, h: number) => riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h), 0, 0, 0, 0]);
const webpLossless = (w: number, h: number) => { const v = ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14); return riff("VP8L", [0x2f, v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255, 0, 0, 0, 0]); };
const webpExtended = (w: number, h: number) => riff("VP8X", [0, 0, 0, 0, ...le24(w - 1), ...le24(h - 1), 0, 0, 0, 0]);

describe("profile pictures", () => {
  it("reads the size of PNG, JPEG and WebP files from their headers", () => {
    expect(checkImage(png(300, 200))).toEqual({ ok: true, kind: "png", width: 300, height: 200 });
    expect(checkImage(jpeg(640, 480))).toEqual({ ok: true, kind: "jpeg", width: 640, height: 480 });
    expect(checkImage(webpLossy(512, 256))).toEqual({ ok: true, kind: "webp", width: 512, height: 256 });
    expect(checkImage(webpLossless(100, 90))).toEqual({ ok: true, kind: "webp", width: 100, height: 90 });
    expect(checkImage(webpExtended(4096, 64))).toEqual({ ok: true, kind: "webp", width: 4096, height: 64 });
  });
  it("finds the JPEG size after other segments and skips the tables that look like frames", () => {
    const b = jpeg(320, 240), withTable = new Uint8Array([...b.slice(0, 20), 0xff, 0xc4, 0, 4, 0, 0, ...b.slice(20)]);
    expect(checkImage(withTable)).toMatchObject({ ok: true, width: 320, height: 240 });
  });
  it("rejects a text file or web page renamed to look like a picture", () => {
    for (const body of ["hello, I am not a picture", "<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'></svg>", "<html><script>alert(1)</script></html>", "PNG\r\n\x1a\nIHDR"]) {
      const r = checkImage(new TextEncoder().encode(body)); expect(r.ok).toBe(false);
    }
  });
  it("rejects other picture types and empty or cut-off files", () => {
    expect(checkImage(new Uint8Array([...ascii("GIF89a"), 10, 0, 10, 0, 0, 0, 0])).ok).toBe(false);
    expect(checkImage(new Uint8Array(0))).toMatchObject({ ok: false });
    expect(checkImage(png(300, 200).slice(0, 14))).toMatchObject({ ok: false });
    expect(checkImage(jpeg(300, 200).slice(0, 12))).toMatchObject({ ok: false });
    expect(checkImage(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 0, 0, 0, 0]))).toMatchObject({ ok: false });
    expect(checkImage(riff("WEBP", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18])).ok).toBe(false);
  });
  it("rejects pictures that are too big or too small on a side", () => {
    expect(checkImage(png(4096, 4096)).ok).toBe(true);
    for (const f of [png, jpeg, webpLossy, webpLossless, webpExtended]) { expect(checkImage(f(4097, 100)).ok).toBe(false); expect(checkImage(f(100, 4097)).ok).toBe(false); expect(checkImage(f(8000, 8000)).ok).toBe(false); }
    expect(checkImage(png(32, 32)).ok).toBe(true);
    for (const f of [png, jpeg, webpLossy]) { expect(checkImage(f(31, 200)).ok).toBe(false); expect(checkImage(f(200, 1)).ok).toBe(false); expect(checkImage(f(0, 0)).ok).toBe(false); }
  });
  it("rejects files over 4 MB even when the header is fine", () => {
    const big = new Uint8Array(AVATAR_MAX_BYTES + 1); big.set(png(300, 300));
    expect(checkImage(big)).toMatchObject({ ok: false, message: expect.stringContaining("4 MB") });
    const edge = new Uint8Array(AVATAR_MAX_BYTES); edge.set(png(300, 300)); expect(checkImage(edge).ok).toBe(true);
  });
});

describe("profile fields", () => {
  it("accepts only real currencies from the list", () => {
    expect(CURRENCIES.length).toBeGreaterThanOrEqual(20);
    for (const [c] of CURRENCIES) expect(c).toMatch(/^[A-Z]{3}$/);
    expect(isCurrency("EUR")).toBe(true); expect(isCurrency("usd")).toBe(false); expect(isCurrency("XXX")).toBe(false); expect(isCurrency("")).toBe(false); expect(isCurrency("USDX")).toBe(false);
    expect(preferencesSchema.safeParse({ units: "auto", currency: "GBP" }).success).toBe(true);
    expect(preferencesSchema.safeParse({ units: "auto", currency: "ZZZ" }).success).toBe(false);
    expect(preferencesSchema.safeParse({ units: "cubits", currency: "USD" }).success).toBe(false);
  });
  it("accepts a real country or none, and nothing else", () => {
    for (const c of ["", "GH", "US", "GB", "XK"]) expect(isProfileCountry(c)).toBe(true);
    for (const c of ["gh", "Ghana", "ZZ", "other", "GHA", " GH"]) expect(isProfileCountry(c)).toBe(false);
  });
  it("limits contact details and keeps phone numbers to phone characters", () => {
    const ok = { phone: "+233 24 123 4567", phone_alt: "", country: "GH", address_line: "12 Palm Road", city: "Kumasi", region: "Ashanti", postal_code: "AK-039" };
    expect(contactSchema.safeParse(ok).success).toBe(true);
    expect(contactSchema.safeParse({ ...ok, phone: "call me maybe" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, phone: "1".repeat(41) }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, city: "x".repeat(121) }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, address_line: "line one\nline two" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...ok, country: "Nowhere" }).success).toBe(false);
  });
  it("accepts a fixed list of professions and a short company name", () => {
    for (const p of ["homeowner", "architect", "engineer", "technologist", "developer", "contractor", "other"]) expect(profileSchema.safeParse({ profession: p, company: "" }).success).toBe(true);
    expect(profileSchema.safeParse({ profession: "admin", company: "" }).success).toBe(false);
    expect(profileSchema.safeParse({ profession: "engineer", company: "c".repeat(121) }).success).toBe(false);
    expect(profileSchema.parse({ profession: "other", company: "  Acme  " }).company).toBe("Acme");
  });
  it("makes initials from the name, or from the email when there is no name", () => {
    expect(initials("Jamie Davis")).toBe("JD"); expect(initials("  ana  ")).toBe("A"); expect(initials("Mary Ann Smith")).toBe("MS"); expect(initials("", "kofi@example.com")).toBe("K"); expect(initials("", "")).toBe("?");
  });
});

describe("password rules", () => {
  it("asks for the current password, a long enough new one and a matching repeat", () => {
    expect(passwordProblem("", "long-enough-1", "long-enough-1")).toMatch(/current password/);
    expect(passwordProblem("old-password-1", "short", "short")).toMatch(/at least 10/);
    expect(passwordProblem("old-password-1", "x".repeat(73), "x".repeat(73))).toMatch(/72/);
    expect(passwordProblem("same-password-1", "same-password-1", "same-password-1")).toMatch(/different/);
    expect(passwordProblem("old-password-1", "new-password-22", "new-password-23")).toMatch(/do not match/);
    expect(passwordProblem("old-password-1", "new-password-22", "new-password-22")).toBeNull();
    expect(passwordProblem("old-password-1", "x".repeat(10), "x".repeat(10))).toBeNull();
  });
});
