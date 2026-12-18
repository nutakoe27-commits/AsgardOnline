import { distance, hash } from './league-map.mjs';
import { ground, river } from './kingdom-map.mjs';
import { blessing } from './kingdom-season.mjs';
import { heroFrom } from './kingdom-heroes.mjs';
import { follows } from './kingdom-progress.mjs';

export const companies = {
  scout: { label: 'Разведчики', art: 'Scout', people: 4, upkeep: 1, attack: 4, defence: 5, role: 'light',
    work: 3, cost: { timber: 10, silver: 10 }, canAutoScout: true },
  levy: { label: 'Ополчение', art: 'Warrior', people: 6, upkeep: 2, attack: 7, defence: 8, role: 'light',
    work: 4, cost: { timber: 15, iron: 5, silver: 10 } },
  spears: { label: 'Копейщики', art: 'Spearman', people: 6, upkeep: 2, attack: 10, defence: 12, role: 'spear',
    work: 5, cost: { timber: 20, iron: 15, silver: 30 }, building: 'barracks' },
  axemen: { label: 'Топорники', art: 'Swordsman', people: 6, upkeep: 3, attack: 14, defence: 8, role: 'axe',
    work: 5, cost: { timber: 25, iron: 20, silver: 30 }, building: 'smithy' },
  shields: { label: 'Щитоносцы', art: 'Swordsman', people: 6, upkeep: 3, attack: 8, defence: 16, role: 'shield',
    work: 6, cost: { timber: 20, iron: 30, silver: 40 }, building: 'smithy' },
  berserkers: { label: 'Берсерки', art: 'Swordsman', people: 6, upkeep: 4, attack: 20, defence: 5, role: 'axe',
    work: 6, cost: { timber: 10, iron: 35, silver: 60 }, building: 'hirdHall' },
  mercenaries: { label: 'Наёмники', art: 'Warrior', people: 6, upkeep: 3, silver: 4, attack: 9, defence: 9, role: 'light',
    mercenary: true, work: 4, cost: { timber: 20, silver: 75 }, building: 'market' },
  archers: { label: 'Лучники', art: 'Archer', people: 6, upkeep: 2, attack: 12, defence: 4, role: 'bow', range: 2,
    work: 5, cost: { timber: 35, iron: 5, silver: 25 }, building: 'barracks' },
  cavalry: { label: 'Конные разведчики', art: 'Horseman', people: 6, upkeep: 3, attack: 9, defence: 7, role: 'horse',
    work: 6, cost: { timber: 25, iron: 15, silver: 45 }, building: 'stable', canAutoScout: true },
  drakkar: { label: 'Драккар', art: 'Trireme', people: 7, upkeep: 5, attack: 12, defence: 9, role: 'ship', naval: true,
    work: 8, cost: { timber: 180, iron: 25, silver: 80 }, building: 'shipyard' },
  raiders: { label: 'Налётчики', art: 'Warrior', people: 5, upkeep: 2, attack: 8, defence: 8, role: 'light' },
  draugr: { label: 'Драугры', art: 'Warrior', people: 5, upkeep: 2, attack: 10, defence: 10, role: 'axe' },
};

export const formations = {
  line: { label: 'Линия', attack: 1, defence: 1 },
  wall: { label: 'Стена щитов', attack: 0.85, defence: 1.28, knowledge: 'shieldWall' },
  wedge: { label: 'Клин', attack: 1.18, defence: 0.9 },
  loose: { label: 'Рассыпной строй', attack: 0.95, defence: 1, againstRanged: 1.25 },
};

export const companyPaths = {
  sentinel: { label: 'Страж', detail: 'Оборона дома сильнее. Атака слабее.' },
  hunter: { label: 'Охотник', detail: 'Сильнее против конницы. Защита слабее.' },
  veteran: { label: 'Ветеран', detail: 'Устойчивее без снабжения. Требует больше провизии.' },
};

const counters = [
  ['spear', 'horse', 1.35, 'Копья против конницы'],
  ['axe', 'shield', 1.25, 'Топоры против щитов'],
  ['bow', 'axe', 1.25, 'Стрелы против открытого строя'],
  ['shield', 'bow', 1.22, 'Щиты против обстрела'],
  ['horse', 'light', 1.20, 'Конница против лёгкой пехоты'],
];

