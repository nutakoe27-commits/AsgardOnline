import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const fail = (status, message) => Object.assign(Error(message), { status });
const hash = (s) => createHash('sha256').update(s).digest('hex');
export function accessTables(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS crm_staff(login TEXT PRIMARY KEY, role TEXT NOT NULL, proof TEXT NOT NULL,
    secret TEXT NOT NULL, used INTEGER NOT NULL DEFAULT -1);
    CREATE TABLE IF NOT EXISTS crm_sessions(token TEXT PRIMARY KEY, login TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS crm_audit(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,world TEXT NOT NULL,
      season INTEGER NOT NULL,request TEXT NOT NULL,change TEXT NOT NULL,detail TEXT NOT NULL,UNIQUE(actor,request));`);
}
export function base32(hex) {
  const bits = [...Buffer.from(hex, 'hex')].map((b) => b.toString(2).padStart(8, '0')).join('');
  return bits
    .match(/.{1,5}/g)
    .map((s) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(s.padEnd(5, '0'), 2)])
    .join('');
}
export function otp(secret, step) {
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', Buffer.from(secret, 'hex')).update(time).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0');
}
export function provision(db, login, role) {
  if (!/^[a-z][a-z0-9_-]{2,31}$/.test(login) || !['owner', 'viewer'].includes(role))
    throw Error('Проверьте имя и роль.');
  accessTables(db);
  const password = randomBytes(32).toString('base64url'),
    secret = randomBytes(20).toString('hex');
  const added = db
    .prepare('INSERT OR IGNORE INTO crm_staff(login,role,proof,secret) VALUES(?,?,?,?)')
    .run(login, role, hash(password), secret).changes;
  return added ? { login, password, secret: base32(secret) } : null;
}
export function access(db, clock = Date.now) {
  accessTables(db);
  const attempts = new Map();
  function login(body) {
    const now = clock(),
      name = body.login;
    if (
      typeof name !== 'string' ||
      !/^[a-z][a-z0-9_-]{2,31}$/.test(name) ||
      typeof body.password !== 'string' ||
      typeof body.code !== 'string'
    )
      throw fail(401, 'Проверьте данные входа.');
    for (const [k, b] of attempts) if (b.until <= now) attempts.delete(k);
    const key = db.prepare('SELECT * FROM crm_staff WHERE login=?').get(name);
    const bucket = key ? name : '*';
    const budget = attempts.get(bucket) || { n: 0, until: now + 60000 };
    if (budget.n >= 10) throw fail(429, 'Повторите вход через минуту.');
    budget.n++;
    attempts.set(bucket, budget);
    const good = timingSafeEqual(
      Buffer.from(hash(body.password)),
      Buffer.from(key?.proof || '0'.repeat(64)),
    );
    const counter = Math.floor(now / 30000);
    const step =
      key && good && /^\d{6}$/.test(body.code)
        ? [counter, counter - 1, counter + 1].find(
            (s) =>
              s >= 0 &&
              s > key.used &&
              timingSafeEqual(Buffer.from(otp(key.secret, s)), Buffer.from(body.code)),
          )
        : undefined;
    if (step === undefined) throw fail(401, 'Проверьте имя, пароль и одноразовый код.');
    const token = randomBytes(32).toString('hex');
    db.exec('SAVEPOINT crm_login');
    try {
      if (
        !db.prepare('UPDATE crm_staff SET used=? WHERE login=? AND used<?').run(step, name, step).changes
      )
        throw fail(401, 'Дождитесь следующего кода.');
      db.prepare('DELETE FROM crm_sessions WHERE expires<=?').run(now);
      db.prepare('INSERT INTO crm_sessions VALUES(?,?,?)').run(hash(token), name, now + 8 * 3600000);
      db.exec('RELEASE crm_login');
    } catch (e) {
      db.exec('ROLLBACK TO crm_login; RELEASE crm_login');
      throw e;
    }
    attempts.delete(bucket);
    return token;
  }
  const session = (token) =>
    token &&
    db
      .prepare(
        'SELECT s.login,role FROM crm_sessions s JOIN crm_staff USING(login) WHERE token=? AND expires>?',
      )
      .get(hash(token), clock());
  return {
    login,
    session,
    logout(token) {
      if (token) db.prepare('DELETE FROM crm_sessions WHERE token=?').run(hash(token));
    },
  };
}
