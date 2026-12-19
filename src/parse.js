const entities = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', apos: "'" };

const text = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (all, n) => entities[n.toLowerCase()] ?? all)
    .replace(/\s+/g, ' ')
    .trim();

// The site writes the same team in different letter case on different pages.
export const teamKey = (name) => text(name).toLocaleUpperCase('es').normalize('NFC');

const isoDate = (s) => {
  const m = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

const titleCase = (s) => s.toLocaleLowerCase('es').replace(/(^|[\s(])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('es'));

/** Every match of a group, from the federation's calendar fragment. */
export function parseCalendar(html) {
  const matches = [];
  const marker =
    /Jornada\s+(\d+)\s+\((\d{2}\/\d{2}\/\d{4})\)|class="row date"|class="row metas"|class="row partido"/g;
  const marks = [...html.matchAll(marker)];
  let round = null;
  let roundDate = null;
  let day = null;
  let meta = {};
  marks.forEach((mark, i) => {
    const block = html.slice(mark.index, marks[i + 1]?.index ?? html.length);
    if (mark[1]) {
      round = Number(mark[1]);
      roundDate = isoDate(mark[2]);
      day = null;
      meta = {};
    } else if (mark[0].includes('row date')) {
      day = isoDate(block);
    } else if (mark[0].includes('row metas')) {
      const time = block.match(/fa-clock-o[\s\S]*?<span>\s*(\d{1,2}:\d{2})\s*<\/span>/)?.[1] ?? null;
      const venue = text(block.match(/fa-map-marker[\s\S]*?<span>([\s\S]*?)<\/span>/)?.[1] ?? '');
      const id = block.match(/data-partido="(\d+)"/)?.[1] ?? null;
      meta = { id, time, venue: !venue || /sin definir/i.test(venue) ? null : titleCase(venue) };
    } else {
      const teams = [...block.matchAll(/class="equipo[^"]*">([\s\S]*?)<\/div>/g)].map((m) => teamKey(m[1]));
      if (teams.length !== 2) throw new Error(`Round ${round}: expected 2 teams in a match, found ${teams.length}`);
      const goals = (side) => {
        const m = block.match(new RegExp(`class="${side}[^"]*">\\s*(\\d+)\\s*<`));
        return m ? Number(m[1]) : null;
      };
      const homeGoals = goals('local');
      const awayGoals = goals('visitante');
      matches.push({
        id: meta.id ?? null,
        round,
        date: day ?? roundDate,
        dateConfirmed: day !== null,
        time: meta.time ?? null,
        venue: meta.venue ?? null,
        home: teams[0],
        away: teams[1],
        homeGoals,
        awayGoals,
        played: homeGoals !== null && awayGoals !== null,
      });
      meta = {};
    }
  });
  return matches;
}

/** The official table, in the federation's own order. */
export function parseTable(html) {
  const rows = [...html.matchAll(/<tr[\s\S]*?<\/tr>/gi)]
    .map((r) => [...r[0].matchAll(/<t[dh][\s\S]*?<\/t[dh]>/gi)].map((c) => text(c[0])));
  return rows
    .filter((c) => c.length >= 10 && /^\d+$/.test(c[0]))
    .map((c) => {
      const [position, points, played, won, drawn, lost, , goalsFor, goalsAgainst] =
        [c[0], ...c.slice(2, 10)].map(Number);
      return { team: teamKey(c[1]), position, points, played, won, drawn, lost, goalsFor, goalsAgainst };
    });
}
