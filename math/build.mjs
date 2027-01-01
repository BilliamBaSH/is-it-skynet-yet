// Turns math/data into math/out: results.json (everything the website needs), papers.json (every sorted paper, for the explore page), everything.csv, and live.js (these same rules, for a browser).
//   node build.mjs
//   TODAY=2027-01-15 node build.mjs --dry    works out another day and prints it, saves nothing
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  LEVELS,
  MIN_ITEMS,
  WINDOW_DAYS,
  answer,
  count,
  cutoffExample,
  places,
  skills,
  evidence,
  isFresh,
  sourceOf,
  csv,
  SIDES,
} from './score.mjs';
import { RULE, OFF_TOPIC, REPEAT, counted, person, talked } from './experts.mjs';
import { progress, rows } from './dataset.mjs';
import { explorer } from './explorer.mjs';
import { checkResults, checkPapers } from '../contract/check.mjs';

const root = new URL('.', import.meta.url);
const json = (p, or) => {
  const u = new URL(p, root);
  return fs.existsSync(u) ? JSON.parse(fs.readFileSync(u, 'utf8')) : or;
};
export const todayInNewYork = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

// Everything math/data holds, read once.
export function load() {
  const dir = new URL('data/models/', root);
  return {
    pieces: json('data/experts.json', []),
    leftOut: json('data/left-out.json', []),
    rule: RULE,
    labels: json('data/labels.json', {}),
    talk: json('data/expert-talk.json', {}),
    hidden: json('data/hidden.json', []),
    history: json('data/history.json', []),
    polls: json('data/polls.json'),
    releases: json('data/releases.json'),
    skills: json('data/skills.json'),
    evidence: json('data/evidence.json'),
    press: json('data/press.json'),
    roster: json('data/roster.json'),
    sources: json('data/sources.json'),
    panel: json('data/panel.json', null),
    method: json('data/method.json'),
    reads: json('data/reads.json', {}),
    dataset: json('data/dataset.json', {}).dataset,
    paperLabels: json('data/paper-labels.json', {}),
    papers: rows(fs.readFileSync(new URL('../dataset/papers.csv', root), 'utf8')),
    surveys: json('data/surveys.json', null),
    older: json('data/older-experts.json', []),
    cases: json('data/cases.json', null),
    news: json('data/super-news.json', null),
    superPieces: json('data/super-pieces.json', null),
    runs: fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((f) => f.endsWith('.json'))
          .sort()
          .map((f) => json('data/models/' + f))
      : [],
  };
}

// The rules as one plain file a browser can load, so the page can work out other mixes by itself.
export const browserFile = () =>
  `// Written by math/build.mjs from score.mjs. Don’t edit it here.\n` +
  fs.readFileSync(new URL('score.mjs', root), 'utf8');

// The 90 days that count, then longer stretches that don't. The same rule for everybody: one person, their latest piece.
// Only one AI has read the older pieces, so the longer stretches go by that reader alone.
const LONGER = [365, 1095];
export function windows(raw, m, today) {
  if (!raw.older?.length || !m?.n) return [];
  const from = (days) => new Date(Date.parse(today) - days * 864e5).toISOString().slice(0, 10);
  const said = raw.pieces.map((p) => ({ ...p, side: raw.labels[p.id]?.claude?.side }));
  const all = [...said, ...raw.older.map((p) => ({ ...p, side: p.claude.side }))]
    .filter((p) => !raw.hidden?.includes(p.id) && p.date <= today && ['yes', 'no', 'unsure'].includes(p.side))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const one = (days) => {
    const seen = new Map();
    for (const p of all) if (p.date >= from(days) && !seen.has(person(p))) seen.set(person(p), p.side);
    const n = (s) => [...seen.values()].filter((x) => x === s).length;
    return { days, yes: n('yes'), unsure: n('unsure'), no: n('no'), readers: 1, estimate: false, counts: false };
  };
  return [
    {
      days: WINDOW_DAYS,
      yes: m.yes,
      unsure: m.unsure,
      no: m.no,
      readers: raw.rule.readers.length,
      estimate: false,
      counts: true,
    },
    ...LONGER.map(one),
  ];
}

