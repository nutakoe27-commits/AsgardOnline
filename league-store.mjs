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
export function seasonService(db, clock = Date.now, scheduled = process.env.ASGARD_SEASON_START) {
  db.exec(`CREATE TABLE IF NOT EXISTS league_clock (id INTEGER PRIMARY KEY, epoch INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS league_orders (seq INTEGER PRIMARY KEY, season INTEGER NOT NULL, actor TEXT NOT NULL, request TEXT NOT NULL, at INTEGER NOT NULL, payload TEXT NOT NULL, UNIQUE(season,actor,request));
    CREATE INDEX IF NOT EXISTS league_replay ON league_orders(season,seq);
    CREATE TABLE IF NOT EXISTS league_checkpoint (season INTEGER PRIMARY KEY, seq INTEGER NOT NULL, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS league_results (season INTEGER PRIMARY KEY, start INTEGER NOT NULL, finish INTEGER NOT NULL, standings TEXT NOT NULL);`);
  let epoch = db.prepare('SELECT epoch FROM league_clock WHERE id=1').get()?.epoch;
  if (epoch === undefined) {
    epoch = scheduled ? Date.parse(scheduled) : Math.floor(clock() / (24 * HOUR)) * 24 * HOUR;
    if (!Number.isSafeInteger(epoch) || (scheduled && !/(Z|[+-]\d{2}:\d{2})$/.test(scheduled)))
      throw Error('ASGARD_SEASON_START должен содержать дату ISO с часовым поясом.');
    db.prepare('INSERT INTO league_clock VALUES(1,?)').run(epoch);
  }
  const last = db.prepare('SELECT max(season) AS n FROM league_results').get().n || 0;
  const checkpoint = db.prepare('SELECT * FROM league_checkpoint WHERE season=?');
  const journal = db.prepare('SELECT * FROM league_orders WHERE season=? AND seq>? ORDER BY seq');
  const insert = db.prepare(
    'INSERT INTO league_orders(season,actor,request,at,payload) VALUES(?,?,?,?,?)'
  );
  const lookup = db.prepare(
    'SELECT payload FROM league_orders WHERE season=? AND actor=? AND request=?'
  );
  const archive = db.prepare('INSERT OR IGNORE INTO league_results VALUES(?,?,?,?)');
  const save = db.prepare('INSERT OR REPLACE INTO league_checkpoint VALUES(?,?,?)');
  let w, sequence, lastSave;
  function apply(actor, body) {
    if (body.action === 'join') enlist(w, actor, body.name, body.nation);
    else {
      const h = w.houses[w.members[actor] - 1];
      if (!h) throw Error('Сначала займите место в сезоне.');
      command(w, h, body);
    }
  }
  function restore(number) {
    const row = checkpoint.get(number);
    w = row ? JSON.parse(row.state) : league(epoch + (number - 1) * PERIOD, number);
    // Finish replaying already accepted orders under their original combat rules.
    const needsCheckpoint =
      !row || !w.fieldCombat || !w.combatRules || !w.plotRules || !w.caravanRules || !w.siteCombat;
    if (!row && db.prepare('SELECT 1 FROM league_orders WHERE season=? LIMIT 1').get(number)) {
      w.siteCombat = false;
      w.caravanRules = 0;
      w.plotRules = 0;
      w.combatRules = 0;
      w.fieldCombat = false;
    }
    sequence = row?.seq ?? 0;
    lastSave = w.now;
    for (const e of journal.iterate(number, sequence)) {
      advanceLeague(w, e.at);
      apply(e.actor, JSON.parse(e.payload));
      sequence = e.seq;
    }
    if (needsCheckpoint) {
      // Resolve past harvests and movement under the rules in effect when orders were accepted.
      if (!w.plotRules || !w.caravanRules || !w.siteCombat)
        advanceLeague(w, Math.min(w.end, Math.max(w.now, clock())));
      w.plotRules = 1;
      w.caravanRules = 1;
      upgradeCombat(w);
      persist();
    }
  }
  restore(last + 1);
  function tick() {
    const now = clock();
    while (now >= w.end) {
      advanceLeague(w, w.end);
      archive.run(w.number, w.start, w.end, JSON.stringify(ranks(w)));
      restore(w.number + 1);
    }
    advanceLeague(w, now);
    return w;
  }
  function view(actor, hex, radius) {
    tick();
    const result = snapshotLeague(w, actor, hex, radius);
    if (clock() < w.start) {
      result.season.waiting = true;
      result.season.now = clock();
    }
    return result;
  }
  function order(actor, input) {
    tick();
    if (clock() < w.start) throw Error('Приём приказов откроется в момент старта сезона.');
    if (input.season !== w.number) throw Error('Сезон сменился. Обновите карту.');
    const { request, season, center, radius, ...body } = input;
    if (typeof request !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(request))
      throw Error('Неизвестный идентификатор приказа.');
    const prior = lookup.get(season, actor, request),
      payload = JSON.stringify(body);
    if (prior) {
      if (prior.payload !== payload) throw Error('Этот номер приказа уже использован.');
    } else {
      apply(actor, body);
      try {
        sequence = Number(insert.run(w.number, actor, request, w.now, payload).lastInsertRowid);
      } catch (error) {
        restore(season);
        throw error;
      }
      if (sequence % 256 === 0) persist();
    }
    return snapshotLeague(w, actor, valid(center) ? center : null, radius);
  }
  function ranking(number, page) {
    tick();
    const active = !number || number === w.number;
    const past = active ? null : db.prepare('SELECT * FROM league_results WHERE season=?').get(number);
    if (!active && !past) throw Error('Такого завершённого сезона нет.');
    const list = active ? ranks(w) : JSON.parse(past.standings),
      pages = Math.max(1, Math.ceil(list.length / 25));
    page = Math.min(Math.max(1, page || 1), pages);
    return {
      season: active ? overview(w) : { number: past.season, start: past.start, end: past.finish },
      final: !active,
      ...(active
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
    };
  }
  function persist() {
    save.run(w.number, sequence, JSON.stringify(w));
    lastSave = w.now;
  }
  return {
    maintain() {
      tick();
      if (w.houses.length && w.now - lastSave >= HOUR) persist();
    },
    preview(actor, id, k, kind, via, escort) {
      tick();
      return previewMove(w, actor, id, k, kind, via, escort);
    },
    view,
    order,
    ranking,
    tick,
    checkpoint() {
      tick();
      persist();
    }
  };
}
