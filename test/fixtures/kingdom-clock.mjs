import { readFileSync } from 'node:fs';

const path = process.env.ASGARD_TEST_CLOCK_FILE;
if (path) Date.now = () => Number(readFileSync(path, 'utf8'));
