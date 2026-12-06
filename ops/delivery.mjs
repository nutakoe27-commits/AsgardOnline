import {
  createHmac,
  createPrivateKey,
  generateKeyPairSync,
  randomUUID,
  sign,
  timingSafeEqual
} from 'node:crypto';
import { choice, digest, fail, integer, tidy, transaction } from './security.mjs';

export function providerEvent(db, ops, req, raw, secret) {
  if (!secret || secret.length < 32) throw fail(503, 'Провайдер не подключён.');
  const stamp = req.headers['x-asgard-time'],
    signature = req.headers['x-asgard-signature'];
  if (
    !/^\d{10}$/.test(stamp) ||
    Math.abs(Date.now() / 1000 - Number(stamp)) > 300 ||
    !/^[0-9a-f]{64}$/.test(signature || '')
  )
    throw fail(401, 'Подпись отклонена.');
  const mac = createHmac('sha256', secret)
    .update(stamp + '.')
    .update(raw)
    .digest();
  if (!timingSafeEqual(mac, Buffer.from(signature, 'hex'))) throw fail(401, 'Подпись отклонена.');
  const b = JSON.parse(raw);
  return transaction(db, () => {
    const provider = tidy(b.provider, 48);
    if (b.kind === 'push.pull') {
      const jobs = ops.all(
        'SELECT j.id,j.ref,p.title,p.body FROM ops_native_jobs j JOIN ops_push p ON p.id=j.id JOIN ops_native_devices d ON d.provider=j.provider AND d.ref=j.ref AND d.player=p.player WHERE j.provider=? AND j.due<=? ORDER BY j.id LIMIT 50',
        provider,
        ops.now()
      );
      for (const j of jobs) {
        j.lease = randomUUID();
        ops.run(
          'UPDATE ops_native_jobs SET lease=?,due=? WHERE id=? AND provider=? AND ref=?',
          j.lease,
          ops.now() + 60000,
          j.id,
          provider,
          j.ref
        );
      }
      return { jobs };
    }
    if (b.kind === 'push.ack') {
      ops.run(
        'DELETE FROM ops_native_jobs WHERE id=? AND provider=? AND ref=? AND lease=?',
        integer(b.id, 1, 1e15),
        provider,
        tidy(b.ref),
        tidy(b.lease)
      );
      return { ok: true };
    }
    const event = tidy(b.event),
      ref = tidy(b.ref),
      player = ops.exists(tidy(b.player));
    if (['identity', 'hardware', 'push.device', 'push.remove'].includes(b.kind)) {
      const signature = digest(JSON.stringify([b.kind, ref, player]));
      const seen = ops.get(
        'SELECT signature FROM ops_platform_receipts WHERE provider=? AND event=?',
        provider,
        event
      );
      if (seen) {
        if (seen.signature !== signature) throw fail(409, 'Конфликт события платформы.');
        return;
      }
      ops.run('INSERT INTO ops_platform_receipts VALUES(?,?,?)', provider, event, signature);
    }
    if (b.kind === 'push.device' || b.kind === 'push.remove') {
      const old = ops.get(
        'SELECT player FROM ops_native_devices WHERE provider=? AND ref=?',
        provider,
        ref
      );
      if (old && (b.kind === 'push.remove' ? old.player === player : old.player !== player))
        ops.run('DELETE FROM ops_native_jobs WHERE provider=? AND ref=?', provider, ref);
      if (b.kind === 'push.device')
        ops.run('INSERT OR REPLACE INTO ops_native_devices VALUES(?,?,?)', provider, ref, player);
      else
        ops.run(
          'DELETE FROM ops_native_devices WHERE provider=? AND ref=? AND player=?',
          provider,
          ref,
          player
        );
      return;
    }
    if (b.kind === 'hardware') {
      if (!/^[a-f0-9]{64}$/.test(ref)) throw fail(400, 'Ожидается хеш аттестованного устройства.');
      const hw = digest(provider + '/' + ref);
      ops.run('INSERT OR REPLACE INTO ops_hardware VALUES(?,?,?,?)', player, provider, hw, ops.now());
      return;
    }
    if (b.kind === 'identity') {
      const existing = ops.get(
        'SELECT player FROM ops_links WHERE platform=? AND external_id=?',
        provider,
        ref
      );
      if (existing && existing.player !== player) throw fail(409, 'Идентификатор уже привязан.');
      ops.run('INSERT OR REPLACE INTO ops_links VALUES(?,?,?)', player, provider, ref);
      ops.run(
        'INSERT INTO ops_profile(player,platform,external_id) VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET platform=excluded.platform,external_id=excluded.external_id',
        player,
        provider,
        ref
      );
      return;
    }
    const status = choice(b.status, ['pending', 'paid', 'refunded', 'chargeback', 'failed']),
      cents = integer(b.cents, 1, 100000000);
    if (!/^[A-Z]{3}$/.test(b.currency)) throw fail(400, 'Неизвестная валюта.');
    const old = ops.get('SELECT * FROM ops_payments WHERE provider=? AND ref=?', provider, ref);
    const payload = JSON.stringify({
      provider,
      ref,
      player,
      status,
      cents,
      currency: b.currency,
      risk: integer(b.risk ?? 0, 0, 100)
    });
    const duplicate = ops.get(
      'SELECT payload FROM ops_payment_events WHERE event=?',
      provider + '/' + event
    );
    if (duplicate) {
      if (duplicate.payload !== payload) throw fail(409, 'Конфликт номера события.');
      return;
    }
    if (
      old &&
      (old.player !== player ||
        old.cents !== cents ||
        old.currency !== b.currency ||
        (old.status !== status &&
          !(
            {
              pending: ['paid', 'failed', 'chargeback', 'refunded'],
              paid: ['refunded', 'chargeback'],
              refunded: ['chargeback']
            }[old.status] || []
          ).includes(status)))
    )
      throw fail(409, 'Недопустимый переход платежа.');
    const velocity = ops.get(
      'SELECT count(*) n FROM ops_payments WHERE player=? AND at>? AND ref<>?',
      player,
      ops.now() - 60000,
      ref
    ).n;
    const disputed = ops.get(
      "SELECT 1 FROM ops_payments WHERE player=? AND status='chargeback' LIMIT 1",
      player
    );
    const risk = Math.max(
      b.risk ?? 0,
      old?.risk || 0,
      status === 'chargeback' ? 100 : 0,
      velocity >= 5 ? 70 : 0,
      disputed ? 80 : 0
    );
    ops.run(
      'INSERT OR REPLACE INTO ops_payments VALUES(?,?,?,?,?,?,?,?)',
      provider,
      ref,
      player,
      status,
      cents,
      b.currency,
      risk,
      ops.now()
    );
    ops.run('INSERT INTO ops_payment_events VALUES(?,?,?)', provider + '/' + event, payload, ops.now());
  });
}
export function pushService(ops, contact = process.env.ASGARD_PUSH_CONTACT) {
  let key = ops.get("SELECT value FROM ops_keyring WHERE name='vapid'")?.value;
  if (!key) {
    key = JSON.stringify(
      generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' })
    );
    ops.run("INSERT INTO ops_keyring VALUES('vapid',?)", key);
  }
  const jwk = JSON.parse(key),
    priv = createPrivateKey({ key: jwk, format: 'jwk' }),
    pub = Buffer.concat([
      Buffer.from([4]),
      Buffer.from(jwk.x, 'base64url'),
      Buffer.from(jwk.y, 'base64url')
    ]).toString('base64url');
  const enabled = typeof contact === 'string' && /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  function subscribe(player, endpoint) {
    if (!enabled) throw fail(503, 'Web Push ещё не включён.');
    const url = new URL(tidy(endpoint, 1800));
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      url.hash ||
      !(
        url.hostname === 'fcm.googleapis.com' ||
        url.hostname === 'web.push.apple.com' ||
        /(^|\.)push\.services\.mozilla\.com$/.test(url.hostname) ||
        /(^|\.)notify\.windows\.com$/.test(url.hostname)
      )
    )
      throw fail(400, 'Служба доставки не поддерживается.');
    if (
      ops.get('SELECT count(*) n FROM ops_receivers WHERE player=?', player).n >= 10 &&
      !ops.get('SELECT 1 FROM ops_receivers WHERE endpoint=?', url.href)
    )
      throw fail(409, 'Достигнут предел подписок.');
    ops.run(
      'INSERT INTO ops_receivers VALUES(?,?) ON CONFLICT(endpoint) DO UPDATE SET player=excluded.player',
      player,
      url.href
    );
  }
  let busy = false;
  async function drain() {
    if (!enabled || busy) return;
    busy = true;
    try {
      for (const job of ops.all(
        'SELECT d.* FROM ops_delivery d JOIN ops_push p ON d.id=p.id JOIN ops_receivers r ON r.endpoint=d.endpoint AND r.player=p.player WHERE due<=? ORDER BY due LIMIT 8',
        Date.now()
      )) {
        try {
          const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
          const data =
            enc({ typ: 'JWT', alg: 'ES256' }) +
            '.' +
            enc({
              aud: new URL(job.endpoint).origin,
              exp: Math.floor(Date.now() / 1000) + 3600,
              sub: contact
            });
          const jwt =
            data +
            '.' +
            sign('sha256', Buffer.from(data), { key: priv, dsaEncoding: 'ieee-p1363' }).toString(
              'base64url'
            );
          const r = await fetch(job.endpoint, {
            method: 'POST',
            headers: { TTL: '600', Authorization: 'vapid t=' + jwt + ', k=' + pub },
            redirect: 'error',
            signal: AbortSignal.timeout(4000)
          });
          if (r.status === 410 || r.status === 404) {
            ops.run('DELETE FROM ops_receivers WHERE endpoint=?', job.endpoint);
            ops.run('DELETE FROM ops_delivery WHERE endpoint=?', job.endpoint);
            continue;
          }
          if (!r.ok) throw Error('HTTP ' + r.status);
          ops.run('DELETE FROM ops_delivery WHERE id=? AND endpoint=?', job.id, job.endpoint);
        } catch (e) {
          ops.failure('push', e.message);
          if (job.attempts >= 5)
            ops.run('DELETE FROM ops_delivery WHERE id=? AND endpoint=?', job.id, job.endpoint);
          else
            ops.run(
              'UPDATE ops_delivery SET attempts=attempts+1,due=? WHERE id=? AND endpoint=?',
              Date.now() + 30000 * 2 ** job.attempts,
              job.id,
              job.endpoint
            );
        }
      }
    } finally {
      busy = false;
    }
  }
  return { enabled, pub, subscribe, drain };
}
