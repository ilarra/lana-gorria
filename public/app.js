const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pct = (p) => (p > 0 && p < 0.01 ? 'under 1%' : p < 1 && p > 0.99 ? 'over 99%' : `${Math.round(p * 100)}%`);
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const day = (iso, options) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
const shortDay = (iso) => day(iso, { day: 'numeric', month: 'short' });
const place = (m) => (m.atHome ? 'Home' : 'Away');
const result = (m) => (m.us > m.them ? 'Won' : m.us < m.them ? 'Lost' : 'Drew');

// Dates are compared in Oñati time, wherever the phone happens to be.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

function when(m) {
  if (m.dateConfirmed) return `${day(m.date, { weekday: 'long', day: 'numeric', month: 'long' })}${m.time ? ` at ${m.time}` : ''}`;
  return `Weekend of ${day(m.date, { day: 'numeric', month: 'long' })}, time not set yet`;
}

function expected(m) {
  const goals = Math.round(Math.abs(m.margin));
  if (goals === 0) return 'Too close to call.';
  return m.margin > 0 ? `Expected to win by about ${plural(goals, 'goal')}.` : `Expected to lose by about ${plural(goals, 'goal')}.`;
}

function court(data) {
  const next = data.matches.filter((m) => !m.played).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (!next) {
    const us = data.teams.find((t) => t.us);
    return `<div class="court"><h2>Finished ${ordinal(us.table.position)}</h2><p>Every match in ${esc(data.group)} has been played.</p>
      <div class="nine"></div><div class="area"><strong>${us.table.points}</strong>points</div></div>`;
  }
  const waiting = next.date < today;
  return `<div class="court">
    <div class="nine" aria-hidden="true"></div>
    <h2>${esc(next.opponent)} ${next.atHome ? 'at home' : 'away'}</h2>
    <p>${waiting ? 'Waiting for the result' : when(next)}</p>
    ${next.venue ? `<p>${esc(next.venue)}</p>` : ''}
    <p>${expected(next)}</p>
    <div class="area"><strong>${pct(next.chance.win)}</strong>chance to win</div>
  </div>`;
}

function table(data) {
  const us = data.teams.find((t) => t.us);
  const top = us.outlook.places;
  const likely = top.indexOf(Math.max(...top)) + 1;
  const done = data.matches.every((m) => m.played || !m.current);
  return `<section><h2>${esc(data.group)} table</h2>
    <p class="intro">The top four from each previous group, playing each other once.</p>
    <table><thead><tr><th>#</th><th>Team</th><th>Played</th><th>Goals +/−</th><th>Points</th></tr></thead><tbody>
    ${data.teams.map(({ name, us: mine, table: r }) => `<tr${mine ? ' class="us"' : ''}><td>${r.position}</td><td>${esc(name)}</td><td>${r.played}</td><td>${signed(r.goalsFor - r.goalsAgainst)}</td><td class="points">${r.points}</td></tr>`).join('')}
    </tbody></table>
    ${done ? '' : `<p class="finish"><strong>Most likely finish: ${ordinal(likely)}.</strong> Chance of winning the group ${pct(top[0])}, top three ${pct(top[0] + top[1] + top[2])}.</p>`}
  </section>`;
}

