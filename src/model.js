// Team strength, measured in goals against an average Liga A team.
//
// Each result is read as: goal margin = home edge + home strength - away strength + luck.
// Strengths are pulled towards zero (the average) by an amount chosen by testing which
// setting best predicts matches it has not seen. The same maths gives how unsure each
// strength is, and that uncertainty is carried into every prediction.

function cholesky(a) {
  const n = a.length;
  const l = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = a[i][j];
      for (let k = 0; k < j; k++) s -= l[i][k] * l[j][k];
      l[i][j] = i === j ? Math.sqrt(s) : s / l[j][j];
    }
  }
  return l;
}

function inverse(a) {
  const n = a.length;
  const l = cholesky(a);
  const inv = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let c = 0; c < n; c++) {
    const y = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let s = i === c ? 1 : 0;
      for (let k = 0; k < i; k++) s -= l[i][k] * y[k];
      y[i] = s / l[i][i];
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = y[i];
      for (let k = i + 1; k < n; k++) s -= l[k][i] * inv[k][c];
      inv[i][c] = s / l[i][i];
    }
  }
  return inv;
}

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const row = (n, h, a) => {
  const x = new Array(n + 1).fill(0);
  x[h] = 1;
  x[a] = -1;
  x[n] = 1; // home edge
  return x;
};

function solve(rows, margins, size, shrink) {
  const a = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => (i === j ? (i === size - 1 ? 0.5 : shrink) : 0)));
  const b = new Array(size).fill(0);
  rows.forEach((x, m) => {
    for (let i = 0; i < size; i++) {
      if (!x[i]) continue;
      b[i] += x[i] * margins[m];
      for (let j = 0; j < size; j++) a[i][j] += x[i] * x[j];
    }
  });
  const inv = inverse(a);
  return { inv, beta: inv.map((r) => dot(r, b)) };
}

export function fitStrength(matches) {
  const played = matches.filter((m) => m.played);
  const teams = [...new Set(matches.flatMap((m) => [m.home, m.away]))].sort();
  const index = new Map(teams.map((t, i) => [t, i]));
  const n = teams.length;
  const rows = played.map((m) => row(n, index.get(m.home), index.get(m.away)));
  const margins = played.map((m) => m.homeGoals - m.awayGoals);

  let best = null;
  for (const shrink of [0.1, 0.2, 0.35, 0.5, 0.75, 1, 1.5, 2, 3, 5]) {
    const { inv, beta } = solve(rows, margins, n + 1, shrink);
    // Exact leave-one-out error for a linear fit: each match predicted without itself.
    const unseen = rows.map((x, i) => {
      const leverage = dot(x, inv.map((r) => dot(r, x)));
      return margins[i] - (margins[i] - dot(x, beta)) / (1 - leverage);
    });
    const squared = unseen.reduce((s, p, i) => s + (margins[i] - p) ** 2, 0);
    if (!best || squared < best.squared) best = { shrink, inv, beta, unseen, squared };
  }

  const { inv, beta, unseen, shrink } = best;
  const residual = margins.reduce((s, y, i) => s + (y - dot(rows[i], beta)) ** 2, 0);
  const penalty = beta.slice(0, n).reduce((s, b) => s + shrink * b * b, 0) + 0.5 * beta[n] ** 2;
  const variance = (residual + penalty) / Math.max(1, margins.length);
  const decided = margins.map((y, i) => [y, unseen[i]]).filter(([y]) => y !== 0);

  return {
    teams,
    index,
    beta,
    variance,
    covariance: inv.map((r) => r.map((v) => v * variance)),
    homeEdge: beta[n],
    strength: (team) => beta[index.get(team)],
    spread: (team) => Math.sqrt(inv[index.get(team)][index.get(team)] * variance),
    check: {
      matches: decided.length,
      correct: decided.filter(([y, p]) => Math.sign(y) === Math.sign(p)).length,
      averageMiss: margins.reduce((s, y, i) => s + Math.abs(y - unseen[i]), 0) / margins.length,
      naiveMiss: margins.reduce((s, y) => s + Math.abs(y), 0) / margins.length,
    },
  };
}

function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail =
    Math.exp((-z * z) / 2) * 0.3989422804 *
    t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}

/** Chances for the home side. */
export function predict(model, home, away) {
  const x = row(model.teams.length, model.index.get(home), model.index.get(away));
  const margin = dot(x, model.beta);
  const sd = Math.sqrt(model.variance + dot(x, model.covariance.map((r) => dot(r, x))));
  const loss = normalCdf((-0.5 - margin) / sd);
  const win = 1 - normalCdf((0.5 - margin) / sd);
  return { margin, win, draw: 1 - win - loss, loss };
}

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays the remaining matches many times over. Returns the chance of each finishing place. */
export function simulate(model, table, remaining, runs = 20000) {
  const next = random(2027);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
  const l = cholesky(model.covariance);
  const size = model.beta.length;
  const slot = new Map(table.map((r, i) => [r.team, i]));
  const places = table.map(() => new Array(table.length).fill(0));
  const pointsTotal = table.map(() => 0);
  const sd = Math.sqrt(model.variance);
  for (let run = 0; run < runs; run++) {
    const z = Array.from({ length: size }, gauss);
    const b = model.beta.map((m, i) => m + dot(l[i], z));
    const state = table.map((r, i) => ({ i, points: r.points, diff: r.goalsFor - r.goalsAgainst, coin: next() }));
    for (const m of remaining) {
      const margin = Math.round(
        b[size - 1] + b[model.index.get(m.home)] - b[model.index.get(m.away)] + sd * gauss(),
      );
      const h = state[slot.get(m.home)];
      const a = state[slot.get(m.away)];
      h.diff += margin;
      a.diff -= margin;
      h.points += margin > 0 ? 2 : margin === 0 ? 1 : 0;
      a.points += margin < 0 ? 2 : margin === 0 ? 1 : 0;
    }
    state.forEach((s) => (pointsTotal[s.i] += s.points));
    state.sort((p, q) => q.points - p.points || q.diff - p.diff || q.coin - p.coin);
    state.forEach((s, place) => places[s.i][place]++);
  }
  return new Map(
    table.map((r, i) => [r.team, { places: places[i].map((c) => c / runs), points: pointsTotal[i] / runs }]),
  );
}
