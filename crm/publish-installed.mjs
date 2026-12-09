import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { releaseStore } from './releases.mjs';

const dir = process.env.ASGARD_DATA || '/var/lib/asgard';
const db = new DatabaseSync(join(dir, 'world.sqlite'), { timeout: 5000 });
try {
  const source = fileURLToPath(new URL('../public/', import.meta.url));
  const releases = releaseStore(db, join(dir, 'releases'), source, process.env.ASGARD_BUILD_REF);
  const policy = releases.settings();
  if (policy.stable !== releases.installed || policy.rollout || policy.pins.length) {
    releases.change('deploy', {
      action: 'publish',
      build: releases.installed,
      request: randomUUID(),
      revision: policy.rev,
      reason: 'Публикация установленного выпуска для всех игроков',
    });
  }
  console.log(releases.installed);
} finally {
  db.close();
}
