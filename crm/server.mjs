import {soloReport} from './solo.mjs';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { editor, midgardCrowns, midgardSpeeds, midgardWorldSettings, worldSettings, worldSpeed } from './world.mjs';
import { access, fail } from './access.mjs';
import { arrivalDays, arrivalHours } from '../public/kingdom-arrival.mjs';

const staticFiles = new Map([
  ['/', ['desk.html', 'text/html']],
  ['/desk.css', ['desk.css', 'text/css']],
  ['/create-world.mjs', ['create-world.mjs', 'text/javascript']],
  ['/release-desk.mjs', ['release-desk.mjs', 'text/javascript']],
  ['/desk.mjs', ['desk.mjs', 'text/javascript']],
]);
const cookieName = '__Host-asgard_crm';
function number(value, min, max) {
  if (
    value === null ||
    value === '' ||
    !Number.isSafeInteger(Number(value)) ||
    +value < min ||
    +value > max
  )
    throw fail(400, 'Некорректное число.');
  return +value;
}
export function startCRM({ db, hall, worlds, traffic, tutorials, releases, body, host, bind = '0.0.0.0', port = 3102 }) {
  const auth = access(db);
  const seen = db.prepare('SELECT change,world,season FROM crm_audit WHERE actor=? AND request=?');
  const insert = db.prepare(
    'INSERT INTO crm_audit(at,actor,world,season,request,change,detail) VALUES(?,?,?,?,?,?,?)',
  );
  const reply = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  };
  const getWorld = (q) => hall.crmRealm(q.get('world') || 'classic');
  const origin = 'https://' + host;
  const gameOrigin = new URL(origin);
  const hasGameDomain = gameOrigin.hostname.startsWith('admin.');
  if (hasGameDomain) gameOrigin.hostname = gameOrigin.hostname.slice(6);
  const srv = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; object-src 'none'",
    );
    try {
      if (req.headers.host !== host) throw fail(404, 'Неизвестный узел.');
      const { pathname, searchParams: q } = new URL(req.url, origin);
      if (req.method === 'GET' && staticFiles.has(pathname)) {
        const [name, type] = staticFiles.get(pathname);
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        res.end(readFileSync(new URL(name, import.meta.url)));
        return;
      }
      const token = /(?:^|;\s*)__Host-asgard_crm=([0-9a-f]{64})(?:;|$)/.exec(
        req.headers.cookie || '',
      )?.[1];
      if (req.method === 'POST') {
        if (
          req.headers.origin !== origin ||
          req.headers['content-type']?.split(';')[0] !== 'application/json'
        )
          throw fail(403, 'Запрос должен прийти из панели.');
        const input = await body(req, pathname === '/api/releases' ? 12000 : 2048);
        const setCookie = (value, age) =>
          res.setHeader(
            'Set-Cookie',
            cookieName + '=' + value + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + age,
          );
        if (pathname === '/api/login') {
          setCookie(await auth.login(input), 28800);
          reply(res, 200, { ok: true });
          return;
        }
        const user = auth.session(token);
        if (!user) throw fail(401, 'Войдите в CRM.');
        if (pathname === '/api/logout') {
          auth.logout(token);
          setCookie('', 0);
          reply(res, 200, { ok: true });
          return;
        }
        if (pathname === '/api/password') {
          setCookie(await auth.changePassword(token, input), 28800);
          reply(res, 200, { ok: true });
          return;
        }
        if (pathname === '/api/staff') {
          await auth.createStaff(token, input);
          reply(res, 201, { ok: true });
          return;
        }
        if (pathname === '/api/releases' && releases) {
          if (user.role !== 'owner') throw fail(403, 'Для изменений нужна роль владельца.');
          reply(res, 200, releases.change(user.login,input));
          return;
        }
        if (pathname === '/api/worlds') {
          if (user.role !== 'owner') throw fail(403, 'Для запуска сервера нужна роль владельца.');
          if (typeof input.request !== 'string' || !/^[a-z0-9-]{12,64}$/i.test(input.request))
            throw fail(400, 'Некорректный номер операции.');
          const prior = seen.get(user.login, input.request);
          const priorLeague = prior?.world?.startsWith('league-');
          const engine = input.engine ?? (worlds && !priorLeague ? 'kingdom' : 'league');
          if (!['kingdom', 'league'].includes(engine) || engine === 'kingdom' && !worlds)
            throw fail(400, 'Неизвестный движок публичного мира.');
          const settings = engine === 'kingdom' ? midgardWorldSettings(input) : worldSettings(input);
          const launch = { type: 'launch', ...(engine === 'kingdom' && { engine }), ...settings };
          const change = JSON.stringify(launch);
          // A retry of a pre-upgrade launch may lack only the default AI count.
          if (prior && prior.change !== change && !(engine === 'kingdom' && settings.crowns === midgardCrowns.value &&
              prior.change === JSON.stringify({ ...launch, crowns: undefined })))
            throw fail(409, 'Номер операции уже использован.');
          if (prior && engine === 'kingdom' && worlds.isRetired(prior.world))
            throw fail(410, 'Мир уже удалён. Для нового мира создайте отдельную заявку.');
          const registry = engine === 'kingdom' ? worlds : hall;
          const id = prior?.world ?? registry.createWorld(settings, (world, at) => {
            insert.run(at, user.login, world, 1, input.request, change, JSON.stringify({ name: settings.title }));
          });
          reply(res, prior ? 200 : 201, { id });
          return;
        }
        if (pathname === '/api/lifecycle') {
          if (user.role !== 'owner') throw fail(403, 'Для изменений нужна роль владельца.');
          const { world, season, request, type, speed, before, value } = input;
          if (
            typeof world !== 'string' ||
            !Number.isSafeInteger(season) ||
            season < 0 ||
            typeof request !== 'string' ||
            !/^[a-z0-9-]{12,64}$/i.test(request) ||
            !['rename', 'admissions', 'speed', 'restart', 'removeWorld', 'removeResult'].includes(type) ||
            input.confirmed !== true
          )
            throw fail(400, 'Подтвердите действие для выбранной игры.');
          const change = JSON.stringify({ type, speed, before, value });
          const prior = seen.get(user.login, request);
          if (prior && (prior.world !== world || prior.season !== season || prior.change !== change))
            throw fail(409, 'Номер операции уже занят.');
          const record = (name) =>
            insert.run(Date.now(), user.login, world, season, request, change, JSON.stringify({ name }));
          if (!prior && worlds?.adminWorld(world)) {
            worlds.lifecycle(input, record);
          } else if (!prior && type === 'admissions') {
            throw fail(400, 'Приём новых кланов меняется в карточке мира Мидгарда.');
          } else if (!prior && type === 'removeResult') {
            db.exec('SAVEPOINT remove_result');
            try {
              record(hall.archive.remove(world, season));
              db.exec('RELEASE remove_result');
            } catch (e) {
              db.exec('ROLLBACK TO remove_result; RELEASE remove_result');
              throw e;
            }
          } else if (!prior) hall.lifecycle(input, record);
          reply(res, 200, { ok: true });
          return;
        }
        if (pathname !== '/api/edit') throw fail(404, 'Страница не найдена.');
        if (user.role !== 'owner') throw fail(403, 'Для изменений нужна роль владельца.');
        const { world, season, request, type, id, field, owner, before, value } = input;
        const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
        if (
          typeof request !== 'string' ||
          !/^[a-z0-9-]{12,64}$/i.test(request) ||
          typeof world !== 'string' ||
          !Number.isSafeInteger(season) ||
          reason.length < 3 ||
          reason.length > 240
        )
          throw fail(400, 'Укажите мир, сезон и причину изменения.');
        const change = JSON.stringify({ type, id, field, owner, before, value, reason });
        const prior = seen.get(user.login, request);
        if (prior && (prior.change !== change || prior.world !== world || prior.season !== season))
          throw fail(409, 'Номер операции уже занят.');
        if (!prior && worlds?.adminWorld(world))
          throw fail(409, 'Правка отдельных игровых объектов в мирах Мидгарда недоступна.');
        if (!prior)
          hall.crmRealm(world).crmEdit({ ...input, request: user.login + ':' + request }, (detail) => {
            insert.run(Date.now(), user.login, world, season, request, change, JSON.stringify(detail));
          });
        reply(res, 200, { ok: true });
        return;
      }
      if (req.method !== 'GET') throw fail(405, 'Неизвестный метод.');
      const user = auth.session(token);
      if (!user) throw fail(401, 'Войдите в CRM.');
      let data;
      if (pathname === '/api/me') data = user;
      else if (pathname === '/api/releases' && releases)
        data = releases.report(number(q.get('before') || Number.MAX_SAFE_INTEGER, 1, Number.MAX_SAFE_INTEGER));
      else if (pathname === '/api/releases/state' && releases)
        data = releases.settings(number(q.get('revision'), 1, Number.MAX_SAFE_INTEGER));
      else if (pathname === '/api/releases/accounts' && releases)
        data = {accounts:releases.search(q.get('q') || '')};
      else if (pathname === '/api/worlds/options') {
        if (user.role !== 'owner') throw fail(403,'Для запуска сервера нужна роль владельца.');
        data = worlds ? { engine: 'kingdom', speeds: midgardSpeeds, crowns: midgardCrowns, seasonDays: arrivalDays, protectionHours: arrivalHours } :
          { speed: worldSpeed, fields: editor({}, 'world', 0).fields, builds: releases?.builds() || [] };
      }
      else if (pathname === '/api/users') data = hall.users(q.get('q') || '',number(q.get('page')||0,0,1000000));
      else if (pathname === '/api/user') data = hall.userProfile(q.get('id') || '');
      else if (pathname === '/api/solo') data = soloReport(db,traffic.onlineIn('solo'),{
        days:number(q.get('days')||7,1,90),page:number(q.get('page')||0,0,1000000),
        phase:q.get('phase')||'all',id:q.get('id')
      });
      else if (pathname === '/api/tutorial' && tutorials) data = q.has('id')
        ? tutorials.detail(number(q.get('id'),1,Number.MAX_SAFE_INTEGER))
        : tutorials.report(number(q.get('days') || 7,1,90),q.get('audience') || 'all',number(q.get('page') || 0,0,1000000));
      else if (pathname === '/api/archive') data = hall.archive.browse(q.get('world'),Number(q.get('season')),number(q.get('page')||0,0,1000000));
      else if (pathname === '/api/staff') data = { staff: auth.staff(token) };
      else if (pathname === '/api/online') data = traffic.areas();
      else if (pathname === '/api/overview') {
        const days = number(q.get('days') || 7, 1, 90);
        const report = traffic.report(days),
          since = report.series[0].day;
        const rooms = db
          .prepare(
            `SELECT count(*) total,count(CASE WHEN started IS NULL THEN 1 END) waiting,
          count(CASE WHEN started+hours*3600000>? THEN 1 END) playing,
          count(CASE WHEN created>=? THEN 1 END) created,
          count(CASE WHEN started>=? THEN 1 END) started,
          count(CASE WHEN started+hours*3600000 BETWEEN ? AND ? THEN 1 END) finished FROM matches`,
          )
          .get(report.now, since, since, since, report.now);
        const publicWorlds = [...(worlds?.adminWorlds() ?? []), ...hall.directory(null).worlds];
        data = {
          ...report,
          rooms,
          worlds: publicWorlds,
          accounts: db.prepare('SELECT count(*) n FROM accounts').get().n,
        };
      } else if (pathname === '/api/rooms') {
        const page = number(q.get('page') || 0, 0, 1000000);
        const rooms = db
          .prepare(
            `SELECT id,title,hours,started,created,(SELECT count(*) FROM match_members AS m WHERE m.match=r.id) members
          FROM matches AS r ORDER BY created DESC,id LIMIT 26 OFFSET ?`,
          )
          .all(page * 25);
        data = { rooms: rooms.slice(0, 25), more: rooms.length > 25, now: Date.now() };
      } else if (pathname === '/api/world') {
        const worldId = q.get('world') || 'classic';
        const managed = worlds?.adminWorld(worldId);
        const type = q.get('type') || 'world';
        if (!['world', 'house', 'city', 'unit'].includes(type)) throw fail(400, 'Неизвестный тип.');
        if (managed) {
          if (type !== 'world') throw fail(409, 'Участники Мидгарда доступны в сводке сезона.');
          const search = (q.get('q') ?? '').trim().toLocaleLowerCase('ru').slice(0, 80);
          const page = number(q.get('page') || 0, 0, 1e6);
          const players = managed.players.filter(({ name }) => name.toLocaleLowerCase('ru').includes(search));
          data = { ...managed, players: players.slice(page * 25, page * 25 + 25), morePlayers: players.length > (page + 1) * 25,
            ...(hasGameDomain && { publicUrl: new URL(managed.play, gameOrigin).href }) };
        } else {
          const id = q.has('id') ? number(q.get('id'), 0, 1e12) : type === 'world' ? 0 : null;
          data = getWorld(q).crmView(type, id, (q.get('q') || '').trim().toLowerCase().slice(0, 80),
            number(q.get('page') || 0, 0, 1e6), number(q.get('house') || 0, 0, 1000));
        }
        data.online = traffic.onlineIn(worldId);
      } else if (pathname === '/api/audit') {
        const cursor = number(q.get('before') || Number.MAX_SAFE_INTEGER, 1, Number.MAX_SAFE_INTEGER);
        const rows = db
          .prepare('SELECT a.*,m.title AS worldTitle FROM crm_audit a LEFT JOIN managed_worlds m ON m.id=a.world WHERE a.id<? ORDER BY a.id DESC LIMIT 51')
          .all(cursor);
        data = {
          more: rows.length > 50,
          rows: rows
            .slice(0, 50)
            .map(({ change, detail, ...row }) => ({
              ...row,
              ...JSON.parse(change),
              ...JSON.parse(detail),
              entry: row.id,
            })),
        };
      } else throw fail(404, 'Страница не найдена.');
      reply(res, 200, data);
    } catch (e) {
      if (e.code?.startsWith('ERR_SQLITE')) {
        console.error('CRM database error', e.code);
        reply(res, 503, { error: 'База временно недоступна. Повторите операцию позже.' });
      } else reply(res, e.status || 400, { error: e.message });
    }
  });
  srv.listen(port, bind);
  return srv;
}
