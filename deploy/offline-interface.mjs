import {readFile} from 'node:fs/promises';

export async function offlineInterface() {
  const root = new URL('../public/', import.meta.url);
  const [css, font, license] = await Promise.all([
    readFile(new URL('interface.css', root), 'utf8'),
    readFile(new URL('fonts/golos-text.woff2', root)),
    readFile(new URL('fonts/golos-license.json', root), 'utf8'),
  ]);
  return '/* ' + JSON.parse(license).license + ' */\n' +
    css.replace('/fonts/golos-text.woff2', 'data:font/woff2;base64,' + font.toString('base64'));
}
