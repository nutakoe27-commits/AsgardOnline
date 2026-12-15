// node test/bench/north-land.mjs [worlds] > land.json
// Every pass varies seed and season and covers all public landing seats once.
// Controlled world clock. No HTTP, privileged map reveal or resource grants.
import assert from 'node:assert/strict';
import { distance, hash, HOUR, STEP } from '../../public/league-map.mjs';
import { atlasRoute, resource } from '../../public/kingdom-map.mjs';
import { cityInfluence, foundHouse, kingdomMarch, newKingdomWorld, visibilityOf } from '../../public/kingdom-engine.mjs';
import { indexKingdom } from '../../public/kingdom-index.mjs';
import { afterOrder, initNorth, landNorth, northOrder, northPulse, northView } from '../../public/north-server.mjs';
import { generateRegion } from '../../public/north-land.mjs';

function run(seed, seat, season) {
  const w = Object.assign(newKingdomWorld(seed, 180), { season, pulse: 0 });
  indexKingdom(w, cityInfluence);
  initNorth(w, HOUR);
  const h = foundHouse(w, 'player', seat, 'Север');
  landNorth(w, h, seat);
  const view = () => northView(w, h, 0, visibilityOf(w, h));
  const open = view();
  assert.ok(open.contacts.length === 0 && open.sites.length === 0, 'premature contact');
  const guide = open.events.flatMap(e => e.actions).find(a => a.id === 'guide');
  assert.ok(guide?.command && !guide.disabled, 'no departure');
  northOrder(w, h, guide.command);
  afterOrder(w, h);
  for (let i = 0; i < 3; i++) {
    w.pulse++;
    kingdomMarch(w);
    northPulse(w);
  }
  const first = view();
  const exchange = first.contacts.find(c => c.kind === 'farm')?.actions.find(a => a.id === 'exchange');
  assert.ok(exchange?.command && !exchange.disabled, 'unavailable partner');
  assert.ok(first.sites.some(s => s.visible && s.kind === 'mine' && s.contested), 'no disputed mine');
  const { center, exits, clans, candidates } = generateRegion(w, seat);
  assert.ok(distance(...exits) === 8 && exits.every(k => atlasRoute(w, center, k)?.length === 4), 'closed exit');
  for (const [k, item] of [[center + 1, 'Iron'], [center - 1, 'Cattle'], [center + 1026, 'Stone'], [center + 2048, 'Wheat']]) {
    assert.ok(resource(k, seed) === item && atlasRoute(w, center, k), 'missing ' + item);
  }
  const timber = h.stock.timber;
  northOrder(w, h, exchange.command);
  assert.ok(h.stock.timber < timber, 'early trade failed');
  return { coastal: clans.find(c => c.kind === 'port').coastal, count: candidates.length };
}

if (!process.env.NODE_TEST_CONTEXT) {
  const worlds = Number(process.argv[2] ?? 8);
  assert.ok(Number.isInteger(worlds) && worlds > 0);
  const result = { node: process.version, method: 'controlled clock, x1, three scout moves and ordinary exchange',
    contactSeconds: 3 * STEP / 1000, worlds: [], failures: [] };
  for (let i = 0; i < worlds; i++) {
    const seed = i === 0 ? 571 : hash(i, 81138, 17277);
    const season = i + 1;
    const counts = { seed, season, seats: 1024, successes: 0, coastal: 0, minCandidates: Infinity };
    for (let seat = 1; seat <= counts.seats; seat++) {
      try {
        const { coastal, count } = run(seed, seat, season);
        counts.successes++;
        counts.coastal += Number(coastal);
        counts.minCandidates = Math.min(counts.minCandidates, count);
      } catch (error) {
        result.failures.push({ seed, season, seat, reason: error.message });
      }
    }
    result.worlds.push(counts);
  }
  console.log(JSON.stringify(result, null, 2));
  if (result.failures.length) process.exitCode = 1;
}
