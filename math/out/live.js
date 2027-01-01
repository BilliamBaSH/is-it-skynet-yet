// Written by math/build.mjs from score.mjs. Don’t edit it here.
// The math. Nothing here knows what the website looks like, and the website never imports this file.
// It reads data and returns plain numbers. math/build.mjs writes them to math/out/results.json.

// Where each level starts. The website decides what each one is called out loud and what color it is.
export const LEVELS = [
  { key: 'low', name: 'Low', from: 0 },
  { key: 'guarded', name: 'Guarded', from: 20 },
  { key: 'elevated', name: 'Elevated', from: 40 },
  { key: 'high', name: 'High', from: 60 },
  { key: 'severe', name: 'Severe', from: 80 },
];

// Task length (minutes) that puts a model on each level of the skills side.
export const SKILL_STEPS = [
  { from: 0, says: 'under an hour' },
  { from: 60, says: 'an hour or more' },
  { from: 480, says: 'a work day or more' },
  { from: 2400, says: 'a work week or more' },
  { from: 10020, says: 'a work month or more' },
];

// Every place an opinion can come from. X, Reddit and other social media came out on Dec 24, 2026 (see data/method.json).
export const SOURCES = [
  { key: 'polls', name: 'Polls', sphere: 'people' },
  { key: 'experts', name: 'Expert voices', sphere: 'experts' },
  { key: 'news', name: 'Superintelligence', sphere: 'news' },
  { key: 'models', name: 'The models', sphere: 'models' },
];
export const sourceOf = (i) => i.from || i.sphere;

export const WINDOW_DAYS = 90;
export const MIN_ITEMS = 10;
export const SIDES = ['yes', 'unsure', 'no'];

export const levelIndex = (score, levels = LEVELS) =>
  Math.max(
    0,
    levels.findLastIndex((l) => score >= l.from),
  );
export const skillIndex = (min) =>
  Math.max(
    0,
    SKILL_STEPS.findLastIndex((s) => min >= s.from),
  );

export function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
}
// Counts only if it's from the last 90 days, and not from the future.
export const isFresh = (i, today) => {
  const d = daysBetween(i.date, today);
  return d >= 0 && d <= WINDOW_DAYS;
};

// When two readers called the same piece, each one's call is worth half. So the share is the average of the two readings.
export function count(items) {
  const c = { yes: 0, unsure: 0, no: 0, n: 0 };
  for (const i of items)
    if (SIDES.includes(i.side)) {
      const two = SIDES.includes(i.second);
      c[i.side] += two ? 0.5 : 1;
      if (two) c[i.second] += 0.5;
      c.n++;
    }
  return c;
}

const share = (c) => (c.n ? (100 * c.yes) / c.n : null);

// One meter per sphere. A meter counts toward the word only when it has enough behind it.
// "picks" is the list of places to listen to. Leave it out and every place counts.
export function meters({ items, polls, today, picks }) {
  const on = (k) => !picks || picks.includes(k);
  const fresh = items.filter((i) => isFresh(i, today) && on(sourceOf(i)));
  const of = (sphere) => count(fresh.filter((i) => i.sphere === sphere));
  const off = (sphere) =>
    !SOURCES.some((s) => s.sphere === sphere && on(s.key)) &&
    items.some((i) => i.sphere === sphere && isFresh(i, today));
  const last = polls.main.waves.at(-1);
  const split = [...polls.main.waves].reverse().find((w) => w.no != null);
  const m = polls.main.margin ?? 3;
  const graded = (x) => (x.counts && x.score != null ? { ...x, level: LEVELS[levelIndex(x.score)].key } : x);
  const mk = (key, name, c, unit) => ({
    key,
    name,
    ...c,
    unit,
    score: share(c),
    counts: c.n >= MIN_ITEMS,
    range: c.n ? fairRange(c.yes, c.n) : null,
    ...(off(key) ? { off: true } : {}),
  });
  return [
    {
      key: 'people',
      name: 'People',
      yes: last.yes,
      unsure: split.unsure,
      no: 100 - last.yes - split.unsure,
      n: last.n,
      unit: 'adults polled',
      score: last.yes,
      counts: on('polls'),
      range: [last.yes - m, last.yes + m],
      asOf: last.label,
      ...(split === last ? {} : { splitAsOf: split.label }),
      ...(on('polls') ? {} : { off: true }),
    },
    mk('experts', 'Expert voices', of('experts'), 'pieces'),
    // Does the piece say superintelligence is here now? The rule is in data/super-news.json.
    mk('news', 'Superintelligence', of('news'), 'pieces'),
    // The AIs’ own answers are only for show. However many there are, they never count.
    { ...mk('models', 'The models', of('models'), 'answers'), counts: false },
  ].map(graded);
}

