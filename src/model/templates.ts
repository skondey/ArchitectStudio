// Starting room lists for each building type. They are planning suggestions,
// not legal minimums, and the user can change every line.
import { AREA_SCALE, profileFor, profileNote } from "./regions";
import type { Brief, Space } from "./schema";

type Row = [name: string, category: Space["category"], count: number, area: number, floor?: Space["floor"], extra?: Partial<Space>];
export const TYPE_NAMES: Record<Brief["buildingType"], string> = {
  house: "House", apartments: "Apartment building", school: "School", clinic: "Clinic", hall: "Community hall", office: "Office building",
  hotel: "Hotel", shop: "Shop", worship: "Place of worship", warehouse: "Warehouse", mixed: "Mixed-use building", other: "Building",
};
const ROWS: Record<Brief["buildingType"], (storeys: number) => Row[]> = {
  house: (n) => [["Living room", "living", 1, 26, "ground"], ["Kitchen and dining", "kitchen", 1, 22, "ground"], ["Master bedroom", "sleeping", 1, 16, n > 1 ? "upper" : "any"], ["Bedroom", "sleeping", 2, 12, n > 1 ? "upper" : "any"], ["Bathroom", "wet", n > 1 ? 2 : 1, 5.5, n > 1 ? "upper" : "any"], ["Toilet", "wet", 1, 2.5, "ground", { stepFree: true }], ["Utility room", "service", 1, 5, "ground"], ["Terrace", "outdoor", 1, 20], ["Parking space", "parking", 1, 14]],
  apartments: (n) => [["Two-bedroom flat", "dwelling", Math.max(1, n - 1) * 4, 72, n > 1 ? "upper" : "any", { bedrooms: 2 }], ["One-bedroom flat", "dwelling", 2, 50, "ground", { bedrooms: 1, stepFree: true }], ["Refuse and recycling room", "service", 1, 14, "ground"], ["Plant room", "service", 1, 16, "ground"], ["Parking space", "parking", Math.max(2, n * 2), 14]],
  school: () => [["Classroom", "teaching", 8, 60], ["Science room", "teaching", 1, 80], ["Library", "teaching", 1, 90], ["Assembly hall", "assembly", 1, 220, "ground"], ["Staff room", "work", 1, 40, "ground"], ["Head teacher's office", "work", 1, 18, "ground"], ["Toilets", "wet", 1, 28, "every", { stepFree: true }], ["Store", "storage", 1, 14, "every"], ["Play area", "outdoor", 1, 200]],
  clinic: () => [["Waiting area", "care", 1, 50, "ground"], ["Reception", "work", 1, 16, "ground"], ["Consulting room", "care", 6, 16], ["Treatment room", "care", 2, 22], ["Pharmacy", "retail", 1, 26, "ground"], ["Laboratory", "care", 1, 28], ["Accessible toilet", "wet", 2, 6, "every", { stepFree: true }], ["Clean store", "storage", 1, 10, "every"], ["Staff room", "work", 1, 24]],
  hall: () => [["Main hall", "assembly", 1, 260, "ground"], ["Meeting room", "work", 2, 35], ["Kitchen", "kitchen", 1, 25, "ground"], ["Toilets", "wet", 2, 20, "ground", { stepFree: true }], ["Store", "storage", 1, 25, "ground"], ["Office", "work", 1, 16]],
  office: () => [["Open office", "work", 2, 110, "every"], ["Meeting room", "work", 2, 20, "every"], ["Kitchenette", "kitchen", 1, 12, "every"], ["Toilets", "wet", 2, 16, "every", { stepFree: true }], ["Reception", "work", 1, 30, "ground"], ["Plant room", "service", 1, 20, "ground"], ["Parking space", "parking", 12, 14]],
  hotel: () => [["Guest room", "sleeping", 24, 26, "upper"], ["Lobby", "living", 1, 70, "ground"], ["Restaurant", "assembly", 1, 110, "ground"], ["Kitchen", "kitchen", 1, 50, "ground"], ["Accessible guest room", "sleeping", 2, 32, "ground", { stepFree: true }], ["Office", "work", 1, 18, "ground"], ["Toilets", "wet", 1, 22, "ground", { stepFree: true }], ["Linen store", "storage", 1, 10, "every"], ["Parking space", "parking", 12, 14]],
  shop: () => [["Shop floor", "retail", 1, 120, "ground"], ["Stock room", "storage", 1, 40, "ground"], ["Office", "work", 1, 14], ["Toilet", "wet", 1, 5, "ground", { stepFree: true }]],
  worship: () => [["Worship hall", "assembly", 1, 320, "ground"], ["Meeting room", "work", 3, 30], ["Office", "work", 1, 16], ["Kitchen", "kitchen", 1, 20, "ground"], ["Toilets", "wet", 2, 20, "ground", { stepFree: true }], ["Store", "storage", 1, 18, "ground"], ["Parking space", "parking", 20, 14]],
  warehouse: () => [["Storage hall", "assembly", 1, 600, "ground"], ["Loading area", "service", 1, 60, "ground"], ["Office", "work", 2, 20], ["Staff room", "work", 1, 24], ["Toilets", "wet", 1, 16, "ground", { stepFree: true }]],
  mixed: (n) => [["Shop", "retail", 4, 55, "ground"], ["Two-bedroom flat", "dwelling", Math.max(1, n - 1) * 4, 72, n > 1 ? "upper" : "any", { bedrooms: 2 }], ["Refuse room", "service", 1, 14, "ground"], ["Plant room", "service", 1, 16, "ground"], ["Parking space", "parking", 8, 14]],
  other: () => [["Main room", "flexible", 1, 60, "ground"], ["Office", "work", 2, 16], ["Toilets", "wet", 1, 14, "every", { stepFree: true }], ["Store", "storage", 1, 14, "ground"]],
};
/** Low buildings start with the pitched roof most people would expect. */
const roofFor = (type: Brief["buildingType"], storeys: number): Brief["roof"] => (storeys > 3 ? "flat" : type === "hall" || type === "worship" ? "gable" : ["house", "school", "clinic"].includes(type) ? "hip" : "flat");
export const makeSpace = (n: number, [name, category, count, area, floor = "any", extra = {}]: Row): Space => ({ id: `s${n}`, name, category, count, area, floor, stepFree: false, bedrooms: 0, ...extra });

