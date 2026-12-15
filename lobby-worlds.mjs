import { randomInt, randomUUID } from 'node:crypto';
import { worldCrowns, worldTitle } from './crm/world.mjs';
import { problem } from './hall-store.mjs';
import { ensureKingdomSchema, removeKingdomState } from './kingdom-persistence.mjs';
import { kingdomService } from './kingdom-store.mjs';
import { HOUR } from './public/league-map.mjs';

export const MIDGARD = 'kingdom-midgard';
const publicWorlds = [
  { id: MIDGARD, title: 'Мидгард', mode: 'classic', step: HOUR, arrival: true },
  { id: 'kingdom-north', title: 'Северный поход', mode: 'swift', step: HOUR / 10 },
];
const mapLink = (id) => '/kingdom?mode=shared&world=' + encodeURIComponent(id);
const leagueLink = (id) => '/play?world=' + encodeURIComponent(id);
const initialEpoch = (value) => {
  const ms = typeof value === 'string' && value.trim() ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? ms : undefined;
};

export function lobbyWorlds(db, hall, clock = Date.now, origins = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS lobby_world_visits (
      actor TEXT NOT NULL, world TEXT NOT NULL, season INTEGER NOT NULL,
      visited INTEGER NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(actor,world,season)
    );
    CREATE TABLE IF NOT EXISTS lobby_preorders (
      actor TEXT NOT NULL, world TEXT NOT NULL, season INTEGER NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY(actor,world,season)
    );
    CREATE INDEX IF NOT EXISTS lobby_preorders_season ON lobby_preorders(world,season);
    CREATE TABLE IF NOT EXISTS kingdom_retired_worlds (
      world TEXT PRIMARY KEY, title TEXT NOT NULL, mode TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kingdom_public_worlds (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
      speed INTEGER NOT NULL, starts_at INTEGER NOT NULL, seed INTEGER NOT NULL,
      admissions INTEGER NOT NULL CHECK(admissions IN (0,1))
    );
  `);
  // Keep the seven-column registry usable by pre-upgrade staff tools. A missing
  // companion row means the default for the next new season. Existing checkpoint
  // contents, including games without Living North, are never rewritten here.
  db.exec(`CREATE TABLE IF NOT EXISTS kingdom_public_north (
    world TEXT PRIMARY KEY REFERENCES kingdom_public_worlds(id) ON DELETE CASCADE,
    crowns INTEGER NOT NULL CHECK(typeof(crowns)='integer' AND crowns BETWEEN 0 AND 16)
  )`);
  const visits = db.prepare('SELECT world,season,visited,seen FROM lobby_world_visits WHERE actor=? ORDER BY visited DESC,rowid DESC');
  // Two entries can share a millisecond. A new rowid breaks the tie, while
  // a polling acknowledgement never promotes another already-open tab.
  const visit = db.prepare(`INSERT OR REPLACE INTO lobby_world_visits(actor,world,season,visited,seen)
    VALUES(?,?,?,?,max(?,coalesce((SELECT seen FROM lobby_world_visits WHERE actor=? AND world=? AND season=?),0)))`);
  const acknowledge = db.prepare('UPDATE lobby_world_visits SET seen=max(seen,?) WHERE actor=? AND world=? AND season=?');
  const ownBooking = db.prepare('SELECT 1 FROM lobby_preorders WHERE actor=? AND world=? AND season=?');
  const reserved = db.prepare('SELECT count(*) AS seats FROM lobby_preorders WHERE world=? AND season=?');
  const book = db.prepare('INSERT OR IGNORE INTO lobby_preorders(actor,world,season,at) VALUES(?,?,?,?)');
  const unbook = db.prepare('DELETE FROM lobby_preorders WHERE actor=? AND world=? AND season=?');
  ensureKingdomSchema(db);
  const retired = new Set();
  const past = new Map();
  const primaryHistory = db.prepare('SELECT 1 FROM kingdom_history LIMIT 1');
  const scopedHistory = db.prepare('SELECT 1 FROM kingdom_world_history WHERE world=? LIMIT 1');
  const hasHistory = (id) => id === MIDGARD ? primaryHistory.get() : scopedHistory.get(id);
  for (const { world: id, title, mode } of db.prepare('SELECT * FROM kingdom_retired_worlds').all()) {
    retired.add(id);
    if (hasHistory(id)) past.set(id, kingdomService(db, clock, HOUR, { id, title, mode, retired: true }));
  }
  const services = new Map(publicWorlds.filter(({ id }) => !retired.has(id))
    .map((options) => [options.id, kingdomService(db, clock, options.step,
      { ...options, startsAt: initialEpoch(origins[options.id]) })]));
  const definitions = db.prepare(`SELECT w.*, n.crowns FROM kingdom_public_worlds w
    LEFT JOIN kingdom_public_north n ON n.world=w.id ORDER BY w.starts_at,w.id`);
  const insertNorth = db.prepare('INSERT INTO kingdom_public_north (world,crowns) VALUES (?,?)');
  const insertWorld = db.prepare('INSERT INTO kingdom_public_worlds VALUES (?,?,?,?,?,?,?)');
  const updateWorld = db.prepare('UPDATE kingdom_public_worlds SET title=?, name_key=?, admissions=? WHERE id=?');
  const managed = new Map();
  for (const row of definitions.all()) {
    managed.set(row.id, row);
    services.set(row.id, managedService(row));
  }
  const matches = new Map();
  const archived = db.prepare('SELECT 1 FROM kingdom_world_history WHERE world=? AND season=1');

  function managedService({ id, title, speed, starts_at: startsAt, seed, admissions, crowns }) {
    return kingdomService(db, clock, HOUR / speed, { id, title, mode: speed > 1 ? 'swift' : 'classic',
      startsAt, seed, crowns: crowns ?? worldCrowns(), admissions: Boolean(admissions), arrival: true, scaledArrival: true });
  }

  function titleKey(title, except) {
    const key = title.toLocaleLowerCase('ru');
    const taken = publicWorlds.some((world) => services.has(world.id) && world.id !== except && world.title.toLocaleLowerCase('ru') === key) ||
      [...managed.values()].some((world) => world.id !== except && world.name_key === key) ||
      hall.directory(null).worlds.some((world) => world.id !== except && world.title.toLocaleLowerCase('ru') === key);
    if (taken) throw problem(409, 'Это название мира уже занято.');
    return key;
  }

  function recordChange(write) {
    db.exec('BEGIN IMMEDIATE');
    try {
      write();
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function createWorld(settings, recordLaunch) {
    const now = clock();
    if (settings.startsAt != null && settings.startsAt < now)
      throw problem(400, 'Дата открытия уже прошла. Выберите будущую дату или откройте мир сразу.');
    const title = worldTitle(settings.title);
    const nameKey = titleKey(title);
    const row = { id: 'kingdom-' + randomUUID(), title, name_key: nameKey,
      speed: settings.speed, starts_at: settings.startsAt ?? now, seed: randomInt(0x1_0000_0000),
      admissions: Number(settings.admissions), crowns: worldCrowns(settings.crowns) };
    const game = managedService(row);
    recordChange(() => {
      insertWorld.run(row.id, row.title, row.name_key, row.speed, row.starts_at, row.seed, row.admissions);
      insertNorth.run(row.id, row.crowns);
      recordLaunch(row.id, now);
    });
    managed.set(row.id, row);
    services.set(row.id, game);
    return row.id;
  }

  function adminSummary(details) {
    return { ...details, engine: 'kingdom', managed: managed.has(details.id), play: mapLink(details.id),
      started: details.start, number: details.season,
      status: details.start > clock() ? 'upcoming' : details.finished ? 'finished' : 'active' };
  }

  function adminWorlds() {
    return [...services.values()].map((game) => adminSummary(game.inspectLobby(null)));
  }

  function adminWorld(id) {
    const room = services.has(id) ? null : hall.kingdomRoom?.(id);
    const game = services.get(id) ?? (room?.started != null ? matchService(room) : null);
    if (!game) return null;
    return { ...adminSummary(game.inspectAdmin()), latestResults: game.archives().slice(0, 5) };
  }

  function removeWorld(id, season, before, record) {
    const isPublic = services.has(id);
    const game = isPublic ? services.get(id) : matchService(hall.kingdomRoom(id));
    const details = game.inspectLobby(null);
    if (details.season !== season) throw problem(409, 'Сезон сменился. Обновите страницу.');
    if (before !== details.title) throw problem(409, 'Для удаления введите текущее название мира.');
    const keepArchive = isPublic && hasHistory(id);
    recordChange(() => {
      if (isPublic) {
        db.prepare('INSERT INTO kingdom_retired_worlds(world,title,mode) VALUES(?,?,?)')
          .run(id, details.title, details.mode);
        db.prepare('DELETE FROM kingdom_public_north WHERE world=?').run(id);
        db.prepare('DELETE FROM kingdom_public_worlds WHERE id=?').run(id);
      } else {
        hall.removeKingdomRoom(id);
      }
      removeKingdomState(db, id, !isPublic);
      db.prepare('DELETE FROM lobby_world_visits WHERE world=?').run(id);
      db.prepare('DELETE FROM lobby_preorders WHERE world=?').run(id);
      record(details.title);
    });
    // Do not discard the live state if the SQL transaction rolls back.
    game.retire();
    if (isPublic) {
      retired.add(id);
      services.delete(id);
      managed.delete(id);
      if (keepArchive) past.set(id, game);
    } else matches.delete(id);
  }

  function lifecycle({ world, season, type, before, value }, record) {
    if (type === 'removeWorld') return removeWorld(world, season, before, record);
    const row = managed.get(world);
    if (!row) throw problem(400, 'Эта операция доступна для публичных миров, созданных в CRM.');
    if (type !== 'rename' && type !== 'admissions')
      throw problem(400, 'Для миров Мидгарда доступны переименование и управление высадкой.');
    const game = services.get(world);
    if (game.inspectLobby(null).season !== season) throw problem(409, 'Сезон сменился. Обновите страницу.');
    let current = row;
    if (type === 'rename') {
      if (before !== row.title) throw problem(409, 'Название уже изменилось. Обновите страницу.');
      const title = worldTitle(value);
      current = { ...row, title, name_key: titleKey(title, world) };
    } else {
      if (before !== Boolean(row.admissions)) throw problem(409, 'Условия высадки уже изменились. Обновите страницу.');
      if (typeof value !== 'boolean') throw problem(400, 'Укажите, разрешена ли высадка.');
      current = { ...row, admissions: Number(value) };
    }
    recordChange(() => {
      updateWorld.run(current.title, current.name_key, current.admissions, current.id);
      record(row.title);
    });
    managed.set(world, current);
    game.setWorldSettings({ title: current.title, admissions: Boolean(current.admissions) });
  }

  function matchService(room) {
    if (!room?.started && room?.started !== 0) throw problem(409, 'Хозяин ещё не начал матч.');
    if (matches.has(room.id)) return matches.get(room.id);
    const game = kingdomService(db, clock, HOUR / room.rules.economy, { id: room.id, title: room.title, mode: 'private', room });
    matches.set(room.id, game);
    if (matches.size > 24) {
      const oldest = matches.keys().next().value;
      matches.get(oldest).checkpoint();
      matches.delete(oldest);
    }
    return game;
  }

  function archiveFor(id, actor) {
    if (retired.has(id)) return past.get(id)?.archive(actor) ?? [];
    return realm(id, actor).archive(actor);
  }

  function realm(id, actor) {
    if (retired.has(id)) throw problem(410, 'Мир удалён. Выберите другой мир в лобби.');
    if (services.has(id)) return services.get(id);
    const room = hall.kingdomRoom?.(id);
    if (!room?.memberIds.includes(actor)) throw problem(404, 'Матч не найден среди ваших игр.');
    return matchService(room);
  }

  function record(actor, id, season, seen = 0, entered = true) {
    if (!actor || !id || !Number.isSafeInteger(season)) return;
    if (entered) visit.run(actor, id, season, clock(), seen, actor, id, season);
    else acknowledge.run(seen, actor, id, season);
  }

  function reservedFull({ id, player, season, start, end, count, limit }, actor) {
    return services.has(id) && !player && clock() >= start && clock() < start + Math.min(24 * HOUR, (end - start) / 30) &&
      !(actor && ownBooking.get(actor, id, season)) && count + reserved.get(id, season).seats >= limit;
  }

  function describe(game, actor, saved) {
    let details = game.inspectLobby(actor);
    const entry = saved.find((item) => item.world === details.id && item.season === details.season);
    if (entry?.seen != null && details.player) details = game.inspectLobby(actor, entry.seen);
    if (details.accessible && !details.player) {
      if (details.count >= details.limit) details.accessible = false;
      else if (reservedFull(details, actor)) {
        details.reservedFull = true;
        details.accessible = false;
        if (details.entry) details.entry = { ...details.entry, eligible: false, reason: 'Свободные места первого дня зарезервированы.' };
      }
    }
    return { ...details, engine: 'kingdom', managed: managed.has(details.id), play: mapLink(details.id), visited: entry?.visited };
  }

  function lastSaga(actor, completed) {
    const saga = archive(actor)[0];
    if (!saga) return null;
    const { world, worldName, season, name, title, place, glory, victories, finished, deeds, relics, stats } = saga;
    const result = completed.find((item) => item.world === world && item.season === season) ??
      (past.get(world) ?? realm(world, actor)).archives().find((item) => item.season === season);
    const awards = (result?.awards ?? []).filter((award) => award.names.includes(name));
    return { world, worldName, season, name, title, place, glory, victories, finished, deeds, relics, stats, awards };
  }

  function catalogue(actor) {
    const directory = hall.directory(actor);
    const saved = actor ? visits.all(actor) : [];
    const maps = [...services.values()].map((game) => describe(game, actor, saved));
    const legacy = directory.worlds.map((row) => ({
      ...row, engine: 'league', mode: row.speed > 1 ? 'swift' : 'classic', season: row.number, movement: row.speed,
      player: row.house ? { name: row.house } : null,
      play: leagueLink(row.id), accessible: clock() >= row.start && clock() < row.end &&
        (Boolean(row.house) || row.rules?.admissions !== 0 && row.count < row.limit),
      visited: saved.find((entry) => entry.world === row.id && entry.season === row.number)?.visited,
    }));
    const playing = [];
    for (const room of directory.rooms.filter(({ state }) => state === 'playing')) {
      if (room.engine === 'kingdom') playing.push(describe(realm(room.id, actor), actor, saved));
      else playing.push({ id: room.id, title: room.title, mode: 'private', engine: 'league', season: 1,
        player: { name: directory.account?.name }, speed: 720 / room.hours, movement: 720 / room.hours,
        start: room.end - room.hours * HOUR, end: room.end, count: room.members.length, limit: room.limit,
        play: leagueLink(room.id), visited: saved.find((entry) => entry.world === room.id)?.visited });
    }
    const worlds = [...maps, ...legacy, ...playing];
    const active = worlds.filter((row) => row.player && !row.finished && row.end > clock());
    const visitOrder = (row) => row.visited == null ? saved.length :
      saved.findIndex((entry) => entry.world === row.id && entry.season === row.season);
    active.sort((a, b) => visitOrder(a) - visitOrder(b));
    const upcoming = maps.flatMap((row) => {
      const season = row.start > clock() ? row.season : row.season + 1;
      const start = row.start > clock() ? row.start : row.next;
      if (!start) return [];
      return [{ id: row.id, title: row.title, season, mode: row.mode, engine: row.engine,
        admissions: row.admissions, start, end: start + row.end - row.start,
        speed: row.speed, movement: row.movement, count: reserved.get(row.id, season).seats,
        booked: Boolean(actor && ownBooking.get(actor, row.id, season)), limit: row.limit }];
    });
    const completed = [...services.values(), ...past.values(), ...publicMatches()].flatMap((game) => game.archives());
    const old = hall.archive.browse(null, 0).rows.map(({ world, season, title, opened, closed, count }) =>
      ({ world, season, title, started: opened, finished: closed, count, engine: 'league' }));
    const archive = [...completed, ...old].sort((a, b) => b.finished - a.finished);
    return { account: directory.account, now: directory.now, active, worlds, upcoming, archive,
      resume: active[0] ?? null, lastSaga: actor && !active.length ? lastSaga(actor, completed) : null, rooms: directory.rooms };
  }

  function preregister(actor, { world, season, cancel }) {
    const game = typeof world === 'string' && services.get(world);
    if (!game) throw problem(404, 'Мир не найден.');
    const dates = game.inspectLobby(actor);
    const next = dates.start > clock() ? dates.season : dates.season + 1;
    if (Number(season) !== next) throw problem(409, 'Выберите предстоящий сезон.');
    if (cancel === true || cancel === 'true') unbook.run(actor, world, next);
    else {
      if (dates.admissions === false && !ownBooking.get(actor, world, next))
        throw problem(409, 'Новые записи на высадку закрыты владельцем мира.');
      if (!ownBooking.get(actor, world, next) && reserved.get(world, next).seats >= dates.limit)
        throw problem(409, 'Все места на открытие уже заняты.');
      book.run(actor, world, next, clock());
    }
    return { world, season: next, booked: Boolean(ownBooking.get(actor, world, next)) };
  }

  function enter(game, id, actor, name, viewport) {
    if (services.has(id)) {
      const current = game.inspectLobby(actor);
      if (reservedFull(current, actor))
        throw problem(409, 'Свободные места первого дня зарезервированы.');
      const result = game.enter(actor, name, viewport);
      unbook.run(actor, id, current.season);
      return result;
    }
    return game.enter(actor, name, viewport);
  }

  function joinedMatches(actor) {
    return hall.directory(actor).rooms.filter((room) => room.engine === 'kingdom' && room.state !== 'waiting')
      .map((room) => realm(room.id, actor));
  }

  function archive(actor) {
    return [...services.values(), ...past.values(), ...joinedMatches(actor)].flatMap((game) => game.archive(actor))
      .sort((a, b) => b.finished - a.finished);
  }

  function publicMatches() {
    return (hall.kingdomRooms?.() ?? []).map((id) => hall.kingdomRoom(id))
      .filter((room) => room?.visibility === 'public').map(matchService);
  }

  function rankings(query = {}) {
    const game = services.get(query.world) ?? past.get(query.world);
    if (game)
      return game.rankings(query).filter((row) => !query.mode || row.mode === query.mode);
    return [...services.values(), ...past.values(), ...(query.mode && query.mode !== 'private' ? [] : publicMatches())]
      .flatMap((game) => game.rankings(query)).filter((row) =>
        (!query.world || row.world === query.world) && (!query.mode || row.mode === query.mode));
  }

  function progress(actor) {
    return [...services.values(), ...joinedMatches(actor)].flatMap((game) => {
      const row = game.inspectLobby(actor);
      return row.player ? [{ world: row.id, name: row.title, season: row.season, stats: row.player.stats }] : [];
    });
  }

  function maintain() {
    for (const service of services.values()) service.maintain();
    for (const id of hall.kingdomRooms?.() ?? []) {
      const room = hall.kingdomRoom(id);
      if (room && !archived.get(id)) matchService(room).maintain();
    }
  }

  function checkpoint() {
    for (const game of [...services.values(), ...matches.values()]) game.checkpoint();
  }

  return { realm, catalogue, enter, record, preregister, archive, archiveFor, rankings, progress, maintain, checkpoint,
    hasPlayer: (id, actor) => services.get(id)?.hasPlayer(actor) ?? false,
    createWorld, adminWorlds, adminWorld, lifecycle, isRetired: (id) => retired.has(id) };
}
