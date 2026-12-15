import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { domainToASCII } from 'node:url';

const minute = 60000,
  day = 86400000,
  horizon = 90;
const ownSites = new Set([
  'asgardmmo.online',
  'www.asgardmmo.online',
  'admin.asgardmmo.online',
  'attackdefence.online',
  'www.attackdefence.online',
  'admin.attackdefence.online',
]);
export function trafficStore(db, clock = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS crm_keys(name TEXT PRIMARY KEY, secret TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS crm_visits(id INTEGER PRIMARY KEY, visitor TEXT NOT NULL, start INTEGER NOT NULL,
      seen INTEGER NOT NULL, source TEXT NOT NULL, area TEXT NOT NULL, account TEXT);
    CREATE INDEX IF NOT EXISTS crm_last_visit ON crm_visits(visitor,id);
    CREATE INDEX IF NOT EXISTS crm_visit_start ON crm_visits(start);
    CREATE INDEX IF NOT EXISTS crm_visit_seen ON crm_visits(seen);
    CREATE TABLE IF NOT EXISTS crm_audience(day INTEGER NOT NULL,visitor TEXT NOT NULL,PRIMARY KEY(day,visitor));
    CREATE TABLE IF NOT EXISTS crm_peaks(day INTEGER PRIMARY KEY, peak INTEGER NOT NULL);
  `);
  db.prepare("INSERT OR IGNORE INTO crm_keys VALUES('visitors',?)").run(randomBytes(32).toString('hex'));
  const key = db.prepare("SELECT secret FROM crm_keys WHERE name='visitors'").get().secret;
  const sign = (id) => createHmac('sha256', key).update(id).digest('hex').slice(0, 32);
  function visitor(cookie) {
    const token = /(?:^|;\s*)asgard_visit=([a-f0-9]{32})\.([a-f0-9]{32})(?:;|$)/.exec(cookie || '');
    return token && timingSafeEqual(Buffer.from(token[2]), Buffer.from(sign(token[1]))) ? token[1] : null;
  }
  const last = db.prepare('SELECT * FROM crm_visits WHERE visitor=? ORDER BY id DESC LIMIT 1');
  const insert = db.prepare(
    'INSERT INTO crm_visits(visitor,start,seen,source,area,account) VALUES(?,?,?,?,?,?)',
  );
  const update = db.prepare('UPDATE crm_visits SET seen=?,area=?,account=? WHERE id=?');
  const audience = db.prepare('INSERT OR IGNORE INTO crm_audience VALUES(?,?)');
  const online = db.prepare(
    'SELECT count(*) browsers,count(DISTINCT account) players FROM crm_visits WHERE seen>?',
  );
  const peak = db.prepare(
    'INSERT INTO crm_peaks VALUES(?,?) ON CONFLICT(day) DO UPDATE SET peak=max(peak,excluded.peak)',
  );
  let cleaned = null;
  function maintain() {
    const today = Math.floor(clock() / day);
    if (today === cleaned) return;
    const cutoff = today - horizon + 1;
    db.prepare('DELETE FROM crm_visits WHERE seen<?').run(cutoff * day);
    db.prepare('DELETE FROM crm_audience WHERE day<?').run(cutoff);
    db.prepare('DELETE FROM crm_peaks WHERE day<?').run(cutoff);
    cleaned = today;
  }
  function source(value, host) {
    if (typeof value !== 'string' || value.length > 253 || !/^[a-z0-9.-]+$/i.test(value)) return '';
    const name = domainToASCII(value).toLowerCase().replace(/\.$/, '');
    return name.includes('.') && !isIP(name) && !ownSites.has(name) && name !== host ? name : '';
  }
  function record(id, referrer, area, account, host) {
    if (!id) return;
    maintain();
    const now = clock(),
      today = Math.floor(now / day),
      prev = last.get(id);
    if (
      prev &&
      prev.seen > now - 20000 &&
      prev.account === account &&
      prev.area === area &&
      Math.floor(prev.seen / day) === today
    )
      return;
    db.exec('SAVEPOINT crm_visit');
    try {
      if (!prev || prev.seen <= now - 30 * minute)
        insert.run(id, now, now, source(referrer, host), area, account);
      else update.run(now, area, account, prev.id);
      audience.run(today, id);
      peak.run(today, online.get(now - 2 * minute).browsers);
      db.exec('RELEASE crm_visit');
    } catch (e) {
      db.exec('ROLLBACK TO crm_visit; RELEASE crm_visit');
      throw e;
    }
  }
  const byArea = db.prepare(
    'SELECT area,count(*) browsers,count(DISTINCT account) players FROM crm_visits WHERE seen>? GROUP BY area ORDER BY browsers DESC',
  );
  const areas = (now = clock()) => byArea.all(now - 2 * minute);
  function report(days) {
    maintain();
    const now = clock(),
      today = Math.floor(now / day),
      first = today - days + 1;
    const visits = db
      .prepare(
        'SELECT CAST(start / 86400000 AS INTEGER) day,count(*) n FROM crm_visits WHERE start>=? GROUP BY 1',
      )
      .all(first * day);
    const daily = db
      .prepare('SELECT day,count(*) n FROM crm_audience WHERE day>=? GROUP BY day')
      .all(first);
    const peaks = db.prepare('SELECT day,peak FROM crm_peaks WHERE day>=?').all(first);
    const series = Array.from({ length: days }, (_, i) => {
      const d = first + i;
      return {
        day: d * day,
        visits: visits.find((v) => v.day === d)?.n || 0,
        unique: daily.find((v) => v.day === d)?.n || 0,
        peak: peaks.find((v) => v.day === d)?.peak || 0,
      };
    });
    const sources = db
      .prepare(
        'SELECT source,count(*) visits,count(DISTINCT visitor) visitors FROM crm_visits WHERE start>=? GROUP BY source ORDER BY visits DESC,source LIMIT 50',
      )
      .all(first * day);
    return {
      now,
      days,
      online: online.get(now - 2 * minute),
      series,
      sources,
      unique: db.prepare('SELECT count(DISTINCT visitor) n FROM crm_audience WHERE day>=?').get(first).n,
      areas: areas(now),
    };
  }
  const areaOnline = db.prepare(
    'SELECT count(*) browsers,count(DISTINCT account) players FROM crm_visits WHERE area=? AND seen>?',
  );
  return {
    record,
    report,
    areas,
    visitor,
    maintain,
    onlineIn(area) {
      return areaOnline.get(area, clock() - 2 * minute);
    },
    cookie() {
      const id = randomBytes(16).toString('hex');
      return 'asgard_visit=' + id + '.' + sign(id) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=7776000';
    },
  };
}
