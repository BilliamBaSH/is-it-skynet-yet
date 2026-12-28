// Runs the site's own Firestore code against the emulator, as several visitors and one moderator.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { initializeApp } from 'firebase/app';
import * as lite from 'firebase/firestore/lite';
import { fireStore } from '../public/store.js';
import { SHARDS, MOST_SAVES } from '../public/core.js';

const env = await initializeTestEnvironment({
  projectId: 'demo-site',
  firestore: {
    rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
    host: '127.0.0.1',
    port: 8080,
  },
});
await env.clearFirestore();
await env.withSecurityRulesDisabled((c) => c.firestore().doc('admins/mod').set({ on: true }));
const as = (uid) => {
  const app = initializeApp({ projectId: 'demo-site' }, uid);
  const db = lite.getFirestore(app);
  lite.connectFirestoreEmulator(db, '127.0.0.1', 8080, { mockUserToken: { user_id: uid } });
  return { db, store: fireStore(async () => ({ db, fs: lite, au: { currentUser: { uid } } })) };
};
const H = (...on) =>
  Object.fromEntries(['you', 'baby', 'dog', 'bee', 'cow', 'chicken', 'frog'].map((k) => [k, on.includes(k)]));
const ann = as('ann');
const bob = as('bob');
const cy = as('cy');
const di = as('di');
const mod = as('mod');
const denied = (p) => assert.rejects(p, (e) => /permission|PERMISSION/i.test(e.code + e.message));
// Makes somebody's last save older, as if they came back after that many hours.
const hoursLater = (uid, n) =>
  env.withSecurityRulesDisabled((c) =>
    c
      .firestore()
      .doc(`votes/${uid}`)
      .update({ at: new Date(Date.now() - n * 36e5) }),
  );
const { doc, setDoc, updateDoc, getDoc, increment, serverTimestamp, writeBatch, deleteDoc } = lite;

// The site reads its counters from crowd.json. Here we add the counters up straight from the database instead.
const tally = async (era) => {
  const t = {};
  for (let i = 0; i < SHARDS; i++)
    for (const [k, v] of Object.entries((await getDoc(doc(cy.db, 'tallies', `${era}_${i}`))).data() || {}))
      if (typeof v === 'number') t[k] = (t[k] || 0) + v;
  return t;
};

test('votes count, change and carry over to a new release', async () => {
  await ann.store.vote({ ai: 'no', home: H('you', 'dog', 'bee') }, 'claude-5-6');
  await bob.store.vote({ ai: 'yes', home: H('you') }, 'claude-5-6');
  let t = await tally('claude-5-6');
  assert.deepEqual([t.n, t.yes, t.no, t.you, t.bee, t.flips], [2, 1, 1, 2, 1, 0]);
  await ann.store.vote({ ai: 'yes', home: H('you', 'dog') }, 'claude-5-6');
  t = await tally('claude-5-6');
  assert.deepEqual([t.n, t.yes, t.no, t.bee, t.dog, t.flips], [2, 2, 0, 0, 1, 1]);
  await ann.store.vote({ ai: 'yes', home: H('you', 'dog'), trust: 'no' }, 'claude-5-6');
  await bob.store.vote({ ai: 'yes', home: H('you'), trust: 'yes' }, 'claude-5-6');
  await bob.store.vote({ ai: 'yes', home: H('you'), trust: 'no' }, 'claude-5-6');
  t = await tally('claude-5-6');
  assert.deepEqual([t.n, t.tyes, t.tno, t.tunsure], [2, 0, 2, 0]);
  await hoursLater('ann', 25);
  await ann.store.vote({ ai: 'unsure', home: H('you') }, 'gpt-7');
  t = await tally('gpt-7');
  assert.deepEqual([t.n, t.unsure, t.you, t.flips], [1, 1, 1, 1]);
  t = await tally('claude-5-6');
  assert.equal(t.n, 2);
});

test('going back and forth between releases doesn’t count one visitor again and again', async () => {
  const hal = as('hal');
  const yes = { ai: 'yes', home: H('you') };
  const no = { ai: 'no', home: H('you') };
  await hal.store.vote(yes, 'day-one');
  // Changing an answer works right away. Moving to another release takes a day since the last save.
  await hal.store.vote(no, 'day-one');
  await denied(hal.store.vote(no, 'made-up'));
  await hoursLater('hal', 23);
  await denied(hal.store.vote(no, 'day-two'));
  await hoursLater('hal', 25);
  await hal.store.vote(no, 'day-two');
  await denied(hal.store.vote(no, 'day-one'));
  assert.deepEqual(
    [(await tally('day-one')).n, (await tally('day-two')).n, (await tally('made-up')).n],
    [1, 1, undefined],
  );
});

