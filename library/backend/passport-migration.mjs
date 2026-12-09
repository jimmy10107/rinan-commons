import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export const passportMigrationSql = readFileSync(new URL('./migrations/passport-v1.sql', import.meta.url), 'utf8');
const tableQuery = "SELECT sql FROM sqlite_master WHERE type='table' AND name='library_passport_stamps'";
const canonical = sql => String(sql).replace(/\bIF NOT EXISTS\s+/i, '').replace(/\s+/g, ' ')
  .replace(/\s*([(),;])\s*/g, '$1').replace(/;$/, '').trim();

function validateMigrationFile() {
  if (!/^CREATE TABLE IF NOT EXISTS library_passport_stamps\s*\(/.test(passportMigrationSql)) {
    throw Error('Unexpected passport migration target');
  }
  const parser = new DatabaseSync(':memory:');
  try {
    const statement = parser.prepare(passportMigrationSql);
    if (passportMigrationSql.slice(statement.sourceSQL.length).trim()) throw Error('Expected one additive passport table statement');
    statement.run();
  } finally { parser.close(); }
}

export async function assertPassportSchema(query) {
  const rows = await query(tableQuery);
  if (rows.length !== 1) throw Error('Passport schema is missing; release stopped before upload. Run code-only with schema_migration=passport-v1.');
  // Includes the compound key, allowed kinds/designs, event timestamps and loan FK.
  // An unexpected existing table is never overwritten or altered to make it fit.
  if (canonical(rows[0].sql) !== canonical(passportMigrationSql)) {
    throw Error('Passport schema does not match passport-v1; existing data was not changed');
  }
}

export async function applyPassportMigration(query) {
  validateMigrationFile();
  const existing = await query(tableQuery);
  if (existing.length) {
    await assertPassportSchema(query);
    return { created: false };
  }
  await query(passportMigrationSql);
  await assertPassportSchema(query);
  return { created: true };
}
