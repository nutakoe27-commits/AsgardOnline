const layouts = new WeakSet();

export function ensureKingdomSchema(db) {
  if (!layouts.has(db)) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS kingdom_checkpoint (
        id INTEGER PRIMARY KEY CHECK(id = 1), started INTEGER NOT NULL, state TEXT NOT NULL, sequence INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS kingdom_orders (
        actor TEXT NOT NULL, request TEXT NOT NULL, command TEXT NOT NULL, tick INTEGER NOT NULL, PRIMARY KEY(actor, request)
      );
      CREATE TABLE IF NOT EXISTS kingdom_journal (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT, season INTEGER NOT NULL, pulse INTEGER NOT NULL,
        actor TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('enter','order')), payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kingdom_history (
        season INTEGER PRIMARY KEY, started INTEGER NOT NULL, finished INTEGER NOT NULL, result TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kingdom_sagas (
        season INTEGER NOT NULL, actor TEXT NOT NULL, deeds TEXT NOT NULL, PRIMARY KEY(season, actor)
      );
      CREATE TABLE IF NOT EXISTS kingdom_world_checkpoints (
        world TEXT PRIMARY KEY, started INTEGER NOT NULL, state TEXT NOT NULL, sequence INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kingdom_world_orders (
        world TEXT NOT NULL, actor TEXT NOT NULL, request TEXT NOT NULL, command TEXT NOT NULL, tick INTEGER NOT NULL,
        PRIMARY KEY(world, actor, request)
      );
      CREATE TABLE IF NOT EXISTS kingdom_world_journal (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT, world TEXT NOT NULL, season INTEGER NOT NULL, pulse INTEGER NOT NULL,
        actor TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('enter','order')), payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS kingdom_world_replay ON kingdom_world_journal(world, sequence);
      CREATE TABLE IF NOT EXISTS kingdom_world_history (
        world TEXT NOT NULL, season INTEGER NOT NULL, started INTEGER NOT NULL, finished INTEGER NOT NULL, result TEXT NOT NULL,
        PRIMARY KEY(world, season)
      );
      CREATE TABLE IF NOT EXISTS kingdom_world_sagas (
        world TEXT NOT NULL, season INTEGER NOT NULL, actor TEXT NOT NULL, deeds TEXT NOT NULL,
        PRIMARY KEY(world, season, actor)
      );
      CREATE INDEX IF NOT EXISTS kingdom_world_actor_sagas ON kingdom_world_sagas(world, actor, season);
      CREATE TABLE IF NOT EXISTS kingdom_hall_samples (
        world TEXT NOT NULL, season INTEGER NOT NULL, at INTEGER NOT NULL, ranking TEXT NOT NULL, PRIMARY KEY(world, season, at)
      );
    `);
    if (!db.prepare('PRAGMA table_info(kingdom_checkpoint)').all().some(({ name }) => name === 'sequence'))
      db.exec('ALTER TABLE kingdom_checkpoint ADD COLUMN sequence INTEGER NOT NULL DEFAULT 0');
    layouts.add(db);
  }

}

// Called inside the same transaction as the registry change and the CRM audit.
// The original Midgard has its own tables, without a world column.
export function removeKingdomState(db, world, privateMatch) {
  if (world === 'kingdom-midgard') {
    db.exec('DELETE FROM kingdom_checkpoint; DELETE FROM kingdom_orders; DELETE FROM kingdom_journal');
    db.prepare(`DELETE FROM kingdom_hall_samples WHERE world=?
      AND season NOT IN (SELECT season FROM kingdom_history)`).run(world);
    return;
  }
  for (const table of ['checkpoints', 'orders', 'journal'])
    db.prepare('DELETE FROM kingdom_world_' + table + ' WHERE world=?').run(world);
  if (privateMatch) {
    db.prepare('DELETE FROM kingdom_world_sagas WHERE world=?').run(world);
    db.prepare('DELETE FROM kingdom_world_history WHERE world=?').run(world);
  }
  db.prepare(`DELETE FROM kingdom_hall_samples WHERE world=?
    AND season NOT IN (SELECT season FROM kingdom_world_history WHERE world=?)`).run(world, world);
}

export function kingdomPersistence(db, scope) {
  ensureKingdomSchema(db);
  const primary = scope === 'kingdom-midgard';
  const query = (method, original, scoped) => {
    const statement = db.prepare(primary ? original : scoped);
    return (...args) => primary ? statement[method](...args) : statement[method](scope, ...args);
  };
  const sample = db.prepare('INSERT OR IGNORE INTO kingdom_hall_samples(world,season,at,ranking) VALUES(?,?,?,?)');
  const before = db.prepare('SELECT at,ranking FROM kingdom_hall_samples WHERE world=? AND season=? AND at<=? ORDER BY at DESC LIMIT 1');
  return {
    load: query('get',
      'SELECT started,state,sequence FROM kingdom_checkpoint WHERE id=1',
      'SELECT started,state,sequence FROM kingdom_world_checkpoints WHERE world=?'),
    save: query('run',
      'INSERT OR REPLACE INTO kingdom_checkpoint(id,started,state,sequence) VALUES(1,?,?,?)',
      'INSERT OR REPLACE INTO kingdom_world_checkpoints(world,started,state,sequence) VALUES(?,?,?,?)'),
    pending: query('all',
      'SELECT * FROM kingdom_journal WHERE sequence>? ORDER BY sequence',
      'SELECT * FROM kingdom_world_journal WHERE world=? AND sequence>? ORDER BY sequence'),
    trimJournal: query('run',
      'DELETE FROM kingdom_journal WHERE sequence<=?',
      'DELETE FROM kingdom_world_journal WHERE world=? AND sequence<=?'),
    append: query('run',
      'INSERT INTO kingdom_journal(season,pulse,actor,kind,payload) VALUES(?,?,?,?,?)',
      'INSERT INTO kingdom_world_journal(world,season,pulse,actor,kind,payload) VALUES(?,?,?,?,?,?)'),
    previous: query('get',
      'SELECT command FROM kingdom_orders WHERE actor=? AND request=?',
      'SELECT command FROM kingdom_world_orders WHERE world=? AND actor=? AND request=?'),
    record: query('run',
      'INSERT INTO kingdom_orders(actor,request,command,tick) VALUES(?,?,?,?)',
      'INSERT INTO kingdom_world_orders(world,actor,request,command,tick) VALUES(?,?,?,?,?)'),
    completed: query('run',
      'INSERT OR IGNORE INTO kingdom_history(season,started,finished,result) VALUES(?,?,?,?)',
      'INSERT OR IGNORE INTO kingdom_world_history(world,season,started,finished,result) VALUES(?,?,?,?,?)'),
    saveSaga: query('run',
      'INSERT OR IGNORE INTO kingdom_sagas(season,actor,deeds) VALUES(?,?,?)',
      'INSERT OR IGNORE INTO kingdom_world_sagas(world,season,actor,deeds) VALUES(?,?,?,?)'),
    sagas: query('all',
      `SELECT kingdom_sagas.season,started,finished,result,deeds FROM kingdom_sagas
        JOIN kingdom_history USING(season) WHERE actor=? ORDER BY season DESC`,
      `SELECT kingdom_world_sagas.season,started,finished,result,deeds FROM kingdom_world_sagas
        JOIN kingdom_world_history USING(world,season) WHERE world=? AND actor=? ORDER BY season DESC`),
    history: query('all',
      'SELECT * FROM kingdom_history ORDER BY season DESC',
      'SELECT season,started,finished,result FROM kingdom_world_history WHERE world=? ORDER BY season DESC'),
    sample: (...args) => sample.run(scope, ...args),
    before: (...args) => before.get(scope, ...args),
  };
}
