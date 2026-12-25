// The made-up artist the tests run on. Tests never read src/settings, so they pass for any artist.
import { readFileSync } from 'node:fs';

export const demo = (name) => JSON.parse(readFileSync(new URL(`./demo/${name}.json`, import.meta.url), 'utf8'));