function run(data) {
  const played = data.matches.filter((m) => m.played);
  const narrow = matchMedia('(max-width: 40rem)').matches;
  const W = narrow ? 360 : 1040;
  const size = narrow ? 12 : 14;
  const diffs = played.map((m) => m.us - m.them);
  const max = Math.max(5, ...diffs);
  const min = Math.min(0, ...diffs);
  const top = 46;
  const plot = narrow ? 170 : 200;
  const y = (v) => top + ((max - v) / (max - min)) * plot;
  const H = top + plot + 48;
  const step = W / played.length;
  const bar = Math.min(40, step * 0.62);
  const splitAt = played.findIndex((m) => m.current);
  const bars = played.map((m, i) => {
    const d = diffs[i];
    const x = i * step + (step - bar) / 2;
    const h = Math.abs(y(d) - y(0));
    const r = Math.min(4, h);
    const s = d > 0 ? 1 : -1;
    const shape = d === 0
      ? `<rect class="bar" x="${x}" y="${y(0) - 2}" width="${bar}" height="4" rx="2"/>`
      : `<path class="bar" d="M${x} ${y(0)}V${y(d) + s * r}Q${x} ${y(d)} ${x + r} ${y(d)}H${x + bar - r}Q${x + bar} ${y(d)} ${x + bar} ${y(d) + s * r}V${y(0)}Z"/>`;
    const label = d >= 0 ? y(d) - 6 : y(d) + size + 3;
    return `${shape}<text class="value" x="${x + bar / 2}" y="${label}" text-anchor="middle" font-size="${size}">${signed(d)}</text>
      <rect class="hit" data-i="${i}" x="${i * step}" y="${top - 22}" width="${step}" height="${plot + 46}" tabindex="0" role="img" aria-label="${esc(describe(m))}"/>`;
  }).join('');
  const split = splitAt > 0
    ? `<line class="split" x1="${splitAt * step}" x2="${splitAt * step}" y1="22" y2="${H - 20}"/>
       <text x="0" y="14" font-size="${size}">${esc(played[0].group)}</text>
       <text x="${W}" y="14" text-anchor="end" font-size="${size}">${esc(data.group)}</text>`
    : '';
  const wins = diffs.filter((d) => d > 0).length;
  const draws = diffs.filter((d) => d === 0).length;
  return `<section><h2>${plural(wins, 'win')}${draws ? `, ${plural(draws, 'draw')}` : ''} and ${plural(played.length - wins - draws, 'loss').replace('losss', 'losses')} so far</h2>
    <p class="intro">Goals won or lost by in each match, across both groups. Tap a bar for the score.</p>
    <div class="run"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Goal difference in each match">
      ${split}<line class="zero" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>${bars}
      <text x="0" y="${H - 2}" font-size="${size}">${shortDay(played[0].date)}</text>
      <text x="${W}" y="${H - 2}" text-anchor="end" font-size="${size}">${shortDay(played.at(-1).date)}</text>
    </svg><p class="read" aria-live="polite">${esc(describe(played.at(-1)))}</p></div>
    <details><summary>All results</summary><table class="results"><thead><tr><th>Date</th><th>Opponent</th><th>Where</th><th>Score</th></tr></thead><tbody>
    ${[...played].reverse().map((m) => `<tr><td>${shortDay(m.date)}</td><td>${esc(m.opponent)}</td><td>${place(m)}</td><td class="points">${m.us}–${m.them}</td></tr>`).join('')}
    </tbody></table></details></section>`;
}

const describe = (m) => `${result(m)} ${m.us}–${m.them} ${m.atHome ? 'at home to' : 'away at'} ${m.opponent}, ${shortDay(m.date)}`;

function fixtures(data) {
  const left = data.matches.filter((m) => !m.played).sort((a, b) => a.date.localeCompare(b.date));
  if (!left.length) return '';
  const wins = left.reduce((s, m) => s + m.chance.win, 0);
  return `<section><h2>${plural(left.length, 'match').replace('matchs', 'matches')} to go</h2>
    <p class="intro">On these odds, Aloña Mendi Lana Gorria would win about ${Math.round(wins)} of them.</p>
    <p class="key"><span style="--swatch:var(--gorria)">Win</span><span style="--swatch:var(--muted)">Draw</span><span style="--swatch:var(--track)">Loss</span></p>
    <ol class="fixtures">${left.map((m) => `<li>
      <span class="who">${esc(m.opponent)}</span><span class="pct">${pct(m.chance.win)}</span>
      <span class="meter" aria-hidden="true"><i class="w" style="flex:${m.chance.win}"></i><i class="d" style="flex:${m.chance.draw}"></i><i class="l" style="flex:${m.chance.loss}"></i></span>
      <span class="small">${place(m)}, ${m.dateConfirmed ? when(m) : `weekend of ${shortDay(m.date)}`}. ${expected(m)}</span></li>`).join('')}</ol></section>`;
}

function crossed(c) {
  const n = c.won + c.drawn + c.lost;
  if (!n) return '';
  return `<p class="crossed">Teams from ${esc(c.ours)} have won ${c.won} of ${plural(n, 'meeting')} with teams from ${esc(c.theirs)} since the groups were mixed${n < 8 ? ', so ratings between the two sides can still move a lot' : ''}.</p>`;
}

