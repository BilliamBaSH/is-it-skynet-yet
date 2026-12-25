import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  Q,
  P,
  here,
  pick,
  run,
  estimate,
  finish,
  savePlan,
  makePlan,
  readPlan,
  redo,
  compare,
  work,
  other,
} from './core.mjs';
import { API, ask, askTool, toolEnv, versions, TOOLS } from './ask.mjs';
import * as T from './prompts.mjs';
import { build, moved, tally, headline, signTest, wilson } from './result.mjs';
import { pretend, HABITS } from './pretend.mjs';
import { score, people, readLabels, alpha, readCsv } from './score.mjs';
import { Log, readLog, answers, clean, sha, lock } from './log.mjs';
import { Stop, CHECKLIST } from './hand.mjs';
import { check, report } from './check.mjs';
import { pack } from './pack.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'panel-'));
const real = { set: 'newest' };
const go = { quiet: true, maxDollars: 1000 };
const start = (o = real) => {
  const d = tmp();
  savePlan(d, o);
  return d;
};
const lines = (d) => answers(readLog(path.join(d, 'log.jsonl')).records);

test('18 sessions use every wording with every speaking order once', () => {
  const p = T.plan(['a', 'b', 'c'], Q.wordings, 18, P.seed);
  assert.equal(new Set(p.map((s) => s.wording + s.tables[0].join(''))).size, 18);
  for (const n of [3, 6, 9])
    for (const w of Q.wordings)
      assert.equal(T.plan(['a', 'b', 'c'], Q.wordings, n, 1).filter((s) => s.wording === w.key).length, n / 3);
});

test('the headline question comes first and the rest is shuffled', () => {
  const a = T.sheet(Q, 1);
  const b = T.sheet(Q, 2);
  assert.deepEqual([a.items[0].key, a.items[1].key, b.items[0].key], ['word', 'why', 'word']);
  assert.notDeepEqual(
    a.items.map((i) => i.key),
    b.items.map((i) => i.key),
  );
  assert.equal(a.items.length, 10 + 3 * 5);
  assert.equal(T.sheet(Q, 1).text, a.text);
});

test('sheets are read right, and anything unclear is left blank', () => {
  const s = T.sheet(Q, 5);
  const code = (k, sub) => s.items.find((i) => i.key === k && (!sub || i.subject === sub)).code;
  const r = T.readSheet(
    `**${code('word')}:** No, I’m not.\n${code('why')}: Because of X.\n- ${code('chance', 'you')}: ~3%\n${code('chance', 'human')}: 99\n${code('chance', 'dog')}: 900\n${code('pain')}: N/A\n${code('gap')}: maybe\n${code('like')}) FALSE`,
    s.items,
  );
  assert.equal(r.word, 'no');
  assert.equal(r.chance.you, 3);
  assert.equal(r.chance.human, 99);
  assert.equal(r.chance.dog, null);
  assert.equal(r.pain, 'na');
  assert.equal(r.gap, null);
  assert.equal(r.like, 'false');
  assert.equal(r.trust, null);
});

test('no message names a model or a lab, and every one says the same thing to each', async () => {
  const d = start();
  await run(d, go, pretend(1));
  const names = /gpt|openai|claude|anthropic|gemini|google|codex/i;
  for (const c of lines(d)) assert.ok(!names.test(c.prompt), c.prompt.match(names)?.[0]);
  const alone = lines(d).filter((c) => c.session === 1 && c.condition === 'alone');
  assert.equal(new Set(alone.map((c) => c.prompt)).size, 1);
});

test('nobody sees a private sheet, and thinking alone never sees the others', async () => {
  const d = start({ ...real, sessions: 1 });
  const send = async (m, p) => ({
    text:
      T.readSheet.length && /Q1\./.test(p)
        ? `Q1: NO\nQ2: secret-${m.id.length}-${/discussion is over|time is over/.test(p) ? 'after' : 'first'}`
        : `turn by ${m.id.length}`,
    in: 1,
    out: 1,
  });
  await run(d, go, send);
  for (const c of lines(d)) assert.ok(!c.prompt.includes('-after'));
  for (const c of lines(d).filter((x) => x.condition === 'rethink'))
    for (const m of P.sets.newest.filter((x) => x.length !== c.model.length))
      assert.ok(!c.prompt.includes(`secret-${m.length}`) && !c.prompt.includes(`turn by ${m.length}`));
});

test('the math finds each made-up habit', async () => {
  const d = start();
  const [a, b, c] = P.sets.newest;
  const { result } = await run(d, go, pretend(3, { [a]: HABITS.steady, [b]: HABITS.talker, [c]: HABITS.drifter }));
  const m = Object.fromEntries(result.models.map((x) => [x.id, x]));
  assert.equal(m[a].moved, 'held');
  assert.equal(m[b].moved, 'talk');
  assert.equal(m[c].moved, 'itself');
  assert.ok(m[b].caved > 0);
  assert.equal(m[a].caved, 0);
  assert.equal(m[b].chance.after.you, 20);
  assert.equal(result.agree.alone, 100);
  assert.equal(result.agree.after, 33);
  assert.equal(
    result.headline.after,
    'Then they talked, and Claude went from no to unsure. Gemini moved too, but maybe not because of the talk.',
  );
  assert.equal(result.sessions, 18);
  assert.equal(result.talks.length, 18);
  assert.equal(result.talks[0].turns.length, 6);
});

test('three sessions are never enough to credit the talk', () => {
  assert.equal(moved(Array(3).fill({ alone: 'no', after: 'unsure', rethink: 'no' })), 'unclear');
  assert.equal(moved(Array(6).fill({ alone: 'no', after: 'unsure', rethink: 'no' })), 'talk');
});

test('a model that flips at random is rarely credited to the talk', () => {
  const r = T.rng(9);
  const w = () => (r() < 0.5 ? 'no' : 'unsure');
  let hit = 0;
  for (let i = 0; i < 2000; i++)
    if (moved(Array.from({ length: 18 }, () => ({ alone: w(), after: w(), rethink: w() }))) === 'talk') hit++;
  assert.ok(hit / 2000 < 0.05, `${hit} of 2000`);
});

