import {soloStore,soloOwner} from './solo-store.mjs';
import {startCRM} from './crm/server.mjs';
import {tutorialStore} from './crm/tutorial.mjs';
import {trafficStore} from './crm/traffic.mjs';
import http from 'node:http';
import {releaseStore} from './crm/releases.mjs';
import {assetType,buildFile} from './crm/release-builds.mjs';
import {hallStore, problem} from './hall-store.mjs';
import {seasonService} from './league-store.mjs';
import {lobbyWorlds, MIDGARD} from './lobby-worlds.mjs';
import {lobbyAccount,landingCheckpoints} from './lobby-account.mjs';
import {SIZE} from './public/league-map.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID, randomBytes,createHash} from 'node:crypto';
import {mkdirSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {world,loadWorld,settle,send,regroup,scoutCity,train,upgrade,foundVillage,improveVillage,advance,view} from './simulation.mjs';
import {campaign,join as joinCampaign,act,elapse,snapshot} from './campaign.mjs';
import {settlements} from './public/terrain.mjs';

const dir=process.env.ASGARD_DATA || fileURLToPath(new URL('./data/',import.meta.url));
mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(join(dir,'world.sqlite'));
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS world (id INTEGER PRIMARY KEY, state TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, player TEXT NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS campaigns (id TEXT PRIMARY KEY, state TEXT NOT NULL)');
const releaseRoot=join(dir,'releases');
const releases=releaseStore(db,releaseRoot,fileURLToPath(new URL('./public/',import.meta.url)),process.env.ASGARD_BUILD_REF);
const hall=hallStore(db,()=>seasonService(db,Date.now,undefined,{engineFor:releases.engine}),Date.now,releases);
const worlds=lobbyWorlds(db,hall,Date.now,{
  [MIDGARD]:process.env.ASGARD_MIDGARD_START,
  'kingdom-north':process.env.ASGARD_NORTH_START,
});
const lobbyAccounts=lobbyAccount(db,{hall,worlds});
const landing=landingCheckpoints(db);
const traffic=trafficStore(db);
const tutorials=tutorialStore(db);
const solo=soloStore(db);
const readCampaign=db.prepare('SELECT state FROM campaigns WHERE id=?');
const writeCampaign=db.prepare('INSERT OR REPLACE INTO campaigns VALUES(?,?)');
db.exec('CREATE TABLE IF NOT EXISTS league_recovery (player TEXT PRIMARY KEY, proof TEXT UNIQUE NOT NULL)');
function newSession(res,player=randomUUID()){
  const key=randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES(?,?)').run(digest(key),player);
  const secure=process.env.ASGARD_SECURE_COOKIE==='1'?'; Secure':'';
  res.setHeader('Set-Cookie','asgard='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000'+secure);
  return player;
}
function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = work();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
const saved=db.prepare('SELECT state FROM world WHERE id=1').get();
const w=saved?loadWorld(JSON.parse(saved.state)):world();
const write=db.prepare('INSERT OR REPLACE INTO world VALUES(1,?)');
const save=()=>write.run(JSON.stringify(w));
const digest=s=>createHash('sha256').update(s).digest('hex');
const entries=new Map([['/','menu.html'],['/lobby','menu.html'],['/play','league.html'],['/kingdom','kingdom.html'],['/chronicles','campaign.html'],['/saga','index.html']]);
const lookupAccount=db.prepare('SELECT player FROM sessions JOIN accounts USING(player) WHERE token=?');
const lookupSession=db.prepare('SELECT player FROM sessions WHERE token=?');
function clientRelease(req) {
  const token=/(?:^|; *)asgard=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  return releases.forPlayer(token && lookupAccount.get(digest(token))?.player).id;
}
function json(res,status,data) {
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
function point(x){return Number.isSafeInteger(x)&&Math.abs(x)<=1000000;}
function kingdomInteger(query,key,min,max) {
  const raw=query.get(key);
  if(raw===null)return undefined;
  const value=Number(raw);
  if(!/^\d+$/.test(raw)||!Number.isSafeInteger(value)||value<min||value>max)
    throw problem(400,'Некорректные координаты, масштаб или версия карты.');
  return value;
}
function kingdomViewport(query,conditional) {
  const center=kingdomInteger(query,'center',0,SIZE*SIZE-1);
  const radius=kingdomInteger(query,'radius',4,20)??12;
  const revision=conditional&&center!==undefined&&query.has('radius')?
    kingdomInteger(query,'revision',0,Number.MAX_SAFE_INTEGER):undefined;
  const north=query.get('north');
  return {center,radius,revision,hub:query.get('hub')==='1',
    ...(/^north-[0-9]{1,4}-[a-z]{1,16}$/.test(north) && {north})};
}
async function body(req,limit=2048) {
  const parts=[];
  let size=0;
  for await(const part of req){
    size+=part.length;
    if(size>limit)throw problem(413,'Слишком большой запрос.');
    parts.push(part);
  }
  const input=JSON.parse(Buffer.concat(parts).toString('utf8')||'{}');
  if(!input || typeof input!=='object' || Array.isArray(input))throw problem(400,'Некорректные данные.');
  return input;
}
const server=http.createServer(async(req,res)=>{
  try {
    const u=new URL(req.url,'http://localhost');
    if(u.pathname==='/api/visit' || u.pathname==='/api/tutorial-progress'){
      if(req.method!=='POST' || req.headers['content-type']?.split(';')[0]!=='application/json' ||
        !req.headers.origin || new URL(req.headers.origin).host!==req.headers.host) throw problem(403,'Запрос с другого сайта.');
      const visitor=traffic.visitor(req.headers.cookie);
      if(!visitor && u.pathname==='/api/tutorial-progress') throw problem(403,'Для записи нужен идентификатор посещения.');
      if(visitor){
        const input=await body(req);
        const token=(req.headers.cookie||'').match(/(?:^|; *)asgard=([a-f0-9]{64})(?:;|$)/)?.[1];
        const actor=token && lookupAccount.get(digest(token))?.player;
        if(u.pathname==='/api/tutorial-progress'){
          tutorials.record(visitor, actor || null, input);
          res.writeHead(204,{'Cache-Control':'no-store'});res.end();return;
        }
        let area=input.area;
        if(!(area==='solo' && solo.has(soloOwner(req.headers.cookie))) && !['hall','archive','training'].includes(area) && !hall.isPublic(area) && !(actor && worlds.hasPlayer(area,actor)) &&
            !(actor && typeof area==='string' && area.length===36 && db.prepare('SELECT 1 FROM match_members WHERE match=? AND player=?').get(area,actor))) area='hall';
        traffic.record(visitor,input.source,area,actor || null,new URL(req.headers.origin).hostname);
      }
      res.writeHead(204,{'Cache-Control':'no-store'});res.end();return;
    }
    if(req.method==='GET'&&u.pathname==='/rules-notices.txt'){
      const notices = ['NOTICE.txt', 'emblem-credits.txt', 'MPL-2.0.txt'];
      res.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8'});
      res.end(notices.map(file => readFileSync(new URL('./reference/' + file, import.meta.url), 'utf8')).join('\n'));
      return;
    }
    if(req.method==='GET' && u.pathname==='/_release-notice.mjs'){
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'});
      res.end(readFileSync(new URL('./crm/release-notice.mjs',import.meta.url)));return;
    }
    if(req.method==='GET' && u.pathname==='/api/release'){
      json(res,200,{build:clientRelease(req)});return;
    }
    if(req.method==='GET' && !u.pathname.startsWith('/api/')){
      if(u.pathname==='/' && u.searchParams.has('mode')){
        const oldMode=u.searchParams.get('mode');
        u.searchParams.delete('mode');
        if(oldMode==='practice' && !u.searchParams.has('training')) u.searchParams.set('training','1');
        res.writeHead(302,{'Location':'/'+u.search,'Cache-Control':'no-store'});
        res.end();
        return;
      }
      const fixed=/^\/_build\/([0-9a-f]{32})\/(.+)$/.exec(u.pathname);
      const entry=entries.get(u.pathname);
      const id=fixed ? fixed[1] : clientRelease(req);
      const files=releases.names(id);
      const file=u.pathname==='/' && (u.searchParams.has('training') || u.searchParams.get('view')==='encyclopedia') ? 'league.html' :
        u.pathname==='/' && u.searchParams.has('legacy') && files?.has('legacy-menu.html') ? 'legacy-menu.html' :
        entry || fixed?.[2] || u.pathname.slice(1);
      // North AI runs on Node only. Keep it out of both current and pinned asset URLs.
      const serverOnly = /^north-.*\.mjs$/.test(file) && !['north-map.mjs','north-ui.mjs'].includes(file);
      if(serverOnly || !files?.has(file) || (!entry && assetType(file)==='text/html')){json(res,404,{});return;}
      const type=assetType(file);
      if(entry && !traffic.visitor(req.headers.cookie))
        res.setHeader('Set-Cookie',traffic.cookie()+(process.env.ASGARD_SECURE_COOKIE==='1'?'; Secure':''));
      let contents;
      try { contents=buildFile(releaseRoot,id,file,files); }
      catch (error) {
        console.error('Cannot read release asset',id,file,error.code);
        json(res,503,{error:'Файл сборки временно недоступен.'});return;
      }
      if(!fixed)res.setHeader('Vary','Cookie');
      res.writeHead(200,{'Content-Type':type.startsWith('text/') ? type+'; charset=utf-8' : type,
        'X-Asgard-Release':id,'X-Content-Type-Options':'nosniff',
        'Cache-Control':entry?'private, no-store':fixed?'public, max-age=31536000, immutable':'no-cache'});
      res.end(contents);return;
    }
    if(u.pathname==='/api/solo'){
      let owner=soloOwner(req.headers.cookie);
      const q=u.searchParams;
      const options={...kingdomViewport(q,false),summary:q.get('summary')==='1'};
      if(req.method==='GET'){
        if(!owner) {
          const cookie='asgard_solo='+randomBytes(32).toString('hex');
          res.setHeader('Set-Cookie',cookie+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000'+
            (process.env.ASGARD_SECURE_COOKIE==='1'?'; Secure':''));
          owner=soloOwner(cookie);
        }
        if(q.has('transfer'))options.transfer=q.get('transfer');
        if(q.has('plan'))Object.assign(options,{plan:q.get('plan'),city:kingdomInteger(q,'city',0,SIZE*SIZE-1),tile:kingdomInteger(q,'tile',0,SIZE*SIZE-1)});
        if(q.has('inspect')) Object.assign(options,{inspect:true,tile:kingdomInteger(q,'tile',0,SIZE*SIZE-1)});
        if(q.has('preview')) Object.assign(options,{preview:true,unit:q.get('unit'),target:q.get('target')});
        json(res,200,solo.get(owner,options));return;
      }
      if(req.method!=='POST') throw problem(405,'Некорректный метод.');
      if(req.headers['sec-fetch-site']==='cross-site'||req.headers['content-type']?.split(';')[0]!=='application/json' ||
        (req.headers.origin && new URL(req.headers.origin).host!==req.headers.host)) throw problem(403,'Запрос с другого сайта.');
      if(!owner) throw problem(401,'Откройте одиночную игру в меню и разрешите файлы cookie.');
      const input=await body(req,8192);
      const token=/(?:^|; *)asgard=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
      json(res,200,solo.post(owner,input,options,token ? lookupAccount.get(digest(token))?.player??null : null));return;
    }
    const campaignAPI=['/api/campaign/session','/api/campaign/state','/api/campaign/order'].includes(u.pathname);
    const kingdomAPI=['/api/kingdom/session','/api/kingdom/state','/api/kingdom/order','/api/kingdom/preview','/api/kingdom/inspect','/api/kingdom/archive','/api/kingdom/leaders'].includes(u.pathname);
    const seasonAPI=['/api/season/session','/api/season/state','/api/season/order','/api/season/ranking','/api/season/recovery','/api/season/restore','/api/season/preview','/api/season/production','/api/season/supplies','/api/season/claim-task'].includes(u.pathname);
    const hallAPI=['/api/hall','/api/hall/archive','/api/hall/leaders','/api/account/profile','/api/account/supplies','/api/account/visit','/api/account/register','/api/account/login','/api/account/logout','/api/lobby/create','/api/lobby/join','/api/lobby/start','/api/lobby/leave','/api/lobby/room','/api/lobby/rooms','/api/lobby/presets','/api/lobby/ready','/api/lobby/update','/api/lobby/preset-save','/api/lobby/preset-delete'].includes(u.pathname);
    const worldAPI=['/api/lobby-world/catalogue','/api/lobby-world/preregister'].includes(u.pathname);
    const accountAPI=/^\/api\/lobby-account\/(profile|settings|cosmetics|public|rankings|security|landing)$/.test(u.pathname);
    if(!hallAPI && !seasonAPI && !campaignAPI && !kingdomAPI && !worldAPI && !accountAPI && u.pathname!='/api/session' && u.pathname!='/api/world' && u.pathname!='/api/order'){json(res,404,{});return;}
    if(req.method==='POST' && (req.headers['sec-fetch-site']==='cross-site'||req.headers['content-type']?.split(';')[0]!=='application/json')){json(res,403,{});return;}
    const token=(req.headers.cookie||'').match(/(?:^|; *)asgard=([a-f0-9]{64})(?:;|$)/)?.[1];
    let me=token && lookupSession.get(digest(token))?.player;
    if(worldAPI || accountAPI){
      const kind=u.pathname.split('/').pop();
      const account=hall.account(me);
      if(worldAPI && kind==='catalogue' && req.method==='GET'){
        const catalogue=worlds.catalogue(account ? me : null);
        json(res,200,{...catalogue,landing:landing.read(account ? me : null),appearance:account ? lobbyAccounts.appearance?.(me) : undefined});return;
      }
      if(accountAPI && kind==='landing' && req.method==='GET'){
        json(res,200,landing.read(account ? me : null,true));return;
      }
      if(!account && !(accountAPI && req.method==='GET' && ['public','rankings'].includes(kind)))
        throw problem(401,'Войдите в игровой аккаунт.');
      if(worldAPI && kind==='preregister' && req.method==='POST'){
        json(res,200,worlds.preregister(me,await body(req)));return;
      }
      if(accountAPI && req.method==='GET'){
        json(res,200,await lobbyAccounts.read(kind,me,u.searchParams));return;
      }
      if(accountAPI && kind==='landing' && req.method==='POST'){
        const checkpoint=await body(req,512*1024);
        if(lookupSession.get(digest(token))?.player!==me)throw problem(401,'Сессия истекла.');
        json(res,200,landing.write(me,checkpoint));return;
      }
      if(accountAPI && req.method==='POST'){
        json(res,200,await lobbyAccounts.write(kind,me,await body(req),token && digest(token)));return;
      }
      throw problem(405,'Неверный метод.');
    }
    if(kingdomAPI){
      const kind=u.pathname.split('/').pop();
      if(req.method!==(['state','preview','inspect','archive','leaders'].includes(kind)?'GET':'POST'))throw problem(405,'Неверный метод.');
      const id=u.searchParams.get('world') ?? MIDGARD;
      // Resolve the world after the last await. A CRM deletion may happen during upload.
      const input=kind==='order'?await body(req):undefined;
      if(kind==='archive'){
        if(!hall.account(me))throw problem(401,'Войдите в игровой аккаунт.');
        json(res,200,worlds.archiveFor(id,me));return;
      }
      const kingdom=worlds.realm(id,me);
      if(kind==='leaders'){json(res,200,kingdom.leaders());return;}
      const account=hall.account(me);
      if(!account)throw problem(401,'Войдите в игровой аккаунт.');
      const viewport=['session','order','state'].includes(kind)?kingdomViewport(u.searchParams,kind==='state'):undefined;
      const result=kind==='session'?worlds.enter(kingdom,id,me,account.name,viewport):
        kind==='order'?kingdom.order(me,input,viewport):
        kind==='inspect'?kingdom.inspect(me,kingdomInteger(u.searchParams,'tile',0,SIZE*SIZE-1)):
        kind==='preview'?kingdom.preview(me,u.searchParams.get('unit'),u.searchParams.get('target')):kingdom.state(me,viewport);
      res.setHeader('X-Asgard-Time',String(Date.now()));
      if(kind==='state'&&result===null){res.writeHead(304,{'Cache-Control':'no-store'});res.end();return;}
      if(kind==='session'||(u.searchParams.get('visit')==='1'&&['state','order'].includes(kind)))
        worlds.record(me,id,result.season,result.house.events[0]?.id ?? 0,kind==='session');
      json(res,200,result);return;
    }
    if(hallAPI){
      if(u.pathname==='/api/hall/archive'){
        if(req.method!=='GET')throw problem(405,'Требуется GET.');
        const q=u.searchParams;
        json(res,200,hall.archive.browse(q.get('world'),Number(q.get('season')),Number(q.get('page'))));return;
      }
      if(u.pathname==='/api/hall/leaders'){
        if(req.method!=='GET')throw problem(405,'Требуется GET.');
        json(res,200,hall.leaders(u.searchParams.get('world')||'classic'));return;
      }
      if(['/api/account/profile','/api/account/supplies','/api/account/visit'].includes(u.pathname)){
        if(!hall.account(me))throw problem(401,'Войдите в игровой аккаунт.');
        const visit=u.pathname.endsWith('/visit');
        if(req.method!==(visit?'POST':'GET'))throw problem(405,'Неверный метод.');
        if(visit)hall.visit(me);
        json(res,200,visit?{ok:true}:u.pathname.endsWith('/supplies')?hall.supplyDesk(me):hall.profile(me));return;
      }
      if(u.pathname==='/api/hall'){
        if(req.method!=='GET')throw problem(405,'Требуется GET.');
        const directory=hall.directory(hall.account(me)?me:null);
        if(worlds.isRetired(MIDGARD))directory.midgardRetired=true;
        json(res,200,directory);return;
      }
      if(['/api/lobby/rooms','/api/lobby/room','/api/lobby/presets'].includes(u.pathname)){
        if(req.method!=='GET')throw problem(405,'Требуется GET.');
        if(!hall.account(me))throw problem(401,'Войдите в аккаунт.');
        const kind=u.pathname.split('/').pop();
        json(res,200,kind==='rooms'?hall.roomDirectory(me):
          kind==='room'?hall.roomDetails(me,u.searchParams.get('id')):hall.lobbyPresets(me));return;
      }
      if(req.method!=='POST')throw problem(405,'Требуется POST.');
      const input=await body(req);
      const action=u.pathname.split('/').pop();
      if(action==='register'||action==='login'){
        if(action==='register' && hall.account(me))throw problem(409,'Сначала выйдите из текущего аккаунта.');
        const identity=await hall.credentials(action,input);
        let accountPlayer=identity.player;
        transaction(() => {
          if(action==='register'){
            let player=me||randomUUID();
            if(input.key){
              if(typeof input.key!=='string' || input.key.length!==32)throw problem(400,'Неверный ключ прежнего дома.');
              const saved=db.prepare('SELECT player FROM league_recovery WHERE proof=?').get(digest(input.key));
              if(!saved || hall.account(saved.player))throw problem(400,'Неверный ключ прежнего дома.');
              player=saved.player;
            }
            hall.register(player,identity);
            landing.register(player,Boolean(input.key));
            accountPlayer=player;
            hall.visit(player);
            newSession(res,player);
          }else{
            if(token)db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
            newSession(res,identity.player);
            hall.visit(identity.player);
          }
        });
        json(res,200,{name:identity.name,build:releases.forPlayer(accountPlayer).id,landing:landing.read(accountPlayer)});return;
      }
      if(action==='logout'){
        if(token)db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
        res.setHeader('Set-Cookie','asgard=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+(process.env.ASGARD_SECURE_COOKIE==='1'?'; Secure':''));
        json(res,200,{ok:true});return;
      }
      if(!hall.account(me))throw problem(401,'Войдите в аккаунт.');
      const room=transaction(() => hall.lobby(action,me,input));
      json(res,200,room);return;
    }
    if(seasonAPI){
      const kind=u.pathname.split('/').pop();
      if(req.method!==(['state','ranking','preview','production','supplies'].includes(kind)?'GET':'POST')){json(res,405,{});return;}
      const world=u.searchParams.get('world') ?? 'classic';
      if(kind==='recovery' || kind==='restore')throw problem(410,'Привязать прежний ключ дома можно при регистрации в главном меню.');
      if(!hall.account(me) && !(kind==='ranking' && hall.isPublic(world)))
        throw problem(401,'Войдите в аккаунт через главное меню.');
      const input=['order','claim-task'].includes(kind)?await body(req):null;
      const seasons=hall.realm(world,me);
      if(kind==='ranking'){
        const num=Number(u.searchParams.get('season')||0),page=Number(u.searchParams.get('page')||1);
        if(!Number.isSafeInteger(num)||!Number.isSafeInteger(page))throw Error('Некорректный номер страницы или сезона.');
        json(res,200,seasons.ranking(num,page));return;
      }
      if(kind==='claim-task'){
        json(res,200,seasons.claimTask(me,input));return;
      }
      if(kind==='production'){
        const city=u.searchParams.get('city');
        if(!city || !/^\d+$/.test(city))throw Error('Выберите свой город.');
        json(res,200,seasons.production(me,Number(city),u.searchParams.get('name')));return;
      }
      if(kind==='supplies'){
        const city=u.searchParams.get('city');
        if(!city || !/^\d+$/.test(city))throw Error('Выберите свой город.');
        json(res,200,seasons.citySupplies(me,Number(city)));return;
      }
      if(kind==='preview'){
        const via=u.searchParams.getAll('via').map(k=>/^\d+$/.test(k)?Number(k):NaN);
        json(res,200,seasons.preview(me,Number(u.searchParams.get('id')),Number(u.searchParams.get('k')),u.searchParams.get('kind'),via,Number(u.searchParams.get('escort')||0)));return;
      }
      const hex=u.searchParams.has('center')?Number(u.searchParams.get('center')):null;
      const snapshot=kind==='order'?seasons.order(me,input):seasons.view(me,hex,Number(u.searchParams.get('radius')||11));
      if(kind==='session'){
        hall.visit(me);
        worlds.record(me,world,seasons.summary(me).season.number);
      }
      json(res,200,snapshot);return;
    }
    if(campaignAPI){
      const kind=u.pathname.split('/').pop();
      if(req.method!==(kind==='state'?'GET':'POST')){json(res,405,{});return;}
      const mode=u.searchParams.get('mode')??'shared';
      if(!['shared','practice'].includes(mode))throw Error('Неизвестный мир.');
      const order=kind==='order'?await body(req):null;
      if(!me && kind!=='session'){json(res,401,{error:'Войдите в мир.'});return;}
      db.exec('BEGIN');
      try{
        if(!me)me=newSession(res);
        const id=mode==='shared'?'north':'practice/'+me, row=readCampaign.get(id),now=Date.now();
        const game=row?JSON.parse(row.state):campaign(now,mode==='practice');
        const checkpoint=now-game.time>=60000;
        elapse(game,now);
        if(kind==='session')joinCampaign(game,me);
        else if(!game.players[me])throw Error('Войдите в выбранный мир.');
        if(kind==='order')act(game,me,order);
        const result=snapshot(game,me);
        if(kind!=='state'||checkpoint)writeCampaign.run(id,JSON.stringify(game));
        db.exec('COMMIT');json(res,200,result);return;
      }catch(e){db.exec('ROLLBACK');throw e;}
    }
    advance(w,Date.now());
    if(req.method==='POST' && u.pathname==='/api/session'){
      if(!me || !w.players[me]){
        db.exec('BEGIN');
        try{
          if(!me)me=newSession(res);
          settle(w,me,'Дом '+Object.keys(w.players).length);save();db.exec('COMMIT');
        }catch(e){db.exec('ROLLBACK');throw e;}
      }
      const home=Object.values(w.regions).flat().find(c=>c.owner===me);
      json(res,200,{rx:home?.rx??0,ry:home?.ry??0});return;
    }
    if(!me||!w.players[me]){json(res,401,{error:'Требуется вход в мир.'});return;}
    let rx=Number(u.searchParams.get('x')||0),ry=Number(u.searchParams.get('y')||0);
    if(!point(rx)||!point(ry))throw Error('Координаты за пределами карты.');
    const radius=u.searchParams.get('near')==='1'?1:0;
    const focusText=u.searchParams.get('focus');
    const focus=focusText===null?null:focusText.split(',').map(Number);
    if(focus && (focus.length!==2 || !focus.every(point) || focus.join(',')!==focusText)) throw Error('Некорректные координаты владения.');
    if(req.method==='POST' && u.pathname==='/api/order'){
      const order=await body(req);
      advance(w,Date.now());
      if(order.action==='march'){
        const parts=String(order.to).split(':').map(Number);
        if(parts.length!==3||!point(parts[0])||!point(parts[1])||!Number.isInteger(parts[2])||parts[2]<0||parts.join(':')!==order.to)throw Error('Неизвестная цель.');
        const known=Object.values(w.regions).flat().find(c=>c.id===order.from);
        if(!known||known.owner!==me)throw Error('Выберите своё поселение.');
        const key=parts[0]+','+parts[1];
        const sites=w.regions[key]??settlements(parts[0],parts[1],w.seed);
        if (!sites.some(site=>site.id===order.to)) throw Error('На этом участке нет владения.');
        send(w,me,order.from,order.to,order.percent,sites);
        w.regions[key]=sites;
      }else if(order.action==='scout') scoutCity(w,me,order.city);
      else if(order.action==='regroup') regroup(w,me,order.city,order.percent);
      else if(order.action==='train') train(w,me,order.skill);
      else if(order.action==='upgrade') upgrade(w,me,order.city);
      else if(order.action==='found') foundVillage(w,me,order.city,order.slot);
      else if(order.action==='improve') improveVillage(w,me,order.city,order.building);
      else if(order.action==='resettle') {const c=settle(w,me,w.players[me].name);rx=c.rx;ry=c.ry;}
      else throw Error('Неизвестный приказ.');
      save();
    } else if(req.method!=='GET'||u.pathname!=='/api/world'){json(res,405,{});return;}
    json(res,200,view(w,me,rx,ry,radius,focus));
  }catch(e){json(res,e.status || 400,{error:e instanceof SyntaxError?'Некорректные данные.':e.message});}
});
const crm=process.env.ASGARD_CRM_HOST ? startCRM({db,hall,worlds,traffic,tutorials,releases,body,host:process.env.ASGARD_CRM_HOST,
  port:Number(process.env.ASGARD_CRM_PORT || 3102), bind:process.env.HOST || '0.0.0.0'}) : null;
const timer=setInterval(()=>{advance(w,Date.now());save();hall.maintain();traffic.maintain();tutorials.maintain();},5000);
const kingdomTimer=setInterval(()=>{
  try { worlds.maintain(); }
  catch(error) { console.error('Kingdom maintenance failed',error); }
},5000);
server.listen(Number(process.env.PORT||3000),process.env.HOST||'0.0.0.0',()=>console.log('Asgard Online on port '+server.address().port));
let closing=false;
function shutdown() {
  if(closing)return;
  closing=true;
  clearInterval(timer);
  clearInterval(kingdomTimer);
  worlds.checkpoint();
  hall.checkpoint();
  advance(w,Date.now());
  save();
  crm?.close();
  server.close();
  // Browsers can keep an unused preconnected socket open during a deployment.
  setTimeout(()=>{server.closeAllConnections();crm?.closeAllConnections();},1800).unref();
}
for(const sig of ['SIGINT','SIGTERM']) process.on(sig,shutdown);
