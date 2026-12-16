// Draw at the label's optical size. The fill is a second, translucent wash of the same ink.
const marks = {
  house: 'M2 12 12 2l10 10h-3v9h-5v-6a2 2 0 0 0-4 0v6H5v-9H2Zm3 0 7-7 7 7',
  realm: 'M12 9V7m-2 0a2 2 0 1 1 4 0 2 2 0 1 1-4 0M8.8 15 10 10h4l1.2 5M10 15l-1 6m5-6 1 6M2 16l1.5-5h3L8 16m-4-1-1 6m3-6 1 6m9-5 1.5-5h3l1.5 5m-4-1-1 6m3-6 1 6M3.6 8a1.4 1.4 0 1 1 2.8 0 1.4 1.4 0 1 1-2.8 0m14 0a1.4 1.4 0 1 1 2.8 0 1.4 1.4 0 1 1-2.8 0',
  world: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M5 5l3 4v3l3 1 1-3 3-1-2-2 1-4M2 13h4l1 3 3 1-1 4m3-6 3-3 3 1 2-3 2 1m-10 4 4 1 1 4',
  friends: 'M12 5Q11 2 7 2 2 2 2 7q0 3 3 4l-3 5h6M2 7h8m-3 4H5m8 4a5 5 0 1 1 6 0l3 6H10l3-6Zm-2-4h10',
  book: 'M3 4v16l7 1q3-1 0-3V5M5 7v9M3 4q-1-2 4-2h10l4 17-3 1-3-15H7Q4 5 3 4Z',
  crown: 'M2 7l4 12h12l4-12-6 5-4-8-4 8-6-5ZM5 16h14M1 6a1 1 0 1 0 2 0 1 1 0 1 0-2 0m10-3a1 1 0 1 0 2 0 1 1 0 1 0-2 0m10 3a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  cup: 'M5.5 3h13q0 12-6.5 12T5.5 3ZM6 5H2q0 7 6 7m10-7h4q0 7-6 7m-4 3v3l4 3H8l4-3',
  people: 'M9 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0M7 20v-3a5 5 0 1 1 10 0v3H7ZM2 9a2 2 0 1 1 4 0 2 2 0 1 1-4 0m16 0a2 2 0 1 1 4 0 2 2 0 1 1-4 0M5 14q-4 0-4 6h3m15-6q4 0 4 6h-3',
  orders: 'M3 20 17 4l3 3L6 22ZM14 4l3-2 5 5-2 3ZM2 7l5-5 3 2-5 6ZM6 7l3 3m5 5 4 6 3-2-5-6M8 5l3 3',
  time: 'M4 2h16M4 22h16M6 3c0 6 5 7 5 9s-5 3-5 9h12c0-6-5-7-5-9s5-3 5-9H6Z',
  army: 'M3 3l4 2 13 14-1 1L5 7 3 3Zm11 15 5-5m-9 5-5-5M4 19l4-4 1 1-4 4Zm9-10 5-5 3-1-1 3-5 5',
  coin: 'M2 13a6 2.6 0 1 0 12 0 6 2.6 0 1 0-12 0v6c0 3.5 12 3.5 12 0v-6M2 16c0 3.5 12 3.5 12 0m-4-8V5a6 2.6 0 1 1 12 0 6 2.6 0 1 1-12 0m12 0v10q0 2-5 2m0-3q5 0 5-2m-5-1q5 0 5-2',
  wisdom: 'M2 6h4v15H2ZM2 9h4m-4 9h4M8 3h5v18H8ZM8 7h5m-5 9h5m2-11 3-1 4 16-3 1Zm1 4 3-1',
  gods: 'M1 8 12 2l11 6H1Zm1 13h20M4 18V10h2v8Zm7 0V10h2v8Zm7 0V10h2v8Z',
  settings: 'M2 5h10m4 0h6M2 12h3m4 0h13M2 19h9m4 0h7M12 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0m2 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  events: 'M4 9Q9-1 19 6l1-2v5l-5-1m5 7Q15 25 5 18l-1 2v-5l5 1M2 12h7l3 2 3-2h7',
  map: 'M2 6 9 2l6 4 7-4v16l-7 4-6-4-7 4ZM9 2v16m6-12v16',
  shield: 'M3 5 12 2l9 3v5q0 7-9 12-9-5-9-12ZM8 11l3 3 5-6',
  play: 'M5 2 21 12 5 22Z',
  chevron: 'M9 5l7 7-7 7', arrow: 'M3 12h18m-7-7 7 7-7 7', down: 'M5 9l7 7 7-7',
  check: 'M3 12l6 6L21 5', flag: 'M4 22V2l16 5-16 5', crest: 'M3 13 12 3l9 10M6 20l6-7 6 7',
  winter: 'M12 1v22M2.5 6.5l19 11m0-11-19 11M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m12 0-1 4 4 1M3 14l4 1-1 4m12 0-1-4 4-1',
  tribute: 'M3 4l4-3 4 3 2-1 8 8-4 4-4-4L4 21l-2-2 9-10-4-4-2 1Z',
  rune: 'M4 22 19 9 12 1 5 9l15 13',
};
export function sign(name) {
  const motif = name === 'sun' ?
    Array.from({length: 8}, (_, i) => '<path transform="rotate(' + i * 45 + ' 12 12)" d="M12 10Q6 1 12 1T12 10Z" fill="' +
      (i % 2 ? '#b77b35' : '#e5b467') + '" stroke-width=".45"/>').join('') :
    '<path d="' + marks[name] + '"/>';
  return '<svg class="lobby-sign sign-' + name + '" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">' + motif + '</svg>';
}
