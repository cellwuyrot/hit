import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import Database from 'better-sqlite3';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

const testRoot = resolve('test-results', 'tmp');
mkdirSync(testRoot, { recursive: true });
const dir = mkdtempSync(join(testRoot, 'tophitt-availability-'));
const env = { ...process.env, TEMP: testRoot, TMP: testRoot, DATABASE_URL: 'file:' + join(dir, 'test.db').replaceAll('\\', '/'),
  JWT_SECRET: 'availability-tests-only-not-for-production', NODE_ENV: 'test' };
try {
  // Применяем реальные SQL-миграции к отдельной базе без загрузки schema engine.
  const db = new Database(join(dir, 'test.db'));
  try {
    const migrations = readdirSync('prisma/migrations', { withFileTypes: true })
      .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
    for (const migration of migrations) db.exec(readFileSync(join('prisma/migrations', migration, 'migration.sql'), 'utf8'));
  } finally { db.close(); }
  const testFiles = process.argv.slice(2);
  const result = spawnSync('npx', ['tsx', '--test', ...(testFiles.length ? testFiles : ['tests/availability.test.ts'])], { stdio: 'inherit', env, shell: process.platform === 'win32' });
  if (result.status !== 0) process.exitCode = result.status || 1;
} finally {
  if (!resolve(dir).startsWith(testRoot + sep)) throw new Error('Unexpected test directory');
  rmSync(dir, { recursive: true, force: true });
}
