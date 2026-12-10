/** Stable, versioned recipe. Numeric choices are persisted; labels can evolve. */
export type BotanicalRecipe = {
  version: 1;
  plant: number;
  palette: number;
  layout: number;
  pattern: number;
};

export const botanicalPlants = [
  { id: 0, key: "rice", name: "水稻", note: "看見日南" },
  { id: 1, key: "taro", name: "芋頭", note: "深入日南" },
  { id: 2, key: "saccharum", name: "甜根子草", note: "風吹過日南" },
  { id: 3, key: "broussonetia", name: "構樹", note: "形塑日南" },
  { id: 4, key: "koelreuteria", name: "臺灣欒樹", note: "染出日南" },
  { id: 5, key: "casuarina", name: "木麻黃", note: "守住日南" },
] as const;

/** Art palettes inspired by plant dye and local landscapes, not dye recipes. */
export const botanicalPalettes: readonly { id: number; name: string; colors: readonly [string, string, string, string] }[] = [
  { id: 0, name: "金色田野", colors: ["#d2aa5b", "#8e9b6f", "#718e8b", "#3b4e46"] },
  { id: 1, name: "海風藍綠", colors: ["#c9c3a0", "#88a59a", "#4e8594", "#2d515a"] },
  { id: 2, name: "土地陶紅", colors: ["#d2ac83", "#b77962", "#938b6a", "#625044"] },
  { id: 3, name: "落日藕紫", colors: ["#d6b797", "#c39096", "#9b819b", "#685565"] },
  { id: 4, name: "林間苔綠", colors: ["#b9b68b", "#819970", "#568b80", "#305249"] },
  { id: 5, name: "晨霧灰藍", colors: ["#c4bdab", "#9ea9a4", "#788a96", "#3e5260"] },
];

export const botanicalLayouts = [
  { id: 0, name: "一枝伸展" },
  { id: 1, name: "田野相伴" },
  { id: 2, name: "環抱成圈" },
  { id: 3, name: "兩枝對望" },
  { id: 4, name: "散步小徑" },
  { id: 5, name: "留一片白" },
] as const;

export const botanicalPatterns = [
  { id: 0, name: "稻田小徑" },
  { id: 1, name: "溪流彎彎" },
  { id: 2, name: "海風慢慢" },
  { id: 3, name: "鐵道往返" },
  { id: 4, name: "遠山層層" },
  { id: 5, name: "聚落日常" },
] as const;

/** Digital paper interpretations; the material names are visual choices. */
export const paperStocks = [
  { id: 0, name: "米白纖維", note: "暖暖的，像一頁手作紙。", color: "#f6efdf" },
  { id: 1, name: "月白細紋", note: "輕輕的，留一點安靜。", color: "#f8f7f0" },
  { id: 2, name: "青灰葉影", note: "淡淡的綠，像清晨。", color: "#e7eee7" },
  { id: 3, name: "淡粉花箋", note: "一點點粉，收好今天。", color: "#f3e5df" },
  { id: 4, name: "淺金稻紙", note: "帶一點陽光的顏色。", color: "#f2e6c9" },
  { id: 5, name: "暖灰布紋", note: "細細的紋路，慢慢讀。", color: "#eae5dd" },
] as const;

export const defaultBotanicalRecipe: BotanicalRecipe = { version: 1, plant: 0, palette: 0, layout: 0, pattern: 0 };
export const botanicalCombinationCount = 6 ** 4;
export const continuousBotanicalCombinationCount = paperStocks.length * botanicalCombinationCount;

export function isBotanicalRecipe(value: unknown): value is BotanicalRecipe {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return Object.keys(input).length === 5 && input.version === 1 &&
    ["plant", "palette", "layout", "pattern"].every(key => Number.isInteger(input[key]) && Number(input[key]) >= 0 && Number(input[key]) < 6);
}

export function botanicalRecipeCode(recipe: BotanicalRecipe): string {
  return [recipe.plant, recipe.palette, recipe.layout, recipe.pattern].map(value => value + 1).join("");
}

export function botanicalRecipeName(recipe: BotanicalRecipe): string {
  return `${botanicalPlants[recipe.plant].name}・${botanicalPalettes[recipe.palette].name}`;
}
