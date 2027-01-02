// Finishes, the five design styles and the furniture list. This is data, so a
// new finish or chair needs one line here and no new code. Colours and sizes are
// typical ones for a concept. They are not products and carry no prices.

/** How a surface looks close up. The 3D view paints each of these once. */
export type Texture = "plain" | "wood" | "tile" | "marble" | "terrazzo" | "concrete" | "brick" | "stone" | "render" | "carpet" | "boards" | "siding" | "rooftile" | "metal" | "slats" | "soil" | "gravel" | "grass" | "block";
export interface Finish { name: string; texture: Texture; color: string; /** Second colour: grout, mortar or grain. */ line?: string; /** Metres covered by one repeat. */ size?: number }

export const FLOOR_FINISHES = {
  oak: { name: "Oak boards", texture: "wood", color: "#c79a66", line: "#8f673c", size: 1.8 }, walnut: { name: "Walnut boards", texture: "wood", color: "#7a5237", line: "#4c301e", size: 1.8 }, ash: { name: "Pale ash boards", texture: "wood", color: "#dcc6a4", line: "#b0946c", size: 1.8 },
  porcelain: { name: "Light porcelain tile", texture: "tile", color: "#e4e1da", line: "#b9b4aa", size: 1.2 }, slate: { name: "Dark slate tile", texture: "tile", color: "#565b5e", line: "#3a3e40", size: 1.2 }, terracotta: { name: "Terracotta tile", texture: "tile", color: "#b96f4b", line: "#d9b79c", size: 0.8 },
  marble: { name: "White marble", texture: "marble", color: "#eeece8", line: "#a9a6a2", size: 2.4 }, terrazzo: { name: "Terrazzo", texture: "terrazzo", color: "#ddd8ce", line: "#8d6f5b", size: 1 }, concrete: { name: "Polished concrete", texture: "concrete", color: "#a9a8a4", line: "#86857f", size: 2.4 },
  carpetgrey: { name: "Grey carpet", texture: "carpet", color: "#8d9095", line: "#6d7075", size: 0.6 }, carpetsand: { name: "Sand carpet", texture: "carpet", color: "#cbb99c", line: "#ab997c", size: 0.6 },
} as const satisfies Record<string, Finish>;
export const WALL_FINISHES = {
  white: { name: "White paint", texture: "plain", color: "#f7f5f0" }, linen: { name: "Linen paint", texture: "plain", color: "#ebe2d2" }, sage: { name: "Sage paint", texture: "plain", color: "#a9b59b" }, clay: { name: "Clay paint", texture: "plain", color: "#c98f71" }, sky: { name: "Pale blue paint", texture: "plain", color: "#bccfd8" }, navy: { name: "Navy paint", texture: "plain", color: "#2f4259" }, charcoal: { name: "Charcoal paint", texture: "plain", color: "#4a4d50" }, ochre: { name: "Ochre paint", texture: "plain", color: "#d6a84e" },
  brickwall: { name: "Exposed brick", texture: "brick", color: "#a4573f", line: "#cfc3b4", size: 0.9 }, barewall: { name: "Bare concrete", texture: "concrete", color: "#b0aea8", line: "#8d8b85", size: 2.4 }, slatwall: { name: "Timber slats", texture: "slats", color: "#b58756", line: "#6b4a2b", size: 0.8 },
  whitetile: { name: "White wall tile", texture: "tile", color: "#f2f3f1", line: "#c3c6c4", size: 0.6 }, greentile: { name: "Green wall tile", texture: "tile", color: "#6f9484", line: "#a9c0b5", size: 0.6 }, marblewall: { name: "Marble wall", texture: "marble", color: "#ece9e4", line: "#a19d98", size: 2.4 },
} as const satisfies Record<string, Finish>;
export const OUTSIDE_FINISHES = {
  whiterender: { name: "White render", texture: "render", color: "#f1eee6", line: "#dedacf", size: 1.6 }, sandrender: { name: "Sand render", texture: "render", color: "#dcc6a2", line: "#c6ae88", size: 1.6 }, clayrender: { name: "Clay render", texture: "render", color: "#c4805c", line: "#ab6a48", size: 1.6 }, greyrender: { name: "Warm grey render", texture: "render", color: "#b7b1a7", line: "#a09a90", size: 1.6 }, charcoalrender: { name: "Charcoal render", texture: "render", color: "#46494b", line: "#393c3e", size: 1.6 },
  redbrick: { name: "Red brick", texture: "brick", color: "#9c503a", line: "#cdbfae", size: 0.9 }, greybrick: { name: "Grey brick", texture: "brick", color: "#8c8a86", line: "#c9c6bf", size: 0.9 }, stone: { name: "Natural stone", texture: "stone", color: "#a99c88", line: "#776c5b", size: 1.6 },
  timber: { name: "Warm timber boards", texture: "boards", color: "#a9754a", line: "#6d4628", size: 1.2 }, blacktimber: { name: "Black timber boards", texture: "boards", color: "#34363a", line: "#1d1f22", size: 1.2 }, paletimber: { name: "Pale timber boards", texture: "boards", color: "#cfb48d", line: "#9d8059", size: 1.2 },
  fairconcrete: { name: "Fair-faced concrete", texture: "concrete", color: "#b3b1ab", line: "#918f89", size: 2.4 }, whitesiding: { name: "White siding", texture: "siding", color: "#eeeeea", line: "#c5c6c2", size: 0.8 }, blockwork: { name: "Laterite block", texture: "block", color: "#b5673f", line: "#d8b79b", size: 1.2 },
} as const satisfies Record<string, Finish>;
export const ROOF_FINISHES = {
  claytile: { name: "Clay tile", texture: "rooftile", color: "#b1623f", size: 1.4 }, slatetile: { name: "Slate", texture: "rooftile", color: "#59616a", size: 1.4 }, browntile: { name: "Brown concrete tile", texture: "rooftile", color: "#7a5a48", size: 1.4 },
  charcoalmetal: { name: "Charcoal metal", texture: "metal", color: "#3f4448", line: "#2b2f32", size: 1 }, greenmetal: { name: "Green metal", texture: "metal", color: "#51695a", line: "#3b4f43", size: 1 }, redmetal: { name: "Red metal", texture: "metal", color: "#94382b", line: "#702719", size: 1 }, membrane: { name: "Pale roof membrane", texture: "concrete", color: "#c9c7c0", line: "#b5b3ac", size: 2.4 },
} as const satisfies Record<string, Finish>;
export const FRAME_FINISHES = { black: { name: "Black", texture: "plain", color: "#26282a" }, bronze: { name: "Bronze", texture: "plain", color: "#5b4634" }, whiteframe: { name: "White", texture: "plain", color: "#f5f4f0" }, timberframe: { name: "Timber", texture: "plain", color: "#a4703f" }, silver: { name: "Silver", texture: "plain", color: "#a9adb0" } } as const satisfies Record<string, Finish>;
export const DOOR_FINISHES = { oakdoor: { name: "Oak", texture: "boards", color: "#b07c49", line: "#7c5128", size: 1 }, darkdoor: { name: "Dark timber", texture: "boards", color: "#5a3a26", line: "#3a2416", size: 1 }, blackdoor: { name: "Black", texture: "plain", color: "#2a2c2e" }, bluedoor: { name: "Blue", texture: "plain", color: "#3c6178" }, reddoor: { name: "Red", texture: "plain", color: "#a13d2d" }, greendoor: { name: "Green", texture: "plain", color: "#4c6a55" } } as const satisfies Record<string, Finish>;
/** Materials seen only where the building or the ground is cut. */
export const HIDDEN_FINISHES = {
  rc: { name: "Concrete", texture: "concrete", color: "#aeaca5", line: "#7f7d77", size: 1.2 }, hardcore: { name: "Hardcore", texture: "gravel", color: "#9c9486", line: "#6d675c", size: 0.9 }, grass: { name: "Grass", texture: "grass", color: "#86a05c", line: "#6d8748", size: 3 },
  topsoil: { name: "Topsoil", texture: "soil", color: "#5a4431", line: "#3b2b1d", size: 1.2 }, claysoil: { name: "Clay", texture: "soil", color: "#a3694a", line: "#7d4b31", size: 1.6 }, sandsoil: { name: "Sand", texture: "soil", color: "#d5b988", line: "#b1935f", size: 1.2 }, gravelsoil: { name: "Gravel", texture: "gravel", color: "#aa9a80", line: "#75684f", size: 1.2 }, siltsoil: { name: "Silt", texture: "soil", color: "#a99a80", line: "#87795f", size: 1.4 }, lateritesoil: { name: "Laterite", texture: "gravel", color: "#b4582f", line: "#7e3819", size: 1.4 }, rocksoil: { name: "Rock", texture: "stone", color: "#8d8c8a", line: "#5b5a58", size: 2 }, fillsoil: { name: "Made ground", texture: "gravel", color: "#8b7a66", line: "#5a4d3e", size: 1.6 }, subsoil: { name: "Subsoil, type not known", texture: "soil", color: "#b0926c", line: "#8e7350", size: 1.6 },
} as const satisfies Record<string, Finish>;
export const FINISHES: Record<string, Finish> = { ...FLOOR_FINISHES, ...WALL_FINISHES, ...OUTSIDE_FINISHES, ...ROOF_FINISHES, ...FRAME_FINISHES, ...DOOR_FINISHES, ...HIDDEN_FINISHES };
const keys = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
export const FLOOR_IDS = keys(FLOOR_FINISHES), WALL_IDS = keys(WALL_FINISHES);

