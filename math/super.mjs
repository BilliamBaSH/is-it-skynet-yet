// Finds free papers and essays about superintelligence, checks who wrote them, and saves what each reader says.
//   node math/super.mjs                       looks for new pieces and says what's waiting
//   node math/super.mjs --words claude        prints the pieces that reader hasn't read yet, with their words, as JSON
//   node math/super.mjs --add claude read.json    saves that reader's calls, like [{ "id": "W1", "side": "no", "why": "Says it's years away." }]
// The rule is in data/super-news.json. The author check and the sources are the same ones experts.mjs uses.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { WINDOW_DAYS, isFresh } from './score.mjs';
import {
  RULE,
  NO_STANDING,
  add,
  allTopics,
  ask,
  essays,
  jobIn,
  paper,
  papers,
  person,
  standing,
  text,
  words,
} from './experts.mjs';

const at = (p) => new URL('data/' + p, import.meta.url);
const json = (p, or) => (fs.existsSync(at(p)) ? JSON.parse(fs.readFileSync(at(p), 'utf8')) : or);
const save = (p, d) => fs.writeFileSync(at(p), JSON.stringify(d, null, 1) + '\n');
export const inTitle = (p) => /superintelligen/i.test(`${p.title} ${p.url}`);

async function look(today) {
  const from = new Date(Date.parse(today) - WINDOW_DAYS * 864e5).toISOString().slice(0, 10);
  const saved = json('super-pieces.json', { pieces: [], out: [] });
  const { pieces, out } = saved;
  const checks = json('author-checks.json', {});
  const known = new Set([...pieces, ...out].map((x) => x.id));
  const search = { ...RULE, search: { phrases: [], titles: ['superintelligence OR superintelligent'] } };
  const found = (await papers(from, today, {}, search))
    .filter((w) => !/10\.64628\//.test(w.doi || '')) // The Conversation's come from its own feeds, below.
    .map((w) => ({ ...paper(w), text: words(w), post: jobIn(w) }));
  const byLink = new Map();
  for (const f of RULE.search.feeds)
    for (const e of essays(await ask(`https://theconversation.com/topics/${f}/articles.atom`, { as: 'text' })))
      if (e.date >= from && inTitle(e)) byLink.set(e.id, e);
  let n = 0;
  let topics = null;
  for (const p of [...byLink.values(), ...found].sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
  )) {
    if (known.has(p.id)) continue;
    known.add(p.id);
    const { text: said, post, ...keep } = p;
    const skip = (why) => out.push({ id: p.id, author: p.author, title: p.title, date: p.date, url: p.url, why });
    if (!inTitle(p)) {
      skip('The title doesn’t say superintelligence.');
      continue;
    }
    if ([...pieces, ...out].some((x) => person(x) === person(p) && x.title.toLowerCase() === p.title.toLowerCase())) {
      skip('The same piece is already here.');
      continue;
    }
    if (!/^https:\/\//.test(p.url)) {
      skip('No working free link.');
      continue;
    }
    const check = checks[p.author];
    let s;
    if (check) s = check.ok ? { note: check.why, url: check.url } : null;
    else {
      topics ??= await allTopics();
      s = await standing(p.authorId, from, topics);
      if (!s?.papers) s = post || null;
    }
    if (!s) {
      skip(check ? check.why : p.authorId ? NO_STANDING : 'Nobody’s checked this author yet.');
      continue;
    }
    if (!said) keep.basis = 'title';
    pieces.push({ ...keep, standing: s });
    n++;
  }
  const keepDays = (x) => Date.parse(x.date) > Date.parse(today) - 400 * 864e5;
  const order = (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
  save('super-pieces.json', {
    looked: today,
    pieces: pieces.filter(keepDays).sort(order),
    out: out.filter(keepDays).sort(order),
  });
  console.log(
    `${found.length + byLink.size} found, ${n} new ones passed the check on their author, ${out.length} left out so far`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [mode, reader, file] = process.argv.slice(2);
  const today = process.env.TODAY || new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const waiting = (r) => json('super-pieces.json').pieces.filter((p) => isFresh(p, today) && !p.calls?.[r]);
  if (mode === '--words') {
    const list = [];
    for (const p of waiting(reader))
      list.push({
        id: p.id,
        author: p.author,
        job: p.job,
        date: p.date,
        title: p.title,
        basis: p.basis,
        words: await text(p),
      });
    console.log(JSON.stringify(list, null, 1));
  } else if (mode === '--add') {
    const d = json('super-pieces.json');
    const calls = add(
      d.pieces,
      Object.fromEntries(d.pieces.map((p) => [p.id, p.calls || {}])),
      reader,
      JSON.parse(fs.readFileSync(file, 'utf8')),
      { at: today, version: json('method.json').version },
    );
    save('super-pieces.json', {
      ...d,
      pieces: d.pieces.map((p) => (Object.keys(calls[p.id]).length ? { ...p, calls: calls[p.id] } : p)),
    });
    console.log(`${waiting(reader).length} still waiting for ${reader}`);
  } else {
    await look(today);
    for (const r of json('super-news.json').readers) console.log(`${waiting(r).length} waiting for ${r}`);
  }
}