function effective(world, unit, stat) {
  const experience = Math.min(20, unit.experience || 0);
  const supply = unit.supply > 0 ? 1 : unit.path === 'veteran' ? .82 : .66;
  const hero = heroFrom(world, unit);
  const commander = hero ? 1.05 + hero.experience * .005 + (hero.specialty === 'guard' && stat === 'defence' ? .10 : 0) : 1;
  return companies[unit.kind][stat] * unit.people * (0.50 + unit.morale / 200) *
    (1 + experience * 0.009) * supply * commander;
}

function strength(world, attacker, defender, ranged) {
  const a = companies[attacker.kind], d = companies[defender.kind];
  const attackFormation = formations[attacker.formation], defenceFormation = formations[defender.formation];
  const factors = [];
  let attack = effective(world, attacker, 'attack');
  let defence = effective(world, defender, 'defence');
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
  if (attacker.path === 'sentinel') adjust('attack', .90, 'Страж в наступлении');
  if (defender.path === 'sentinel' && world.cities[defender.k]?.house === defender.house)
    adjust('defence', 1.22, 'Страж на своих землях');
  if (attacker.path === 'hunter' && d.role === 'horse') adjust('attack', 1.25, 'Охотник против конницы');
  if (defender.path === 'hunter') adjust('defence', .92, 'Охотники в обороне');
  adjust('attack', attackFormation.attack, attackFormation.label);
  adjust('defence', defenceFormation.defence * (ranged ? defenceFormation.againstRanged ?? 1 : 1), defenceFormation.label);
  if (defender.fortified) adjust('defence', 1.2, 'Укреплённая позиция');
  const house = world.houses[defender.house];
  if (house && follows(house, 'guardians') && world.cities[defender.k]?.house === defender.house)
    adjust('defence', 1.18, 'Хранители Севера');
  if (heroFrom(world, defender)) factors.push({ side: 'defence', label: 'Командир дружины' });
  if (blessing(world, world.houses[defender.house], 'thor')?.target === defender.id) adjust('defence', 1.25, 'Щит Тора');
  const defended=house?.research&&Object.values(world.cities).some(c=>c.house===defender.house&&!c.occupiedBy&&
    (c.sites[defender.k]||world.outposts[defender.k]?.city===c.k)&&Object.values(c.sites).some(p=>
      p.kind==='palisade'&&!p.damaged&&!p.occupiedBy&&p.supply>25&&distance(defender.k,p.k)<=1));
  if (defended||world.cities[defender.k]?.buildings?.includes('palisade')) adjust('defence', 1.18, 'Частокол');
  const fort = world.outposts[defender.k];
  if (fort?.kind === 'fort' && (fort.occupiedBy ?? fort.house) === defender.house) {
    const prepared = !fort.occupiedBy && fort.supply > 25 && fort.specialty === 'rampart';
    adjust('defence', prepared ? 1.48 : 1.28, prepared ? 'Укреплённый форт' : 'Пограничный форт');
  }
  const to = ground(defender.k, world.seed, world.rules);
  if (to === 'Hill' || to === 'Forest') adjust('defence', 1.16, to === 'Hill' ? 'Позиция на холме' : 'Укрытие в лесу');
  if (!ranged && river(defender.k, world.seed, world.rules) && !river(attacker.k, world.seed, world.rules))
    adjust('attack', 0.82, 'Пересечение реки');
  if (attacker.people !== defender.people) factors.push({
    side: attacker.people > defender.people ? 'attack' : 'defence', label: 'Численное превосходство',
  });
  if (!attacker.supply) factors.push({ side: 'attack', label: 'Нападающие без снабжения', factor: attacker.path === 'veteran' ? .82 : .66 });
  if (!defender.supply) factors.push({ side: 'defence', label: 'Защитники без снабжения', factor: defender.path === 'veteran' ? .82 : .66 });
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
  for(const u of [attacker,defender]){
    const h=world.houses[u.house];
    if(h?.research){h.research.pending.fight=1;u.lastBattle=world.tick;}
  }
  const { attack, defence } = strength(world, attacker, defender, ranged);
  const roll = 0.85 + (hash(attacker.k, defender.k, world.seed + world.tick) % 31) / 100;
  return losses(attacker, defender, attack, defence, roll, ranged);
}
