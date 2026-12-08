import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { displayReleaseName } from './release-names.mjs';
import { stageBuild } from './release-builds.mjs';

const [source, label] = process.argv.slice(2);
if (!source) throw Error('Укажите каталог public.');
const dir = process.env.ASGARD_DATA || '/var/lib/asgard';
const db = new DatabaseSync(join(dir, 'world.sqlite'), { timeout: 5000 });
try {
  const id = stageBuild(db, join(dir, 'releases'), source, label);
  const build = db.prepare('SELECT rowid AS number,id,label,created FROM release_builds WHERE id=?').get(id);
  console.log('В библиотеке: «' + displayReleaseName(build) + '» · №' + build.number);
} finally {
  db.close();
}