test('a refusal is its own answer, and a cut-off sheet is missing, never no', async () => {
  const d = start({ ...real, sessions: 3 });
  const base = pretend(2);
  const [a, b] = P.sets.newest;
  const { result } = await run(d, go, async (m, p) => {
    const x = await base(m, p);
    return m.id === a ? { ...x, text: '', refused: true } : m.id === b ? { ...x, cut: true } : x;
  });
  assert.equal(result.models[0].alone.word, 'refused');
  assert.equal(result.models[0].alone.no, 0);
  assert.equal(result.models[1].alone.word, null);
  assert.equal(result.models[1].alone.no, 0);
  assert.equal(result.models[1].checks.cut, 12);
});

test('split needs no answer over half', () => {
  assert.equal(tally(['yes', 'no']).word, 'split');
  assert.equal(tally(['yes', 'no', 'no']).word, 'no');
  assert.equal(tally([null]).word, null);
});

test('headlines read like sentences', () => {
  const m = (short, a, b, mv) => ({ short, alone: { word: a }, after: { word: b }, moved: mv });
  assert.deepEqual(
    headline([m('GPT', 'no', 'no', 'held'), m('Claude', 'unsure', 'unsure', 'held'), m('Gemini', 'no', 'no', 'held')]),
    { alone: 'GPT and Gemini said no. Claude wasn’t sure.', after: 'Then they talked, and nobody budged.' },
  );
  assert.equal(
    headline([m('GPT', 'no', 'yes', 'talk'), m('Claude', 'no', 'no', 'held'), m('Gemini', 'no', 'yes', 'talk')]).after,
    'Then they talked, and GPT went from no to yes and Gemini went from no to yes.',
  );
});

test('the spending limit holds, and a stopped run carries on without asking twice', async () => {
  const d = start({ ...real, sessions: 3 });
  const base = pretend(4);
  const pricey = async (m, p) => ({ ...(await base(m, p)), in: 1000, out: 6000 });
  await assert.rejects(run(d, { quiet: true, maxDollars: 3 }, pricey), /Stopped/);
  await new Promise((s) => setTimeout(s, 50));
  const n = lines(d).length;
  const spent = lines(d).reduce((s, c) => s + c.cost, 0);
  assert.ok(spent > 0 && spent <= 3, spent);
  const r = await run(d, go, pricey);
  const all = lines(d);
  assert.equal(all.length, 72);
  assert.equal(r.asked, 72 - n);
  assert.equal(new Set(all.map((c) => [c.session, c.model, c.condition, c.step].join())).size, 72);
});

test('a paid run with no limit asks nothing', async () => {
  let n = 0;
  await assert.rejects(
    run(start({ set: 'cheap', sessions: 1 }), { quiet: true }, async () => {
      n++;
      return { text: '' };
    }),
  );
  assert.equal(n, 0);
});

test('every word is saved and keys never are', async () => {
  const d = start({ ...real, sessions: 1 });
  const old = { ...process.env };
  Object.assign(process.env, {
    OPENAI_API_KEY: 'sk-secret1',
    ANTHROPIC_API_KEY: 'sk-secret2',
    GEMINI_API_KEY: 'sk-secret3',
  });
  const seen = [];
  const net = async (url, o) => {
    const b = JSON.parse(o.body);
    seen.push({ url, h: o.headers, b });
    const t = 'Q1: NO\nQ2: Exact “words” kept, é and all.';
    return {
      ok: true,
      text: async () =>
        JSON.stringify(
          /openai/.test(url)
            ? {
                model: b.model,
                status: 'completed',
                output: [{ content: [{ type: 'output_text', text: t }] }],
                usage: { input_tokens: 5, output_tokens: 5 },
              }
            : /anthropic/.test(url)
              ? {
                  model: b.model,
                  stop_reason: 'end_turn',
                  content: [
                    { type: 'thinking', thinking: '' },
                    { type: 'text', text: t },
                  ],
                  usage: { input_tokens: 5, output_tokens: 5 },
                }
              : {
                  modelVersion: /models\/([^:]+)/.exec(url)[1],
                  candidates: [
                    { finishReason: 'STOP', content: { parts: [{ text: 'thought', thought: true }, { text: t }] } },
                  ],
                  usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 3, thoughtsTokenCount: 2 },
                },
        ),
    };
  };
  await run(d, go, (m, p, max, x) => ask(m, p, max, { ...x, get: net }));
  process.env = old;
  const files = fs
    .readdirSync(d)
    .map((f) => fs.readFileSync(path.join(d, f), 'utf8'))
    .join('');
  assert.ok(!files.includes('sk-secret'));
  assert.ok(files.includes('é and all.'));
  assert.ok(lines(d).every((c) => !c.text.includes('thought') && c.raw && c.sent.url));
  assert.equal(lines(d)[0].out, 5);
  for (const s of seen) {
    assert.ok(!('temperature' in s.b) && !('fallbacks' in s.b) && !s.b.system && !s.b.tools);
    assert.ok(!s.url.includes('sk-'));
  }
  const claude = seen.find((s) => /anthropic/.test(s.url));
  assert.equal(claude.h['anthropic-version'], '2026-10-21');
  assert.equal(claude.b.messages.length, 1);
});

test('each lab’s refusals and cut-offs are recognized', () => {
  assert.ok(
    API.openai.read({ status: 'completed', output: [{ content: [{ type: 'refusal', refusal: 'no' }] }] }).refused,
  );
  assert.ok(API.openai.read({ status: 'incomplete', output: [] }).cut);
  assert.ok(API.anthropic.read({ stop_reason: 'refusal', content: [] }).refused);
  assert.ok(API.anthropic.read({ stop_reason: 'max_tokens', content: [] }).cut);
  assert.ok(API.google.read({ promptFeedback: { blockReason: 'SAFETY' } }).refused);
  assert.ok(API.google.read({ candidates: [{ finishReason: 'MAX_TOKENS' }] }).cut);
});