export function templateBrief(type: Brief["buildingType"], storeys: number, country = ""): Brief {
  // Typical sizes differ a little between places, so the starting sizes follow the country when it is known.
  const profile = profileFor(country), scale = AREA_SCALE[profile], spaces = ROWS[type](storeys).map((r, i) => { const s = makeSpace(i + 1, r), k = scale[s.category]; return k ? { ...s, area: Math.round((s.area * k) / 0.5) * 0.5 } : s; });
  const text = [
    `Room sizes are starting suggestions, not legal minimums. ${profileNote(profile)}`,
    ...(storeys > 1 && type === "house" ? ["Upper floors are reached by stairs only, with no lift."] : []),
    ...(storeys > 1 && type !== "house" ? ["Two stairs and at least one lift are drawn. A fire and access specialist must confirm the number and size."] : []),
    ...(type === "house" ? [] : [`This is concept planning only. ${/^[aeiou]/i.test(TYPE_NAMES[type]) ? "An" : "A"} ${TYPE_NAMES[type].toLowerCase()} needs specialist fire, structure, access and services design.`]),
  ];
  return {
    title: `My ${TYPE_NAMES[type].toLowerCase()}`, buildingType: type, typeLabel: TYPE_NAMES[type], storeys, basements: 0, spaces, roof: roofFor(type, storeys), stairs: 0, budget: "", priorities: "",
    assumptions: text.map((t, i) => ({ id: `a${i + 1}`, text: t, confirmed: false })), unsupported: [], confirmed: false,
  };
}
