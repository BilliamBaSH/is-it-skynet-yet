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
  for (const h of ['', '#top', '#vs-', '#vs-zz', '#vs-abc', '#vs-<b>']) assert.equal(C.decode(h), null);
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
