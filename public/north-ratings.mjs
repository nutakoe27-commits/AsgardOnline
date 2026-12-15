import { npcScore } from './north-sim.mjs';

// A commit, admission and every completed pulse advance world.revision. Worlds
// loaded after a rollback/restart have their own object identity. Never persist
// derived rankings or the identity of the viewer in a world checkpoint.
const cached = new WeakMap();
const names = new Intl.Collator('ru');
const byScore = (a, b) => b.score - a.score || names.compare(a.name, b.name);

function board(rows) {
  rows.sort(byScore);
  const position = new Map();
  for (let i = 0; i < rows.length; i++) {
    if (!rows[i].npc) position.set(rows[i].id, i);
  }
  return { rows, position };
}

function standings(w) {
  const prior = cached.get(w);
  if (prior && prior.revision === w.revision && prior.season === w.season && prior.result === w.result)
    return prior;

  const players = [];
  for (const house of Object.values(w.houses)) {
    if (house.id === w.trainingTrader || house.arrival?.phase === 'finale') continue;
    players.push({ id: house.id, npc: false, name: w.cities[house.capital]?.name ?? 'Дом без столицы',
      score: house.accounts.glory, points: w.north.players[house.id]?.pve ?? 0 });
  }
  const ai = [];
  for (let seat = 1; seat <= w.north.rules.crowns; seat++) {
    const clan = w.north.clans['north-' + seat + '-crown'];
    if (clan?.kind === 'crown') ai.push({ name: clan.name, npc: true, score: npcScore(w, clan) });
  }

  const human = board(players);
  const mixed = ai.length ? board(players.concat(ai)) : human;
  const pve = board(players.map(row => ({ ...row, score: row.points })));
  const current = { revision: w.revision, season: w.season, result: w.result, human, mixed, pve };
  // Standalone simulations without a revision counter cannot guarantee invalidation.
  if (Number.isSafeInteger(w.revision)) cached.set(w, current);
  return current;
}

function visible({ rows, position }, viewer) {
  const own = position.get(viewer);
  const answer = [];
  function include(i) {
    const { npc, name, score, points } = rows[i];
    answer.push(npc ? { npc, name, score, rank: i + 1 } :
      { self: i === own, npc, name, score, points, rank: i + 1 });
  }
  for (let i = 0; i < 10 && i < rows.length; i++) include(i);
  if (own >= 10) include(own);
  return answer;
}

export function ratings(w, h) {
  const { human, mixed, pve } = standings(w);
  return { human: visible(human, h.id), mixed: visible(mixed, h.id), pve: visible(pve, h.id) };
}
