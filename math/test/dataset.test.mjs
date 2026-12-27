import test from 'node:test';
import assert from 'node:assert/strict';
import { rows, merge, sorted, progress, placeOf } from '../dataset.mjs';
import { isSurvey } from '../surveys.mjs';
import { windows } from '../build.mjs';
import { explorer } from '../explorer.mjs';

test('one bad label stops the whole batch, and each AI keeps its own column', () => {
  const ids = new Set(['W1', 'W2']);
  const a = merge({}, 'claude', { W1: 'no', W2: 'off' }, ids);
  const b = merge(a, 'astra', { W1: 'unsure' }, ids);
  assert.deepEqual(b, { W1: { claude: 'no', astra: 'unsure' }, W2: { claude: 'off' } });
  assert.deepEqual(a.W1, { claude: 'no' });
  assert.throws(() => merge({}, 'claude', { W1: 'maybe' }, ids));
  assert.throws(() => merge({}, 'claude', { W9: 'no' }, ids));
  assert.throws(() => merge({}, 'nobody', { W1: 'no' }, ids));
  const l = rows(
    sorted(
      [
        { id: 'W1', date: '2026-01-01', title: 'One, "two"', link: 'https://a.example' },
        { id: 'W2', date: '2026-01-01', title: 'B', link: 'https://b.example' },
        { id: 'W3' },
      ],
      b,
    ),
  );
  assert.deepEqual(
    l.map((x) => [x.title, x.claude, x.astra]),
    [
      ['One, "two"', 'no', 'unsure'],
      ['B', 'off', 'not read'],
    ],
  );
  const p = progress(b);
  assert.equal(p.done, 2);
  assert.deepEqual(
    p.readers.map((r) => [r.reader, r.n, r.no, r.unsure]),
    [
      ['claude', 2, 1, 0],
      ['astra', 1, 0, 1],
    ],
  );
  assert.deepEqual(p.pairs, [
    { who: ['claude', 'astra'], both: 1, agreed: 0, agreedOnSide: 0, found: 1, foundSame: 0 },
  ]);
  assert.equal(p.all, undefined);
  const q = progress({
    W1: { claude: 'none', astra: 'off' },
    W2: { claude: 'no', astra: 'no' },
    W3: { claude: 'no', astra: 'off', gemini: 'none' },
  });
  assert.deepEqual(
    q.pairs.map((x) => [x.who.join(), x.both, x.agreed, x.agreedOnSide]),
    [
      ['claude,astra', 3, 1, 2],
      ['claude,gemini', 1, 0, 0],
      ['astra,gemini', 1, 0, 1],
    ],
  );
  assert.deepEqual([q.all.both, q.all.agreed], [1, 0]);
});
test('longer stretches count each person once, by their latest piece, and never feed the score', () => {
  const old = (id, author, date, side) => ({ id, author, date, claude: { side } });
  const raw = {
    rule: { readers: ['claude'] },
    pieces: [{ id: 'N1', author: 'Ann Lee', date: '2026-12-01' }],
    labels: { N1: { claude: { side: 'no' } } },
    older: [
      old('O1', 'Ann B. Lee', '2026-05-01', 'yes'),
      old('O2', 'Bo Ek', '2026-05-01', 'yes'),
      old('O3', 'Cy Fox', '2024-05-01', 'unsure'),
      old('O4', 'Di Gray', '2020-05-01', 'yes'),
    ],
  };
  const [d90, y1, y3] = windows(raw, { n: 1, yes: 0, unsure: 0, no: 1 }, '2026-12-24');
  assert.deepEqual([d90.counts, y1.counts, y3.counts], [true, false, false]);
  assert.deepEqual([y1.yes, y1.unsure, y1.no], [1, 0, 1]);
  assert.deepEqual([y3.yes, y3.unsure, y3.no], [1, 1, 1]);
  assert.deepEqual(windows({ ...raw, older: [] }, { n: 1 }, '2026-12-24'), []);
});
test('answers are split by where the paper was posted, and every paper lands in one place', () => {
  assert.deepEqual(
    [
      { where: 'Zenodo (CERN)', type: 'article' },
      { where: 'Nature', type: 'article' },
      { where: 'PsyArXiv (OSF Preprints)', type: 'article' },
      { where: 'Nature', type: 'dataset' },
      { where: '', type: 'book' },
    ].map(placeOf),
    ['zenodo', 'journal', 'other', 'other', 'other'],
  );
  const p = progress({ W1: { claude: 'yes' }, W2: { claude: 'none' } }, [
    { id: 'W1', where: 'Zenodo', type: 'preprint' },
    { id: 'W2', where: 'Nature', type: 'article' },
    { id: 'W3', where: 'Nature', type: 'article' },
  ]);
  assert.deepEqual(
    p.places.map((x) => [x.key, x.n, x.readers[0].yes]),
    [
      ['journal', 1, 0],
      ['zenodo', 1, 1],
      ['other', 0, 0],
    ],
  );
});
test('the explore page leaves out what a person is still reading blind, and papers with one of those titles inside their own', () => {
  const paper = (id, title, more) => ({
    id,
    title,
    date: '2026-01-02',
    where: 'Zenodo',
    type: 'preprint',
    link: `https://a.example/${id}`,
    ...more,
  });
  const long = 'A made-up title that’s long enough to match';
  const papers = [
    paper('P1', 'By its ID'),
    paper('P2', 'BY ITS TITLE'),
    paper('P3', 'By its link', { link: 'http://www.b.example/x/' }),
    paper('P4', 'By its DOI', { doi: '10.1/ABC' }),
    paper('P5', `Review of ${long}`),
    paper('P6', 'Review of a short one'),
    paper('P7', 'Not read by everybody'),
  ];
  const said = { claude: 'yes', astra: 'none', gemini: 'off' };
  const labels = Object.fromEntries(papers.map((p) => [p.id, p.id === 'P7' ? { claude: 'yes' } : said]));
  const x = explorer(papers, labels, [
    { id: 'P1', title: 'a' },
    { id: 'N2', title: 'By its title' },
    { id: 'N3', title: 'c', url: 'https://b.example/x' },
    { id: 'N4', title: 'd', url: 'https://doi.org/10.1/abc' },
    { id: 'N5', title: long.toUpperCase() },
    { id: 'N6', title: 'A short one' },
  ]);
  assert.equal(x.held, 5);
  assert.deepEqual(x.papers, [['2026-01-02', 'z', 'y-o', 'Review of a short one', 'https://a.example/P6', 'Zenodo']]);
});
test('the survey search keeps surveys about AI being conscious and drops the rest', () => {
  assert.ok(isSurvey('Do people think ChatGPT is conscious?', 'We asked 1,736 participants what they believe.'));
  assert.ok(
    !isSurvey('Health-conscious shoppers and AI', 'We surveyed 300 participants about what they think of labels.'),
  );
  assert.ok(!isSurvey('Is AI conscious?', 'An essay about what people believe.'));
});