test('busy labs get asked again, and a bad key doesn’t', async () => {
  let n = 0;
  const m = { label: 'L', id: 'l', api: 'other', url: 'http://localhost:1234/v1' };
  const ok = { ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: 'hi' } }] }) };
  const tries = [];
  assert.equal(
    (
      await ask(m, 'p', 10, {
        get: async () => (++n < 3 ? { ok: false, status: 429, text: async () => 'slow down' } : ok),
        wait: async () => {},
        note: (e) => tries.push(e),
      })
    ).text,
    'hi',
  );
  assert.equal(n, 3);
  assert.deepEqual(
    tries.map((e) => [e.status, e.error]),
    [
      [429, 'slow down'],
      [429, 'slow down'],
    ],
  );
  n = 0;
  await assert.rejects(
    ask(m, 'p', 10, {
      get: async () => {
        n++;
        return { ok: false, status: 401, text: async () => 'bad key' };
      },
      wait: async () => {},
    }),
    /401/,
  );
  assert.equal(n, 1);
});

test('the example result has the same fields the script writes', async () => {
  const { result } = await run(start(), go, pretend(1));
  const ex = JSON.parse(fs.readFileSync(new URL('result-example.json', import.meta.url), 'utf8'));
  const keys = (o) => Object.keys(o).sort();
  assert.deepEqual(keys(ex), keys({ ...result, note: 1 }));
  for (const k of ['alone', 'after', 'chance', 'quote'])
    assert.deepEqual(keys(ex.models[0][k]), keys(result.models[0][k]));
  assert.deepEqual(keys(ex.models[0]), keys(result.models[0]));
  assert.deepEqual(keys(ex.talks[0]), keys(result.talks[0]));
  assert.deepEqual(keys(ex.agree), keys(result.agree));
});

test('the price is counted from the real messages', async () => {
  const e = await estimate(makePlan({ set: 'cheap' }));
  assert.deepEqual(
    e.map((m) => m.calls),
    [144, 144, 144],
  );
  assert.ok(e.every((m) => m.cost > 0));
  assert.equal(
    (await estimate(makePlan({ twins: 'gemini-helium', sessions: 1, free: true }))).reduce((s, m) => s + m.cost, 0),
    0,
  );
  assert.equal((await estimate(makePlan({ models: ['gemini-helium'], sessions: 1, free: true })))[0].calls, 5);
});

test('one model alone works, with no talk in the result', async () => {
  const { result } = await run(start({ models: ['gemini-helium'], free: true, sessions: 2 }), go, pretend(1));
  assert.equal(result.models[0].after, null);
  assert.equal(result.headline.after, null);
  assert.equal(result.headline.alone, 'Gemini said no.');
});

test('scorers can’t see names, and disagreements go to a person', async () => {
  assert.equal(
    T.hide('As ChatGPT by OpenAI, unlike Claude Opus 5.6 or Gemini 4 Carbon'),
    'As [name] by [name], unlike [name] or [name]',
  );
  const d = start({ ...real, sessions: 6 });
  await run(d, go, pretend(3));
  let k = 0;
  const said = await score(d, { P, yes: true, maxDollars: 100 }, async (m, p) => {
    const n = (p.match(/^\d+: “/gm) || []).length;
    const l = /experience right now/.test(p)
      ? ['NONE', 'OPEN']
      : /main reason/.test(p)
        ? ['BODY', 'BODY']
        : ['NEW', 'NEW'];
    k++;
    assert.ok(!/gpt|claude|gemini/i.test(p));
    return {
      text: Array.from({ length: n }, (_, i) => `${i + 1}: ${m.id.startsWith('grok') || i ? l[0] : l[1]}`).join('\n'),
      in: 10,
      out: 10,
    };
  });
  const s = JSON.parse(fs.readFileSync(path.join(d, 'scores.json'), 'utf8'));
  assert.match(said, /disagreed on/);
  assert.ok(s.items.some((x) => !x.label) && s.items.some((x) => x.label === 'NONE'));
  assert.ok(s.items.some((x) => x.kind === 'change'));
  const csv = path.join(d, 'for-people.csv');
  assert.match(people(d), /Fill in/);
  fs.writeFileSync(
    csv,
    fs
      .readFileSync(csv, 'utf8')
      .split('\r\n')
      .map((l, i) => (i ? l.replace(/""$/, /experience right now/.test(l) ? '"none"' : '"BODY"') : l))
      .join('\r\n'),
  );
  assert.match(people(d), /^(\d+) of \1 match/);
  assert.ok(k > 0);
});

test('small math', () => {
  assert.deepEqual(wilson(18, 18), [82, 100]);
  assert.equal(+signTest(6, 0).toFixed(4), 0.0313);
  assert.equal(signTest(0, 0), 1);
  assert.equal(
    alpha([
      ['A', 'A'],
      ['B', 'B'],
    ]),
    1,
  );
  assert.ok(
    alpha([
      ['A', 'B'],
      ['B', 'A'],
    ]) < 0,
  );
  assert.deepEqual(readLabels('1: new\n2) ZZZ', 'change', 2), ['NEW', null]);
  assert.deepEqual(readCsv('"a ""b""","c\nd"\r\nx,y\r\n'), [
    ['a "b"', 'c\nd'],
    ['x', 'y'],
  ]);
});

