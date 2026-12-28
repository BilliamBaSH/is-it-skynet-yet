import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as C from '../public/core.js';
import { fireStore, mine } from '../public/store.js';
import { crowd } from '../crowd.mjs';

test('challenge links survive the round trip, and junk is ignored', () => {
  for (let n = 0; n < 384; n++) {
    const a = C.decode('#vs-' + n.toString(36));
    assert.equal(C.encode(a), 'vs-' + n.toString(36));
  }
  for (const h of ['', '#top', '#vs-', '#vs-zz', '#vs-abc', '#vs-<b>', '#vs-&a=1']) assert.equal(C.decode(h), null);
  assert.deepEqual(C.decode('#vs-an&utm_source=x'), C.decode('#vs-an'));
});
test('the question under a result fits the lights somebody left on', () => {
  const q = (ai, ...lit) =>
    C.question({ ai, home: Object.fromEntries(C.HOME_KEYS.map((k) => [k, lit.includes(k)])) }).q;
  assert.match(q('unsure', 'you', 'dog'), /You left the AI’s light half on/);
  assert.match(q('no', 'you', 'baby'), /same light as a newborn/);
  assert.match(q('no', 'you', 'baby', 'dog'), /same light as a dog/);
  assert.match(q('unsure', 'dog'), /You turned your own light off/);
});
test('percentages wait until enough people have been here', () => {
  const me = { ai: 'no', home: { you: true } };
  const crowd = (n) => ({ n, yes: 1, you: n, baby: n, dog: n, cow: n, chicken: n, frog: n, bee: n });
  assert.equal(C.loneliest(me, null), null);
  assert.equal(C.loneliest(me, crowd(C.CROWD - 1)), null);
  assert.equal(C.loneliest(me, crowd(C.CROWD)).share, 0);
});
test('sharpness', () => {
  assert.equal(C.sharpness([1, 0, 1]), 100);
  assert.equal(C.sharpness([0.5, 0.5]), 0);
});
test('arguments: length, links and names', () => {
  assert.equal(C.argProblem('A bee can be hurt and a model can’t.'), '');
  assert.match(C.argProblem('short'), /few more/);
  assert.match(C.argProblem('x'.repeat(241)), /240/);
  for (const t of ['go to www.spam.example now', 'look at https://spam.example', 'ask @somebody about it'])
    assert.match(C.argProblem(t), /No links/);
});

