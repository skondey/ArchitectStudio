// Shared schemas for the brief, the site record and the building model.
// All lengths are metres and all areas are square metres. Plan origin is the
// north-west corner of the building: x grows east, y grows south.
import { z } from "zod";
import { COLOR_IDS, FLOOR_IDS, ITEM_KINDS, OPENING_STYLES, STYLE_IDS, WALL_IDS, type OpeningStyle } from "./catalog";
import { isCountry } from "./regions";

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
  /** Stairs the user asked for. 0 lets the app choose. */
  stairs: z.number().int().min(0).max(2).default(0),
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

/** One layer of ground from a borehole or test pit log. Depths are metres below ground level. */
export const soilLayerSchema = z.object({ from: z.number().min(0).max(200), to: z.number().min(0).max(200), description: z.string().trim().min(1).max(200), spt: z.number().int().min(0).max(100).nullable().default(null) });
export type SoilLayer = z.infer<typeof soilLayerSchema>;
/** Ground data. Nothing here is guessed: a number is either typed in, read from a report and confirmed, or left empty. */
export const soilSchema = z.object({
  /** Allowable bearing pressure in kilopascals (kN/m²). */
  bearing: z.number().positive().max(5000).nullable(),
  /** "tested" only when the user confirms the number comes from a ground investigation report. */
  bearingSource: z.enum(["unknown", "assumed", "user", "extracted", "tested"]),
  foundingDepth: z.number().min(0.3).max(30).nullable(),
  groundwaterDepth: z.number().min(0).max(100).nullable(),
  layers: z.array(soilLayerSchema).max(30),
  reportFileId: z.string().max(60).nullable(),
  /** What was read from the report and where, so a person can check it against the page. */
  evidence: z.array(z.object({ field: z.string().max(60), value: z.string().max(200), page: z.number().int().min(0).max(5000).nullable(), quote: z.string().max(400), verified: z.boolean().optional() })).max(40),
  reportNote: z.string().max(400),
}).default({ bearing: null, bearingSource: "unknown", foundingDepth: null, groundwaterDepth: null, layers: [], reportFileId: null, evidence: [], reportNote: "" });

export const siteSchema = z.object({
  country: z.string().refine(isCountry, "Choose a country from the list."),
  region: z.string().trim().max(80),
  locality: z.string().trim().max(80),
  plotWidth: z.number().positive().max(5000).nullable(),
  plotDepth: z.number().positive().max(5000).nullable(),
  plotSource: z.enum(SOURCES),
  ground: z.enum(["unknown", "clay", "sand", "rock", "fill", "sloping"]),
  facts: z.record(z.enum(SITE_FACTS), fact),
  soil: soilSchema,
});
export type Site = z.infer<typeof siteSchema>;

export const emptySite = (): Site => ({
  country: "", region: "", locality: "", plotWidth: null, plotDepth: null, plotSource: "unknown", ground: "unknown",
  soil: { bearing: null, bearingSource: "unknown", foundingDepth: null, groundwaterDepth: null, layers: [], reportFileId: null, evidence: [], reportNote: "" },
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
  /** How far the room's outer wall steps back from the edge of the floor. The
   *  covered space this leaves is a porch, veranda or balcony. */
  setback: num.min(0).max(12).default(0),
  /** True when the space left by the setback is open to the sky: a notch in the outline, not a porch. */
  open: z.boolean().default(false),
  floor: z.enum(FLOOR_IDS).nullable().default(null), wall: z.enum(WALL_IDS).nullable().default(null),
  /** "auto" rooms show suggested furniture. "custom" rooms show only the pieces saved in the model. */
  furnished: z.enum(["auto", "custom"]).default("auto"),
  /** For a room carved out of another room, such as an ensuite: the id of the room it opens from. */
  within: z.string().max(60).nullable().default(null),
});
export type Room = z.infer<typeof roomSchema>;

export const openingSchema = z.object({
  id, levelId: id, kind: z.enum(["door", "window", "passage"]),
  /** The host wall: a room, and either a neighbouring room or an outside face. */
  roomId: id, other: z.string().min(1).max(60),
  /** Centre of the opening as a fraction (0 to 1) of the shared wall. */
  at: num.min(0).max(1), width: num.min(0.5).max(12), height: num.min(0.4).max(6), sill: num.min(0).max(3),
  style: z.enum(Object.keys(OPENING_STYLES) as [OpeningStyle, ...OpeningStyle[]]).default("auto"),
  /** Placed or changed by a person, so later edits leave it alone. */
  fixed: z.boolean().default(false),
});
export type Opening = z.infer<typeof openingSchema>;

export const levelSchema = z.object({ id, index: z.number().int(), name: z.string().max(40), elevation: num, height: num.min(2.4).max(9), width: num.positive(), depth: num.positive() });
export type Level = z.infer<typeof levelSchema>;

export const outsideSchema = z.object({ id, kind: z.enum(["parking", "terrace", "courtyard"]), name: z.string().max(60), x: num, y: num, w: num.positive(), d: num.positive(), bays: z.number().int().min(0) });

/** A piece of furniture. x and y are its centre. At rot 0 its back faces north. */
export const itemSchema = z.object({ id, roomId: id, kind: z.enum(ITEM_KINDS), x: num, y: num, w: num.min(0.1).max(12), d: num.min(0.1).max(12), h: num.min(0.01).max(6), rot: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]), color: z.enum(COLOR_IDS) });
export type Item = z.infer<typeof itemSchema>;

export const modelSchema = z.object({
  schemaVersion: z.literal(1),
  layout: z.enum(["compact", "slim", "courtyard"]),
  roof: z.enum(["flat", "gable", "hip"]),
  levels: z.array(levelSchema).min(1).max(LIMITS.storeys + LIMITS.basements),
  rooms: z.array(roomSchema).max(12000),
  openings: z.array(openingSchema).max(40000),
  outside: z.array(outsideSchema).max(20),
  courtyard: z.object({ x: num, y: num, w: num, d: num }).nullable(),
  /** One of the five styles, or null for designs made before styles existed. */
  style: z.enum(STYLE_IDS).nullable().default(null),
  /** Finishes chosen instead of the ones that come with the style. */
  outsideFinish: z.object({ wall: z.string().max(30), accent: z.string().max(30), roof: z.string().max(30), frame: z.string().max(30), door: z.string().max(30) }).partial().default({}),
  /** Roof rise for each metre of half depth. Null follows the style. */
  pitch: num.min(0.1).max(1.5).nullable().default(null),
  furniture: z.array(itemSchema).max(6000).default([]),
  /** Counter used to give every new object an id that is never reused. */
  nextId: z.number().int().min(1),
});
export type BuildingModel = z.infer<typeof modelSchema>;
