import { applyEdit, inspectEdit, editor, objectList } from './crm/world.mjs';
import * as currentEngine from './public/league-engine.mjs';
import { supplies } from './supplies.mjs';
import { boosters, seasonDayAt, supplyTasks } from './public/booster-rules.mjs';
import { PERIOD, HOUR, valid } from './public/league-map.mjs';

// Single simulation writer. SQLite commits each accepted order before the HTTP acknowledgement.
// Reads advance the deterministic clock without rewriting the world or generating journal entries.
export function seasonService(
  db,
  baseClock = Date.now,
  scheduled = process.env.ASGARD_SEASON_START,
  options = {}
) {
  // The original season keeps its existing tables. Other worlds share indexed, scoped tables.
  const scope = options.scope;
  const publicWorld = !options.roster && (!scope || scope === 'swift' || !!options.initialRules);
  const worldId = scope || 'classic';
  const wallClock = options.realClock || baseClock;
  const rewards = supplies(db, wallClock);
  db.exec(`CREATE TABLE IF NOT EXISTS world_runtime(world TEXT PRIMARY KEY, speed REAL NOT NULL,
    anchor INTEGER NOT NULL, game INTEGER NOT NULL, round INTEGER NOT NULL, start INTEGER NOT NULL, opened INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS world_names(world TEXT PRIMARY KEY,title TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS season_dates(world TEXT NOT NULL, season INTEGER NOT NULL,
    opened INTEGER NOT NULL, closed INTEGER NOT NULL, title TEXT, hidden INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(world,season));`);
  const named = db.prepare('SELECT title FROM world_names WHERE world=?');
  const title = () => named.get(worldId)?.title ?? options.title ?? 'Мидгард';
  let runtime = db.prepare('SELECT * FROM world_runtime WHERE world=?').get(worldId);
  const clock = () => runtime ? Math.round(runtime.game + (wallClock() - runtime.anchor) * runtime.speed) : baseClock();
  const speed = () => runtime?.speed ?? options.speed ?? 1;
  const gameStart = number => runtime ? runtime.start + (number - runtime.round) * PERIOD : epoch + (number - 1) * PERIOD;
  const realAt = at => runtime ? runtime.anchor + (at - runtime.game) / runtime.speed : epoch + (at - epoch) / speed();
  const openedAt = number => runtime?.round === number ? runtime.opened : realAt(gameStart(number));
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
  db.exec(
    `CREATE INDEX IF NOT EXISTS ${prefix}player_orders ON ${prefix}orders(${key}actor,season,seq)`
  );
  const last = read('results', 'max(season) AS n', '1').get(...args()).n || 0;
  let finished = !!(options.roster && last >= (runtime?.round || 1));
  const checkpoint = read('checkpoint', '*', 'season=?');
  const journal = read('orders', '*', 'season=? AND seq>? ORDER BY seq');
  const hasOrders = read('orders', '1', 'season=? LIMIT 1');
  const insert = write('orders', 'season,actor,request,at,payload');
  const lookup = read('orders', 'payload', 'season=? AND actor=? AND request=?');
  const archive = write('results', 'season,start,finish,standings', 'OR IGNORE');
  const history = read('results', '*', 'season=?');
  const save = write('checkpoint', 'season,seq,state', 'OR REPLACE');
  const firstJoin = read(
    'orders',
    'at',
    "actor=? AND season=? AND json_extract(payload,'$.action')='join' ORDER BY seq LIMIT 1"
  );
  let w, sequence, lastSave, engine;
  function apply(actor, body) {
    if (body.action === 'join') {
      const h = engine.enlist(w, actor, body.name, body.nation);
      if (w.assistanceRules && !h.relanded) engine.openLandingReserve?.(w,h,h.joined);
    } else {
      const h = w.houses[w.members[actor] - 1];
      if (!h) throw Error('Сначала займите место в сезоне.');
      if (body.action === 'supply') {
        const city = w.cities[body.id];
        if (body.expected !== undefined && city?.owner === h.seat) engine.checkBuildQueue(city,body.expected);
        if (body.project !== undefined && city?.queue[0] !== body.project)
          throw Error('Город уже занят другим проектом. Проверьте расчёт ещё раз.');
        engine.deliverSupply(w, h, city, body.kind);
      }
      else engine.command(w, h, body);
      if (publicWorld) w.houses[h.seat-1].lastOrder=w.now;
    }
  }
  function restore(number) {
    engine = options.engineFor?.(worldId, number, options.rulesBuild) ?? currentEngine;
    const row = checkpoint.get(...args(number));
    w = row
      ? JSON.parse(row.state)
      : engine.league(gameStart(number), number, (options.seed || 0) + number * 571);
    if (!row && options.initialRules) {
      w.crmRules = { ...options.initialRules };
      w.crmRevision = 1;
    }
    const migratedMap = engine.restoreSettlementMemory(w);
    if (!row && options.roster)
      for (const member of options.roster) engine.enlist(w, member.player, member.name);
    // Finish replaying already accepted orders under their original combat rules.
    const needsCheckpoint =
      !row || !w.fieldCombat || !w.combatRules || !w.plotRules || !w.caravanRules || !w.siteCombat;
    if (!row && hasOrders.get(...args(number))) {
      w.valleys = false;
      w.permanentVision = false;
      w.persistentScouting = false;
      w.siteCombat = false;
      w.caravanRules = 0;
      w.plotRules = 0;
      w.combatRules = 0;
      w.fieldCombat = false;
    }
    sequence = row?.seq ?? 0;
    lastSave = w.now;
    for (const e of journal.iterate(...args(number, sequence))) {
      engine.advanceLeague(w, e.at);
      const body = JSON.parse(e.payload);
      // CRM adjustments replay at the same game time as player orders.
      if (e.actor === '!crm') applyEdit(w, body);
      else if (e.actor === '!balance') w.balance = body;
      else if (e.actor === '!adjust') {
        const house = w.houses[w.members[body.player] - 1];
        const target = body.asset === 'xp' ? w.units[body.unit] : house;
        if (
          !target ||
          !house ||
          !['xp', 'gold', 'culture', 'faith', 'science'].includes(body.asset) ||
          (body.asset === 'xp' && target.owner !== house.seat) ||
          !Number.isSafeInteger(body.delta)
        )
          throw Error('Некорректная запись в сохранённом журнале мира.');
        target[body.asset] += body.delta;
        w.revision++;
      } else apply(e.actor, body);
      sequence = e.seq;
    }
    const retiredRules = Object.hasOwn(w, 'balance') || Object.hasOwn(w, 'goldFlow');
    if (needsCheckpoint) {
      // Resolve past harvests and movement under the rules in effect when orders were accepted.
      if (!w.plotRules || !w.caravanRules || !w.siteCombat)
        engine.advanceLeague(w, Math.min(w.end, Math.max(w.now, clock())));
      w.plotRules = 1;
      w.caravanRules = 1;
      engine.upgradeCombat(w);
    }
    if (retiredRules) {
      delete w.balance;
      delete w.goldFlow;
    }
    const migratedScouting = engine.upgradeScouting(w);
    const migratedVision = !w.permanentVision;
    w.permanentVision = true;
    const migratedValleys = !w.valleys;
    w.valleys = true;
    // Older journals may contain an expedition order which was valid on a late landing.
    // Replay those orders first, then record the switch to the new admission rules.
    const enableAssistance = publicWorld && engine.openLandingReserve && !w.assistanceRules;
    if (enableAssistance) {
      for (const [actor, seat] of Object.entries(w.members)) {
        const h = w.houses[seat-1];
        const joined = h.relanded ? firstJoin.get(...args(actor,number))?.at ?? w.start : h.joined;
        engine.openLandingReserve(w,h,joined);
      }
      w.assistanceRules = true;
    }
    if (enableAssistance || needsCheckpoint || retiredRules || migratedMap || migratedScouting || migratedVision || migratedValleys) persist();
  }
  restore(options.roster ? runtime?.round || 1 : Math.max(last + 1, runtime?.round || 1));
  const seasonDay = (at) => seasonDayAt(w.start, at);
  // Upgrade existing active houses from the original enlistment receipt, even after a second landing.
  if (publicWorld && !engine.openLandingReserve && clock() < w.end) {
    const entries = read(
      'orders',
      'actor,min(at) AS joined',
      "season=? AND json_extract(payload,'$.action')='join' GROUP BY actor"
    );
    db.exec('SAVEPOINT landing_backfill');
    try {
      for (const e of entries.all(...args(w.number))) {
        rewards.landing(e.actor, worldId, w.number, seasonDay(e.joined));
      }
      db.exec('RELEASE landing_backfill');
    } catch (e) {
      db.exec('ROLLBACK TO landing_backfill; RELEASE landing_backfill');
      throw e;
    }
  }
  // Keep the goal lookup small even for players with long march journals.
  const goalActions = [...supplyTasks.map(t => t.action), 'researchPlan'].map(a => "'" + a + "'").join(',');
  if (publicWorld)
    db.exec(
      `CREATE INDEX IF NOT EXISTS ${prefix}supply_progress_v3 ON ${prefix}orders(${key}actor,season,json_extract(payload,'$.action')) WHERE json_extract(payload,'$.action') IN (${goalActions});
       DROP INDEX IF EXISTS ${prefix}supply_progress; DROP INDEX IF EXISTS ${prefix}supply_progress_v2`
    );
  const progress = read(
    'orders',
    "json_extract(payload,'$.action') AS action,count(*) AS n",
    "actor=? AND season=? AND json_extract(payload,'$.action') IN (" + goalActions + ') GROUP BY action'
  );
  function tasksFor(actor) {
    const rows = progress.all(...args(actor, w.number));
    const reserve = rewards.reserve(actor, worldId, w.number);
    return {
      inventory: reserve.inventory,
      landingDay: seasonDay(firstJoin.get(...args(actor, w.number))?.at ?? w.start),
      tasks: supplyTasks.map((t) => ({
        id: t.id,
        count: Math.min(t.goal, (rows.find(r => r.action === t.action)?.n || 0) +
          (t.action === 'research' ? rows.find(r => r.action === 'researchPlan')?.n || 0 : 0)),
        claimed: reserve.grants.includes(t.id)
      }))
    };
  }
  function archiveSeason(end) {
    db.exec('SAVEPOINT record_result');
    try {
      const stored = archive.run(...args(w.number, w.start, end, JSON.stringify(engine.ranks(w))));
      if (stored.changes) {
        db.prepare('INSERT INTO season_dates(world,season,opened,closed,title) VALUES(?,?,?,?,?)')
          .run(worldId,w.number,Math.round(openedAt(w.number)),Math.round(realAt(end)),title());
      }
      db.exec('RELEASE record_result');
    } catch (error) {
      db.exec('ROLLBACK TO record_result; RELEASE record_result');
      throw error;
    }
  }
  function tick() {
    const now = clock();
    while (now >= w.end) {
      engine.advanceLeague(w, w.end);
      if (!finished) archiveSeason(w.end);
      if (options.roster) {
        if (!finished) persist();
        finished = true;
        return w;
      }
      restore(w.number + 1);
    }
    engine.advanceLeague(w, now);
    return w;
  }
  function view(actor, hex, radius) {
    tick();
    const result = engine.snapshotLeague(w, actor, hex, radius);
    if (clock() < w.start) {
      result.season.waiting = true;
      result.season.now = clock();
    }
    return describe(result);
  }
  function describe(result) {
    const season = result.season;
    if (season.number === w.number && w.crmRevision) {
      season.managementRevision = w.crmRevision;
      season.management = { ...w.crmRules };
    }
    season.publicLeague = publicWorld;
    season.landingPlans = publicWorld && !!engine.openLandingReserve;
    season.speed = speed();
    season.title = title();
    const savedDate = season.number === w.number ? null : db.prepare('SELECT opened,closed FROM season_dates WHERE world=? AND season=?').get(worldId,season.number);
    season.realStart = savedDate?.opened ?? openedAt(season.number);
    season.realEnd = savedDate?.closed ?? realAt(season.end);
    season.realAnchor = runtime?.anchor ?? epoch;
    season.gameAnchor = runtime?.game ?? epoch;
    if (options.roster) {
      season.limit = options.roster.length;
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
      if (w.crmRules?.orders === 0) throw Error('В этом мире временно приостановлен приём приказов.');
      if (body.action === 'join' && w.crmRules?.admissions === 0 && !w.members[actor])
        throw Error('В этом сезоне закрыт приём новых домов.');
      const redemption = body.action === 'supply';
      if (redemption && !publicWorld) throw Error('Усиления доступны только в публичных лигах.');
      const landing = publicWorld && body.action === 'join' && !Object.hasOwn(w.members, actor);
      const withRewards = landing || redemption;
      if (withRewards) db.exec('SAVEPOINT supply_order');
      let applied = false;
      try {
        if (redemption) {
          if (body.source === 'season') rewards.spendReserve(actor, worldId, season, body.kind, body.id);
          else if (body.source === undefined || body.source === 'daily')
            rewards.spend(actor, worldId, season, body.kind, body.id);
          else throw Error('Неизвестный запас усилений.');
        }
        apply(actor, body);
        applied = true;
        sequence = Number(insert.run(...args(w.number, actor, request, w.now, payload)).lastInsertRowid);
        if (landing && !engine.openLandingReserve) rewards.landing(actor, worldId, season, seasonDay(w.now));
        if (withRewards) db.exec('RELEASE supply_order');
      } catch (error) {
        if (withRewards) db.exec('ROLLBACK TO supply_order; RELEASE supply_order');
        if (applied) restore(season);
        throw error;
      }
      if (sequence % 256 === 0) persist();
    }
    return describe(engine.snapshotLeague(w, actor, valid(center) ? center : null, radius));
  }
  function ranking(number, page) {
    tick();
    const active = !number || number === w.number;
    const past = active && !finished ? null : history.get(...args(number || w.number));
    if (past && db.prepare('SELECT hidden FROM season_dates WHERE world=? AND season=?').get(worldId,past.season)?.hidden)
      throw Error('Результат удалён из архива.');
    if (!active && !past) throw Error('Такого завершённого сезона нет.');
    const list = past ? JSON.parse(past.standings) : engine.ranks(w),
      pages = Math.max(1, Math.ceil(list.length / 25));
    page = Math.min(Math.max(1, page || 1), pages);
    return describe({
      season: active ? engine.overview(w) : { number: past.season, start: past.start, end: past.finish },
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
    title,
    seal() {
      tick();
      if (!finished && clock() >= w.start) archiveSeason(w.now);
    },
    reconfigure(action, newSpeed, record, beforeRestart) {
      tick();
      const previous = runtime,
        wasFinished = finished,
        previousSeason = w.number;
      const restart = action === 'restart',
        now = wallClock();
      const rules = w.crmRules && { ...w.crmRules };
      if (!restart && (finished || clock() < w.start)) throw Error('Скорость можно менять в идущей игре.');
      db.exec('SAVEPOINT reconfigure_world');
      try {
        if (restart && !finished && clock() >= w.start) archiveSeason(w.now);
        const start = restart ? now : w.start;
        const config = {
          speed: newSpeed ?? speed(),
          anchor: now,
          game: restart ? now : w.now,
          round: w.number + Number(restart),
          start,
          opened: restart ? now : openedAt(w.number)
        };
        db.prepare('INSERT OR REPLACE INTO world_runtime VALUES(?,?,?,?,?,?,?)').run(
          worldId,
          config.speed,
          config.anchor,
          config.game,
          config.round,
          config.start,
          Math.round(config.opened)
        );
        runtime = config;
        if (restart) {
          beforeRestart?.(config.round);
          finished = false;
          restore(config.round);
          if (rules) {
            w.crmRules = rules;
            w.crmRevision = 1;
            persist();
          }
        }
        record(config.round, config.opened, realAt(w.end));
        db.exec('RELEASE reconfigure_world');
      } catch (error) {
        db.exec('ROLLBACK TO reconfigure_world; RELEASE reconfigure_world');
        runtime = previous;
        finished = wasFinished;
        if (restart) restore(previousSeason);
        throw error;
      }
    },
    crmView(type, id, query, page, house) {
      tick();
      const season = describe({season:engine.overview(w)}).season;
      season.finished = finished;
      season.waiting = clock() < w.start;
      const counts = read('orders', "count(*) AS orders, count(DISTINCT actor) AS actors",
        "season=? AND substr(actor,1,1) != '!'").get(...args(w.number));
      return {season, counts:{...counts, cities:Object.keys(w.cities).length, units:Object.keys(w.units).length},
        history:type === 'world' ? read('results',
          "season, json_array_length(standings) AS houses, json_extract(standings,'$[0].name') AS leader, json_extract(standings,'$[0].total') AS score",
          'season NOT IN (SELECT season FROM season_dates WHERE hidden=1 AND world=?) ORDER BY season DESC LIMIT 10').all(...args(worldId)) : [],
        selection:id === null ? null : editor(w,type,id),
        list:type === 'world' ? null : objectList(w,type,query,page,house),
        leaders:engine.ranks(w).slice(0,10).map(({rank,name,total}) => ({rank,name,total}))};
    },
    standings: () => engine.ranks(w),
    crmEdit(input, saveAudit) {
      tick();
      if (input.season !== w.number || finished || clock() < w.start)
        throw Object.assign(Error('Сезон завершён, ещё не начался или сменился.'), {status:409});
      const {type,id,field,value,before,owner} = input;
      const edit = {type,id,field,value,before,owner};
      const detail = inspectEdit(w, edit);
      db.exec('SAVEPOINT crm_edit');
      try {
        const row = insert.run(...args(w.number, '!crm', input.request, w.now, JSON.stringify(edit)));
        saveAudit(detail);
        db.exec('RELEASE crm_edit');
        sequence = Number(row.lastInsertRowid);
      } catch (e) {
        db.exec('ROLLBACK TO crm_edit; RELEASE crm_edit');
        throw e;
      }
      applyEdit(w, edit);
    },
    supplySummary(actor) {
      tick();
      return publicWorld && Object.hasOwn(w.members, actor)
        ? { season: w.number, supplyPlan: tasksFor(actor) }
        : null;
    },
    claimTask(actor, input) {
      tick();
      if (!publicWorld || !Object.hasOwn(w.members, actor))
        throw Error('Задания доступны участникам публичной лиги.');
      if (input.season !== w.number) throw Error('Сезон сменился. Обновите задания.');
      const task = supplyTasks.find((t) => t.id === input.task);
      if (!task) throw Error('Неизвестное задание.');
      const state = tasksFor(actor).tasks.find((t) => t.id === task.id);
      if (state.count < task.goal) throw Error('Задание ещё не выполнено.');
      rewards.grantTask(actor, worldId, w.number, task);
      return { ok: true };
    },
    citySupplies(actor, city) {
      tick();
      const h = w.houses[w.members[actor] - 1],
        c = w.cities[city];
      if (!publicWorld || !h || !c || c.owner !== h.seat)
        throw Error('Выберите свой город в публичной лиге.');
      const daily = rewards.status(actor);
      const plan = tasksFor(actor);
      const reserve = plan.inventory;
      return {
        season: w.number,
        city,
        ready: plan.tasks.filter((t, i) => !t.claimed && t.count >= supplyTasks[i].goal).map(t => t.id),
        name: c.name,
        assistance:engine.landingChoices?.(w,h,c),
        items: Object.keys(boosters).map((kind) => {
          const local = reserve[kind] || 0,
            shared = daily.inventory[kind] || 0;
          const source = local ? 'season' : 'daily';
          const blocked =
            !local && !shared
              ? 'Нет в запасе.'
              : engine.supplyRestriction(w, h, c, kind) ||
                (!local && daily.usedToday
                  ? 'Следующее ежедневное усиление можно применить в 00:00 UTC.'
                  : null) ||
                (daily.rareUses.some(
                  (r) => r.kind === kind && r.world === worldId && r.season === w.number
                )
                  ? 'Уже использован в этом сезоне.'
                  : null);
          return { kind, local, shared, source, blocked };
        })
      };
    },
    historyFor(actor) {
      tick();
      const seasons = read(
        'orders',
        'season,min(seq) AS first',
        "actor=? AND season<? AND json_extract(payload,'$.action')='join' GROUP BY season ORDER BY season DESC LIMIT 10"
      ).all(...args(actor, w.number));
      return seasons.flatMap(({ season, first }) => {
        const archive = history.get(...args(season));
        if (!archive || db.prepare('SELECT hidden FROM season_dates WHERE world=? AND season=?').get(worldId, season)?.hidden) return [];
        // Seats are allocated by first successful enlistment. Repeated joins keep the same seat.
        const seat = read(
          'orders',
          'count(DISTINCT actor) AS seat',
          "season=? AND seq<=? AND json_extract(payload,'$.action')='join'"
        ).get(...args(season, first)).seat;
        const row = JSON.parse(archive.standings).find((entry) => entry.seat === seat);
        return row ? [{ season, name: row.name, rank: row.rank, total: row.total }] : [];
      });
    },
    profile(actor) {
      tick();
      const h = w.houses[w.members[actor] - 1];
      if (!h) return null;
      const result = engine.ranks(w).find((row) => row.seat === h.seat);
      const cities = h.cities.map((k) => {
        const c = w.cities[k];
        return {
          k,
          name: c.name,
          pop: c.pop,
          hp: c.hp,
          buildings: c.buildings.length,
          restrictions: Object.fromEntries(
            Object.keys(boosters).map((kind) => [kind, engine.supplyRestriction(w, h, c, kind)])
          )
        };
      });
      const army = {};
      for (const id of h.units) {
        const unit = w.units[id];
        army[unit.type] = (army[unit.type] || 0) + 1;
      }
      return {
        ...result,
        season: w.number,
        nation: h.nation,
        defeated: !!h.defeated,
        relanded: !!h.relanded,
        cities,
        units: h.units.length,
        army,
        happiness: h.happy,
        religion: h.religion,
        research: h.target,
        partners: (h.deals || []).length,
        wars: (h.contactsAtWar || []).length,
        future: h.future,
        explored: h.known,
        tech: h.tech.length,
        policies: h.policies.length,
        gold: h.gold,
        faith: h.faith,
        culture: h.culture,
        science: h.science,
        villages: h.villages?.length || 0,
        population: cities.reduce((n, c) => n + c.pop, 0),
        territory: h.cities.reduce((n, k) => n + w.cities[k].land.length, 0)
      };
    },
    summary(actor) {
      tick();
      return describe({ season: engine.overview(w), house: w.houses[w.members[actor] - 1]?.name });
    },
    maintain() {
      tick();
      if (w.houses.length && w.now - lastSave >= HOUR) persist();
    },
    production(actor, city, name) {
      tick();
      return engine.productionPreview(w, actor, city, name);
    },
    preview(actor, id, k, kind, via, escort) {
      tick();
      return engine.previewMove(w, actor, id, k, kind, via, escort);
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
