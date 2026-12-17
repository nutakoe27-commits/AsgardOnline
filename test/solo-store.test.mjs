import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {inflateSync} from 'node:zlib';
import {soloStore} from '../solo-store.mjs';
import {soloReport} from '../crm/solo.mjs';
import {fixture,expectHTTP} from './fixtures/kingdom-http.mjs';

const newGame=()=>({requestId:randomUUID(),action:'new',seed:571,name:'Север'});
const request=(s,action,command)=>({action,command,revision:s.revision,gameId:s.gameId,requestId:randomUUID()});
const tribute=(year,action,details={})=>({type:'tribute',year,action,...details});

test('solo: browser assets load without exposing simulation modules, including pinned releases',async t=>{
  const env=await fixture(t);
  const server=await env.start();
  const menu=await server.call('/');
  expectHTTP(menu);
  const release=menu.headers['x-asgard-release'];
  assert.match(release,/^[a-f0-9]{32}$/);
  for(const base of ['/','/_build/'+release+'/']){
    for(const module of ['north-server','north-core','solo-engine','solo-store'])
      expectHTTP(await server.call(base+module+'.mjs'),404);
    for(const module of ['solo-ui','north-ui','north-map','tribute-rules'])
      expectHTTP(await server.call(base+module+'.mjs'));
  }
});

test('guest slot ignores two real hours and a restart; a different browser, stale tab and lost response cannot spend it',async t=>{
  const env=await fixture(t);
  let server=await env.start({admin:true});
  const post=(body,key)=>server.call('/api/solo',body,key);
  const a=await server.call('/api/solo?summary=1'), b=await server.call('/api/solo');
  const key=a.cookie;
  assert.notEqual(key,b.cookie);
  assert.match(a.headers['set-cookie'][0],/HttpOnly; SameSite=Strict/);
  expectHTTP(await post(newGame()),401);
  const input=newGame();
  const first=expectHTTP(await post(input,key));
  assert.equal(first.gameId,expectHTTP(await post(input,key)).gameId);
  assert.equal(expectHTTP(await server.call('/api/solo',undefined,b.cookie)).gameId,null);
  const turn=request(first,'turn');
  expectHTTP(await post(turn,b.cookie),409);
  const both=await Promise.all([post(turn,key),post({...turn,requestId:randomUUID()},key)]);
  assert.deepEqual(both.map(x=>x.status).sort(),[200,409]);
  const after=both.find(x=>x.status===200).data;
  assert.equal(after.tribute.turn,1);
  const payment=request(after,'tribute',tribute(1,'pay',{amounts:{timber:12}}));
  const paid=expectHTTP(await post(payment,key));
  assert.equal(paid.tribute.bill.paid,'12');
  assert.equal(paid.tribute.stock.timber,after.tribute.stock.timber-12);
  expectHTTP(await post({...payment,requestId:randomUUID()},key),409);
  expectHTTP(await post({...payment,action:'turn'},key),409);
  const who=await server.account('Northern');
  assert.deepEqual(expectHTTP(await server.call('/api/solo',undefined,key+'; '+who)),paid);
  const catalogue=expectHTTP(await server.call('/api/lobby-world/catalogue',undefined,who));
  assert.equal(catalogue.active.length,0);
  assert.ok(!catalogue.worlds.some(w=>w.id==='solo'));
  expectHTTP(await server.crm('/api/solo'),401);
  await env.advance(7200000);
  assert.deepEqual(expectHTTP(await server.call('/api/solo',undefined,key)),paid);
  await server.stop();
  server=await env.start();
  assert.deepEqual(expectHTTP(await server.call('/api/solo',undefined,key)),paid);
  assert.deepEqual(expectHTTP(await post(payment,key)),{...paid,repeated:true});
  expectHTTP(await post(newGame(),key),409);
  const next=expectHTTP(await post({...newGame(),revision:paid.revision,gameId:paid.gameId},key));
  assert.notEqual(next.gameId,first.gameId);
  expectHTTP(await post(payment,key),409);
  assert.equal(next.tribute.turn,0);
});