/** Parts of the outside that can be given their own finish. */
export const OUTSIDE_PARTS = { wall: "Main walls", accent: "Feature walls", roof: "Roof", frame: "Window frames", door: "Doors" } as const;
export type OutsidePart = keyof typeof OUTSIDE_PARTS;
export const PART_FINISHES: Record<OutsidePart, Record<string, Finish>> = { wall: OUTSIDE_FINISHES, accent: OUTSIDE_FINISHES, roof: ROOF_FINISHES, frame: FRAME_FINISHES, door: DOOR_FINISHES };

export const STYLE_IDS = ["contemporary", "tropical", "industrial", "mediterranean", "nordic"] as const;
export type StyleId = (typeof STYLE_IDS)[number];
export interface Style {
  name: string; about: string; roof: "flat" | "gable" | "hip"; /** Roof rise for each metre of half depth. */ pitch: number; /** How far the roof reaches past the walls. */ eaves: number;
  outside: Record<OutsidePart, string>;
  /** Feature walls: behind porches only, or the whole ground floor as well. */ accentGround: boolean;
  /** Height of the band at each floor. */ band: number;
  detail: { frameBox?: boolean; fins?: boolean; grid?: boolean; arches?: boolean; shutters?: boolean; steel?: boolean };
  floor: { main: string; wet: string; sleep: string }; inside: { main: string; wet: string };
}
export const STYLES: Record<StyleId, Style> = {
  contemporary: { name: "Contemporary", about: "White volumes, a flat roof in a crisp frame, wide glass and warm timber at the entrance.", roof: "flat", pitch: 0.48, eaves: 0.6, outside: { wall: "whiterender", accent: "timber", roof: "membrane", frame: "black", door: "oakdoor" }, accentGround: false, band: 0.3, detail: { frameBox: true }, floor: { main: "oak", wet: "porcelain", sleep: "oak" }, inside: { main: "white", wet: "marblewall" } },
  tropical: { name: "Tropical modern", about: "Deep shade for hot sun and heavy rain: a wide hipped roof, timber screens and stone.", roof: "hip", pitch: 0.5, eaves: 1.1, outside: { wall: "sandrender", accent: "stone", roof: "charcoalmetal", frame: "bronze", door: "darkdoor" }, accentGround: false, band: 0.18, detail: { fins: true }, floor: { main: "terrazzo", wet: "slate", sleep: "walnut" }, inside: { main: "linen", wet: "greentile" } },
  industrial: { name: "Urban industrial", about: "Brick, exposed concrete bands, black steel canopies and gridded windows.", roof: "flat", pitch: 0.48, eaves: 0.4, outside: { wall: "redbrick", accent: "fairconcrete", roof: "membrane", frame: "black", door: "blackdoor" }, accentGround: false, band: 0.42, detail: { grid: true, steel: true }, floor: { main: "concrete", wet: "slate", sleep: "walnut" }, inside: { main: "white", wet: "whitetile" } },
  mediterranean: { name: "Mediterranean modern", about: "Soft white walls, arched verandas, painted shutters and a low clay roof.", roof: "hip", pitch: 0.36, eaves: 0.55, outside: { wall: "whiterender", accent: "clayrender", roof: "claytile", frame: "timberframe", door: "bluedoor" }, accentGround: false, band: 0.14, detail: { arches: true, shutters: true }, floor: { main: "terracotta", wet: "terracotta", sleep: "terracotta" }, inside: { main: "linen", wet: "whitetile" } },
  nordic: { name: "Nordic minimal", about: "A steep gable, black boards over pale timber, and quiet, simple openings.", roof: "gable", pitch: 0.8, eaves: 0.28, outside: { wall: "blacktimber", accent: "paletimber", roof: "charcoalmetal", frame: "black", door: "oakdoor" }, accentGround: false, band: 0.08, detail: {}, floor: { main: "ash", wet: "porcelain", sleep: "ash" }, inside: { main: "white", wet: "whitetile" } },
};

