// Finds new pieces by experts, checks them against the rule in data/expert-rule.json, and saves what a reader calls each one.
//   node math/experts.mjs                       looks for new pieces and says what's waiting
//   node math/experts.mjs --words claude        prints the pieces that reader hasn't read yet, with their words, as JSON
//   node math/experts.mjs --add claude read.json    saves that reader's calls, like [{ "id": "W1", "side": "no", "why": "Says so in the title." }]
// Nothing counts until every reader named in the rule has read it. GUIDE.md says how to read one.
// It needs no key. The words themselves are never saved here, only links and our own short reasons.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { WINDOW_DAYS, isFresh } from './score.mjs';

const root = new URL('.', import.meta.url);
const at = (p) => new URL('data/' + p, root);
const json = (p, or) => (fs.existsSync(at(p)) ? JSON.parse(fs.readFileSync(at(p), 'utf8')) : or);
const save = (p, d) => fs.writeFileSync(at(p), JSON.stringify(d, null, 1) + '\n');
export const RULE = json('expert-rule.json');
export const ANSWERS = ['yes', 'no', 'unsure', 'none', 'off'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (id) =>
  String(id || '')
    .split('/')
    .pop();
const entity = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  ndash: '–',
  mdash: '-',
  hellip: '…',
};
// A number past the end of Unicode isn't a letter, and fromCodePoint would stop the whole search over it.
const letter = (n) => (n <= 0x10ffff ? String.fromCodePoint(n) : ' ');
export const plain = (s) =>
  String(s || '')
    .replace(/<(script|style|figure)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => letter(+n))
    .replace(/&#x([\da-f]+);/gi, (_, n) => letter(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, k) => entity[k] ?? m)
    .replace(/\u200b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// Both free sources ask people to go easy on them, so there's a pause between requests and a few tries.
export async function ask(url, { get = fetch, pause = 350, tries = 4, as = 'json' } = {}) {
  for (let go = 1; ; go++) {
    await wait(pause * go * go);
    try {
      const r = await get(url, { signal: AbortSignal.timeout(30000) });
      if (r.ok) return await r[as]();
      if (go >= tries || (r.status < 500 && r.status !== 429))
        throw Object.assign(new Error(`${new URL(url).hostname} answered ${r.status}`), { final: true });
    } catch (e) {
      if (e.final || go >= tries) throw e;
    }
  }
}

// ---------- one paper from OpenAlex, in our own shape
const ABOUT = /\b(AI|A\.I\.|LLMs?|artificial|machines?|chatbots?|language models?)\b/;
const MIND = /conscious|sentien/i;
export const words = (w) =>
  Object.entries(w.abstract_inverted_index || {})
    .flatMap(([t, l]) => l.map((i) => [i, t]))
    .sort((a, b) => a[0] - b[0])
    .map((x) => x[1])
    .join(' ');
// A name has to end where the word does, except one like "Meta (" that already ends in a mark.
export const paidBy = (places, rule = RULE) => [
  ...new Set(
    places.filter((p) =>
      rule.companies.some((c) =>
        new RegExp(`(^|\\W)${c.replace(/[(]/g, '\\(')}${/\w$/.test(c) ? '(?!\\w)' : ''}`).test(p),
      ),
    ),
  ),
];
export function paper(w, rule = RULE) {
  const first = w.authorships?.[0];
  const open = (w.locations || []).filter((l) => l.is_oa && l.landing_page_url);
  const doi = short(w.doi) && w.doi;
  const free = w.primary_location?.is_oa ? w.primary_location : open[0];
  const jobs = (first?.institutions || []).map((i) => i.display_name);
  return {
    id: short(w.id),
    author: first?.author?.display_name || '',
    authorId: short(first?.author?.id),
    more: Math.max(0, (w.authorships || []).length - 1),
    job: jobs[0] || null,
    title: plain(w.title),
    where: w.primary_location?.source?.display_name || 'A free archive',
    date: w.publication_date,
    url: (free?.landing_page_url || doi || '').replace(/^http:/, 'https:'),
    basis: 'abstract',
    ...(paidBy(jobs, rule).length ? { paid: paidBy(jobs, rule)[0] } : {}),
  };
}
export const onTopic = (title, text) => MIND.test(title + ' ' + text) && ABOUT.test(title + ' ' + text);

// ---------- the search, the same for every side of the question
const SELECT =
  'id,doi,title,type,publication_date,language,open_access,primary_location,locations,authorships,abstract_inverted_index';
export async function papers(from, to, opt = {}, rule = RULE) {
  const got = new Map();
  const base = `,from_publication_date:${from},to_publication_date:${to},is_oa:true,language:en`;
  for (const f of [
    ...rule.search.phrases.map((p) => `title_and_abstract.search:"${p}"`),
    ...rule.search.titles.map((t) => `title.search:${t}`),
  ]) {
    for (let page = 1; page <= 20; page++) {
      const r = await ask(
        `https://api.openalex.org/works?filter=${encodeURIComponent(f + base)}&per-page=50&page=${page}&select=${SELECT}`,
        opt,
      );
      for (const w of r.results) got.set(w.id, w);
      if (page * 50 >= r.meta.count) break;
      if (page === 20)
        console.warn(`Only the first 1,000 of ${r.meta.count} came back for ${f}. The rest got left out.`);
    }
  }
  return [...got.values()];
}
const tag = (x, t) => (x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || '';
export function essays(xml) {
  return [...xml.matchAll(/<entry>[\s\S]*?<\/entry>/g)]
    .map(([e]) => {
      const [author, ...job] = plain(plain(tag(e, 'name'))).split(', ');
      const url =
        (e.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) ||
          e.match(/<link[^>]*href="([^"]+)"[^>]*rel="alternate"/) ||
          [])[1] || '';
      return {
        id: 'tc-' + (url.match(/(\d+)$/) || [])[1],
        author,
        authorId: null,
        more: (e.match(/<name>/g) || [1]).length - 1,
        job: job.join(', ') || null,
        title: plain(plain(tag(e, 'title'))),
        where: 'The Conversation',
        date: tag(e, 'published').slice(0, 10),
        url,
        basis: 'whole article',
        text: plain(plain(tag(e, 'content'))),
      };
    })
    .filter((x) => /^tc-\d+$/.test(x.id));
}

// ---------- does the author have standing?
// Earlier papers in the four fields, counted by OpenAlex. Papers people put online by themselves don't count here.
export const inField = (t, rule = RULE) =>
  !!t &&
  (rule.fields.field.includes(short(t.field?.id)) ||
    rule.fields.subfield.includes(short(t.subfield?.id)) ||
    rule.fields.topic.includes(short(t.id)));
export async function standing(authorId, before, topics, opt = {}, rule = RULE) {
  if (!authorId) return null;
  const r = await ask(
    `https://api.openalex.org/works?filter=${encodeURIComponent(`author.id:${authorId},primary_location.source.type:journal|conference,to_publication_date:${before}`)}&group_by=primary_topic.id`,
    opt,
  );
  const hits = (r.group_by || [])
    .filter((g) => inField(topics.get(short(g.key)), rule))
    .sort((a, b) => b.count - a.count);
  return {
    papers: hits.reduce((s, g) => s + g.count, 0),
    most: hits[0]?.key_display_name || null,
    url: `https://openalex.org/${authorId}`,
  };
}
// The other way in: a job in one of the fields, going by the address printed on the paper. "AI" and "lab" have to be whole words.
const has = (list, line) =>
  list.some((x) => (x.length < 4 ? new RegExp(`\\b${x}\\b`, x === 'AI' ? '' : 'i') : new RegExp(x, 'i')).test(line));
export function jobIn(w, rule = RULE) {
  const first = w.authorships?.[0];
  if (!first?.institutions?.length) return null;
  const line = (first.raw_affiliation_strings || []).find((l) => has(rule.jobs.place, l) && has(rule.jobs.field, l));
  return line ? { note: `Works at: ${plain(line)}`, url: first.author?.id || first.institutions[0].id } : null;
}
export async function allTopics(opt) {
  const m = new Map();
  const get = async (f) => {
    for (let page = 1; page < 9; page++) {
      const r = await ask(`https://api.openalex.org/topics?filter=${f}&per-page=100&page=${page}`, opt);
      for (const t of r.results) m.set(short(t.id), t);
      if (page * 100 >= r.meta.count) return;
    }
    console.warn(`There are more topics under ${f} than this reads.`);
  };
  await get(`field.id:${RULE.fields.field.join('|')}`);
  await get(`subfield.id:${RULE.fields.subfield.join('|')}`);
  await get(`id:${RULE.fields.topic.join('|')}`);
  return m;
}

// Labels in, new labels out. One bad line stops the whole lot, so nothing gets in half checked.
export function add(pieces, labels, reader, got, { at: when, version }, rule = RULE) {
  if (!rule.readerNames[reader]) throw new Error(`"${reader}" isn’t one of our readers.`);
  const ids = new Set(pieces.map((p) => p.id));
  const out = structuredClone(labels);
  for (const g of got) {
    if (!ids.has(g.id)) throw new Error(`Nothing with the ID ${g.id} is waiting.`);
    if (!ANSWERS.includes(g.side)) throw new Error(`${g.id}: "${g.side}" isn’t one of ${ANSWERS.join(', ')}.`);
    if (!g.why) throw new Error(`${g.id}: say why in a few words.`);
    out[g.id] = { ...out[g.id], [reader]: { side: g.side, why: plain(g.why), at: when, version } };
  }
  return out;
}

// Pieces turned away before jobs were checked get one more look.
export const OFF_TOPIC = 'Not about AI and consciousness.';
export const REPEAT = 'The same piece is already here.';
const OLD_NO = 'We couldn’t find an earlier paper by this author in the four fields.';
export const NO_STANDING = 'We couldn’t find an earlier paper by this author, or a job, in the four fields.';
const SIDED = ['yes', 'no', 'unsure'];
// Letters from any alphabet, without their accents. It goes by name and not by OpenAlex's ID, because essays don't have one, and somebody with an essay and a paper would count twice.
const sameName = (s) =>
  s
    .normalize('NFD')
    .replace(/[^\p{L} ]/gu, '')
    .toLowerCase()
    .trim()
    .split(/ +/);
export const person = (p) => {
  const n = sameName(p.author);
  return `${n[0]} ${n.at(-1)}`;
};
// The pieces that count: read by every reader, each of them found a view in it, and the newest one for each person.
export function counted(pieces, labels, today, rule = RULE, hidden = []) {
  const seen = new Set();
  const [one, two] = rule.readers;
  return pieces
    .filter(
      (p) =>
        !hidden.includes(p.id) &&
        isFresh(p, today) &&
        rule.readers.every((r) => SIDED.includes(labels[p.id]?.[r]?.side)),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .filter((p) => {
      const k = person(p);
      return !seen.has(k) && seen.add(k);
    })
    .map((p) => {
      const l = labels[p.id];
      return {
        id: p.id,
        sphere: 'experts',
        from: 'experts',
        src: `${p.author}${p.more ? ` and ${p.more === 1 ? 'one other' : `${p.more} others`}` : ''}, ${p.where}`,
        date: p.date,
        side: l[one].side,
        text: p.title,
        url: p.url,
        why: l[one].why,
        by: 'ai',
        job: p.job,
        basis: p.basis,
        standing: p.standing,
        ...(p.paid ? { paid: p.paid } : {}),
        ...(two ? { second: l[two].side, why2: l[two].why } : {}),
      };
    });
}
// What the two readers told each other about the pieces they called differently. It's shown next to the score and never feeds it.
// `talk` holds { "W1": { "lines": [["claude", "…"], ["astra", "…"]], "end": { "claude": "no", "astra": "unsure" } } }.
export function talked(pieces, labels, talk, today, rule = RULE, hidden = []) {
  const [one, two] = rule.readers;
  const side = (p, r) => labels[p.id]?.[r]?.side;
  if (!two) return null;
  const split = pieces.filter(
    (p) => !hidden.includes(p.id) && isFresh(p, today) && side(p, one) && side(p, two) && side(p, one) !== side(p, two),
  );
  const matter = split.filter((p) => rule.readers.some((r) => SIDED.includes(side(p, r))));
  const list = split.filter((p) => talk[p.id]);
  if (!list.length) return null;
  const after = structuredClone(labels);
  for (const p of list) for (const r of rule.readers) after[p.id][r].side = talk[p.id].end[r];
  const mix = (l) => {
    const s = counted(pieces, l, today, rule, hidden).flatMap((i) => [i.side, i.second]);
    return { n: s.length / 2, ...Object.fromEntries(SIDED.map((k) => [k, s.filter((x) => x === k).length / 2])) };
  };
  return {
    split: matter.length,
    small: split.length - matter.length,
    before: mix(labels),
    after: mix(after),
    list: list.map((p) => ({
      id: p.id,
      src: p.author,
      date: p.date,
      text: p.title,
      url: p.url,
      first: rule.readers.map((r) => side(p, r)),
      end: rule.readers.map((r) => talk[p.id].end[r]),
      lines: talk[p.id].lines,
    })),
  };
}
export const waitingFor = (pieces, labels, reader, today, hidden = json('hidden.json', [])) =>
  pieces.filter((p) => !hidden.includes(p.id) && isFresh(p, today) && !labels[p.id]?.[reader]);

// ---------- run it
async function look(today) {
  const from = new Date(Date.parse(today) - WINDOW_DAYS * 864e5).toISOString().slice(0, 10);
  const pieces = json('experts.json', []);
  const out = json('left-out.json', []);
  const checks = json('author-checks.json', {});
  const drop = (id) => {
    const i = out.findIndex((x) => x.id === id);
    if (i >= 0) out.splice(i, 1);
  };
  const known = new Set([...pieces, ...out].filter((x) => x.why !== OLD_NO).map((x) => x.id));
  const skip = (p, why) => {
    drop(p.id);
    out.push({ id: p.id, author: p.author, title: p.title, date: p.date, url: p.url, why });
    known.add(p.id);
  };
  const found = (await papers(from, today)).map((w) => ({
    ...paper(w),
    text: words(w),
    post: jobIn(w),
    doi: (w.doi || '').replace('https://doi.org/', ''),
    isConversation: /10\.64628\//.test(w.doi || ''),
  }));
  const byLink = new Map();
  for (const f of RULE.search.feeds)
    for (const e of essays(await ask(`https://theconversation.com/topics/${f}/articles.atom`, { as: 'text' })))
      if (e.date >= from) byLink.set(e.id, e);
  let n = 0;
  let topics = null;
  for (const p of [...byLink.values(), ...found]
    .filter((x) => !known.has(x.id))
    .sort((a, b) => b.date.localeCompare(a.date))) {
    if (known.has(p.id)) continue;
    const { text, doi, isConversation, post, ...keep } = p;
    const twin = [...pieces, ...out].find(
      (x) => x.id !== p.id && person(x) === person(p) && x.title.toLowerCase() === p.title.toLowerCase(),
    );
    if (twin) {
      skip(keep, REPEAT);
      continue;
    }
    if (!onTopic(p.title, text)) {
      skip(keep, OFF_TOPIC);
      continue;
    }
    if (!/^https:\/\//.test(p.url)) {
      skip(keep, 'No working free link.');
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
      skip(keep, check ? check.why : p.authorId ? NO_STANDING : 'Nobody’s checked this author yet.');
      continue;
    }
    // OpenAlex gives an essay's DOI. Crossref knows the page it leads to.
    if (!text) keep.basis = 'title';
    if (isConversation) {
      keep.url = (await ask(`https://api.crossref.org/works/${doi}`)).message.resource.primary.URL.replace(
        /^http:/,
        'https:',
      );
      keep.basis = 'whole article';
    }
    drop(p.id);
    pieces.push({ ...keep, standing: s });
    known.add(p.id);
    n++;
  }
  const keepDays = (x) => Date.parse(x.date) > Date.parse(today) - 400 * 864e5;
  const order = (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);
  save('experts.json', pieces.filter(keepDays).sort(order));
  save('left-out.json', out.filter(keepDays).sort(order));
  const reads = json('reads.json', {});
  reads.experts = { ...reads.experts, looked: new Date().toISOString().slice(0, 16) + 'Z' };
  save('reads.json', reads);
  console.log(
    `${found.length + byLink.size} found, ${n} new ones passed the check on their author, ${out.length} left out so far`,
  );
}

// The words of an essay's page, without the menus around them.
export const body = (html) =>
  plain(
    (html.split(/itemprop="articleBody"[^>]*>/)[1] || '').split(
      /<\/article>|<footer|class="content-(?:topics|partners|disclosure)/,
    )[0],
  );
// A paper's abstract, or a whole essay from The Conversation. Fetched again each time, so nobody else's words sit in this repo.
export async function text(p) {
  if (p.id.startsWith('tc-')) return body(await ask(p.url, { as: 'text' }));
  const w = await ask(`https://api.openalex.org/works/${p.id}?select=doi,abstract_inverted_index`);
  return p.basis === 'whole article' ? body(await ask(p.url, { as: 'text' })) : words(w);
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [mode, reader, file] = process.argv.slice(2);
  const today = process.env.TODAY || new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  if (mode === '--words') {
    const out = [];
    for (const p of waitingFor(json('experts.json', []), json('labels.json', {}), reader, today))
      out.push({
        id: p.id,
        author: p.author,
        job: p.job,
        date: p.date,
        title: p.title,
        basis: p.basis,
        words: await text(p),
      });
    console.log(JSON.stringify(out, null, 1));
  } else if (mode === '--add') {
    const labels = add(
      json('experts.json', []),
      json('labels.json', {}),
      reader,
      JSON.parse(fs.readFileSync(file, 'utf8')),
      { at: today, version: json('method.json').version },
    );
    const reads = json('reads.json', {});
    save('labels.json', labels);
    reads.experts = { ...reads.experts, read: today };
    save('reads.json', reads);
    console.log(`${Object.keys(labels).length} read so far`);
  } else {
    await look(today);
    for (const r of RULE.readers)
      console.log(`${waitingFor(json('experts.json', []), json('labels.json', {}), r, today).length} waiting for ${r}`);
  }
}
