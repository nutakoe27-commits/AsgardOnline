import { ground, hash, river } from './league-map.mjs';

export const companies = {
  scout: { label: 'Разведчики', art: 'Scout', people: 4, upkeep: 1, attack: 4, defence: 5, role: 'light' },
  levy: { label: 'Ополчение', art: 'Warrior', people: 6, upkeep: 2, attack: 7, defence: 8, role: 'light',
    work: 4, cost: { timber: 15, iron: 5, silver: 10 } },
  spears: { label: 'Копейщики', art: 'Spearman', people: 6, upkeep: 2, attack: 10, defence: 12, role: 'spear',
    work: 5, cost: { timber: 20, iron: 15, silver: 30 }, building: 'barracks' },
  axemen: { label: 'Топорники', art: 'Swordsman', people: 6, upkeep: 3, attack: 14, defence: 8, role: 'axe',
    work: 5, cost: { timber: 25, iron: 20, silver: 30 }, building: 'smithy' },
  shields: { label: 'Щитоносцы', art: 'Swordsman', people: 6, upkeep: 3, attack: 8, defence: 16, role: 'shield',
    work: 6, cost: { timber: 20, iron: 30, silver: 40 }, building: 'smithy' },
  archers: { label: 'Лучники', art: 'Archer', people: 6, upkeep: 2, attack: 12, defence: 4, role: 'bow', range: 2,
    work: 5, cost: { timber: 35, iron: 5, silver: 25 }, building: 'barracks' },
  cavalry: { label: 'Конные разведчики', art: 'Horseman', people: 6, upkeep: 3, attack: 9, defence: 7, role: 'horse',
    work: 6, cost: { timber: 25, iron: 15, silver: 45 }, building: 'stable' },
  raiders: { label: 'Налётчики', art: 'Warrior', people: 5, upkeep: 2, attack: 8, defence: 8, role: 'light' },
};

export const formations = {
  line: { label: 'Линия', attack: 1, defence: 1 },
  wall: { label: 'Стена щитов', attack: 0.85, defence: 1.28, knowledge: 'shieldWall' },
  wedge: { label: 'Клин', attack: 1.18, defence: 0.9 },
  loose: { label: 'Рассыпной строй', attack: 0.95, defence: 1, againstRanged: 1.25 },
};

const counters = [
  ['spear', 'horse', 1.35, 'Копья против конницы'],
  ['axe', 'shield', 1.25, 'Топоры против щитов'],
  ['bow', 'axe', 1.25, 'Стрелы против открытого строя'],
  ['shield', 'bow', 1.22, 'Щиты против обстрела'],
  ['horse', 'light', 1.20, 'Конница против лёгкой пехоты'],
];

function effective(unit, stat) {
  const experience = Math.min(20, unit.experience || 0);
  const supply = unit.supply > 0 ? 1 : 0.66;
  const commander = unit.commander ? 1.05 : 1;
  return companies[unit.kind][stat] * unit.people * (0.50 + unit.morale / 200) *
    (1 + experience * 0.009) * supply * commander;
}

function strength(world, attacker, defender, ranged) {
  const a = companies[attacker.kind], d = companies[defender.kind];
  const attackFormation = formations[attacker.formation], defenceFormation = formations[defender.formation];
  const factors = [];
  let attack = effective(attacker, 'attack');
  let defence = effective(defender, 'defence');
  const adjust = (side, factor, label) => {
    if (factor === 1) return;
    factors.push({ side, label, factor });
    if (side === 'attack') attack *= factor;
    else defence *= factor;
  };
  for (const [first, second, factor, label] of counters) {
    if (a.role === first && d.role === second) adjust('attack', factor, label);
    if (d.role === first && a.role === second) adjust('defence', factor, label);
  }
  adjust('attack', attackFormation.attack, attackFormation.label);
  adjust('defence', defenceFormation.defence * (ranged ? defenceFormation.againstRanged ?? 1 : 1), defenceFormation.label);
  if (defender.fortified) adjust('defence', 1.2, 'Укреплённая позиция');
  if (world.cities[defender.k]?.buildings?.includes('palisade')) adjust('defence', 1.18, 'Частокол');
  if (world.outposts[defender.k]?.kind === 'fort' &&
      (world.outposts[defender.k].occupiedBy ?? world.outposts[defender.k].house) === defender.house)
    adjust('defence', 1.28, 'Пограничный форт');
  const to = ground(defender.k, world.seed);
  if (to === 'Hill' || to === 'Forest') adjust('defence', 1.16, to === 'Hill' ? 'Позиция на холме' : 'Укрытие в лесу');
  if (!ranged && river(defender.k, world.seed) && !river(attacker.k, world.seed))
    adjust('attack', 0.82, 'Пересечение реки');
  if (attacker.people !== defender.people) factors.push({
    side: attacker.people > defender.people ? 'attack' : 'defence', label: 'Численное превосходство',
  });
  if (!attacker.supply) factors.push({ side: 'attack', label: 'Нападающие без снабжения', factor: 0.66 });
  if (!defender.supply) factors.push({ side: 'defence', label: 'Защитники без снабжения', factor: 0.66 });
  return { attack, defence, factors };
}

function losses(attacker, defender, attack, defence, roll, ranged) {
  const total = attack + defence;
  const inflicted = Math.min(defender.people,
    Math.max(1, Math.round(attacker.people * 0.88 * attack / total * roll)));
  const received = ranged ? 0 : Math.min(attacker.people,
    Math.max(1, Math.round(defender.people * 0.88 * defence / total / roll)));
  return { attacker: received, defender: inflicted };
}

export function battlePreview(world, attacker, defender, ranged) {
  const { attack, defence, factors } = strength(world, attacker, defender, ranged);
  const favourable = losses(attacker, defender, attack, defence, 1.15, ranged);
  const adverse = losses(attacker, defender, attack, defence, 0.85, ranged);
  return { factors, attacker: [favourable.attacker, adverse.attacker], defender: [adverse.defender, favourable.defender] };
}

export function battleResult(world, attacker, defender, ranged) {
  const { attack, defence } = strength(world, attacker, defender, ranged);
  const roll = 0.85 + (hash(attacker.k, defender.k, world.seed + world.tick) % 31) / 100;
  return losses(attacker, defender, attack, defence, roll, ranged);
}
