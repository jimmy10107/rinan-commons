import type { CSSProperties } from "react";

export type StampDesign = "rice" | "river" | "rail";
export const stampDesigns: { id: StampDesign; name: string; note: string }[] = [
  { id: "rice", name: "稻穗", note: "把小小收穫留下來" },
  { id: "river", name: "溪流", note: "讓故事慢慢流動" },
  { id: "rail", name: "鐵道", note: "往下一段旅程出發" },
];

// These are original activity motifs, not a redraw or substitute for the
// official Rinan Commons logo. The official artwork is used separately.
const paths: Record<StampDesign, string[]> = {
  rice: [
    "M43 76C41 58 43 42 55 24",
    "M46 61C35 62 29 54 30 48C39 48 44 53 46 61Z",
    "M44 50C33 50 29 41 31 35C40 36 44 42 44 50Z",
    "M48 39C41 35 41 27 45 23C52 28 53 34 48 39Z",
    "M44 60C53 62 62 56 63 49C53 48 47 52 44 60Z",
    "M46 48C56 49 64 42 63 35C54 37 49 41 46 48Z",
    "M52 36C61 36 67 29 66 23C58 24 53 29 52 36Z",
    "M32 76C42 73 50 73 60 76",
  ],
  river: [
    "M24 39C34 28 43 49 54 39S69 31 77 37",
    "M23 52C34 40 44 63 55 51S70 44 78 50",
    "M24 65C35 54 44 76 56 64S70 57 77 63",
    "M35 26L39 22M65 25L68 21",
  ],
  rail: [
    "M43 25L29 76M58 25L72 76",
    "M39 34H62M37 44H65M34 55H68M31 67H72",
    "M28 78H74M45 18H56",
  ],
};

export function StampArtwork({ design, className, style }: { design: StampDesign; className?: string; style?: CSSProperties }) {
  return <svg viewBox="0 0 100 100" fill="none" className={className} style={style} aria-hidden="true">
    <circle cx="50" cy="50" r="46" stroke="currentColor" strokeWidth="1.8" />
    <circle cx="50" cy="50" r="41.5" stroke="currentColor" strokeWidth=".8" strokeDasharray="2 3" />
    <g stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      {paths[design].map((d, index) => <path key={index} d={d} />)}
    </g>
  </svg>;
}

export function paintStamp(context: CanvasRenderingContext2D, design: StampDesign, size = 512) {
  context.clearRect(0, 0, size, size);
  context.save();
  context.scale(size / 100, size / 100);
  context.strokeStyle = "#345b76";
  context.lineWidth = 1.8;
  context.beginPath(); context.arc(50, 50, 46, 0, Math.PI * 2); context.stroke();
  context.lineWidth = .8; context.setLineDash([2, 3]);
  context.beginPath(); context.arc(50, 50, 41.5, 0, Math.PI * 2); context.stroke();
  context.setLineDash([]); context.lineWidth = 2.1; context.lineCap = "round"; context.lineJoin = "round";
  for (const d of paths[design]) context.stroke(new Path2D(d));
  context.restore();
}
