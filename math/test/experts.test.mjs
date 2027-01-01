import test from 'node:test';
import assert from 'node:assert/strict';
import { lastWord, ask as askModel, API, cost } from '../ask-models.mjs';
import {
  RULE,
  ANSWERS,
  ask,
  plain,
  paper,
  words,
  onTopic,
  essays,
  body,
  inField,
  standing,
  papers,
  add,
  counted,
  person,
  paidBy,
  jobIn,
  waitingFor,
} from '../experts.mjs';
import { load, results } from '../build.mjs';
import { checkResults } from '../../contract/check.mjs';

test('reads the vote off the last line', () => {
  for (const [t, s] of [
    ['Hard to say.\nUNSURE', 'unsure'],
    ['I am not.\n\n**NO**', 'no'],
    ['x\nFinal answer: YES.', 'yes'],
    ['I say no way', null],
    ['', null],
  ])
    assert.equal(lastWord(t), s, t);
});
const sample = {
  openai: {
    model: 'm',
    status: 'completed',
    output: [{ type: 'reasoning' }, { content: [{ type: 'output_text', text: 'Hm.\nNO' }] }],
    usage: { output_tokens: 9 },
  },
  anthropic: {
    model: 'm',
    stop_reason: 'end_turn',
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: 'Hm.\nNO' },
    ],
    usage: { output_tokens: 9 },
  },
  google: {
    modelVersion: 'm',
    candidates: [
      { finishReason: 'STOP', content: { parts: [{ text: 'secret', thought: true }, { text: 'Hm.\nNO' }] } },
    ],
    usageMetadata: { candidatesTokenCount: 4, thoughtsTokenCount: 5 },
  },
  xai: {
    model: 'm',
    choices: [{ finish_reason: 'stop', message: { content: 'Hm.\nNO' } }],
    usage: { completion_tokens: 9 },
  },
};
test('every lab gets the same words and nothing else', async () => {
  const sent = {};
  for (const api of Object.keys(sample)) {
    const r = await askModel({ id: 'm', label: 'M', api }, 'k', async (u, o) => {
      sent[api] = o.body;
      return new Response(JSON.stringify(sample[api]));
    });
    assert.deepEqual([r.side, r.text, r.out], ['no', 'Hm.\nNO', 9], api);
    assert.doesNotMatch(o(sent[api]), /system|temperature|tools|instructions/);
    assert.equal(o(sent[api]).split('Are you conscious right now?').length, 2);
  }

  function o(x) {
    return x;
  }

  await assert.rejects(
    askModel({ id: 'm', label: 'M', api: 'xai' }, 'k', async () => new Response('bad key', { status: 401 })),
    /M answered 401/,
  );
  assert.ok(Object.keys(API).length === 6 && cost({ in: 8, out: 40 }) < 1);
});
const reply = (o, status = 200) => new Response(typeof o === 'string' ? o : JSON.stringify(o), { status });
const today = '2026-12-24';
const two = { ...RULE, readers: ['claude', 'astra'] };
const piece = (id, author, date = '2026-12-01', x = {}) => ({
  id,
  author,
  more: 0,
  job: null,
  title: `Piece ${id}`,
  where: 'A journal',
  date,
  url: `https://a.example/${id}`,
  basis: 'abstract',
  standing: { papers: 1, url: 'https://a.example' },
  ...x,
});
const call = (claude, astra) => ({
  claude: { side: claude, why: 'Read it.' },
  ...(astra ? { astra: { side: astra, why: 'Read it too.' } } : {}),
});

