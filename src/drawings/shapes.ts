// A small drawing language. Plans, elevations and sections are described once
// with these shapes, then shown on screen as SVG or written to PDF as vectors.
export type Tone = "ink" | "muted" | "faint" | "paper" | "floor" | "wet" | "shared" | "glass" | "wall" | "wallAlt" | "roof" | "ground" | "green" | "parking" | "terrace" | "accent" | "none";
export type Shape =
  | { t: "rect"; x: number; y: number; w: number; h: number; fill: Tone; stroke?: Tone; sw?: number; dash?: boolean; id?: string }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; stroke: Tone; sw: number; dash?: boolean; id?: string }
  | { t: "poly"; pts: [number, number][]; fill: Tone; stroke?: Tone; sw?: number }
  | { t: "arc"; cx: number; cy: number; r: number; from: number; to: number; stroke: Tone; sw: number }
  | { t: "text"; x: number; y: number; text: string; size: number; tone?: Tone; anchor?: "start" | "middle" | "end"; bold?: boolean; rotate?: boolean };

/** Coordinates are metres. Line widths (sw) and text sizes are metres too. */
export interface Drawing { title: string; alt: string; x: number; y: number; w: number; h: number; shapes: Shape[] }

/** Colours on paper. The screen uses CSS variables with the same names. */
export const PAPER: Record<Exclude<Tone, "none">, string> = {
  ink: "#17201f", muted: "#56605e", faint: "#9aa3a0", paper: "#ffffff", floor: "#fbfbf9", wet: "#dfe9f0", shared: "#eef0ee", glass: "#a9c3d3",
  wall: "#dcc7ab", wallAlt: "#f4f3ef", roof: "#c6cac5", ground: "#c9b08c", green: "#cbd7b5", parking: "#e3e4df", terrace: "#efe6d8", accent: "#2146c7",
};
