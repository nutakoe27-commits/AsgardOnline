import {fail} from './access.mjs';

// Read only committed summaries and receipts. Never deserialize the live world
// in the desk or return its owner credential or the raw request payload.
export function soloReport(db,online,{days,page,id,phase='all'},now=Date.now()){
  const fields='r.game,r.started,r.updated,r.phase,r.revision,r.summary,a.name player';
  const from='FROM solo_runs r LEFT JOIN accounts a ON a.player=r.account';
  const decode=({summary,...row})=>({...JSON.parse(summary),...row});
  if(id){
    const row=db.prepare(`SELECT ${fields},r.saga ${from} WHERE r.game=?`).get(id);
    if(!row)throw fail(404,'Сага не найдена.');
    const operations=db.prepare(`SELECT action, count(*) n FROM solo_log WHERE game=? GROUP BY action`).all(id);
    const payments=db.prepare(`SELECT revision,at,json_extract(command,'$.year') year,
      json_extract(command,'$.action') action,json_extract(command,'$.thread') thread,
      json_extract(command,'$.amounts') amounts FROM solo_log WHERE game=? AND action='tribute'
      ORDER BY revision DESC LIMIT 41 OFFSET ?`).all(id,page*40);
    return {run:decode({...row,saga:JSON.parse(row.saga)}),operations,more:payments.length>40,
      payments:payments.slice(0,40).map(r=>({...r,amounts:JSON.parse(r.amounts)}))};
  }
  const since=now-days*86400000;
  const filter={all:'1',active:"r.phase NOT IN ('lost','won','replaced')",lost:"r.phase='lost'",
    won:"r.phase='won'",replaced:"r.phase='replaced'"};
  if(!Object.hasOwn(filter,phase))throw fail(400,'Неизвестный фильтр партии.');
  const rows=db.prepare(`SELECT ${fields} ${from} WHERE r.started>=? AND ${filter[phase]}
    ORDER BY r.updated DESC,r.game LIMIT 31 OFFSET ?`).all(since,page*30);
  const totals=db.prepare(`SELECT count(*) runs,count(DISTINCT owner) browsers,count(account) registered,
    count(*) FILTER(WHERE phase='replaced') replaced,count(*) FILTER(WHERE phase='won') won,
    count(*) FILTER(WHERE phase='lost') lost,count(*) FILTER(WHERE phase IN ('due','last','milestone')) pending,
    coalesce(max(json_extract(summary,'$.winters')),0) longest
    FROM solo_runs WHERE started>=?`).get(since);
  const actions=db.prepare(`SELECT CASE WHEN action='tribute' THEN coalesce(json_extract(command,'$.thread'),json_extract(command,'$.action'))
    ELSE action END kind, count(*) n FROM solo_log JOIN solo_runs USING(game) WHERE started>=? GROUP BY kind`).all(since);
  const outcomes=db.prepare(`SELECT count(*) FILTER(WHERE json_extract(j.value,'$.damage') IS NOT NULL) damaged,
    count(*) FILTER(WHERE json_extract(j.value,'$.ragnarok')) ragnaroks,
    count(*) FILTER(WHERE json_extract(j.value,'$.result')='rescued') rescued
    FROM solo_runs,json_each(saga) j WHERE started>=?`).get(since);
  // Damage applies before the three rescue turns. The bill enters saga only
  // once that grace period is resolved, and can be superseded in the meantime.
  outcomes.damaged+=db.prepare(`SELECT count(*) n FROM solo_runs WHERE started>=?
    AND json_extract(summary,'$.bill.damage.k') IS NOT NULL
    AND json_extract(summary,'$.phase') IN ('rescue','last')`).get(since).n;
  return {now,online,totals:{...totals,...outcomes},actions:Object.fromEntries(actions.map(r=>[r.kind,r.n])),
    more:rows.length>30,rows:rows.slice(0,30).map(decode)};
}