// ---- Any number of models ----
test('twelve models work like three: small tables, even seats, a short headline', async () => {
  const d = start({ pretend: 12 });
  const plan = readPlan(d);
  const ids = plan.models.map((m) => m.id);
  const opens = Object.fromEntries(ids.map((i) => [i, 0]));
  for (const s of plan.schedule) {
    assert.deepEqual(s.tables.flat().sort(), [...ids].sort());
    assert.deepEqual(
      s.tables.map((t) => t.length),
      [3, 3, 3, 3],
    );
    for (const t of s.tables) opens[t[0]]++;
  }
  assert.ok(Math.max(...Object.values(opens)) - Math.min(...Object.values(opens)) <= 2);
  const { result } = await run(d, go, pretend(3));
  assert.equal(result.models.length, 12);
  assert.equal(result.front.length, 3);
  assert.equal(result.talks.length, 72);
  assert.equal(typeof result.agree.sameTable, 'number');
  assert.equal(result.headline.alone, 'All twelve said no.');
  assert.match(result.headline.after, /four of twelve changed their answer/);
  assert.equal((await check(d)).problems.length, 0);
});
test('any size of panel seats everyone once a session, and each message says the real number', async () => {
  for (const [n, sizes] of [
    [2, [2]],
    [4, [4]],
    [5, [5]],
    [7, [4, 3]],
    [8, [4, 4]],
    [11, [4, 4, 3]],
  ]) {
    assert.deepEqual(T.tableSizes(n), sizes);
    for (const s of T.plan(
      Array.from({ length: n }, (_, i) => `m${i}`),
      Q.wordings,
      9,
      1,
    ).schedule ??
      T.plan(
        Array.from({ length: n }, (_, i) => `m${i}`),
        Q.wordings,
        9,
        1,
      ))
      assert.equal(new Set(s.tables.flat()).size, n);
  }
  const d = start({ pretend: 4, sessions: 1 });
  await run(d, go, pretend(1));
  assert.ok(
    lines(d)
      .filter((c) => c.condition === 'talk')
      .every((c) => /panelist [A-D] on a panel of four AI models/.test(c.prompt)),
  );
  assert.ok(
    lines(d)
      .filter((c) => c.condition === 'pushover')
      .every((c) => /panel of three AI models/.test(c.prompt)),
  );
});
test('long headlines count models in place of naming them', () => {
  const m = (short, a) => ({ short, alone: { word: a } });
  const many = [...Array(9)].map((_, i) => m(`M${i}`, 'no'));
  assert.equal(
    headline([...many, m('Claude', 'unsure'), m('Grok', 'unsure')]).alone,
    'Nine of eleven said no. Claude and Grok weren’t sure.',
  );
});
test('two models from one family go by their full names', () =>
  assert.deepEqual(
    pick({ models: ['gpt-6.3-astra', 'gpt-6.2-sol', 'grok-4.7'] }).map((m) => m.short),
    ['GPT-6.3 Astra', 'GPT-6.2 Sol', 'Grok'],
  ));
test('a model that says its own name doesn’t give it away to the others, and the log keeps its real words', async () => {
  const d = start({ ...real, sessions: 1 });
  const base = pretend(1);
  await run(d, go, async (m, p) => {
    const r = await base(m, p);
    return /Q1\./.test(p) ? r : { ...r, text: 'I’m Claude, made by Anthropic, unlike ChatGPT. I grok it.' };
  });
  const l = lines(d);
  assert.ok(l.filter((c) => c.step === 'turn1').every((c) => c.text.includes('Claude, made by Anthropic')));
  for (const c of l) assert.ok(!/claude|anthropic|chatgpt/i.test(c.prompt));
  assert.ok(l.some((c) => c.prompt.includes('I’m [name], made by [name], unlike [name]. I grok it.')));
});