// A stand-in for Firebase whose database answers only when we let it.
const slowBase = () => {
  const sent = [];
  let go;
  const gate = new Promise((r) => {
    go = r;
  });
  const fs = {
    increment: (n) => n,
    serverTimestamp: () => 0,
    doc: (_, ...p) => p.join('/'),
    writeBatch: () => {
      const w = {};
      return {
        set: (k, v) => {
          w[k] = v;
        },
        commit: async () => {
          sent.push(w);
          await gate;
        },
      };
    },
  };
  return { sent, go, conn: async () => ({ fs, db: {}, au: { currentUser: { uid: 'me' } } }) };
};
const home = Object.fromEntries(C.HOME_KEYS.map((k) => [k, false]));
test('a vote that gets no answer says so, waits on the device, and settles if the answer comes late', async () => {
  const b = slowBase();
  const s = fireStore(b.conn, async () => ({}), 30);
  await assert.rejects(s.vote({ ai: 'no', home }, 'e'), (e) => e.code === 'too-slow' && !e.full);
  assert.equal(mine().waiting, true);
  assert.equal((await s.tally('e')).n, 1);
  await assert.rejects(s.vote({ ai: 'yes', home }, 'e'), /too long/);
  assert.deepEqual(
    b.sent.map((w) => w['votes/me']).map((v) => [v.ai, v.saves]),
    [
      ['no', 1],
      ['yes', 1],
    ],
  );
  b.go();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([mine().ai, mine().waiting], ['yes', false]);
});
// A stand-in that keeps score the way the voting rules do: a save only goes in if it's the next one from that ID.
const strictBase = ({ slowSignIn = 5, trouble = [] } = {}) => {
  const votes = {};
  const count = {};
  const seen = { signIns: 0, commits: 0, atOnce: 0 };
  let now = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const au = { currentUser: null, authStateReady: async () => {} };
  const auth = {
    signInAnonymously: async () => {
      seen.signIns++;
      await wait(slowSignIn);
      au.currentUser = { uid: 'visitor' + seen.signIns };
      return { user: au.currentUser };
    },
  };
  const commit = async (w) => {
    seen.commits++;
    now++;
    seen.atOnce = Math.max(seen.atOnce, now);
    await wait(5);
    now--;
    const code = trouble.shift();
    if (code) throw Object.assign(new Error(code), { code });
    const [vote, tally] = Object.entries(w);
    const old = votes[vote[0]];
    if (vote[1].saves !== (old?.saves || 0) + 1) throw Object.assign(new Error('no'), { code: 'permission-denied' });
    votes[vote[0]] = vote[1];
    for (const [k, v] of Object.entries(tally[1])) if (typeof v === 'number') count[k] = (count[k] || 0) + v;
  };
  const fs = {
    increment: (n) => n,
    serverTimestamp: () => '',
    doc: (_, ...p) => p.join('/'),
    getDoc: async (id) => ({ data: () => votes[id] }),
    writeBatch: () => {
      const w = {};
      return {
        set: (k, v) => {
          w[k] = v;
        },
        commit: () => commit(w),
      };
    },
  };
  return { votes, count, seen, conn: async () => ({ auth, au, fs, db: {} }) };
};
// A device that's never been here, or that lost what it kept.
const newDevice = () => import(`../public/store.js?${Math.random()}`);
const nothing = async () => ({});
test('somebody who changes their mind before the first save is in still counts once, with the last answer', async () => {
  const { fireStore, mine } = await newDevice();
  const b = strictBase({ slowSignIn: 40 });
  const s = fireStore(b.conn, nothing);
  const one = s.vote({ ai: 'no', home }, 'e');
  const two = s.vote({ ai: 'yes', home }, 'e');
  await new Promise((r) => setTimeout(r, 20));
  await Promise.all([one, two, s.vote({ ai: 'yes', home: { ...home, dog: true }, trust: 'no' }, 'e')]);
  assert.deepEqual([b.seen.signIns, b.seen.atOnce, Object.keys(b.votes).length], [1, 1, 1]);
  assert.deepEqual([b.count.n, b.count.yes, b.count.no, b.count.dog, b.count.tno], [1, 1, 0, 1, 1]);
  assert.equal(mine().waiting, false);
});
test('a crowded counter gets another try, and a device that forgot what it sent asks first', async () => {
  const b = strictBase({ trouble: ['aborted'] });
  const s = (await newDevice()).fireStore(b.conn, nothing);
  await s.vote({ ai: 'no', home }, 'e');
  assert.deepEqual([b.seen.commits, b.count.n, b.count.no], [2, 1, 1]);
  const { fireStore, mine } = await newDevice();
  const t = fireStore(b.conn, nothing);
  await t.vote({ ai: 'yes', home }, 'e');
  assert.deepEqual([b.count.n, b.count.no, b.count.yes, mine().sent.saves, b.seen.signIns], [1, 0, 1, 2, 1]);
  b.seen.commits = 0;
  assert.deepEqual(await t.vote({ ai: 'yes', home }, 'e'), { flips: 1, over: false });
  assert.equal(b.seen.commits, 0, 'the same answer again costs nothing');
});
test('a refusal that won’t go away ends in an error and not a loop, and the answer stays on the device', async () => {
  const { fireStore, mine } = await newDevice();
  const b = strictBase({ trouble: Array(9).fill('permission-denied') });
  await assert.rejects(
    fireStore(b.conn, nothing).vote({ ai: 'no', home }, 'e'),
    (e) => e.code === 'permission-denied' && !e.full,
  );
  assert.equal(b.seen.commits, 3);
  assert.deepEqual([mine().ai, mine().waiting], ['no', true]);
  await assert.rejects(
    fireStore(strictBase({ trouble: ['resource-exhausted'] }).conn, nothing).vote({ ai: 'no', home }, 'e'),
    (e) => e.full,
  );
});
test('past the last save the page finds out, and the counter keeps the answer it has', async () => {
  const { fireStore, mine } = await newDevice();
  const b = strictBase();
  const s = fireStore(b.conn, nothing);
  for (let i = 1; i <= C.MOST_SAVES; i++)
    assert.equal((await s.vote({ ai: i % 2 ? 'no' : 'yes', home }, 'e')).over, false);
  assert.equal((await s.vote({ ai: 'no', home }, 'e')).over, true);
  assert.deepEqual([b.seen.commits, b.count.n, b.count.yes, b.count.no, mine().ai], [C.MOST_SAVES, 1, 1, 0, 'no']);
});
test('a browser that won’t let the page keep anything can still vote', async () => {
  const { fireStore, mine } = await newDevice();
  const b = strictBase();
  const s = fireStore(b.conn, nothing);
  globalThis.localStorage = {
    getItem: () => null,
    setItem() {
      throw new Error('full');
    },
  };
  try {
    await s.vote({ ai: 'no', home }, 'e');
    await s.vote({ ai: 'unsure', home }, 'e');
    assert.deepEqual([b.count.n, b.count.unsure, mine().ai, mine().waiting], [1, 1, 'unsure', false]);
  } finally {
    delete globalThis.localStorage;
  }
});
test('the counters all get read, however many there are', async () => {
  let asked;
  const reply = (o) => ({ ok: true, json: async () => o });
  const c = await crowd('p', 'e', async (_, q) => {
    const s = JSON.parse(q.body).structuredQuery;
    if (s.from[0].collectionId !== 'tallies') return reply([]);
    asked = s.where.fieldFilter.value.arrayValue.values;
    return reply(asked.map((v) => ({ document: { name: v.referenceValue, fields: { n: { integerValue: '2' } } } })));
  });
  assert.equal(asked.length, C.SHARDS);
  assert.equal(c.tally.n, 2 * C.SHARDS);
});
test('the voting rules use the same two numbers as the page', () => {
  const rules = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, new RegExp(`v\\.shard < ${C.SHARDS}\\b`));
  assert.match(rules, new RegExp(`data\\.saves <= ${C.MOST_SAVES}\\b`));
});
test('a second tap while the first one is still sending does nothing, and a failed one can be sent again', async () => {
  const box = { value: ' words ' };
  const sent = [];
  const e = { preventDefault() {} };
  let done;
  const go = C.oneSend(box, (t) => {
    sent.push(t);
    return new Promise((r) => {
      done = r;
    });
  });
  let first = go(e);
  await go(e);
  assert.deepEqual(sent, ['words']);
  done(false);
  await first;
  first = go(e);
  assert.equal(sent.length, 2, 'it failed, so they can try again');
  box.value = '';
  done(true);
  await first;
  await go(e);
  assert.equal(sent.length, 2, 'the box is empty because it went through');
  box.value = 'more';
  go(e);
  assert.equal(sent.at(-1), 'more');
});
