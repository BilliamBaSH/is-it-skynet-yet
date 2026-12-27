// Keeps track of which papers in dataset/papers.csv an AI has read, and writes dataset/sorted.csv.
//   node math/dataset.mjs                           writes sorted.csv again
//   node math/dataset.mjs --add claude read.json    saves one reader's calls, like { "W1": "no" }, then writes sorted.csv
// The sides mean the same as in GUIDE.md. None of this feeds the score.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const at = (p) => new URL('../' + p, import.meta.url);
const LABELS = at('math/data/paper-labels.json');
export const READERS = ['claude', 'astra', 'gemini'];
export const SIDES = ['yes', 'no', 'unsure', 'none', 'off'];
export const TOO_BIG = 24 * 1024 * 1024;
export function rows(text) {
  const [head, ...rest] = text
    .replace(/^\ufeff/, '')
    .trimEnd()
    .split('\r\n')
    .map((l) =>
      [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) =>
        m[1] === undefined ? m[2] : m[1].replaceAll('""', '"'),
      ),
    );
  return rest.map((r) => Object.fromEntries(head.map((k, i) => [k, r[i]])));
}
const cell = (x) => (/[",]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x);
export function merge(labels, reader, got, ids) {
  if (!READERS.includes(reader)) throw new Error(`"${reader}" isn’t one of our readers.`);
  const out = structuredClone(labels);
  for (const [id, side] of Object.entries(got)) {
    if (!ids.has(id)) throw new Error(`${id} isn’t in the dataset.`);
    if (!SIDES.includes(side)) throw new Error(`${id}: "${side}" isn’t one of ${SIDES.join(', ')}.`);
    out[id] = { ...out[id], [reader]: side };
  }
  return out;
}
export const sorted = (papers, labels) =>
  '\ufeff' +
  [
    ['id', 'date', 'title', 'link', ...READERS],
    ...papers
      .filter((p) => labels[p.id])
      .map((p) => [p.id, p.date, p.title, p.link, ...READERS.map((r) => labels[p.id][r] || 'not read')]),
  ]
    .map((r) => r.map(cell).join(','))
    .join('\r\n') +
  '\r\n';
// Where a paper was posted. It goes by the name of the place, so it's a rough split, and a journal isn't a promise that anybody checked it.
export const PLACES = ['journal', 'zenodo', 'other'];
const PRINTED = ['article', 'review', 'book-chapter', 'book', 'conference-paper', 'proceedings-article'];
const ARCHIVE =
  /figshare|philpapers|open science|osf|ssrn|qeios|arxiv|researchgate|preprint|hal$|techrxiv|knowledge commons|dataverse/i;
export const placeOf = (p) =>
  /zenodo/i.test(p.where)
    ? 'zenodo'
    : p.where && PRINTED.includes(p.type) && !ARCHIVE.test(p.where)
      ? 'journal'
      : 'other';
// How far the sorting has got, for the page. With the papers too, it also counts the answers by where they were posted.
export function progress(labels, papers = []) {
  const l = Object.values(labels);
  const of = (r) => l.filter((x) => x[r]);
  // Neither "none" nor "off" is an answer about today's AI, so the page also counts how often they agree with those two as one.
  const side = (x) => (x === 'off' ? 'none' : x);
  const same = (l, f = (x) => x) => l.filter((x) => new Set(x.map(f)).size === 1).length;
  // Most papers have no answer in them, so two AIs match a lot just by both finding nothing. "found" is how many had an answer according to at least one of them, and "foundSame" is how many of those they agreed on.
  const over = (who) => {
    const t = l.filter((x) => who.every((r) => x[r])).map((x) => who.map((r) => x[r]));
    const hit = t.filter((x) => x.some((s) => side(s) !== 'none'));
    return {
      who,
      both: t.length,
      agreed: same(t),
      agreedOnSide: same(t, side),
      found: hit.length,
      foundSame: same(hit),
    };
  };
  const pairs = READERS.flatMap((a, i) => READERS.slice(i + 1).map((b) => over([a, b]))).filter((p) => p.both);
  const all = over(READERS);
  const at = papers.filter((p) => labels[p.id]).map((p) => [placeOf(p), labels[p.id]]);
  const tally = (l, r) => ({
    reader: r,
    ...Object.fromEntries(['yes', 'no', 'unsure'].map((s) => [s, l.filter((x) => x[r] === s).length])),
  });
  const places = PLACES.map((key) => {
    const l = at.filter((x) => x[0] === key).map((x) => x[1]);
    return { key, n: l.length, readers: READERS.filter((r) => of(r).length).map((r) => tally(l, r)) };
  });
  return {
    done: l.length,
    pairs,
    ...(papers.length ? { places } : {}),
    ...(all.both ? { all } : {}),
    readers: READERS.filter((r) => of(r).length).map((r) => ({
      reader: r,
      n: of(r).length,
      ...Object.fromEntries(SIDES.map((s) => [s, of(r).filter((x) => x[r] === s).length])),
    })),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [mode, reader, file] = process.argv.slice(2);
  const papers = rows(fs.readFileSync(at('dataset/papers.csv'), 'utf8'));
  let labels = JSON.parse(fs.readFileSync(LABELS, 'utf8'));
  if (mode === '--add')
    labels = merge(labels, reader, JSON.parse(fs.readFileSync(file, 'utf8')), new Set(papers.map((p) => p.id)));
  const text = sorted(papers, labels);
  if (Buffer.byteLength(text) > TOO_BIG) throw new Error('sorted.csv is too big for the host.');
  fs.writeFileSync(LABELS, JSON.stringify(labels, null, 0).replaceAll('},', '},\n') + '\n');
  fs.writeFileSync(at('dataset/sorted.csv'), text);
  console.log(`${Object.keys(labels).length} papers sorted, ${papers.length} in all`);
}
