import { readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { config, shortName } from './config.js';
import { parseCalendar, parseTable } from './parse.js';
import { fitStrength, predict, simulate } from './model.js';

const endpoint =
  'https://www.gieskubaloia.eus/site/contenido/themes/fgbalonmano/core/public/content/competicion/ajax-content.php';
export const dataFile = fileURLToPath(new URL('../public/data.json', import.meta.url));

async function fetchPart(group, part) {
  const body = new URLSearchParams({
    lang: 'es', mobile: '0', verjornada: '0', templateSlug: 'ligas',
    template: part === 'jornadas' ? 'calendario' : 'resultados',
    templateName: part,
    f_temporada: config.season, f_referencia: config.reference, f_categoria: config.category, f_grupo: group,
    f_jornada: '',
    // The table only counts matches up to this date, and is all zeros without it.
    f_proxjornada: `${new Date().getFullYear() + 1}-12-31`,
  });
  const res = await fetch(endpoint, { method: 'POST', body, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Federation site answered ${res.status} for group ${group}`);
  return res.text();
}

/** The official table if it matches the results, otherwise one worked out from them. */
export function checkedTable(official, matches) {
  const rows = official.map(({ team }) => {
    const r = { team, position: 0, points: 0, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 };
    for (const m of matches) {
      if (!m.played || (m.home !== team && m.away !== team)) continue;
      const [scored, conceded] = m.home === team ? [m.homeGoals, m.awayGoals] : [m.awayGoals, m.homeGoals];
      r.played++;
      r.goalsFor += scored;
      r.goalsAgainst += conceded;
      r[scored > conceded ? 'won' : scored < conceded ? 'lost' : 'drawn']++;
    }
    r.points = r.won * 2 + r.drawn;
    return r;
  });
  if (rows.every((r, i) => r.played === official[i].played)) return official;
  rows.sort((a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst));
  return rows.map((r, i) => ({ ...r, position: i + 1 }));
}

/** How the current group's two halves have done against each other since it began. */
export function crossover(groups, current, team) {
  const origin = (t) => groups.find((g) => g.phase < current.phase && g.table.some((r) => r.team === t))?.name;
  const ours = origin(team);
  const out = { ours, theirs: null, won: 0, drawn: 0, lost: 0 };
  for (const m of groups.filter((g) => g.phase === current.phase).flatMap((g) => g.matches)) {
    const [h, a] = [origin(m.home), origin(m.away)];
    if (!m.played || h === a) continue;
    out.theirs = h === ours ? a : h;
    const diff = (m.homeGoals - m.awayGoals) * (h === ours ? 1 : -1);
    out[diff > 0 ? 'won' : diff < 0 ? 'lost' : 'drawn']++;
  }
  return out;
}

export async function download() {
  const ids = Object.keys(config.groups);
  return Promise.all(
    ids.map(async (id) => {
      const [calendar, table] = await Promise.all([fetchPart(id, 'jornadas'), fetchPart(id, 'clasificacion')]);
      const matches = parseCalendar(calendar);
      const group = { id: Number(id), ...config.groups[id], matches, table: checkedTable(parseTable(table), matches) };
      if (!group.matches.length || !group.table.length) throw new Error(`Group ${id} came back empty. Has the site changed?`);
      return group;
    }),
  );
}

const round = (x, d = 3) => Number(x.toFixed(d));

export function build(groups, now = new Date()) {
  const all = groups.flatMap((g) => g.matches);
  const model = fitStrength(all);
  const current = groups.find((g) => g.id === config.currentGroup);
  if (!current?.table.some((r) => r.team === config.team)) throw new Error(`${config.team} is not in the current group`);
  const remaining = current.matches.filter((m) => !m.played);
  const outlook = simulate(model, current.table, remaining);
  const earlier = groups.filter((g) => g.phase < current.phase);

  const teams = current.table.map((r) => {
    const before = earlier.find((g) => g.table.some((x) => x.team === r.team));
    const past = before?.table.find((x) => x.team === r.team);
    return {
      id: r.team,
      name: shortName(r.team),
      us: r.team === config.team,
      table: r,
      strength: round(model.strength(r.team), 2),
      spread: round(model.spread(r.team), 2),
      outlook: { points: round(outlook.get(r.team).points, 1), places: outlook.get(r.team).places.map((p) => round(p)) },
      previous: past && {
        group: before.name, position: past.position, of: before.table.length,
        won: past.won, drawn: past.drawn, lost: past.lost,
        scored: round(past.goalsFor / past.played, 1), conceded: round(past.goalsAgainst / past.played, 1),
      },
    };
  });

  const ours = groups
    .filter((g) => g.phase <= current.phase)
    .sort((a, b) => a.phase - b.phase)
    .flatMap((g) => g.matches.map((m) => ({ ...m, group: g.name, current: g.id === current.id })))
    .filter((m) => m.home === config.team || m.away === config.team)
    .map((m) => {
      const atHome = m.home === config.team;
      const opponent = atHome ? m.away : m.home;
      const out = {
        group: m.group, current: m.current, round: m.round, date: m.date, dateConfirmed: m.dateConfirmed,
        time: m.time, venue: m.venue, atHome, opponent: shortName(opponent), opponentId: opponent, played: m.played,
      };
      if (m.played) return { ...out, us: atHome ? m.homeGoals : m.awayGoals, them: atHome ? m.awayGoals : m.homeGoals };
      const p = predict(model, m.home, m.away);
      return {
        ...out,
        chance: { win: round(atHome ? p.win : p.loss), draw: round(p.draw), loss: round(atHome ? p.loss : p.win) },
        margin: round(atHome ? p.margin : -p.margin, 1),
      };
    });

  return {
    updated: now.toISOString(),
    group: current.name,
    source: `https://www.gieskubaloia.eus/es/competicion/resultados-clasificaciones/?temporada=${config.season}&referencia=${config.reference}&categoria=${config.category}&grupo=${config.currentGroup}`,
    teams,
    matches: ours,
    crossover: crossover(groups, current, config.team),
    model: { homeEdge: round(model.homeEdge, 1), checked: model.check.matches, correct: model.check.correct, averageMiss: round(model.check.averageMiss, 1) },
  };
}

/** Downloads and rebuilds. The old file stays untouched if anything goes wrong. */
export async function update() {
  const data = build(await download());
  const previous = await readFile(dataFile, 'utf8').then(JSON.parse, () => null);
  const count = (d) => d?.matches.filter((m) => m.played).length ?? 0;
  if (previous?.group === data.group && count(data) < count(previous))
    throw new Error('The site returned fewer results than we already have, so the saved data was kept');
  await writeFile(`${dataFile}.tmp`, JSON.stringify(data, null, 1));
  await rename(`${dataFile}.tmp`, dataFile);
  return data;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = await update();
  console.log(`Saved ${data.matches.filter((m) => m.played).length} results and ${data.matches.filter((m) => !m.played).length} upcoming matches`);
}
