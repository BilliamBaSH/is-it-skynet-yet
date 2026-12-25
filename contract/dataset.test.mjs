import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const at = (f) => new URL('../dataset/' + f, import.meta.url);
const file = (f) => fs.readFileSync(at(f), 'utf8').replace(/^\ufeff/, '');

function table(text) {
  const rows = [];
  const [head, ...rest] = text
    .trimEnd()
    .split('\r\n')
    .map((line) =>
      [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) =>
        m[1] === undefined ? m[2] : m[1].replaceAll('""', '"'),
      ),
    );
  for (const r of rest) {
    assert.equal(r.length, head.length, r[0]);
    rows.push(Object.fromEntries(head.map((k, i) => [k, r[i]])));
  }
  return rows;
}

test('the dataset has a link and a date on every row, and no contact details', () => {
  const papers = table(file('papers.csv'));
  const guide = fs.readFileSync(at('README.md'), 'utf8');
  const n = (k, v) => papers.filter((p) => p[k] === v).length.toLocaleString('en-US');
  assert.equal(new Set(papers.map((p) => p.id)).size, papers.length);
  for (const p of papers) {
    assert.match(p.link, /^https:\/\//, p.id);
    assert.match(p.date, /^20\d\d-\d\d-\d\d$/, p.id);
    assert.ok(p.title, p.id);
    assert.doesNotMatch(p.link, /^https:\/\/(?:www\.)?(?:x|twitter|reddit|bsky|facebook|tiktok)\./, p.id);
  }
  for (const x of [
    papers.length.toLocaleString('en-US'),
    n('match', 'close'),
    n('match', 'loose'),
    n('abstract_shared', 'yes'),
  ])
    assert.ok(guide.includes(x), `the guide should say ${x}`);
  for (const k of Object.keys(papers[0])) assert.ok(guide.includes(`| \`${k}\` |`), `the guide doesn’t explain ${k}`);
  assert.doesNotMatch(file('papers.csv') + file('abstracts.csv') + file('sorted.csv'), /[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
});
test('every sorted paper is a close match, and its row says which AI read it', () => {
  const papers = new Map(table(file('papers.csv')).map((p) => [p.id, p]));
  const sorted = table(file('sorted.csv'));
  const done = JSON.parse(fs.readFileSync(new URL('../math/out/results.json', import.meta.url), 'utf8')).dataset.sorted;
  for (const s of sorted) {
    const p = papers.get(s.id);
    assert.equal(p?.match, 'close', s.id);
    assert.deepEqual([s.title, s.date, s.link], [p.title, p.date, p.link]);
    assert.ok(
      [s.claude, s.astra, s.gemini].some((x) => x !== 'not read'),
      s.id,
    );
    for (const x of [s.claude, s.astra, s.gemini])
      assert.ok(['yes', 'no', 'unsure', 'none', 'off', 'not read'].includes(x), s.id);
  }
  assert.equal(new Set(sorted.map((s) => s.id)).size, sorted.length);
  assert.equal(sorted.length, done.done);
  for (const f of fs.readdirSync(at(''))) assert.ok(fs.statSync(at(f)).size < 24 * 1024 * 1024, f);
});
test('only summaries with an open licence are shared', () => {
  const papers = new Map(table(file('papers.csv')).map((p) => [p.id, p]));
  const shared = table(file('abstracts.csv'));
  for (const a of shared) {
    assert.ok(['cc-by', 'cc-by-sa', 'cc0', 'public-domain'].includes(a.licence), a.id);
    assert.equal(papers.get(a.id).abstract_shared, 'yes');
    assert.equal(papers.get(a.id).licence, a.licence);
  }
  assert.equal(shared.length, [...papers.values()].filter((p) => p.abstract_shared === 'yes').length);
});
