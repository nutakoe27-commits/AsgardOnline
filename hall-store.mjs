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
    CREATE INDEX IF NOT EXISTS player_matches ON match_members(player,match);`);
  releases?.retainExistingMatches();
  const rewards = supplies(db, clock);
  const limiters = new Map();
  let hashes = 0;
  function account(player) {
    return player && db.prepare('SELECT name FROM accounts WHERE player=?').get(player);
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
  const swift = service('swift', 'Биврёст', 10, swiftEpoch, 6241);
  const publicWorlds = new Map([
    ['classic', classic],
    ['swift', swift],
  ]);
  function openPublicWorld(row) {
    return service(row.id, row.title, row.speed, row.started, row.seed, {
      initialRules: JSON.parse(row.rules),
      rulesBuild: row.rules_build,
    });
  }
  for (const row of db.prepare('SELECT * FROM managed_worlds ORDER BY started,id').all())
    publicWorlds.set(row.id, openPublicWorld(row));

  function createWorld({ title, speed, rules, rulesBuild }, recordLaunch) {
    const nameKey = title.toLocaleLowerCase('ru');
    const id = 'league-' + randomUUID(),
      seed = randomInt(10000000),
      started = clock();
    db.exec('BEGIN IMMEDIATE');
    let game;
    try {
      if (
        ['мидгард', 'биврёст'].includes(nameKey) ||
        db.prepare('SELECT 1 FROM managed_worlds WHERE name_key=?').get(nameKey)
      )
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
          .prepare('SELECT standings FROM realm_results WHERE scope=? AND season=1')
          .get(room.id);
        const standings = archived
          ? JSON.parse(archived.standings)
          : realm(room.id, player).ranking(1, 1).rows;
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
