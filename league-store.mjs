import {
  league,
  advanceLeague,
  upgradeCombat,
  enlist,
  command,
  ranks,
  overview,
  snapshotLeague,
  previewMove
} from './public/league-engine.mjs';
import { PERIOD, HOUR, valid } from './public/league-map.mjs';

// Single simulation writer. SQLite commits each accepted order before the HTTP acknowledgement.
// Reads advance the deterministic clock without rewriting the world or generating journal entries.
export function seasonService(
  db,
  clock = Date.now,
  scheduled = process.env.ASGARD_SEASON_START,
  options = {}
) {
  // The original season keeps its existing tables. Other worlds share indexed, scoped tables.
  const scope = options.scope;
  const prefix = scope ? 'realm_' : 'league_';
  const column = scope ? 'scope TEXT NOT NULL, ' : '';
  const key = scope ? 'scope,' : '';
  const filter = scope ? 'scope=? AND ' : '';
  const args = (...values) => (scope ? [scope, ...values] : values);
  db.exec(`CREATE TABLE IF NOT EXISTS ${prefix}clock (${column}id INTEGER NOT NULL, epoch INTEGER NOT NULL, PRIMARY KEY(${key}id));
    CREATE TABLE IF NOT EXISTS ${prefix}orders (seq INTEGER PRIMARY KEY, ${column}season INTEGER NOT NULL, actor TEXT NOT NULL, request TEXT NOT NULL, at INTEGER NOT NULL, payload TEXT NOT NULL, UNIQUE(${key}season,actor,request));
    CREATE INDEX IF NOT EXISTS ${prefix}replay ON ${prefix}orders(${key}season,seq);
    CREATE TABLE IF NOT EXISTS ${prefix}checkpoint (${column}season INTEGER NOT NULL, seq INTEGER NOT NULL, state TEXT NOT NULL, PRIMARY KEY(${key}season));
    CREATE TABLE IF NOT EXISTS ${prefix}results (${column}season INTEGER NOT NULL, start INTEGER NOT NULL, finish INTEGER NOT NULL, standings TEXT NOT NULL, PRIMARY KEY(${key}season));`);
  function read(table, columns, condition) {
    return db.prepare(`SELECT ${columns} FROM ${prefix}${table} WHERE ${filter}${condition}`);
  }
  function write(table, columns, modifier = '') {
    const names = key + columns;
    const marks = names
      .split(',')
      .map(() => '?')
      .join(',');
    return db.prepare(`INSERT ${modifier} INTO ${prefix}${table}(${names}) VALUES(${marks})`);
  }
  let epoch = read('clock', 'epoch', 'id=1').get(...args())?.epoch;
  if (epoch === undefined) {
    epoch = scheduled ? Date.parse(scheduled) : Math.floor(clock() / (24 * HOUR)) * 24 * HOUR;
    if (!Number.isSafeInteger(epoch) || (scheduled && !/(Z|[+-]\d{2}:\d{2})$/.test(scheduled)))
      throw Error('ASGARD_SEASON_START должен содержать дату ISO с часовым поясом.');
    write('clock', 'id,epoch').run(...args(1, epoch));
  }
  const last = read('results', 'max(season) AS n', '1').get(...args()).n || 0;
  let finished = !!((options.roster || options.oneShot) && last);
  const checkpoint = read('checkpoint', '*', 'season=?');
  const journal = read('orders', '*', 'season=? AND seq>? ORDER BY seq');
  const hasOrders = read('orders', '1', 'season=? LIMIT 1');
  const insert = write('orders', 'season,actor,request,at,payload');
  const lookup = read('orders', 'payload', 'season=? AND actor=? AND request=?');
  const archive = write('results', 'season,start,finish,standings', 'OR IGNORE');
  const history = read('results', '*', 'season=?');
  const save = write('checkpoint', 'season,seq,state', 'OR REPLACE');
  let w, sequence, lastSave;
  let flowSource = 'simulation',
    lastFlowFlush = 0;
  const statsWorld = scope || 'classic';
  const recordSource = options.live
    ? (type) => {
        flowSource = type;
      }
    : undefined;
  function advance(at) {
    try {
      advanceLeague(w, at, recordSource);
    } finally {
      flowSource = 'simulation';
    }
  }
  function track(h, minted = false) {
    if (!options.live || !h || Object.getOwnPropertyDescriptor(h, 'gold')?.set) return;
    let value = h.gold;
    function record(delta) {
      if (!delta) return;
      const day = Math.floor((epoch + (w.now - epoch) / (options.speed || 1)) / 86400000);
      const group = ((w.goldFlow ??= {})[day] ??= {});
      const key = /^[A-Za-z]{1,30}$/.test(flowSource) ? flowSource : 'simulation';
      const pair = (group[key] ??= [0, 0]);
      pair[delta > 0 ? 0 : 1] += Math.abs(delta);
    }
    if (minted) record(value);
    Object.defineProperty(h, 'gold', {
      enumerable: true,
      configurable: true,
      get: () => value,
      set: (next) => {
        record(next - value);
        value = next;
      }
    });
  }
  function flushFlows() {
    if (!options.live || !w.goldFlow) return;
    options.live.flows(statsWorld, w.number, w.goldFlow);
    lastFlowFlush = Date.now();
  }
  function apply(actor, body) {
    if (actor === '!balance') {
      w.balance = body;
      return;
    }
    if (actor === '!adjust') {
      const target = assetHolder(body);
      const oldSource = flowSource;
      flowSource = 'adjustment';
      target[body.asset] += body.delta;
      flowSource = oldSource;
      w.revision++;
      return;
    }
    flowSource = body.action;
    try {
      if (body.action === 'join') track(enlist(w, actor, body.name, body.nation), true);
      else {
        const h = w.houses[w.members[actor] - 1];
        if (!h) throw Error('Сначала займите место в сезоне.');
        command(w, h, body);
      }
    } finally {
      flowSource = 'simulation';
    }
  }
  function assetHolder(b) {
    const h = w.houses[w.members[b.player] - 1];
    if (!h || !['gold', 'science', 'culture', 'faith', 'xp'].includes(b.asset))
      throw Error('Дом или актив не найден.');
    const obj = b.asset === 'xp' ? w.units[b.unit] : h;
    if (!obj || (b.asset === 'xp' && obj.owner !== h.seat)) throw Error('Отряд не принадлежит дому.');
    return obj;
  }
  function internal(actor, body, request) {
    const rec = insert.run(...args(w.number, actor, request, w.now, JSON.stringify(body)));
    apply(actor, body);
    sequence = Number(rec.lastInsertRowid);
  }
  function adjust(player, number, asset, delta, unit, onChange) {
    tick();
    if (number !== w.number || finished || !Number.isSafeInteger(delta) || !delta)
      throw Error('Сезон закончился или изменение пустое.');
    const body = { player, asset, delta, unit },
      before = assetHolder(body)[asset],
      after = before + delta;
    if (!Number.isFinite(after) || after < 0 || after > 1e12) throw Error('Недопустимый остаток.');
    db.exec('SAVEPOINT house_adjust');
    try {
      flowSource = 'adjustment';
      internal('!adjust', body, crypto.randomUUID());
      onChange({ before, after });
      db.exec('RELEASE house_adjust');
    } catch (e) {
      db.exec('ROLLBACK TO house_adjust');
      db.exec('RELEASE house_adjust');
      restore(number);
      throw e;
    } finally {
      flowSource = 'simulation';
    }
    return { before, after };
  }
  function restore(number) {
    const row = checkpoint.get(...args(number));
    w = row
      ? JSON.parse(row.state)
      : league(epoch + (number - 1) * PERIOD, number, (options.seed || 0) + number * 571);
    if (!row && options.roster)
      for (const member of options.roster) enlist(w, member.player, member.name);
    // Finish replaying already accepted orders under their original combat rules.
    const needsCheckpoint =
      !row || !w.fieldCombat || !w.combatRules || !w.plotRules || !w.caravanRules || !w.siteCombat;
    if (!row && hasOrders.get(...args(number))) {
      w.siteCombat = false;
      w.caravanRules = 0;
      w.plotRules = 0;
      w.combatRules = 0;
      w.fieldCombat = false;
    }
    for (const h of w.houses) track(h, !row);
    sequence = row?.seq ?? 0;
    lastSave = w.now;
    for (const e of journal.iterate(...args(number, sequence))) {
      advance(e.at);
      apply(e.actor, JSON.parse(e.payload));
      sequence = e.seq;
    }
    if (needsCheckpoint) {
      // Resolve past harvests and movement under the rules in effect when orders were accepted.
      if (!w.plotRules || !w.caravanRules || !w.siteCombat)
        advance(Math.min(w.end, Math.max(w.now, clock())));
      w.plotRules = 1;
      w.caravanRules = 1;
      upgradeCombat(w);
      persist();
    }
  }
  restore(options.roster || options.oneShot ? 1 : last + 1);
  function balancesUntil(now) {
    // Split elapsed simulation at each publication. Each world journals the effective
    // policy so replay never depends on the configuration currently on the server.
    if (options.live && !finished) {
      for (const change of options.live.changes(w.balance?.version || 0)) {
        const effective = epoch + (change.at - epoch) * (options.speed || 1);
        if (effective > now) break;
        advance(Math.max(w.now, effective));
        internal('!balance', { ...change.balance, version: change.id }, 'policy-' + change.id);
      }
    }
  }
  function tick() {
    const now = clock();
    const cut = options.cutoff?.();
    if (cut && cut >= epoch) w.end = Math.min(w.end, epoch + (cut - epoch) * (options.speed || 1));
    while (now >= w.end) {
      balancesUntil(w.end);
      advance(w.end);
      if (!finished) flushFlows();
      if (!finished) archive.run(...args(w.number, w.start, w.end, JSON.stringify(ranks(w))));
      if (options.roster || options.oneShot) {
        if (!finished) persist();
        finished = true;
        return w;
      }
      restore(w.number + 1);
    }
    balancesUntil(now);
    advance(now);
    if (Date.now() - lastFlowFlush >= 30000) flushFlows();
    return w;
  }
  function view(actor, hex, radius) {
    tick();
    const result = snapshotLeague(w, actor, hex, radius);
    if (clock() < w.start) {
      result.season.waiting = true;
      result.season.now = clock();
    }
    return describe(result);
  }
  function describe(result) {
    const season = result.season;
    if (w.balance) season.balance = w.balance;
    season.speed = options.speed || 1;
    season.title = options.title || 'Мидгард';
    season.realStart = epoch + (season.start - epoch) / season.speed;
    season.realEnd = epoch + (season.end - epoch) / season.speed;
    if (options.roster || options.oneShot) {
      if (options.roster) season.limit = options.roster.length;
      season.finished = finished;
    }
    return result;
  }
  function order(actor, input) {
    tick();
    if (clock() < w.start) throw Error('Приём приказов откроется в момент старта сезона.');
    if (finished) throw Error('Матч завершён. Итоговый счёт зафиксирован.');
    if (input.season !== w.number) throw Error('Сезон сменился. Обновите карту.');
    const { request, season, center, radius, ...body } = input;
    if (typeof request !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(request))
      throw Error('Неизвестный идентификатор приказа.');
    const prior = lookup.get(...args(season, actor, request)),
      payload = JSON.stringify(body);
    if (prior) {
      if (prior.payload !== payload) throw Error('Этот номер приказа уже использован.');
    } else {
      apply(actor, body);
      try {
        db.exec('SAVEPOINT accepted_order');
        sequence = Number(insert.run(...args(w.number, actor, request, w.now, payload)).lastInsertRowid);
        if (options.live)
          options.live.log(actor, body.action, statsWorld, {
            season: w.number,
            request,
            ...Object.fromEntries(
              Object.entries(body).filter(([key]) => ['id', 'k', 'seat', 'name', 'kind'].includes(key))
            )
          });
        db.exec('RELEASE accepted_order');
      } catch (error) {
        db.exec('ROLLBACK TO accepted_order');
        db.exec('RELEASE accepted_order');
        restore(season);
        throw error;
      }
      if (sequence % 256 === 0) persist();
    }
    return describe(snapshotLeague(w, actor, valid(center) ? center : null, radius));
  }
  function ranking(number, page) {
    tick();
    const active = !number || number === w.number;
    const past = active && !finished ? null : history.get(...args(number || w.number));
    if (!active && !past) throw Error('Такого завершённого сезона нет.');
    const list = past ? JSON.parse(past.standings) : ranks(w),
      pages = Math.max(1, Math.ceil(list.length / 25));
    page = Math.min(Math.max(1, page || 1), pages);
    return describe({
      season: active ? overview(w) : { number: past.season, start: past.start, end: past.finish },
      final: !!past,
      ...(!past
        ? {}
        : {
            winners: list
              .filter((r) => r.rank === 1)
              .map((r) => ({ seat: r.seat, name: r.name, total: r.total }))
          }),
      rows: list.slice((page - 1) * 25, page * 25),
      page,
      pages,
      count: list.length
    });
  }
  function persist() {
    save.run(...args(w.number, sequence, JSON.stringify(w)));
    lastSave = w.now;
  }
  return {
    summary(actor) {
      tick();
      return describe({ season: overview(w), house: w.houses[w.members[actor] - 1]?.name });
    },
    maintain() {
      tick();
      if (w.houses.length && w.now - lastSave >= HOUR) persist();
    },
    preview(actor, id, k, kind, via, escort) {
      tick();
      return previewMove(w, actor, id, k, kind, via, escort);
    },
    view,
    adjust,
    resync() {
      const archived = read('results', 'max(season) AS n', '1').get(...args()).n || 0;
      finished = !!((options.roster || options.oneShot) && archived);
      restore(options.roster || options.oneShot ? 1 : archived + 1);
    },
    order,
    ranking,
    tick,
    checkpoint() {
      tick();
      persist();
    }
  };
}
