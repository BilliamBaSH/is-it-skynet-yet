// The explore page: the counting, and the page itself with a few papers in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { countUp, call, since, buckets } from '../public/explore-core.js';

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const papers = [
  ['2026-12-01', 'j', 'nnn', 'A <b>no</b>', 'https://a.test/1', 'Journal'],
  ['2026-11-01', 'z', 'yyn', 'A split', 'https://a.test/2', 'Zenodo'],
  ['2026-01-01', 'z', '-uy', 'A maybe', '', ''],
  ['2020-05-05', 'e', 'yyy', 'An old yes', 'https://a.test/4', 'OSF'],
  ['2026-12-02', 'e', '-o-'],
];
test('each reader is counted alone, and “agree” needs all three', () => {
  assert.deepEqual(countUp(papers, 'claude'), { yes: 2, unsure: 0, no: 1, n: 3 });
  assert.deepEqual(countUp(papers, 'gemini'), { yes: 2, unsure: 0, no: 2, n: 4 });
  assert.deepEqual(countUp(papers, 'agree'), { yes: 1, unsure: 0, no: 1, n: 2 });
  assert.equal(call('yyn', 'agree'), '-');
});
test('the stretches of time line up with the calendar and leave no gaps', () => {
  assert.equal(since('2026-12-27', '90'), '2026-09-28');
  assert.equal(since('2026-12-27', 'all'), '');
  for (const span of ['90', '365', '1095', 'all']) {
    const { out } = buckets('2026-12-27', span);
    assert.ok(out[0].from <= (since('2026-12-27', span) || '2018-01').slice(0, 7));
    out.slice(1).forEach((b, i) => assert.equal(b.from, out[i].to));
    assert.ok(out.at(-1).to > '2026-12');
  }
});
test('picking changes the number, the chart and the list, and titles can’t add markup', async () => {
  // A year on with nothing new. The papers still count from the day they were gathered, and the newest poll still shows.
  const now = JSON.parse(read('../../math/out/results.json'));
  const data = JSON.stringify({
    today: '2027-12-27',
    gathered: '2026-12-27',
    windows: now.windows,
    poll: now.polls.main,
    second: now.polls.second,
  }).replace(/</g, '\\u003c');
  const w = new JSDOM(
    read('../explore.html')
      .replace('{{DATA}}', () => data)
      .replace(/\{\{\w+\}\}/g, ''),
    { url: 'https://explore.test/' },
  ).window;
  const old = {};
  for (const k of ['document', 'localStorage', 'innerWidth', 'addEventListener', 'fetch']) {
    old[k] = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, {
      configurable: true,
      writable: true,
      value:
        k === 'fetch'
          ? async () => ({ ok: true, json: async () => ({ papers }) })
          : k === 'addEventListener'
            ? () => {}
            : w[k],
    });
  }
  try {
    await import('../public/explore.js');
    await new Promise((r) => setTimeout(r, 20));
    const $ = (id) => w.document.getElementById(id);
    const txt = (id) => $(id).textContent;
    const set = (id) => $(id).click();
    const sum = () => [...w.document.querySelectorAll('#cols b')].reduce((n, b) => n + +b.textContent, 0);
    assert.match(txt('result'), /^50%of the 2 papers where Claude found an answer/);
    assert.equal(sum(), 2);
    assert.equal($('list').children.length, 2);
    assert.equal($('list').querySelectorAll('b').length, 0);
    set('span-all');
    assert.match(txt('result'), /^67%of the 3 papers/);
    set('reader-agree');
    assert.match(txt('result'), /^50%of the 2 papers where all three/);
    set('place-z');
    assert.match(txt('result'), /No answers in this one/);
    set('who-experts');
    assert.equal($('span-1095').checked, true);
    assert.ok($('listbox').hidden);
    const x = now.windows.at(-1);
    assert.match(txt('result'), new RegExp(`of ${x.yes + x.no + x.unsure} expert pieces`));
    set('span-90');
    set('who-people');
    assert.match(txt('result'), new RegExp(`^${Math.round(now.polls.main.waves.at(-1).yes)}%of US adults`));
  } finally {
    for (const k in old)
      if (old[k]) Object.defineProperty(globalThis, k, old[k]);
      else delete globalThis[k];
  }
});
