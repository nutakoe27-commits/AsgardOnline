// Package the same training client and rules into a self-contained file for a browser.
import { mapModules, localImports } from './diorama-modules.mjs';
import { sheetNames } from '../public/map-art.mjs';
import { readFile, writeFile } from 'node:fs/promises';
const destination = process.argv[2];
const scenario = ['guide', 'trade', 'siege', 'valley', 'scout-city'].includes(process.argv[3]) ? process.argv[3] : 'realm';
const kingdom = process.argv[3] === 'kingdom';
if (!destination) throw Error('Укажите путь к HTML-файлу.');
const root = new URL('../', import.meta.url),
  read = (p) => readFile(new URL(p, root), 'utf8');
const license =
  (await read('reference/three-license.txt')) + '\n' +
  (await read('reference/NOTICE.txt')) +
  '\n' +
  (await read('reference/emblem-credits.txt')) +
  '\n' +
  (await read('reference/MPL-2.0.txt'));
const ruleSource = Buffer.from(await read('public/season-rules.mjs')).toString('base64');
const imports = {};
for (const name of [
  'landing-guide',
  'fjord-story',
  'tutorial-pointer',
  'tutorial-stats',
  'tutorial-stages',
  'booster-rules',
  'planning',
  'orders-desk',
  'house-council',
  'hover-help',
  'league-help',
  'league-map',
  'league-effects',
  'commerce',
  'plot-yields',
  'season-rules',
  'encyclopedia',
  'field-desk',
  'production-desk',
  'settlement-art',
  'league-engine',
  'kingdom-cartography',
  'league-board',
  ...mapModules,
  'diorama-legacy',
  'troop-signals',
  'map-art',
  'map-wildlife',
  'schematic-marks',
  'settings',
  'game-audio',
  'action-sounds',
  'world-paint',
  'plot-materials',
  'league-world',
  'league-screens',
  'league-council',
  'league',
  ...(kingdom ? ['kingdom-arrival', 'kingdom-protection'] : []),
  ...(kingdom ? ['hex-town','hex-study','hex-orders','kingdom-map', 'kingdom-match', 'kingdom-economy', 'kingdom-engine', 'kingdom-index', 'kingdom-progress',
    'kingdom-development', 'kingdom-knowledge', 'kingdom-war', 'solo-market', 'kingdom-trade', 'kingdom-season', 'kingdom-automation',
    'kingdom-heroes', 'kingdom-pacts', 'kingdom-client', 'kingdom-scout', 'kingdom-route', 'kingdom-hints', 'north-ui',
    'live-lobby-training', 'landing-course', 'landing-save', 'lobby-preferences', 'lobby-rules', 'map-context', 'kingdom'] : []),
]) {
  let code = localImports(await read('public/' + name + '.mjs'), 'atlas')
    .replaceAll('href="/chronicles"', 'href="https://asgardmmo.online/chronicles"')
    .replace('href="/season-rules.mjs"', 'href="data:text/javascript;base64,' + ruleSource + '"')
    .replace('/rules-notices.txt', 'data:text/plain;base64,' + Buffer.from(license).toString('base64'));
  if (name === 'game-audio') {
    for (const file of ['urd.flac', 'fenrir.flac', 'fjord-watch.flac']) {
      const theme = await readFile(new URL('../public/audio/' + file, import.meta.url));
      code = code.replace('/audio/' + file, 'data:audio/flac;base64,' + theme.toString('base64'));
    }
  }
  imports['atlas/' + name] = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
let css = kingdom ? (await read('public/map-art.css')) + '\n' + (await read('public/kingdom.css')) +
  '\n' + (await read('public/kingdom-city-ui.css')) + '\n' + (await read('public/kingdom-realm.css')) +
  '\n' + (await read('public/kingdom-hints.css')) + '\n' + (await read('public/kingdom-development.css')) +
  '\n' + (await read('public/kingdom-knowledge.css')) + '\n' + (await read('public/north-ui.css')) + '\n' + (await read('public/lobby-preferences.css')) + '\n' + (await read('public/royal-atlas.css')) :
  (await read('public/league.css')) +
  '\n' +
  (await read('public/hover-help.css')) +
  '\n' +
  (await read('public/hall.css')) +
  '\n' +
  (await read('public/map-art.css')) + '\n' +
  (await read('public/settings.css')) + '\n' +
  (await read('public/actions.css')) + '\n' + (await read('public/interface.css')) + '\n' + (await read('public/parchment.css'));
const kingdomArt = kingdom ? ['kingdom-company', 'kingdom-knot'] : [];
for (const art of ['fjord', 'company', 'workshops', 'menu-atlas-coast', 'menu-seals', ...kingdomArt, ...['land', 'piece-bases', 'unit-pieces', ...sheetNames].map((n) => 'art/' + n)]) {
  const webp = await readFile(new URL('../public/' + art + '.webp', import.meta.url));
  css = css.replaceAll('/' + art + '.webp', 'data:image/webp;base64,' + webp.toString('base64'));
}
const icon = await read('public/favicon.svg');
const entry = kingdom ? 'kingdom' : 'league';
const html = (await read('public/' + entry + '.html'))
  .replace('<script type="module" src="/visit.mjs"></script>', '')
  .replace(/<html\b/, '<html data-training="true" data-scenario="' + scenario + '"')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
  .replace(/<link rel="stylesheet" href="\/hall.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/hover-help.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/map-art.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/settings.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/actions.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/interface.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/parchment.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/(?:kingdom|royal-atlas).css"\s*\/?>/g, '')
  .replace(/<link rel="stylesheet" href="\/north-ui\.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/kingdom-hints.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/kingdom-(?:city-ui|realm|development|knowledge).css"\s*\/?>/g, '')
  .replace(/<link rel="stylesheet" href="\/lobby-preferences.css"\s*\/?>/, '')
  .replace('/favicon.svg', 'data:image/svg+xml;base64,' + Buffer.from(icon).toString('base64'))
  .replace('href="/"', 'href="https://asgardmmo.online/"')
  .replace('href="/chronicles"', 'href="https://asgardmmo.online/chronicles"')
  .replace(
    '<script type="module" src="/' + entry + '.mjs"></script>',
    () =>
      '<script type="importmap">' +
      JSON.stringify({ imports }) +
      '</script><script type="module">import "atlas/' + entry + '";</script>'
  );
await writeFile(destination, html);
