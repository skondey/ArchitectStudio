// Builds the pictures for step 1 with the same generator the projects use.
import { elevation } from "@/drawings/drawings";
import { generateModel } from "@/model/generate";
import { BUILDING_TYPES } from "@/model/schema";
import { templateBrief, TYPE_NAMES } from "@/model/templates";
import type { Choice } from "./building-picker";
import { DrawingView } from "./ui";

const ABOUT: Record<string, [string, number]> = { house: ["Family homes of any size", 2], apartments: ["Blocks of flats", 5], school: ["Classrooms, offices and a hall", 2], clinic: ["Consulting, treatment and waiting rooms", 1], hall: ["Large gathering space with support rooms", 1], office: ["Open and private work areas", 6], hotel: ["Guest rooms with shared areas", 6], shop: ["Retail space with storage", 1], worship: ["Main hall with meeting rooms", 1], warehouse: ["Large storage with a small office", 1], mixed: ["Shops below, homes above", 4], other: ["A flexible starting list", 2] };
let cached: Choice[] | undefined;
export const buildingChoices = () => (cached ??= BUILDING_TYPES.map((type) => {
  const d = elevation(generateModel(templateBrief(type, ABOUT[type][1]), "compact"), "S");
  return { type, name: TYPE_NAMES[type], about: ABOUT[type][0], picture: <DrawingView hidden d={{ ...d, shapes: d.shapes.filter((s) => s.t !== "text") }} /> };
}));
