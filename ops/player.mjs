import { choice, fail, integer, tidy, transaction } from './security.mjs';
export function playerApi(db, ops, hall, push) {
  const { all, get, run, now } = ops;
  function worldFor(id, player) {
    if (id === 'menu') return 'menu';
    hall.realm(id, player);
    return id;
  }
  function read(player, world) {
    const channel = (ops.sanction(player, 'shadow') ? 'isolated/' : '') + world;
    const events = ops.scheduled(world);
    return {
      banners: events
        .filter((e) => ['maintenance', 'banner'].includes(e.kind))
        .map(({ kind, title, body, start, end }) => ({ kind, title, body, start, end })),
      messages: all(
        'SELECT l.*,i.claimed FROM ops_inbox i JOIN ops_letters l ON l.id=i.letter WHERE i.player=? ORDER BY (i.claimed IS NULL) DESC,l.at DESC LIMIT 80',
        player
      ).map((r) => ({ ...r, gift: JSON.parse(r.gift) })),
      offers: ops.shop(player, world),
      assets: all(
        'SELECT asset,amount FROM ops_assets WHERE player=? AND amount>0 ORDER BY asset',
        player
      ),
      chat: ops.flag('chat', player)
        ? all(
            'SELECT c.id,c.at,c.player,a.name,c.text FROM ops_chat c JOIN accounts a ON a.player=c.player WHERE channel=? ORDER BY c.id DESC LIMIT 40',
            channel
          ).reverse()
        : null,
      muted: !!ops.sanction(player, 'mute'),
      pushKey: push.enabled ? push.pub : null,
      email: get('SELECT email FROM ops_profile WHERE player=?', player)?.email || '',
      player
    };
  }
  function write(action, p, world, b) {
    return transaction(db, () => {
      if (['buy', 'claim'].includes(action) && ops.maintenance(world))
        throw fail(503, 'Идут технические работы.');
      if (action === 'claim') ops.claim(p, tidy(b.id));
      else if (action === 'buy') ops.buy(p, tidy(b.id), tidy(b.request), integer(b.cost, 0, 1e6), world);
      else if (action === 'subscribe') push.subscribe(p, b.endpoint);
      else if (action === 'email') {
        const email = String(b.email || '')
          .trim()
          .toLowerCase();
        if (email && !/^[^@\s]{1,64}@[^@\s]{1,120}\.[^@\s]{2,24}$/.test(email))
          throw fail(400, 'Проверьте адрес почты.');
        run(
          'INSERT INTO ops_profile(player,email) VALUES(?,?) ON CONFLICT(player) DO UPDATE SET email=excluded.email',
          p,
          email || null
        );
      } else if (action === 'heartbeat') {
        let zone;
        try {
          zone = new Intl.DateTimeFormat('en', { timeZone: tidy(b.zone, 80) }).resolvedOptions()
            .timeZone;
        } catch {
          zone = '—';
        }
        ops.presence(p, world, zone, integer(b.rtt, 0, 60000));
      } else if (action === 'error') {
        const message = tidy(b.message, 180);
        if (
          !get(
            "SELECT 1 FROM ops_actions WHERE player=? AND kind='client-error' AND at>? LIMIT 1",
            p,
            now() - 30000
          )
        ) {
          ops.failure('client', message);
          ops.log(p, 'client-error', world, {});
        }
      } else if (action === 'report') {
        const target = ops.exists(tidy(b.target));
        if (target === p) throw fail(400, 'Укажите другого игрока.');
        if (get('SELECT 1 FROM ops_report WHERE sender=? AND at>?', p, now() - 60000))
          throw fail(429, 'Повторите через минуту.');
        run(
          'INSERT INTO ops_report(at,sender,target,world,detail) VALUES(?,?,?,?,?)',
          now(),
          p,
          target,
          world,
          tidy(b.text, 800, 4)
        );
      } else if (action === 'chat') {
        if (!ops.flag('chat', p) || ops.sanction(p, 'mute'))
          throw fail(403, 'Отправка сообщений ограничена.');
        if (get('SELECT 1 FROM ops_chat WHERE player=? AND at>?', p, now() - 2000))
          throw fail(429, 'Подождите две секунды.');
        const text = tidy(b.text, 400);
        run(
          'INSERT INTO ops_chat(at,channel,player,text) VALUES(?,?,?,?)',
          now(),
          (ops.sanction(p, 'shadow') ? 'isolated/' : '') + world,
          p,
          text
        );
        ops.log(p, 'chat', world, { text });
      } else throw fail(404, 'Команда не найдена.');
      return { ok: true };
    });
  }
  let lastBucket = -1;
  function schedule() {
    const bucket = Math.floor(now() / 60000) * 60000;
    if (bucket !== lastBucket) {
      run(
        'INSERT OR REPLACE INTO ops_samples SELECT ?,count(*) FROM ops_presence WHERE at>=?',
        bucket,
        now() - 90000
      );
      run('DELETE FROM ops_samples WHERE bucket<?', now() - 86400000 * 7);
      run('DELETE FROM ops_connect WHERE bucket<?', now() - 86400000 * 30);
      const mismatches = all(
        `SELECT r.player,r.match FROM match_members r JOIN matches m ON m.id=r.match LEFT JOIN ops_pool p ON p.room=m.id WHERE m.started IS NULL AND coalesce(p.isolated,0)<>EXISTS(SELECT 1 FROM ops_sanction s WHERE s.player=r.player AND s.kind='shadow' AND s.revoked IS NULL AND (s.until IS NULL OR s.until>?))`,
        now()
      );
      if (mismatches.length)
        transaction(db, () => {
          for (const row of mismatches) hall.lobby('leave', row.player, { id: row.match });
        });
      lastBucket = bucket;
    }
    const events = all(
      "SELECT * FROM ops_events WHERE kind IN ('push','maintenance') AND disabled=0 AND start-notice*60000<=? AND end>?",
      now(),
      now()
    );
    for (const e of events) {
      const recipients = all(
        'SELECT DISTINCT r.player,s.world FROM (SELECT player FROM ops_receivers UNION SELECT player FROM ops_native_devices) r LEFT JOIN ops_presence s ON r.player=s.player'
      );
      for (const r of recipients)
        if (ops.forScope(e.scope, r.world || 'menu'))
          ops.push(r.player, e.title, e.body, 'event/' + e.id + '/' + e.start + '/' + r.player);
    }
  }
  return { read, write, worldFor, schedule };
}
