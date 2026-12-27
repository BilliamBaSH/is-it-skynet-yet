// Every sorted paper in a small file, for the page where people pick how far back to look, where it was posted and whose reading to go by.
// Papers that are also expert or superintelligence pieces stay out for now, labels and all, because a person is still reading those blind. So does any paper with one of their titles inside its own.
import { READERS, placeOf } from './dataset.mjs';

export const CODE = { yes: 'y', unsure: 'u', no: 'n', none: '-', off: 'o' };
export const PLACE = { journal: 'j', zenodo: 'z', other: 'e' };
const plain = (t) =>
  (t || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '');
const address = (u) =>
  (u || '')
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?(www\.)?/, '')
    .replace(/\/$/, '');
export function explorer(papers, labels, pieces) {
  const ids = new Set(pieces.map((x) => x.id));
  const titles = new Set(pieces.map((x) => plain(x.title)).filter((t) => t.length > 8));
  const long = [...titles].filter((t) => t.length >= 30);
  const links = new Set(pieces.map((x) => address(x.url)).filter(Boolean));
  const held = (p) => {
    const title = plain(p.title);
    return (
      ids.has(p.id) ||
      titles.has(title) ||
      long.some((t) => title.includes(t)) ||
      links.has(address(p.link)) ||
      (p.doi && links.has('doi.org/' + p.doi.toLowerCase()))
    );
  };
  // Only papers every AI has read, so the three can be compared.
  const read = papers.filter((p) => labels[p.id] && READERS.every((r) => labels[p.id][r]));
  const kept = read.filter((p) => !held(p));
  const list = kept
    .map((p) => {
      const code = READERS.map((r) => CODE[labels[p.id][r]]).join('');
      // A title is only needed when at least one AI found an answer in the paper.
      return [
        p.date,
        PLACE[placeOf(p)],
        code,
        ...(/[yun]/.test(code)
          ? [
              p.title.replace(/^'(?=[=+\-@])/, ''),
              /^https?:\/\//.test(p.link) ? p.link : '',
              p.where.replace(/ \(.*\)$/, ''),
            ]
          : []),
      ];
    })
    .sort((a, b) => b[0].localeCompare(a[0]));
  return { readers: READERS, held: read.length - kept.length, papers: list };
}
