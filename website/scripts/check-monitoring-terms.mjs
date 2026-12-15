import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const vocabulary = JSON.parse(await readFile(new URL('../app/monitoring-terms.json', import.meta.url), 'utf8'));
assert.equal(vocabulary.mapsToEnglish, 'monitoring');
const codes = new Set();
for (const entry of vocabulary.languages) {
  assert.match(entry.code, /^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/);
  assert.ok(!codes.has(entry.code), 'Duplicate language: ' + entry.code);
  codes.add(entry.code);
  assert.equal(entry.english, 'monitoring');
  assert.ok(entry.language && entry.terms.length);
  assert.equal(new Set(entry.terms).size, entry.terms.length, 'Duplicate term: ' + entry.code);
  for (const term of entry.terms) assert.ok(term.trim() === term && term.length > 0);
}
console.log('Validated monitoring terms for ' + codes.size + ' languages.');
