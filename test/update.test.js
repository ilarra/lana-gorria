import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { config } from '../src/config.js';
import { parseCalendar, parseTable } from '../src/parse.js';
import { build, checkedTable } from '../src/update.js';

const read = (name) => readFileSync(new URL(`fixtures/${name}.html`, import.meta.url), 'utf8');
const groups = [1, 2, 3, 4].map((id) => ({
  id, ...config.groups[id], matches: parseCalendar(read(`calendar-${id}`)), table: parseTable(read(`table-${id}`)),
}));

test('keeps the official table when it agrees with the results', () => {
  assert.equal(checkedTable(groups[2].table, groups[2].matches), groups[2].table);
});

test('rebuilds the table when the site sends one full of zeros', () => {
  const zeros = groups[1].table.map((r) => ({ ...r, points: 0, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 })).reverse();
  assert.deepEqual(checkedTable(zeros, groups[1].matches), groups[1].table);
});

test('builds the page data', () => {
  const data = build(groups);
  const us = data.teams.find((t) => t.us);
  assert.equal(us.table.points, 2);
  assert.ok(us.outlook.points > 2);
  assert.deepEqual([us.previous.position, us.previous.won, us.previous.drawn, us.previous.lost], [3, 7, 1, 1]);
  assert.equal(data.matches.length, 16);
  assert.deepEqual(data.crossover, { ours: 'Grupo B', theirs: 'Grupo A', won: 4, drawn: 0, lost: 0 });
});
