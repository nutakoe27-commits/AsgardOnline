import { npcScore } from './north-sim.mjs';

// A commit, admission and every completed pulse advance world.revision. Worlds
// loaded after a rollback/restart have their own object identity. Never persist
// derived rankings or the identity of the viewer in a world checkpoint.
const cached = new WeakMap();
// Tie-breaks follow the official season ranking and the player's lobby place.
// The internal id and deed count are never sent to other viewers.
const byScore = (a, b) => b.score - a.score || b.deeds - a.deeds || a.id.localeCompare(b.id);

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
      score: house.accounts.glory, deeds: house.progress?.deeds?.length ?? 0,
      points: w.north.players[house.id]?.pve ?? 0 });
  }
  const ai = [];
  for (let seat = 1; seat <= w.north.rules.crowns; seat++) {
    const id = 'north-' + seat + '-crown', clan = w.north.clans[id];
    if (clan?.kind === 'crown') ai.push({ id, name: clan.name, npc: true, score: npcScore(w, clan),
      deeds: clan.deeds?.length ?? 0 });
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
