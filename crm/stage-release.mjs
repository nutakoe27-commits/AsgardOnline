import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { stageBuild } from './release-builds.mjs';

const [source, label] = process.argv.slice(2);
if (!source || !label) throw Error('Укажите каталог public и название сборки.');
const dir = process.env.ASGARD_DATA || '/var/lib/asgard';
const db = new DatabaseSync(join(dir, 'world.sqlite'), { timeout: 5000 });
try {
  const id = stageBuild(db, join(dir, 'releases'), source, label);
  console.log('Сборка в библиотеке: ' + id + ' · ' + label);
} finally {
  db.close();
}
