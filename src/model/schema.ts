// Shared schemas for the brief, the site record and the building model.
// All lengths are metres and all areas are square metres. Plan origin is the
// north-west corner of the building: x grows east, y grows south.
import { z } from "zod";

export const BUILDING_TYPES = [
  "house", "apartments", "school", "clinic", "hall", "office",
  "hotel", "shop", "worship", "warehouse", "mixed", "other",
] as const;
export const SPACE_CATEGORIES = [
  "dwelling", "living", "sleeping", "wet", "kitchen", "work", "teaching", "care",
  "assembly", "retail", "service", "storage", "parking", "outdoor", "circulation", "flexible",
] as const;
export const FLOOR_CHOICES = ["any", "ground", "upper", "top", "every", "basement"] as const;

export const LIMITS = { storeys: 40, basements: 3, spaces: 80, roomsPerSpace: 200, totalRooms: 1500 } as const;

export const spaceSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(60),
  category: z.enum(SPACE_CATEGORIES),
  count: z.number().int().min(1).max(LIMITS.roomsPerSpace),
  /** Target area of ONE room, not of the whole group. */
  area: z.number().min(1.5).max(5000),
  floor: z.enum(FLOOR_CHOICES),
  stepFree: z.boolean(),
  /** Only for category "dwelling": bedrooms in one flat. */
  bedrooms: z.number().int().min(0).max(5),
});
export type Space = z.infer<typeof spaceSchema>;

export const assumptionSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().trim().min(1).max(240),
  confirmed: z.boolean(),
});

export const briefSchema = z.object({
  title: z.string().trim().min(1).max(80),
  buildingType: z.enum(BUILDING_TYPES),
  typeLabel: z.string().trim().min(1).max(60),
  storeys: z.number().int().min(1).max(LIMITS.storeys),
  basements: z.number().int().min(0).max(LIMITS.basements),
  spaces: z.array(spaceSchema).min(1).max(LIMITS.spaces),
  roof: z.enum(["flat", "gable", "hip"]),
  budget: z.string().trim().max(120),
  priorities: z.string().trim().max(600),
  assumptions: z.array(assumptionSchema).max(20),
  /** Requests that the app understood but cannot draw or check. */
  unsupported: z.array(z.string().trim().min(1).max(240)).max(20),
  confirmed: z.boolean(),
}).superRefine((b, ctx) => {
  const total = b.spaces.reduce((n, s) => n + s.count * (s.floor === "every" ? b.storeys : 1), 0);
  if (total > LIMITS.totalRooms) ctx.addIssue({ code: "custom", message: `This brief has ${total} rooms. The limit is ${LIMITS.totalRooms}.`, path: ["spaces"] });
  if (new Set(b.spaces.map((s) => s.id)).size !== b.spaces.length) ctx.addIssue({ code: "custom", message: "Each space needs its own id.", path: ["spaces"] });
});
export type Brief = z.infer<typeof briefSchema>;

/** How a site fact is known. Only "surveyed" and "tested" count as evidence. */
export const SOURCES = ["unknown", "user", "assumed", "extracted", "surveyed", "tested"] as const;
const fact = z.object({ value: z.string().trim().max(300), source: z.enum(SOURCES), date: z.string().max(10) });
export type SiteFact = z.infer<typeof fact>;
export const SITE_FACTS = ["groundInvestigation", "groundwater", "levels", "setbacks", "easements", "utilities", "drainage", "hazards"] as const;

export const siteSchema = z.object({
  country: z.enum(["", "GH", "US", "other"]),
  region: z.string().trim().max(80),
  locality: z.string().trim().max(80),
  plotWidth: z.number().positive().max(5000).nullable(),
  plotDepth: z.number().positive().max(5000).nullable(),
  plotSource: z.enum(SOURCES),
  ground: z.enum(["unknown", "clay", "sand", "rock", "fill", "sloping"]),
  facts: z.record(z.enum(SITE_FACTS), fact),
});
export type Site = z.infer<typeof siteSchema>;

export const emptySite = (): Site => ({
  country: "", region: "", locality: "", plotWidth: null, plotDepth: null, plotSource: "unknown", ground: "unknown",
  facts: Object.fromEntries(SITE_FACTS.map((k) => [k, { value: "", source: "unknown", date: "" }])) as Site["facts"],
});

const id = z.string().min(1).max(60);
const num = z.number().finite();
/** Which strip of the floor a room sits in. Rooms in one strip share its walls. */
export const roomSchema = z.object({
  id, levelId: id, name: z.string().trim().min(1).max(60), category: z.enum(SPACE_CATEGORIES),
  x: num, y: num, w: num.positive(), d: num.positive(),
  strip: z.string().max(20), role: z.enum(["room", "corridor", "stair", "lift", "entrance"]),
  stepFree: z.boolean(), spaceId: z.string().max(40).nullable(), target: num.nullable(),
  /** Rooms inside one flat share a unit id. */
  unit: z.string().max(60).nullable(),
});
export type Room = z.infer<typeof roomSchema>;

export const openingSchema = z.object({
  id, levelId: id, kind: z.enum(["door", "window", "passage"]),
  /** The host wall: a room, and either a neighbouring room or an outside face. */
  roomId: id, other: z.string().min(1).max(60),
  /** Centre of the opening as a fraction (0 to 1) of the shared wall. */
  at: num.min(0).max(1), width: num.min(0.5).max(12), height: num.min(0.4).max(6), sill: num.min(0).max(3),
});
export type Opening = z.infer<typeof openingSchema>;

export const levelSchema = z.object({ id, index: z.number().int(), name: z.string().max(40), elevation: num, height: num.min(2.4).max(9), width: num.positive(), depth: num.positive() });
export type Level = z.infer<typeof levelSchema>;

export const outsideSchema = z.object({ id, kind: z.enum(["parking", "terrace", "courtyard"]), name: z.string().max(60), x: num, y: num, w: num.positive(), d: num.positive(), bays: z.number().int().min(0) });

export const modelSchema = z.object({
  schemaVersion: z.literal(1),
  layout: z.enum(["compact", "slim", "courtyard"]),
  roof: z.enum(["flat", "gable", "hip"]),
  levels: z.array(levelSchema).min(1).max(LIMITS.storeys + LIMITS.basements),
  rooms: z.array(roomSchema).max(12000),
  openings: z.array(openingSchema).max(40000),
  outside: z.array(outsideSchema).max(20),
  courtyard: z.object({ x: num, y: num, w: num, d: num }).nullable(),
  /** Counter used to give every new object an id that is never reused. */
  nextId: z.number().int().min(1),
});
export type BuildingModel = z.infer<typeof modelSchema>;
