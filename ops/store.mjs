import { rules } from '../public/season-rules.mjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { audit, choice, digest, fail, integer, securityTables, tidy } from './security.mjs';
export const defaults = { damage: 100, reload: 100, hurry: 100 };
export const features = ['swift', 'private', 'caravan', 'shop', 'chat'];
export const eventKinds = ['banner', 'maintenance', 'sale', 'season', 'push'];
const scopes = ['all', 'classic', 'swift', 'private'];
const minute = 60000;
export function initOps(db, now = Date.now) {
  securityTables(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS ops_profile(player TEXT PRIMARY KEY, joined INTEGER,email TEXT,platform TEXT,external_id TEXT);
    CREATE TABLE IF NOT EXISTS ops_login(id INTEGER PRIMARY KEY,player TEXT NOT NULL,at INTEGER NOT NULL,ip TEXT NOT NULL,device TEXT NOT NULL,agent TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ops_login_player ON ops_login(player,id);
    CREATE TABLE IF NOT EXISTS ops_presence(player TEXT PRIMARY KEY,at INTEGER NOT NULL,world TEXT NOT NULL,region TEXT NOT NULL,rtt INTEGER);
    CREATE TABLE IF NOT EXISTS ops_sanction(id INTEGER PRIMARY KEY,player TEXT NOT NULL,kind TEXT NOT NULL,device TEXT,at INTEGER NOT NULL,until INTEGER,revoked INTEGER,reason TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ops_sanction_player ON ops_sanction(player,kind,revoked);
    CREATE TABLE IF NOT EXISTS ops_pool(room TEXT PRIMARY KEY, isolated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ops_links(player TEXT,platform TEXT,external_id TEXT,PRIMARY KEY(player,platform),UNIQUE(platform,external_id));
    CREATE TABLE IF NOT EXISTS ops_platform_receipts(provider TEXT,event TEXT,signature TEXT,PRIMARY KEY(provider,event));
    CREATE TABLE IF NOT EXISTS ops_native_devices(provider TEXT,ref TEXT,player TEXT,PRIMARY KEY(provider,ref));
    CREATE TABLE IF NOT EXISTS ops_native_jobs(id INTEGER,provider TEXT,ref TEXT,due INTEGER,lease TEXT,PRIMARY KEY(id,provider,ref));
    CREATE TABLE IF NOT EXISTS ops_hardware(player TEXT,provider TEXT,hardware TEXT,at INTEGER,PRIMARY KEY(player,provider,hardware));
    CREATE INDEX IF NOT EXISTS ops_hardware_key ON ops_hardware(hardware,player);
    CREATE TABLE IF NOT EXISTS ops_report(id INTEGER PRIMARY KEY,at INTEGER,sender TEXT,target TEXT,world TEXT,detail TEXT);
    CREATE TABLE IF NOT EXISTS ops_chat(id INTEGER PRIMARY KEY,at INTEGER,channel TEXT,player TEXT,text TEXT);
    CREATE INDEX IF NOT EXISTS ops_chat_room ON ops_chat(channel,id);
    CREATE TABLE IF NOT EXISTS ops_assets(player TEXT,asset TEXT,amount INTEGER NOT NULL,PRIMARY KEY(player,asset));
    CREATE TABLE IF NOT EXISTS ops_ledger(id INTEGER PRIMARY KEY,at INTEGER,player TEXT,asset TEXT,delta INTEGER,balance INTEGER,source TEXT,ref TEXT);
    CREATE INDEX IF NOT EXISTS ops_ledger_player ON ops_ledger(player,id);
    CREATE TABLE IF NOT EXISTS ops_policy(id INTEGER PRIMARY KEY,at INTEGER,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ops_events(id TEXT PRIMARY KEY,kind TEXT,title TEXT,body TEXT,scope TEXT,start INTEGER,end INTEGER,zone TEXT,notice INTEGER,value INTEGER,disabled INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS ops_offers(id TEXT PRIMARY KEY,title TEXT,price INTEGER,discount INTEGER,bundle TEXT,start INTEGER,end INTEGER,enabled INTEGER);
    CREATE TABLE IF NOT EXISTS ops_letters(id TEXT PRIMARY KEY,title TEXT,body TEXT,at INTEGER,gift TEXT);
    CREATE TABLE IF NOT EXISTS ops_inbox(player TEXT,letter TEXT,claimed INTEGER,PRIMARY KEY(player,letter));
    CREATE TABLE IF NOT EXISTS ops_receipts(player TEXT,request TEXT,offer TEXT,cost INTEGER,at INTEGER,PRIMARY KEY(player,request));
    CREATE TABLE IF NOT EXISTS ops_payments(provider TEXT,ref TEXT,player TEXT,status TEXT,cents INTEGER,currency TEXT,risk INTEGER,at INTEGER,PRIMARY KEY(provider,ref));
    CREATE TABLE IF NOT EXISTS ops_payment_events(event TEXT PRIMARY KEY,payload TEXT NOT NULL,at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ops_errors(kind TEXT,message TEXT,first INTEGER,last INTEGER,hits INTEGER,PRIMARY KEY(kind,message));
    CREATE TABLE IF NOT EXISTS ops_samples(bucket INTEGER PRIMARY KEY,ccu INTEGER);
    CREATE TABLE IF NOT EXISTS ops_connect(bucket INTEGER,ok INTEGER,count INTEGER,PRIMARY KEY(bucket,ok));
    CREATE TABLE IF NOT EXISTS ops_actions(id INTEGER PRIMARY KEY,at INTEGER,player TEXT,kind TEXT,world TEXT,detail TEXT);
    CREATE INDEX IF NOT EXISTS ops_actions_actor ON ops_actions(player,id);
    CREATE TABLE IF NOT EXISTS ops_receivers(player TEXT,endpoint TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS ops_push(id INTEGER PRIMARY KEY,player TEXT,title TEXT,body TEXT,at INTEGER,source TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS ops_delivery(id INTEGER,endpoint TEXT,attempts INTEGER DEFAULT 0,due INTEGER,PRIMARY KEY(id,endpoint));
    CREATE TABLE IF NOT EXISTS ops_flow(world TEXT,season INTEGER,day INTEGER,source TEXT,income REAL,spent REAL,PRIMARY KEY(world,season,day,source));
    CREATE TABLE IF NOT EXISTS ops_keyring(name TEXT PRIMARY KEY,value TEXT);
    CREATE INDEX IF NOT EXISTS ops_inbox_letter ON ops_inbox(letter);
  `);
  if (!db.prepare('SELECT id FROM ops_policy LIMIT 1').get())
    db.prepare('INSERT INTO ops_policy(at,body) VALUES(0,?)').run(
      JSON.stringify({ balance: defaults, flags: Object.fromEntries(features.map((f) => [f, 100])) })
    );
  const all = (sql, ...args) => db.prepare(sql).all(...args),
    get = (sql, ...args) => db.prepare(sql).get(...args),
    run = (sql, ...args) => db.prepare(sql).run(...args);
  const exists = (id) => {
    if (!get('SELECT 1 FROM accounts WHERE player=?', id)) throw fail(404, 'Игрок не найден.');
    return id;
  };
  const current = () => get('SELECT * FROM ops_policy ORDER BY id DESC LIMIT 1');
  let cached;
  function policy() {
    return (cached ||= JSON.parse(current().body));
  }
  function flag(name, player) {
    const n = policy().flags[name];
    return (
      n === 100 ||
      (n > 0 && parseInt(digest(name + '/' + (player || 'guest')).slice(0, 8), 16) % 100 < n)
    );
  }
  function publish(actor, body, reason, expected) {
    const prior = current();
    if (prior.id !== expected) throw fail(409, 'Конфигурация изменилась. Обновите страницу.');
    const balance = {},
      flags = {};
    for (const k of Object.keys(defaults)) balance[k] = integer(body.balance?.[k], 25, 400);
    for (const k of features) flags[k] = integer(body.flags?.[k], 0, 100);
    const paused = body.pausedProjects ?? [];
    if (
      !Array.isArray(paused) ||
      paused.length > 100 ||
      paused.some(
        (n) =>
          typeof n !== 'string' || !(Object.hasOwn(rules.units, n) || Object.hasOwn(rules.buildings, n))
      )
    )
      throw fail(400, 'Неизвестный ID проекта в списке отключения.');
    const revised = { balance, flags, pausedProjects: [...new Set(paused)] };
    run('INSERT INTO ops_policy(at,body) VALUES(?,?)', now(), JSON.stringify(revised));
    cached = history = undefined;
    audit(db, actor, 'policy', 'global', reason, JSON.parse(prior.body), revised);
  }
  const forScope = (scope, world) =>
    scope === 'all' ||
    scope === world ||
    (scope === 'private' &&
      world &&
      !['classic', 'swift', 'menu'].includes(world) &&
      !world.startsWith('event-'));
  function scheduled(world) {
    return all(
      'SELECT * FROM ops_events WHERE disabled=0 AND start-notice*60000<=? AND end>? ORDER BY start',
      now(),
      now()
    ).filter((e) => forScope(e.scope, world));
  }
  function sanction(player, kind) {
    return get(
      'SELECT * FROM ops_sanction WHERE player=? AND kind=? AND revoked IS NULL AND (until IS NULL OR until>?) LIMIT 1',
      player,
      kind,
      now()
    );
  }
  function blocked(player, device) {
    if (
      (player &&
        (sanction(player, 'ban') ||
          get(
            "SELECT 1 FROM ops_hardware h JOIN ops_sanction s ON s.device=h.hardware WHERE h.player=? AND s.kind='hardware' AND revoked IS NULL AND (until IS NULL OR until>?)",
            player,
            now()
          ))) ||
      (device &&
        get(
          "SELECT 1 FROM ops_sanction WHERE kind='device' AND device=? AND revoked IS NULL AND (until IS NULL OR until>?)",
          device,
          now()
        ))
    )
      throw fail(403, 'Доступ к игре ограничен. Обратитесь в поддержку.');
  }
  function log(player, kind, world, detail) {
    run(
      'INSERT INTO ops_actions(at,player,kind,world,detail) VALUES(?,?,?,?,?)',
      now(),
      player,
      kind,
      world,
      JSON.stringify(detail ?? {})
    );
  }
  function login(player, registered, req, res, cookies, ip) {
    let device = cookies.device;
    if (!device) {
      device = randomBytes(24).toString('hex');
      res.appendHeader(
        'Set-Cookie',
        'asgard_device=' +
          device +
          '; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000' +
          (process.env.ASGARD_SECURE_COOKIE === '1' ? '; Secure' : '')
      );
    }
    blocked(player, digest(device));
    run(
      'INSERT INTO ops_login(player,at,ip,device,agent) VALUES(?,?,?,?,?)',
      player,
      now(),
      ip,
      digest(device),
      String(req.headers['user-agent'] || '').slice(0, 240)
    );
    if (registered) run('INSERT OR IGNORE INTO ops_profile(player,joined) VALUES(?,?)', player, now());
  }
  function presence(player, world, region, rtt) {
    if (!player) return;
    run(
      `INSERT INTO ops_presence VALUES(?,?,?,?,?) ON CONFLICT(player) DO UPDATE SET at=excluded.at,world=excluded.world,region=COALESCE(NULLIF(excluded.region,'—'),region),rtt=COALESCE(excluded.rtt,rtt)`,
      player,
      now(),
      world,
      region || '—',
      rtt ?? null
    );
  }
  function assetKey(s) {
    if (typeof s !== 'string' || !/^(marks|xp|(?:item|achievement):[\p{L}\p{N}_-]{1,48})$/u.test(s))
      throw fail(400, 'Актив: marks, xp, item:название или achievement:название.');
    return s;
  }
  function bundle(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || Object.keys(obj).length > 12)
      throw fail(400, 'Некорректный набор вложений.');
    return Object.fromEntries(
      Object.entries(obj).map(([k, v]) => [assetKey(k), integer(v, 1, 1000000)])
    );
  }
  function change(player, asset, amount, source, ref) {
    assetKey(asset);
    integer(amount, -1000000, 1000000);
    const before =
      get('SELECT amount FROM ops_assets WHERE player=? AND asset=?', player, asset)?.amount || 0;
    const after = before + amount;
    if (after < 0 || !Number.isSafeInteger(after)) throw fail(409, 'Недостаточный остаток.');
    run(
      'INSERT INTO ops_assets VALUES(?,?,?) ON CONFLICT(player,asset) DO UPDATE SET amount=excluded.amount',
      player,
      asset,
      after
    );
    run(
      'INSERT INTO ops_ledger(at,player,asset,delta,balance,source,ref) VALUES(?,?,?,?,?,?,?)',
      now(),
      player,
      asset,
      amount,
      after,
      source,
      ref
    );
    return { before, after };
  }
  function push(player, title, body, source) {
    const result = run(
      'INSERT OR IGNORE INTO ops_push(player,title,body,at,source) VALUES(?,?,?,?,?)',
      player,
      title,
      body,
      now(),
      source
    );
    if (result.changes)
      run(
        'INSERT INTO ops_delivery(id,endpoint,due) SELECT ?,endpoint,? FROM ops_receivers WHERE player=?',
        Number(result.lastInsertRowid),
        now(),
        player
      );
    if (result.changes)
      run(
        'INSERT INTO ops_native_jobs(id,provider,ref,due) SELECT ?,provider,ref,? FROM ops_native_devices WHERE player=?',
        Number(result.lastInsertRowid),
        now(),
        player
      );
  }
  function recipients(segment, ids) {
    if (segment === 'list') {
      if (!Array.isArray(ids) || !ids.length || ids.length > 500)
        throw fail(400, 'Укажите от 1 до 500 ID.');
      return [...new Set(ids.map((id) => exists(tidy(id))))];
    }
    if (segment === 'all') return all('SELECT player FROM accounts').map((r) => r.player);
    choice(segment, ['online', 'classic', 'swift']);
    return all(
      "SELECT player FROM ops_presence WHERE at>=? AND (?='online' OR world=?)",
      now() - 90000,
      segment,
      segment
    ).map((r) => r.player);
  }
  function send(actor, input, reason) {
    const title = tidy(input.title),
      body = tidy(input.body, 1200),
      gift = bundle(input.gift || {}),
      id = randomUUID();
    const audience = recipients(input.segment, input.ids);
    if (!audience.length) throw fail(409, 'В сегменте нет получателей.');
    run('INSERT INTO ops_letters VALUES(?,?,?,?,?)', id, title, body, now(), JSON.stringify(gift));
    for (const p of audience) {
      run('INSERT INTO ops_inbox(player,letter) VALUES(?,?)', p, id);
      if (input.push === true) push(p, title, body, 'letter/' + id + '/' + p);
    }
    audit(db, actor, 'mail.send', id, reason, null, {
      title,
      body,
      gift,
      segment: input.segment,
      ids: input.segment === 'list' ? audience : undefined,
      count: audience.length,
      push: input.push === true
    });
    return { count: audience.length };
  }
  function claim(player, id) {
    const letter = get(
      'SELECT * FROM ops_inbox JOIN ops_letters ON id=letter WHERE player=? AND letter=?',
      player,
      id
    );
    if (!letter) throw fail(404, 'Письмо не найдено.');
    if (letter.claimed == null) {
      for (const [k, v] of Object.entries(JSON.parse(letter.gift))) change(player, k, v, 'mail', id);
      run('UPDATE ops_inbox SET claimed=? WHERE player=? AND letter=?', now(), player, id);
    }
  }
  function shop(player, world) {
    if (!flag('shop', player)) return [];
    const promo = Math.max(
      0,
      ...scheduled(world)
        .filter((e) => e.kind === 'sale' && e.start <= now())
        .map((e) => e.value)
    );
    return all(
      'SELECT * FROM ops_offers WHERE enabled=1 AND start<=? AND end>? ORDER BY start DESC',
      now(),
      now()
    ).map((o) => ({
      ...o,
      bundle: JSON.parse(o.bundle),
      cost: Math.ceil((o.price * (100 - Math.max(o.discount, promo))) / 100)
    }));
  }
  function buy(player, id, request, cost, world) {
    if (!/^[a-zA-Z0-9-]{12,80}$/.test(request)) throw fail(400, 'Неверный номер покупки.');
    const prior = get(
      'SELECT offer,cost FROM ops_receipts WHERE player=? AND request=?',
      player,
      request
    );
    if (prior) {
      if (prior.offer !== id || prior.cost !== cost) throw fail(409, 'Номер покупки уже занят.');
      return;
    }
    const offer = shop(player, world).find((v) => v.id === id);
    if (!offer || offer.cost !== cost) throw fail(409, 'Витрина обновилась. Проверьте цену.');
    change(player, 'marks', -cost, 'shop', request);
    for (const [k, v] of Object.entries(offer.bundle)) change(player, k, v, 'bundle', request);
    run('INSERT INTO ops_receipts VALUES(?,?,?,?,?)', player, request, id, cost, now());
  }
  function maintenance(world) {
    return scheduled(world).find((e) => e.kind === 'maintenance' && e.start <= now());
  }
  function restriction(world, player, action) {
    if (maintenance(world)) throw fail(503, 'В мире идут технические работы.');
    if (
      (world === 'swift' && !flag('swift', player)) ||
      (world === 'private' && !flag('private', player))
    )
      throw fail(403, 'Режим временно закрыт.');
    if (
      [
        'caravan',
        'freeCaravan',
        'tract',
        'resumeLogistics',
        'hireCaravan',
        'freight',
        'tradeRoute'
      ].includes(action) &&
      !flag('caravan', player)
    )
      throw fail(403, 'Караваны временно отключены.');
  }
  function failure(kind, message) {
    run(
      'INSERT INTO ops_errors VALUES(?,?,?,?,1) ON CONFLICT(kind,message) DO UPDATE SET last=excluded.last,hits=hits+1',
      kind,
      String(message)
        .replace(/https?:\/\/\S+/g, 'URL')
        .replace(/[A-Fa-f0-9-]{24,}/g, 'ID')
        .slice(0, 180),
      now(),
      now()
    );
  }
  function connection(ok) {
    run(
      'INSERT INTO ops_connect VALUES(?,?,1) ON CONFLICT(bucket,ok) DO UPDATE SET count=count+1',
      Math.floor(now() / minute) * minute,
      Number(ok)
    );
  }
  let history;
  function changes(version) {
    history ||= all('SELECT * FROM ops_policy ORDER BY id').map((r) => ({
      id: r.id,
      at: r.at,
      balance: { ...JSON.parse(r.body).balance, pausedProjects: JSON.parse(r.body).pausedProjects || [] }
    }));
    return version === history.at(-1).id ? [] : history.filter((v) => v.id > version);
  }
  const flow = db.prepare('INSERT OR REPLACE INTO ops_flow VALUES(?,?,?,?,?,?)');
  function flows(world, season, days) {
    for (const [day, sources] of Object.entries(days))
      for (const [src, [income, spent]] of Object.entries(sources))
        flow.run(world, season, +day, src, income, spent);
  }
  return {
    all,
    get,
    run,
    exists,
    now,
    flag,
    policy,
    changes,
    flows,
    publish,
    scheduled,
    sanction,
    blocked,
    log,
    login,
    presence,
    change,
    bundle,
    send,
    claim,
    buy,
    shop,
    push,
    maintenance,
    restriction,
    failure,
    connection,
    forScope,
    scopes
  };
}
