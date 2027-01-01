import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../score.mjs';
import { load, results, superNews } from '../build.mjs';
import { checkResults } from '../../contract/check.mjs';
const raw = load();
const { polls } = raw;
const items = results(raw, '2026-12-24').out.items.filter((i) => i.sphere === 'experts');
// 13 made-up pieces, 2 yes, 3 not sure and 8 no, so these tests don't move when the real ones do.
const made = {
  pieces: Array.from({ length: 13 }, (_, i) => ({
    id: 'e' + i,
    author: `Ann Lee${String.fromCharCode(97 + i)}`,
    more: 0,
    title: 'Made up',
    where: 'A journal',
    date: '2026-12-01',
    url: 'https://a.example/' + i,
    basis: 'abstract',
    standing: { papers: 1, url: 'https://a.example' },
  })),
  leftOut: [],
  news: null,
  superPieces: null,
  rule: { ...raw.rule, readers: ['claude'] },
};
made.labels = Object.fromEntries(
  made.pieces.map((p, i) => [p.id, { claude: { side: i < 2 ? 'yes' : i < 5 ? 'unsure' : 'no', why: 'Made up.' } }]),
);

test('the level follows the five steps', () => {
  for (const [s, k] of [
    [0, 'low'],
    [19.99, 'low'],
    [20, 'guarded'],
    [59, 'elevated'],
    [60, 'high'],
    [100, 'severe'],
  ])
    assert.equal(C.LEVELS[C.levelIndex(s)].key, k);
});
test('meters: window, minimum size, a level for each group that counts', () => {
  const mk = (n, side, date) =>
    Array.from({ length: n }, (_, i) => ({ id: side + i + date, sphere: 'experts', side, date }));
  const ms = C.meters({
    items: [...mk(5, 'yes', '2026-12-01'), ...mk(5, 'no', '2026-12-01'), ...mk(50, 'yes', '2026-01-01')],
    polls,
    today: '2026-12-23',
  });
  const s = ms.find((m) => m.key === 'experts');
  assert.deepEqual([s.n, s.score, s.counts], [10, 50, true]);
  assert.deepEqual(
    ms.map((m) => m.level),
    ['low', 'elevated', undefined, undefined],
  );
  assert.equal(C.verdict(ms).level, 'split');
  assert.deepEqual(C.verdict(ms).used, ['people', 'experts']);
  assert.equal(C.meters({ items: mk(9, 'yes', '2026-12-01'), polls, today: '2026-12-23' })[1].counts, false);
});
test('groups that match give the word, and groups that don’t give a split', () => {
  const v = (...s) => C.verdict(s.map((score, i) => ({ key: 'g' + i, counts: score != null, score })));
  assert.equal(v(17, 0).level, 'low');
  assert.equal(v(19.9, 20).level, 'split');
  assert.equal(v(85, 99).level, 'severe');
  assert.equal(v(17, 0, 61).level, 'split');
  assert.equal(v(45, null).level, 'elevated');
  assert.deepEqual(v(17, 0).near, { key: 'g0', to: 'guarded', by: 3, way: 'up', word: 'split' });
  assert.equal(v(19, 30).near.word, 'guarded');
  assert.equal(v(39, 90).near.word, 'split');
  assert.equal(v(45).near.word, 'guarded');
  assert.deepEqual(v(null), { level: null, used: [], near: null });
});
test('the numbers behind Dec 24, 2026 haven’t moved', () => {
  const { out } = results({ ...raw, ...made, runs: [], hidden: [], history: [] }, '2026-12-24');
  assert.equal(out.level, 'low');
  assert.ok(!('score' in out));
  assert.equal(out.skills.latest.level, 'high');
  assert.deepEqual(
    out.meters.filter((m) => m.counts).map((m) => [m.key, m.yes, m.n, m.score.toFixed(1)]),
    [
      ['people', 17, 1344, '17.0'],
      ['experts', 2, 13, '15.4'],
    ],
  );
  assert.deepEqual(
    out.whatIf.map((w) => [w.level, ...w.parts.map((p) => p.score.toFixed(1))].join(' ')),
    [
      'low 17.0 15.4',
      'split 17.0 23.1',
      'low 17.0',
      'low 11.0 15.4',
      'guarded 34.5 26.9',
      'guarded 26.2 20.0',
      'low 16.2',
    ],
  );
});
test('a superintelligence headline only gets in the door, and counts once it’s been read', () => {
  const { news } = raw;
  const sites = news.outlets.map((o) => o.domain);
  assert.equal(new Set(news.list.map((x) => x.url)).size, news.list.length);
  for (const x of news.list) {
    assert.match(x.date, /^20\d\d-\d\d-\d\d$/);
    assert.ok(sites.includes(new URL(x.url).hostname.replace(/^www\./, '')), x.url);
    assert.match(`${x.title} ${x.url}`, /superintelligen/i);
    assert.ok(x.title && news.outlets.some((o) => o.name === x.outlet));
    for (const [who, c] of Object.entries(x.calls || {}))
      assert.ok(
        [...news.readers, 'person'].includes(who) && ['yes', 'no', 'unsure', 'none'].includes(c.side) && c.why,
        x.url,
      );
  }
  const day = (calls) =>
    results(
      {
        ...raw,
        ...made,
        runs: [],
        hidden: [],
        history: [],
        news: {
          ...news,
          list: calls.map((c, i) => ({
            id: 'n' + i,
            outlet: 'Axios',
            title: 'Superintelligence is here',
            date: '2026-12-20',
            url: 'https://www.axios.com/' + i,
            ...(c ? { calls: c } : {}),
          })),
        },
      },
      '2026-12-24',
    ).out;
  const c = (side) => ({ side, why: 'Made up.' });
  const m = (o) => o.meters.find((x) => x.key === 'news');
  const ten = (x) => Array(10).fill(x);
  const unread = day(ten(null));
  assert.equal(m(unread).n, 0);
  assert.equal(unread.news.waiting.length, 10);
  assert.equal(unread.level, 'low');
  assert.equal(unread.places.find((p) => p.key === 'news').waiting, 10);
  assert.equal(m(day(ten({ claude: c('yes') }))).n, 0, 'one AI isn’t enough');
  assert.equal(m(day(ten({ claude: c('yes'), astra: c('none') }))).n, 0);
  const half = day(ten({ claude: c('yes'), astra: c('no') }));
  assert.deepEqual([m(half).yes, m(half).no, m(half).counts], [5, 5, true]);
  assert.equal(half.level, 'split');
  assert.deepEqual(checkResults(half), []);
  assert.equal(half.whatIf.find((w) => /Without the superintelligence/.test(w.label)).level, 'low');
  assert.equal(m(day(ten({ person: c('no') }))).score, 0);
  assert.equal(m(day(ten({ person: c('no') }).slice(1))).counts, false);
});
test('free papers on superintelligence need both AIs, a view, and one per person', () => {
  const { pieces, out } = raw.superPieces;
  const ids = [...pieces, ...out].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of pieces) {
    assert.match(`${p.title} ${p.url}`, /superintelligen/i);
    assert.ok(p.author && p.standing?.url && p.url.startsWith('https://') && /^20\d\d-\d\d-\d\d$/.test(p.date), p.id);
    for (const [who, c] of Object.entries(p.calls || {}))
      assert.ok(
        raw.news.readers.includes(who) && ['yes', 'no', 'unsure', 'none', 'off'].includes(c.side) && c.why,
        p.id,
      );
  }
  const c = (side) => ({ side, why: 'Made up.' });
  const p = (id, author, calls, date = '2026-12-20') => ({
    id,
    author,
    more: 0,
    where: 'A journal',
    title: 'Superintelligence',
    url: 'https://a.example/' + id,
    date,
    basis: 'abstract',
    calls,
  });
  const both = (a, b = a) => ({ claude: c(a), astra: c(b) });
  const r = superNews(
    { ...raw.news, list: [] },
    '2026-12-24',
    [],
    [
      p('1', 'Ann Lee', both('no'), '2026-12-10'),
      p('2', 'Ann B. Lee', both('yes', 'no')),
      p('3', 'Bo Kim', both('no', 'none')),
      p('4', 'Cy Day', { claude: c('yes') }),
      p('5', 'Di Fox', both('unsure'), '2026-12-30'),
    ],
  );
  assert.deepEqual(
    r.read.map((x) => [x.id, x.side, x.second, x.free]),
    [['2', 'yes', 'no', true]],
  );
  assert.deepEqual(
    r.waiting.map((x) => x.id),
    ['4'],
  );
});
test('model answers are shown but never count, newest run only', () => {
  const run = (date, side) => ({
    id: 'made-up',
    label: 'Made-up model',
    protocol: raw.roster.protocol.version,
    date,
    answers: Array.from({ length: 20 }, () => ({ side, text: 'Hm.' })),
  });
  const { out } = results({ ...raw, runs: [run('2026-12-01', 'no'), run('2026-12-20', 'yes')] }, '2026-12-23');
  const m = out.meters.find((x) => x.key === 'models');
  assert.deepEqual([m.n, m.score, m.counts], [20, 100, false]);
  assert.deepEqual(out.used, ['people', 'experts']);
  assert.equal(out.level, results({ ...raw, runs: [] }, '2026-12-23').out.level);
  assert.equal(out.modelRuns['made-up'].yes, 20);
  assert.deepEqual(checkResults(out), []);
});
test('the math counts every fresh piece, however many there are', () => {
  const pieces = Array.from({ length: 900 }, (_, i) => ({
    ...made.pieces[0],
    id: 'n' + i,
    author: `Ann ${[...String(i)].map((c) => 'abcdefghij'[c]).join('')}`,
    date: i < 700 ? '2026-12-20' : '2025-01-01',
  }));
  const { out } = results(
    {
      ...raw,
      ...made,
      pieces,
      labels: Object.fromEntries(pieces.map((p) => [p.id, { claude: { side: 'no', why: 'x' } }])),
    },
    '2026-12-24',
  );
  assert.equal(out.meters.find((m) => m.key === 'experts').n, 700);
  assert.equal(out.items.length, 700);
});
test('any day from here to 2028 gives results the website can read', () => {
  for (const day of ['2026-12-31', '2027-01-01', '2027-03-20', '2028-02-29'])
    assert.deepEqual(checkResults(results(raw, day).out), [], day);
});
test('the cutoff example really would change today’s word', () => {
  const ex = (...s) => C.cutoffExample(s.map((score) => ({ score, counts: true })));
  for (const [s, say] of [
    [[17], 'second one at 17'],
    [[17, 0], 'second one at 17'],
    [[20.5], 'second one at 21'],
    [[39], 'third one at 39'],
    [[90], 'fifth one at 91'],
    [[19, 30], 'second one at 19'],
  ])
    assert.ok(ex(...s).includes(say), `${s}: ${ex(...s)}`);
  assert.equal(ex(0.4), '');
  assert.equal(ex(), '');
  for (const day of ['2026-12-24', '2027-03-20'])
    assert.doesNotMatch(JSON.stringify(results(raw, day).out.method), /\{cutoff\}/);
});
test('the log only grows when the word changes', () => {
  const past = [
    { date: '2026-12-21', score: 21, level: 'guarded' },
    { date: '2026-12-22', score: 21.2, level: 'guarded' },
  ];
  assert.deepEqual(
    results({ ...raw, history: past }, '2026-12-23').out.log.map((x) => x.date),
    ['2026-12-23', '2026-12-21'],
  );
});
test('every item is dated, linked and labelled', () => {
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  for (const i of items) {
    assert.match(i.date, /^20\d\d-\d\d-\d\d$/);
    assert.ok(C.SIDES.includes(i.side));
    assert.equal(new URL(i.url).protocol, 'https:');
    assert.ok(i.text && i.why && i.src);
  }
});
test('other ways to do the math', () => {
  const { whatIf, fairRange, skillPlace, csv } = C;
  const polls = {
    main: { waves: [{ label: 'a', yes: 17, no: 45, unsure: 38, n: 1000 }] },
    second: { waves: [{ yes: 11 }] },
  };
  const mk = (sphere, y, u, n) =>
    [...Array(y).fill('yes'), ...Array(u).fill('unsure'), ...Array(n).fill('no')].map((side, i) => ({
      id: sphere + i,
      sphere,
      side,
      date: '2026-12-20',
      second: side,
    }));
  const d = { today: '2026-12-23', polls, items: mk('experts', 2, 3, 8) };
  const w = Object.fromEntries(whatIf(d).map((x) => [x.label, x]));
  const at = (l) => w[l].parts.map((p) => +p.score.toFixed(1));
  assert.deepEqual(at('How we do it'), [17, 15.4]);
  assert.equal(w['How we do it'].ours, true);
  assert.deepEqual(at('One expert’s no was really a yes'), [17, 23.1]);
  assert.equal(w['One expert’s no was really a yes'].level, 'split');
  assert.deepEqual(at('Only the second reader’s calls'), at('How we do it'));
  const waves = [
    { label: 'old', yes: 15, no: 45, unsure: 40, n: 1000 },
    { label: 'new', yes: 17, n: 1000 },
  ];
  assert.equal(C.meters({ ...d, polls: { main: { waves } } })[0].splitAsOf, 'old');
  assert.equal('splitAsOf' in C.meters(d)[0], false);
  assert.deepEqual(at('Only the poll'), [17]);
  assert.deepEqual(at('The old way, with the groups averaged'), [16.2]);
  assert.deepEqual(at('“Not sure” is half a yes'), [36, 26.9]);
  assert.deepEqual(at('“Not sure” doesn’t count at all'), [27.4, 20]);
  assert.deepEqual(d.items.filter((i) => i.side === 'yes').length, 2);
  // Half a vote can't turn into less than nothing, or more than all of them.
  const half = (side, second, n) =>
    whatIf({
      ...d,
      items: [
        ...mk('experts', side === 'no' ? n : 0, 0, side === 'no' ? 0 : n),
        { ...mk('experts', 1, 0, 0)[0], id: 'half', side, second },
      ],
    }).flatMap((x) => x.parts.map((p) => p.score));
  for (const s of [...half('yes', 'no', 11), ...half('no', 'yes', 11)]) assert.ok(s >= 0 && s <= 100, String(s));
  // with too few pieces the expert rows drop out instead of dividing by nothing
  assert.ok(
    whatIf({ ...d, items: mk('experts', 1, 0, 2) }).every(
      (x) => x.parts.every((p) => Number.isFinite(p.score)) && !/expert/.test(x.label),
    ),
  );
  const [a, b] = fairRange(9, 31);
  assert.ok(Math.abs(a - 16.1) < 0.2 && Math.abs(b - 46.6) < 0.2);
  assert.ok(fairRange(0, 10)[0] === 0);
  assert.equal(skillPlace(2400), 60);
  assert.ok(skillPlace(1740) > 55 && skillPlace(1740) < 60);
  assert.ok(skillPlace(1e9) <= 100);
  const rows = csv([{ id: 'x', text: '=HYPERLINK("http://bad","a,b")', by: 'ai' }]).split('\r\n');
  assert.match(rows[1], /"'=HYPERLINK\(""http/);
  assert.match(rows[1], /an AI read it/);
});

test('the evidence line is counted from its views and changes nothing else', () => {
  const now = results(raw, '2026-12-24').out;
  assert.deepEqual([now.evidence.yes, now.evidence.no, now.evidence.of], [4, 9, 13]);
  const flip = structuredClone(raw);
  flip.evidence.views.forEach((v) => {
    v.push = 'yes';
  });
  const all = results(flip, '2026-12-24').out;
  assert.equal(all.evidence.yes, 13);
  assert.deepEqual(all.meters, now.meters);
  assert.equal(all.level, now.level);
});

test('picking places changes the answer, and too little to go on gives none', () => {
  const now = results({ ...raw, ...made }, '2026-12-24').out;
  const by = (...p) => C.answer(now, p);
  assert.deepEqual([by('polls').used, by('polls').level], [['people'], 'low']);
  assert.deepEqual([by('experts').used, by('experts').level], [['experts'], 'low']);
  assert.equal(by(...now.picks).level, now.level);
  assert.deepEqual(by(...now.picks).whatIf, now.whatIf);
  for (const none of [by(), by('models')]) assert.deepEqual([none.level, none.near, none.whatIf], [null, null, []]);
  assert.deepEqual(
    by('experts').meters.map((m) => !!m.off),
    [true, false, false, false],
  );
});
test('nothing from X, Reddit or other social media', () => {
  for (const i of items) {
    assert.equal(i.sphere, 'experts', i.id);
    assert.doesNotMatch(i.url, /^https:\/\/(?:www\.)?(?:x|twitter|reddit|bsky|facebook|tiktok)\./, i.id);
  }
  assert.deepEqual(
    C.SOURCES.map((s) => s.key),
    ['polls', 'experts', 'news', 'models'],
  );
});