test('nobody can stuff the counters', async () => {
  await denied(
    setDoc(
      doc(cy.db, 'tallies', 'claude-5-6_0'),
      { yes: increment(50), last: 'cy', lastAt: serverTimestamp() },
      { merge: true },
    ),
  );
  await denied(
    setDoc(doc(bob.db, 'votes', 'bob'), {
      ai: 'no',
      home: H('you'),
      trust: '',
      era: 'claude-5-6',
      shard: 0,
      flips: 1,
      saves: 9,
      at: serverTimestamp(),
    }),
  );
  await denied(getDoc(doc(cy.db, 'votes', 'ann')));
  const b = writeBatch(cy.db);
  const era = 'claude-5-6';
  b.set(doc(cy.db, 'votes', 'cy'), {
    ai: 'yes',
    home: H('you'),
    trust: '',
    era,
    shard: 1,
    flips: 0,
    saves: 1,
    at: serverTimestamp(),
  });
  b.set(
    doc(cy.db, 'tallies', era + '_1'),
    {
      last: 'cy',
      lastAt: serverTimestamp(),
      n: increment(1),
      yes: increment(5),
      no: increment(0),
      unsure: increment(0),
      tyes: increment(0),
      tno: increment(0),
      tunsure: increment(0),
      flips: increment(0),
      you: increment(1),
      baby: increment(0),
      dog: increment(0),
      bee: increment(0),
      cow: increment(0),
      chicken: increment(0),
      frog: increment(0),
    },
    { merge: true },
  );
  await denied(b.commit());
});

test('one visitor can save 20 times, and no more', async () => {
  const era = 'busy';
  const raw = (u, uid, saves, shard = 0) => {
    const b = writeBatch(u.db);
    const H0 = H('you');
    b.set(doc(u.db, 'votes', uid), {
      ai: 'no',
      home: H0,
      trust: '',
      era,
      shard,
      flips: 0,
      saves,
      at: serverTimestamp(),
    });
    b.set(
      doc(u.db, 'tallies', `${era}_${shard}`),
      {
        last: uid,
        lastAt: serverTimestamp(),
        ...Object.fromEntries(['n', 'no', 'you'].map((k) => [k, increment(saves === 1 ? 1 : 0)])),
        ...Object.fromEntries(
          ['yes', 'unsure', 'tyes', 'tno', 'tunsure', 'flips', 'baby', 'dog', 'bee', 'cow', 'chicken', 'frog'].map(
            (k) => [k, increment(0)],
          ),
        ),
      },
      { merge: true },
    );
    return b.commit();
  };
  const fay = as('fay');
  const gus = as('gus');
  await denied(raw(fay, 'fay', 2));
  await denied(raw(fay, 'fay', 1, SHARDS));
  await raw(fay, 'fay', 1);
  await denied(raw(fay, 'fay', 1));
  await denied(raw(fay, 'fay', 3));
  for (let i = 2; i <= MOST_SAVES; i++) await raw(fay, 'fay', i);
  await denied(raw(fay, 'fay', MOST_SAVES + 1));
  assert.equal((await tally(era)).n, 1);
  // Sending the same answer again doesn't use up a save.
  for (let i = 0; i < 3; i++) await gus.store.vote({ ai: 'unsure', home: H('you') }, era);
  assert.equal((await getDoc(doc(gus.db, 'votes', 'gus'))).data().saves, 1);
  // The page stops by itself at the limit and says so, and the counter keeps the last answer it took.
  for (let i = 1; i < MOST_SAVES + 2; i++) {
    const said = await gus.store.vote({ ai: i >= MOST_SAVES ? 'yes' : i % 2 ? 'no' : 'unsure', home: H('you') }, era);
    assert.equal(said.over, i >= MOST_SAVES, `save ${i + 1}`);
  }
  const kept = (await getDoc(doc(gus.db, 'votes', 'gus'))).data();
  const t = await tally(era);
  assert.deepEqual([kept.saves, kept.ai, t.n, t.no, t.yes], [MOST_SAVES, 'no', 2, 2, 0]);
});

