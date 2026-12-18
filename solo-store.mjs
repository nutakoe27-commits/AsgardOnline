import {convert363} from './hex-migrate.mjs';
import {randomUUID, randomInt, createHash} from 'node:crypto';
import {deflateSync, inflateSync} from 'node:zlib';
import {problem} from './hall-store.mjs';
import {townPreview,createTownWorld, upgradeSolo, createSoloWorld, soloChanges, soloOrder, soloAdvance, soloView, soloInspect, soloPreview} from './solo-engine.mjs';
import {tributeCommand, tributeView} from './public/tribute-rules.mjs';
import {cityInfluence} from './public/kingdom-engine.mjs';
import {indexKingdom, ownedCities, ownedCompanies, ownedOutposts} from './public/kingdom-index.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const conflict = () => problem(409,'Партия изменилась. Обновите состояние перед подтверждением.');
const empty = {gameId:null, revision:0};
const version = 1;

// A separate browser credential survives sign-in, sign-out and a change of account.
// No public seat, kingdom service timer or league score is associated with this save.
export function soloOwner(cookie) {
  const key = /(?:^|; *)asgard_solo=([a-f0-9]{64})(?:;|$)/.exec(cookie || '')?.[1];
  return key ? hash(key) : null;
}

function describe(world) {
  const t = tributeView(world), id = world.solo.player, house = world.houses[id];
  const cities = ownedCities(world,id);
  return {
    name:world.cities[house.capital]?.name || 'Мидгард', seed:world.solo.seed,
    year:t.year, turn:t.turn, phase:t.phase, anger:t.anger, winters:t.winters,
    threads:t.threads, bill:t.bill, remainingTurns:t.remainingTurns, shortage:t.shortage, glory:t.glory,
    settlements:cities.length, population:cities.reduce((sum,c)=>sum+c.population,0),
    companies:ownedCompanies(world,id).length, outposts:ownedOutposts(world,id).length,
    balance:t.balance, version
  };
}
function step(world, action, command, changes) {
  if(action==='migrate'){
    const result=convert363(world,command.pins);
    if(!result.report?.complete)throw problem(409,result.report?.message||'Перенос не требуется.');
    Object.assign(world,result.world);indexKingdom(world,cityInfluence);
  }else if (action==='turn') soloAdvance(world,changes);
  else if (action==='order') soloOrder(world,command);
  else if (action==='tribute') tributeCommand(world,command);
  else throw problem(400,'Неизвестное действие.');
}

