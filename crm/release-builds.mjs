import { hasReleaseName } from './release-names.mjs';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const requireModule = createRequire(import.meta.url);
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.mjs': 'text/javascript',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.flac': 'audio/flac',
};
const engineMethods = [
  'league',
  'advanceLeague',
  'command',
  'enlist',
  'deliverSupply',
  'supplyRestriction',
  'upgradeCombat',
  'upgradeScouting',
  'restoreSettlementMemory',
  'ranks',
  'overview',
  'snapshotLeague',
  'checkBuildQueue',
  'productionPreview',
  'previewMove',
];
export function buildEngine(root, id) {
  const engine = requireModule(join(resolve(root), id, 'league-engine.mjs'));
  if (!engineMethods.every((key) => typeof engine[key] === 'function'))
    throw Error('Эта сборка несовместима с сервером лиг.');
  return engine;
}

function filesAt(directory, prefix = '') {
  const names = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!/^[\w.-]+$/.test(entry.name) || entry.name.startsWith('.') || entry.isSymbolicLink())
      throw Error('Недопустимый файл в каталоге клиента.');
    const name = prefix + entry.name;
    if (entry.isDirectory()) names.push(...filesAt(join(directory, entry.name), name + '/'));
    else if (entry.isFile() && Object.hasOwn(types, extname(name))) names.push(name);
    else throw Error('Неизвестный формат файла в сборке: ' + name);
  }
  return names.sort();
}

export function stageBuild(db, root, source, label) {
  const names = filesAt(source);
  for (const required of ['menu.html', 'league.html', 'campaign.html', 'index.html', 'league-engine.mjs'])
    if (!names.includes(required)) throw Error('В сборке отсутствует ' + required);
  const manifest = names.map((name) => [
    name,
    createHash('sha256')
      .update(readFileSync(join(source, name)))
      .digest('hex'),
  ]);
  const id = createHash('sha256').update(JSON.stringify(manifest)).digest('hex').slice(0, 32);
  mkdirSync(root, { recursive: true });
  if (!existsSync(join(root, id))) {
    const temp = mkdtempSync(join(root, '.install-'));
    try {
      for (const [name, expected] of manifest) {
        const bytes = readFileSync(join(source, name));
        if (createHash('sha256').update(bytes).digest('hex') !== expected)
          throw Error('Исходные файлы изменились во время сборки.');
        const file = join(temp, name);
        mkdirSync(join(file, '..'), { recursive: true });
        writeFileSync(file, bytes);
      }
      try {
        renameSync(temp, join(root, id));
      } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
      }
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }
  buildEngine(root, id);
  const nameFile = resolve(source, '..', 'RELEASE_NAME');
  const authoredName = existsSync(nameFile) ? readFileSync(nameFile, 'utf8').trim() : '';
  const title = (hasReleaseName(label) ? label : authoredName || label || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 90);
  db.prepare('INSERT OR IGNORE INTO release_builds(id,label,created,files) VALUES(?,?,?,?)').run(
    id,
    title,
    Date.now(),
    JSON.stringify(names),
  );
  // A reinstallation can supply a name for an older, hash-labelled record.
  if (hasReleaseName(title)) {
    const saved = db.prepare('SELECT label FROM release_builds WHERE id=?').get(id);
    if (!hasReleaseName(saved.label))
      db.prepare('UPDATE release_builds SET label=? WHERE id=? AND label=?').run(title, id, saved.label);
  }
  return id;
}

export function assetType(file) {
  return types[extname(file)];
}
export function buildFile(root, id, file, names) {
  const bytes = readFileSync(join(root, id, file));
  const type = assetType(file);
  if (!['text/html', 'text/css', 'text/javascript'].includes(type)) return bytes;
  // Absolute site navigation and API calls keep their canonical paths. Module-relative
  // imports already inherit the immutable URL of the importing module.
  const base = '/_build/' + id + '/';
  let source = bytes.toString().replace(/(["'`(])\/([\w./-]+)/g, (original, quote, path) => {
    if (path === 'art/' || (names.has(path) && assetType(path) !== 'text/html')) return quote + base + path;
    return original;
  });
  if (type === 'text/html') {
    source = source.replace(
      /\b(src|href)=(["'])(?:\.\/)?([\w./-]+)(?=[?#"'])/gi,
      (original, attr, quote, path) =>
        names.has(path) && assetType(path) !== 'text/html' ? attr + '=' + quote + base + path : original,
    );
    source = source.replace(
      /<head(?:\s[^>]*)?>/i,
      (head) =>
        head +
        '<meta name="asgard-release" content="' +
        id +
        '"><script type="module" src="/_release-notice.mjs"></script>',
    );
  }
  return source;
}
