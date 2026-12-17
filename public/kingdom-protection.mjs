function houseOf(world, houseOrId) {
  if (typeof houseOrId === 'string')
    return world.houses && Object.hasOwn(world.houses, houseOrId) ? world.houses[houseOrId] : null;
  return houseOrId;
}

const pulse = (world) => world.pulse ?? world.tick;

export function arrivalProtected(world, houseOrId) {
  const house = houseOf(world, houseOrId);
  return Boolean(house?.arrival && pulse(world) < house.arrival.protectedUntil);
}

export function pvpProtection(world, leftId, rightId) {
  if (leftId === rightId || leftId === 'raiders' || rightId === 'raiders') return null;
  const left = houseOf(world, leftId), right = houseOf(world, rightId);
  if (!left || !right) return null;
  if (arrivalProtected(world, left)) return 'Ваш клан под защитой. Пока она действует, нападать на другие кланы нельзя.';
  if (arrivalProtected(world, right)) return 'Этот клан под защитой прибывших. Дождитесь окончания защиты.';
  return null;
}

export function requireUnprotectedPvP(world, leftId, rightId) {
  const reason = pvpProtection(world, leftId, rightId);
  if (reason) throw Error(reason);
}

export function renounceArrivalProtection(world, house) {
  if (!arrivalProtected(world, house)) throw Error('Защита прибывших уже не действует.');
  if (house.arrival.phase === 'finale') throw Error('Клан, прибывший на финальные испытания, остаётся под защитой до конца сезона.');
  house.arrival.protectedUntil = pulse(world);
  return 'Клан отказался от защиты прибывших и теперь может вступать в войны.';
}

export function arrivalTradeRestriction(world, house) {
  if (house?.arrival?.phase === 'finale' && arrivalProtected(world, house))
    return 'Участники финальных испытаний торгуют только со странствующими торговцами до конца сезона.';
  if (house?.arrival && pulse(world) < (house.arrival.tradeUntil ?? house.arrival.boostUntil))
    return (world.scaledArrival ? 'Во время стартовой поддержки доступны сделки со странствующими торговцами. ' :
      world.solo ? 'Первые 72 хода доступны сделки со странствующими торговцами. ' :
      'Первые 72 часа доступны сделки со странствующими торговцами. ') +
      'Торговля с кланами откроется после завершения стартовой поддержки.';
  return null;
}