function setup(t){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec('CREATE TABLE accounts(player TEXT PRIMARY KEY,name TEXT)');
  const store=soloStore(db);
  let v=store.post('guest',newGame());
  function run(action,command) {
    const body=request(v,action,command);
    const {effects,...snapshot}=store.post('guest',body);
    v=snapshot;
    assert.deepEqual(store.get('guest'),v);
    return v;
  }
  const advance=n=>{for(let i=0;i<n;i++)run('turn');};
  const report=id=>soloReport(db,{players:0,browsers:0},{days:1,page:0,id});
  function verify(){
    const state=db.prepare('SELECT state FROM solo_runs WHERE state IS NOT NULL').get().state;
    assert.deepEqual(JSON.parse(JSON.stringify(store.replay('guest'))),JSON.parse(inflateSync(state).toString()));
  }
  return {db,store,run,advance,verify,report,get v(){return v;}};
}

test('receipts and checkpoints commit together; no double charge or thread consumed on failure',t=>{
  const g=setup(t);
  g.advance(12);
  const due=g.v;
  assert.equal(due.tribute.phase,'due');
  assert.throws(()=>g.run('turn'));
  assert.throws(()=>g.run('tribute',tribute(2,'pay',{amounts:{timber:12}})));
  assert.throws(()=>g.run('order',{action:'workers',city:due.world.house.capital,job:'trade',count:2}));
  g.db.exec("CREATE TRIGGER reject BEFORE INSERT ON solo_log BEGIN SELECT RAISE(ABORT,'rollback'); END");
  assert.throws(()=>g.run('tribute',tribute(1,'thread',{thread:'urd'})),/rollback/);
  assert.throws(()=>g.run('new'),/rollback/);
  assert.deepEqual(g.store.get('guest'),due);
  g.db.exec('DROP TRIGGER reject');
  g.run('tribute',tribute(1,'thread',{thread:'verdandi'}));
  assert.equal(g.v.tribute.phase,'deferred');
  g.advance(3);
  assert.equal(g.v.tribute.phase,'due');
  const pay=request(g.v,'tribute',tribute(1,'pay',{amounts:{timber:24}}));
  const next=g.store.post('guest',pay);
  assert.equal(next.tribute.turn,3);
  assert.equal(next.tribute.remainingTurns,9);
  assert.equal(next.tribute.threads.length,2);
  assert.equal(g.store.post('guest',pay).repeated,true);
  g.verify();
  assert.equal(g.report().actions.pay,1);
  assert.equal(g.report().actions.verdandi,1);
});

test('saved windows, three-turn rescue, final saga and replay of ordinary orders and refusals',t=>{
  const g=setup(t);
  const city=g.v.world.house.capital;
  g.run('order',{action:'develop',city,k:city+1,kind:'mine'});
  g.advance(12);
  g.run('tribute',tribute(1,'refuse'));
  assert.equal(g.v.tribute.anger,60);
  g.advance(12);
  g.run('tribute',tribute(2,'refuse'));
  assert.equal(g.v.tribute.phase,'rescue');
  g.advance(3);
  assert.equal(g.v.tribute.phase,'last');
  g.run('tribute',tribute(2,'refuse'));
  assert.equal(g.v.tribute.phase,'lost');
  assert.equal(g.v.tribute.winters,1);
  assert.throws(()=>g.run('turn'));
  g.verify();
  const {gameId}=g.v;
  g.run('new');
  assert.equal(g.store.get('guest',{summary:true}).history[0].gameId,gameId);
  const info=g.report(gameId);
  assert.equal(info.run.phase,'lost');
  assert.equal(info.payments.length,3);
  assert.equal(info.run.saga[1].result,'declined');
  assert.equal(g.report().totals.lost,1);
  assert.equal(g.report().totals.damaged,1);
  assert.equal(g.report().actions.turn,27);
  assert.ok(!JSON.stringify(info).includes('guest'));
});

test('CRM counts an immediate crossing even if the rescue slot is replaced',t=>{
  const g=setup(t);
  g.advance(12);
  g.run('tribute',tribute(1,'refuse'));
  const city=g.v.world.house.capital;
  g.run('order',{action:'develop',city,k:city+1,kind:'mine'});
  g.advance(12);
  g.run('tribute',tribute(2,'pay',{amounts:{silver:30}}));
  g.advance(12);
  g.run('tribute',tribute(3,'refuse'));
  assert.equal(g.v.tribute.bill.damage.k,city+1);
  assert.equal(g.report().totals.damaged,1);
  g.run('new');
  assert.equal(g.report().totals.replaced,1);
  assert.equal(g.report().totals.damaged,1);
});
