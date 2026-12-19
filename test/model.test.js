import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCalendar, parseTable } from '../src/parse.js';
import { fitStrength, predict, simulate } from '../src/model.js';

const read = (name) => readFileSync(new URL(`fixtures/${name}.html`, import.meta.url), 'utf8');
const all = [1, 2, 3, 4].flatMap((g) => parseCalendar(read(`calendar-${g}`)));
const model = fitStrength(all);
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);

test('recovers known strengths from made-up results', () => {
  const truth = { A: 6, B: 2, C: -2, D: -6 };
  const matches = [];
  for (let i = 0; i < 20; i++)
    for (const home of 'ABCD') for (const away of 'ABCD')
      if (home !== away) matches.push({ home, away, homeGoals: 30 + truth[home] - truth[away] + 2 + (i % 2 ? 1 : -1), awayGoals: 30, played: true });
  const fit = fitStrength(matches);
  for (const t of 'ABCD') near(fit.strength(t), truth[t], 0.3);
  near(fit.homeEdge, 2, 0.3);
});

test('beats guessing on matches it has not seen', () => {
  assert.ok(model.check.correct / model.check.matches > 0.65);
  assert.ok(model.check.averageMiss < model.check.naiveMiss);
});

test('chances add up and mirror the goal margin', () => {
  const p = predict(model, 'HERNANI AKOLA E.T.', 'BERA BERA');
  near(p.win + p.draw + p.loss, 1, 1e-9);
  assert.ok(p.margin > 5 && p.win > 0.75);
});

test('simulated places are a proper distribution', () => {
  const table = parseTable(read('table-3'));
  const left = parseCalendar(read('calendar-3')).filter((m) => !m.played);
  const out = simulate(model, table, left, 4000);
  for (const r of out.values()) near(r.places.reduce((a, b) => a + b), 1, 1e-9);
  for (let place = 0; place < 8; place++) near([...out.values()].reduce((s, r) => s + r.places[place], 0), 1, 1e-9);
});

test('a finished league leaves nothing to chance', () => {
  const table = [{ team: 'BERA BERA', points: 4, goalsFor: 9, goalsAgainst: 1 }, { team: 'AIALA ZKE', points: 2, goalsFor: 5, goalsAgainst: 5 }];
  assert.deepEqual(simulate(model, table, [], 50).get('BERA BERA').places, [1, 0]);
});
