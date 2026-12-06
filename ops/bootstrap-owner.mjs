// Run locally inside the game container after the domain passes its checks.
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { accountStore } from '../hall-store.mjs';
import { base32, setRole, transaction } from './security.mjs';

const db = new DatabaseSync(join(process.env.ASGARD_DATA || 'data', 'world.sqlite'));
db.exec('PRAGMA busy_timeout=5000');
const owner = db.prepare("SELECT name FROM ops_staff JOIN accounts USING(player) WHERE role='owner' ORDER BY name");
async function bootstrap() {
  if (owner.get()) return;
  const accounts = accountStore(db);
  const name = 'ops-' + randomBytes(6).toString('hex');
  const password = randomBytes(24).toString('base64url');
  const identity = await accounts.credentials('register', { name, password });
  const player = randomUUID();
  const secret = transaction(db, () => {
    if (owner.get()) return;
    accounts.register(player, identity);
    db.prepare('INSERT INTO ops_profile(player,joined) VALUES(?,?)').run(player, Date.now());
    return setRole(db, 'console', player, 'owner', 'Первый доступ владельца на домене');
  });
  if (secret) {
    console.log('Сохраните данные первого входа. Они показываются один раз.');
    console.log('Логин:', name);
    console.log('Пароль:', password);
    console.log('Ключ для приложения-аутентификатора (TOTP, SHA-1, 6 цифр, 30 секунд):', base32(secret));
    return true;
  }
}
try {
  if (!(await bootstrap())) console.log('Доступ владельца уже настроен:', owner.all().map(r => r.name).join(', '));
} finally {
  db.close();
}