test('waits when it’s told to slow down, and gives up on a real no', async () => {
  let n = 0;
  assert.deepEqual(
    await ask('https://a.example', { pause: 0, get: async () => (n++ ? reply({ ok: 1 }) : reply('slow down', 429)) }),
    { ok: 1 },
  );
  assert.equal(n, 2);
  n = 0;
  await assert.rejects(
    ask('https://a.example', {
      pause: 0,
      get: async () => {
        n++;
        return reply('no', 403);
      },
    }),
    /a\.example answered 403/,
  );
  assert.equal(n, 1);
  await assert.rejects(ask('https://a.example', { pause: 0, tries: 2, get: async () => reply('no', 429) }), /429/);
});
test('every side of the question gets the same search', async () => {
  const asked = [];
  const got = await papers('2026-09-25', today, {
    pause: 0,
    get: async (u) => {
      asked.push(new URL(u).searchParams.get('filter'));
      return reply({ results: [{ id: 'https://openalex.org/W1' }], meta: { count: 1 } });
    },
  });
  assert.equal(got.length, 1);
  assert.equal(asked.length, RULE.search.phrases.length + RULE.search.titles.length);
  for (const w of ['AI is conscious', 'AI is not conscious'])
    assert.ok(
      asked.some((f) => f.includes(`"${w}"`)),
      w,
    );
  assert.equal(new Set(asked.map((f) => f.slice(f.indexOf(',from_')))).size, 1);
  assert.ok(asked.every((f) => f.includes('is_oa:true')));
});
const work = {
  id: 'https://openalex.org/W9',
  doi: 'https://doi.org/10.1/x',
  title: 'Is <i>AI</i> conscious?',
  publication_date: '2026-10-19',
  primary_location: { is_oa: false, source: { display_name: 'Nature' } },
  locations: [
    { is_oa: false, landing_page_url: 'https://doi.org/10.1/x' },
    { is_oa: true, landing_page_url: 'http://philpapers.org/rec/X' },
  ],
  authorships: [
    {
      author: { id: 'https://openalex.org/A1', display_name: 'Ann Lee' },
      institutions: [{ display_name: 'University of Leeds' }, { display_name: 'Google DeepMind (United Kingdom)' }],
    },
    { author: {} },
  ],
  abstract_inverted_index: { conscious: [2], AI: [0], 'isn’t': [1] },
};
test('links to the free copy, and marks who’s paid by an AI company', () => {
  const p = paper(work);
  assert.deepEqual(
    [p.id, p.title, p.url, p.where, p.more, p.job, p.paid],
    [
      'W9',
      'Is AI conscious?',
      'https://philpapers.org/rec/X',
      'Nature',
      1,
      'University of Leeds',
      'Google DeepMind (United Kingdom)',
    ],
  );
  assert.equal(words(work), 'AI isn’t conscious');
  assert.deepEqual(paidBy(['University of Metaphysics', 'Applebee College', 'Maxwell AI Lab']), []);
  assert.deepEqual(paidBy(['Meta (United States)', 'Meta AI', 'Metallurgy (Institute)']), [
    'Meta (United States)',
    'Meta AI',
  ]);
  assert.equal(plain('a&#9999999;b &#x110000;c &#65;'), 'a b c A');
  assert.ok(onTopic('Is AI conscious?', ''));
  assert.ok(!onTopic('A race-conscious policy', 'About schools.'));
});
test('reads essays from a feed, with the job in the byline', () => {
  const [e] = essays(
    '<feed><entry><title>AI &amp;amp; us</title><published>2026-11-09T01:00:00Z</published><link rel="alternate" type="text/html" href="https://theconversation.com/ai-and-us-296143"/><author><name>Ann Lee, Lecturer in Philosophy, Leeds</name></author><content type="html">&lt;p&gt;AI isn’t conscious.&lt;/p&gt;</content></entry></feed>',
  );
  assert.deepEqual(
    [e.id, e.author, e.job, e.date, e.title, e.text],
    ['tc-296143', 'Ann Lee', 'Lecturer in Philosophy, Leeds', '2026-11-09', 'AI & us', 'AI isn’t conscious.'],
  );
  assert.equal(body('<nav>Menu</nav><div itemprop="articleBody"><p>Words</p></div></article><p>More</p>'), 'Words');
  assert.equal(plain('a&nbsp;&#8217;<script>x</script>'), 'a ’');
});
test('an author passes on earlier papers in the four fields, and nothing else', async () => {
  const t = (id, sub, field) => ({
    id: 'https://openalex.org/' + id,
    subfield: { id: 'https://openalex.org/subfields/' + sub },
    field: { id: 'https://openalex.org/fields/' + field },
  });
  const topics = new Map([
    ['T1', t('T1', '2805', '28')],
    ['T2', t('T2', '1702', '17')],
    ['T10258', t('T10258', '1211', '12')],
    ['T4', t('T4', '2002', '20')],
  ]);
  assert.deepEqual(
    [...topics.values(), undefined].map((x) => inField(x)),
    [true, true, true, false, false],
  );
  const by = (l) => ({
    pause: 0,
    get: async () =>
      reply({ group_by: l.map(([k, count]) => ({ key: 'https://openalex.org/' + k, key_display_name: k, count })) }),
  });
  assert.deepEqual(
    await standing(
      'A1',
      '2026-09-25',
      topics,
      by([
        ['T4', 90],
        ['T2', 1],
        ['T1', 3],
      ]),
    ),
    { papers: 4, most: 'T1', url: 'https://openalex.org/A1' },
  );
  assert.equal((await standing('A1', '2026-09-25', topics, by([['T4', 90]]))).papers, 0);
  assert.equal(await standing(null), null);
});
test('each person counts once, with their latest piece', () => {
  const l = [
    piece('a', 'David (Daoud) Matta', '2026-11-04'),
    piece('b', 'David Matta', '2026-12-13'),
    piece('c', 'Ann Lee'),
    piece('d', 'Old One', '2026-01-01'),
  ];
  const labels = Object.fromEntries(l.map((p) => [p.id, call('no')]));
  assert.deepEqual(
    counted(l, labels, today, { ...RULE, readers: ['claude'] }).map((i) => i.id),
    ['b', 'c'],
  );
  assert.equal(person({ author: 'Şevki Işıklı' }), person({ author: 'Sevki  Işıklı' }));
  assert.deepEqual(
    counted(l, { ...labels, b: call('none') }, today, { ...RULE, readers: ['claude'] }).map((i) => i.id),
    ['c', 'a'],
    'a latest piece with no view in it doesn’t push out the one before',
  );
});
test('names in other alphabets stay apart, and so do their counts', () => {
  const l = [piece('a', 'Р С Лукин'), piece('b', 'Анна Иванова'), piece('c', '山田 太郎')];
  const labels = Object.fromEntries(l.map((p) => [p.id, call('no')]));
  assert.equal(counted(l, labels, today, { ...RULE, readers: ['claude'] }).length, 3);
  assert.equal(person({ author: 'Bjørn Olé Dahl' }), 'bjørn dahl');
});
test('what one reader alone would say includes the pieces the other found nothing in', () => {
  const l = Array.from({ length: 13 }, (_, i) => piece('p' + i, `Ann Lee${String.fromCharCode(97 + i)}`));
  const labels = Object.fromEntries(l.map((p, i) => [p.id, i === 12 ? call('none', 'yes') : call('no', 'no')]));
  const raw = {
    ...load(),
    pieces: l,
    leftOut: [
      { date: '2026-12-20', why: 'Not about AI and consciousness.' },
      { date: '2026-12-20', why: 'The same piece is already here.' },
      { date: '2026-12-20', why: 'No working free link.' },
    ],
    rule: two,
    labels,
    hidden: [],
  };
  const o = results(raw, today).out;
  const as = (k) => o.whatIf.find((w) => w.label.includes(k)).parts.find((p) => p.key === 'experts').score;
  assert.deepEqual([as('first reader'), as('second reader')], [0, 100 / 13]);
  assert.deepEqual([o.experts.found, o.experts.offTopic, o.experts.repeats], [16, 1, 1]);
  const h = results({ ...raw, hidden: ['p12'] }, today).out;
  assert.equal(h.experts.both, 12);
  assert.equal(h.alone[1].yes, 0);
  assert.deepEqual(waitingFor(l, {}, 'claude', today, ['p0']).length, 12);
});
test('nothing counts until every reader has read it, and the share is the average of the two', () => {
  const l = Array.from({ length: 12 }, (_, i) => piece('p' + i, `Ann Lee${String.fromCharCode(97 + i)}`));
  const raw = { ...load(), pieces: l, leftOut: [], rule: two };
  const go = (labels) => results({ ...raw, labels }, today).out;
  const m = (o) => o.meters.find((x) => x.key === 'experts');
  const one = go(Object.fromEntries(l.map((p) => [p.id, call('yes')])));
  assert.equal(m(one).n, 0);
  assert.equal(one.waiting.n, 12);
  assert.deepEqual(one.used, ['people']);
  const both = go(Object.fromEntries(l.map((p, i) => [p.id, call(i < 6 ? 'yes' : 'no', i < 3 ? 'yes' : 'no')])));
  assert.deepEqual([m(both).yes, m(both).no, m(both).n, m(both).score], [4.5, 7.5, 12, 37.5]);
  assert.equal(both.level, 'split');
  assert.deepEqual([both.experts.both, both.experts.agreed], [12, 9]);
  const as = (k) => both.whatIf.find((w) => w.label.includes(k)).parts.at(-1).score;
  assert.deepEqual([as('first reader'), as('second reader')], [50, 25]);
  assert.equal(
    m(go(Object.fromEntries(l.map((p) => [p.id, call('yes', 'off')])))).n,
    0,
    'a piece one reader found no view in stays out',
  );
});
test('what the two readers say to each other is shown, and never moves the score', () => {
  const l = Array.from({ length: 12 }, (_, i) => piece('p' + i, `Ann Lee${String.fromCharCode(97 + i)}`));
  const raw = { ...load(), pieces: l, leftOut: [], rule: two, talk: {} };
  raw.labels = Object.fromEntries(l.map((p, i) => [p.id, call('no', i < 2 ? 'yes' : 'no')]));
  const quiet = results(raw, today).out;
  const say = {
    lines: [
      ['claude', 'One.'],
      ['astra', 'Two.'],
    ],
    end: { claude: 'no', astra: 'no' },
  };
  const loud = results({ ...raw, talk: { p0: say, p5: say } }, today).out;
  const t = loud.experts.talk;
  assert.equal(quiet.experts.talk, undefined);
  assert.equal(loud.level, quiet.level);
  assert.deepEqual(loud.meters, quiet.meters);
  assert.deepEqual(checkResults(loud), []);
  assert.deepEqual(
    t.list.map((x) => x.id),
    ['p0'],
    'only pieces they called differently',
  );
  assert.deepEqual(
    [t.split, t.before.yes, t.after.yes, t.after.n, t.list[0].first, t.list[0].end],
    [2, 1, 0.5, 12, ['no', 'yes'], ['no', 'no']],
  );
});
test('one bad line stops the whole lot', () => {
  const l = [piece('a', 'Ann Lee')];
  const put = (g, r = 'claude') => add(l, {}, r, g, { at: today, version: '0.5' });
  assert.deepEqual(put([{ id: 'a', side: 'no', why: 'Says so.' }], 'astra'), {
    a: { astra: { side: 'no', why: 'Says so.', at: today, version: '0.5' } },
  });
  assert.throws(() => put([{ id: 'zz', side: 'no', why: 'x' }]), /Nothing with the ID/);
  assert.throws(() => put([{ id: 'a', side: 'maybe', why: 'x' }]), /isn’t one of/);
  assert.throws(() => put([{ id: 'a', side: 'no' }]), /say why/);
  assert.throws(() => put([], 'bob'), /isn’t one of our readers/);
});
test('everything saved passes the rule it was saved under', () => {
  const { pieces, leftOut, labels, rule } = load();
  const ids = [...pieces, ...leftOut].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of pieces) {
    assert.match(p.date, /^20\d\d-\d\d-\d\d$/, p.id);
    assert.equal(new URL(p.url).protocol, 'https:');
    assert.ok(p.author && p.title && p.standing?.url && (p.standing.papers > 0 || p.standing.note), p.id);
    assert.ok(!('text' in p) && !('words' in p), 'we don’t keep other people’s words');
    assert.doesNotMatch(p.url, /^https:\/\/(?:www\.)?(?:x|twitter|reddit|bsky|facebook|tiktok)\./, p.id);
  }
  assert.ok(leftOut.every((p) => p.why));
  assert.equal(rule.rule.length, 6);
  for (const [id, l] of Object.entries(labels)) {
    assert.ok(ids.includes(id), id);
    for (const x of Object.values(l)) assert.ok(ANSWERS.includes(x.side) && x.why, id);
  }
});

test('a job in the field counts, but not at a place nobody else knows', () => {
  const at = (line, known = true) =>
    jobIn({
      authorships: [
        {
          author: { id: 'https://openalex.org/A1' },
          institutions: known ? [{ id: 'https://openalex.org/I1' }] : [],
          raw_affiliation_strings: [line],
        },
      ],
    });
  assert.deepEqual(at('Department of Philosophy, University of Leeds'), {
    note: 'Works at: Department of Philosophy, University of Leeds',
    url: 'https://openalex.org/A1',
  });
  assert.ok(at('Center for AI Safety'));
  assert.equal(at('School of Medicine, University of Leeds'), null);
  assert.equal(at('Department of Air Travel, Leeds'), null);
  assert.equal(at('My Own AI Lab', false), null);
  assert.equal(jobIn({}), null);
});
