// A small drawing language. Plans, elevations and sections are described once
// with these shapes, then shown on screen as SVG or written to PDF as vectors.
export type Tone = "ink" | "muted" | "faint" | "paper" | "floor" | "wet" | "shared" | "glass" | "wall" | "wallAlt" | "roof" | "ground" | "green" | "parking" | "terrace" | "timber" | "shade" | "furniture" | "frame" | "sky" | "glassDeep" | "leaf" | "trunk" | "plinth" | "tile" | "pipeCold" | "pipeHot" | "drain" | "power" | "light" | "footing" | "soil" | "poche" | "accent" | "none";
/** Groups of marks a person can switch off in the workspace. Exports always include all of them. */
export type Layer = "furniture" | "dimensions" | "labels";
export type Shape =
  | { layer?: Layer; t: "rect"; x: number; y: number; w: number; h: number; fill: Tone; /** A real colour, used instead of the tone. */ paint?: string; stroke?: Tone; sw?: number; dash?: boolean; id?: string; /** Drawn on top, but clicks go to what is under it. */ through?: boolean }
  | { layer?: Layer; t: "line"; x1: number; y1: number; x2: number; y2: number; stroke: Tone; sw: number; dash?: boolean; id?: string }
  | { layer?: Layer; t: "poly"; pts: [number, number][]; fill: Tone; paint?: string; stroke?: Tone; sw?: number }
  /** Many small marks drawn as one, such as brick joints or stones in concrete. */
  | { t: "path"; lines: [number, number][][]; closed?: boolean; paint?: string; ink?: string; sw: number }
  | { layer?: Layer; t: "arc"; cx: number; cy: number; r: number; from: number; to: number; stroke: Tone; sw: number }
  | { layer?: Layer; t: "text"; x: number; y: number; text: string; size: number; tone?: Tone; anchor?: "start" | "middle" | "end"; bold?: boolean; rotate?: boolean };

/** Coordinates are metres. Line widths (sw) and text sizes are metres too. */
export interface Drawing { title: string; alt: string; x: number; y: number; w: number; h: number; shapes: Shape[] }

/** Colours on paper. The screen uses CSS variables with the same names. */
export const PAPER: Record<Exclude<Tone, "none">, string> = {
  ink: "#292C28", muted: "#6E7369", faint: "#A6AA9A", paper: "#FAF9F4", floor: "#FBFAF6", wet: "#F3F2EA", shared: "#EFEEE5", poche: "#D6D3C6", glass: "#a9c3d3",
  wall: "#dcc7ab", wallAlt: "#f4f3ef", roof: "#c6cac5", ground: "#c9b08c", green: "#cbd7b5", parking: "#E6E6DE", terrace: "#EFEBDD", timber: "#b98a5e", shade: "#a89a86", furniture: "#f0ede6", frame: "#f7f5ef", sky: "#dcebf3", glassDeep: "#86a6ba", leaf: "#7fa05f", trunk: "#80644a", plinth: "#bdb09b", tile: "#a7aca6", pipeCold: "#1d6fb8", pipeHot: "#c8431f", drain: "#6b4a2b", power: "#b3261e", light: "#b58105", footing: "#6d6a63", soil: "#cdbb9c", accent: "#4E6655",
};
