import { worldTitle } from './crm/world.mjs';
import { leagueArchive } from './crm/league-archive.mjs';
import { randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { seasonService } from './league-store.mjs';
import { supplies } from './supplies.mjs';
import { HOUR } from './public/league-map.mjs';

const derive = promisify(scrypt);
const maxPlayers = 6;
export function problem(status, message) {
  return Object.assign(new Error(message), { status });
}
export function hallStore(db, classic, clock = Date.now, releases = null) {
  db.exec(`CREATE TABLE IF NOT EXISTS accounts (player TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL, salt TEXT NOT NULL, proof TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS realm_origin (id TEXT PRIMARY KEY, epoch INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, invite TEXT NOT NULL UNIQUE, host TEXT NOT NULL, title TEXT NOT NULL, hours INTEGER NOT NULL, created INTEGER NOT NULL, started INTEGER, seed INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS match_members (match TEXT NOT NULL, player TEXT NOT NULL, PRIMARY KEY(match,player));
    CREATE TABLE IF NOT EXISTS managed_worlds (id TEXT PRIMARY KEY, title TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, speed INTEGER NOT NULL, started INTEGER NOT NULL, seed INTEGER NOT NULL, rules TEXT NOT NULL, rules_build TEXT);
    CREATE TABLE IF NOT EXISTS retired_worlds (world TEXT PRIMARY KEY,title TEXT NOT NULL,public INTEGER NOT NULL,speed REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS account_registration(player TEXT PRIMARY KEY, registered INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS player_matches ON match_members(player,match);`);
  releases?.retainExistingMatches();
  const accountName = db.prepare('SELECT name FROM accounts WHERE player=?');
  const rewards = supplies(db, clock);
  const limiters = new Map();
  let hashes = 0;
  function account(player) {
    return player && accountName.get(player);
  }
  async function credentials(action, input) {
    const name = typeof input.name === 'string' ? input.name.normalize('NFKC').trim() : '';
    const login = name.toLowerCase(),
      password = input.password;
    if (
      !/^[\p{L}\p{N}_.-]{3,32}$/u.test(login) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    )
      throw problem(
        400,
        'Имя должно содержать 3–32 буквы, цифры или знака . _ -, пароль — от 8 до 128 символов.'
      );
    // Budget password hashing on the shared VPS. Do not trust client-supplied forwarding headers.
    const now = clock();
    for (const [k, v] of limiters) if (now >= v.until) limiters.delete(k);
    const budget = limiters.get(login) || { count: 0, until: now + 60000 };
    if (budget.count >= 10 || hashes >= 3)
      throw problem(429, 'Слишком много попыток. Попробуйте через минуту.');
    budget.count++;
    limiters.set(login, budget);
    const known = db.prepare('SELECT * FROM accounts WHERE login=?').get(login);
    const salt = action === 'login' && known ? known.salt : randomBytes(16).toString('hex');
    hashes++;
    let proof;
    try {
      proof = await derive(password, salt, 64);
    } finally {
      hashes--;
    }
    if (action === 'login') {
      if (!known || !timingSafeEqual(proof, Buffer.from(known.proof, 'hex')))
        throw problem(401, 'Проверьте имя и пароль.');
      return { player: known.player, name: known.name };
    }
    if (db.prepare('SELECT 1 FROM accounts WHERE login=?').get(login))
      throw problem(409, 'Это имя уже занято.');
    return { name, login, salt, proof: proof.toString('hex') };
  }
  function register(player, identity) {
    if (account(player)) throw problem(409, 'Этот дом уже привязан к аккаунту.');
    const { login, name, salt, proof } = identity;
    db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?)').run(player, login, name, salt, proof);
    db.prepare('INSERT INTO account_registration VALUES(?,?)').run(player,clock());
    db.prepare('DELETE FROM sessions WHERE player=?').run(player);
    db.prepare('DELETE FROM league_recovery WHERE player=?').run(player);
  }
  const epoch = clock();
  db.prepare('INSERT OR IGNORE INTO realm_origin VALUES(?,?)').run('swift', epoch);
  const swiftEpoch = db.prepare('SELECT epoch FROM realm_origin WHERE id=?').get('swift').epoch;
  function service(id, title, speed, start, seed, config = {}) {
    return seasonService(db, () => start + (clock() - start) * speed, new Date(start).toISOString(), {
      scope: id,
      engineFor: releases?.engine,
      realClock: clock,
      title,
      speed,
      seed,
      ...config
    });
  }
  const retired = id => db.prepare('SELECT 1 FROM retired_worlds WHERE world=?').get(id);
  const publicWorlds = new Map();
  if (!retired('classic')) publicWorlds.set('classic', typeof classic === 'function' ? classic() : classic);
  if (!retired('swift')) publicWorlds.set('swift', service('swift', 'Биврёст', 10, swiftEpoch, 6241));
  const archive = leagueArchive(db);
  function openPublicWorld(row) {
    return service(row.id, row.title, row.speed, row.started, row.seed, {
      initialRules: JSON.parse(row.rules),
      rulesBuild: row.rules_build,
    });
  }
  for (const row of db.prepare('SELECT * FROM managed_worlds ORDER BY started,id').all())
    publicWorlds.set(row.id, openPublicWorld(row));

  const titleTaken = (key,except) => Array.from(publicWorlds).some(([id,game]) =>
    id!==except && game.title().toLocaleLowerCase('ru')===key);
  function createWorld({ title, speed, rules, rulesBuild }, recordLaunch) {
    const nameKey = title.toLocaleLowerCase('ru');
    const id = 'league-' + randomUUID(),
      seed = randomInt(10000000),
      started = clock();
    db.exec('BEGIN IMMEDIATE');
    let game;
    try {
      if (titleTaken(nameKey))
        throw problem(409, 'Сервер с таким названием уже существует.');
      if (rulesBuild && !releases?.names(rulesBuild))
        throw problem(400, 'Сборка правил отсутствует в библиотеке.');
      const row = {
        id,
        title,
        speed,
        started,
        seed,
        rules: JSON.stringify(rules),
        rules_build: rulesBuild ?? null,
      };
      db.prepare(
        'INSERT INTO managed_worlds(id,title,name_key,speed,started,seed,rules,rules_build) VALUES(?,?,?,?,?,?,?,?)',
      ).run(id, title, nameKey, speed, started, seed, row.rules, row.rules_build);
      game = openPublicWorld(row);
      recordLaunch(id, started);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    publicWorlds.set(id, game);
    return id;
  }
  const acrossPublic = (fn) => Object.fromEntries(Array.from(publicWorlds, ([id, game]) => [id, fn(game)]));
  const privateWorlds = new Map();
  const members = db.prepare(
    'SELECT m.player, a.name FROM match_members m JOIN accounts a ON a.player=m.player WHERE m.match=? ORDER BY m.rowid'
  );
  const lookup = db.prepare('SELECT * FROM matches WHERE id=?');
  const belongs = db.prepare('SELECT 1 FROM match_members WHERE match=? AND player=?');
  function ownedRoom(id, player) {
    const room = lookup.get(id);
    if (!room || !belongs.get(id, player)) throw problem(404, 'Матч не найден среди ваших игр.');
    return room;
  }
  function realm(id, player) {
    if (publicWorlds.has(id)) return publicWorlds.get(id);
    return roomRealm(ownedRoom(id, player));
  }
  function roomRealm(room) {
    const id = room.id;
    if (room.started == null) throw problem(409, 'Хозяин ещё не начал матч.');
    let game = privateWorlds.get(id);
    if (!game) {
      if (privateWorlds.size >= 12) {
        const first = privateWorlds.keys().next().value;
        privateWorlds.get(first).checkpoint();
        privateWorlds.delete(first);
      }
      game = service(id, room.title, 720 / room.hours, room.started, room.seed, { roster: members.all(id) });
    }
    privateWorlds.delete(id);
    privateWorlds.set(id, game);
    return game;
  }
  function describeRoom(room, player) {
    const end = room.started == null ? null : room.started + room.hours * HOUR;
    return {
      id: room.id,
      title: room.title,
      hours: room.hours,
      host: player === room.host,
      limit: maxPlayers,
      state: end == null ? 'waiting' : clock() < end ? 'playing' : 'finished',
      end,
      invite: end == null ? room.invite : undefined,
      members: members
        .all(room.id)
        .map((m) => ({ name: m.name, host: m.player === room.host, me: m.player === player }))
    };
  }
  function directory(player) {
    const rooms = player
      ? db
          .prepare(
            'SELECT r.* FROM matches r JOIN match_members m ON m.match=r.id WHERE m.player=? ORDER BY r.created DESC, r.rowid DESC'
          )
          .all(player)
      : [];
    const worlds = Array.from(publicWorlds, ([id, game]) => {
      const { season, house } = game.summary(player);
      return {
        id,
        title: season.title,
        speed: season.speed,
        start: season.realStart,
        end: season.realEnd,
        count: season.count,
        limit: season.limit,
        house,
        landingPlans:season.landingPlans,
        number: season.number,
        rules: season.management
      };
    });
    return {
      now: clock(),
      account: account(player) || null,
      worlds,
      rooms: rooms.map((r) => describeRoom(r, player))
    };
  }
  function lobby(action, player, input) {
    if (action === 'create') {
      const title = typeof input.title === 'string' ? input.title.trim() : '';
      if (!title || title.length > 48 || ![1, 2, 3].includes(input.hours))
        throw problem(400, 'Укажите название до 48 символов и длительность от 1 до 3 часов.');
      const id = randomUUID();
      db.prepare('INSERT INTO matches VALUES(?,?,?,?,?,?,NULL,?)').run(
        id,
        randomBytes(16).toString('hex'),
        player,
        title,
        input.hours,
        clock(),
        randomInt(10000000)
      );
      db.prepare('INSERT INTO match_members VALUES(?,?)').run(id, player);
      return describeRoom(lookup.get(id), player);
    }
    if (action === 'join') {
      const room = db.prepare('SELECT * FROM matches WHERE invite=?').get(String(input.invite));
      if (!room) throw problem(404, 'Приглашение не найдено.');
      if (!belongs.get(room.id, player)) {
        if (room.started != null) throw problem(409, 'Матч уже начался.');
        if (members.all(room.id).length >= maxPlayers) throw problem(409, 'Все места в лобби заняты.');
        db.prepare('INSERT INTO match_members VALUES(?,?)').run(room.id, player);
      }
      return describeRoom(room, player);
    }
    const room = ownedRoom(String(input.id), player);
    if (action === 'leave') {
      if (room.started != null) throw problem(409, 'Состав начавшегося матча уже закреплён.');
      db.prepare('DELETE FROM match_members WHERE match=? AND player=?').run(room.id, player);
      if (room.host === player) {
        const nextHost = members.get(room.id);
        if (nextHost) db.prepare('UPDATE matches SET host=? WHERE id=?').run(nextHost.player, room.id);
        else db.prepare('DELETE FROM matches WHERE id=?').run(room.id);
      }
      return { ok: true };
    }
    if (room.host !== player) throw problem(403, 'Начать матч может хозяин лобби.');
    if (members.all(room.id).length < 2) throw problem(409, 'Пригласите хотя бы одного друга.');
    if (room.started == null) {
      releases?.pinWorld(room.id, 1, player);
      db.prepare('UPDATE matches SET started=? WHERE id=?').run(clock(), room.id);
    }
    return describeRoom(lookup.get(room.id), player);
  }
  return {
    archive,
    users(q = '', page = 0) {
      const query = q.normalize('NFKC').trim().toLowerCase().slice(0, 80);
      const rows = db
        .prepare(
          `SELECT a.player,a.name,a.login,r.registered FROM accounts a LEFT JOIN account_registration r USING(player)
          WHERE instr(a.login,?) OR instr(a.player,?) OR ?='' ORDER BY a.login LIMIT 26 OFFSET ?`
        )
        .all(query, query, query, page * 25);
      return { rows: rows.slice(0, 25), page, more: rows.length > 25 };
    },
    userProfile(player) {
      const user = db
        .prepare(
          'SELECT a.player,a.login,a.name,r.registered FROM accounts a LEFT JOIN account_registration r USING(player) WHERE player=?'
        )
        .get(player);
      if (!user) throw problem(404, 'Игрок не найден.');
      return {
        user,
        profile: this.profile(player),
        names: acrossPublic((game) => game.summary(null).season.title)
      };
    },
    lifecycle({ world, season, type, speed, before, value }, record) {
      const room = lookup.get(world);
      const game = publicWorlds.get(world) || (room?.started != null && roomRealm(room));
      if (!game && !room) throw problem(404, 'Игра не найдена.');
      const state = game ? game.summary(null).season : null;
      if ((state?.number ?? 0) !== season) throw problem(409, 'Сезон сменился. Обновите страницу.');
      const title = state?.title ?? room.title;
      if (type==='rename') {
        const next=worldTitle(value), key=next.toLocaleLowerCase('ru');
        if (before!==title) throw problem(409,'Название уже изменилось.');
        if (!room && titleTaken(key,world)) throw problem(409,'Это название занято.');
        db.exec('SAVEPOINT rename_world');
        try {
          db.prepare('INSERT OR REPLACE INTO world_names VALUES(?,?)').run(world,next);
          if (room) db.prepare('UPDATE matches SET title=? WHERE id=?').run(next,world);
          else db.prepare('UPDATE managed_worlds SET title=?,name_key=? WHERE id=?').run(next,key,world);
          record(title);
          db.exec('RELEASE rename_world');
        } catch (e) { db.exec('ROLLBACK TO rename_world; RELEASE rename_world'); throw e; }
        return;
      }
      if (type === 'removeWorld') {
        db.exec('SAVEPOINT retire_world');
        try {
          if (game) game.seal();
          const originalSpeed =
            db.prepare('SELECT speed FROM managed_worlds WHERE id=?').get(world)?.speed ??
            (world === 'swift' ? 10 : 1);
          db.prepare('INSERT INTO retired_worlds VALUES(?,?,?,?)').run(
            world,
            title,
            Number(publicWorlds.has(world)),
            originalSpeed
          );
          for (const table of ['orders', 'checkpoint']) {
            if (world === 'classic') db.exec('DELETE FROM league_' + table);
            else db.prepare('DELETE FROM realm_' + table + ' WHERE scope=?').run(world);
          }
          db.prepare('DELETE FROM world_runtime WHERE world=?').run(world);
          if (room) {
            db.prepare('DELETE FROM realm_results WHERE scope=?').run(world);
            db.prepare('DELETE FROM realm_clock WHERE scope=?').run(world);
            db.prepare('DELETE FROM season_dates WHERE world=?').run(world);
          }
          db.prepare('DELETE FROM managed_worlds WHERE id=?').run(world);
          db.prepare('DELETE FROM match_members WHERE match=?').run(world);
          db.prepare('DELETE FROM matches WHERE id=?').run(world);
          record(title);
          db.exec('RELEASE retire_world');
        } catch (e) {
          db.exec('ROLLBACK TO retire_world; RELEASE retire_world');
          throw e;
        }
        publicWorlds.delete(world);
        privateWorlds.delete(world);
        return;
      }
      if (!game || !['restart', 'speed'].includes(type)) throw problem(400, 'Выберите запущенную игру.');
      if (
        type === 'speed' &&
        (!Number.isSafeInteger(speed) || speed < 1 || speed > 720 || before !== state.speed)
      )
        throw problem(409, 'Проверьте текущую скорость и укажите целое значение от 1 до 720.');
      game.reconfigure(
        type,
        type === 'speed' ? speed : null,
        (round, opened, end) => {
          if (room)
            db.prepare('UPDATE matches SET started=?,hours=? WHERE id=?').run(
              Math.round(opened),
              (end - opened) / HOUR,
              world
            );
          record(title);
        },
        (next) => {
          if (room) releases?.pinWorld(world, next, room.host);
        }
      );
    },
    createWorld,
    isPublic: id => publicWorlds.has(id),
    crmRealm(id) {
      if (publicWorlds.has(id)) return publicWorlds.get(id);
      const room = lookup.get(id);
      if (!room) throw problem(404, 'Мир не найден.');
      return roomRealm(room);
    },
    leaders(id) {
      const game = publicWorlds.get(id);
      if (!game) throw problem(400, 'Неизвестная лига.');
      const w = game.tick();
      const names = new Map(Object.entries(w.members).map(([player, seat]) => [seat, player]));
      return {
        season: w.number,
        count: w.houses.length,
        rows: game.standings()
          .slice(0, 10)
          .map((row) => ({
            rank: row.rank,
            house: row.name,
            total: row.total,
            name: account(names.get(row.seat))?.name || row.name
          }))
      };
    },
    visit: rewards.visit,
    supplyDesk(player) {
      return {
        worlds: acrossPublic(game => game.supplySummary(player)),
        supplies: rewards.status(player)
      };
    },
    profile(player) {
      const matches = db
        .prepare(
          `SELECT count(*) total,
        count(CASE WHEN r.started IS NOT NULL AND r.started+r.hours*3600000<=? THEN 1 END) finished
        FROM matches r JOIN match_members m ON m.match=r.id WHERE m.player=?`
        )
        .get(clock(), player);
      // Private seats follow the stable lobby membership order, independent of display names.
      const recent = db
        .prepare(
          `SELECT r.id,r.title,r.hours,r.started,m.rowid AS joined FROM matches r
        JOIN match_members m ON m.match=r.id WHERE m.player=? AND r.started+r.hours*3600000<=?
        ORDER BY r.started+r.hours*3600000 DESC LIMIT 10`
        )
        .all(player, clock());
      matches.results = recent.map((room) => {
        const archived = db
          .prepare("SELECT standings FROM realm_results WHERE scope=? AND season=coalesce((SELECT round FROM world_runtime WHERE world=?),1)")
          .get(room.id,room.id);
        const standings = archived ? JSON.parse(archived.standings) : realm(room.id, player).ranking(null, 1).rows;
        const seat = db
          .prepare('SELECT count(*) n FROM match_members WHERE match=? AND rowid<=?')
          .get(room.id, room.joined).n;
        const row = standings.find((r) => r.seat === seat);
        return { title: room.title, hours: room.hours, rank: row?.rank, total: row?.total };
      });
      return {
        worlds: acrossPublic(game => game.profile(player)),
        history: acrossPublic(game => game.historyFor(player)),
        matches,
        supplies: rewards.status(player),
        seasonalTotals: rewards.career(player)
      };
    },
    credentials,
    account,
    register,
    directory,
    lobby,
    realm,
    maintain() {
      for (const game of publicWorlds.values()) game.maintain();
    },
    checkpoint() {
      for (const game of publicWorlds.values()) game.checkpoint();
      for (const g of privateWorlds.values()) g.checkpoint();
    }
  };
}
