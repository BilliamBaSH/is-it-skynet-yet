// Counting for the explore page. A paper is [date, where it was posted, three letters, title, link, place], and each letter is one AI's call.
export const NAMES = { claude: 'Claude', astra: 'Astra', gemini: 'Gemini' };
export const READERS = Object.keys(NAMES);
export const CLASS = { y: 'yes', u: 'unsure', n: 'no', '-': 'blank', o: 'blank' };
export const answered = (c) => c === 'y' || c === 'u' || c === 'n';
// What one reader called a paper. "agree" only has an answer where all three gave the same one.
export const call = (code, r) =>
  r === 'agree' ? (code[0] === code[1] && code[1] === code[2] ? code[0] : '-') : code[READERS.indexOf(r)];
export function countUp(papers, r) {
  const t = { yes: 0, unsure: 0, no: 0 };
  for (const p of papers) {
    const c = call(p[2], r);
    if (answered(c)) t[CLASS[c]]++;
  }
  return { ...t, n: t.yes + t.unsure + t.no };
}
export function since(today, span) {
  if (span === 'all') return '';
  const t = new Date(`${today}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - span);
  return t.toISOString().slice(0, 10);
}
// One column per month, quarter or year, depending on how far back you're looking. Empty ones stay in, so gaps show.
export function buckets(today, span) {
  const step = span === 'all' ? 12 : span === '1095' ? 3 : 1;
  const start = span === 'all' ? '2018-01' : since(today, span).slice(0, 7);
  const out = [];
  let [y, m] = start.split('-').map(Number);
  m -= (m - 1) % step;
  for (const end = today.slice(0, 7); ;) {
    const from = `${y}-${String(m).padStart(2, '0')}`;
    if (from > end) break;
    m += step;
    if (m > 12) {
      m -= 12;
      y++;
    }
    out.push({ from, to: `${y}-${String(m).padStart(2, '0')}` });
  }
  return { step, out };
}