// The whole formula. Every group that counts gets its own level. If they all land on the same one, that's the word. If they don't,
// the level is "split" and the page says who says what. With nothing to go on it gives no answer instead of a guess.
export const SPLIT = 'split';
const wordOf = (scores, levels) => {
  const l = new Set(scores.map((s) => LEVELS[levelIndex(s, levels)].key));
  return l.size > 1 ? SPLIT : [...l][0];
};
const counting = (ms) => ms.filter((m) => m.counts && m.score != null);

// The closest edge to one score: which level is past it, how far, and which way.
function edge(score) {
  const i = levelIndex(score);
  const down = i > 0 ? score - LEVELS[i].from : Infinity;
  const up = i < LEVELS.length - 1 ? LEVELS[i + 1].from - score : Infinity;
  return down <= up ? { to: LEVELS[i - 1].key, by: down, way: 'down' } : { to: LEVELS[i + 1].key, by: up, way: 'up' };
}

export function verdict(ms) {
  const used = counting(ms);
  if (!used.length) return { level: null, used: [], near: null };
  // Whoever is closest to changing levels.
  const near = used.map((m) => ({ key: m.key, ...edge(m.score) })).sort((a, b) => a.by - b.by)[0];
  // What the page would say if only that group moved.
  const after = new Set(used.map((m) => (m.key === near.key ? near.to : LEVELS[levelIndex(m.score)].key)));
  near.word = after.size > 1 ? SPLIT : near.to;
  return { level: wordOf(used.map((m) => m.score)), used: used.map((m) => m.key), near };
}

// A whole-number cutoff that would change today's word, for the list of weak spots. It tries the group closest to an edge first.
export function cutoffExample(ms) {
  const place = ['first', 'second', 'third', 'fourth', 'fifth'];
  const scores = counting(ms)
    .map((m) => m.score)
    .sort((a, b) => edge(a).by - edge(b).by);
  for (const s of scores) {
    const i = levelIndex(s);
    const down = Math.floor(s);
    for (const [step, from] of [
      [i + 1, down],
      [i, down + 1],
    ]) {
      if (step < 1 || step >= LEVELS.length || from <= LEVELS[step - 1].from) continue;
      if (
        wordOf(
          scores,
          LEVELS.map((l, k) => (k === step ? { ...l, from } : l)),
        ) !== wordOf(scores)
      )
        return `Start the ${place[step]} one at ${from} and today’s word changes.`;
    }
  }
  return '';
}

// How far off a share could be if the sample were random (95%, Wilson). Ours isn't random, so the real doubt is bigger.
export function fairRange(yes, n) {
  const z = 1.96;
  const p = yes / n;
  const a = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / a;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / a;
  return [Math.max(0, 100 * (c - h)), Math.min(100, 100 * (c + h))];
}

// The same math done other fair ways. The page shows every one of them, whichever word it gives.
export function whatIf(d) {
  const ms = meters(d);
  const v = verdict(ms);
  const used = (k) => v.used.includes(k);
  if (!v.level) return [];
  const run = (label, list) => ({
    label,
    level: verdict(list).level,
    parts: counting(list).map((m) => ({ key: m.key, score: m.score, level: LEVELS[levelIndex(m.score)].key })),
  });
  const edit = (f) => ms.map((m) => (m.counts ? { ...m, ...f(m) } : m));
  const out = [{ ...run('How we do it', ms), ours: true }];
  const one = ms.find((m) => used(m.key) && m.key === 'experts');
  const down = one && edge(one.score).way === 'down';
  if (one && (down ? one.yes : one.no))
    out.push(
      run(
        down ? 'One expert’s yes was really a no' : 'One expert’s no was really a yes',
        edit((m) =>
          m.key === one.key ? { score: (100 * (down ? Math.max(0, m.yes - 1) : m.yes + Math.min(1, m.no))) / m.n } : {},
        ),
      ),
    );
  if (d.items.some((i) => i.second && isFresh(i, d.today)))
    for (const [k, who] of [
      ['side', 'first'],
      ['second', 'second'],
    ]) {
      // The items only hold pieces where both readers found an answer. "alone" has everything that reader found an answer in, counted before the other one had a say.
      const c = d.alone?.[k === 'side' ? 0 : 1];
      const list = meters({
        ...d,
        items: d.items.map((i) => (i.second ? { ...i, side: i[k], second: undefined } : i)),
      });
      out.push(
        run(
          `Only the ${who} reader’s calls`,
          list.map((m) =>
            c && m.key === 'experts' && !m.off ? { ...m, ...c, score: share(c), counts: c.n >= MIN_ITEMS } : m,
          ),
        ),
      );
    }
  if (d.items.some((i) => i.paid && isFresh(i, d.today)))
    out.push(run('Without anyone paid by an AI company', meters({ ...d, items: d.items.filter((i) => !i.paid) })));
  if (used('news') && v.used.length > 1)
    out.push(
      run(
        'Without the superintelligence pieces',
        ms.filter((m) => m.key !== 'news'),
      ),
    );
  if (used('people') && v.used.length > 1)
    out.push(
      run(
        'Only the poll',
        ms.filter((m) => m.key === 'people'),
      ),
    );
  const yg = d.polls.second?.waves.at(-1);
  if (yg && used('people'))
    out.push(
      run(
        'YouGov’s poll instead',
        edit((m) => (m.key === 'people' ? { score: yg.yes } : {})),
      ),
    );
  out.push(
    run(
      '“Not sure” is half a yes',
      edit((m) => ({ score: m.score + (50 * m.unsure) / (m.yes + m.unsure + m.no) })),
    ),
  );
  out.push(
    run(
      '“Not sure” doesn’t count at all',
      edit((m) => ({ score: m.yes + m.no ? (100 * m.yes) / (m.yes + m.no) : 0 })),
    ),
  );
  // How this site did it until version 0.10.
  if (v.used.length > 1) {
    const score = counting(ms).reduce((s, m) => s + m.score, 0) / v.used.length;
    const level = LEVELS[levelIndex(score)].key;
    out.push({ label: 'The old way, with the groups averaged', level, parts: [{ key: 'all', score, level }] });
  }
  return out;
}

