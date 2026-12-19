import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCalendar, parseTable } from '../src/parse.js';

const read = (name) => readFileSync(new URL(`fixtures/${name}.html`, import.meta.url), 'utf8');
const gorria = 'LANA GORRIA ALOÑA MENDI K.E.';

test('finds every match in every group', () => {
  assert.deepEqual([1, 2, 3, 4].map((g) => parseCalendar(read(`calendar-${g}`)).length), [45, 45, 28, 66]);
});

test('reads a played match', () => {
  const m = parseCalendar(read('calendar-2')).find((x) => x.home === gorria && x.round === 1);
  assert.deepEqual(m, {
    id: '127596', round: 1, date: '2026-10-10', dateConfirmed: true, time: '10:30',
    venue: 'Zubikoa Kiroldegia (Pista Urdina) (Oñati)', home: gorria, away: 'LARRAIOZ ZKE',
    homeGoals: 25, awayGoals: 21, played: true,
  });
});

test('an unscheduled match keeps its round date and has no score', () => {
  const m = parseCalendar(read('calendar-3')).find((x) => x.home === gorria && x.round === 2);
  assert.equal(m.date, '2027-01-17');
  assert.equal(m.dateConfirmed, false);
  assert.equal(m.time, null);
  assert.equal(m.venue, null);
  assert.equal(m.played, false);
});

for (const g of [1, 2, 3, 4]) {
  test(`match results add up to the official table, group ${g}`, () => {
    const matches = parseCalendar(read(`calendar-${g}`)).filter((m) => m.played);
    const table = parseTable(read(`table-${g}`));
    assert.ok(table.length >= 8);
    for (const r of table) {
      const mine = matches.filter((m) => m.home === r.team || m.away === r.team);
      const sum = { points: 0, goalsFor: 0, goalsAgainst: 0 };
      for (const m of mine) {
        const [f, a] = m.home === r.team ? [m.homeGoals, m.awayGoals] : [m.awayGoals, m.homeGoals];
        sum.goalsFor += f;
        sum.goalsAgainst += a;
        sum.points += f > a ? 2 : f === a ? 1 : 0;
      }
      assert.deepEqual(
        { played: mine.length, ...sum },
        { played: r.played, points: r.points, goalsFor: r.goalsFor, goalsAgainst: r.goalsAgainst },
        r.team,
      );
    }
  });
}
