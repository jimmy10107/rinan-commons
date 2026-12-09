import { readFileSync } from "node:fs";
import { join } from "node:path";

export type BookMetadata = {
  category: string;
  isbn?: string;
  summary?: string;
  subtitle?: string;
};

export type BookMetadataMap = Record<string, BookMetadata>;

// Read at build time so the borrowing page and the public shelf share one
// catalogue. Availability always comes from the authenticated borrowing API.
// Client components must import only the types from this server-side module.
export function readBookMetadata(): BookMetadataMap {
  const source = readFileSync(join(process.cwd(), "public/books/data.js"), "utf8");
  const raw = source.match(/\bconst BASE=(\[[\s\S]*?\])\.map\(/)?.[1];
  if (!raw) throw new Error("Public shelf catalogue format changed; book metadata needs verification.");
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows) || !rows.length) throw new Error("Empty public shelf catalogue.");
  const metadata: BookMetadataMap = {};
  for (const row of rows) {
    if (!Array.isArray(row) || !Number.isSafeInteger(row[0]) || row[0] < 1 || typeof row[5] !== "string" || !row[5].trim()) {
      throw new Error("Invalid public shelf category record.");
    }
    const id = "book-" + String(row[0]).padStart(3, "0");
    if (metadata[id]) throw new Error("Duplicate public shelf book ID.");
    metadata[id] = {
      category: row[5].trim(),
      ...(typeof row[10] === "string" && row[10] ? { isbn: row[10] } : {}),
      ...(typeof row[8] === "string" && row[8] ? { summary: row[8] } : {}),
      ...(typeof row[2] === "string" && row[2] ? { subtitle: row[2] } : {}),
    };
  }
  return metadata;
}
