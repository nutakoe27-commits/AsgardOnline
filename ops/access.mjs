import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { base32, roles, securityTables, setRole, transaction } from './security.mjs';
const [login, role, ...note] = process.argv.slice(2);
if (!login || ![...Object.keys(roles), 'remove'].includes(role) || note.join(' ').trim().length < 4)
  throw Error('node ops/access.mjs ИМЯ РОЛЬ "Причина изменения"');
const db = new DatabaseSync(join(process.env.ASGARD_DATA || 'data', 'world.sqlite'));
db.exec('PRAGMA busy_timeout=5000');
securityTables(db);
const account = db
  .prepare('SELECT player,name FROM accounts WHERE login=?')
  .get(login.normalize('NFKC').toLowerCase());
if (!account) throw Error('Сначала зарегистрируйте игровой аккаунт.');
const secret = transaction(db, () => setRole(db, 'console', account.player, role, note.join(' '), true));
if (secret)
  console.log(
    'Введите этот ключ в приложение-аутентификатор (TOTP, 6 цифр, 30 секунд):',
    base32(secret)
  );
console.log('Роль:', role);
db.close();
