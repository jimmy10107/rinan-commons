import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReviewBook } from "./review-memory";

// The standalone shelf stores its public catalogue as a JSON array before .map().
// Read that public data at build time; the preview never queries the live D1.
export function readReviewCatalog(): ReviewBook[] {
  const source = readFileSync(join(process.cwd(), "public/books/data.js"), "utf8");
  const raw = source.match(/\bconst BASE=(\[[\s\S]*?\])\.map\(/)?.[1];
  if (!raw) throw new Error("Public shelf catalogue format changed; review import needs verification.");
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows) || !rows.length) throw new Error("Empty review catalogue.");
  const seen = new Set<string>();
  return rows.map(row => {
    if (!Array.isArray(row) || !Number.isSafeInteger(row[0]) || row[0] < 1 || typeof row[1] !== "string" || typeof row[3] !== "string") {
      throw new Error("Invalid public shelf row.");
    }
    const number = String(row[0]).padStart(3, "0");
    const id = "book-" + number;
    if (seen.has(id)) throw new Error("Duplicate public shelf ID.");
    seen.add(id);
    const cover = "/books/assets/covers/" + number + ".webp";
    return {
      id,
      title: row[1],
      author: row[3],
      ...(typeof row[10] === "string" ? { isbn: row[10] } : {}),
      cover: existsSync(join(process.cwd(), "public", cover)) ? cover : "",
      available: 1,
    };
  });
}
