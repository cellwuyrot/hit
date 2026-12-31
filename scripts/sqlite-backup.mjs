import Database from 'better-sqlite3';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, copyFileSync, constants, existsSync, linkSync, mkdirSync, openSync, closeSync, fsyncSync, realpathSync, statSync, unlinkSync } from 'node:fs';
import { basename, dirname, isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

async function digest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function verifyBackup(file, expectedSha256) {
  if (expectedSha256 !== undefined && !/^[a-f0-9]{64}$/i.test(expectedSha256)) throw new Error('Нужна контрольная сумма SHA-256 из отчёта создания копии.');
  const source = realpathSync(resolve(file));
  if (!statSync(source).isFile()) throw new Error('Источник должен быть файлом SQLite.');
  if (existsSync(source + '-wal') && statSync(source + '-wal').size > 0) throw new Error('Проверяйте отдельную закрытую копию без WAL, а не работающую базу.');
  const db = new Database(source, { readonly: true, fileMustExist: true });
  let tables;
  try {
    db.pragma('query_only = ON');
    const integrity = db.pragma('integrity_check');
    if (integrity.length !== 1 || integrity[0].integrity_check !== 'ok') throw new Error('SQLite integrity_check не пройден.');
    if (db.pragma('foreign_key_check').length) throw new Error('Нарушены внешние ключи SQLite.');
    tables = db.prepare("SELECT count(*) AS count FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").get().count;
    if (!tables) throw new Error('В копии нет пользовательских таблиц.');
  } finally { db.close(); }
  const sha256 = await digest(source);
  if (expectedSha256 && sha256 !== expectedSha256.toLowerCase()) throw new Error('Контрольная сумма копии не совпадает.');
  return { path: source, bytes: statSync(source).size, sha256, tables, integrity: 'ok', foreignKeys: 'ok' };
}

async function publishNewFile(target, writeTemporary) {
  const destination = resolve(target);
  // Не заменяем ни БД, ни оставшиеся от другого файла WAL/SHM.
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    if (existsSync(destination + suffix)) throw new Error('Целевой путь или его служебные файлы уже существуют. Укажите новый путь.');
  }
  mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
  const temporary = resolve(dirname(destination), `.${basename(destination)}.${randomUUID()}.tmp`);
  const fd = openSync(temporary, 'wx', 0o600); closeSync(fd);
  try {
    await writeTemporary(temporary);
    const result = await verifyBackup(temporary);
    const handle = openSync(temporary, 'r+');
    try { fsyncSync(handle); } finally { closeSync(handle); }
    // Hard link публикует готовый файл атомарно и отказывает при существующем пути.
    // Временный и итоговый файлы лежат в одном каталоге/файловой системе.
    linkSync(temporary, destination);
    return { ...result, path: destination };
  } finally {
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      if (existsSync(temporary + suffix)) unlinkSync(temporary + suffix);
    }
  }
}

export async function createVerifiedBackup(source, target) {
  // Только явный путь: не читаем .env и не создаём отсутствующую рабочую БД.
  const sourcePath = realpathSync(resolve(source));
  if (!statSync(sourcePath).isFile()) throw new Error('Источник должен быть файлом SQLite.');
  if (sourcePath === resolve(target)) throw new Error('Источник и копия должны иметь разные пути.');
  return publishNewFile(target, async temporary => {
    const db = new Database(sourcePath, { readonly: true, fileMustExist: true });
    try { await db.backup(temporary); } finally { db.close(); }
    // Получаем самостоятельный файл, которому не нужны соседние WAL/SHM.
    const backup = new Database(temporary, { fileMustExist: true });
    try { backup.pragma('journal_mode = DELETE'); } finally { backup.close(); }
  });
}

export async function restoreToNewFile(source, target, expectedSha256) {
  if (!expectedSha256) throw new Error('Для восстановления нужна SHA-256 из отчёта создания копии.');
  const verified = await verifyBackup(source, expectedSha256);
  return publishNewFile(target, async temporary => {
    copyFileSync(verified.path, temporary, constants.COPYFILE_FICLONE);
    if (await digest(temporary) !== verified.sha256) throw new Error('Копия изменилась во время восстановления.');
  });
}

async function main() {
  const { values, positionals } = parseArgs({ options: { source: { type: 'string' }, target: { type: 'string' }, sha256: { type: 'string' }, help: { type: 'boolean' } }, allowPositionals: true });
  if (values.help || !positionals.length) {
    console.log('SQLite backup: явные абсолютные пути к файлам, без file: и без чтения .env.\ncreate --source <database.db> --target <new-backup.db>\nverify --source <backup.db> [--sha256 <hash>]\nrestore --source <backup.db> --target <new-database.db> --sha256 <hash>\nСуществующие файлы никогда не заменяются. restore создаёт только новый файл.');
    return;
  }
  const [command] = positionals;
  if (positionals.length !== 1 || !values.source || !['create', 'verify', 'restore'].includes(command)) throw new Error('Нужны команда create/verify/restore и --source. См. --help.');
  if (command !== 'verify' && !values.target) throw new Error('Нужен --target с новым именем файла.');
  if (command === 'verify' && values.target) throw new Error('Команда verify не принимает --target.');
  if (command === 'create' && values.sha256) throw new Error('Контрольная сумма формируется после создания копии; --sha256 здесь не нужен.');
  if (!isAbsolute(values.source) || (values.target && !isAbsolute(values.target))) throw new Error('Укажите абсолютные пути к файлам без префикса file:.');
  const result = command === 'create' ? await createVerifiedBackup(values.source, values.target)
    : command === 'restore' ? await restoreToNewFile(values.source, values.target, values.sha256)
    : await verifyBackup(values.source, values.sha256);
  console.log(JSON.stringify({ action: command, createdAt: new Date().toISOString(), ...result }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
