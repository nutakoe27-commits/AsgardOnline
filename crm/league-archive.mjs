// Both result tables predate the CRM. The view also covers seasons recorded before real-time dates existed.
export function leagueArchive(db) {
  db.exec(`CREATE TEMP VIEW IF NOT EXISTS public_season_results AS
    WITH scores AS (
      SELECT 'classic' AS world,season,start,finish,standings FROM league_results
      UNION ALL SELECT scope,season,start,finish,standings FROM realm_results
    )
    SELECT s.world,s.season,s.standings,
      coalesce(d.title,m.title,t.title,CASE s.world WHEN 'swift' THEN 'Биврёст' ELSE 'Мидгард' END) title,
      coalesce(d.opened, c.epoch + (s.start-c.epoch)/coalesce(m.speed,t.speed,10),s.start) opened,
      coalesce(d.closed, c.epoch + (s.finish-c.epoch)/coalesce(m.speed,t.speed,10),s.finish) closed
    FROM scores s LEFT JOIN managed_worlds m ON m.id=s.world
    LEFT JOIN retired_worlds t ON t.world=s.world LEFT JOIN realm_clock c ON c.scope=s.world AND c.id=1
    LEFT JOIN season_dates d ON d.world=s.world AND d.season=s.season
    WHERE (s.world IN ('classic','swift') OR m.id IS NOT NULL OR t.public=1) AND coalesce(d.hidden,0)=0`);
  const summary =
    "world,season,title,opened,closed,json_array_length(standings) AS count,json_extract(standings,'$[0].name') AS winner,json_extract(standings,'$[0].total') AS score";
  return {
    browse(world, season, page = 0) {
      if (!Number.isSafeInteger(page) || page < 0 || page > 1000000) throw Error('Некорректная страница.');
      if (world != null) {
        const row = db
          .prepare('SELECT ' + summary + ' FROM public_season_results WHERE world=? AND season=?')
          .get(world, season);
        if (!row) throw Object.assign(Error('Сезон отсутствует в архиве.'), { status: 404 });
        const rows = db
          .prepare(
            'SELECT j.value FROM public_season_results s,json_each(s.standings) j WHERE s.world=? AND s.season=? LIMIT 25 OFFSET ?'
          )
          .all(world, season, page * 25)
          .map((r) => JSON.parse(r.value));
        return { ...row, rows, page, more: (page + 1) * 25 < row.count };
      }
      const rows = db
        .prepare(
          'SELECT ' +
            summary +
            ' FROM public_season_results ORDER BY closed DESC,world,season DESC LIMIT 26 OFFSET ?'
        )
        .all(page * 25);
      return { rows: rows.slice(0, 25), page, more: rows.length > 25 };
    },
    remove(world, season) {
      const row = this.browse(world, season);
      db.prepare(
        'INSERT INTO season_dates(world,season,opened,closed,hidden) VALUES(?,?,?,?,1) ON CONFLICT(world,season) DO UPDATE SET hidden=1'
      ).run(world, season, Math.round(row.opened), Math.round(row.closed));
      if (world === 'classic')
        db.prepare("UPDATE league_results SET standings='[]' WHERE season=?").run(season);
      else
        db.prepare("UPDATE realm_results SET standings='[]' WHERE scope=? AND season=?").run(world, season);
      return row.title;
    }
  };
}
