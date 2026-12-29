// Typical room sizes. They are used when the user does not give a size, and
// they are planning suggestions, not legal minimums. Areas are in square
// metres and "side" is the shortest width a room of that kind should keep.
import type { Space } from "./schema";

export interface Standard { words: RegExp; label: string; category: Space["category"]; area: number; side: number }
/** The first match wins, so the more specific names come first. */
export const STANDARDS: Standard[] = [
  { words: /master|main bed|primary bed/, label: "Master bedroom", category: "sleeping", area: 18, side: 3.2 },
  { words: /guest bed|spare bed/, label: "Guest bedroom", category: "sleeping", area: 14, side: 2.8 },
  { words: /bed ?room|bedroom|nursery|kids? room|child/, label: "Bedroom", category: "sleeping", area: 14, side: 2.8 },
  { words: /en-?suite|master bath/, label: "Ensuite", category: "wet", area: 4.5, side: 1.5 },
  { words: /half bath|powder|cloak|guest (toilet|wc)|\bwc\b|toilet|lavatory|water closet/, label: "Half bathroom", category: "wet", area: 2.2, side: 1.1 },
  { words: /shower room|wet room/, label: "Shower room", category: "wet", area: 4, side: 1.4 },
  { words: /bath/, label: "Bathroom", category: "wet", area: 6, side: 1.8 },
  { words: /walk-?in (wardrobe|closet)|dressing/, label: "Walk-in wardrobe", category: "storage", area: 4.5, side: 1.8 },
  { words: /wardrobe|closet/, label: "Wardrobe", category: "storage", area: 2.4, side: 0.9 },
  { words: /make-?up|vanity|dressing table/, label: "Makeup area", category: "flexible", area: 2.5, side: 1.2 },
  { words: /laundry|utility/, label: "Laundry", category: "service", area: 5, side: 1.6 },
  { words: /pantry/, label: "Pantry", category: "storage", area: 4, side: 1.2 },
  { words: /kitchen/, label: "Kitchen", category: "kitchen", area: 14, side: 2.6 },
  { words: /dining/, label: "Dining room", category: "living", area: 12, side: 3 },
  { words: /family lounge|lounge|living|sitting|family room/, label: "Living room", category: "living", area: 24, side: 3.6 },
  { words: /study|home office|office/, label: "Study", category: "work", area: 11, side: 2.6 },
  { words: /gym/, label: "Gym", category: "flexible", area: 20, side: 3.2 },
  { words: /prayer/, label: "Prayer room", category: "flexible", area: 12, side: 2.6 },
  { words: /store|storage|box room/, label: "Store", category: "storage", area: 6, side: 1.5 },
  { words: /garage/, label: "Garage", category: "parking", area: 18, side: 3 },
  { words: /class/, label: "Classroom", category: "teaching", area: 55, side: 6 },
  { words: /consult|treatment|ward/, label: "Consulting room", category: "care", area: 16, side: 3 },
  { words: /shop|retail/, label: "Shop", category: "retail", area: 40, side: 4 },
];
/** The typical size for a room of this name, or null for a name the app does not know. */
export const standardFor = (name: string): Standard | null => STANDARDS.find((s) => s.words.test(name.toLowerCase())) ?? null;
/** Size to use for a new room: what the user said, else the typical size, else a plain default. */
export const sizeFor = (name: string, given?: number | null) => given && given > 0 ? given : standardFor(name)?.area ?? 12;
