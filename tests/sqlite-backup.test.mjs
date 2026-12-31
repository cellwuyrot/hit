import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';
import { createVerifiedBackup, verifyBackup, restoreToNewFile } from '../scripts/sqlite-backup.mjs';

function fixture(t) {
  const root = resolve('test-results/tmp'); mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, 'backup-'));
  const source = join(dir, 'source.db');
  const db = new Database(source);
  db.pragma('journal_mode = WAL'); db.pragma('wal_autocheckpoint = 0');
  db.exec("CREATE TABLE orders (id INTEGER PRIMARY KEY, label TEXT); INSERT INTO orders VALUES (1, 'Заказ из WAL');");
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  return { dir, source, db, backup: join(dir, 'backup.db'), restored: join(dir, 'restored.db') };
}

test('Online backup включает WAL и восстанавливается в самостоятельную неизменяемую по отношению к источнику копию', async t => {
  const f = fixture(t); assert.ok(existsSync(f.source + '-wal'));
  const info = await createVerifiedBackup(f.source, f.backup);
  assert.equal(info.integrity, 'ok'); assert.equal(info.foreignKeys, 'ok');
  assert.equal(info.tables, 1); assert.match(info.sha256, /^[a-f0-9]{64}$/);
  assert.equal(existsSync(f.backup + '-wal'), false);
  f.db.exec("INSERT INTO orders VALUES (2, 'После снимка')");
  const restored = await restoreToNewFile(f.backup, f.restored, info.sha256);
  assert.equal(restored.sha256, info.sha256);
  const db = new Database(f.restored, { readonly: true, fileMustExist: true });
  try { assert.deepEqual(db.prepare('SELECT * FROM orders').all(), [{ id: 1, label: 'Заказ из WAL' }]); } finally { db.close(); }
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM orders').get().n, 2);
  assert.equal(readdirSync(f.dir).some(name => name.includes('.tmp')), false);
});

test('Отсутствующий источник не превращается в пустую БД', async t => {
  const f = fixture(t), missing = join(f.dir, 'missing.db');
  await assert.rejects(createVerifiedBackup(missing, f.backup));
  assert.equal(existsSync(missing), false); assert.equal(existsSync(f.backup), false);
});

test('Резервная копия и восстановление отказываются перезаписывать файлы и оставшиеся sidecar-файлы', async t => {
  const f = fixture(t); const info = await createVerifiedBackup(f.source, f.backup);
  const saved = readFileSync(f.backup);
  await assert.rejects(createVerifiedBackup(f.source, f.backup), /уже существуют/);
  await assert.rejects(restoreToNewFile(f.backup, f.backup, info.sha256), /уже существуют/);
  assert.deepEqual(readFileSync(f.backup), saved);
  writeFileSync(f.restored + '-wal', 'stale');
  await assert.rejects(restoreToNewFile(f.backup, f.restored, info.sha256), /уже существуют/);
  assert.equal(existsSync(f.restored), false);
  assert.equal(readFileSync(f.restored + '-wal', 'utf8'), 'stale');
});

test('Неверная или отсутствующая SHA-256 блокирует восстановление', async t => {
  const f = fixture(t); await createVerifiedBackup(f.source, f.backup);
  await assert.rejects(restoreToNewFile(f.backup, f.restored), /SHA-256/);
  await assert.rejects(restoreToNewFile(f.backup, f.restored, '0'.repeat(64)), /не совпадает/);
  assert.equal(existsSync(f.restored), false);
});

test('Повреждённый источник не публикуется как успешная копия', async t => {
  const f = fixture(t), corrupt = join(f.dir, 'corrupt.db'); writeFileSync(corrupt, 'not sqlite');
  await assert.rejects(createVerifiedBackup(corrupt, f.backup));
  assert.equal(existsSync(f.backup), false);
  assert.equal(readdirSync(f.dir).some(name => name.includes('.tmp')), false);
});

test('Пустая схема и нарушенные внешние ключи не проходят проверку выпуска', async t => {
  const f = fixture(t), invalid = join(f.dir, 'invalid.db');
  const db = new Database(invalid);
  try {
    db.exec('VACUUM');
    await assert.rejects(verifyBackup(invalid), /нет пользовательских таблиц/);
    db.pragma('foreign_keys = OFF');
    db.exec('CREATE TABLE parent (id INTEGER PRIMARY KEY); CREATE TABLE child (id INTEGER REFERENCES parent(id)); INSERT INTO child VALUES (99)');
    await assert.rejects(createVerifiedBackup(invalid, f.backup), /внешние ключи/);
  } finally { db.close(); }
  assert.equal(existsSync(f.backup), false);
});

test('CLI выводит проверяемый JSON и возвращает ошибку при попытке заменить готовую копию', async t => {
  const f = fixture(t);
  const command = (...args) => spawnSync(process.execPath, ['scripts/sqlite-backup.mjs', ...args], { encoding: 'utf8' });
  const created = command('create', '--source', f.source, '--target', f.backup);
  assert.equal(created.status, 0, created.stderr);
  const info = JSON.parse(created.stdout);
  assert.equal(info.action, 'create'); assert.equal(info.integrity, 'ok');
  const checked = command('verify', '--source', f.backup, '--sha256', info.sha256);
  assert.equal(checked.status, 0, checked.stderr);
  const conflict = command('create', '--source', f.source, '--target', f.backup);
  assert.equal(conflict.status, 1); assert.match(conflict.stderr, /уже существуют/);
});
