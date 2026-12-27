// Two places a vote can go. The live site uses Firestore. The preview keeps everything on the visitor's own device.
import { HOME_KEYS, MOST_SAVES, SHARDS, SIDES, THINGS } from './core.js';

const KEY = 'aicrn-v1';
// Some browsers let a page read here but not write. Then it's this visit only, and what got written has to win over what gets read.
let memory = {};
let blocked = false;
const read = () => {
  if (blocked) return memory;
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return memory;
  }
};
const write = (o) => {
  memory = o;
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
    blocked = false;
  } catch {
    blocked = true;
  }
};
export const mine = () => read().vote || null;
const keep = (vote) => write({ ...read(), vote });

const blank = () => ({
  n: 0,
  yes: 0,
  no: 0,
  unsure: 0,
  flips: 0,
  tyes: 0,
  tno: 0,
  tunsure: 0,
  ...Object.fromEntries(HOME_KEYS.map((k) => [k, 0])),
});
export function tallyShares(t) {
  return Object.fromEntries(THINGS.map(({ key }) => [key, t.n ? (key === 'ai' ? t.yes : t[key]) / t.n : 0]));
}

export function localStore() {
  let pretend = null;
  return {
    live: false,
    async vote(a, era) {
      const old = mine();
      const flips = (old?.flips || 0) + (old && old.ai !== a.ai ? 1 : 0);
      keep({ ...a, era, flips });
      return { flips };
    },
    async tally() {
      const t = pretend ? structuredClone(pretend) : blank();
      const v = mine();
      if (v) {
        t.n++;
        t[v.ai]++;
        t.flips += v.flips;
        if (v.trust) t['t' + v.trust]++;
        for (const k of HOME_KEYS) if (v.home[k]) t[k]++;
      }
      return t;
    },
    pretend(on) {
      if (!on) {
        pretend = null;
        return;
      }
      // 400 made-up voters, only to show how the windows look with a crowd in them
      pretend = {
        n: 400,
        yes: 74,
        no: 236,
        unsure: 90,
        flips: 23,
        tyes: 88,
        tno: 214,
        tunsure: 98,
        you: 388,
        baby: 372,
        dog: 356,
        cow: 312,
        chicken: 268,
        frog: 232,
        bee: 204,
      };
    },
    async args() {
      return read().args || [];
    },
    async argue(arg) {
      const s = read();
      write({
        ...s,
        args: [
          { ...arg, id: 'me-' + arg.pair, status: 'pending', moved: 0, mine: true },
          ...(s.args || []).filter((x) => x.pair !== arg.pair),
        ],
      });
    },
    async moved(id) {
      const s = read();
      write({ ...s, moved: [...(s.moved || []), id] });
    },
    async report(id) {
      const s = read();
      write({ ...s, gone: [...(s.gone || []), id] });
    },
    async feedback(text) {
      const s = read();
      write({ ...s, notes: [...(Array.isArray(s.notes) ? s.notes : []), text] });
    },
    seen: () => ({ moved: read().moved || [], gone: read().gone || [] }),
  };
}

export const FIREBASE = 'https://www.gstatic.com/firebasejs/13.5.1/';
// The project's public settings come from site.json. On Firebase's own hosting they can be left out.
export async function connect(settings, load = (m) => import(FIREBASE + m)) {
  const [app, auth, fs, cfg] = await Promise.all([
    load('firebase-app.js'),
    load('firebase-auth.js'),
    load('firebase-firestore-lite.js'),
    settings || fetch('/__/firebase/init.json').then((r) => r.json()),
  ]);
  const a = app.initializeApp(cfg);
  const db = fs.getFirestore(a);
  // getAuth() would do, but it makes phones load Google's sign-in window before anybody can vote. Only the moderator page needs that, and it brings its own.
  const au = auth.initializeAuth(a, {
    persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence, auth.browserSessionPersistence],
  });
  return { auth, fs, db, au };
}