test('arguments wait for a moderator, and only the other side can be moved', async () => {
  await denied(cy.store.argue({ text: 'I have not voted yet but here I am', side: 'yes', pair: 'ai' }));
  await cy.store.vote({ ai: 'no', home: H('you') }, 'claude-5-6');
  await di.store.vote({ ai: 'no', home: H('you') }, 'claude-5-6');
  await denied(cy.store.argue({ text: 'Buy my thing at www.spam.example today', side: 'no', pair: 'ai' }));
  await denied(cy.store.argue({ text: 'x'.repeat(241), side: 'no', pair: 'ai' }));
  await denied(cy.store.argue({ text: 'I am pretending to be on the yes side', side: 'yes', pair: 'ai' }));
  await cy.store.argue({
    text: 'A bee can be hurt. Nothing happens to a model when you close the tab.',
    side: 'no',
    pair: 'bee-ai',
  });
  await denied(getDoc(doc(bob.db, 'args', 'cy_bee-ai')));
  await denied(updateDoc(doc(cy.db, 'args', 'cy_bee-ai'), { status: 'live' }));
  await updateDoc(doc(mod.db, 'args', 'cy_bee-ai'), { status: 'live' });
  assert.equal((await getDoc(doc(bob.db, 'args', 'cy_bee-ai'))).data().status, 'live');
  await denied(di.store.moved('cy_bee-ai'));
  await bob.store.moved('cy_bee-ai');
  await denied(bob.store.moved('cy_bee-ai'));
  assert.equal((await getDoc(doc(ann.db, 'args', 'cy_bee-ai'))).data().moved, 1);
});

test('three reports take an argument down until a moderator clears it', async () => {
  const get = async () => (await getDoc(doc(mod.db, 'args', 'cy_bee-ai'))).data();
  for (const p of [ann, bob]) await p.store.report('cy_bee-ai', await get());
  assert.equal((await get()).status, 'live');
  await denied(bob.store.report('cy_bee-ai', await get()));
  await di.store.report('cy_bee-ai', await get());
  assert.equal((await get()).status, 'held');
  await updateDoc(doc(mod.db, 'args', 'cy_bee-ai'), { status: 'live', cleared: true });
  await as('eve').store.report('cy_bee-ai', await get());
  assert.equal((await get()).status, 'live');
});

test('the floor can be closed, and only moderators can close it', async () => {
  await denied(setDoc(doc(bob.db, 'config', 'site'), { open: false }));
  await denied(setDoc(doc(bob.db, 'admins', 'bob'), { on: true }));
  await setDoc(doc(mod.db, 'config', 'site'), { open: false });
  await denied(di.store.argue({ text: 'Is anybody still reading these?', side: 'no', pair: 'ai' }));
  await setDoc(doc(mod.db, 'config', 'site'), { open: true });
  await di.store.argue({ text: 'Is anybody still reading these?', side: 'no', pair: 'ai' });
});

test('an argument stays the way it was sent, and only a moderator can delete it', async () => {
  const text = async () => (await getDoc(doc(mod.db, 'args', 'di_ai'))).data()?.text;
  const other = 'Words the moderator never got to read.';
  await denied(deleteDoc(doc(di.db, 'args', 'di_ai')));
  await denied(updateDoc(doc(di.db, 'args', 'di_ai'), { text: other }));
  await denied(di.store.argue({ text: other, side: 'no', pair: 'ai' }));
  assert.equal(await text(), 'Is anybody still reading these?');
  await deleteDoc(doc(mod.db, 'args', 'di_ai'));
  assert.equal(await text(), undefined);
});
test.after(() => env.cleanup());

test('notes about what we got wrong: five a visitor, and only a moderator reads them', async () => {
  const note = (u, i, text) =>
    setDoc(doc(u.db, 'feedback', i), { text, version: '0.2', by: i.split('_')[0], at: serverTimestamp() });
  await note(bob, 'bob_0', 'Your poll asks about sentience.');
  await note(bob, 'bob_4', 'And the cutoffs are made up.');
  await denied(note(bob, 'bob_5', 'One more thing about this site.'));
  await denied(note(bob, 'ann_0', 'Pretending to be somebody else.'));
  await denied(note(bob, 'bob_1', 'short'));
  await denied(getDoc(doc(bob.db, 'feedback', 'bob_0')));
  assert.match((await getDoc(doc(mod.db, 'feedback', 'bob_0'))).data().text, /sentience/);
});
