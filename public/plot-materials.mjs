// Keep one primary mark at map scale. Full plot contents remain available in the province card.
export function groundSymbol(t, occupied) {
  if (occupied) return null;
  if (t.landmark) return ['terrain', t.landmark];
  if (t.v && t.ruin) return ['improvements', 'Ancient ruins'];
  if (t.n) return ['resources', t.n];
  if (t.v && t.work?.improvement) return ['improvements', t.work.improvement];
  return null;
}

export function citySymbol(sieged, capital) {
  if (sieged) return 'Besieged walls';
  return capital ? 'Viking royal capital' : 'Fortified independent market town';
}