export function soloStore(db, clock=Date.now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS solo_363_backup (
      game TEXT PRIMARY KEY, owner TEXT NOT NULL, revision INTEGER NOT NULL, state BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS solo_runs (
      game TEXT PRIMARY KEY, owner TEXT NOT NULL, account TEXT, started INTEGER NOT NULL, updated INTEGER NOT NULL,
      revision INTEGER NOT NULL, phase TEXT NOT NULL, summary TEXT NOT NULL, saga TEXT NOT NULL, state BLOB
    );
    CREATE UNIQUE INDEX IF NOT EXISTS solo_slot ON solo_runs(owner) WHERE state IS NOT NULL;
    CREATE INDEX IF NOT EXISTS solo_recent ON solo_runs(started DESC);
    CREATE INDEX IF NOT EXISTS solo_history ON solo_runs(owner,updated DESC);
    CREATE TABLE IF NOT EXISTS solo_log (
      owner TEXT NOT NULL, request TEXT NOT NULL, fingerprint TEXT NOT NULL, game TEXT NOT NULL, revision INTEGER NOT NULL,
      at INTEGER NOT NULL, action TEXT NOT NULL, command TEXT NOT NULL,
      PRIMARY KEY(owner,request), UNIQUE(game,revision)
    );
  `);
  const backup=db.prepare('SELECT revision,state FROM solo_363_backup WHERE game=? AND owner=?');
  const archive=db.prepare('INSERT OR REPLACE INTO solo_363_backup(game,owner,revision,state) SELECT game,owner,revision,state FROM solo_runs WHERE game=? AND owner=? AND state IS NOT NULL');
  const current = db.prepare('SELECT game gameId, revision, summary FROM solo_runs WHERE owner=? AND state IS NOT NULL');
  const read = db.prepare('SELECT state FROM solo_runs WHERE owner=? AND game=? AND state IS NOT NULL');
  const journal = db.prepare('SELECT action,command FROM solo_log WHERE game=? ORDER BY revision');
  const receipt = db.prepare('SELECT game, fingerprint FROM solo_log WHERE owner=? AND request=?');
  const log = db.prepare('INSERT INTO solo_log VALUES(?,?,?,?,?,?,?,?)');
  const start = db.prepare("INSERT INTO solo_runs VALUES(?,?,?,?,?,0,'playing','{}','[]',NULL)");
  const retire = db.prepare(`UPDATE solo_runs SET state=NULL, phase=CASE WHEN phase IN ('won','lost') THEN phase ELSE 'replaced' END
    WHERE owner=? AND state IS NOT NULL`);
  const save = db.prepare('UPDATE solo_runs SET revision=?, updated=?, phase=?, summary=?, saga=?, state=? WHERE game=? AND owner=?');
  function restore(owner,slot) {
    const world = JSON.parse(inflateSync(read.get(owner,slot.gameId).state).toString());
    if(world.solo?.version!==version || world.tribute?.balance!==1 || world.revision!==slot.revision)
      throw problem(409,'Сохранение требует совместимой версии игры.');
    upgradeSolo(world);
    indexKingdom(world,cityInfluence);
    return world;
  }
  function snapshot(world,gameId,options,owner) {
    const view=soloView(world,options);
    if(!['lost','won'].includes(world.tribute.phase)){
      if(world.solo.schema!==2)view.transfer=convert363(world).report;
      const copy=backup.get(gameId,owner);
      if(copy)view.copyRevision=copy.revision;
    }
    return {gameId, revision:world.revision, world:view, tribute:view.tribute};
  }
  function get(owner,options={}) {
    const slot = current.get(owner);
    if(options.summary) {
      const history = db.prepare(`SELECT game gameId,updated,phase,summary FROM solo_runs
        WHERE owner=? AND phase IN ('lost','won') ORDER BY updated DESC LIMIT 30`).all(owner)
        .map(row=>({...JSON.parse(row.summary),gameId:row.gameId,updated:row.updated}));
      return {...(slot ? {gameId:slot.gameId,revision:slot.revision,summary:JSON.parse(slot.summary)} : empty),history};
    }
    if(!slot) return empty;
    const world = restore(owner,slot);
    if(options.transfer!==undefined){
      let pins;
      try{pins=JSON.parse(options.transfer);}catch{throw problem(400,'Проверьте план.');}
      return {revision:world.revision,report:convert363(world,pins).report};
    }
    if(options.plan)return townPreview(world,options.city,options.tile,options.plan);
    if(options.inspect) return soloInspect(world,options.tile);
    if(options.preview) return soloPreview(world,options.unit,options.target);
    return snapshot(world,slot.gameId,options,owner);
  }
  function apply(owner,input,options={},account=null) {
    const {requestId,action,revision,gameId} = input;
    if(!owner || typeof requestId!=='string' || !/^[a-zA-Z0-9_-]{8,96}$/.test(requestId))
      throw problem(400,'Нужен идентификатор запроса.');
    const fingerprint=hash(JSON.stringify(input));
    const slot=current.get(owner), seen=receipt.get(owner,requestId);
    if(seen) {
      if(seen.fingerprint!==fingerprint || slot?.gameId!==seen.game) throw conflict();
      return {...get(owner,options), repeated:true};
    }
    if(slot ? gameId!==slot.gameId || revision!==slot.revision : action!=='new' || gameId!=null || (revision??0)!==0) throw conflict();
    const at=clock();
    let world, changes, game=gameId, command=input.command??null;
    if(action==='new') {
      const seed=input.seed??randomInt(1,2147483647), name=input.name??'Храфнхейм';
      if(!Number.isSafeInteger(seed) || seed<1 || seed>2147483647 || typeof name!=='string' || !name.trim() ||
          name.length>40 || /[\x00-\x1f]/.test(name)) throw problem(400,'Проверьте название столицы и ключ карты.');
      game=randomUUID();
      command={seed,name:name.trim(),schema:2};
      world=createTownWorld(seed,command.name);
      retire.run(owner);
      start.run(game,owner,account,at,at);
    } else {
      if(action!=='turn' && (!command || typeof command!=='object' || Array.isArray(command))) throw problem(400,'Проверьте приказ.');
      world=restore(owner,slot);
      if(['backup','migrate','restore'].includes(action)){
        if(['lost','won'].includes(world.tribute.phase))throw problem(409,'Сага завершена.');
        if(action==='restore'){
          const copy=backup.get(game,owner);
          if(!copy||command.revision!==copy.revision||world.solo.schema!==2)throw conflict();
          world=JSON.parse(inflateSync(copy.state));upgradeSolo(world);indexKingdom(world,cityInfluence);
        }else{
          if(world.solo.schema===2)throw conflict();
          if(action==='migrate')step(world,action,command);
          archive.run(game,owner);
        }
      }else{
        if (!options.summary) changes=soloChanges(world,action);
        step(world,action,command,changes);
      }
    }
    world.revision=action==='new'?1:slot.revision+1;
    const summary=describe(world);
    save.run(world.revision,at,summary.phase,JSON.stringify(summary),JSON.stringify(world.tribute.saga),
      deflateSync(JSON.stringify(world),{level:1}),game,owner);
    log.run(owner,requestId,fingerprint,game,world.revision,at,action,JSON.stringify(command));
    // Compose the response before commit. Failures leave the old slot and receipt intact.
    if (options.summary) return get(owner,{summary:true});
    const result=snapshot(world,game,options,owner);
    const events=changes?.finish(result.tribute);
    if (events?.length) result.effects={gameId:game,revision:world.revision,events};
    return result;
  }
  function post(...args) {
    db.exec('BEGIN IMMEDIATE');
    try {const result=apply(...args);db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function replay(owner) {
    const slot=current.get(owner);
    if(!slot) return null;
    let world, revision=0,prior;
    for(const {action,command} of journal.iterate(slot.gameId)) {
      const data=JSON.parse(command);
      if(action==='new') world=(data.schema===2?createTownWorld:createSoloWorld)(data.seed,data.name);
      else if(action==='restore'){world=structuredClone(prior);indexKingdom(world,cityInfluence);}
      else if(action==='backup')prior=structuredClone(world);
      else {
        if(action==='migrate')prior=structuredClone(world);
        step(world,action,data);
      }
      world.revision=++revision;
    }
    return world;
  }
  return {get,post,replay,has:owner=>Boolean(owner && current.get(owner))};
}