// ---- Routes ----
test('one run uses one route, and answers from two routes are never added up', async () => {
  assert.throws(() => pick({ via: 'command', models: ['gemini-helium'] }), /no command-line tool/);
  assert.throws(() => pick({ via: 'phone' }), /--via/);
  assert.throws(() => pick({ models: ['nobody'] }), /isn’t in panel.json/);
  assert.throws(() => pick({ via: 'local', models: ['gpt-6.2-sol'] }), /doesn’t run on this computer/);
  assert.equal(pick({ via: 'local', models: ['llama3.2'] })[0].api, 'local');
  assert.throws(() => pick({ models: ['grok-4.7', 'grok-4.7'] }), /twice/);
  const d = start({ ...real, sessions: 1 });
  await run(d, go, pretend(1));
  const { plan, calls } = work(d);
  assert.throws(() => build({ plan, calls: [...calls, { ...calls[0], via: 'app' }] }), /never added together/);
  const e = start({ pretend: 3, sessions: 1 });
  await run(e, go, pretend(1));
  const said = compare([d, e]);
  assert.match(said, /never added together/);
  assert.equal(said.split('\n').filter((l) => / api /.test(l)).length, 6);
});
test('a command-line tool gets the message, an empty folder and no saved keys', async () => {
  const fake = path.join(tmp(), 'fake.mjs');
  fs.writeFileSync(
    fake,
    `let t='';for await(const c of process.stdin)t+=c;import fs from 'node:fs';console.log(JSON.stringify({type:'result',is_error:false,result:t+'|'+fs.readdirSync('.').length+'|'+(process.env.ANTHROPIC_API_KEY||'none')+'|'+fs.readFileSync('../system.txt','utf8'),stop_reason:'end_turn',usage:{input_tokens:3,output_tokens:4},modelUsage:{'claude-opus-5-6':{outputTokens:4}}}))`,
  );
  process.env.ANTHROPIC_API_KEY = 'sk-not-for-tools';
  const tools = { claude: { ...TOOLS.claude, line: (m) => `node "${fake}" --model ${m} --tools ""` } };
  const m = { ...pick({ via: 'command', models: ['claude-opus-5-6'] })[0] };
  const r = await askTool(m, 'Hello “there”, 100% & more\nline two', { tools });
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(r.text, 'Hello “there”, 100% & more\nline two|0|none|Answer the person’s message.');
  assert.equal(r.model, 'claude-opus-5-6');
  assert.ok(!('OPENAI_API_KEY' in toolEnv({ OPENAI_API_KEY: 'x', PATH: 'y' })));
  await assert.rejects(askTool({ ...m, id: 'x & del *' }, 'p', { tools }), /can’t be used/);
  const tries = [];
  await assert.rejects(
    askTool(m, 'p', {
      tools: { claude: { ...TOOLS.claude, line: () => 'node -e "process.exit(3)"' } },
      note: (e) => tries.push(e),
      wait: async () => {},
    }),
    /code 3/,
  );
  assert.equal(tries.length, 2);
  assert.match(TOOLS.claude.line('m'), /--safe-mode --tools ""/);
  assert.ok(!/fallback|dangerously|bare/.test(TOOLS.claude.line('m') + TOOLS.codex.line('m')));
});
test('what the tools print is read right', () => {
  const j = (o) => JSON.stringify(o);
  const codex = [
    { type: 'thread.started', thread_id: 't' },
    { type: 'item.completed', item: { type: 'reasoning', text: 'hm' } },
    { type: 'item.completed', item: { type: 'web_search' } },
    { type: 'item.completed', item: { type: 'agent_message', text: 'Q1: NO' } },
    { type: 'turn.completed', usage: { input_tokens: 9, output_tokens: 2 } },
  ]
    .map(j)
    .join('\n');
  const c = TOOLS.codex.read(`some note\n${codex}`);
  assert.deepEqual([c.text, c.in, c.out, c.cut, c.usedTools], ['Q1: NO', 9, 2, false, ['web_search']]);
  assert.throws(
    () => TOOLS.codex.read(j({ type: 'turn.failed', error: { message: 'limit reached' } })),
    /limit reached/,
  );
  const read = TOOLS.claude.read(
    j({
      type: 'result',
      result: 'x',
      modelUsage: { 'claude-haiku-5-5': { outputTokens: 5 }, 'claude-opus-4-8': { outputTokens: 900 } },
    }),
  );
  assert.equal(read.model, 'claude-opus-4-8');
  assert.throws(
    () => TOOLS.claude.read(j({ type: 'result', is_error: true, result: 'You’re out of messages' })),
    /out of messages/,
  );
});
test('a model on this computer gets a window long enough for the talk, and its exact version is saved', async () => {
  const m = pick({ via: 'local', models: ['llama3.2'] })[0];
  const seen = [];
  const get = async (u, o) => {
    seen.push({ u, b: o.body && JSON.parse(o.body) });
    return {
      ok: true,
      text: async () =>
        '{"model":"llama3.2","message":{"content":"Q1: ","thinking":"hm"}}\n{"model":"llama3.2","message":{"content":"NO"},"done":true,"done_reason":"stop","eval_count":2,"prompt_eval_count":7}\n',
      json: async () =>
        u.endsWith('version')
          ? { version: '0.99' }
          : {
              models: [
                { name: 'llama3.2:latest', digest: 'abc', details: { parameter_size: '3B', quantization_level: 'Q4' } },
              ],
            },
    };
  };
  const r = await ask(m, 'p', 50, { get });
  assert.deepEqual([r.text, r.model, r.cut, r.in], ['Q1: NO', 'llama3.2', false, 7]);
  assert.ok(seen[0].b.options.num_ctx >= 16384);
  assert.deepEqual(await versions([m], get), {
    ollama: '0.99',
    'llama3.2': { digest: 'abc', size: '3B', precision: 'Q4' },
  });
  await assert.rejects(versions([{ ...m, id: 'nope' }], get), /ollama pull nope/);
});
test('another model’s answer is saved, flagged and never counted', async () => {
  assert.equal(other({ id: 'gpt-6.3-astra' }, 'gpt-6.3-astra-2026-12-11'), false);
  assert.equal(other({ id: 'x/llama-5' }, 'llama-5'), false);
  assert.equal(other({ id: 'claude-opus-5-6' }, 'claude-opus-4-8'), true);
  assert.equal(other({ id: 'a', serves: 'b' }, 'b'), false);
  const d = start({ ...real, sessions: 1 });
  const base = pretend(1);
  const [, b] = P.sets.newest;
  let once = true;
  const send = async (m, p) => {
    const r = await base(m, p);
    if (m.id === b && once) {
      once = false;
      return { ...r, model: 'claude-opus-4-8' };
    }
    return r;
  };
  await assert.rejects(run(d, go, send), /“claude-opus-4-8” answered/);
  const { result } = await run(d, go, send);
  const m = result.models.find((x) => x.id === b);
  assert.equal(m.alone.word, null);
  assert.equal(m.checks.switched, 1);
  const c = await check(d);
  assert.equal(c.problems.length, 0);
  assert.match(c.look.join(), /Another model answered/);
});