// Everything that changes when somebody picks who to listen to. The build runs it once for today's mix, and the page
// runs the same function in the visitor's browser for any other mix, so the two can't disagree.
export function answer(d, picks) {
  const x = { ...d, picks };
  const ms = meters(x);
  return { picks: picks || d.picks || SOURCES.map((s) => s.key), meters: ms, ...verdict(ms), whatIf: whatIf(x) };
}
// Each place: how many of its items count, how many are waiting to be read, when one was last read, and when we last looked for new ones.
export const places = (d, reads = {}, waiting = []) =>
  SOURCES.map((s) => ({
    ...s,
    fresh: s.key === 'polls' ? 1 : d.items.filter((i) => sourceOf(i) === s.key && isFresh(i, d.today)).length,
    waiting: waiting.filter((i) => i.from === s.key).length,
    ...reads[s.key],
  }));

// Where a task length sits across the five levels, 0 to 100. Each level is a fifth, whatever its hours.
export function skillPlace(min) {
  const i = skillIndex(min);
  const a = Math.max(SKILL_STEPS[i].from, 0.5);
  const b = SKILL_STEPS[i + 1]?.from ?? 1e5;
  return 20 * i + 20 * Math.min(1, Math.log(Math.max(min, a) / a) / Math.log(b / a));
}
const onScale = (x) => ({
  ...x,
  level: LEVELS[skillIndex(x.min)].key,
  place: skillPlace(x.min),
  lowPlace: skillPlace(x.low),
  highPlace: skillPlace(x.high),
});
export const skills = (s) => ({
  ...s,
  latest: { ...onScale(s.latest), alts: (s.latest.alts || []).map(onScale) },
  steps: SKILL_STEPS.map((x, i) => ({ ...x, level: LEVELS[i].key })),
});

// The evidence line: how many views of consciousness a study pushed each way. It never touches the score.
export const evidence = (e) => ({
  ...e,
  yes: e.views.filter((v) => v.push === 'yes').length,
  no: e.views.filter((v) => v.push === 'no').length,
  of: e.views.length,
});

// Every piece and answer as a spreadsheet. A leading = + - @ gets a quote mark so no program runs it as a formula.
export function csv(items) {
  const c = (x) => {
    let t = String(x ?? '');
    if (/^[=+\-@\t]/.test(t)) t = "'" + t;
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const cols = ['id', 'from', 'src', 'date', 'side', 'second', 'by', 'job', 'paid', 'basis', 'text', 'why', 'url'];
  return [
    [
      'id',
      'where',
      'source',
      'date',
      'our_read',
      'second_read',
      'sorted_by',
      'job',
      'paid_by_an_ai_company',
      'read_from',
      'title',
      'why',
      'url',
    ].join(','),
    ...items.map((i) =>
      cols
        .map((k) =>
          c(
            k === 'from'
              ? sourceOf(i)
              : k === 'by'
                ? { ai: 'an AI read it', person: 'a person read it', model: 'the model’s last word' }[i.by]
                : i[k],
          ),
        )
        .join(','),
    ),
  ].join('\r\n');
}
