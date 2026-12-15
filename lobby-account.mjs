import { createHash, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { problem } from './hall-store.mjs';

const metrics = new Set(['glory', 'war', 'sea', 'trade', 'build', 'faith', 'diplomacy']);
const achievements = [
  ['first-season', 'Завершить сезон', 'completed', 1],
  ['first-village', 'Основать новое поселение', 'settlementsFounded', 1],
  ['merchant', 'Выполнить торговый договор', 'tradeContracts', 1],
  ['voyager', 'Завершить морскую экспедицию', 'expeditions', 1],
  ['commander', 'Победить в сражении', 'battles', 1],
  ['favoured', 'Совершить мифологический подвиг', 'honours', 1],
];
const lobbyCosmetics = [
  { id: 'raven-crest', category: 'emblems', name: 'Знак Ворона', art: 'crown', tone: '#315e5c', text: 'Бирюзовый герб на профиле и в лобби.' },
  { id: 'northern-banner', category: 'banners', name: 'Северный рубеж', art: 'army', tone: '#76512d', unlock: 'commander', text: 'Охристый акцент на карточках своих дружин.' },
  { id: 'navigator-portrait', category: 'portraits', name: 'Кормчий из Рибе', art: 'ship', tone: '#326271', unlock: 'voyager', text: 'Морская эмблема на портрете профиля.' },
  { id: 'silver-theme', category: 'interface', name: 'Серебряная летопись', art: 'journal', tone: '#395870', unlock: 'merchant', text: 'Холодное серебристое оформление лобби.' },
  { id: 'fjord-settlement', category: 'settlements', name: 'Дом у фьорда', art: 'building', tone: '#6d5731', unlock: 'first-village', text: 'Охристые подписи у собственных поселений.' },
  { id: 'season-seal', category: 'seasonal', name: 'Печать завершённого сезона', art: 'ship', tone: '#456650', unlock: 'first-season', text: 'Памятная печать на профиле.' },
  { id: 'god-rune', category: 'emblems', name: 'Руна святилища', art: 'gods', tone: '#705037', unlock: 'favoured', text: 'Охристый герб на профиле и в лобби.' },
];
const defaults = { locale: 'ru-RU', visibility: 'public', war: true, construction: true, trade: true };
const cosmeticById = new Map(lobbyCosmetics.map((item) => [item.id, item]));
const sourceStats = {
  settlementsFounded: 'settlementsFounded', expeditions: 'expeditions', tradeContracts: 'trades',
  battles: 'victories', honours: 'sacred', fellowship: 'fellowship', sites: 'sites', built: 'buildings', influence: 'influence',
};
const day = 86_400_000;
const derive = promisify(scrypt);

function countStats(sagas, progress) {
  const sources = [...sagas, ...progress];
  const totals = { completed: sagas.length };
  for (const [key, source] of Object.entries(sourceStats)) {
    const values = sources
      .map(({ stats, victories }) => stats?.[source] ?? stats?.[key] ?? (key === 'battles' ? victories : undefined))
      .filter((value) => Number.isFinite(value) && value >= 0);
    if (values.length) totals[key] = values.reduce((sum, value) => sum + value, 0);
  }
  const production = new Map();
  for (const { stats } of sources)
    for (const [kind, amount] of Object.entries(stats?.produced ?? {}))
      if (Number.isFinite(amount)) production.set(kind, (production.get(kind) ?? 0) + amount);
  if (production.size) totals.produced = Object.fromEntries(production);
  return totals;
}

function achievementRows(stats) {
  return achievements.map(([id, label, key, required]) => {
    const count = stats[key] ?? 0;
    return { id, label, count, required, earned: count >= required };
  });
}

function updatePreferences(current, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw problem(400, 'Проверьте параметры.');
  const next = { ...current };
  for (const [key, raw] of Object.entries(input)) {
    const value = typeof defaults[key] === 'boolean' && ['true', 'false'].includes(raw) ? raw === 'true' : raw;
    if (!Object.hasOwn(defaults, key) ||
      (key === 'visibility' && !['public', 'private'].includes(value)) ||
      (key === 'locale' && !['ru-RU', 'en-GB'].includes(value)) ||
      (typeof defaults[key] === 'boolean' && typeof value !== 'boolean'))
      throw problem(400, 'Проверьте параметры аккаунта.');
    next[key] = value;
  }
  return next;
}

const safeKey = (value) => typeof value === 'string' && /^[a-z0-9-]{1,100}$/i.test(value);
function rankingFilters(params, clock) {
  const metric = params.get('metric') || 'glory';
  const world = params.get('world') || null;
  const mode = params.get('mode') || null;
  const raw = params.get('season');
  const season = raw ? Number(raw) : null;
  const period = params.get('period') || 'all';
  const page = Number(params.get('page') || 0);
  if (!metrics.has(metric) || (world && !safeKey(world)) || (mode && !safeKey(mode)) ||
      (raw && (!/^\d+$/.test(raw) || !Number.isSafeInteger(season) || season < 1)) ||
      !['all', '30', '365'].includes(period) || !Number.isSafeInteger(page) || page < 0 || page > 1000)
    throw problem(400, 'Проверьте параметры рейтинга.');
  return { metric, world, mode, season, period, page, since: period === 'all' ? null : clock() - Number(period) * day, until: clock() };
}

export function lobbyAccount(db, { hall, worlds, clock = Date.now }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS lobby_preferences(player TEXT PRIMARY KEY, preferences TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS lobby_cosmetics(player TEXT NOT NULL, item TEXT NOT NULL, awarded INTEGER NOT NULL,
      PRIMARY KEY(player,item));
    CREATE TABLE IF NOT EXISTS lobby_equipped(player TEXT NOT NULL, category TEXT NOT NULL, item TEXT NOT NULL,
      PRIMARY KEY(player,category));
  `);
  const preferences = db.prepare('SELECT preferences FROM lobby_preferences WHERE player=?');
  const stored = db.prepare('SELECT item FROM lobby_cosmetics WHERE player=?');
  const equipped = db.prepare('SELECT category,item FROM lobby_equipped WHERE player=?');
  const nameOf = db.prepare('SELECT name FROM accounts WHERE player=?');
  const credentialsOf = db.prepare('SELECT name,proof FROM accounts WHERE player=?');
  const otherSessions = db.prepare('DELETE FROM sessions WHERE player=? AND token<>?');
  const sessionTotal = db.prepare('SELECT count(*) AS sessions FROM sessions WHERE player=?');
  const accountSettings = (player) => ({ ...defaults, ...JSON.parse(preferences.get(player)?.preferences || '{}') });
  const appearance = (player) => Object.fromEntries(equipped.all(player)
    .map(({ category, item }) => [category, cosmeticById.get(item)]).filter(([, item]) => item));

  function requireAccount(player) {
    if (!player || !nameOf.get(player)) throw problem(401, 'Войдите в игровой аккаунт.');
  }

  function dossiers(player) {
    const midgard = worlds.archive(player);
    const legacy = hall.profile(player);
    const oldSeasons = Object.entries(legacy.history ?? {}).flatMap(([world, rows]) => rows.map((row) => ({
      world, season: row.season, name: row.name, place: row.rank, score: row.total, mode: 'classic',
    })));
    const oldMatches = (legacy.matches?.results ?? []).map((row) => ({
      world: row.id, worldName: row.title, season: 1, started: row.started, finished: row.finished,
      title: row.title, place: row.rank, score: row.total, mode: 'match',
    }));
    const archive = [...midgard, ...oldSeasons, ...oldMatches].sort((a, b) => (b.finished ?? 0) - (a.finished ?? 0));
    const finished = new Set(archive.map(({ world, season }) => world + '/' + season));
    const active = (worlds.progress?.(player) ?? []).filter(({ world, season }) => !finished.has(world + '/' + season));
    return { archive, active, stats: countStats(archive, active), matches: legacy.matches?.total ?? 0 };
  }

  function wardrobe(player, unlocked) {
    const grants = new Set(player ? stored.all(player).map(({ item }) => item) : []);
    const chosen = player ? appearance(player) : {};
    const byId = new Map(unlocked.map((item) => [item.id, item]));
    return lobbyCosmetics.map((item) => {
      const owned = !item.unlock || grants.has(item.id);
      const achievement = byId.get(item.unlock);
      return { ...item, owned, equipped: chosen[item.category]?.id === item.id,
        claimable: !!achievement?.earned && !owned, requirement: achievement?.label ?? achievements.find(([id]) => id === item.unlock)?.[1] };
    });
  }

  function profile(player) {
    requireAccount(player);
    const { archive, active, stats, matches } = dossiers(player);
    const unlocks = achievementRows(stats);
    return { player, name: nameOf.get(player).name, archive, active, stats, matches,
      achievements: unlocks, collection: wardrobe(player, unlocks).filter((item) => item.owned),
      cosmetics: appearance(player), preferences: accountSettings(player) };
  }

  function publicProfile(player, requester, params) {
    if (!safeKey(player) || !nameOf.get(player) || (requester !== player && accountSettings(player).visibility !== 'public'))
      throw problem(404, 'Публичный профиль недоступен.');
    const filter = rankingFilters(params, clock);
    // Standings and equipped items are the only public parts of an account projection.
    const standings = worlds.rankings(filter).filter((row) => row.id === player).slice(0, 20)
      .map(({ world, worldName, mode, season, name, title, metrics }) => ({ world, worldName, mode, season, name, title, metrics }));
    return { player, name: nameOf.get(player).name, cosmetics: appearance(player), standings };
  }

  function rankings(params) {
    const filter = rankingFilters(params, clock);
    const entries = worlds.rankings({ until: filter.until });
    const selection = filter.world || filter.season || filter.mode || filter.since ? worlds.rankings(filter) : entries;
    const decorate = new Map();
    const publicName = (id) => {
      if (!decorate.has(id)) decorate.set(id, id && nameOf.get(id) && accountSettings(id).visibility === 'public' ? id : null);
      return decorate.get(id);
    };
    const ranked = selection
      .filter((row) => Number.isFinite(row.metrics?.[filter.metric]) && row.metrics[filter.metric] > 0)
      .sort((a, b) => b.metrics[filter.metric] - a.metrics[filter.metric] ||
        a.name.localeCompare(b.name, 'ru') || a.world.localeCompare(b.world) || b.season - a.season);
    let place = 0, lastScore;
    const rows = ranked.map((row, index) => {
      const score = row.metrics[filter.metric];
      if (score !== lastScore) place = index + 1;
      lastScore = score;
      const { world, worldName, mode, season, name, title } = row;
      return { world, worldName, mode, season, name, title, score, place, profile: publicName(row.id) };
    }).slice(filter.page * 25, filter.page * 25 + 25);
    return { rows, filter, more: ranked.length > (filter.page + 1) * 25,
      worlds: [...new Map(entries.map(({ world, worldName }) => [world, worldName ?? world])).entries()],
      modes: [...new Set(entries.map(({ mode }) => mode).filter(Boolean))],
      seasons: [...new Set(entries.filter((row) => !filter.world || row.world === filter.world).map(({ season }) => season))].sort((a,b) => b-a),
    };
  }

  function read(kind, player, params = new URLSearchParams()) {
    if (kind === 'rankings') return rankings(params);
    if (kind === 'public') return publicProfile(params.get('id'), player, params);
    requireAccount(player);
    if (kind === 'profile') return profile(player);
    if (kind === 'settings') return { ...accountSettings(player), cosmetics: appearance(player) };
    if (kind === 'security') return sessionTotal.get(player);
    if (kind === 'cosmetics') return wardrobe(player, achievementRows(dossiers(player).stats));
    throw problem(404, 'Раздел не найден.');
  }

  async function changePassword(player, input, session) {
    const { name, proof } = credentialsOf.get(player);
    if (typeof input.next !== 'string' || input.next.length < 8 || input.next.length > 128)
      throw problem(400, 'Новый пароль должен содержать от 8 до 128 символов.');
    await hall.credentials('login', { name, password: input.previous });
    const salt = randomBytes(16).toString('hex');
    const next = await derive(input.next, salt, 64);
    db.exec('SAVEPOINT lobby_password');
    try {
      if (!db.prepare('UPDATE accounts SET salt=?,proof=? WHERE player=? AND proof=?')
        .run(salt, next.toString('hex'), player, proof).changes)
        throw problem(409, 'Пароль уже изменился. Повторите вход.');
      otherSessions.run(player, session);
      db.exec('RELEASE lobby_password');
    } catch (error) {
      db.exec('ROLLBACK TO lobby_password; RELEASE lobby_password');
      throw error;
    }
    return sessionTotal.get(player);
  }

  function write(kind, player, input, session) {
    requireAccount(player);
    if (kind === 'security') {
      if (!session) throw problem(401, 'Сеанс завершён.');
      if (input?.action === 'password') return changePassword(player, input, session);
      if (input?.action !== 'revoke') throw problem(400, 'Выберите действие.');
      otherSessions.run(player, session);
      return sessionTotal.get(player);
    }
    if (kind === 'settings') {
      const next = updatePreferences(accountSettings(player), input);
      db.prepare(`INSERT INTO lobby_preferences VALUES(?,?) ON CONFLICT(player)
        DO UPDATE SET preferences=excluded.preferences`).run(player, JSON.stringify(next));
      return next;
    }
    if (kind !== 'cosmetics') throw problem(405, 'Действие недоступно.');
    const item = cosmeticById.get(input?.item);
    if (!item || !['claim', 'equip', 'remove'].includes(input?.action)) throw problem(400, 'Неизвестный предмет или действие.');
    const unlocked = input.action === 'claim' ? achievementRows(dossiers(player).stats) : [];
    if (input.action === 'claim') {
      if (item.unlock && !unlocked.some((entry) => entry.id === item.unlock && entry.earned))
        throw problem(409, 'Сначала выполните условие получения.');
      db.prepare('INSERT OR IGNORE INTO lobby_cosmetics VALUES(?,?,?)').run(player, item.id, clock());
    } else if (input.action === 'equip') {
      if (item.unlock && !stored.all(player).some((entry) => entry.item === item.id))
        throw problem(409, 'Сначала получите это оформление.');
      db.prepare(`INSERT INTO lobby_equipped VALUES(?,?,?) ON CONFLICT(player,category)
        DO UPDATE SET item=excluded.item`).run(player, item.category, item.id);
    } else {
      db.prepare('DELETE FROM lobby_equipped WHERE player=? AND category=? AND item=?').run(player, item.category, item.id);
    }
    return { cosmetics: appearance(player) };
  }

  return { read, write, appearance };
}

// An opaque local training save, never a world snapshot accepted by the MMO
// engine. Missing rows predate the introduction of the course. Only a fresh
// registration explicitly opts into the first-visit experience.
export function landingCheckpoints(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS landing_courses (
    player TEXT PRIMARY KEY, legacy INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
    request TEXT, status TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 1,
    done TEXT NOT NULL DEFAULT '[]', state TEXT
  )`);
  const create = db.prepare('INSERT OR IGNORE INTO landing_courses(player,legacy,status) VALUES(?,?,?)');
  const summary = db.prepare('SELECT legacy,revision,request,status,step,done FROM landing_courses WHERE player=?');
  const full = db.prepare('SELECT legacy,revision,request,status,step,done,state FROM landing_courses WHERE player=?');
  const update = db.prepare(`UPDATE landing_courses SET revision=revision+1,request=?,status=?,step=?,done=?,
    state=CASE WHEN ? THEN ? ELSE state END WHERE player=? AND revision=?`);
  const isStep = (value) => Number.isInteger(value) && value >= 1 && value <= 7;
  const owner = (player) => createHash('sha256').update('landing:' + player).digest('hex');
  function register(player, legacy) {
    create.run(player, Number(legacy), legacy ? 'skipped' : 'not_started');
  }
  function read(player, withWorld = false) {
    if (!player) return null;
    const row = (withWorld ? full : summary).get(player);
    return { owner: owner(player), legacy: !row || Boolean(row.legacy), revision: row?.revision ?? 0,
      request: row?.request ?? null, status: row?.status ?? 'skipped', step: row?.step ?? 1,
      done: row ? JSON.parse(row.done) : [], ...(withWorld && { world: row?.state ? JSON.parse(row.state) : null }) };
  }
  function write(player, { owner: account, revision, request, status, step, done, world }) {
    if (!player || account !== owner(player)) throw problem(409, 'Аккаунт изменился. Обновите страницу.');
    if (!Number.isSafeInteger(revision) || revision < 0 || typeof request !== 'string' || !/^[a-f0-9-]{36}$/.test(request) ||
        !['not_started', 'in_progress', 'completed', 'skipped'].includes(status) || !isStep(step) ||
        !Array.isArray(done) || done.length > 7 || !done.every(isStep) || new Set(done).size !== done.length)
      throw problem(400, 'Некорректный этап обучения.');
    if (world != null && (world.version !== 1 || world.houses?.raven?.id !== 'raven' ||
        world.cities?.[world.houses.raven.capital]?.house !== 'raven' || !world.companies))
      throw problem(400, 'Ожидается учебная партия Мидгарда.');
    const row = summary.get(player);
    if (row?.request === request) return { revision: row.revision };
    if (!row) register(player, true);
    // Compare and swap, including after a cancelled request or a stale tab.
    // A summary-only update in the lobby keeps the full training state.
    if (!update.run(request, status, step, JSON.stringify(done), Number(world !== undefined),
      world == null ? null : JSON.stringify(world), player, revision).changes)
      throw problem(409, 'Сохранение изменилось на другом устройстве. Обновите страницу.');
    return { revision: revision + 1 };
  }
  return { register, read, write };
}
