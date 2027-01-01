// The site as it goes online: two pages, a page per result, and nothing pointing at a file that isn't there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { KINDS, LOOK } from '../public/core.js';

const root = new URL('../../', import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
fs.cpSync(root, tmp, { recursive: true, filter: (f) => !/node_modules|\.git$/.test(f) });
const real = JSON.parse(fs.readFileSync(path.join(tmp, 'math/out/results.json')));
const example = JSON.parse(fs.readFileSync(path.join(tmp, 'site/test/other-day.json'))).panel; // the panel these tests use, whatever math/data/panel.json holds
const build = (panel, ...args) => {
  const f = path.join(tmp, 'math/out/results.json');
  fs.writeFileSync(f, JSON.stringify({ ...real, panel }));
  return execFileSync(process.execPath, [path.join(tmp, 'site/build.mjs'), ...args], {
    encoding: 'utf8',
    stdio: 'pipe',
  });
};
const pub = path.join(tmp, 'site/public');
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');

test('two pages, a page per result, and every file they point at is there', () => {
  build({ ...example, madeUp: false, asked: '2026-12-24' });
  const pages = ['index.html', 'math.html', 'explore.html', ...Object.keys(KINDS).map((k) => `r/${k}/index.html`)];
  for (const f of pages) {
    const h = read(f);
    assert.doesNotMatch(h, /\{\{|undefined|MADE-UP|made-up votes|this preview|^Preview/im, f);
    for (const [, r] of h.matchAll(/(?:href|src)="([^"#:]+?)(?:#[^"]*)?"/g)) {
      const at = path.join(pub, r);
      assert.ok(fs.existsSync(at), `${f} points at ${r}`);
    }
    for (const [, id] of h.matchAll(/href="(?:math\.html|r\/\w+\/)?#([\w-]+)"/g))
      assert.ok(
        new RegExp(`id="${id}"`).test(h) || (/math\.html/.test(h) && new RegExp(`id="${id}"`).test(read('math.html'))),
        `${f} jumps to #${id}`,
      );
    const og = h.match(/og:image" content="\/?(og\/[\w-]+\.png)"/);
    if (og) assert.ok(fs.existsSync(path.join(pub, og[1])), og[1]);
  }
  assert.match(read('math.html'), /og:title" content="Check our math/);
  assert.match(read('math.html'), /rel="canonical" href="[^"]+\/math"/);
  const v = JSON.parse(read('version.json'));
  assert.deepEqual([v.method, v.date], [real.method.version, real.today]);
  assert.ok('commit' in v);
  assert.match(read('404.html'), /<base href="\/">/);
  assert.match(read('404.html'), /noindex/);
  assert.match(read('r/bee/index.html'), /og:title" content="I got The Bee Defender\./);
  assert.match(read('r/bee/index.html'), /og\/r-bee\.png/);
  assert.match(read('index.html'), new RegExp(`og/${real.level}\\.png`));
  // An app that follows og:url has to land on the same result, not on the front page and its picture.
  for (const k of Object.keys(KINDS))
    assert.match(read(`r/${k}/index.html`), new RegExp(`og:url" content="[^"]*/r/${k}/"`));
  assert.match(read('r/bee/index.html'), /rel="canonical" href="https:\/\/[^/"]+\/"/);
  for (const [, f] of read('index.html').matchAll(/rel="(?:apple-touch-)?icon" href="https:\/\/[^/"]+\/([^"]+)"/g))
    assert.ok(fs.existsSync(path.join(pub, f)), f);
  for (const k of [...Object.keys(LOOK), 'split']) assert.ok(fs.existsSync(path.join(pub, `og/${k}.png`)), k);
  assert.ok(read('index.html').length < 60000, 'the front page stays light, with the list of expert pieces in it');
});
test('nobody can put the moderator page inside their own page', () => {
  const rule = (at) =>
    read('_headers')
      .split(/\n(?=\/)/)
      .find((x) => x.startsWith(at + '\n')) || '';
  for (const at of ['/mod', '/mod.html']) {
    assert.match(rule(at), /frame-ancestors 'none'/, at);
    assert.match(rule(at), /noindex/, at);
  }
  assert.match(fs.readFileSync(path.join(tmp, 'site/firebase.json'), 'utf8'), /"\/mod\.html".*frame-ancestors 'none'/);
});
test('without a panel the site still builds, and made-up answers never do', () => {
  build(null);
  assert.doesNotMatch(read('index.html'), /id="panel"|trustrow/);
  assert.throws(
    () => build(example),
    (e) => /made-up answers, so the real site won’t build/.test(e.stderr),
  );
});
test('the private test address: no made-up panel, votes kept apart, hidden from search', () => {
  build(example, '--test');
  const h = read('index.html');
  assert.match(h, /name="robots" content="noindex"/);
  assert.match(read('math.html'), /name="robots" content="noindex"/);
  assert.match(h, /Test version\. Votes here don’t count/);
  assert.match(h, /"era":\{"id":"test-/);
  assert.doesNotMatch(h + read('math.html'), /MADE-UP|id="panel"/);
  build(null);
  assert.doesNotMatch(read('index.html'), /noindex|Test version|"test-/);
});
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('every two hours Cloudflare is asked for a new build, and an unset or refused address doesn’t pass quietly', async () => {
  const { default: worker } = await import('../refresh/worker.js');
  const was = globalThis.fetch;
  const asked = [];
  try {
    globalThis.fetch = async (url, o) => {
      asked.push([url, o.method]);
      return { ok: asked.length === 1, status: 404 };
    };
    await worker.scheduled({}, { DEPLOY_HOOK: 'https://hook.test/x' });
    assert.deepEqual(asked, [['https://hook.test/x', 'POST']]);
    await assert.rejects(worker.scheduled({}, { DEPLOY_HOOK: 'https://hook.test/x' }), /404/);
    await assert.rejects(worker.scheduled({}, {}), /No DEPLOY_HOOK/);
    assert.equal(asked.length, 2);
  } finally {
    globalThis.fetch = was;
  }
});