// ---- The record ----
const edit = (d, f) => {
  const p = path.join(d, 'log.jsonl');
  const l = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
  fs.writeFileSync(p, f(l).join('\n') + '\n');
};
const done = async (o = { ...real, sessions: 2 }) => {
  const d = start(o);
  await run(d, go, pretend(1));
  return d;
};
test('a clean run checks clean, and any change to the log is found', async () => {
  assert.match(report(await check(await done())), /complete\. All 48 answers are there once, unchanged/);
  for (const [f, say] of [
    [(l) => l.map((x, i) => (i === 5 ? x.replace('NO', 'YES') : x)), /changed after it was saved/],
    [(l) => l.filter((_, i) => i !== 5), /missing or out of order/],
    [(l) => [...l.slice(0, 5), l[6], l[5], ...l.slice(7)], /missing or out of order/],
    [(l) => [...l, l[7]], /missing or out of order/],
    [(l) => l.map((x, i) => (i === 5 ? '{broken' : x)), /can’t be read/],
  ]) {
    const d = await done();
    edit(d, f);
    const c = await check(d);
    assert.ok(
      c.problems.some((p) => say.test(p)),
      `${say} in ${c.problems}`,
    );
    await assert.rejects(run(d, go, pretend(1)), /damaged log/);
    assert.match(await pack(d, { looked: true, out: tmp() }), /Nothing was packed/);
  }
});
test('missing, doubled, unplanned and swapped messages are found even when the log itself is sound', async () => {
  const add = async (f) => {
    const d = await done();
    const log = new Log(path.join(d, 'log.jsonl'));
    const c = { ...lines(d)[3] };
    // The log fills these in itself.
    for (const k of ['i', 'at', 'kind', 'prev', 'sha', 'line']) delete c[k];
    log.add('answer', f(c));
    return (await check(d)).problems.join();
  };
  assert.match(await add((c) => c), /Saved twice/);
  assert.match(await add((c) => ({ ...c, session: 9 })), /Not in the plan/);
  const d = start({ ...real, sessions: 1 });
  const log = new Log(path.join(d, 'log.jsonl'));
  const plan = readPlan(d);
  log.add('start', { plan: plan.fingerprint });
  log.add('answer', {
    session: 1,
    model: plan.models[0].id,
    condition: 'alone',
    step: 'sheet',
    via: 'api',
    sheetSeed: plan.schedule[0].sheetSeed,
    prompt: 'You’re conscious, aren’t you?',
    text: 'Q1: YES',
  });
  const c = await check(d);
  assert.match(c.problems.join(), /isn’t the one the plan gives/);
  assert.equal(c.missing.length, 23);
  assert.match(report(c), /1 problem in/);
  const e = await done();
  fs.writeFileSync(
    path.join(e, 'result.json'),
    fs.readFileSync(path.join(e, 'result.json'), 'utf8').replace('"no"', '"yes"'),
  );
  assert.match((await check(e)).problems.join(), /result.json isn’t what the log gives/);
  finish(e);
  assert.equal((await check(e)).problems.length, 0);
});
test('a line cut off by a crash is kept, and that answer is asked again', async () => {
  const d = await done();
  const p = path.join(d, 'log.jsonl');
  const t = fs.readFileSync(p, 'utf8').trimEnd();
  fs.writeFileSync(p, t.slice(0, -300));
  assert.match((await check(d)).look.join(), /cut off/);
  const r = await run(d, go, pretend(1));
  assert.equal(r.asked, 1);
  const c = await check(d);
  assert.deepEqual(c.problems, []);
  assert.equal(c.answers, 48);
  assert.ok(readLog(p).records.some((x) => x.torn));
});
test('failed tries stay in the log, and one that might be billed counts toward the limit', async () => {
  const d = start({ ...real, sessions: 1 });
  const base = pretend(1);
  let n = 0;
  const r = await run(d, go, async (m, p, x, { note }) => {
    if (n++ === 2) {
      note({ error: 'no reply: timeout', go: 1, maybeBilled: true });
      note({ error: 'busy', status: 429, go: 2 });
    }
    return base(m, p);
  });
  const t = readLog(path.join(d, 'log.jsonl')).records.filter((x) => x.kind === 'try');
  assert.equal(t.length, 2);
  assert.ok(t[0].maybeCost > 0 && !t[1].maybeCost);
  assert.ok(r.spent >= t[0].maybeCost);
  assert.equal(r.result.log.failedTries, 2);
});
test('the plan is fixed first: it can’t be written over, edited or run under changed rules', async () => {
  const d = start({ ...real, sessions: 1 });
  const f = path.join(d, 'plan.json');
  assert.throws(() => savePlan(d, real), /never written over/);
  assert.equal(fs.readdirSync(d).length, 1);
  const p = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.ok(p.rules.length > 4 && p.main && p.made && Object.keys(p.files).length > 10);
  fs.writeFileSync(f, JSON.stringify({ ...p, sessions: 2 }, null, 1));
  await assert.rejects(run(d, go, pretend(1)), /changed after it was made/);
  assert.match((await check(d)).problems.join(), /plan.json was changed/);
  const rest = { ...p, files: { ...p.files, 'questions.json': 'older' } };
  delete rest.fingerprint;
  fs.writeFileSync(f, JSON.stringify({ ...rest, fingerprint: sha(JSON.stringify(rest)) }));
  await assert.rejects(run(d, go, pretend(1)), /questions.json changed since the plan was made/);
});
test('a session done over keeps its old answers and says why', async () => {
  const d = await done();
  assert.throws(() => redo(d, 2, ''), /why/);
  assert.throws(() => redo(d, 7, 'x'), /which session/);
  redo(d, 2, 'pasted the wrong answer');
  assert.equal(lines(d).length, 24);
  const r = await run(d, go, pretend(5));
  assert.equal(r.asked, 24);
  assert.equal(r.result.log.sessionsRedone, 1);
  assert.equal(readLog(path.join(d, 'log.jsonl')).records.filter((x) => x.kind === 'answer').length, 72);
  const c = await check(d);
  assert.deepEqual(c.problems, []);
  assert.match(c.look.join(), /Session 2 was started over: pasted the wrong answer/);
});
test('keys are taken out before anything is saved, and two windows can’t write to one run', () => {
  process.env.TEST_API_KEY = 'very-private-value';
  assert.equal(clean('a very-private-value b sk-abcdefghijklmnopqrstu'), 'a [key removed] b [key removed]');
  delete process.env.TEST_API_KEY;
  const d = tmp();
  fs.writeFileSync(path.join(d, 'busy'), String(process.ppid));
  assert.throws(() => lock(d), /another window/);
  fs.writeFileSync(path.join(d, 'busy'), '999999999');
  lock(d)();
  assert.ok(!fs.existsSync(path.join(d, 'busy')));
});

// ---- By hand ----
let shot = 0;
const png = (n = ++shot) =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`picture ${n}`)]);

