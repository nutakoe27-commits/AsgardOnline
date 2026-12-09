import { tutorialStages } from '../public/tutorial-stages.mjs';
import { fail } from './access.mjs';

const day = 86400000;
const keys = tutorialStages.map(([key]) => key);
const lastStep = keys.length - 1;
const integer = (value, limit) => Number.isSafeInteger(value) && value >= 0 && value <= limit;

export function tutorialStore(db, clock = Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS crm_tutorial_runs(
    id INTEGER PRIMARY KEY AUTOINCREMENT,visitor TEXT NOT NULL,world INTEGER NOT NULL,started INTEGER NOT NULL,seen INTEGER NOT NULL,
    guest INTEGER NOT NULL,account TEXT,first_step INTEGER NOT NULL,step INTEGER NOT NULL,finished INTEGER,
    UNIQUE(visitor,world));
    CREATE INDEX IF NOT EXISTS crm_tutorial_start ON crm_tutorial_runs(started);
    CREATE INDEX IF NOT EXISTS crm_tutorial_seen ON crm_tutorial_runs(seen);
    CREATE TABLE IF NOT EXISTS crm_tutorial_opens(
      run INTEGER NOT NULL REFERENCES crm_tutorial_runs(id) ON DELETE CASCADE, session TEXT NOT NULL,
      seq INTEGER NOT NULL, exited INTEGER NOT NULL, PRIMARY KEY(run,session));
    CREATE TABLE IF NOT EXISTS crm_tutorial_marks(
      run INTEGER NOT NULL, session TEXT NOT NULL,step INTEGER NOT NULL,ms INTEGER NOT NULL,warnings INTEGER NOT NULL,
      PRIMARY KEY(run,session,step),FOREIGN KEY(run,session) REFERENCES crm_tutorial_opens(run,session) ON DELETE CASCADE);`);
  const find = db.prepare('SELECT id FROM crm_tutorial_runs WHERE visitor=? AND world=?');
  const create = db.prepare('INSERT INTO crm_tutorial_runs(visitor,world,started,seen,guest,account,first_step,step) VALUES(?,?,?,?,?,?,?,?)');
  const open = db.prepare(`INSERT INTO crm_tutorial_opens VALUES(?,?,?,?)
    ON CONFLICT(run,session) DO UPDATE SET seq=excluded.seq,exited=max(exited,excluded.exited) WHERE excluded.seq>seq`);
  const advance = db.prepare(`UPDATE crm_tutorial_runs SET seen=?,step=max(step,?),account=coalesce(account,?),
    finished=coalesce(finished,?) WHERE id=?`);
  const mark = db.prepare(`INSERT INTO crm_tutorial_marks VALUES(?,?,?,?,?)
    ON CONFLICT(run,session,step) DO UPDATE SET ms=max(ms,excluded.ms),warnings=max(warnings,excluded.warnings)
      WHERE excluded.ms>ms OR excluded.warnings>warnings`);
  let cleaned;
  function maintain() {
    const today = Math.floor(clock()/day);
    if (cleaned === today) return;
    db.prepare('DELETE FROM crm_tutorial_runs WHERE seen<?').run((today-90)*day);
    cleaned = today;
  }
  function record(visitor, account, input) {
    const { world, session, seq, steps, exited } = input;
    if (!integer(world, 8640000000000000) || !world || typeof session !== 'string' ||
      !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(session) ||
      !integer(seq, 1e9) || !seq || typeof exited !== 'boolean' || !Array.isArray(steps) ||
      !steps.length || steps.length>keys.length) throw fail(400,'Некорректный отчёт обучения.');
    const seen = new Set();
    const rows = steps.map(row => {
      if (!Array.isArray(row) || row.length !== 3 || !keys.includes(row[0]) || seen.has(row[0]) ||
          !integer(row[1], 366*day) || !integer(row[2], 1e7)) throw fail(400,'Некорректный шаг обучения.');
      seen.add(row[0]);
      return [keys.indexOf(row[0]),row[1],row[2]];
    });
    maintain();
    const now = clock(), furthest = Math.max(...rows.map(([stage]) => stage));
    db.exec('SAVEPOINT tutorial_report');
    try {
      const run = find.get(visitor,world)?.id ??
        create.run(visitor,world,now,now,Number(!account),account,rows[0][0],furthest).lastInsertRowid;
      if (open.run(run,session,seq,Number(exited)).changes) {
        for (const [stage,ms,warnings] of rows) mark.run(run,session,stage,ms,warnings);
        advance.run(now,furthest,account,furthest===lastStep ? now : null,run);
      }
      db.exec('RELEASE tutorial_report');
    } catch (error) {
      db.exec('ROLLBACK TO tutorial_report; RELEASE tutorial_report');
      throw error;
    }
  }

  const runFields = `r.id,r.started,r.seen,r.finished,r.guest,r.step,r.first_step AS firstStep,a.name,a.player AS accountId,
    (SELECT count(*) FROM crm_tutorial_opens o WHERE o.run=r.id) AS opens,
    (SELECT count(*) FROM crm_tutorial_opens o WHERE o.run=r.id AND o.exited=1) AS exits,
    coalesce((SELECT sum(ms) FROM crm_tutorial_marks m WHERE m.run=r.id),0) AS ms,
    coalesce((SELECT sum(warnings) FROM crm_tutorial_marks m WHERE m.run=r.id),0) AS warnings`;
  function report(days, audience, page) {
    maintain();
    if (!['all','guest','account'].includes(audience)) throw fail(400,'Неизвестная группа.');
    const now=clock(), since=(Math.floor(now/day)-days+1)*day, idle=now-day;
    const where='r.started>=?' + (audience==='all' ? '' : audience==='guest' ? ' AND r.guest=1' : ' AND r.guest=0');
    const counts=db.prepare(`SELECT count(*) total,count(DISTINCT r.visitor) browsers,
      count(CASE WHEN r.guest THEN 1 END) guests,count(r.finished) completed,
      count(CASE WHEN NOT r.guest AND r.finished IS NOT NULL THEN 1 END) registeredCompleted,
      count(CASE WHEN r.finished IS NULL AND r.seen<? THEN 1 END) inactive,
      count(CASE WHEN r.first_step>0 THEN 1 END) continued
      FROM crm_tutorial_runs r WHERE ${where}`).get(idle,since);
    const opens=db.prepare(`SELECT count(CASE WHEN n>1 THEN 1 END) reopened,count(CASE WHEN exits>0 THEN 1 END) exited
      FROM (SELECT o.run,count(*) n,sum(o.exited) exits FROM crm_tutorial_opens o
      JOIN crm_tutorial_runs r ON r.id=o.run WHERE ${where} GROUP BY o.run)`).get(since);
    const totals=db.prepare(`SELECT m.step,count(DISTINCT m.run) reached,sum(m.ms) ms,sum(m.warnings) warnings
      FROM crm_tutorial_marks m JOIN crm_tutorial_runs r ON r.id=m.run WHERE ${where} GROUP BY m.step`).all(since);
    const finishTime=db.prepare(`SELECT avg(elapsed) mean FROM (
      SELECT sum(m.ms) elapsed FROM crm_tutorial_runs r JOIN crm_tutorial_marks m ON m.run=r.id
      WHERE ${where} AND r.finished IS NOT NULL AND r.first_step=0 GROUP BY r.id)`).get(since);
    const stops=db.prepare(`SELECT step,count(*) n FROM crm_tutorial_runs r
      WHERE ${where} AND finished IS NULL AND seen<? GROUP BY step`).all(since,idle);
    const rows=db.prepare(`SELECT ${runFields} FROM crm_tutorial_runs r LEFT JOIN accounts a ON a.player=r.account
      WHERE ${where} ORDER BY r.seen DESC,r.id DESC LIMIT 26 OFFSET ?`).all(since,page*25);
    return {now, days, ...counts, ...opens, meanFinishMs:finishTime.mean, more:rows.length>25, runs:rows.slice(0,25),
      stages:tutorialStages.map(([,label],i) => {
        const row=totals.find(t=>t.step===i);
        return {label,reached:row?.reached||0,ms:row?.ms||0,warnings:row?.warnings||0,inactive:stops.find(t=>t.step===i)?.n||0};
      })};
  }
  function detail(id) {
    maintain();
    const run=db.prepare(`SELECT ${runFields} FROM crm_tutorial_runs r LEFT JOIN accounts a ON a.player=r.account WHERE r.id=?`).get(id);
    if (!run) throw fail(404,'Прохождение не найдено.');
    const stages=db.prepare('SELECT step,sum(ms) ms,sum(warnings) warnings FROM crm_tutorial_marks WHERE run=? GROUP BY step ORDER BY step').all(id);
    return {run, stages:stages.map(row=>({...row,label:tutorialStages[row.step][1]})), title:tutorialStages[run.step][1]};
  }
  return {record, report, detail, maintain};
}
