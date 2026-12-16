import test from 'node:test';
import assert from 'node:assert/strict';
import { SoloClient, turnDate, turnDuration } from '../public/solo-ui.mjs';
import { HOUR, STEP } from '../public/league-map.mjs';

const snapshot = (revision, gameId = 'solo-1') => Response.json({
  gameId, revision, world:{ season:1, now:(revision-1)*HOUR, house:{ capital:42 }, region:{ center:42, radius:12 } },
  tribute:{ year:1, turn:revision-1 }
});

test('solo clock is independent of wall time, deadlines name turns and crossings', async () => {
  const client = new SoloClient({ clock:()=>Date.now(), fetch:()=>snapshot(1) });
  await client.enter();
  client.start();
  assert.equal(client.serverNow(),0);
  assert.equal(client.timer,undefined);
  assert.equal(turnDate(720*HOUR),'год 60 · ход 12');
  assert.equal(turnDate(720*HOUR+STEP),'год 61 · ход 1');
  assert.equal(turnDuration(12*STEP),'1 ход');
  assert.equal(turnDuration(13*STEP),'2 хода · 1-й переход');
  assert.equal(turnDuration(12*HOUR),'12 ходов');
  client.stop();
});

test('solo payment retried after a lost response preserves the full original request', async () => {
  const posts = [];
  const client = new SoloClient({requestId:()=> 'solo-id-1', fetch:(path,options) => {
    assert.match(path, /^\/api\/solo\?/);
    if (!options.method) return snapshot(1);
    posts.push(options.body);
    if (posts.length===1) throw TypeError('Lost response');
    return snapshot(2);
  }});
  await client.enter();
  const command = {type:'tribute',action:'pay',year:1,amounts:{timber:24}};
  await client.send('tribute',command);
  assert.equal(posts.length,2);
  assert.equal(posts[0],posts[1]);
  assert.deepEqual(JSON.parse(posts[0]), {gameId:'solo-1', revision:1, requestId:'solo-id-1', action:'tribute', command});
  assert.equal(client.snapshot.revision,2);
});

test('solo stale actions refresh the save and never retry against a newer year', async () => {
  let count = 0;
  const client = new SoloClient({fetch:(path,options) => {
    if (!options.method) return snapshot(count ? 2 : 1);
    count++;
    return Response.json({error:'Данные устарели'},{status:409});
  }});
  await client.enter();
  await assert.rejects(client.send('turn'),{status:409});
  assert.equal(count,1);
  assert.equal(client.snapshot.revision,2);
  assert.equal(client.serverNow(),HOUR);
});

test('solo replacement invalidates a previous tab even when the new revision is lower', async () => {
  let result = snapshot(8);
  const client = new SoloClient({fetch:()=>result});
  await client.enter();
  result=snapshot(1,'solo-2');
  await assert.rejects(client.request('state'),{status:410});
  assert.equal(client.snapshot.gameId,'solo-1');
});

test('solo deep link and recentering do not refetch the region already loaded on entry', async () => {
  const client = new SoloClient({fetch:()=>snapshot(1)});
  client.setViewport(42);
  await client.enter();
  client.start();
  assert.equal(client.timer, undefined);
  client.setViewport(44);
  assert.ok(client.timer);
  client.setViewport(42);
  assert.equal(client.timer, undefined);
  client.setNorth('north-1-farm');
  assert.ok(client.timer);
  client.stop();
});
