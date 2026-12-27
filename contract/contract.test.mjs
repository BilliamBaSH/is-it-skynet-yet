import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkPapers, checkResults, LIVE } from './check.mjs';
const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const code = (dir) =>
  fs
    .readdirSync(new URL(dir, root), { recursive: true })
    .filter((f) => /\.m?js$/.test(f) && !f.includes('node_modules'))
    .map((f) => dir + String(f).replaceAll('\\', '/'));

test('neither half reaches into the other', () => {
  const imports = (f) =>
    [...read(f).matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(
      (m) => new URL(m[1], new URL(f, root)).pathname,
    );
  for (const f of code('math/')) assert.ok(!imports(f).some((p) => p.includes('/site/')), `${f} imports from site/`);
  for (const f of code('site/')) assert.ok(!imports(f).some((p) => p.includes('/math/')), `${f} imports from math/`);
});
test('the saved results are fine, and broken ones are caught', () => {
  const good = JSON.parse(read('math/out/results.json'));
  assert.deepEqual(checkResults(good), []);
  const broke = (f) => {
    const r = structuredClone(good);
    f(r);
    return checkResults(r).join('; ');
  };
  assert.match(
    broke((r) => {
      r.format = 1;
    }),
    /format/,
  );
  assert.match(
    broke((r) => {
      r.items[0].from = 'myspace';
    }),
    /or place/,
  );
  assert.match(
    broke((r) => {
      delete r.waiting;
    }),
    /waiting/,
  );
  assert.match(
    broke((r) => {
      r.meters[0].score = NaN;
    }),
    /people/,
  );
  assert.match(
    broke((r) => {
      r.level = 'purple';
    }),
    /purple/,
  );
  assert.match(
    broke((r) => {
      r.level = 'split';
    }),
    /doesn’t match what the groups say/,
  );
  assert.match(
    broke((r) => {
      r.whatIf[0].level = 'high';
    }),
    /what-if/,
  );
  assert.match(
    broke((r) => {
      delete r.whatIf;
    }),
    /whatIf/,
  );
  assert.match(
    broke((r) => {
      r.items[0].side = 'maybe';
    }),
    /missing its side/,
  );
  assert.match(
    broke((r) => {
      r.items.push({ ...r.items[0] });
    }),
    /repeats/,
  );
  assert.match(
    broke((r) => {
      r.items[0].url = 'javascript:alert(1)';
    }),
    /link/,
  );
  assert.match(
    broke((r) => {
      r.evidence.yes = 13;
    }),
    /evidence counts/,
  );
  assert.match(
    broke((r) => {
      r.evidence.views[0].push = 'sort of';
    }),
    /evidence\.views/,
  );
  assert.deepEqual(checkResults(null), ['There are no results.']);
});
test('the rules the browser gets give the same answer as the math', async () => {
  const code = read('math/out/live.js');
  assert.doesNotMatch(code, /^import |process\.|node:/m);
  const live = await import('data:text/javascript,' + encodeURIComponent(code));
  const r = JSON.parse(read('math/out/results.json'));
  for (const k of LIVE) assert.ok(live[k], k);
  const a = live.answer(r, r.picks);
  assert.equal(a.level, r.level);
  assert.deepEqual(JSON.parse(JSON.stringify(a.meters)), r.meters);
  assert.deepEqual(a.whatIf, r.whatIf);
});

test('the explore page’s papers fit, and none of them is an expert or superintelligence piece', () => {
  const at = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
  const x = at('math/out/papers.json');
  const plain = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  assert.deepEqual(checkPapers(x), []);
  assert.equal(x.papers.length + x.held, at('math/out/results.json').dataset.sorted.done);
  const titles = new Set(x.papers.filter((p) => p[3]).map((p) => plain(p[3])));
  const links = new Set(x.papers.map((p) => p[4]).filter(Boolean));
  for (const p of [
    ...at('math/data/experts.json'),
    ...at('math/data/older-experts.json'),
    ...at('math/data/super-pieces.json').pieces,
  ])
    assert.ok(!titles.has(plain(p.title)) && !links.has(p.url), `${p.title} would show how the AIs read it`);
  assert.ok(checkPapers({ ...x, papers: [['2026-01-01', 'j', 'yyy']] }).length);
});
