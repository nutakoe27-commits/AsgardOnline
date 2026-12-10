import { distance } from './league-map.mjs';
import { rules } from './season-rules.mjs';

export const standards = {
  own: { label: 'Свой отряд', mark: '⌃', field: '#174d54', rim: '#93f2dc' },
  hostile: { label: 'Противник', mark: '×', field: '#852f35', rim: '#ffac93' },
  peaceful: { label: 'Мирный дом', mark: '◇', field: '#624c2a', rim: '#ffe1a0' }
};

export function troopSide(house, owner) {
  if (owner === house.seat) return 'own';
  if (owner === 0) return 'hostile';
  const key = Math.min(owner, house.seat) + '/' + Math.max(owner, house.seat);
  const war = house.relations?.[key]?.war ?? house.contactsAtWar?.includes(owner);
  return war ? 'hostile' : 'peaceful';
}

export function landTroops(t) {
  if (!t?.v) return [];
  if (!t.raider) return t.units || [];
  return [...(t.units || []), { id: t.raiderId ?? 'band', type: 'Warrior', owner: 0, hp: t.raider }];
}

// A standard represents one side on one plot. Prefer its selected figure, then its escort.
export function troopGroups(t, house, selected) {
  const groups = new Map();
  for (const u of landTroops(t)) {
    const side = troopSide(house, u.owner);
    if (!groups.has(side)) groups.set(side, []);
    groups.get(side).push(u);
  }
  return [...groups].map(([side, troops]) => ({
    side, count: troops.length,
    lead: troops.find(u => u.id === selected) ||
      troops.find(u => !rules.units[u.type]?.unitType.includes('Civilian')) || troops[0]
  }));
}

export const fieldLabels = { observe:'Наблюдать за рубежом', holdFord:'Держать переправу',
  fallBack:'При угрозе отойти в город', coverSettler:'Прикрывать поселенца' };
export function troopDuty(u, house) {
  if (u.chase) return {label:'Преследует цель',group:'battle'};
  if (u.combat || u.assault || u.job === 'shot') {
    const label = u.combat && !u.combat.attacking ? 'Под атакой' : u.assault ? 'В осаде' : 'Атакует';
    return { label, group: 'battle' };
  }
  if (u.hold || u.orderIssue || u.trip?.paused) return { label: 'Приказ прерван', group: 'orders' };
  if (u.duty) return {label: u.duty.blocked ? 'Путь к посту закрыт' : u.duty.returning ? 'Оборона города' :
    fieldLabels[u.duty.kind], group:'busy'};
  if (u.autoExplore) {
    const label = u.surveyPatrol ? 'В дозоре' : u.path.length ? 'Ведёт разведку' : 'Ждёт пути для разведки';
    return { label, group: 'busy' };
  }
  if (u.escortFor) return { label: 'Охраняет караван', group: 'busy' };
  if (u.trip) return { label: u.trip.kind === 'tract' ? 'Прокладывает тракт' : 'Торговый рейс', group: 'busy' };
  if (house.guard?.unit === u.id) return { label: 'У наместника', group: 'busy' };
  if (u.due) {
    const label = u.job === 'recover' ? 'Лечится' : u.job === 'reload' ? 'Перезаряжается' :
      rules.improvements[u.job] ? 'Улучшает землю' : u.itinerary?.length || u.path?.length ? 'В походе' : 'Выполняет приказ';
    return { label, group: 'busy' };
  }
  return u.fort ? { label: 'В обороне', group: 'busy' } : { label: 'Ждёт приказа', group: 'orders' };
}

export function nearbyAttackers(house, k, now) {
  return house.units.filter(u => {
    const weapon = rules.units[u.type];
    if (u.combat || u.assault || u.due || u.trip || u.escortFor || u.hold || house.guard?.unit === u.id ||
        weapon.unitType.includes('Civilian') || (!weapon.strength && !weapon.rangedStrength)) return false;
    const d = distance(u.k, k);
    if (house.pursuitOrders) return !(u.reloadUntil > now) && d <= 18 && !u.militiaUntil && !u.autoExplore;
    if (!weapon.rangedStrength) return d === 1;
    return !(u.reloadUntil > now) && d <= (weapon.range || 2) + Number(u.promotions?.includes('Extended Range') || false);
  }).sort((a, b) => distance(a.k, k) - distance(b.k, k) || a.id - b.id);
}

export function drawStandard(ctx, badge, occlusion) {
  const { x, y, w, h, count, side, selected } = badge;
  const { rim, field } = standards[side];
  const l = x - w / 2, r = x + w / 2, top = y - h / 2, bottom = y + h / 2;
  const p = new Path2D();
  if (side === 'peaceful') {
    const bevel = h * .38;
    p.moveTo(l + bevel, top); p.lineTo(r - bevel, top); p.lineTo(r, y);
    p.lineTo(r - bevel, bottom); p.lineTo(l + bevel, bottom); p.lineTo(l, y);
  } else {
    p.moveTo(l, top); p.lineTo(r, top); p.lineTo(r, bottom - (side === 'own' ? h * .32 : 0));
    p.lineTo(x, bottom - (side === 'hostile' ? h * .22 : 0)); p.lineTo(l, bottom - (side === 'own' ? h * .32 : 0));
  }
  p.closePath();
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = '#172328';
  ctx.lineWidth = selected ? 5 : 3.5;
  ctx.stroke(p);
  ctx.fillStyle = field;
  ctx.fill(p);
  ctx.strokeStyle = selected ? '#fff1be' : rim;
  ctx.lineWidth = selected ? 2.4 : 1.3;
  ctx.stroke(p);
  const cx = count > 1 ? l + h * .47 : x, cy = y - h * .06, arm = h * .20;
  ctx.beginPath();
  if (side === 'hostile') {
    ctx.moveTo(cx - arm, cy - arm); ctx.lineTo(cx + arm, cy + arm);
    ctx.moveTo(cx + arm, cy - arm); ctx.lineTo(cx - arm, cy + arm);
  } else if (side === 'own') {
    ctx.moveTo(cx - arm, cy + arm * .45); ctx.lineTo(cx, cy - arm * .65); ctx.lineTo(cx + arm, cy + arm * .45);
  } else {
    ctx.moveTo(cx, cy - arm); ctx.lineTo(cx + arm, cy); ctx.lineTo(cx, cy + arm); ctx.lineTo(cx - arm, cy); ctx.closePath();
  }
  ctx.strokeStyle = '#fff6dc'; ctx.lineWidth = Math.max(1.5, h * .12); ctx.stroke();
  if (count > 1) {
    ctx.fillStyle = '#fff6dc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + Math.max(10, Math.round(h * .66)) + 'px "Golos Text", sans-serif';
    ctx.fillText(String(count), (cx + arm + r) / 2, cy, w * .46);
  }
  ctx.restore();
  occlusion.addPath(p);
}