export const OPENING_STYLES = { auto: "Match the style", casement: "Casement", sliding: "Sliding", picture: "One large pane", louvre: "Louvres", grid: "Gridded", panel: "Panelled door", glazed: "Glazed door", plain: "Plain door" } as const;
export type OpeningStyle = keyof typeof OPENING_STYLES;
export const WINDOW_STYLES: OpeningStyle[] = ["auto", "casement", "sliding", "picture", "louvre", "grid"], DOOR_STYLES: OpeningStyle[] = ["auto", "panel", "glazed", "plain", "sliding"];

export const COLORS = { oat: "#e4dac8", grey: "#8a8f94", charcoal: "#3f4346", sage: "#8c9b7f", forest: "#3f5a47", blue: "#4a6782", rust: "#b0593a", ochre: "#cf9f45", blush: "#d6aa9c", oak: "#b98a57", walnut: "#6e4a31", white: "#f5f3ee", black: "#26282a" } as const;
export type ColorId = keyof typeof COLORS;
export const COLOR_IDS = keys(COLORS);

/** w is measured along the back, d from back to front, h is the height. All in metres. */
export interface CatalogItem { name: string; group: string; w: number; d: number; h: number; color: ColorId; /** Stands against a wall when placed. */ wall: boolean; /** Lies flat, so other pieces may stand on it. */ flat?: boolean }
const c = (group: string, name: string, w: number, d: number, h: number, color: ColorId, wall = false, flat = false): CatalogItem => ({ name, group, w, d, h, color, wall, ...(flat ? { flat } : {}) });
export const CATALOG = {
  sofa: c("Living", "Sofa", 2.2, 0.95, 0.8, "grey", true), cornersofa: c("Living", "Corner sofa", 2.7, 1.9, 0.8, "oat", true), armchair: c("Living", "Armchair", 0.85, 0.85, 0.8, "rust"), coffee: c("Living", "Coffee table", 1.1, 0.6, 0.38, "oak"), tv: c("Living", "TV and unit", 1.8, 0.42, 1.25, "walnut", true), bookcase: c("Living", "Bookcase", 1.2, 0.35, 2, "oak", true), rug: c("Living", "Rug", 2.4, 1.7, 0.02, "oat", false, true), lamp: c("Living", "Floor lamp", 0.4, 0.4, 1.6, "black"), plant: c("Living", "Plant", 0.5, 0.5, 1.4, "forest"),
  doublebed: c("Bedroom", "Double bed", 1.6, 2.1, 1.05, "oat", true), kingbed: c("Bedroom", "King bed", 1.9, 2.15, 1.05, "blue", true), singlebed: c("Bedroom", "Single bed", 0.95, 2.05, 0.95, "sage", true), bedside: c("Bedroom", "Bedside table", 0.45, 0.4, 0.5, "oak", true), wardrobe: c("Bedroom", "Wardrobe", 1.8, 0.6, 2.15, "white", true), dresser: c("Bedroom", "Dressing table", 1.1, 0.45, 1.5, "oak", true), cot: c("Bedroom", "Cot", 1.25, 0.7, 0.9, "white", true),
  dining: c("Dining and kitchen", "Dining table for six", 1.8, 1.75, 0.86, "oak"), smalldining: c("Dining and kitchen", "Dining table for four", 1.2, 1.65, 0.86, "oak"), roundtable: c("Dining and kitchen", "Round table for four", 1.7, 1.7, 0.86, "walnut"), kitchenrun: c("Dining and kitchen", "Kitchen units", 3, 0.62, 2.1, "white", true), island: c("Dining and kitchen", "Kitchen island", 1.8, 0.9, 0.92, "forest"), fridge: c("Dining and kitchen", "Fridge", 0.7, 0.68, 1.85, "grey", true),
  wc: c("Bathroom", "Toilet", 0.42, 0.66, 0.8, "white", true), basin: c("Bathroom", "Basin and mirror", 0.6, 0.45, 1.8, "white", true), vanity: c("Bathroom", "Vanity unit and mirror", 1.2, 0.5, 1.8, "white", true), shower: c("Bathroom", "Shower", 0.93, 0.93, 2, "white", true), bath: c("Bathroom", "Bath", 1.7, 0.75, 0.58, "white", true), washer: c("Bathroom", "Washing machine", 0.6, 0.6, 0.85, "white", true), cubicle: c("Bathroom", "Toilet cubicle", 1, 1.5, 2, "grey", true),
  desk: c("Work", "Desk and chair", 1.5, 1.3, 0.95, "oak", true), workstation: c("Work", "Four desks", 2.6, 2.6, 1.1, "white"), meeting: c("Work", "Meeting table", 3.6, 2.1, 0.95, "walnut"), cabinet: c("Work", "Storage cabinet", 1.2, 0.42, 1.8, "white", true), reception: c("Work", "Reception desk", 2.4, 0.8, 1.1, "walnut"),
  schooldesk: c("Public", "School desk for two", 1.2, 0.95, 0.75, "oak"), chair: c("Public", "Chair", 0.5, 0.5, 0.85, "blue"), shelf: c("Public", "Shelving", 2.4, 0.6, 1.6, "oak"), racking: c("Public", "Warehouse racking", 6, 1.2, 3.2, "rust"), couch: c("Public", "Examination couch", 0.75, 1.95, 0.8, "sage", true), lectern: c("Public", "Teacher's desk", 1.6, 0.6, 0.76, "oak"), cafetable: c("Public", "Café table for four", 1.7, 1.7, 0.86, "oak"),
} as const satisfies Record<string, CatalogItem>;
export type ItemKind = keyof typeof CATALOG;
export const ITEM_KINDS = keys(CATALOG);
export const finishOf = (id: string | null | undefined): Finish | undefined => (id ? FINISHES[id] : undefined);
