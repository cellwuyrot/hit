#!/usr/bin/env bash
# Historical in-place deployment. For the audit release use the separate-release
# procedure in docs/RELEASE_2026-12-31.md; npm ci/build here modify live files.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
APP_NAME="${PM2_APP_NAME:-tophitt}"
command -v pm2 >/dev/null || { echo "PM2 не установлен" >&2; exit 1; }
[[ -f .env ]] || { echo "Нет .env. Сохраните серверную конфигурацию перед обновлением" >&2; exit 1; }
pm2 describe "$APP_NAME" >/dev/null

# Use the existing application's Node binary before installing native modules.
app_pid="$(pm2 pid "$APP_NAME")"
if [[ "$app_pid" =~ ^[1-9][0-9]*$ ]] && [[ -e "/proc/$app_pid/exe" ]]; then
  app_node="$(readlink -f "/proc/$app_pid/exe")"
  if [[ "${app_node##*/}" == "node" && -x "$app_node" ]]; then
    export PATH="${app_node%/*}:$PATH"
  fi
fi
node -e '
const [major, minor] = process.versions.node.split(".").map(Number);
if (!((major === 20 && minor >= 19) || (major === 22 && minor >= 12) || major >= 24)) {
  console.error(`Node.js ${process.versions.node} несовместим с Prisma. Используйте ту же поддерживаемую версию Node.js, что и в PM2.`);
  process.exit(1);
}
console.log(`Сборка под Node.js ${process.version}, ABI ${process.versions.modules}`);
'
# Сборка до остановки сервиса: при ошибке работающий процесс не трогаем.
npm ci --include=dev
node -e 'const db = new (require("better-sqlite3"))(":memory:"); db.close()'
npx prisma validate
npx prisma generate
npm run lint
npm run build
pm2 stop "$APP_NAME"
echo "Создаю согласованную SQLite-копию перед миграцией..."
node --input-type=module <<'JS'
import 'dotenv/config';
import Database from 'better-sqlite3';
import { mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
const dbPath = (process.env.DATABASE_URL || 'file:./dev.db').replace(/^file:/, '');
if (!existsSync(dbPath)) throw new Error(`База не найдена: ${dbPath}. Проверьте DATABASE_URL; новая пустая база не будет создана.`);
mkdirSync('backups', { recursive: true });
const target = path.join('backups', `before-deploy-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
const db = new Database(dbPath, { readonly: true, fileMustExist: true });
try { await db.backup(target); console.log(`Backup: ${target}`); }
finally { db.close(); }
JS
# При ошибке миграции процесс намеренно остаётся остановленным: не запускаем
# новый код на несовместимой схеме. Копия находится в backups/.
npx prisma migrate deploy
pm2 restart "$APP_NAME" --update-env
pm2 save
pm2 status "$APP_NAME"
echo "Обновление завершено. Проверьте сайт и pm2 logs $APP_NAME --lines 50."
