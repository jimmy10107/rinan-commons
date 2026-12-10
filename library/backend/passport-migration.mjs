import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export const passportMigrationSql = readFileSync(new URL('./migrations/passport-v1.sql', import.meta.url), 'utf8');
export const passportRecipeMigrationSql = readFileSync(new URL('./migrations/passport-v2.sql', import.meta.url), 'utf8');
const tableQuery = "SELECT sql FROM sqlite_master WHERE type='table' AND name='library_passport_stamps'";
const canonical = sql => String(sql).replace(/\bIF NOT EXISTS\s+/i, '').replace(/\s+/g, ' ')
  .replace(/\s*([(),;])\s*/g, '$1').replace(/;$/, '').trim();

function validateMigrationFiles() {
  if (!/^CREATE TABLE IF NOT EXISTS library_passport_stamps\s*\(/.test(passportMigrationSql)) {
    throw Error('Unexpected passport migration target');
  }
  const parser = new DatabaseSync(':memory:');
  try {
    const statement = parser.prepare(passportMigrationSql);
    if (passportMigrationSql.slice(statement.sourceSQL.length).trim()) throw Error('Expected one additive passport table statement');
    statement.run();
    if (passportRecipeMigrationSql.trim() !== 'ALTER TABLE library_passport_stamps ADD COLUMN recipe_json TEXT CHECK(recipe_json IS NULL OR (length(recipe_json)<=128 AND json_valid(recipe_json)));') {
      throw Error('Unexpected passport recipe migration; only the reviewed nullable column is allowed');
    }
    const recipeStatement = parser.prepare(passportRecipeMigrationSql);
    if (passportRecipeMigrationSql.slice(recipeStatement.sourceSQL.length).trim()) throw Error('Expected one additive passport recipe statement');
    recipeStatement.run();
    return parser.prepare(tableQuery).get().sql;
  } finally { parser.close(); }
}

// SQLite's own ALTER result is canonical for both fresh installs and upgrades.
// This avoids relaxing the existing key, FK, kind, design or timestamp checks.
export const passportV2SchemaSql = validateMigrationFiles();

export async function assertPassportSchema(query, version = 'passport-v2') {
  if (!['passport-v1', 'passport-v2'].includes(version)) throw Error('Unknown passport schema version');
  const rows = await query(tableQuery);
  if (rows.length !== 1) throw Error('Passport schema is missing; release stopped before upload. Run code-only with schema_migration=passport-v2.');
  // Includes the compound key, allowed kinds/designs, event timestamps and loan FK.
  // An unexpected existing table is never overwritten or altered to make it fit.
  const actual = canonical(rows[0].sql);
  if (actual === canonical(passportV2SchemaSql)) return;
  if (actual === canonical(passportMigrationSql)) {
    if (version === 'passport-v1') return;
    throw Error('Passport schema needs passport-v2; release stopped before upload. Run code-only with schema_migration=passport-v2.');
  }
  throw Error('Passport schema does not match a reviewed version; existing data was not changed');
}

export async function applyPassportMigration(query, version = 'passport-v2') {
  if (!['passport-v1', 'passport-v2'].includes(version)) throw Error('Unknown passport schema version');
  validateMigrationFiles();
  let existing = await query(tableQuery);
  let created = false;
  if (!existing.length) {
    await query(passportMigrationSql);
    created = true;
    existing = await query(tableQuery);
  }
  // Refuse any incompatible source before ALTER. Never recreate a live table.
  await assertPassportSchema(query, 'passport-v1');
  let upgraded = false;
  if (version === 'passport-v2' && canonical(existing[0]?.sql) === canonical(passportMigrationSql)) {
    await query(passportRecipeMigrationSql);
    upgraded = true;
  }
  await assertPassportSchema(query, version);
  return { created, upgraded };
}
