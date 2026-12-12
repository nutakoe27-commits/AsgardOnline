import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { HOUR } from './public/league-map.mjs';
import { lobbyOptions, lobbyRules } from './public/lobby-rules.mjs';

const legacyCapacity = 6;

export function lobbyStore(db, clock, releases, problem) {
  db.exec(`CREATE TABLE IF NOT EXISTS match_options (
      match TEXT PRIMARY KEY, visibility TEXT NOT NULL CHECK(visibility IN ('private','public')), rules TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS match_ready (match TEXT NOT NULL, player TEXT NOT NULL, PRIMARY KEY(match,player));
    CREATE TABLE IF NOT EXISTS lobby_presets (
      id TEXT PRIMARY KEY, player TEXT NOT NULL, title TEXT NOT NULL, config TEXT NOT NULL, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS lobby_presets_by_player ON lobby_presets(player,updated);
    CREATE TABLE IF NOT EXISTS lobby_retries (
      player TEXT NOT NULL, request TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, input TEXT NOT NULL,
      PRIMARY KEY(player,request)
    );`);
  const getRoom = db.prepare('SELECT * FROM matches WHERE id=?');
  const getOptions = db.prepare('SELECT visibility,rules FROM match_options WHERE match=?');
  const byCode = db.prepare('SELECT * FROM matches WHERE invite=?');
  const getMembers = db.prepare(`SELECT m.player,a.name, r.player IS NOT NULL AS ready
    FROM match_members m JOIN accounts a ON a.player=m.player
    LEFT JOIN match_ready r ON r.match=m.match AND r.player=m.player
    WHERE m.match=? ORDER BY m.rowid`);
  const belongs = db.prepare('SELECT 1 FROM match_members WHERE match=? AND player=?');
  const getPreset = db.prepare('SELECT id,title,config FROM lobby_presets WHERE id=? AND player=?');
  const saveOptions = db.prepare('INSERT OR REPLACE INTO match_options VALUES(?,?,?)');
  const firstRetry = db.prepare('SELECT action,target,input FROM lobby_retries WHERE player=? AND request=?');
  const saveRetry = db.prepare('INSERT INTO lobby_retries VALUES(?,?,?,?,?)');
  const appearanceTable = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='lobby_equipped'");
  let equippedEmblem;
  const historyTable = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='kingdom_world_history'");
  let matchHistory;

  function playerCrest(player) {
    if (!equippedEmblem && appearanceTable.get())
      equippedEmblem = db.prepare("SELECT item FROM lobby_equipped WHERE player=? AND category='emblems'");
    const identity = [...player].reduce((value, glyph) => (Math.imul(value, 31) + glyph.codePointAt(0)) >>> 0, 0);
    return { crest: identity % 8 + 1, emblem: equippedEmblem?.get(player)?.item ?? null };
  }

  function matchEnded(id) {
    if (!matchHistory && historyTable.get())
      matchHistory = db.prepare('SELECT finished FROM kingdom_world_history WHERE world=? AND season=1');
    return matchHistory?.get(id)?.finished ?? null;
  }

  function settings(id) {
    const row = getOptions.get(id);
    return row && { visibility: row.visibility, rules: JSON.parse(row.rules) };
  }

  function members(id) { return getMembers.all(id); }
  function ownedRoom(id, player) {
    const room = getRoom.get(id);
    if (!room || !belongs.get(id, player)) throw problem(404, 'Матч не найден среди ваших игр.');
    return room;
  }
  function describeRoom(room, player) {
    const config = settings(room.id);
    const completed = config && room.started != null ? matchEnded(room.id) : null;
    const end = room.started == null ? null : completed ?? room.started + room.hours * HOUR;
    const people = members(room.id);
    const joined = people.some(({ player: id }) => id === player);
    const state = end == null ? 'waiting' : completed === null && clock() < end ? 'playing' : 'finished';
    const host = player === room.host;
    const limit = config?.rules.players ?? legacyCapacity;
    return {
      id: room.id, title: room.title, hours: room.hours, host, limit, state, end, joined,
      invite: joined && state === 'waiting' ? room.invite : undefined,
      visibility: config?.visibility ?? 'private', rules: config?.rules,
      engine: config ? 'kingdom' : 'league',
      play: config ? '/kingdom?mode=shared&world=' + encodeURIComponent(room.id) + (state === 'finished' ? '&pane=saga' : '') :
        '/play?world=' + encodeURIComponent(room.id),
      readyRequired: Boolean(config),
      canStart: host && state === 'waiting' && people.length >= 2 && (!config || people.every((member) => member.ready)),
      count: people.length,
      members: joined ? people.map(({ player: id, name, ready }, index) => ({
        name, host: id === room.host, me: id === player, ready: Boolean(ready),
        ...playerCrest(id),
        ...(config?.rules.diplomacy === 'teams' && { alliance: index % 2 + 1 }),
      })) : [],
    };
  }

  function directoryRooms(player) {
    if (!player) return [];
    return db.prepare(`SELECT r.* FROM matches r JOIN match_members m ON m.match=r.id
      WHERE m.player=? ORDER BY r.created DESC,r.rowid DESC`).all(player).map((room) => describeRoom(room, player));
  }
  function roomDirectory(player) {
    const open = db.prepare(`SELECT r.* FROM matches r JOIN match_options o ON o.match=r.id
      WHERE r.started IS NULL AND o.visibility='public' AND NOT EXISTS
        (SELECT 1 FROM match_members m WHERE m.match=r.id AND m.player=?)
      ORDER BY r.created DESC,r.rowid DESC LIMIT 100`).all(player ?? '').map((room) => describeRoom(room, player));
    return { rooms: directoryRooms(player), open };
  }
  function roomDetails(player, id) {
    const room = getRoom.get(String(id));
    if (!room || (!belongs.get(room.id, player) && (room.started != null || settings(room.id)?.visibility !== 'public')))
      throw problem(404, 'Лобби недоступно.');
    return describeRoom(room, player);
  }
  function lobbyPresets(player) {
    return db.prepare('SELECT id,title,config FROM lobby_presets WHERE player=? ORDER BY updated DESC,rowid DESC')
      .all(player).map(({ id, title, config }) => ({ id, title, ...JSON.parse(config) }));
  }
  function removeRoom(id) {
    db.prepare('DELETE FROM match_ready WHERE match=?').run(id);
    db.prepare('DELETE FROM match_options WHERE match=?').run(id);
    db.prepare('DELETE FROM match_members WHERE match=?').run(id);
    db.prepare('DELETE FROM matches WHERE id=?').run(id);
  }
  function kingdomRoom(id) {
    const room = getRoom.get(id);
    const config = room && settings(id);
    if (!config) return null;
    const roster = members(id).map(({ player, name }) => ({ player, name }));
    return {
      id, title: room.title, started: room.started ?? null, ends: room.started == null ? null : room.started + room.hours * HOUR,
      seed: room.seed, rules: config.rules, visibility: config.visibility, members: roster, memberIds: roster.map(({ player }) => player),
    };
  }
  function kingdomRooms() {
    return db.prepare('SELECT m.id FROM matches m JOIN match_options o ON o.match=m.id WHERE m.started IS NOT NULL')
      .all().map(({ id }) => id);
  }

  function normalized(input, player) {
    if (input.rules !== undefined && (!input.rules || typeof input.rules !== 'object' || Array.isArray(input.rules)))
      throw problem(400, 'Передайте правила матча полями настройки.');
    if (input.preset) {
      const preset = getPreset.get(String(input.preset), player);
      if (!preset) throw problem(404, 'Этот набор правил не найден.');
      const { rules, hours, visibility } = JSON.parse(preset.config);
      return lobbyRules({ ...rules, hours, visibility, ...input, ...(input.rules ?? {}) }, problem);
    }
    return lobbyRules({ ...input, ...(input.rules ?? {}) }, problem);
  }
  function titleOf(input) {
    const title = typeof input.title === 'string' ? input.title.normalize('NFKC').trim() : '';
    if (!title || title.length > 48 || /[\p{Cc}]/u.test(title)) throw problem(400, 'Укажите название от 1 до 48 символов.');
    return title;
  }
  function retryable(player, request, action, input, get, write) {
    if (request === undefined) return write();
    if (typeof request !== 'string' || !/^[a-zA-Z0-9._-]{8,80}$/.test(request))
      throw problem(400, 'Некорректный идентификатор запроса.');
    const exact = JSON.stringify(input);
    const prior = firstRetry.get(player, request);
    if (prior) {
      if (prior.action !== action || prior.input !== exact) throw problem(409, 'Запрос уже использован для другого действия.');
      return get(prior.target);
    }
    const result = write();
    saveRetry.run(player, request, action, result.id, exact);
    return result;
  }

  function lobby(action, player, input) {
    if (action === 'preset-save') {
      const title = titleOf(input), config = normalized(input, player);
      return retryable(player, input.request, action, { title, ...config }, (id) => {
        const preset = getPreset.get(id, player);
        if (!preset) throw problem(409, 'Этот набор правил уже удалён.');
        return { id, title: preset.title, ...JSON.parse(preset.config) };
      }, () => {
        const id = randomUUID();
        db.prepare('INSERT INTO lobby_presets VALUES(?,?,?,?,?)').run(id, player, title, JSON.stringify(config), clock());
        return { id, title, ...config };
      });
    }
    if (action === 'preset-delete') {
      db.prepare('DELETE FROM lobby_presets WHERE id=? AND player=?').run(String(input.id), player);
      return { ok: true };
    }
    if (action === 'create') {
      const title = titleOf(input);
      const configured = input.configured === true || input.configured === 'true' || input.rules !== undefined ||
        Boolean(input.preset) || Object.keys(lobbyOptions).some((key) => key !== 'hours' && input[key] !== undefined);
      const config = configured ? normalized(input, player) : null;
      const hours = config?.hours ?? input.hours;
      if (![1, 2, 3].includes(hours)) throw problem(400, 'Выберите длительность от 1 до 3 часов.');
      return retryable(player, input.request, action, { title, hours, config }, (id) =>
        describeRoom(ownedRoom(id, player), player), () => {
        const id = randomUUID();
        db.prepare('INSERT INTO matches VALUES(?,?,?,?,?,?,NULL,?)').run(
          id, randomBytes(16).toString('hex'), player, title, hours, clock(), randomInt(10000000),
        );
        if (config) saveOptions.run(id, config.visibility, JSON.stringify(config.rules));
        db.prepare('INSERT INTO match_members VALUES(?,?)').run(id, player);
        return describeRoom(getRoom.get(id), player);
      });
    }
    if (action === 'join') {
      const invite = typeof input.invite === 'string' ? input.invite.trim().toLowerCase() : '';
      const room = invite ? byCode.get(invite) : getRoom.get(String(input.id));
      const config = room && settings(room.id);
      if (!room || (!invite && !belongs.get(room.id, player) && config?.visibility !== 'public'))
        throw problem(404, 'Приглашение не найдено.');
      if (!belongs.get(room.id, player)) {
        if (room.started != null) throw problem(409, 'Матч уже начался.');
        if (members(room.id).length >= (config?.rules.players ?? legacyCapacity))
          throw problem(409, 'Все места в лобби заняты.');
        db.prepare('INSERT INTO match_members VALUES(?,?)').run(room.id, player);
      }
      return describeRoom(room, player);
    }
    if (!['leave', 'ready', 'update', 'start'].includes(action)) throw problem(404, 'Действие лобби не найдено.');
    const room = ownedRoom(String(input.id), player);
    if (action === 'leave') {
      if (room.started != null) throw problem(409, 'Состав начавшегося матча уже закреплён.');
      db.prepare('DELETE FROM match_ready WHERE match=? AND player=?').run(room.id, player);
      db.prepare('DELETE FROM match_members WHERE match=? AND player=?').run(room.id, player);
      if (room.host === player) {
        const [nextHost] = members(room.id);
        if (nextHost) db.prepare('UPDATE matches SET host=? WHERE id=?').run(nextHost.player, room.id);
        else removeRoom(room.id);
      }
      return { ok: true };
    }
    const config = settings(room.id);
    if (action === 'ready') {
      if (!config || room.started != null) throw problem(409, 'Готовность доступна до начала настроенного матча.');
      if (input.ready === true || input.ready === 'true') db.prepare('INSERT OR IGNORE INTO match_ready VALUES(?,?)').run(room.id, player);
      else if (input.ready === false || input.ready === 'false') db.prepare('DELETE FROM match_ready WHERE match=? AND player=?').run(room.id, player);
      else throw problem(400, 'Укажите состояние готовности.');
      return describeRoom(room, player);
    }
    if (room.host !== player) throw problem(403, 'Управлять настройками и запуском может хозяин лобби.');
    if (action === 'update') {
      if (!config || room.started != null) throw problem(409, 'Правила матча уже закреплены.');
      const title = titleOf({ title: input.title ?? room.title });
      const changed = normalized(input.preset ? input : {
        ...config.rules, hours: room.hours, visibility: config.visibility, ...input,
      }, player);
      if (members(room.id).length > changed.rules.players) throw problem(409, 'В лобби больше участников, чем мест в новых настройках.');
      if (title !== room.title || changed.hours !== room.hours ||
          JSON.stringify({ visibility: changed.visibility, rules: changed.rules }) !== JSON.stringify(config)) {
        db.prepare('UPDATE matches SET title=?,hours=? WHERE id=?').run(title, changed.hours, room.id);
        saveOptions.run(room.id, changed.visibility, JSON.stringify(changed.rules));
        db.prepare('DELETE FROM match_ready WHERE match=?').run(room.id);
      }
      return describeRoom(getRoom.get(room.id), player);
    }
    if (room.started == null) {
      const people = members(room.id);
      if (people.length < 2) throw problem(409, 'Пригласите хотя бы одного друга.');
      if (config && people.some((member) => !member.ready)) throw problem(409, 'Дождитесь готовности всех участников.');
      releases?.pinWorld(room.id, 1, player);
      db.prepare('UPDATE matches SET started=? WHERE id=?').run(clock(), room.id);
    }
    return describeRoom(getRoom.get(room.id), player);
  }

  return { getRoom: (id) => getRoom.get(id), members, settings, ownedRoom, describeRoom, directoryRooms, roomDirectory,
    roomDetails, lobbyPresets, lobby, removeRoom, kingdomRoom, kingdomRooms };
}
