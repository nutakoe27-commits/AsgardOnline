import { boosters, inventoryLimit, landingSupplies, rewardCycle } from './public/booster-rules.mjs';

const dayMs = 86400000;
export function supplies(db, clock = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS daily_supplies (
    player TEXT NOT NULL, day INTEGER NOT NULL, kind TEXT NOT NULL, used INTEGER,
    world TEXT, season INTEGER, city INTEGER, PRIMARY KEY(player,day));
    CREATE UNIQUE INDEX IF NOT EXISTS daily_supply_use ON daily_supplies(player,used) WHERE used IS NOT NULL;
    CREATE TABLE IF NOT EXISTS season_supplies (
      player TEXT NOT NULL, world TEXT NOT NULL, season INTEGER NOT NULL, source TEXT NOT NULL,
      kind TEXT NOT NULL, city INTEGER, PRIMARY KEY(player,world,season,source));`);
  const summary = db.prepare(
    'SELECT count(*) total,count(*)-count(used) stock,max(day) last FROM daily_supplies WHERE player=?'
  );
  const award = db.prepare(`INSERT OR IGNORE INTO daily_supplies(player,day,kind)
    SELECT ?, ?, json_extract(?, '$[' || (count(*) % CAST(? AS INTEGER)) || ']')
    FROM daily_supplies WHERE player=?
    HAVING count(*)-count(used) < ? AND (max(day) IS NULL OR max(day) < ?)`);
  function visit(player) {
    const day = Math.floor(clock() / dayMs);
    award.run(player, day, JSON.stringify(rewardCycle), rewardCycle.length, player, inventoryLimit, day);
  }
  function status(player) {
    const today = Math.floor(clock() / dayMs);
    const { total, stock, last } = summary.get(player);
    const inventory = db
      .prepare(
        'SELECT kind,count(*) n FROM daily_supplies WHERE player=? AND used IS NULL GROUP BY kind'
      )
      .all(player);
    const lastUse = db
      .prepare(
        'SELECT used,world,kind FROM daily_supplies WHERE player=? AND used IS NOT NULL ORDER BY used DESC LIMIT 1'
      )
      .get(player);
    return {
      total,
      stock,
      inventory: Object.fromEntries(inventory.map((r) => [r.kind, r.n])),
      next: rewardCycle[total % rewardCycle.length],
      received: today === last,
      reset: (today + 1) * dayMs,
      usedToday: today === lastUse?.used,
      lastUse,
      issuedToday: db
        .prepare('SELECT kind FROM daily_supplies WHERE player=? AND day=?')
        .get(player, today)?.kind,
      rareUses: db
        .prepare(
          "SELECT kind,world,season FROM daily_supplies WHERE player=? AND kind IN ('settler','citizens') AND used IS NOT NULL ORDER BY day DESC LIMIT 100"
        )
        .all(player)
    };
  }
  function spend(player, world, season, kind, city) {
    if (!Object.hasOwn(boosters, kind) || !Number.isSafeInteger(city))
      throw Error('Выберите усиление и свой город.');
    const day = Math.floor(clock() / dayMs);
    if (db.prepare('SELECT 1 FROM daily_supplies WHERE player=? AND used=?').get(player, day))
      throw Error('Сегодня усиление уже применено. Следующая активация в 00:00 UTC.');
    if (
      ['citizens', 'settler'].includes(kind) &&
      db
        .prepare('SELECT 1 FROM daily_supplies WHERE player=? AND world=? AND season=? AND kind=?')
        .get(player, world, season, kind)
    )
      throw Error('Редкое усиление уже применено в данном сезоне.');
    const spent = db
      .prepare(
        `UPDATE daily_supplies SET used=?,world=?,season=?,city=? WHERE player=? AND day=(
      SELECT min(day) FROM daily_supplies WHERE player=? AND kind=? AND used IS NULL)`
      )
      .run(day, world, season, city, player, player, kind);
    if (!spent.changes) throw Error('В запасе нет такого усиления.');
  }
  const grant = db.prepare(`INSERT INTO season_supplies(player,world,season,source,kind)
    VALUES(?,?,?,?,?) ON CONFLICT(player,world,season,source) DO NOTHING`);
  function landing(player, world, season, day) {
    for (const step of landingSupplies) {
      if (day >= step.day) grant.run(player, world, season, 'landing-' + step.day, step.kind);
    }
  }
  function grantTask(player, world, season, task) {
    grant.run(player, world, season, task.id, task.kind);
  }
  const scopedRows = db.prepare(
    'SELECT source,kind,city FROM season_supplies WHERE player=? AND world=? AND season=? ORDER BY source'
  );
  function reserve(player, world, season) {
    const rows = scopedRows.all(player, world, season);
    const inventory = {};
    for (const r of rows) {
      if (r.city === null) inventory[r.kind] = (inventory[r.kind] || 0) + 1;
    }
    return { inventory, grants: rows.map((r) => r.source) };
  }
  function spendReserve(player, world, season, kind, city) {
    if (!Number.isSafeInteger(city) || !Object.hasOwn(boosters, kind))
      throw Error('Выберите усиление и свой город.');
    const result = db
      .prepare(
        `UPDATE season_supplies SET city=? WHERE rowid=(
      SELECT rowid FROM season_supplies WHERE player=? AND world=? AND season=? AND kind=? AND city IS NULL
      ORDER BY source LIMIT 1)`
      )
      .run(city, player, world, season, kind);
    if (!result.changes) throw Error('В резерве этого сезона нет такого усиления.');
  }
  function career(player) {
    return db
      .prepare('SELECT count(*) AS received, count(city) AS spent FROM season_supplies WHERE player=?')
      .get(player);
  }
  return { visit, status, spend, landing, grantTask, reserve, spendReserve, career };
}
