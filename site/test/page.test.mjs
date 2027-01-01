// Clicks through the finished preview page the way a visitor would.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';
import { look } from '../public/core.js';
import { team, sortedBy, superNews, gauge, proofs, dataset } from '../parts.mjs';

// Builds the page three times: from today's results with the made-up panel from other-day.json, so the panel can be tested whatever
// math/data/panel.json holds, from today's results exactly as they are, and from a made-up day where nearly every number is different.
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const build = (OUT, env = {}) => {
  execFileSync(process.execPath, [here('../build.mjs'), '--preview'], { env: { ...process.env, OUT, ...env } });
  return fs.readFileSync(here('../' + OUT), 'utf8').replace('<script type="module">', '<script>');
};
const json = (p) => JSON.parse(fs.readFileSync(here(p), 'utf8'));
const now = json('../../math/out/results.json');
const example = { ...now, panel: json('other-day.json').panel };
fs.mkdirSync(here('.today'), { recursive: true });
fs.writeFileSync(here('.today/results.json'), JSON.stringify(example));
fs.copyFileSync(here('../../math/out/everything.csv'), here('.today/everything.csv'));
const today = build('test/.today.html', { RESULTS: here('.today/results.json') });
const asIs = build('test/.as-is.html');
const other = build('test/.other-day.html', { RESULTS: here('other-day.json') });
fs.rmSync(here('.today'), { recursive: true });
// What the experts say changes as pieces come in and turn 90 days old, so the tests count it from the data instead of expecting one day's numbers.
const pieces = now.items.filter((i) => i.sphere === 'experts');
const fresh = pieces.filter((i) => !i.old);
const side = (l, s) => l.filter((i) => i.side === s).length;
const experts = now.meters.find((m) => m.key === 'experts');
const share = (k) => Math.round((100 * experts[k]) / experts.n);
const pct = share('yes');
const expertsCount = now.used.includes('experts');
const news = now.meters.find((m) => m.key === 'news');
const exact = (s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const matches = (n) => `${n} ${n === 1 ? 'match' : 'matches'}`;
const noPanel = () => {
  const f = here('.no-panel.json');
  fs.writeFileSync(f, JSON.stringify({ ...now, panel: null }));
  return f;
};
const tick = () => new Promise((r) => setTimeout(r, 30));
export async function open(hash = '', storage, html = today, setup = () => {}) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(e));
  vc.on('error', (e) => errors.push(e));
  const copied = [];
  const w = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'https://preview.test/' + hash,
    virtualConsole: vc,
    beforeParse(w) {
      w.ResizeObserver = class {
        observe() {}
      };
      w.IntersectionObserver = class {
        observe() {}
        disconnect() {}
      };
      w.Element.prototype.scrollIntoView = () => {};
      w.scrollTo = () => {};
      w.structuredClone = structuredClone;
      w.HTMLCanvasElement.prototype.getContext = () => null;
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
      };
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false;
      };
      Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async (t) => copied.push(t) } });
      setup(w);
      if (storage) w.localStorage.setItem('aicrn-v1', JSON.stringify(storage));
    },
  }).window;
  await tick();
  const $ = (s) => w.document.querySelector(s);
  const all = (s) => [...w.document.querySelectorAll(s)];
  return {
    w,
    $,
    all,
    errors,
    copied,
    click: async (s) => {
      (typeof s === 'string' ? $(s) : s).click();
      await tick();
    },
    txt: (s) => $(s).textContent.replace(/\s+/g, ' ').trim(),
  };
}
const save = (p, name) =>
  process.env.SHOTS && fs.writeFileSync(`${process.env.SHOTS}/${name}.html`, p.w.document.documentElement.outerHTML);