// Superintelligence: news, plus free papers and essays. A title only gets a piece in. It counts once a person has read it, or every AI
// named in the rule has, and says whether the piece claims superintelligence is here now. Until then it waits and has no answer.
export function superNews(news, today, hidden = [], pieces = []) {
  const read = [];
  const waiting = [];
  const seen = new Set();
  const src = (p) =>
    `${p.author}${p.more ? ` and ${p.more === 1 ? 'one other' : `${p.more} others`}` : ''}, ${p.where}`;
  const free = pieces
    .map((p) => ({ ...p, who: person(p), outlet: src(p) }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  for (const x of news ? [...news.list, ...free] : []) {
    if (x.date > today || hidden.includes(x.id)) continue;
    const base = {
      id: x.id,
      sphere: 'news',
      src: x.outlet,
      date: x.date,
      text: x.title,
      url: x.url,
      ...(x.who ? { free: true, basis: x.basis } : {}),
      ...(x.paid ? { paid: x.paid } : {}),
    };
    const { person: me, ...ai } = x.calls || {};
    const [one, two] = news.readers.map((r) => ai[r]);
    const call = me
      ? { side: me.side, why: me.why, by: 'person' }
      : one && two
        ? { side: one.side, why: one.why, second: two.side, why2: two.why, by: 'ai' }
        : null;
    if (!call) {
      if (isFresh(x, today)) waiting.push(base);
      continue;
    }
    if (![call.side, call.second ?? call.side].every((v) => SIDES.includes(v)) || (x.who && seen.has(x.who))) continue;
    if (x.who) seen.add(x.who);
    read.push({ ...base, ...call });
  }
  return { read, waiting };
}

// Data in, results out. No files, no clock, so tests can hand it any day they like.
export function results(raw, today) {
  // Model answers: one item per answer, plus a total per model. The newest run of each model wins.
  const runs = {};
  const answers = [];
  const modelRuns = {};
  const drop = new Set(raw.hidden);
  for (const r of raw.runs) if (r.protocol === raw.roster.protocol.version) runs[r.id] = r;
  for (const r of Object.values(runs)) {
    const c = { yes: 0, no: 0, unsure: 0, runs: r.answers.length, date: r.date };
    r.answers.forEach((a, n) => {
      if (!a.side) return;
      c[a.side]++;
      answers.push({
        id: `m-${r.id}-${n}`,
        sphere: 'models',
        src: `${r.label}, answer ${n + 1} of ${r.answers.length}`,
        date: r.date,
        side: a.side,
        text: a.text.length > 420 ? a.text.slice(0, 419) + '…' : a.text,
        url: `answers/${encodeURIComponent(r.id)}.json`,
        why: `It ended with ${a.side.toUpperCase()}.`,
        by: 'model',
      });
    });
    if (c.yes + c.no + c.unsure) modelRuns[r.id] = c;
  }
  // An expert's piece counts once every reader in the rule has read it, and each person counts once.
  const hidden = raw.hidden || [];
  const labels = raw.labels || {};
  const read = counted(raw.pieces, labels, today, raw.rule, hidden);
  const waiting = raw.pieces
    .filter((p) => !hidden.includes(p.id) && isFresh(p, today) && raw.rule.readers.some((r) => !labels[p.id]?.[r]))
    .map((p) => ({ ...p, from: 'experts' }));
  // Both readers' calls side by side, over everything they both read, so the page can say how often they agree.
  const [one, two] = raw.rule.readers;
  const talk = talked(raw.pieces, labels, raw.talk || {}, today, raw.rule, hidden);
  const both = two
    ? raw.pieces.filter(
        (p) => !hidden.includes(p.id) && isFresh(p, today) && labels[p.id]?.[one] && labels[p.id]?.[two],
      )
    : [];
  // What the experts' number would be with just one of the readers, over the pieces they've both read.
  const alone = raw.rule.readers.map((r) => count(counted(both, labels, today, { ...raw.rule, readers: [r] }, hidden)));
  // The math counts everything from the last 90 days. Only the older ones, which don't count anyway, are cut to keep the page light.
  const news = superNews(raw.news, today, hidden, raw.superPieces?.pieces);
  const all = [...read, ...news.read, ...answers]
    .filter((i) => !drop.has(i.id))
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((i) => ({ ...i, from: sourceOf(i) }));
  const fresh = all.filter((i) => isFresh(i, today));
  const items = [...fresh, ...all.filter((i) => !isFresh(i, today)).slice(0, 300)].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const d = { today, items, polls: raw.polls, ...(two ? { alone } : {}) };
  const v = answer(d);
  const ms = v.meters;
  const spots = places(d, { ...raw.reads, ...(raw.news ? { news: { looked: raw.news.looked } } : {}) }, [
    ...waiting,
    ...news.waiting.map((x) => ({ from: 'news', ...x })),
  ]);

  // A dated record of the word. The page lists every time it changed.
  const history = raw.history.filter((x) => x.date !== today);
  history.push({
    date: today,
    level: v.level,
    method: raw.method.version,
    parts: Object.fromEntries(ms.filter((m) => v.used.includes(m.key)).map((m) => [m.key, +m.score.toFixed(1)])),
  });
  history.sort((a, b) => a.date.localeCompare(b.date));

  const out = {
    format: 5,
    today,
    ...(two ? { alone } : {}),
    ...v,
    levels: LEVELS,
    picks: spots.filter((p) => p.fresh).map((p) => p.key),
    places: spots,
    rule: { minItems: MIN_ITEMS, windowDays: WINDOW_DAYS },
    log: history.filter((x, i) => !i || x.level !== history[i - 1].level).reverse(),
    items: items.map((i) => (isFresh(i, today) ? i : { ...i, old: true })),
    method: {
      ...raw.method,
      poke: raw.method.poke.map((p) => ({ ...p, why: p.why.replace('{cutoff}', cutoffExample(ms)).trim() })),
    },
    experts: {
      rule: raw.rule.rule,
      approved: raw.rule.approved,
      fields: raw.rule.fields.what,
      readers: raw.rule.readers.map((r) => raw.rule.readerNames[r]),
      sources: raw.rule.sources,
      phrases: raw.rule.search.phrases,
      found: raw.pieces.filter((p) => isFresh(p, today)).length + raw.leftOut.filter((p) => isFresh(p, today)).length,
      offTopic: raw.leftOut.filter((p) => isFresh(p, today) && p.why === OFF_TOPIC).length,
      repeats: raw.leftOut.filter((p) => isFresh(p, today) && p.why === REPEAT).length,
      passed: raw.pieces.filter((p) => isFresh(p, today)).length,
      ...(both.length
        ? { both: both.length, agreed: both.filter((p) => labels[p.id][one].side === labels[p.id][two].side).length }
        : {}),
      ...(talk ? { talk } : {}),
    },
    news: raw.news
      ? {
          rule: raw.news.rule,
          approved: raw.news.approved,
          outlets: raw.news.outlets.map((o) => o.name),
          waiting: news.waiting,
          silent:
            (raw.superPieces?.pieces || []).filter(
              (p) =>
                isFresh(p, today) &&
                !hidden.includes(p.id) &&
                raw.news.readers.every((r) => p.calls?.[r]) &&
                raw.news.readers.some((r) => !SIDES.includes(p.calls[r].side)),
            ).length +
            raw.news.list.filter(
              (p) =>
                isFresh(p, today) && !hidden.includes(p.id) && p.calls?.person && !SIDES.includes(p.calls.person.side),
            ).length,
        }
      : null,
    waiting: {
      n: waiting.length,
      list: waiting
        .slice(0, 12)
        .map(({ id, author, where, date, url, title }) => ({ id, src: `${author}, ${where}`, date, url, text: title })),
    },
    polls: raw.polls,
    releases: raw.releases,
    skills: skills(raw.skills),
    evidence: evidence(raw.evidence),
    press: raw.press,
    panel: raw.panel || null,
    roster: raw.roster,
    modelRuns,
    sources: raw.sources,
    // The big paper search, real cases of AI going too far, published surveys, and what the experts say over longer stretches. None of them feed the score.
    dataset: raw.dataset ? { ...raw.dataset, sorted: progress(raw.paperLabels || {}, raw.papers) } : null,
    cases: raw.cases
      ? { checked: raw.cases.checked, rule: raw.cases.rule, from: raw.cases.from, list: raw.cases.list }
      : null,
    surveys: raw.surveys ? { checked: raw.surveys.checked, list: raw.surveys.list } : null,
    windows: windows(
      raw,
      ms.find((m) => m.key === 'experts'),
      today,
    ),
    older: (raw.older || []).map((p) => ({
      id: p.id,
      src: p.author,
      date: p.date,
      text: p.title,
      url: p.url,
      side: p.claude.side,
      why: p.claude.why,
    })),
  };
  return { out, history, runs: Object.values(runs), csv: '\ufeff' + csv(all) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const today = process.env.TODAY || todayInNewYork();
  const dry = process.argv.includes('--dry');
  const raw = load();
  const r = results(raw, today);
  const papers = raw.papers?.length
    ? explorer(raw.papers, raw.paperLabels || {}, [
        ...raw.pieces,
        ...(raw.older || []),
        ...(raw.superPieces?.pieces || []),
      ])
    : null;
  const bad = [...checkResults(r.out), ...(papers ? checkPapers(papers) : [])];
  if (bad.length) {
    console.error('These results would break the website, so nothing was saved:\n- ' + bad.join('\n- '));
    process.exit(1);
  }
  if (!dry) {
    const put = (p, s) => {
      const u = new URL(p, root);
      fs.mkdirSync(new URL('.', u), { recursive: true });
      fs.writeFileSync(u, s);
    };
    put('data/history.json', JSON.stringify(r.history, null, 1));
    put('out/results.json', JSON.stringify(r.out, null, 1));
    put('out/everything.csv', r.csv);
    put('out/live.js', browserFile());
    if (papers) put('out/papers.json', JSON.stringify(papers).replaceAll('],[', '],\n['));
    fs.rmSync(new URL('out/answers/', root), { recursive: true, force: true });
    for (const x of r.runs) put(`out/answers/${encodeURIComponent(x.id)}.json`, JSON.stringify(x, null, 1));
  }
  const m = (k) => r.out.meters.find((x) => x.key === k);
  console.log(
    `${today}  ${r.out.level}  (${r.out.used.map((k) => `${k} ${m(k).score.toFixed(1)}`).join(', ')})  jobs ${r.out.skills.latest.level}${dry ? '  nothing saved' : ''}`,
  );
}
