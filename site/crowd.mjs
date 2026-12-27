// Copies the public counters and the approved arguments out of Firestore into public/crowd.json.
// Cloudflare runs it each time it builds the site, about every two hours. Visitors read that file and never the database, so a rush can't use up the free reads.
//   node site/crowd.mjs
//   node site/crowd.mjs --test     the votes from the private test address instead
// It needs "firebase" in site.json. Without it, it does nothing. The rules let anybody read these two things, so there's no key.
import fs from 'node:fs';
import { SIDES, HOME_KEYS, SHARDS } from './public/core.js';

const plain = (f) =>
  Object.fromEntries(
    Object.entries(f || {}).map(([k, v]) => [
      k,
      v.integerValue != null ? +v.integerValue : (v.doubleValue ?? v.stringValue ?? v.booleanValue ?? null),
    ]),
  );

export async function crowd(projectId, era, get = fetch, at = new Date().toISOString()) {
  const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
  const ask = async (what, query) => {
    const r = await get(`${base}:runQuery`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ structuredQuery: query }),
    });
    if (!r.ok) throw new Error(`Firestore answered ${r.status} for ${what}`);
    return (await r.json())
      .filter((x) => x.document)
      .map((x) => ({ id: x.document.name.split('/').at(-1), ...plain(x.document.fields) }));
  };
  const ref = (id) => ({ referenceValue: `projects/${projectId}/databases/(default)/documents/tallies/${id}` });
  const name = { fieldPath: '__name__' };
  const tallies = await ask('the counters', {
    from: [{ collectionId: 'tallies' }],
    where: {
      fieldFilter: {
        field: name,
        op: 'IN',
        value: { arrayValue: { values: Array.from({ length: SHARDS }, (_, i) => ref(`${era}_${i}`)) } },
      },
    },
  });
  const args = await ask('the arguments', {
    from: [{ collectionId: 'args' }],
    where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'live' } } },
    orderBy: [{ field: { fieldPath: 'moved' }, direction: 'DESCENDING' }],
    limit: 60,
  });
  const tally = Object.fromEntries(
    ['n', ...SIDES, ...SIDES.map((s) => 't' + s), 'flips', ...HOME_KEYS].map((k) => [
      k,
      tallies.reduce((s, t) => s + (t[k] || 0), 0),
    ]),
  );
  // Only what the page shows. An argument's own ID starts with its writer's random ID, and "That moved me" needs that ID, so it can't be left out.
  return {
    at,
    era,
    tally,
    args: args.map(({ id, text, side, pair, moved, who, url }) => ({
      id,
      text,
      side,
      pair,
      moved: moved || 0,
      ...(who ? { who, url } : {}),
    })),
  };
}

if (process.argv[1]?.endsWith('crowd.mjs')) {
  const here = (p) => new URL(p, import.meta.url);
  const site = JSON.parse(fs.readFileSync(here('site.json'), 'utf8'));
  const id = site.firebase?.projectId;
  if (!id) console.log('No Firebase project in site.json yet, so there are no votes to copy.');
  else {
    const r = JSON.parse(fs.readFileSync(here('../math/out/results.json'), 'utf8'));
    const era = r.releases
      .filter((x) => x.big && x.date <= r.today)
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1).id;
    const from = (process.argv.includes('--test') ? 'test-' : '') + era;
    const c = await crowd(id, from);
    fs.writeFileSync(here('public/crowd.json'), JSON.stringify(c));
    console.log(`${c.tally.n} votes since ${from}, ${c.args.length} arguments`);
  }
}
