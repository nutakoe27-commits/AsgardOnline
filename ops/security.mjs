import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { BlockList, isIP } from 'node:net';

export const roles = {
  owner: [
    'metrics',
    'players',
    'private',
    'moderate',
    'support',
    'assets',
    'content',
    'finance',
    'infra',
    'comms',
    'audit',
    'access'
  ],
  moderator: ['players', 'private', 'moderate', 'support'],
  support: ['players', 'private', 'support'],
  designer: ['metrics', 'content'],
  economist: ['metrics', 'players', 'assets', 'finance'],
  engineer: ['metrics', 'infra'],
  editor: ['comms']
};
export const fail = (status, message) => Object.assign(Error(message), { status });
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export function tidy(value, max = 128, min = 1) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
    throw fail(400, 'Проверьте длину текстового поля.');
  return value.trim();
}
export function integer(value, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw fail(400, 'Число за пределами допустимого диапазона.');
  return value;
}
export function choice(value, values) {
  if (!values.includes(value)) throw fail(400, 'Неизвестное значение.');
  return value;
}
export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const v = work();
    db.exec('COMMIT');
    return v;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
export function securityTables(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS ops_staff(player TEXT PRIMARY KEY, role TEXT NOT NULL, secret TEXT NOT NULL, used INTEGER NOT NULL DEFAULT -1);
  CREATE TABLE IF NOT EXISTS ops_sessions(token TEXT PRIMARY KEY,player TEXT NOT NULL,expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS ops_requests(player TEXT, request TEXT, role TEXT, signature TEXT, result TEXT, at INTEGER,PRIMARY KEY(player,request));
  CREATE TABLE IF NOT EXISTS ops_audit(id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL, previous TEXT NOT NULL, current TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS ops_audit_target ON ops_audit(target,id);`);
}
export function audit(db, actor, action, target, reason, previous, current) {
  db.prepare(
    'INSERT INTO ops_audit(at,actor,action,target,reason,previous,current) VALUES(?,?,?,?,?,?,?)'
  ).run(
    Date.now(),
    actor,
    action,
    target,
    reason,
    JSON.stringify(previous ?? null),
    JSON.stringify(current ?? null)
  );
}
export function newSecret() {
  return randomBytes(20).toString('hex');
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
export function consumeOTP(db, staff, code, now) {
  if (typeof code === 'string' && /^\d{6}$/.test(code)) {
    const counter = Math.floor(now / 30000);
    for (const step of [counter, counter - 1, counter + 1]) {
      if (
        step > staff.used &&
        timingSafeEqual(Buffer.from(code), Buffer.from(otp(staff.secret, step))) &&
        db
          .prepare('UPDATE ops_staff SET used=? WHERE player=? AND used<? AND secret=?')
          .run(step, staff.player, step, staff.secret).changes
      )
        return;
    }
  }
  throw fail(401, 'Проверьте имя, пароль и одноразовый код.');
}
export function networkList(input) {
  const list = new BlockList();
  for (const value of (input || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)) {
    const [ip, bits, ...other] = value.split('/'),
      family = isIP(ip);
    if (!family || other.length || (bits !== undefined && !/^\d+$/.test(bits)))
      throw Error('Некорректная сеть доступа.');
    list.addSubnet(
      ip,
      bits === undefined ? (family === 4 ? 32 : 128) : Number(bits),
      family === 4 ? 'ipv4' : 'ipv6'
    );
  }
  return (raw) => {
    const ip = String(raw || '').replace(/^::ffff:(?=\d+\.)/, '');
    return !!isIP(ip) && list.check(ip, isIP(ip) === 4 ? 'ipv4' : 'ipv6');
  };
}
export function setRole(db, actor, player, role, reason, rotate = false) {
  if (!db.prepare('SELECT 1 FROM accounts WHERE player=?').get(player))
    throw fail(404, 'Аккаунт не найден.');
  const old = db.prepare('SELECT role,secret FROM ops_staff WHERE player=?').get(player);
  if (role !== 'remove' && !Object.hasOwn(roles, role)) throw fail(400, 'Неизвестная роль.');
  if (actor === player && (role !== old?.role || rotate))
    throw fail(409, 'Изменение собственной роли выполняется из консоли VPS.');
  let issued;
  if (role === 'remove') db.prepare('DELETE FROM ops_staff WHERE player=?').run(player);
  else {
    if (!old || rotate) issued = newSecret();
    db.prepare(
      'INSERT INTO ops_staff(player,role,secret) VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET role=excluded.role,secret=excluded.secret,used=CASE WHEN secret=excluded.secret THEN used ELSE -1 END'
    ).run(player, role, issued || old.secret);
  }
  db.prepare('DELETE FROM ops_sessions WHERE player=?').run(player);
  audit(db, actor, 'staff.role', player, reason, old?.role, role);
  return issued;
}
