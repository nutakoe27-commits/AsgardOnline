import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

export const fail = (status, message) => Object.assign(Error(message), { status });
const hash = (value) => createHash('sha256').update(value).digest('hex');
const validLogin = (name) => typeof name === 'string' && /^[a-z][a-z0-9_-]{2,31}$/.test(name);
const deriveKey = promisify(scrypt);
const dummyProof = 'scrypt$' + '0'.repeat(32) + '$' + '0'.repeat(64);
let activeHashes = 0;

async function derive(password, salt) {
  if (activeHashes >= 3) throw fail(429, 'Попробуйте ещё раз через несколько секунд.');
  activeHashes++;
  try {
    return await deriveKey(password, salt, 32);
  } finally {
    activeHashes--;
  }
}

function validateStaff(login, role) {
  if (!validLogin(login))
    throw fail(
      400,
      'Логин должен начинаться с латинской буквы и содержать 3–32 строчные буквы, цифры, дефисы или подчёркивания.',
    );
  if (!['owner', 'viewer'].includes(role)) throw fail(400, 'Выберите роль сотрудника.');
}

async function passwordProof(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128)
    throw fail(400, 'Пароль должен содержать от 12 до 128 символов.');
  const salt = randomBytes(16).toString('hex');
  return 'scrypt$' + salt + '$' + (await derive(password, salt)).toString('hex');
}

async function passwordMatches(password, proof) {
  if (typeof password !== 'string' || !password.length || password.length > 128) return false;
  // Accounts from the original installer have high-entropy, machine-generated passwords.
  if (/^[0-9a-f]{64}$/.test(proof))
    return timingSafeEqual(Buffer.from(hash(password), 'hex'), Buffer.from(proof, 'hex'));
  const match = /^scrypt\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(proof);
  if (!match) return false;
  return timingSafeEqual(await derive(password, match[1]), Buffer.from(match[2], 'hex'));
}

// Only synchronous SQLite operations belong inside this callback.
function transaction(db, write) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function accessTables(db) {
  transaction(db, () => {
    db.exec(`CREATE TABLE IF NOT EXISTS crm_staff(login TEXT PRIMARY KEY, role TEXT NOT NULL, proof TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS crm_sessions(token TEXT PRIMARY KEY, login TEXT NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS crm_audit(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,world TEXT NOT NULL,
        season INTEGER NOT NULL,request TEXT NOT NULL,change TEXT NOT NULL,detail TEXT NOT NULL,UNIQUE(actor,request));`);
    const columns = db.prepare('PRAGMA table_info(crm_staff)').all();
    if (columns.some((c) => c.name === 'secret')) db.exec('ALTER TABLE crm_staff DROP COLUMN secret');
    if (columns.some((c) => c.name === 'used')) db.exec('ALTER TABLE crm_staff DROP COLUMN used');
  });
}

export async function provision(db, login, role) {
  validateStaff(login, role);
  accessTables(db);
  const password = randomBytes(32).toString('base64url');
  const proof = await passwordProof(password);
  const added = db
    .prepare('INSERT OR IGNORE INTO crm_staff(login,role,proof) VALUES(?,?,?)')
    .run(login, role, proof).changes;
  return added ? { login, password } : null;
}

export async function resetPassword(db, login) {
  if (!validLogin(login)) throw fail(400, 'Укажите логин сотрудника.');
  accessTables(db);
  const password = randomBytes(32).toString('base64url');
  const proof = await passwordProof(password);
  transaction(db, () => {
    if (!db.prepare('UPDATE crm_staff SET proof=? WHERE login=?').run(proof, login).changes)
      throw fail(404, 'Сотрудник не найден.');
    db.prepare('DELETE FROM crm_sessions WHERE login=?').run(login);
  });
  return password;
}

export function access(db, clock = Date.now) {
  accessTables(db);
  const attempts = new Map();
  const staff = db.prepare('SELECT login, role, proof FROM crm_staff WHERE login=?');
  const bySession = db.prepare(
    'SELECT s.login,role FROM crm_sessions s JOIN crm_staff USING(login) WHERE token=? AND expires>?',
  );
  const session = (token) => token && bySession.get(hash(token), clock());
  function requiredSession(token) {
    const user = session(token);
    if (!user) throw fail(401, 'Войдите в CRM.');
    return user;
  }
  function ownerSession(token) {
    const user = requiredSession(token);
    if (user.role !== 'owner') throw fail(403, 'Управлять сотрудниками может только владелец.');
    return user;
  }
  function countAttempt(bucket) {
    const now = clock();
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    const budget = attempts.get(bucket) || { n: 0, until: now + 60000 };
    if (budget.n >= 10) throw fail(429, 'Повторите попытку через минуту.');
    budget.n++;
    attempts.set(bucket, budget);
  }
  function issueSession(login) {
    const now = clock(),
      token = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM crm_sessions WHERE expires<=?').run(now);
    db.prepare('INSERT INTO crm_sessions VALUES(?,?,?)').run(hash(token), login, now + 8 * 3600000);
    return token;
  }
  async function login({ login: name, password }) {
    const record = validLogin(name) ? staff.get(name) : null;
    const bucket = record ? name : '*';
    countAttempt(bucket);
    const ok = await passwordMatches(password, record?.proof ?? dummyProof);
    if (!ok || !record) throw fail(401, 'Проверьте логин и пароль.');
    return transaction(db, () => {
      if (staff.get(name)?.proof !== record.proof) throw fail(401, 'Проверьте логин и пароль.');
      attempts.delete(bucket);
      return issueSession(name);
    });
  }
  async function createStaff(token, { login, role, password }) {
    ownerSession(token);
    validateStaff(login, role);
    const proof = await passwordProof(password);
    transaction(db, () => {
      ownerSession(token);
      if (
        !db
          .prepare('INSERT INTO crm_staff(login,role,proof) VALUES(?,?,?) ON CONFLICT(login) DO NOTHING')
          .run(login, role, proof).changes
      )
        throw fail(409, 'Этот логин уже занят.');
    });
  }
  async function changePassword(token, { currentPassword, newPassword }) {
    const { login } = requiredSession(token);
    const previous = staff.get(login).proof;
    countAttempt(login);
    if (!(await passwordMatches(currentPassword, previous)))
      throw fail(403, 'Текущий пароль введён неверно.');
    attempts.delete(login);
    if (currentPassword === newPassword) throw fail(400, 'Новый пароль должен отличаться от текущего.');
    const next = await passwordProof(newPassword);
    return transaction(db, () => {
      requiredSession(token);
      if (
        !db.prepare('UPDATE crm_staff SET proof=? WHERE login=? AND proof=?').run(next, login, previous)
          .changes
      )
        throw fail(409, 'Пароль уже изменился. Войдите снова.');
      db.prepare('DELETE FROM crm_sessions WHERE login=?').run(login);
      return issueSession(login);
    });
  }
  return {
    login,
    session,
    createStaff,
    changePassword,
    staff(token) {
      ownerSession(token);
      return db.prepare('SELECT login,role FROM crm_staff ORDER BY login').all();
    },
    logout(token) {
      if (token) db.prepare('DELETE FROM crm_sessions WHERE token=?').run(hash(token));
    },
  };
}