function strength(data) {
  const teams = [...data.teams].sort((a, b) => b.strength - a.strength);
  const low = Math.floor(Math.min(0, ...teams.map((t) => t.strength - t.spread)));
  const high = Math.ceil(Math.max(0, ...teams.map((t) => t.strength + t.spread)));
  const x = (v) => ((v - low) / (high - low)) * 100;
  const rank = teams.findIndex((t) => t.us) + 1;
  const head = rank === 1 ? 'The strongest team on results so far' : `${ordinal(rank)} strongest on results so far`;
  return `<section class="strength"><h2>${head}</h2>
    <p class="intro">Goals better than an average Liga A team, allowing for who each side has played. The bar shows how sure we can be: overlapping bars mean two teams are hard to separate. Open a team for its record.</p>
    ${crossed(data.crossover)}
    ${teams.map((t) => {
      const p = t.previous;
      const met = data.matches.filter((m) => m.played && m.opponentId === t.id);
      return `<details${t.us ? ' class="us"' : ''}><summary><span class="label">${esc(t.name)}</span>
        <span class="scale" style="--mid:${x(0)}%" aria-hidden="true"><i class="range" style="left:${x(t.strength - t.spread)}%;width:${x(t.strength + t.spread) - x(t.strength - t.spread)}%"></i><i class="dot" style="left:${x(t.strength)}%"></i></span>
        <span class="num">${signed(Number(t.strength.toFixed(1)))}</span></summary>
        <dl>${p ? `<dt>${esc(p.group)}</dt><dd>${ordinal(p.position)} of ${p.of}, won ${p.won}, drew ${p.drawn}, lost ${p.lost}</dd>
          <dt>Scored</dt><dd>${p.scored} a match</dd><dt>Conceded</dt><dd>${p.conceded} a match</dd>` : ''}
          ${t.us ? '' : `<dt>Against us</dt><dd>${met.length ? met.map((m) => esc(describe(m))).join('<br>') : 'Not played yet'}</dd>`}
          <dt>Likely points</dt><dd>${t.outlook.points} by the end of ${esc(data.group)}</dd></dl></details>`;
    }).join('')}</section>`;
}

function render(data) {
  const us = data.teams.find((t) => t.us);
  const updated = new Date(data.updated);
  const stale = Date.now() - updated > 3 * 864e5;
  const m = data.model;
  const open = new Set([...app.querySelectorAll('details[open] summary')].map((s) => s.textContent));
  app.innerHTML = `<header><div class="brand"><img class="crest" src="alona-mendi.png" width="210" height="256" alt="Aloña Mendi K.E."><h1>Aloña Mendi Lana Gorria</h1></div><p class="standing">${ordinal(us.table.position)} in ${esc(data.group)} with ${plural(us.table.points, 'point')}</p></header>
    ${court(data)}
    <div class="grid">${table(data)}${fixtures(data)}</div>
    ${run(data)}
    ${strength(data)}
    <footer class="small">
      <p>Predictions come from every Liga A result this season. Tested on matches it had not seen, the method picked the winner in ${m.correct} of ${m.checked}, and missed the goal margin by ${m.averageMiss} on average. Playing at home is worth about ${m.homeEdge} goals.</p>
      <p>Teams level on points are split by goal difference here. The federation may use other rules.</p>
      <p>Results from the <a href="${esc(data.source)}">Gipuzkoa handball federation</a>, updated ${updated.toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.${stale ? ' <strong>New results may be missing.</strong>' : ''}</p>
    </footer>`;
  app.querySelectorAll('summary').forEach((s) => { if (open.has(s.textContent)) s.parentElement.open = true; });
  const played = data.matches.filter((x) => x.played);
  const read = app.querySelector('.read');
  app.querySelectorAll('.hit').forEach((hit) => {
    const show = () => { read.textContent = describe(played[hit.dataset.i]); };
    for (const e of ['pointerenter', 'focus', 'click']) hit.addEventListener(e, show);
  });
  app.removeAttribute('aria-busy');
}

let latest;
async function load() {
  try {
    const res = await fetch('data.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    const data = await res.json();
    if (data.updated !== latest?.updated) render((latest = data));
  } catch {
    if (!latest) app.innerHTML = '<p class="notice">The results could not be loaded. Check your connection and reload the page.</p>';
  }
}
load();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && load());
matchMedia('(max-width: 40rem)').addEventListener('change', () => latest && render(latest));
