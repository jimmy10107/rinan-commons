// Stable persisted design IDs. New artwork lives in woodblock-art.tsx.
export type StampDesign = "rice" | "river" | "rail";
export const stampDesigns: { id: StampDesign; name: string; note: string }[] = [
  { id: "rice", name: "稻穗", note: "把小小收穫留下來" },
  { id: "river", name: "溪流", note: "讓故事慢慢流動" },
  { id: "rail", name: "鐵道", note: "往下一段旅程出發" },
];
