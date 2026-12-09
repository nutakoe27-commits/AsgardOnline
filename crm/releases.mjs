import { displayReleaseName } from './release-names.mjs';
import { createHash } from 'node:crypto';
import { fail } from './access.mjs';
import { buildEngine, stageBuild } from './release-builds.mjs';

export function releaseStore(db, root, source, label) {
  db.exec(`CREATE TABLE IF NOT EXISTS release_builds(id TEXT PRIMARY KEY,label TEXT NOT NULL,created INTEGER NOT NULL,files TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS release_history(rev INTEGER PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,request TEXT NOT NULL,change TEXT NOT NULL,policy TEXT NOT NULL,UNIQUE(actor,request));
    CREATE TABLE IF NOT EXISTS release_worlds(world TEXT NOT NULL,season INTEGER NOT NULL,build TEXT NOT NULL,PRIMARY KEY(world,season))`);
  const first = stageBuild(db, root, source, label);
  const initial = { stable: first, rollout: null, pins: {} };
  db.prepare('INSERT OR IGNORE INTO release_history VALUES(1,?,?,?,?,?)').run(
    Date.now(),
    'system',
    'install',
    JSON.stringify({ action: 'install', reason: 'Установка системы версий' }),
    JSON.stringify(initial),
  );
  const latest = db.prepare('SELECT rev,policy FROM release_history ORDER BY rev DESC LIMIT 1');
  const revision = db.prepare('SELECT max(rev) AS n FROM release_history');
  const snapshot = db.prepare('SELECT policy FROM release_history WHERE rev=?');
  const getBuild = db.prepare('SELECT files FROM release_builds WHERE id=?');
  const files = new Map();
  let current;
  function active() {
    const rev = revision.get().n;
    if (current?.rev !== rev) current = { rev, ...JSON.parse(snapshot.get(rev).policy) };
    return current;
  }
  function forPlayer(player, policy = active()) {
    if (player && Object.hasOwn(policy.pins, player)) return { id: policy.pins[player], via: 'pin' };
    if (player && policy.rollout) {
      const bucket =
        (createHash('sha256')
          .update('asgard-release:' + player)
          .digest()
          .readUInt32BE(0) /
          0x100000000) *
        100;
      if (bucket < policy.rollout.percent) return { id: policy.rollout.build, via: 'rollout' };
    }
    return { id: policy.stable, via: 'stable' };
  }
  function names(id) {
    if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) return null;
    if (!files.has(id)) {
      const row = getBuild.get(id);
      if (!row) return null;
      files.set(id, new Set(JSON.parse(row.files)));
    }
    return files.get(id);
  }
  function pinWorld(world, season, host, fixedBuild) {
    const held = db.prepare('SELECT build FROM release_worlds WHERE world=? AND season=?').get(world, season);
    if (held) return held.build;
    const id = fixedBuild ?? forPlayer(host).id;
    db.prepare('INSERT INTO release_worlds VALUES(?,?,?)').run(world, season, id);
    return id;
  }
  function change(actor, input) {
    const { action, revision, request } = input;
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (
      !Number.isSafeInteger(revision) ||
      typeof request !== 'string' ||
      !/^[a-z0-9-]{12,64}$/i.test(request) ||
      reason.length < 3 ||
      reason.length > 240
    )
      throw fail(400, 'Укажите причину и обновите данные раздела.');
    const edit = { action, revision, reason };
    if (['pin', 'rollout', 'publish'].includes(action)) {
      if (!names(input.build)) throw fail(400, 'Выберите установленную сборку.');
      edit.build = input.build;
    }
    if (action === 'pin' || action === 'unpin') {
      if (
        !Array.isArray(input.players) ||
        !input.players.length ||
        input.players.length > 100 ||
        input.players.some(
          (p) => typeof p !== 'string' || !db.prepare('SELECT 1 FROM accounts WHERE player=?').get(p),
        )
      )
        throw fail(400, 'Выберите от 1 до 100 существующих аккаунтов.');
      edit.players = [...new Set(input.players)].sort();
    }
    if (action === 'rollout') {
      if (!Number.isInteger(input.percent) || input.percent < 1 || input.percent > 99)
        throw fail(400, 'Укажите долю от 1 до 99 процентов.');
      edit.percent = input.percent;
    }
    if (action === 'restore') {
      if (!Number.isSafeInteger(input.target) || input.target < 1 || input.target >= revision)
        throw fail(400, 'Выберите более раннее состояние.');
      edit.target = input.target;
    }
    const encoded = JSON.stringify(edit);
    db.exec('BEGIN IMMEDIATE');
    try {
      const prior = db
        .prepare('SELECT rev,change FROM release_history WHERE actor=? AND request=?')
        .get(actor, request);
      if (prior) {
        if (prior.change !== encoded) throw fail(409, 'Номер операции уже использован.');
        db.exec('COMMIT');
        return { revision: prior.rev };
      }
      const row = latest.get();
      if (row.rev !== revision)
        throw fail(409, 'Раздачу уже изменили. Обновите раздел и проверьте настройки.');
      let policy = JSON.parse(row.policy);
      switch (action) {
        case 'pin':
          for (const p of edit.players) policy.pins[p] = edit.build;
          break;
        case 'unpin':
          for (const p of edit.players) delete policy.pins[p];
          break;
        case 'rollout':
          if (edit.build === policy.stable) throw fail(400, 'Для теста выберите другую сборку.');
          policy.rollout = { build: edit.build, percent: edit.percent };
          break;
        case 'stop':
          policy.rollout = null;
          break;
        case 'publish':
          policy = { stable: edit.build, rollout: null, pins: {} };
          break;
        case 'restore': {
          const past = db.prepare('SELECT policy FROM release_history WHERE rev=?').get(edit.target);
          if (!past) throw fail(404, 'Состояние не найдено.');
          policy = JSON.parse(past.policy);
          break;
        }
        default:
          throw fail(400, 'Неизвестное действие.');
      }
      const saved = JSON.stringify(policy);
      if (saved === row.policy) throw fail(409, 'Такая раздача уже действует.');
      const result = db
        .prepare('INSERT INTO release_history(at,actor,request,change,policy) VALUES(?,?,?,?,?)')
        .run(Date.now(), actor, request, encoded, saved);
      db.exec('COMMIT');
      return { revision: Number(result.lastInsertRowid) };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function settings(rev = active().rev) {
    const row = snapshot.get(rev);
    if (!row) throw fail(404, 'Состояние не найдено.');
    const { stable, rollout, pins } = JSON.parse(row.policy);
    const lookup = db.prepare('SELECT name FROM accounts WHERE player=?');
    return {
      rev,
      stable,
      rollout,
      pins: Object.entries(pins).map(([player, build]) => ({
        player,
        build,
        name: lookup.get(player)?.name || player,
      })),
    };
  }
  function search(query) {
    const term = query.normalize('NFKC').trim().toLowerCase().slice(0, 64);
    if (!term) return [];
    return db
      .prepare(
        'SELECT player,name FROM accounts WHERE player=? OR instr(login,?)>0 ORDER BY login=? DESC,login LIMIT 30',
      )
      .all(term, term, term)
      .map((row) => ({ ...row, ...forPlayer(row.player) }));
  }
  function builds() {
    return db
      .prepare('SELECT rowid AS number,id,label,created FROM release_builds ORDER BY created DESC,rowid DESC')
      .all()
      .map((row) => ({ ...row, label: displayReleaseName(row) }));
  }
  function report(before) {
    const state = settings();
    const history = db
      .prepare('SELECT rev,at,actor,change FROM release_history WHERE rev<? ORDER BY rev DESC LIMIT 26')
      .all(before);
    return {
      ...state,
      builds:builds(),
      worlds: db
        .prepare(
          "SELECT w.world,max(w.season) season,w.build,coalesce(n.title,m.title) AS title FROM release_worlds w LEFT JOIN world_names n ON n.world=w.world LEFT JOIN managed_worlds m ON m.id=w.world WHERE (w.world IN ('classic','swift') OR m.id IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM retired_worlds t WHERE t.world=w.world) GROUP BY w.world ORDER BY w.world",
        )
        .all(),
      history: history.slice(0, 25).map(({ change, ...row }) => ({ ...row, ...JSON.parse(change) })),
      more: history.length > 25,
    };
  }
  function retainExistingMatches() {
    const baseline = JSON.parse(snapshot.get(1).policy).stable;
    db.prepare(
      'INSERT OR IGNORE INTO release_worlds(world,season,build) SELECT id,1,? FROM matches WHERE started IS NOT NULL',
    ).run(baseline);
  }
  return {
    installed: first,
    change,
    report,
    builds,
    settings,
    search,
    names,
    forPlayer,
    pinWorld,
    retainExistingMatches,
    engine: (world, season, fixedBuild) => buildEngine(root, pinWorld(world, season, undefined, fixedBuild)),
  };
}
