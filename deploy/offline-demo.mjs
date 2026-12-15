// Bundle the private practice game into a downloadable HTML file using native modules.
import { mapModules, localImports } from './diorama-modules.mjs';
import { readFile, writeFile } from 'node:fs/promises';

if (!process.argv[2]) throw Error('Укажите путь для HTML-файла.');
const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');
const files = {
  ...Object.fromEntries([...mapModules, 'league-map', 'diorama-chronicles'].map(name=>[name,'public/'+name+'.mjs'])),
  'game-audio': 'public/game-audio.mjs',
  'action-sounds': 'public/action-sounds.mjs',
  'hover-help': 'public/hover-help.mjs',
  'archive-help': 'public/archive-help.mjs',
  terrain: 'public/terrain.mjs',
  chronicles: 'public/chronicles.mjs',
  council: 'public/council.mjs',
  empire: 'empire.mjs',
  rules: 'public/rules.mjs',
  board: 'public/board.mjs',
  simulation: 'campaign.mjs',
  client: 'public/campaign.mjs'
};
const modules = {};
function register(name, source) {
  const code = localImports(source.replaceAll('./public/', './'), 'asgard');
  modules['asgard/' + name] = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
for (const [name, path] of Object.entries(files)) {
  let code = await read(path);
  if (name === 'game-audio') {
    for (const file of ['urd.flac', 'fenrir.flac', 'fjord-watch.flac']) {
      const theme = await readFile(new URL('../public/audio/' + file, import.meta.url));
      code = code.replace('/audio/' + file, 'data:audio/flac;base64,' + theme.toString('base64'));
    }
  }
  register(name, code);
}
register(
  'transport',
  `
import {campaign, join, act, elapse, snapshot} from 'asgard/simulation';
export const offline=true;
const player='local', key='asgard-north-practice-v1';
let game;
export async function requestData(mode,kind,order) {
  let saved;
  try { saved=localStorage.getItem(key); } catch {}
  const current=saved?JSON.parse(saved):(game??campaign(Date.now(),true));
  elapse(current,Date.now());
  if(kind==='session')join(current,player);
  if(kind==='order')act(current,player,order);
  game=current;
  try { localStorage.setItem(key,JSON.stringify(current)); } catch {}
  return snapshot(current,player);
}
`
);
const style =
  (await read('public/campaign.css')) +
  '\n' +
  (await read('public/hover-help.css')) +
  '\n' +
  (await read('public/hall.css')).replace(
    '/fjord.webp',
    'data:image/webp;base64,' +
      (await readFile(new URL('../public/fjord.webp', import.meta.url))).toString('base64')
  ) + '\n' + (await read('public/actions.css')) + '\n' + (await read('public/settings.css')) + '\n' + (await read('public/interface.css')) + '\n' + (await read('public/parchment.css'));
const icon =
  'data:image/svg+xml;base64,' + Buffer.from(await read('public/favicon.svg')).toString('base64');
const html = (await read('public/campaign.html'))
  .replace('<script type="module" src="/visit.mjs"></script>', '')
  .replace(/<link\b[^>]*href="\/campaign.css"[^>]*>/, () => '<style>' + style + '</style>')
  .replace(/<link rel="stylesheet" href="\/hall.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/hover-help.css"\s*\/?>/, '')
  .replace('href="/?view=encyclopedia"', 'href="https://asgardmmo.online/?view=encyclopedia"')
  .replace(/<link rel="stylesheet" href="\/actions.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/interface.css"\s*\/?>/, '')
  .replace(/<link rel="stylesheet" href="\/parchment.css"\s*\/?>/, '')
  .replace('<link rel="stylesheet" href="/settings.css" />', '')
  .replace('/favicon.svg', icon)
  .replace(
    /<select\b[\s\S]*?<\/select>/,
    '<select id="mode" aria-label="Игровой мир" disabled><option value="practice">Личная демка · 5 с за переход</option></select>'
  )
  .replace(
    /<script type="module" src="\/campaign.mjs"><\/script>/,
    () =>
      '<script type="importmap">' +
      JSON.stringify({ imports: modules }) +
      '</script>\n<script type="module">import "asgard/client";</script>'
  );
await writeFile(process.argv[2], html, 'utf8');
