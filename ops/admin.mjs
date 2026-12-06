import http from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  audit,
  roles,
  choice,
  consumeOTP,
  digest,
  fail,
  integer,
  networkList,
  setRole,
  tidy,
  transaction
} from './security.mjs';
import { eventKinds } from './store.mjs';

function required(staff, permission) {
  if (!roles[staff.role]?.includes(permission)) throw fail(403, 'Роль не разрешает это действие.');
}
const perms = {
  adjust: 'assets',
  house: 'assets',
  sanction: 'moderate',
  revoke: 'moderate',
  rename: 'moderate',
  policy: 'content',
  rollback: 'content',
  offer: 'content',
  event: 'content',
  cancel: 'content',
  mail: 'comms',
  role: 'access'
};
const parse = (row) => (row ? JSON.parse(row) : {});
export function adminApi(db, ops, hall, clock = Date.now) {
  const { all, get, run, exists } = ops;
  let cpu = process.cpuUsage(),
    sample = performance.now(),
    cpuPct = 0;
  function metrics() {
    const elapsed = performance.now() - sample;
    if (elapsed >= 900) {
      const d = process.cpuUsage(cpu);
      cpuPct = Math.round((d.user + d.system) / (elapsed * 10));
      cpu = process.cpuUsage();
      sample = performance.now();
    }
    const online = clock() - 90000,
      day = clock() - 86400000;
    return {
      ccu: get('SELECT count(*) n FROM ops_presence WHERE at>=?', online).n,
      accounts: get('SELECT count(*) n FROM accounts').n,
      rooms: get(
        'SELECT count(*) n FROM matches WHERE started IS NOT NULL AND started+hours*3600000>?',
        clock()
      ).n,
      wait: get('SELECT round(avg((started-created)/1000.0)) n FROM matches WHERE started>=?', day).n,
      connect: all('SELECT ok,sum(count) n FROM ops_connect WHERE bucket>=? GROUP BY ok', day),
      modes: all(
        `SELECT CASE WHEN world IN ('classic','swift','menu') THEN world WHEN world LIKE 'event-%' THEN 'event' ELSE 'private' END AS mode,count(*) n FROM ops_presence WHERE at>=? GROUP BY mode ORDER BY n DESC`,
        online
      ),
      regions: all(
        'SELECT region,count(*) n,round(avg(rtt)) ping FROM ops_presence WHERE at>=? GROUP BY region ORDER BY n DESC',
        online
      ),
      cpu: cpuPct,
      memory: Math.round(process.memoryUsage().rss / 1048576),
      uptime: Math.floor(process.uptime()),
      build: process.env.ASGARD_BUILD || 'локальная сборка',
      region: process.env.ASGARD_REGION || 'Основной VPS',
      economy: all(
        'SELECT asset,source,sum(max(delta,0)) income,sum(max(-delta,0)) spent FROM ops_ledger WHERE at>=? GROUP BY asset,source ORDER BY income+spent DESC LIMIT 80',
        day
      ),
      gold: all(
        'SELECT world,source,round(sum(income),1) income,round(sum(spent),1) spent FROM ops_flow WHERE day>=? GROUP BY world,source ORDER BY world,source LIMIT 160',
        Math.floor(clock() / 86400000) - 1
      ),
      trend: all('SELECT bucket,ccu FROM ops_samples WHERE bucket>=? ORDER BY bucket', clock() - 3600000)
    };
  }
  function read(staff, area, q) {
    if (area === 'me') return { name: staff.name, role: staff.role, permissions: roles[staff.role] };
    if (area === 'dashboard') {
      required(staff, 'metrics');
      return metrics();
    }
    if (area === 'players') {
      required(staff, 'players');
      const term = (q.get('q') || '').trim().toLowerCase().slice(0, 128);
      const pii = roles[staff.role].includes('private');
      return all(
        `SELECT a.player,a.name,p.joined,s.at AS seen,s.world FROM accounts a LEFT JOIN ops_profile p ON a.player=p.player LEFT JOIN ops_presence s ON a.player=s.player WHERE (instr(a.login,?)>0 OR a.player=? ${pii ? 'OR lower(p.email)=? OR EXISTS(SELECT 1 FROM ops_links l WHERE l.player=a.player AND l.external_id=?)' : ''}) AND a.player>? ORDER BY a.player LIMIT 60`,
        term,
        term,
        ...(pii ? [term, q.get('q') || ''] : []),
        q.get('after') || ''
      );
    }
    if (area === 'history') {
      required(staff, 'players');
      const streams = {
        ledger: ['ops_ledger', 'player', 'at,asset,delta,balance,source'],
        activity: ['ops_actions', 'player', 'at,kind,world,detail'],
        logins: ['ops_login', 'player', 'at,ip,agent,device'],
        reports: ['ops_report', 'target', 'at,sender,world,detail']
      };
      const stream = choice(q.get('stream'), Object.keys(streams));
      if (stream === 'logins' || stream === 'reports') required(staff, 'private');
      const [table, actor, columns] = streams[stream];
      const before = q.get('before');
      return all(
        `SELECT id,${columns} FROM ${table} WHERE ${actor}=? AND id<? ORDER BY id DESC LIMIT 100`,
        exists(q.get('id') || ''),
        before ? integer(Number(before), 1, Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER
      );
    }
    if (area === 'player') {
      required(staff, 'players');
      const id = exists(q.get('id') || ''),
        pii = roles[staff.role].includes('private');
      const result = {
        player: id,
        name: hall.account(id).name,
        assets: all('SELECT asset,amount FROM ops_assets WHERE player=? ORDER BY asset', id),
        activity: all(
          'SELECT at,kind,world,detail FROM ops_actions WHERE player=? ORDER BY id DESC LIMIT 100',
          id
        ),
        ledger: all(
          'SELECT at,asset,delta,balance,source FROM ops_ledger WHERE player=? ORDER BY id DESC LIMIT 100',
          id
        ),
        worlds: hall
          .directory(id)
          .worlds.filter((w) => w.house)
          .map((w) => ({ id: w.id, title: w.title })),
        matches: all(
          'SELECT m.id,m.title FROM matches m JOIN match_members s ON m.id=s.match WHERE s.player=? AND started IS NOT NULL ORDER BY m.created DESC LIMIT 30',
          id
        )
      };
      if (pii)
        Object.assign(result, {
          links: all('SELECT platform,external_id FROM ops_links WHERE player=?', id),
          profile: get('SELECT * FROM ops_profile WHERE player=?', id),
          logins: all(
            'SELECT at,ip,agent,device FROM ops_login WHERE player=? ORDER BY id DESC LIMIT 40',
            id
          ),
          hardware: all(
            'SELECT provider,hardware,at FROM ops_hardware WHERE player=? ORDER BY at DESC',
            id
          ),
          reports: all('SELECT * FROM ops_report WHERE target=? ORDER BY id DESC LIMIT 40', id),
          sanctions: all(
            'SELECT id,kind,at,until,revoked,reason FROM ops_sanction WHERE player=? ORDER BY id DESC LIMIT 40',
            id
          )
        });
      return result;
    }
    if (area === 'report') {
      required(staff, 'support');
      const report = get('SELECT * FROM ops_report WHERE id=?', integer(Number(q.get('id')), 1, 1e12));
      if (!report) throw fail(404, 'Жалоба не найдена.');
      return {
        report,
        actions: all(
          'SELECT at,kind,world,detail FROM ops_actions WHERE player=? AND at<=? ORDER BY at DESC,id DESC LIMIT 100',
          report.target,
          report.at
        )
      };
    }
    if (area === 'view') {
      if (!roles[staff.role]?.includes('assets')) required(staff, 'support');
      const id = exists(q.get('id') || ''),
        world = tidy(q.get('world'));
      const v = hall.realm(world, id).view(id);
      audit(db, staff.player, 'support.read', id, 'Просмотр состояния дома', null, { world });
      return {
        world,
        season: v.season.number,
        house: v.me?.name,
        gold: v.me?.gold,
        culture: v.me?.culture,
        faith: v.me?.faith,
        science: v.me?.science,
        units: v.me?.units.map((u) => ({ id: u.id, type: u.type, k: u.k, hp: u.hp, xp: u.xp })),
        cities: v.me?.cities.map((c) => ({ name: c.name, k: c.k, pop: c.pop })),
        events: v.me?.log
      };
    }
    if (area === 'content') {
      required(staff, 'content');
      return {
        versions: all('SELECT * FROM ops_policy ORDER BY id DESC LIMIT 30').map((r) => ({
          ...r,
          body: parse(r.body)
        })),
        events: all('SELECT * FROM ops_events ORDER BY start DESC LIMIT 100'),
        offers: all('SELECT * FROM ops_offers ORDER BY start DESC LIMIT 100')
      };
    }
    if (area === 'finance') {
      required(staff, 'finance');
      return {
        payments: all('SELECT * FROM ops_payments ORDER BY at DESC LIMIT 100'),
        history: all('SELECT event,at,payload FROM ops_payment_events ORDER BY at DESC LIMIT 100'),
        buyers: get("SELECT count(DISTINCT player) n FROM ops_payments WHERE status='paid'").n,
        accounts: get('SELECT count(*) n FROM accounts').n,
        connected: !!process.env.ASGARD_PROVIDER_SECRET
      };
    }
    if (area === 'infra') {
      required(staff, 'infra');
      return {
        metrics: metrics(),
        errors: all('SELECT * FROM ops_errors ORDER BY last DESC LIMIT 100'),
        events: all("SELECT * FROM ops_events WHERE kind='maintenance' ORDER BY start DESC LIMIT 50")
      };
    }
    if (area === 'comms') {
      required(staff, 'comms');
      return {
        letters: all(
          'SELECT l.id,l.at,l.title,l.body,count(i.player) recipients,count(i.claimed) claimed FROM ops_letters l LEFT JOIN ops_inbox i ON i.letter=l.id GROUP BY l.id ORDER BY l.at DESC LIMIT 100'
        ),
        events: all(
          "SELECT * FROM ops_events WHERE kind IN ('push','banner') ORDER BY start DESC LIMIT 50"
        ),
        subscriptions: get(
          'SELECT (SELECT count(*) FROM ops_receivers)+(SELECT count(*) FROM ops_native_devices) n'
        ).n,
        queued: get(
          'SELECT (SELECT count(*) FROM ops_delivery)+(SELECT count(*) FROM ops_native_jobs) n'
        ).n
      };
    }
    if (area === 'audit') {
      required(staff, 'audit');
      return all(
        "SELECT * FROM ops_audit WHERE id<? AND (?='' OR target=? OR actor=?) ORDER BY id DESC LIMIT 100",
        Number(q.get('before')) || Number.MAX_SAFE_INTEGER,
        ...Array(3).fill(q.get('q') || '')
      );
    }
    if (area === 'staff') {
      required(staff, 'access');
      return all(
        'SELECT s.player,a.name,s.role FROM ops_staff s JOIN accounts a ON a.player=s.player ORDER BY a.name'
      );
    }
    throw fail(404, 'Раздел не найден.');
  }
  function reconcileRooms(player) {
    const isolated = !!ops.sanction(player, 'shadow');
    for (const room of all(
      'SELECT m.id,coalesce(p.isolated,0) isolated FROM matches m JOIN match_members r ON r.match=m.id LEFT JOIN ops_pool p ON p.room=m.id WHERE m.started IS NULL AND r.player=?',
      player
    )) {
      if (!!room.isolated !== isolated) hall.lobby('leave', player, { id: room.id });
    }
  }
  function write(staff, action, b) {
    if (!Object.hasOwn(perms, action)) throw fail(404, 'Действие не найдено.');
    let oldEvent;
    let permission = perms[action];
    if (['event', 'cancel'].includes(action)) {
      if (b.id) {
        oldEvent = get('SELECT * FROM ops_events WHERE id=?', tidy(b.id));
        if (!oldEvent) throw fail(404, 'Событие не найдено.');
      }
      const kind = oldEvent?.kind || b.kind;
      permission =
        kind === 'maintenance' ? 'infra' : ['banner', 'push'].includes(kind) ? 'comms' : 'content';
    }
    required(staff, permission);
    const actor = staff.player,
      reason = tidy(b.reason, 400, 4),
      id = b.player;
    if (['adjust', 'house', 'sanction', 'rename', 'role'].includes(action)) exists(tidy(id));
    if (action === 'house') {
      const world = tidy(b.world),
        game = hall.realm(world, id);
      game.adjust(
        id,
        integer(b.season, 1, 1e8),
        b.asset,
        integer(b.delta, -1000000, 1000000),
        b.unit,
        (result) => {
          audit(
            db,
            actor,
            'house.adjust',
            id,
            reason,
            { world, asset: b.asset, value: result.before },
            { world, asset: b.asset, unit: b.unit, value: result.after }
          );
        }
      );
      return { ok: true };
    }
    if (action === 'adjust') {
      const delta = integer(b.delta, -1000000, 1000000);
      if (!delta) throw fail(400, 'Укажите ненулевое изменение.');
      const r = ops.change(id, b.asset, delta, 'admin', actor);
      audit(
        db,
        actor,
        'asset.adjust',
        id,
        reason,
        { asset: b.asset, value: r.before },
        { asset: b.asset, value: r.after }
      );
    }
    if (action === 'sanction') {
      const kind = choice(b.kind, ['mute', 'ban', 'device', 'hardware', 'shadow']);
      const device = ['device', 'hardware'].includes(kind) ? tidy(b.device, 64, 64) : null;
      if (
        kind === 'hardware' &&
        !get('SELECT 1 FROM ops_hardware WHERE player=? AND hardware=?', id, device)
      )
        throw fail(400, 'Нет подтверждения устройства от платформы.');
      if (kind === 'device' && !get('SELECT 1 FROM ops_login WHERE player=? AND device=?', id, device))
        throw fail(400, 'Устройство отсутствует в истории игрока.');
      const until = b.until == null ? null : integer(b.until, clock() + 1, 8640000000000000);
      const result = run(
        'INSERT INTO ops_sanction(player,kind,device,at,until,reason) VALUES(?,?,?,?,?,?)',
        id,
        kind,
        device,
        clock(),
        until,
        reason
      );
      if (kind === 'shadow') reconcileRooms(id);
      audit(db, actor, 'sanction', id, reason, null, {
        id: Number(result.lastInsertRowid),
        kind,
        until
      });
    }
    if (action === 'revoke') {
      const s = get('SELECT * FROM ops_sanction WHERE id=? AND revoked IS NULL', integer(b.id, 1, 1e12));
      if (!s) throw fail(404, 'Активное наказание не найдено.');
      run('UPDATE ops_sanction SET revoked=? WHERE id=?', clock(), s.id);
      if (s.kind === 'shadow') reconcileRooms(s.player);
      audit(db, actor, 'sanction.revoke', s.player, reason, { id: s.id, kind: s.kind }, 'revoked');
    }
    if (action === 'rename') {
      const name = tidy(b.name, 32, 3).normalize('NFKC');
      if (
        !/^[\p{L}\p{N}_.-]{3,32}$/u.test(name) ||
        get('SELECT 1 FROM accounts WHERE login=? AND player<>?', name.toLowerCase(), id)
      )
        throw fail(409, 'Недоступное имя.');
      const old = hall.account(id).name;
      run('UPDATE accounts SET name=?,login=? WHERE player=?', name, name.toLowerCase(), id);
      ops.log(id, 'rename', 'menu', { old, name });
      audit(db, actor, 'rename', id, reason, old, name);
    }
    if (action === 'policy' || action === 'rollback') {
      const version =
        action === 'rollback'
          ? get('SELECT body FROM ops_policy WHERE id=?', integer(b.version, 1, 1e10))
          : null;
      if (action === 'rollback' && !version) throw fail(404, 'Версия не найдена.');
      ops.publish(actor, version ? parse(version.body) : b.body, reason, b.expected);
    }
    if (action === 'event') {
      const kind = choice(b.kind, eventKinds);
      if (oldEvent && (oldEvent.kind !== kind || oldEvent.kind === 'season'))
        throw fail(409, 'Для другого события создайте новую запись.');
      const start = integer(b.start, 1, 8640000000000000),
        end = integer(b.end, Math.max(start, clock()) + 1, start + 365 * 86400000);
      const notice = kind === 'maintenance' ? integer(b.notice, 15, 30) : 0;
      if (kind === 'maintenance' && start - clock() < notice * 60000)
        throw fail(400, 'Запланируйте полное окно оповещения до начала работ.');
      const scope = choice(b.scope, ops.scopes),
        zone = tidy(b.zone, 80);
      try {
        new Intl.DateTimeFormat('ru', { timeZone: zone });
      } catch {
        throw fail(400, 'Неизвестный часовой пояс IANA.');
      }
      if (kind === 'season' && (scope !== 'all' || start < clock() || end - start < 3600000))
        throw fail(400, 'Сезон должен стартовать в будущем для всех и длиться минимум час.');
      const v = {
        id: oldEvent?.id || 'event-' + randomUUID(),
        kind,
        title: tidy(b.title),
        body: tidy(b.body, 1200),
        scope,
        start,
        end,
        zone,
        notice,
        value: kind === 'sale' ? integer(b.value, 0, 100) : 0
      };
      run(
        'INSERT OR REPLACE INTO ops_events(id,kind,title,body,scope,start,end,zone,notice,value) VALUES(?,?,?,?,?,?,?,?,?,?)',
        ...Object.values(v)
      );
      audit(db, actor, 'event.save', v.id, reason, oldEvent, v);
    }
    if (action === 'cancel') {
      if (!oldEvent) throw fail(404, 'Укажите событие.');
      run(
        'UPDATE ops_events SET disabled=? WHERE id=?',
        oldEvent.kind === 'season' && oldEvent.start <= clock() ? clock() : 1,
        oldEvent.id
      );
      audit(db, actor, 'event.cancel', oldEvent.id, reason, oldEvent, { disabled: true });
    }
    if (action === 'offer') {
      const id = b.id ? tidy(b.id) : randomUUID(),
        prior = get('SELECT * FROM ops_offers WHERE id=?', id);
      const gift = ops.bundle(b.bundle);
      if (!Object.keys(gift).length) throw fail(400, 'Добавьте предмет в набор.');
      const v = {
        id,
        title: tidy(b.title),
        price: integer(b.price, 0, 1000000),
        discount: integer(b.discount, 0, 100),
        bundle: JSON.stringify(gift),
        start: integer(b.start, 1, 8640000000000000),
        end: integer(b.end, b.start + 1, 8640000000000000),
        enabled: b.enabled === true ? 1 : 0
      };
      run('INSERT OR REPLACE INTO ops_offers VALUES(?,?,?,?,?,?,?,?)', ...Object.values(v));
      audit(db, actor, 'offer.save', id, reason, prior, v);
    }
    if (action === 'mail') {
      if (Object.keys(b.gift || {}).length) required(staff, 'assets');
      return ops.send(actor, b, reason);
    }
    if (action === 'role') {
      if (!get('SELECT 1 FROM ops_staff WHERE player=?', id))
        throw fail(409, 'Сначала выдайте сотруднику личный ключ TOTP через консоль VPS.');
      setRole(db, actor, id, b.role, reason);
    }
    return { ok: true };
  }
  return { read, write };
}
export function adminServer(db, ops, hall, body, json, env = process.env) {
  const allowed = networkList(env.ASGARD_ADMIN_NETWORKS || '127.0.0.1/32,::1/128');
  const clientAllowed = env.ASGARD_ADMIN_CLIENT_NETWORKS && networkList(env.ASGARD_ADMIN_CLIENT_NETWORKS);
  const hosts = new Set(
    (env.ASGARD_ADMIN_HOSTS || 'localhost,127.0.0.1,[::1]').split(',').map((s) => s.trim())
  );
  const funcs = adminApi(db, ops, hall),
    attempts = new Map();
  const secure = env.ASGARD_ADMIN_HTTPS === '1' ? '; Secure' : '';
  return http.createServer(async (req, res) => {
    try {
      if (!allowed(req.socket.remoteAddress)) throw fail(403, 'Сеть вне списка доступа.');
      // In domain mode only our Caddy may connect. It overwrites the client header.
      const ip = clientAllowed ? req.headers['x-asgard-admin-client'] : req.socket.remoteAddress;
      if (clientAllowed && !clientAllowed(ip)) throw fail(403, 'Адрес посетителя вне списка доступа.');
      const url = new URL(req.url, 'http://' + req.headers.host);
      if (!hosts.has(url.hostname) || url.host !== req.headers.host)
        throw fail(403, 'Неизвестный адрес панели.');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
      );
      res.setHeader('Referrer-Policy', 'no-referrer');
      const files = {
        '/admin': 'admin.html',
        '/admin/': 'admin.html',
        '/admin/ui.mjs': 'ui.mjs',
        '/admin/ui.css': 'ui.css'
      };
      if (req.method === 'GET' && Object.hasOwn(files, url.pathname)) {
        const f = files[url.pathname];
        res.setHeader(
          'Content-Type',
          { html: 'text/html', mjs: 'text/javascript', css: 'text/css' }[f.split('.').pop()] +
            '; charset=utf-8'
        );
        res.end(readFileSync(new URL(f, import.meta.url)));
        return;
      }
      if (!url.pathname.startsWith('/admin/api/')) throw fail(404, 'Страница не найдена.');
      const action = url.pathname.slice(11),
        post = req.method === 'POST';
      if (!post && req.method !== 'GET') throw fail(405, 'Метод не разрешён.');
      if (
        post &&
        (req.headers['content-type']?.split(';')[0] !== 'application/json' ||
          req.headers['sec-fetch-site'] === 'cross-site' ||
          (req.headers.origin &&
            req.headers.origin !== (env.ASGARD_ADMIN_HTTPS === '1' ? 'https://' : 'http://') + url.host))
      )
        throw fail(403, 'Запрос отклонён.');
      const token = req.headers.cookie?.match(/(?:^|; *)asgard_ops=([a-f0-9]{64})(?:;|$)/)?.[1];
      if (post && action === 'login') {
        const b = await body(req);
        for (const [key, v] of attempts) if (v.until <= Date.now()) attempts.delete(key);
        const rate = attempts.get(ip) || { n: 0, until: Date.now() + 60000 };
        attempts.set(ip, rate);
        if (++rate.n > 10) throw fail(429, 'Повторите вход через минуту.');
        const identity = await hall.credentials('login', b);
        const staff = ops.get('SELECT * FROM ops_staff WHERE player=?', identity.player);
        if (!staff) throw fail(401, 'Проверьте имя, пароль и одноразовый код.');
        const key = randomBytes(32).toString('hex');
        transaction(db, () => {
          consumeOTP(db, staff, b.code, Date.now());
          ops.run(
            'DELETE FROM ops_sessions WHERE expires<=? OR token=?',
            Date.now(),
            digest(token || '')
          );
          ops.run(
            'INSERT INTO ops_sessions VALUES(?,?,?)',
            digest(key),
            staff.player,
            Date.now() + 4 * 3600000
          );
          audit(db, staff.player, 'staff.login', 'panel', 'Вход с 2FA', null, { ip });
        });
        res.setHeader(
          'Set-Cookie',
          'asgard_ops=' + key + '; HttpOnly; SameSite=Strict; Path=/admin; Max-Age=14400' + secure
        );
        json(res, 200, { ok: true });
        return;
      }
      const input = post ? await body(req, 16000) : null;
      const staff =
        token &&
        ops.get(
          'SELECT s.player,s.role,a.name FROM ops_sessions t JOIN ops_staff s ON t.player=s.player JOIN accounts a ON a.player=s.player WHERE t.token=? AND t.expires>?',
          digest(token),
          Date.now()
        );
      if (!staff) throw fail(401, 'Войдите с одноразовым кодом.');
      if (post && action === 'logout') {
        ops.run('DELETE FROM ops_sessions WHERE token=?', digest(token));
        res.setHeader(
          'Set-Cookie',
          'asgard_ops=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0' + secure
        );
        json(res, 200, { ok: true });
        return;
      }
      let result;
      if (post) {
        if (!Object.hasOwn(perms, action)) throw fail(404, 'Действие не найдено.');
        // Authorize each retry before looking up an operator's receipt.
        if (!['event', 'cancel'].includes(action)) required(staff, perms[action]);
        const id = req.headers['idempotency-key'];
        if (typeof id !== 'string' || !/^[a-zA-Z0-9-]{12,80}$/.test(id))
          throw fail(400, 'Требуется идентификатор операции.');
        const signature = digest(JSON.stringify([action, input]));
        let game;
        try {
          result = transaction(db, () => {
            const prior = ops.get(
              'SELECT * FROM ops_requests WHERE player=? AND request=?',
              staff.player,
              id
            );
            if (prior) {
              if (prior.role !== staff.role) throw fail(403, 'Права оператора изменились.');
              if (prior.signature !== signature)
                throw fail(409, 'Идентификатор уже использован для другой операции.');
              return JSON.parse(prior.result);
            }
            if (action === 'house') game = hall.realm(tidy(input.world), ops.exists(tidy(input.player)));
            const value = funcs.write(staff, action, input);
            ops.run(
              'INSERT INTO ops_requests VALUES(?,?,?,?,?,?)',
              staff.player,
              id,
              staff.role,
              signature,
              JSON.stringify(value),
              Date.now()
            );
            return value;
          });
        } catch (e) {
          game?.resync();
          throw e;
        }
      } else result = funcs.read(staff, action, url.searchParams);
      json(res, 200, result);
    } catch (e) {
      json(res, e.status || 400, {
        error: e.code?.startsWith('ERR_SQLITE') ? 'Не удалось сохранить операцию.' : e.message
      });
    }
  });
}