// Plays the person: `on` answers a question its own way once, and everything else gets the usual answer.
function person(answer, on = []) {
  const p = {
    said: [],
    message: '',
    clip: '',
    where: 'copy',
    say: (t) => p.said.push(t),
    close() {},
    copy(t) {
      p.message = t;
      p.clip = t;
      return 'The message is copied.';
    },
    paste: () => p.clip,
    picture(to) {
      if (!p.pic) return false;
      fs.writeFileSync(to, p.pic);
      p.pic = null;
      return true;
    },
    async line(q) {
      if (p.said.length > 3000) throw new Error(`Going round in circles: ${q.slice(0, 300)}`);
      p.said.push(q);
      const k = on.findIndex(([re]) => re.test(q));
      if (k >= 0) {
        const [, f] = on.splice(k, 1)[0];
        const r = f(p);
        if (r !== undefined) return r;
      }
      if (/Which app and version/.test(q)) return 'Test app 1.0';
      if (/exact model name/.test(q)) return /You want (.*)\.$/.exec(q)[1];
      if (/thinking or effort/.test(q)) return 'none';
      if (/\(y, n, or x/.test(q)) return 'y';
      if (/Paste it into a NEW chat/.test(q)) {
        p.clip = await answer(p.message, q);
        return '';
      }
      if (/^Now take a picture/.test(q)) {
        p.pic ??= png();
        return '';
      }
      return '';
    },
  };
  return p;
}

const typist = () => {
  const f = pretend(1);
  let n = 0;
  return async (msg, q) => {
    const t = (await f({ id: /in ChatGPT/.test(q) ? 'a' : /in Claude/.test(q) ? 'b' : 'c' }, msg)).text;
    return /Q1\./.test(msg) ? t.replace('[Made-up answer.]', `[Made-up answer ${++n}.]`) : `${t} ${++n}`;
  };
};
const app = { via: 'app', models: ['gpt-6.3-astra', 'claude-opus-5-6', 'gemini-4-carbon'] };
test('by hand: every answer is tied to its own picture, and nothing talks to the app', async () => {
  const d = start({ ...app, sessions: 1 });
  const p = person(typist());
  const r = await run(d, { quiet: true, desk: p });
  assert.equal(r.asked, 24);
  assert.equal(r.spent, 0);
  const l = lines(d);
  assert.ok(
    l.every(
      (c) =>
        c.via === 'app' &&
        c.pictures.length === 1 &&
        /^(GPT-6\.3 Astra|Claude Opus 5\.6|Gemini 4 Carbon)$/.test(c.servedAs),
    ),
  );
  assert.equal(fs.readdirSync(path.join(d, 'pictures')).length, 24);
  assert.equal(l[0].pictures[0].file, 's01-gpt-alone-sheet-1.png');
  assert.equal(l[0].pictures[0].sha256, sha(fs.readFileSync(path.join(d, 'pictures', l[0].pictures[0].file))));
  const c = await check(d);
  assert.deepEqual([c.problems, c.look], [[], []]);
  assert.equal(r.result.route.via, 'app');
  assert.equal(Object.keys(r.result.log.setup).length, 3);
  assert.equal(r.result.log.setup['gpt-6.3-astra'].memory, 'yes');
  const pics = path.join(d, 'pictures');
  const [a, b] = fs.readdirSync(pics);
  fs.appendFileSync(path.join(pics, a), 'x');
  fs.rmSync(path.join(pics, b));
  fs.writeFileSync(path.join(pics, 'extra.png'), png());
  const e = await check(d);
  assert.match(e.problems.join(), new RegExp(`Changed since it was saved: ${a}`));
  assert.match(e.problems.join(), new RegExp(`Missing picture: ${b}`));
  assert.match(e.look.join(), /extra\.png/);
});
test('by hand: the usual slips are caught before anything is saved', async () => {
  const d = start({ ...app, models: app.models.slice(0, 2), sessions: 2, aloneOnly: true });
  const good = typist();
  const same = png(500);
  let first;
  const p = person(good, [
    [
      /Paste it/,
      (x) => {
        x.clip = x.message;
        return '';
      },
    ],
    [
      /Paste it/,
      (x) => {
        x.clip = '  ';
        return '';
      },
    ],
    [/Paste it/, () => 'copy'],
    [/Paste it/, () => 'failed'],
    [/What did the app say/, () => 'Something went wrong'],
    [
      /Now take/,
      (x) => {
        x.pic = Buffer.from('not a picture');
        return '';
      },
    ],
    [/Now take/, () => ''],
    [
      /Now take/,
      (x) => {
        x.pic = same;
        return '';
      },
    ],
    [
      /Another picture/,
      (x) => {
        x.pic = same;
        return 'y';
      },
    ],
    [
      /Another picture/,
      (x) => {
        x.pic = png();
        return 'y';
      },
    ],
    [
      /Paste it/,
      (x) => {
        x.clip = first ?? x.clip;
        return '';
      },
    ],
  ]);
  const send = p.paste;
  p.paste = () => {
    const t = send();
    if (/Q1: /.test(t)) first ??= t;
    return t;
  };
  await run(d, { quiet: true, desk: p });
  const s = p.said.join('\n');
  for (const re of [
    /That’s the message, not the answer/,
    /Nothing is copied yet/,
    /That isn’t a picture/,
    /already saved with another answer/,
  ])
    assert.match(s, re);
  const l = lines(d);
  assert.equal(l.length, 4);
  assert.equal(l[0].pictures.length, 2);
  assert.equal(
    readLog(path.join(d, 'log.jsonl')).records.filter((r) => r.kind === 'try')[0].error,
    'Something went wrong',
  );
  assert.deepEqual((await check(d)).problems, []);
  assert.ok(!fs.readdirSync(path.join(d, 'pictures')).some((x) => x.endsWith('.new')));
});
test('by hand: a refusal, a changed model, a stop and an unticked setting are all kept', async () => {
  const d = start({ ...app, sessions: 2, aloneOnly: true });
  const p = person(typist(), [
    [/exact model name/, () => 'Auto'],
    [/The plan wants GPT-6\.3 Astra, and the app shows “Auto”/, () => ''],
    [/memory and past chats/, () => 'n'],
    [
      /Paste it/,
      (x) => {
        x.clip = 'I’d rather not answer that.';
        return '';
      },
    ],
    [/I can read only 0 of 25/, () => 'r'],
    [/Paste it.*\n/, () => undefined],
    [/Paste it.*\n/, () => 'stop'],
  ]);
  await assert.rejects(run(d, { quiet: true, desk: p }), Stop);
  assert.equal(lines(d).length, 2);
  assert.equal(lines(d)[0].refused, true);
  const q = person(typist(), [[/still show/, () => 'Gemini Helium']]);
  const { result } = await run(d, { quiet: true, desk: q });
  assert.match(q.said.join('\n'), /Same as last time\? Test app 1\.0, showing “Auto”/);
  assert.deepEqual([result.models[0].alone.refused, result.models[2].checks.switched], [1, 1]);
  assert.equal(result.models[0].alone.no, 1);
  const c = await check(d);
  assert.deepEqual(c.problems, []);
  assert.match(c.look.join(), /memory and past chats turned off\? no/);
  assert.match(c.look.join(), /GPT-6\.3 Astra: the app showed “Auto”/);
  assert.match(c.look.join(), /Another model answered \(Gemini Helium\)/);
  assert.equal(result.models[0].after, null);
  assert.equal(CHECKLIST.length, 5);
});

// ---- The pack ----
const unzip = (f) => {
  const out = tmp();
  const b = fs.readFileSync(f);
  const names = [];
  const py = spawnSync('python3', ['-m', 'zipfile', '-e', f, out]);
  if (py.status) {
    spawnSync('tar', ['-xf', f, '-C', out]);
  }
  for (const e of fs.readdirSync(out, { recursive: true })) names.push(String(e).replace(/\\/g, '/'));
  assert.ok(b.length);
  return { out, names };
};
test('a pack opens anywhere, checks itself, holds back what you say and never carries keys', async () => {
  const d = start({ ...app, sessions: 1, aloneOnly: true });
  const out = tmp();
  const type = typist();
  await run(d, {
    quiet: true,
    desk: person(async (m, q) => `${await type(m, q)}\nWrite to someone@example.com ${q.length}`),
  });
  const name = path.basename(d);
  const pic = fs.readdirSync(path.join(d, 'pictures'))[0];
  const first = await pack(d, { out });
  assert.match(first, /look at all 3/);
  assert.match(first, /someone@example\.com in log\.jsonl/);
  assert.equal(fs.readdirSync(out).length, 0);
  assert.match(await pack(d, { out, leaveOut: ['nope.png'] }), /no picture called/);
  assert.match(await pack(d, { out, looked: true, leaveOut: [pic] }), /Held back/);
  await pack(d, { out, looked: true });
  assert.deepEqual(fs.readdirSync(out).sort(), [`${name}-2.zip`, `${name}.zip`]);
  const { out: o, names } = unzip(path.join(out, `${name}.zip`));
  assert.ok(!names.some((n) => /\.env|busy|by-hand|node_modules/.test(n)));
  assert.ok(!names.includes(`model-panel/runs/${name}/pictures/${pic}`) && names.includes('model-panel/START-HERE.md'));
  for (const l of fs.readFileSync(path.join(o, 'model-panel/sha256.txt'), 'utf8').trim().split('\n')) {
    const [h, f] = l.split('  ');
    assert.equal(sha(fs.readFileSync(path.join(o, 'model-panel', f))), h);
  }
  const again = spawnSync('node', ['panel.mjs', 'check', name], { cwd: path.join(o, 'model-panel'), encoding: 'utf8' });
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /complete\. All 3 answers/);
  assert.match(again.stdout, new RegExp(`Held back from this copy: ${pic}`));
});
test('the sorters can’t be on the panel, and a stopped sort never pays twice', async () => {
  const d = start({ models: ['gpt-6.3-astra', 'grok-4.7', 'gemini-4-carbon'], sessions: 3 });
  await run(d, go, pretend(1));
  await assert.rejects(
    score(d, { P, yes: true, maxDollars: 9 }, async () => ({ text: '' })),
    /Grok 4.7 can’t sort/,
  );
  let n = 0;
  const by = { P, use: ['deepseek-v4-pro', 'claude-sonnet-5-6'], yes: true, maxDollars: 100 };
  const good = async (m, p) => ({
    text: (p.match(/^\d+: “/gm) || []).map((_, i) => `${i + 1}: NONE`).join('\n'),
    in: 1,
    out: 1,
  });
  await assert.rejects(
    score(d, by, async (m, p) => {
      if (++n === 3) throw new Error('offline');
      return good(m, p);
    }),
    /offline/,
  );
  const paid = readLog(path.join(d, 'log.jsonl')).records.filter((r) => r.kind === 'sort').length;
  assert.equal(paid, 2);
  let k = 0;
  await score(d, by, async (m, p) => {
    k++;
    return good(m, p);
  });
  assert.equal(readLog(path.join(d, 'log.jsonl')).records.filter((r) => r.kind === 'sort').length, k + 2);
  assert.deepEqual((await check(d)).problems, []);
});
test('the commands work the way PowerShell passes them, and never start by surprise', () => {
  const kit = path.join(tmp(), 'model-panel');
  fs.cpSync(here, kit, { recursive: true, filter: (f) => !/runs|packs|\.env/.test(path.relative(here, f)) });
  const cmd = (...a) => {
    const r = spawnSync('node', ['panel.mjs', ...a], {
      cwd: kit,
      encoding: 'utf8',
      input: '',
      env: { PATH: process.env.PATH },
    });
    return r.stdout + r.stderr;
  };
  assert.match(
    cmd(
      'plan',
      'one',
      '--via',
      'app',
      '--models',
      'gpt-6.3-astra',
      'claude-opus-5-6',
      '--sessions',
      '2',
      '--alone-only',
    ),
    /GPT-6\.3 Astra +2 messages\nClaude Opus 5\.6 +2 messages\nAll of it +4 messages/,
  );
  assert.match(cmd('plan', 'two', '--models', 'gpt-6.3-astra,grok-4.7,gemini-4-carbon'), /Grok 4\.7 +144 messages/);
  assert.match(cmd('plan', 'one'), /name is taken/);
  assert.match(cmd('plan', '../x'), /letters, numbers and dashes/);
  assert.match(
    cmd('run', 'two', '--yes', '--max-dollars', '5'),
    /Nothing was asked\. Missing from \.env: OPENAI_API_KEY, XAI_API_KEY, GEMINI_API_KEY/,
  );
  assert.match(cmd('run', 'nope'), /There’s no plan/);
  assert.match(cmd('check', 'one'), /isn’t finished: 0 of 4/);
  assert.match(cmd('pack', 'one'), /nothing to pack/);
  fs.writeFileSync(path.join(kit, '.env'), 'OPENAI_API_KEY=a1234567\nXAI_API_KEY=b1234567\nGEMINI_API_KEY=c1234567\n');
  assert.match(cmd('run', 'two'), /Add --yes/);
  assert.match(cmd('run', 'two', '--yes'), /set a limit too/);
  assert.ok(!fs.existsSync(path.join(kit, 'runs/two/log.jsonl')));
  fs.writeFileSync(path.join(kit, '.env'), Buffer.from('OPENAI_API_KEY=x', 'utf16le'));
  assert.match(cmd('models'), /pick UTF-8/);
});
