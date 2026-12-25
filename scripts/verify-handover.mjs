#!/usr/bin/env node
// Read-only handover package check: SHA256SUMS match, duplicate files, email-like filenames.
// Usage: node scripts/verify-handover.mjs <package-dir>
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const root = process.argv[2];
if (!root) { console.error('Usage: node scripts/verify-handover.mjs <package-dir>'); process.exit(2); }

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path); else yield path;
  }
}
const sha = async path => createHash('sha256').update(await readFile(path)).digest('hex');
const rel = path => relative(root, path).split(sep).join('/');

const problems = [];
const hashes = new Map();
const files = [];
for await (const path of walk(root)) files.push(path);

for (const path of files) {
  const name = rel(path);
  if (/[^/\s]+@[^/\s]+\.[a-z]{2,}/i.test(name)) problems.push(`EMAIL_IN_FILENAME ${name}`);
  if (name === 'SHA256SUMS.txt') continue;
  const hash = await sha(path);
  hashes.set(hash, [...(hashes.get(hash) ?? []), name]);
}
for (const [hash, names] of hashes) if (names.length > 1) problems.push(`DUPLICATE ${hash.slice(0, 12)} ${names.join(' = ')}`);

const sums = await readFile(join(root, 'SHA256SUMS.txt'), 'utf8').catch(() => null);
if (sums === null) problems.push('MISSING SHA256SUMS.txt');
else {
  const listed = new Set();
  for (const line of sums.split(/\r?\n/).filter(Boolean)) {
    const match = line.match(/^([0-9a-f]{64})\s+\*?(.+)$/i);
    if (!match) { problems.push(`BAD_LINE ${line.slice(0, 60)}`); continue; }
    const [, expected, name] = match;
    listed.add(name);
    const actual = await sha(join(root, name)).catch(() => null);
    if (actual === null) problems.push(`MISSING_FILE ${name}`);
    else if (actual !== expected.toLowerCase()) problems.push(`HASH_MISMATCH ${name}`);
  }
  for (const path of files) {
    const name = rel(path);
    if (name !== 'SHA256SUMS.txt' && !listed.has(name)) problems.push(`UNLISTED ${name}`);
  }
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`OK ${files.length} files checked`);