// The crowd's numbers and the approved arguments come from crowd.json, a plain file that refreshes every few hours.
// Visitors never read them from the database, so a rush of people can't use up its free reads.
export const readCrowd = () =>
  fetch('crowd.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));

// Long enough for a slow phone. After this the visitor hears that their vote is waiting, instead of nothing.
const PATIENCE = 10000;
const inTime = (work, ms) => {
  let t;
  return Promise.race([
    work,
    new Promise((_, no) => {
      t = setTimeout(() => no(Object.assign(new Error('Firebase took too long'), { code: 'too-slow' })), ms);
    }),
  ]).finally(() => clearTimeout(t));
};
const sameAnswer = (a, b) =>
  a.ai === b.ai &&
  a.era === b.era &&
  (a.trust || '') === (b.trust || '') &&
  HOME_KEYS.every((k) => !!a.home[k] === !!b.home[k]);
const spent = (e) => /resource-exhausted|quota/i.test(`${e.code} ${e.message}`);
const refused = (e) => /permission-denied|PERMISSION_DENIED/i.test(`${e.code} ${e.message}`);
const crowded = (e) => /aborted/i.test(`${e.code}`);
export function fireStore(getConn = connect, crowdFile = readCrowd, patience = PATIENCE) {
  let c;
  let crowd;
  let signing;
  let saving;
  let turn = 0;
  const conn = () =>
    (c ??= getConn().catch((e) => {
      c = undefined;
      throw e;
    }));
  // One sign-in at a time. Two at once give one visitor two IDs, and then they get counted twice.
  const signIn = async () => {
    const { auth, au } = await conn();
    if (!au.currentUser) await au.authStateReady?.();
    return au.currentUser || (await auth.signInAnonymously(au)).user;
  };
  const me = () =>
    (signing ??= signIn().finally(() => {
      signing = undefined;
    }));
  const remember = (k, id) => {
    const s = read();
    write({ ...s, [k]: [...(s[k] || []), id] });
  };
  const file = () => (crowd ??= crowdFile());

  // Saves the vote and moves the counter in one go. "old" is what the counter already holds for this visitor.
  // Past the limit nothing is sent, and what the counter holds stays as it is.
  async function send(a, era, old, uid) {
    if (old?.saves >= MOST_SAVES) return old;
    const { fs, db } = await conn();
    const same = old && old.era === era;
    const flips = old ? old.flips + (old.ai !== a.ai ? 1 : 0) : 0;
    const shard = Math.floor(Math.random() * SHARDS);
    const saves = (old?.saves || 0) + 1;
    const d = (now, was) => fs.increment((now ? 1 : 0) - (same && was ? 1 : 0));
    const t = {
      last: uid,
      lastAt: fs.serverTimestamp(),
      n: fs.increment(same ? 0 : 1),
      flips: fs.increment(old ? flips - old.flips : 0),
    };
    for (const s of SIDES) t[s] = d(a.ai === s, old?.ai === s);
    for (const k of HOME_KEYS) t[k] = d(a.home[k], old?.home[k]);
    for (const s of SIDES) t['t' + s] = d(a.trust === s, old?.trust === s);
    const home = Object.fromEntries(HOME_KEYS.map((k) => [k, !!a.home[k]]));
    const b = fs.writeBatch(db);
    b.set(fs.doc(db, 'votes', uid), {
      ai: a.ai,
      home,
      trust: a.trust || '',
      era,
      shard,
      flips,
      saves,
      at: fs.serverTimestamp(),
    });
    b.set(fs.doc(db, 'tallies', `${era}_${shard}`), t, { merge: true });
    await b.commit();
    return { ai: a.ai, home, trust: a.trust || '', era, flips, saves };
  }

  // Sends one save at a time, always the newest answer on this device, until the counter has it. Side by side, an older answer could land on top of a newer one.
  async function sendAll(my) {
    try {
      const { fs, db } = await conn();
      const uid = (await me()).uid;
      // What this device sent before only counts if it was sent under the same ID.
      let known = mine().sent?.uid === uid ? mine().sent : undefined;
      let tries = 0;
      while (mine().waiting && my === turn) {
        const a = mine();
        try {
          if (!known || !sameAnswer(known, a)) known = { ...(await send(a, a.era, known, uid)), uid };
        } catch (e) {
          if (++tries > 2 || !(refused(e) || crowded(e))) throw e;
          // Refused: this device forgot what it sent before, so ask. Crowded: somebody else was on that counter, so try another one in a moment.
          if (refused(e)) {
            const had = (await fs.getDoc(fs.doc(db, 'votes', uid))).data();
            known = had && {
              ai: had.ai,
              home: had.home,
              trust: had.trust,
              era: had.era,
              flips: had.flips,
              saves: had.saves,
              uid,
            };
          } else await new Promise((r) => setTimeout(r, Math.random() * 1000));
          continue;
        }
        // The answer may have changed while this one was on its way. Then the new one goes next.
        const now = mine();
        keep({ ...now, sent: known, ...(sameAnswer(now, a) ? { flips: known.flips, waiting: false } : {}) });
      }
    } finally {
      if (my === turn) saving = undefined;
    }
  }
  return {
    live: true,
    async vote(a, era) {
      // Kept here first, so the visitor's answer survives whatever happens to the counter.
      const was = mine();
      keep({
        ...a,
        era,
        flips: was ? was.flips + (was.ai !== a.ai ? 1 : 0) : 0,
        sent: was?.sent,
        first: was?.era === era ? was.first : new Date().toISOString(),
        waiting: true,
      });
      const work = (saving ??= sendAll(++turn));
      try {
        await inTime(work, patience);
      } catch (e) {
        // The next save starts over and doesn't wait for this one. This one can still go in late, and "later" says when.
        if (saving === work) saving = undefined;
        throw Object.assign(e, { full: spent(e), later: work });
      }
      const now = mine();
      // "over" means this visitor has used up their saves, so the counter still has an older answer.
      return { flips: now.flips, over: !now.waiting && !sameAnswer(now.sent, now) };
    },
    async tally(era) {
      const f = await file();
      const t = { ...blank(), ...(f.era === era ? f.tally : {}) };
      const v = mine();
      t.at = f.era === era ? f.at : null;
      // The file is a few hours old, so a vote newer than it gets added on top.
      if (v && v.era === era && (v.waiting || !t.at || v.first > t.at)) {
        t.n++;
        t[v.ai]++;
        t.flips += v.flips;
        if (v.trust) t['t' + v.trust]++;
        for (const k of HOME_KEYS) if (v.home[k]) t[k]++;
      }
      return t;
    },
    async args() {
      const live = (await file()).args || [];
      const pending = (read().args || []).map((x) => ({ ...x, mine: true }));
      return [...pending.filter((p) => !live.some((l) => l.id === p.id)), ...live];
    },
    async argue(arg) {
      const { fs, db } = await conn();
      const uid = (await me()).uid;
      const id = `${uid}_${arg.pair}`;
      await fs.setDoc(fs.doc(db, 'args', id), {
        text: arg.text,
        side: arg.side,
        pair: arg.pair,
        by: uid,
        status: 'pending',
        moved: 0,
        reports: 0,
        at: fs.serverTimestamp(),
      });
      const s = read();
      write({
        ...s,
        args: [{ ...arg, id, status: 'pending', moved: 0 }, ...(s.args || []).filter((x) => x.pair !== arg.pair)],
      });
    },
    async moved(id) {
      const { fs, db } = await conn();
      const uid = (await me()).uid;
      const b = fs.writeBatch(db);
      b.set(fs.doc(db, 'args', id, 'moved', uid), { at: fs.serverTimestamp() });
      b.update(fs.doc(db, 'args', id), { moved: fs.increment(1) });
      await b.commit();
      remember('moved', id);
    },
    async report(id) {
      const { fs, db } = await conn();
      const uid = (await me()).uid;
      const now = (await fs.getDoc(fs.doc(db, 'args', id))).data();
      const n = now.reports + 1;
      const b = fs.writeBatch(db);
      b.set(fs.doc(db, 'args', id, 'reports', uid), { at: fs.serverTimestamp() });
      b.update(fs.doc(db, 'args', id), { reports: n, status: n >= 3 && !now.cleared ? 'held' : 'live' });
      await b.commit();
      remember('gone', id);
    },
    // "You got this wrong" notes. Five a person, and only the moderator can read them.
    async feedback(text, version) {
      const { fs, db } = await conn();
      const uid = (await me()).uid;
      const n = read().notes || 0;
      if (n >= 5) throw Object.assign(new Error('five already'), { many: true });
      await fs.setDoc(fs.doc(db, 'feedback', `${uid}_${n}`), { text, version, by: uid, at: fs.serverTimestamp() });
      write({ ...read(), notes: n + 1 });
    },
    seen: () => ({ moved: read().moved || [], gone: read().gone || [] }),
  };
}
