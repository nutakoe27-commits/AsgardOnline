/** Prepare local games exclusively for video capture. Never use a live data directory. */
import { DatabaseSync } from 'node:sqlite';
import { deflateSync, inflateSync } from 'node:zlib';
import { soloAdvance } from '../../solo-engine.mjs';
import { tributeCommand, tributeEquivalent } from '../../public/tribute-rules.mjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { mkdtempSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { soloStore, soloOwner } from '../../solo-store.mjs';

const [target, ...wanted] = process.argv.slice(2);
const folder = target ? resolve(target) : mkdtempSync(join(tmpdir(), 'asgard-atlas-'));
if (target && !folder.startsWith(resolve(tmpdir()) + '/') || !/atlas/i.test(folder)) throw Error('Use an isolated atlas directory');
mkdirSync(folder, { recursive: true });
if (existsSync(join(folder,'world.sqlite'))) throw Error('Use a fresh directory');
const db = new DatabaseSync(join(folder,'world.sqlite'));
db.exec('PRAGMA busy_timeout = 5000');
const store = soloStore(db);
const all = ['march','loop','deed','recruit','multiple','stop','mine','season','winter','due','defer','rescue','final','fresh'];
const result = { folder, cookies: {} };
for (const name of wanted.length ? wanted : all) {
  if (![...all,'ragnarok','milestone','fallen','quest','long-label'].includes(name)) throw Error('Unknown scenario ' + name);
  const key = randomBytes(32).toString('hex');
  const owner = soloOwner('asgard_solo='+key);
  let state = store.post(owner,{requestId:randomUUID(),action:'new',seed:name==='quest'?35:571,name:'Хедебю'});
  const send = (action,command) => state = store.post(owner,{gameId:state.gameId,revision:state.revision,requestId:randomUUID(),action,command});
  const advance = n => { for (let i=0;i<n;i++) send('turn'); };
  const city = state.world.house.capital;
  const march = (path,unit='company-1') => send('order',{action:'march',unit,path});
  const decide = (action,params) => send('tribute',{type:'tribute',action,year:state.tribute.bill.year,...params});
  if (name==='march' || name==='loop') {
    send('order',{action:'build',city,kind:'granary'});
    advance(2);
    march([508399,507375,name==='loop'?508400:507376]);
  } else if (name==='quest') {
    march([508399]);
    advance(1);
  } else if (name==='deed') {
    march([508399,507374,507373]);
  } else if (name==='mine') {
    send('order',{action:'develop',city,kind:'mine',k:city+1});
    advance(2);
  } else if (['multiple','recruit','stop'].includes(name)) {
    send('order',{action:'workers',city,job:'logging',count:1});
    march([508399]);
    send('order',{action:'recruit',kind:'scout',city});
    if(name==='recruit') advance(1);
    else {
      advance(2);
      const other = state.world.companies.find(c=>c.id!=='company-1' && c.house==='solo').id;
      if(name==='stop') march([507375,507376,508400]);
      else {
        march([507375,507376,507377]);
        march([509424,509425,508401],other);
      }
    }
  } else if (name==='season') advance(3);
  else if (name==='winter') {
    decide('pay',{amounts:{timber:24}}); advance(11);
  } else if (name==='due') advance(11);
  else if (name==='defer') advance(12);
  else if (name==='final'||name==='rescue') {
    advance(12); decide('refuse'); advance(12);
    if(name==='final'){ decide('refuse'); advance(3); }
  }
  // Opt-in late-game cases: as in test/solo-engine.test.mjs the material
  // top-up is artificial. Calendar, tribute, deaths and all choices are real.
  if (['milestone','ragnarok','fallen'].includes(name)) {
    const game = state.gameId;
    const w = JSON.parse(inflateSync(db.prepare('SELECT state FROM solo_runs WHERE game=?').get(game).state));
    if (name==='fallen') {
      Object.assign(w.companies['company-1'], {kind:'mercenaries',people:1});
      w.houses.solo.stock.silver=0;
    } else {
      for (let i=1;i<=25;i++){
        for(let step=0;step<11;step++) soloAdvance(w);
        const {materials,target,year} = w.tribute.bill;
        const key=materials[1], amount=Number(tributeEquivalent(key,target));
        w.houses.solo.stock[key]+=amount;
        tributeCommand(w,{type:'tribute', action:'pay', year, amounts:{[key]:amount}});
        if(i<25 || name==='milestone') soloAdvance(w);
      }
    }
    db.prepare('UPDATE solo_runs SET state=? WHERE game=?').run(deflateSync(JSON.stringify(w)),game);
    if (name==='fallen') march([508399,507375,507376]);
  }
  if (name==='long-label') {
    const w=JSON.parse(inflateSync(db.prepare('SELECT state FROM solo_runs WHERE game=?').get(state.gameId).state));
    w.cities[city].name='Северная крепость у дальнего фьорда';
    for(const resource of Object.keys(w.houses.solo.stock)) w.houses.solo.stock[resource]=9876543;
    db.prepare('UPDATE solo_runs SET state=? WHERE game=?').run(deflateSync(JSON.stringify(w)),state.gameId);
  }
  result.cookies[name]=key;
}
db.close();
console.log(JSON.stringify(result));