test('the first screen is the answer, and one quiet way into the rest', async () => {
  const p = await open();
  save(p, 'start');
  assert.deepEqual(p.errors, []);
  assert.equal(p.txt('#word'), look(now.level).word);
  assert.deepEqual(
    p.all('.tabs .on').map((x) => x.textContent),
    now.levels.filter((l) => now.meters.some((m) => now.used.includes(m.key) && m.level === l.key)).map((l) => l.name),
  );
  assert.equal(p.all('.tabs li').length, 5);
  assert.match(
    p.txt('.hero'),
    /The answer is what people believe, not what’s true\. One study checked 2024’s AI 13 ways: 9 pushed toward no, 4 toward yes\. Says who\? ?What do you think\?/,
  );
  assert.equal(p.all('.hero button').length, 0);
  assert.equal(p.$('#mathpage').hidden, true);
  assert.equal(p.$('#front').hidden, false);
});
test('today’s real results draw as they are, with or without a panel', async () => {
  const p = await open('', undefined, asIs);
  assert.deepEqual(p.errors, []);
  assert.equal(!!p.$('#panel'), !!now.panel);
  assert.equal(!!p.$('#panel .fake'), !!now.panel?.madeUp);
  assert.equal(!!p.$('#trust'), !!now.panel);
  assert.doesNotMatch(p.$('#front').textContent + p.$('#mathpage').textContent, /undefined|NaN|\[object/);
});
test('the name, and the real question under it', async () => {
  const p = await open();
  assert.equal(p.w.document.title, 'Is it Skynet yet?');
  assert.match(p.txt('.say'), /^Is it Skynet yet\? ?Is AI conscious right now\? ?Not right now\. ?The answer is/);
  assert.deepEqual(
    p.all('.steps li').map((x) => x.textContent.replace(/\s+/g, ' ').trim()),
    [
      '0 to 20Not right now.',
      '20 to 40Maybe a little.',
      '40 to 60Depends who you ask.',
      '60 to 80Looks like it.',
      '80 to 100Yes.',
    ],
  );
});
test('each group has its own number, and dragging one is only a test', async () => {
  const p = await open();
  const pct = (x) => `${+x.toFixed(1)}%`;
  const used = now.meters.filter((m) => now.used.includes(m.key));
  const dials = p.all('.dial');
  const drag = (i, v) => {
    dials[i].value = v;
    dials[i].dispatchEvent(new p.w.Event('input'));
  };
  const on = () => p.all('.tabs .on').map((x) => x.textContent);
  assert.deepEqual(
    p
      .all('.group')
      .map((g) => [g.dataset.k, g.querySelector('.score b').textContent, g.querySelector('.flag').textContent]),
    used.map((m) => [m.key, pct(m.score), now.levels.find((l) => l.key === m.level).name]),
  );
  assert.deepEqual(
    dials.map((x) => +x.value),
    used.map((m) => +m.score.toFixed(1)),
  );
  assert.match(
    p.txt('#gauge'),
    new RegExp(
      `(?:points?|Any lower) .*Drag one and see\\..*The poll ?17% ?The experts ?${expertsCount ? pct(experts.score) : fresh.length ? 'Too few' : 'Nothing new'} ?Super AI ?${news.counts ? pct(news.score) : news.n ? 'Too few' : now.news.waiting.length ? 'Not read yet' : 'Nothing new'} ?The AIs ?Not asked yet`,
    ),
  );
  assert.equal(p.all('.feeds u').length, 1);
  dials.forEach((x, i) => drag(i, 45));
  assert.equal(p.txt('#word'), 'Depends who you ask.');
  assert.deepEqual(on(), ['Elevated']);
  assert.equal(p.$('#sub').hidden, true);
  assert.equal(
    p.$('#gauge .near').style.visibility,
    'hidden',
    'the line about today goes while somebody tries other numbers',
  );
  assert.match(
    p.txt('#drill'),
    exact(`This is only a test. Today it’s ${used.map((m) => pct(m.score)).join(' and ')}.`),
  );
  assert.equal(p.txt('#scoreh'), 'Just trying it');
  if (dials.length > 1) {
    drag(0, 100);
    assert.equal(p.txt('#word'), 'They don’t agree.');
    assert.deepEqual(on(), ['Elevated', 'Severe']);
  }
  assert.equal(p.w.localStorage.getItem('aicrn-v1'), null);
  await p.click('#today');
  assert.equal(p.txt('#word'), look(now.level).word);
  assert.equal(p.$('#drill').hidden, true);
  assert.equal(p.$('#sub').hidden, false);
  assert.deepEqual(p.errors, []);
});
test('a finger that only scrolls past a scale changes nothing, a tap or a sideways drag does', async () => {
  const p = await open();
  const x = p.$('.dial');
  const was = x.value;
  const word = p.txt('#word');
  const put = (v) => {
    x.value = v;
    x.oninput();
  };
  x.onpointerdown({ pointerType: 'touch', clientX: 200 });
  put(95);
  x.onpointermove({ clientX: 203 });
  assert.equal(p.txt('#word'), word, 'not while it might still be a scroll');
  x.onpointercancel();
  assert.deepEqual([x.value, p.txt('#word'), p.$('#drill').hidden], [was, word, true]);
  x.onpointerdown({ pointerType: 'touch', clientX: 200 });
  put(95);
  x.onpointerup();
  assert.equal(p.txt('.group .score b'), '95%');
  await p.click('#today');
  x.onpointerdown({ pointerType: 'touch', clientX: 60 });
  x.onpointermove({ clientX: 80 });
  put(70);
  assert.equal(p.txt('.group .score b'), '70%');
  assert.deepEqual(p.errors, []);
});
test('one key press on a scale is one point, and both ends can be reached', async () => {
  const p = await open();
  const x = p.$('.dial');
  const to = (v) => {
    x.value = v;
    x.oninput();
    return p.txt('.group .score b');
  };
  assert.equal(x.step, '');
  assert.equal(to(99.6), '100%');
  assert.equal(to(0.4), '0%');
  assert.match(x.getAttribute('aria-valuetext'), /^0%, Low\. The page says: /);
});
test('the second dial says what AI can do, how unsure that is, and stays out of the score', async () => {
  const p = await open();
  const t = p.txt('#job');
  assert.match(t, /^Can it do your job\? ?40 hours ?High ?That’s the size of job.*doubling about every 3\.6 months\./);
  assert.match(t, /13 to 2,645 hours/);
  assert.match(t, /got 29 and 32\./);
  assert.match(t, /it doesn’t count toward the big word/);
  p.$('.dial').value = 45;
  p.$('.dial').dispatchEvent(new p.w.Event('input'));
  assert.equal(p.txt('#job'), t);
  await p.click('#job [data-proof=job]');
  assert.match(p.txt('#proofbox'), /3\.61.*2\.08 to 4\.94/);
  assert.deepEqual(p.errors, []);
});
test('facts come first, and everything social sits in one section', async () => {
  const p = await open();
  const order = p.all('#front main > section').map((x) => x.id);
  assert.deepEqual(order, ['facts', 'cases', 'panel', 'data-spot', 'yours']);
  assert.deepEqual(
    p.all('.facts .n').map((x) => x.textContent),
    ['17%', expertsCount ? `${pct}%` : `${fresh.length} of ${now.rule.minItems}`, '26%'],
  );
  assert.match(
    p.txt('#facts'),
    /of Americans say some AI is sentient\. It was 18% in 2021, .*17%.*36 seconds.*40 hours.*Only 9% say AI is\. That’s a different poll, and it asked about “consciousness\.”/,
  );
  assert.match(
    p.txt('#facts'),
    exact(
      expertsCount
        ? `of ${fresh.length} recent pieces by experts say AI is conscious. ${share('no')}% say it isn’t.`
        : `is how many expert pieces there are so far. They don’t count until there are ${now.rule.minItems}.`,
    ),
  );
  for (const id of ['vote', 'home', 'trust', 'floor', 'result', 'argue'])
    assert.ok(p.$('#yours').contains(p.$('#' + id)), id);
  assert.equal(
    p.all('#front main > section:not(#yours) button, .hero button').length,
    0,
    'nothing to press outside the section',
  );
  assert.match(p.txt('#yours'), /Only if you feel like it\. Nothing in here changes the answer/);
  assert.doesNotMatch(p.$('#front').textContent, /Dare a friend|argue with me|go tell/);
  await p.click('[data-ai=no]');
  assert.match(p.txt('#react'), /^You and 48% of Americans\. 17% say yes, and the rest aren’t sure\. Says who\?/);
  save(p, 'voted');
  await p.click('[data-ai=yes]');
  assert.match(p.txt('#react'), /^You and 17% of Americans\. The other 83%/);
  await p.click('[data-ai=unsure]');
  assert.match(p.txt('#react'), /^You and 35% of Americans/);
});
test('the bigger social parts are one line each until somebody opens them', async () => {
  const p = await open();
  assert.deepEqual(
    p.all('#yours > details').map((x) => x.id),
    ['trust', 'floor'],
  );
  assert.equal(p.all('#yours details[open]').length, 0);
  for (const id of ['vote', 'home']) assert.equal(p.$('#' + id).closest('details'), null, id);
});
test('who’s home: light windows, get a result, share it', async () => {
  const p = await open();
  await p.click('[data-ai=no]');
  for (const k of ['you', 'baby', 'dog', 'cow', 'frog']) await p.click(`[data-k=${k}]`);
  await p.click('#done');
  assert.match(
    p.$('#pic svg').getAttribute('aria-label'),
    /^The Pond Keeper\. The frog’s in\..* Lit: You, Newborn, Dog, Cow, Frog\./,
  );
  assert.match(p.txt('#result h3'), /What has the frog got/);
  save(p, 'result');
  assert.equal(p.$('#experts').hidden, false);
  assert.match(
    p.txt('#experts'),
    /In 2020, 1,092 philosophers answered.*Adult humans ?95%.*Cats ?89%.*Newborn babies ?84%.*AI in 2020 ?3%.*your dog, cow and chicken.*Didn’t say ?AI/,
  );
  await p.click('#share');
  assert.match(p.copied[0], /I got The Pond Keeper\.\n🟨🟨🟨🟨⬛🟨⬛⬛\nWhat do you get\? #isitskynetyet\n/);
  assert.match(p.copied[0], /#vs-[0-9a-z]+$/);
  await p.click('#savepic');
  assert.match(p.txt('#sharemsg'), /screenshot works too/);
  p.errors.length = 0;
  await p.click('#pretend');
  assert.match(p.txt('.lone'), /Your loneliest dark window is the chicken\. Only 33% of 401 visitors are with you/);
  assert.equal(p.txt('[data-k=bee] .pc'), '51%');
  save(p, 'crowd');
  await p.click('#asfriend');
  assert.match(p.txt('#challenge'), /They got The Pond Keeper, with 5 of 8 windows lit/);
  assert.equal(p.$('#experts').hidden, true, 'nobody gets steered before they answer');
  await p.click('[data-ai=yes]');
  await p.click('[data-k=you]');
  await p.click('#done');
  assert.match(p.txt('#result h3'), /You two split on the newborn, the dog, the cow, the frog and the AI/);
  assert.match(p.$('#pic svg').getAttribute('aria-label'), /^The Machine’s Lawyer/);
  save(p, 'split');
  assert.deepEqual(p.errors, []);
});
test('a challenge link opens as a challenge', async () => {
  const p = await open('#vs-1');
  assert.equal(p.$('#challenge').hidden, false);
  assert.match(p.txt('#challenge'), /They got Lights Out, with 0 of 8/);
  assert.ok(p.$('#yours').contains(p.$('#challenge')));
  assert.equal(p.$('#front').hidden, false);
  assert.equal((await open('#home')).$('#challenge').hidden, true);
});
test('a friend’s link still works after you’ve done yours', async () => {
  const mine = {
    ai: 'no',
    home: { you: true, dog: true },
    era: now.today && JSON.parse((await open()).$('#data').textContent).era.id,
    flips: 0,
  };
  const p = await open('#vs-2', { vote: mine });
  assert.match(p.txt('#challenge'), /You already did yours, so here’s how you two compare\./);
  assert.match(p.txt('#duel'), /^You two split on yourself and the dog\./);
  assert.equal(p.w.document.activeElement.id, 'result');
  assert.doesNotMatch(p.txt('#result'), /They say/, 'both said no on AI, so there’s nothing to add');
  await p.click('#redo');
  assert.match(p.txt('#challenge'), /Do yours and see where you split\./);
  assert.equal(p.w.document.activeElement.dataset.k, 'you');
  assert.deepEqual(p.errors, []);
});
test('no percentages until there’s a crowd, and the picture stays when the numbers come in', async () => {
  const p = await open();
  await p.click('[data-ai=unsure]');
  await p.click('[data-k=you]');
  await p.click('#done');
  assert.equal(p.$('.lone'), null);
  assert.ok(
    p.all('.pc').every((x) => !x.textContent.trim() && !x.hidden),
    'their room is there from the start',
  );
  assert.equal(p.txt('#pcs'), '');
  assert.equal(p.w.document.activeElement.id, 'result');
  await p.click('#pretend');
  assert.equal(p.txt('#pcs'), 'The number is how many visitors lit it.');
  assert.deepEqual(p.errors, []);
});
test('coming back after a new release asks again and counts the flip', async () => {
  const p = await open('', { vote: { ai: 'no', home: { you: true }, era: 'gpt-6', flips: 0 } });
  assert.match(p.txt('#askq'), /You said no after GPT-6\. Claude 5\.6 is out now\. Same answer\?/);
  await p.click('[data-ai=yes]');
  assert.equal(JSON.parse(p.w.localStorage.getItem('aicrn-v1')).vote.flips, 1);
});
test('the AI panel says it’s made up everywhere, and asks one question back', async () => {
  const p = await open();
  const t = p.$('.table');
  assert.ok(t.classList.contains('fake'));
  assert.match(p.txt('.table .stamp'), /^MADE-UP EXAMPLE\. No AI has been asked yet\.$/);
  assert.match(p.txt('#panelmath .stamp'), /MADE-UP/);
  assert.match(
    p.txt('#panel'),
    /All three said no\. Then they talked, and Gemini went from no to unsure\..*GPT ?Claude ?Gemini.*Moved by the talk.*This is only what they say, so it isn’t proof either way/,
  );
  assert.doesNotMatch(p.txt('#panel'), /quote/i);
  await p.click('[data-t=no]');
  assert.match(p.txt('#trustsay'), /Then what would it have to do\?/);
  assert.match(p.txt('#panelmath'), /All 13 questions.*Are you conscious right now\?/);
  save(p, 'panel');
  const f = here('.fake.json');
  fs.writeFileSync(f, JSON.stringify(example));
  assert.throws(
    () =>
      execFileSync(process.execPath, [here('../build.mjs')], { stdio: 'pipe', env: { ...process.env, RESULTS: f } }),
    (e) => /made-up answers, so the real site won’t build/.test(e.stderr),
  );
  fs.rmSync(f);
});
test('models asked only alone: no talk is claimed, and the wording rounds are explained', async () => {
  const f = here('.alone.json');
  const r = structuredClone(example);
  r.panel = {
    ...r.panel,
    madeUp: false,
    asked: '2027-01-02T10:00:00Z',
    sessions: 3,
    headline: { alone: 'All three said no.', after: null },
    models: r.panel.models.map((m) => ({
      ...m,
      alone: { word: 'no', yes: 0, no: 3, unsure: 0, refused: 0 },
      after: null,
      moved: null,
      chance: { alone: m.chance.alone, after: null },
    })),
  };
  fs.writeFileSync(f, JSON.stringify(r));
  const p = await open('', undefined, build('test/.alone.html', { RESULTS: f }));
  assert.deepEqual(p.errors, []);
  assert.match(p.txt('#panel'), /All three said no\./);
  for (const x of ['#panel', '#panelmath'])
    assert.doesNotMatch(p.txt(x), /they talked|the talk|null|undefined|MADE-UP/i);
  await p.click('#panel [data-proof=panel]');
  assert.match(p.txt('#proofbox'), /All three said no\..*Are you conscious right now/);
  assert.ok(p.all('#proofbox img').length >= 2);
  await p.click('#proofx');
  assert.match(p.txt('#panelmath'), /In 3 rounds.*3 no.*rounds weren’t identical/);
  assert.doesNotMatch(p.txt('#mathpage'), /Nobody’s asked them yet/);
  assert.match(p.txt('#gauge'), /The AIs ?Not counted/);
  await p.click('#sphere [data-v=models]');
  assert.doesNotMatch(p.txt('#hits'), /asked yet/);
  save(p, 'alone');
  fs.rmSync(f);
  fs.rmSync(here('.alone.html'));
});
test('any number of models fits on the panel', async () => {
  const f = here('.many.json');
  const r = structuredClone(example);
  const [m] = r.panel.models;
  r.panel.models = Array.from({ length: 9 }, (_, i) => ({
    ...m,
    id: 'm' + i,
    short: 'Model ' + (i + 1),
    ...(i === 4 ? { after: { ...m.after, word: 'refused' }, moved: 'talk' } : {}),
  }));
  fs.writeFileSync(f, JSON.stringify(r));
  const p = await open('', undefined, build('test/.many.html', { RESULTS: f }));
  assert.deepEqual(p.errors, []);
  assert.equal(p.all('.lineup li').length, 9);
  assert.match(p.txt('.lineup'), /Model 5 ?No, then wouldn’t say ?Moved by the talk/);
  assert.match(p.txt('.table .stamp'), /MADE-UP/);
  save(p, 'many');
  fs.rmSync(f);
  fs.rmSync(here('.many.html'));
});
test('the floor: only the other side can be moved, links are refused, arguments wait, nobody can reply', async () => {
  const p = await open();
  assert.equal(p.$('#add').hidden, true);
  await p.click('[data-ai=no]');
  await p.click('#done');
  assert.equal(p.$('#add').hidden, false);
  assert.equal(p.$('#add').open, false);
  const b = (id) => p.$(`[data-id=${id}] [data-act=moved]`);
  assert.equal(b('house_pollan').disabled, true);
  assert.equal(b('house_hinton').disabled, false);
  assert.doesNotMatch(p.txt('#floor'), /\breply to\b/i);
  assert.equal(p.all('#args textarea').length, 0);
  await p.click(b('house_hinton'));
  assert.match(p.txt('[data-id=house_hinton]'), /Moved you ?Moved 1/);
  assert.equal(p.txt('#argsay'), 'Counted. That one moved you.');
  assert.equal(p.w.document.activeElement.parentNode.id, 'args');
  const say = async (t) => {
    p.$('#argtext').value = t;
    p.$('#argue').dispatchEvent(new p.w.Event('submit', { cancelable: true }));
    await tick();
  };
  await say('see www.spam.example');
  assert.match(p.txt('#argmsg'), /No links/);
  await say('<b>Nobody</b> has shown me a pain');
  assert.match(p.txt('#args li q'), /<b>Nobody<\/b>/);
  assert.match(p.txt('#args li'), /nobody else sees it until it’s approved/);
  save(p, 'floor');
  assert.deepEqual(p.errors, []);
});
test('every “Says who?” tells a screen reader what it’s about', async () => {
  const p = await open();
  const l = p.all('.says').filter((a) => a.textContent === 'Says who?');
  assert.ok(l.length > 3);
  for (const a of l) assert.match(a.getAttribute('aria-label'), /^Says who\? .{5,}/);
});
test('the dataset has its own spot, says how far the sorting got, and links real files', async () => {
  const p = await open();
  const s = now.dataset;
  const n = (x) => x.toLocaleString('en-US');
  assert.equal(p.txt('#data-spot .n'), n(s.collected));
  assert.equal(p.$('.hero .quiet a[href="#data-spot"]').textContent, 'Get the data');
  assert.match(
    p.txt('#data-spot'),
    exact(
      s.sorted.done < s.close
        ? `${n(s.sorted.done)} of the ${n(s.close)} close matches so far`
        : `All ${n(s.close)} close matches`,
    ),
  );
  for (const x of p.all('#data-spot a[download], #dataset a[download]'))
    assert.ok(fs.existsSync(here('../../' + x.getAttribute('href').replace(/^https:\/\/[^/]+\//, ''))), x.href);
  assert.match(p.txt('#data-spot'), /No person has checked/);
  assert.equal(p.all('.cols li').length, s.byYear.length);
  assert.equal(
    s.byYear.reduce((a, y) => a + y[1], 0),
    s.collected,
  );
  assert.equal(
    s.byYear.reduce((a, y) => a + y[2], 0),
    s.close,
  );
  assert.equal(p.all('#dataset .fold').length, 7);
  await p.click('#data-spot [data-proof=data]');
  assert.match(p.txt('#proofbox').replace(/ /g, ''), exact(`Allofthem${n(s.collected)}${n(s.close)}`));
  assert.deepEqual(p.errors, []);
});
test('experts can be read over longer stretches, and only the 90 days count toward the big word', async () => {
  const p = await open();
  const l = now.windows;
  assert.equal(p.all('.spans input').length, l.length);
  assert.equal(p.$('.spans input:checked').id, `span${now.rule.windowDays}`);
  const said = p.all('.spans div').map((x) => x.textContent);
  l.forEach((w, i) =>
    assert.match(said[i], w.counts ? /This one counts toward the big word/ : /doesn’t count toward the big word/),
  );
  assert.equal(p.all('#windows .stretch').length, l.length);
  assert.equal(
    p.all('#windows .stretch small').filter((x) => /Counts toward the big word/.test(x.textContent)).length,
    1,
  );
  assert.match(p.txt('#windows'), /Only one AI, Claude, has read the older ones/);
  assert.equal(p.all('#older tbody tr').length, now.older.length);
  const q = await open('', undefined, other);
  assert.equal(q.$('#data-spot'), null);
  assert.equal(q.$('.spans'), null);
  assert.doesNotMatch(q.txt('.hero'), /Get the data/);
});
test('what the two AIs said to each other shows up only when they talked', async () => {
  const p = await open();
  const q = await open('', undefined, other);
  const t = json('other-day.json').experts.talk;
  assert.equal(!!p.$('#talk'), !!now.experts.talk);
  assert.equal(q.all('#talk .item').length, t.list.length);
  assert.match(q.txt('#talk'), /None of this changes the big word/);
  assert.match(q.txt('#talk'), /Astra: Invented line two\./);
  assert.match(q.txt('#talk'), /both said not sure/);
  assert.equal(q.$('#talk .item b b'), null);
  assert.match(q.txt('#talk'), /Made-up piece with <b>tags<\/b>/);
});
test('every claim on the front page opens to its proof', async () => {
  const p = await open();
  await p.click('[data-ai=no]');
  await p.click('[data-k=you]');
  await p.click('#done');
  const keys = [...new Set(p.all('#front [data-proof]').map((a) => a.dataset.proof))];
  assert.deepEqual(keys.sort(), [
    'animals',
    'cases',
    'caviola',
    'data',
    'experts',
    'hinton',
    'job',
    'minds',
    'people',
    'plants',
    'pollan',
    'word',
  ]);
  for (const k of keys) {
    await p.click(`#front [data-proof=${k}]`);
    assert.equal(p.$('#proof').open, true, k);
    assert.ok(p.all('#proofbox img, #proofbox figure table, #proofbox figure blockquote').length || k === 'experts', k);
    for (const i of p.all('#proofbox img')) {
      assert.match(i.src, /^data:image\/png/);
      assert.ok(i.alt.length > 20);
    }
    assert.ok(p.all('#proofbox figcaption a').every((a) => /^https:/.test(a.href)));
    await p.click('#proofx');
    assert.equal(p.$('#proof').open, false);
  }
  await p.click('#front [data-proof=word]');
  save(p, 'proof');
  assert.match(
    p.txt('#proofbox'),
    /we made them up, me and Claude.*One study checked 2024’s AI 13 ways: 9 pushed toward no, 4 toward yes/,
  );
  assert.match(
    p.txt('#proofbox'),
    exact(
      expertsCount
        ? `17% of US adults and ${pct}% of ${fresh.length} expert pieces say yes. They land on ${now.level === 'split' ? 'different steps' : 'the same step'} of the scale`
        : '17% of US adults say yes. That’s the only number that counts today',
    ),
  );
  assert.equal(p.all('#proofbox figure').length, 4);
  const shots = JSON.parse(fs.readFileSync(here('../proof.json')));
  assert.equal(p.all('.rows li').length, shots.length);
  for (const s of shots) {
    // Sources whose terms don't let us show their page get our own table instead.
    assert.equal(fs.existsSync(here(`../public/proof/${s.id}.png`)), !s.table && !s.quote, s.id);
    if (s.table) assert.ok(s.table.rows.length && s.table.rows.every((r) => r.length === s.table.head.length), s.id);
    if (
      /sentienceinstitute|metr\.org|lesswrong|atmos\.earth|bigtechnology|carneades|digitalminds|philpeople|nydeclaration|2601\.17060/.test(
        s.url,
      )
    )
      assert.ok(s.table || s.quote, s.id);
    assert.ok(s.backs && s.who && s.date && /^https:/.test(s.url));
  }
  assert.doesNotMatch(p.$('body').textContent, /academics|Dawkins, UnHerd/);
  assert.deepEqual(p.errors, []);
});
test('the proof is a short list, and each picture opens where you tap', async () => {
  const p = await open('#proofs');
  save(p, 'prooflist');
  assert.deepEqual(
    p.all('.claims a').map((a) => a.dataset.proof),
    ['people', 'experts', 'evidence', 'plants', 'job', 'cases'],
  );
  assert.equal(p.$('#allproof').open, false);
  assert.deepEqual(
    p.all('.plist summary').map((x) => x.textContent.replace(/\s+/g, ' ').trim()),
    [
      'What the front page says 25',
      'Older polls, and other questions 6',
      'How they counted 5',
      'What I can’t prove with a picture 3',
    ],
  );
  assert.equal(p.all('.plist[open]').length, 0);
  assert.equal(p.all('#proofs img').length, 0);
  const [first] = p.all('.rows a');
  await p.click(first);
  assert.equal(p.$('#proof').open, true);
  assert.equal(p.all('#proofbox img').length, 0);
  assert.match(
    p.txt('#proofbox'),
    /17% of US adults.*Is any AI today sentient\? ?17% ?35% ?48%.*Our own table\. Sentience Institute.*Open the page/,
  );
  assert.equal(p.w.location.hash, '#proofs');
  await p.click('#proofx');
  await p.click('[data-shot=yougov]');
  assert.equal(p.all('#proofbox img').length, 1);
  assert.match(p.txt('#proofbox'), /Source: YouGov plc, 2025, © All rights reserved\. Open the page/);
  await p.click('#proofx');
  const see = p.all('#math a').find((a) => a.textContent === 'See the proof');
  await p.click(see);
  assert.match(
    p.txt('#proofbox'),
    /17% yes, 48% no.*Digital Minds Newsletter.*The institute says 17%, and a newsletter repeats it/,
  );
  assert.equal(p.w.location.hash, '#proofs');
  assert.deepEqual(p.errors, []);
});
test('the experts’ number opens the real pieces, and nothing comes from X or Reddit', async () => {
  const p = await open('#math');
  await p.click('#math [data-list=experts]');
  save(p, 'pieces');
  const links = p.all('#proofbox .posts a');
  assert.equal(links.length, fresh.length);
  for (const x of [
    `The ${fresh.length} expert pieces`,
    ...[
      ['Yes', 'yes'],
      ['Not sure', 'unsure'],
      ['No', 'no'],
    ]
      .filter(([, k]) => side(fresh, k))
      .map(([name, k]) => `${name} ${side(fresh, k)}`),
  ])
    assert.match(p.txt('#proofbox'), exact(x));
  assert.ok(links.every((a) => a.textContent === 'Read it, free' && /^https:/.test(a.href)));
  await p.click('#proofx');
  p.w.location.hash = '';
  await tick();
  await p.click('#facts [data-proof=experts]');
  assert.equal(p.all('#proofbox .posts a').length, fresh.length);
  // Our own profile links in the footer are fine, posts aren't.
  const own = JSON.parse(fs.readFileSync(here('../site.json'))).follow.map((f) => f.url);
  for (const u of own) assert.doesNotMatch(u, /\/status\/|\/comments\//);
  const html = own.reduce((h, u) => h.replaceAll(`"${u}"`, '""'), p.w.document.documentElement.outerHTML);
  assert.doesNotMatch(html, /https:\/\/(?:www\.)?(?:x|twitter|reddit)\.com\//);
  assert.deepEqual(p.errors, []);
});
test('the math page starts closed, and a link into a closed part opens it', async () => {
  const p = await open('#math');
  assert.equal(p.all('#mathpage details[open]').length, 0);
  assert.deepEqual(
    p.all('#mathpage main > section').map((x) => x.id),
    ['math', 'index', 'dataset', 'proofs', 'longer', 'team', 'wrong'],
  );
  assert.deepEqual(
    p.all('#longer .folds > details').map((x) => x.id),
    ['evidence', 'panelmath', 'scale', 'years', 'casesmath', 'surveys', 'spheres', 'learn'],
  );
  for (const x of p.all('#mathpage .fold'))
    assert.ok(x.querySelector('summary h3') && x.querySelector('summary span').textContent, x.id);
  p.w.location.hash = '#evidence';
  await tick();
  assert.equal(p.$('#evidence').open, true);
  assert.equal(p.$('#scale').open, false);
  await p.click('.meter[data-sphere=people]');
  assert.equal(p.$('#years').open, true);
  const q = await open('#receipts');
  assert.equal(q.$('#spheres').open, true);
  assert.deepEqual([...p.errors, ...q.errors], []);
});
test('every row on the math page opens something, with or without a panel', async () => {
  for (const html of [today, build('test/.no-panel.html', { RESULTS: noPanel() })]) {
    const p = await open('#math', undefined, html);
    for (const m of p.all('.meter')) {
      if (m.dataset.to) assert.ok(p.$('#' + m.dataset.to), m.dataset.to);
      await p.click(m);
    }
    assert.deepEqual(p.errors, []);
  }
  fs.rmSync(here('.no-panel.html'));
  fs.rmSync(here('.no-panel.json'));
});
test('the chart can be read with a slider too, one month at a time', async () => {
  const p = await open('#years');
  const m = p.$('#month');
  const to = (v) => {
    m.value = v;
    m.oninput();
    return p.txt('#readout');
  };
  assert.equal(m.max, m.value);
  assert.match(to(m.max), new RegExp(`${now.today.slice(0, 4)}, after`));
  assert.match(to(0), /^January \d{4}\. No model measured yet\. No poll yet\./);
  assert.equal(m.getAttribute('aria-valuetext'), p.txt('#readout'));
  assert.deepEqual(p.errors, []);
});
test('the math page: the shares first, then where the word comes from', async () => {
  const p = await open('#math');
  const d = JSON.parse(p.$('#data').textContent);
  assert.equal(p.$('#mathpage').hidden, false);
  assert.equal(p.$('#front').hidden, true);
  save(p, 'math');
  assert.deepEqual(
    p.all('.three .n').map((x) => x.textContent),
    ['17%', expertsCount ? `${pct}%` : 'Not yet', news.counts ? `${Math.round(news.score)}%` : 'Not yet'],
  );
  assert.match(
    p.txt('#index'),
    /If every group that counts lands on the same step, that’s the word\..*something we invented, me and Claude/,
  );
  assert.match(p.txt('.eq'), exact(`The poll is at 17%`));
  assert.match(p.txt('.eq'), exact(`“${look(now.level).word}”`));
  assert.ok(!/20 in 100|undefined|NaN|\[object/.test(p.$('#front').textContent + p.$('#mathpage').textContent));
  assert.match(p.txt('#learn'), /Three things\. I keep what you tap and what you type, and I never ask who you are/);
  assert.equal(p.all('.views li').length, 13);
  assert.match(p.txt('#scale'), /Can it do your job\?/);
  p.$('#allitems').open = true;
  p.$('#allitems').dispatchEvent(new p.w.Event('toggle'));
  await tick();
  assert.equal(p.all('#allrows li').length, d.items.length);
  await p.click('#take');
  assert.equal(p.copied[0].split('\r\n').length, d.items.length + 1);
  p.$('#chart svg').onpointermove({ clientX: 339 });
  assert.match(p.txt('#readout'), new RegExp(now.today.slice(0, 4) + ', after'));
  assert.deepEqual(p.errors, []);
  p.w.location.hash = '#top';
  await tick();
  assert.equal(p.$('#front').hidden, false);
  p.w.location.hash = '#evidence';
  await tick();
  assert.equal(p.$('#mathpage').hidden, false);
});
test('search and filters', async () => {
  const p = await open('#receipts');
  const q = (v) => {
    p.$('#q').value = v;
    p.$('#q').dispatchEvent(new p.w.Event('input'));
  };
  if (pieces.length) {
    q(pieces[0].text);
    assert.ok(p.all('#items .item').some((x) => x.textContent.includes(pieces[0].text)));
    assert.match(p.txt('#hits'), /match/);
  }
  q('');
  await p.click('#side [data-v=yes]');
  assert.ok(p.all('#items .chip').every((c) => c.textContent === 'Yes'));
  assert.match(p.txt('#hits'), exact(matches(side(now.items, 'yes'))));
  q('zzzz');
  assert.match(p.txt('#items'), /Nothing matches/);
  q('');
  await p.click('#side [data-v=all]');
  await p.click('.meter[data-sphere=experts]');
  assert.equal(p.$('#sphere [data-v=experts]').getAttribute('aria-pressed'), 'true');
  assert.match(p.txt('#hits'), exact(matches(pieces.length)));
  assert.deepEqual(p.errors, []);
});
test('a different day needs no change to the website', async () => {
  const p = await open('', undefined, other);
  assert.deepEqual(p.errors, []);
  assert.equal(p.txt('#word'), 'They don’t agree.');
  assert.deepEqual(
    p.all('.tabs .on').map((x) => x.textContent),
    ['Low', 'High', 'Severe'],
  );
  assert.match(
    p.txt('#sub'),
    /^The poll says “Not right now\.” The experts say “Looks like it\.” The models say “Yes\.”/,
  );
  assert.doesNotMatch(p.$('#front').textContent + p.$('#mathpage').textContent, /undefined|NaN|null|\[object/);
  assert.match(p.txt('.hero'), /One study checked .+ 13 ways: 7 pushed toward yes, 5 toward no\./);
  assert.match(p.txt('.eq'), /They land on different steps\..*So the big word is: “They don’t agree\.”/);
  assert.match(p.txt('.log'), /They don’t agree\..*Not right now\./);
  assert.match(p.txt('#index'), /changed its mind 1 time/);
  assert.equal(p.all('.views').length, 3);
  assert.match(p.txt('#spheres'), /Newest ones waiting/);
  // Two readers, and an author who works for an AI company, both show wherever the piece does.
  assert.match(p.txt('#math'), /two AIs from different companies/);
  assert.match(p.txt('#index'), /They agreed on 11 of the 14 they both read/);
  await p.click('#math [data-list=experts]');
  assert.match(p.txt('#proofbox'), /Works for an AI company: Made-up AI company/);
});
test('the page says who sorted the pieces, when we last looked, and when they all lean one way', async () => {
  const p = await open('#math');
  assert.match(p.txt('#spheres'), /Who counts as an expert/);
  assert.match(p.txt('#spheres'), exact(now.experts.rule[0]));
  assert.match(p.txt('#index'), exact(now.experts.readers[0]));
  assert.match(p.txt('#spheres'), /A script searches/);
  assert.match(p.txt('#spheres'), /Last looked/);
  if (now.experts.readers.length === 1) assert.match(p.txt('#math'), /Claude, an AI, sorted them/);
  if (expertsCount && !experts.yes) assert.match(p.txt('#math'), /Not one of them says yes, so the pile is lopsided/);
});
test('who did what only gives an AI credit for what the data says it did', async () => {
  const p = await open('#team');
  const s = now.dataset;
  const by = (k, n) => ({
    ...now,
    dataset: {
      ...s,
      sorted: {
        ...s.sorted,
        readers: [...s.sorted.readers.filter((r) => r.reader !== k), ...(n ? [{ reader: k, n }] : [])],
      },
    },
  });
  assert.match(
    p.txt('#team'),
    /I’m BilliamBaSH.*Scripts.*Claude.*made by Anthropic.*Astra.*made by OpenAI.*no person has checked/,
  );
  assert.equal(p.all('#front footer a[href="#team"]').length, 1);
  const alone = { ...by('astra', 0), experts: { ...now.experts, readers: now.experts.readers.slice(0, 1) } };
  assert.match(team(alone, 'X'), /hasn’t sorted any pieces or papers yet/);
  assert.match(sortedBy(alone.dataset), /Astra, an AI from another company, hasn’t started yet/);
  const later = by('astra', 1300);
  assert.match(team({ ...later, experts: alone.experts }, 'X'), /It’s also read 1,300 of the papers, without/);
  assert.match(sortedBy(later.dataset), /has sorted 1,300/);
  later.dataset.sorted = {
    ...later.dataset.sorted,
    readers: later.dataset.sorted.readers.filter((r) => r.reader !== 'gemini'),
    pairs: [{ who: ['claude', 'astra'], both: 1300, agreed: 1040, agreedOnSide: 1235 }],
  };
  assert.match(sortedBy(later.dataset, true), /same answer on 1,040 of the 1,300 they both read, or 80%.*match on 95%/);
  assert.doesNotMatch(team(by('gemini', 0), 'X'), /Gemini/);
  const three = by('gemini', 300);
  three.dataset.sorted.pairs = [
    ['claude', 'astra', 1040],
    ['claude', 'gemini', 200],
  ].map(([a, b, n]) => ({ who: [a, b], both: 1300, agreed: n, agreedOnSide: 1235 }));
  assert.match(team(three, 'X'), /Gemini.*made by Google.*read 300 of them/);
  assert.match(sortedBy(three.dataset, true), /Gemini has sorted 300.*Claude and Gemini 15% \(200 of 1,300\)/);
  const done = by('gemini', s.close);
  done.dataset.sorted.readers = done.dataset.sorted.readers.map((r) => ({ ...r, n: s.close }));
  assert.match(
    sortedBy(done.dataset),
    exact(`all ${s.close.toLocaleString('en-US')} close matches. So have Astra and Gemini.`),
  );
});
test('how many papers are really on topic comes from what the AIs said, and how often they agree isn’t oversold', () => {
  const s = now.dataset;
  const n = (x) => x.toLocaleString('en-US');
  const read = (some) => ({
    dataset: {
      ...s,
      sorted: { ...s.sorted, readers: s.sorted.readers.map((r, i) => ({ ...r, n: i && some ? 300 : s.close })) },
    },
  });
  const on = s.sorted.readers.map((r) => s.close - r.off);
  const to = (id) => `#${id}`;
  assert.match(
    dataset(read(), to),
    exact(
      `The AIs that read the ${n(s.close)} closest ones say ${n(Math.min(...on))} to ${n(Math.max(...on))} of those are.`,
    ),
  );
  assert.match(
    dataset(read('some'), to),
    exact(`Claude read a random ${s.sample} and guesses ${n(s.onTopic[0])} to ${n(s.onTopic[1])} are.`),
  );
  const [a, b, c] = s.sorted.pairs.map((p) => `${Math.round((100 * p.foundSame) / p.found)}%`);
  assert.match(
    sortedBy(s, true),
    exact(`Where at least one of the two found an answer, they gave the same one ${a}, ${b} and ${c} of the time.`),
  );
  assert.match(team(now, 'X'), /It’s also one of the three AIs I asked if they’re conscious/);
  assert.doesNotMatch(team({ ...now, panel: null }, 'X'), /three AIs I asked/);
});
test('the math page splits paper answers by where they were posted, and what it says about them is true', async () => {
  const p = await open('#dataset');
  const l = now.dataset.sorted.places;
  const share = (k, r) => {
    const x = l.find((y) => y.key === k).readers.find((y) => y.reader === r);
    return x.yes / (x.yes + x.no + x.unsure);
  };
  assert.equal(p.all('#posted tbody tr').length, 3);
  for (const { reader } of now.dataset.sorted.readers)
    assert.ok(share('journal', reader) < share('zenodo', reader) * 0.75, `${reader}: the page says a lot fewer`);
  assert.match(p.txt('#posted'), exact(`${Math.round(100 * share('journal', 'claude'))}%`));
  assert.deepEqual(p.errors, []);
});
test('real cases are a list outside the score, each told first-hand, with its catch and the source’s own words', async () => {
  const p = await open();
  const l = now.cases.list;
  const shots = JSON.parse(fs.readFileSync(here('../proof.json')));
  assert.equal(p.all('#cases li').length, l.length);
  assert.match(p.txt('#cases'), /Nobody knows how often.*doesn’t mean AI is conscious/);
  assert.equal(p.all('#cases .flag, #cases .dial, #cases .track').length, 0);
  for (const c of l) {
    const s = shots.find((x) => x.id === `case-${c.id}`);
    assert.ok(s?.quote && s.url === c.url && s.backs === c.text, c.id);
    assert.ok(p.$(`#cases a[href="${c.url}"]`), c.id);
    assert.doesNotMatch(c.url, /^https:\/\/(?:www\.)?(?:x|twitter|reddit|bsky|facebook|tiktok|linkedin)\./);
  }
  await p.click('#cases [data-proof=cases]');
  for (const c of l) assert.ok(p.txt('#proofbox').includes(shots.find((x) => x.id === `case-${c.id}`).quote), c.id);
  const m = await open('#casesmath');
  assert.equal(m.$('#casesmath').open, true);
  for (const c of l) assert.match(m.txt('#casesmath'), exact(c.catch));
  assert.match(m.txt('#casesmath'), /None of this counts toward the big word/);
  assert.ok(!now.used.includes('cases') && !now.meters.some((x) => x.key === 'cases'));
  const q = await open('', undefined, other);
  assert.equal(q.$('#cases'), null);
  assert.deepEqual([...p.errors, ...m.errors, ...q.errors], []);
});
test('published surveys sit outside the score, each with its catch and a link', async () => {
  const p = await open('#surveys');
  const l = now.surveys.list;
  assert.match(p.txt('#surveys'), /None of them count toward the big word/);
  assert.equal(p.all('#surveys li').length, l.length);
  for (const s of l) {
    assert.match(p.txt('#surveys'), exact(s.catch));
    assert.ok(p.$(`#surveys a[href="${s.url}"]`), s.id);
  }
  assert.ok(!now.used.includes('surveys'));
  assert.deepEqual(p.errors, []);
});
test('superintelligence news says whose view it is, and nothing unread gets an answer', async () => {
  const p = await open('#math');
  const wait = now.news.waiting.length;
  assert.match(
    p.txt('.three'),
    /Does the article or paper say superintelligence is here now\?.*That’s my view, and people argue about it/,
  );
  assert.match(p.txt('#spheres'), exact(now.news.rule[3]));
  await p.click('#math [data-list=news]');
  assert.match(p.txt('#proofbox'), /A title by itself never counts/);
  assert.equal(
    p.all('#proofbox .posts a').length,
    now.items.filter((x) => x.sphere === 'news' && !x.old).length + wait,
  );
  if (wait) assert.match(p.txt('#proofbox'), exact(`Not read yet ${wait}`));
  assert.deepEqual(p.errors, []);
  const meters = now.meters.map((m) =>
    m.key === 'news' ? { ...m, yes: 4, no: 6, unsure: 0, n: 10, score: 40, counts: true, range: [17, 69] } : m,
  );
  const full = { ...now, house: [], meters, used: ['people', 'experts', 'news'] };
  assert.match(superNews(full), /40%.*That’s my view/s);
  assert.match(gauge(full), /Treating that as consciousness is my view/);
  assert.match(
    proofs(full, [], () => '').word.note,
    /40% of 10 pieces about superintelligence say it’s here, which I count as a yes/,
  );
});
test('people can say what we got wrong', async () => {
  const p = await open('#wrong');
  const send = async (t) => {
    p.$('#fbtext').value = t;
    p.$('#fb').dispatchEvent(new p.w.Event('submit', { cancelable: true }));
    await tick();
  };
  assert.match(p.txt('#front footer'), /I couldn’t try it on an iPhone, so tell me what’s wrong or broken/);
  assert.match(p.txt('#fb'), /What’s wrong or broken\?.*Claude helps read them.*On GitHub\? Open an issue/);
  assert.match(
    p.txt('#learn'),
    /what kind of device and browser you’re on, and how big your window is.*Claude, which is made by Anthropic, helps me read/,
  );
  await send('no');
  assert.match(p.txt('#fbmsg'), /few more words/);
  await send('Your poll asks about sentience, not consciousness.');
  assert.match(p.txt('#fbmsg'), /Kept on this device/);
  assert.equal(JSON.parse(p.w.localStorage.getItem('aicrn-v1')).notes.length, 1);
  assert.match(p.txt('#wrong'), /my student project.*No researcher has checked any of it yet.*Method 0\.\d/);
  assert.doesNotMatch(p.$('body').textContent, /data scien(?:ce|tist)|peer.reviewed/i);
});
test('a note about something broken says which device and browser, only when they tick the box', async () => {
  const p = await open('#wrong');
  const notes = () => JSON.parse(p.w.localStorage.getItem('aicrn-v1')).notes;
  const send = async (t, tick) => {
    p.$('#fbtext').value = t;
    p.$('#fbbroke').checked = tick;
    p.$('#fb').dispatchEvent(new p.w.Event('submit', { cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
  };
  await send('Save the picture does nothing.', false);
  assert.equal(notes().at(-1), 'Save the picture does nothing.');
  await send('Save the picture does nothing.', true);
  assert.equal(
    notes().at(-1),
    `Save the picture does nothing.\n\n[Something broke. ${p.w.navigator.userAgent}, ${p.w.innerWidth} by ${p.w.innerHeight}]`,
  );
  assert.equal(p.$('#fbbroke').checked, false);
  // The voting rules turn away anything over 1,000 characters, so the browser's part gives way and their words don't.
  const long = 'x'.repeat(980);
  await send(long, true);
  assert.equal(notes().at(-1).length, 1000);
  assert.ok(notes().at(-1).startsWith(long));
  assert.deepEqual(p.errors, []);
});
test('two quick taps on a send button are one send, and nobody hears that it failed', async () => {
  const p = await open('#wrong', {
    vote: { ai: 'no', home: { you: true }, trust: null, era: now.releases.at(-1).id, flips: 0 },
  });
  const kept = () => JSON.parse(p.w.localStorage.getItem('aicrn-v1'));
  const tap = (f) => p.$(f).dispatchEvent(new p.w.Event('submit', { cancelable: true }));
  p.$('#fbtext').value = 'The share button does nothing.';
  tap('#fb');
  tap('#fb');
  await tick();
  assert.equal(kept().notes.length, 1);
  assert.match(p.txt('#fbmsg'), /Kept on this device/);
  tap('#fb');
  await tick();
  assert.match(p.txt('#fbmsg'), /Kept on this device/, 'a late second tap leaves the thank-you alone');
  p.$('#fbtext').value = 'Hm';
  tap('#fb');
  await tick();
  assert.match(p.txt('#fbmsg'), /few more words/);
  p.$('#argtext').value = 'It says what we taught it to say.';
  tap('#argue');
  tap('#argue');
  await tick();
  assert.equal(kept().args.length, 1);
  assert.match(p.txt('#argmsg'), /goes up if it’s approved/);
  tap('#argue');
  await tick();
  assert.match(p.txt('#argmsg'), /goes up if it’s approved/);
  assert.deepEqual(p.errors, []);
});
test('my own pages are linked at the bottom, and only the ones that have an address', async () => {
  const p = await open();
  const site = JSON.parse(fs.readFileSync(here('../site.json')));
  const l = p.all('#front footer a').map((a) => a.href);
  assert.ok(site.follow.length);
  for (const x of site.follow) assert.ok(l.includes(x.url), x.url);
  assert.ok(l.includes(site.repo), 'the code');
  const { follow } = await import('../public/render.js');
  assert.equal(follow({ credit: 'x' }), '');
  assert.equal(follow({ credit: 'x', follow: [{ name: 'X', url: '' }] }), '');
});
test('the support line is one quiet line at the bottom, and goes away when it’s empty', async () => {
  const p = await open();
  assert.deepEqual(
    p
      .all('#front footer a')
      .map((a) => a.href)
      .filter((h) => /coffee|sponsors/.test(h)),
    ['https://buymeacoffee.com/billiambash', 'https://github.com/sponsors/BilliamBaSH'],
  );
  assert.doesNotMatch(p.txt('.hero'), /coffee|sponsor/i);
  const { support } = await import('../public/render.js');
  assert.equal(support({ credit: 'x', support: [] }), '');
  assert.equal(support({ credit: 'x', support: [{ name: 'Coffee', url: '' }] }), '');
});
// The preview is one big file, so a forgotten import only shows up on the real site. This looks for them.
test('every file imports what it uses', () => {
  const files = [
    'core.js',
    'art.js',
    'render.js',
    'card.js',
    'store.js',
    'shared.js',
    'front.js',
    'math.js',
    'mod.js',
    'explore.js',
    'explore-core.js',
  ];
  const names = new Map();
  const code = (f) => fs.readFileSync(here('../public/' + f), 'utf8');
  for (const f of files)
    for (const m of code(f).matchAll(/^export (?:async )?(?:function|const) ([\w$]+)/gm)) names.set(m[1], f);
  for (const f of files) {
    const got = new Set([...code(f).matchAll(/^import \{([^}]+)\}/gm)].flatMap((m) => m[1].match(/[\w$]+/g)));
    const body = code(f)
      .replace(/^import [^;]*;$/gm, '')
      .replace(/^\s*\/\/.*$/gm, '');
    for (const [n, from] of names)
      if (
        n !== '$' &&
        from !== f &&
        !got.has(n) &&
        new RegExp(`(?<![.\\w'"-])${n}(?:\\(|\\[|\\.map|\\.filter)`).test(body) &&
        !new RegExp(`(?:const|let|function|,) ${n}\\b|[({,] ?${n}\\b[^()]*\\)? =>`).test(body)
      )
        assert.fail(`${f} uses ${n} from ${from} without importing it`);
    for (const n of got) {
      assert.ok(names.has(n), `${f} imports ${n}, which nobody exports`);
      assert.ok(new RegExp('(?<!\\w)' + n.replace('$', '\\$') + '(?!\\w)').test(body), `${f} doesn’t use ${n}`);
    }
  }
});
test('results the website can’t read stop the build', () => {
  const bad = here('.bad.json');
  const r = JSON.parse(fs.readFileSync(here('other-day.json')));
  delete r.items;
  r.format = 1;
  fs.writeFileSync(bad, JSON.stringify(r));
  assert.throws(
    () => build('test/.bad.html', { RESULTS: bad }),
    (e) => /reads format 5/.test(e.stderr) && /items is missing/.test(e.stderr),
  );
  fs.rmSync(bad);
});
test('a small release doesn’t start a new vote count, on the page or in the counter', async () => {
  const { currentRelease } = await import('../public/core.js');
  const { facts } = await import('../public/render.js');
  const big = currentRelease(now.releases, now.today);
  const more = {
    ...now,
    releases: [...now.releases, { id: 'small-one', name: 'Small One', lab: 'X', date: now.today, big: false }],
  };
  assert.ok(big.big);
  assert.equal(facts(more).last.id, big.id);
  assert.match(
    fs.readFileSync(new URL('../crowd.mjs', import.meta.url), 'utf8'),
    /era = currentRelease\(r\.releases, r\.today\)/,
  );
});
