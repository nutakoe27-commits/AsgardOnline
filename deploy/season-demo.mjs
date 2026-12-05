// Package the same training client and rules into a self-contained file for a browser.
import { readFile, writeFile } from 'node:fs/promises';
const destination = process.argv[2];
if (!destination) throw Error('Укажите путь к HTML-файлу.');
const root = new URL('../', import.meta.url),
  read = (p) => readFile(new URL(p, root), 'utf8');
const license = await read('reference/Unciv-MPL-2.0.txt');
const imports = {};
for (const name of [
  'hover-help',
  'league-help',
  'league-map',
  'league-effects',
  'unciv-rules',
  'league-engine',
  'league-board',
  'league-world',
  'league-screens',
  'league-council',
  'league'
]) {
  const code = (await read('public/' + name + '.mjs'))
    .replace(/from (['"])\.\/([\w-]+)\.mjs\1/g, "from 'atlas/$2'")
    .replaceAll('href="/chronicles"', 'href="https://attackdefence.online/chronicles"')
    .replace('/unciv-license.txt', 'data:text/plain;base64,' + Buffer.from(license).toString('base64'));
  imports['atlas/' + name] = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
}
const css = (await read('public/league.css')) + '\n' + (await read('public/hover-help.css')),
  icon = await read('public/favicon.svg');
const html = (await read('public/league.html'))
  .replace('<html lang="ru">', '<html lang="ru" data-training="true">')
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
  .replace(/<link rel="stylesheet" href="\/hover-help.css"\s*\/?>/, '')
  .replace('/favicon.svg', 'data:image/svg+xml;base64,' + Buffer.from(icon).toString('base64'))
  .replace('href="/"', 'href="https://attackdefence.online/"')
  .replace('href="/chronicles"', 'href="https://attackdefence.online/chronicles"')
  .replace(
    /<script type="module" src="\/league.mjs"><\/script>/,
    () =>
      '<script type="importmap">' +
      JSON.stringify({ imports }) +
      '</script><script type="module">import "atlas/league";</script>'
  );
await writeFile(destination, html);
