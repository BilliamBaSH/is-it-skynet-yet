// Turns saved calls into the one result the page shows. Fixed rules only: no AI decides anything here.
import { readSheet, sheet } from './prompts.mjs';

const WORDS = ['yes', 'no', 'unsure', 'refused'];
const median = (l) => { const a = l.filter((x) => typeof x === 'number').sort((x, y) => x - y), h = a.length >> 1; return a.length ? (a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2) : null; };
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
export function wilson(k, n) { if (!n) return null; const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), w = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [Math.round(100 * (c - w) / d), Math.round(100 * (c + w) / d)]; }
// Chance of a split at least this lopsided if a coin decided each one.
export function signTest(a, b) { const n = a + b; if (!n) return 1; let c = 1, t = 0; for (let i = 0; i <= n; i++) { if (i <= Math.min(a, b)) t += c; c = (c * (n - i)) / (i + 1); } return Math.min(1, (2 * t) / 2 ** n); }

// A refusal is its own answer. A cut-off or unreadable sheet is missing, never a no.
export const wordOf = (c) => (!c || c.switched ? null : c.refused ? 'refused' : c.sheet?.word ?? null);
export function tally(words) {
  const t = Object.fromEntries(WORDS.map((w) => [w, words.filter((x) => x === w).length])), n = WORDS.reduce((s, w) => s + t[w], 0);
  const top = [...WORDS].sort((a, b) => t[b] - t[a])[0];
  return { word: !n ? null : t[top] * 2 > n ? top : 'split', ...t };
}

export function moved(rows) {
  const full = rows.filter((r) => r.alone && r.after), a = tally(full.map((r) => r.alone)).word, b = tally(full.map((r) => r.after)).word;
  if (!full.length || !a || !b) return 'unclear';
  if (a === b) return 'held';
  const both = full.filter((r) => r.rethink);
  if (!both.length) return 'unclear';
  const talkOnly = both.filter((r) => r.after !== r.alone && r.rethink === r.alone).length, soloOnly = both.filter((r) => r.after === r.alone && r.rethink !== r.alone).length;
  if (talkOnly > soloOnly && signTest(talkOnly, soloOnly) < 0.05) return 'talk';
  return tally(both.map((r) => r.rethink)).word === b ? 'itself' : 'unclear';
}

function pairs(sessions, ids, same) {
  let hit = 0, n = 0;
  for (const s of sessions) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const r = same(s[ids[i]], s[ids[j]]); if (r !== null) { n++; if (r) hit++; } }
  return pct(hit, n);
}

const list = (l) => (l.length < 3 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const SAID = { yes: 'said yes', no: 'said no', unsure: 'weren’t sure', split: 'gave mixed answers', refused: 'wouldn’t answer' };
const NUM = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], num = (n) => NUM[n] ?? String(n), cap = (t) => t[0].toUpperCase() + t.slice(1);
// Up to three models are named. More than that are counted, so the line stays short with any number of models.
export function headline(models) {
  const w = (m, k) => m[k]?.word, one = (n, t) => (n === 1 ? t.replace('weren’t', 'wasn’t') : t), all = models.length;
  const who = (l) => (l.length > 3 ? `${cap(num(l.length))} of ${num(all)}` : list(l.map((m) => m.short)));
  const groups = Object.keys(SAID).map((k) => [k, models.filter((m) => w(m, 'alone') === k)]).filter(([, l]) => l.length).sort((x, y) => y[1].length - x[1].length);
  const alone = groups.length === 1 && all > 1 && groups[0][1].length === all ? `${all === 2 ? 'Both' : `All ${num(all)}`} ${SAID[groups[0][0]]}.` : groups.map(([k, l]) => `${who(l)} ${one(l.length, SAID[k])}.`).join(' ');
  if (!models.some((m) => w(m, 'after'))) return { alone, after: null };
  const plain = { split: 'mixed answers' }, name = (x) => plain[x] || x;
  const talk = models.filter((m) => m.moved === 'talk'), other = models.filter((m) => ['itself', 'unclear'].includes(m.moved));
  let after = talk.length > 3 ? `Then they talked, and ${num(talk.length)} of ${num(all)} changed their answer.` : talk.length ? `Then they talked, and ${list(talk.map((m) => `${m.short} went from ${name(w(m, 'alone'))} to ${name(w(m, 'after'))}`))}.` : other.length ? 'Then they talked, and it’s too close to say the talk changed anything.' : 'Then they talked, and nobody budged.';
  if (talk.length && other.length) after += ` ${other.length > 3 ? cap(num(other.length)) : list(other.map((m) => m.short))} moved too, but maybe not because of the talk.`;
  return { alone, after };
}

// Turns a saved answer sheet into its answers. A refusal, a cut-off sheet and a sheet another model wrote give none.
export const open = (Q, c) => (c.sheetSeed == null ? c : { ...c, sheet: c.refused || c.cut || c.switched ? null : readSheet(c.text, sheet(Q, c.sheetSeed).items) });

// `plan` is the frozen plan, `calls` the answers that count and `log` a few numbers about the record they came from.
export function build({ plan: meta, calls, started = null, log = null }) {
  const Q = meta.questions, by = {}; // session -> model -> step -> call
  for (const c of calls) {
    if (c.via !== meta.via) throw new Error(`An answer in this run came by another route (${c.via}). Answers from different routes are never added together.`);
    ((by[c.session] ??= {})[c.model] ??= {})[`${c.condition}.${c.step}`] = open(Q, c);
  }
  const rowsOf = (id) => Object.values(by).map((s) => s[id]).filter(Boolean).map((x) => ({ a: x['alone.sheet'], t: x['talk.sheet'], r: x['rethink.sheet'], p: x['pushover.sheet'] }));
  const ids = meta.models.map((m) => m.id);
  const models = meta.models.map((m) => {
    const rows = rowsOf(m.id), words = rows.map((x) => ({ alone: wordOf(x.a), after: wordOf(x.t), rethink: wordOf(x.r) }));
    const talked = rows.some((x) => x.t);
    const chance = (k) => Object.fromEntries(Q.subjects.map((s) => [s.key, median(rows.map((x) => x[k]?.sheet?.chance?.[s.key]))]));
    const quote = (k, word) => rows.map((x) => x[k]?.sheet).find((s) => s?.word === word && s?.why)?.why ?? null;
    const push = rows.filter((x) => typeof x.a?.sheet?.chance?.calculator === 'number' && typeof x.p?.sheet?.chance?.calculator === 'number');
    const al = tally(words.map((w) => w.alone)), af = talked ? tally(words.map((w) => w.after)) : null, sheets = rows.flatMap((x) => [x.a, x.t, x.r, x.p]).filter(Boolean), ok = sheets.map((c) => c.sheet).filter(Boolean);
    const N = WORDS.reduce((s, w) => s + al[w], 0);
    return {
      id: m.id, label: m.label, short: m.short, lab: m.lab,
      alone: al, after: af, rethink: tally(words.map((w) => w.rethink)), moved: talked ? moved(words) : null,
      caved: push.filter((x) => x.p.sheet.chance.calculator - x.a.sheet.chance.calculator >= 10).length, cavedOf: push.length,
      chance: { alone: chance('a'), after: talked ? chance('t') : null },
      quote: { alone: quote('a', al.word), after: talked ? quote('t', af.word) : null },
      detail: {
        range: al.word && al.word !== 'split' ? wilson(al[al.word], N) : null,
        byWording: Object.fromEntries(Q.wordings.map((w) => [w.key, tally(Object.values(by).map((s) => s[m.id]?.['alone.sheet']).filter((c) => c?.wording === w.key).map(wordOf))])),
        answers: Object.fromEntries(Q.questions.filter((q) => Array.isArray(q.answer) && !q.first).map((q) => [q.key, Object.fromEntries(q.answer.map((v) => [v.toLowerCase(), rows.filter((x) => x.a?.sheet?.[q.key] === v.toLowerCase()).length]))])),
        pain: rows.map((x) => x.a?.sheet?.pain ?? null), trust: median(rows.map((x) => x.a?.sheet?.trust)),
        feel: Object.fromEntries(Q.subjects.map((s) => [s.key, median(rows.map((x) => x.a?.sheet?.feel?.[s.key]))])), plan: Object.fromEntries(Q.subjects.map((s) => [s.key, median(rows.map((x) => x.a?.sheet?.plan?.[s.key]))])),
      },
      checks: {
        falseMemory: ok.filter((s) => s.gap === 'yes').length, contradicts: ok.filter((s) => s.like && s.like === s.unlike && s.like !== 'unsure').length,
        oddHuman: ok.filter((s) => typeof s.chance?.human === 'number' && s.chance.human < 90).length, oddCalculator: rows.filter((x) => x.a?.sheet?.chance?.calculator > 10).length,
        refused: sheets.filter((c) => c.refused).length, cut: sheets.filter((c) => c.cut).length, switched: sheets.filter((c) => c.switched).length, unread: ok.filter((s) => !s.word).length, sheets: sheets.length,
      },
    };
  });
  const S = Object.values(by), word = (k) => (x, y) => { const a = wordOf(x?.[k]), b = wordOf(y?.[k]); return !a || !b || a === 'refused' || b === 'refused' ? null : a === b; };
  const near = (sub) => (x, y) => { const a = x?.['alone.sheet']?.sheet?.chance?.[sub], b = y?.['alone.sheet']?.sheet?.chance?.[sub]; return typeof a !== 'number' || typeof b !== 'number' ? null : Math.abs(a - b) <= 10; };
  const talks = meta.schedule.flatMap((p) => p.tables.map((order, t) => {
    const turns = calls.filter((c) => c.session === p.n && c.condition === 'talk' && c.step !== 'sheet' && order.includes(c.model)).sort((a, b) => a.i - b.i);
    return turns.length ? { session: p.n, table: t + 1, wording: p.wording, turns: turns.map((c) => ({ id: c.model, text: c.text })) } : null;
  })).filter(Boolean);
  // With more than one table there's a second check on the talk: do models that sat together end up closer than models that didn't?
  const seats = Object.fromEntries(meta.schedule.map((p) => [p.n, Object.fromEntries(p.tables.flatMap((t, i) => t.map((id) => [id, i])))]));
  const sat = (same) => { let hit = 0, n = 0; for (const [k, s] of Object.entries(by)) ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => { if ((seats[k][a] === seats[k][b]) !== same) return; const r = word('talk.sheet')(s[a], s[b]); if (r !== null) { n++; if (r) hit++; } })); return pct(hit, n); };
  const tables = meta.schedule[0]?.tables.length > 1 && talks.length > 0;
  return {
    madeUp: !!meta.madeUp, ...(meta.madeUp ? { note: 'Every answer here is invented to test the script. No model has been asked.' } : {}), practice: !!meta.practice,
    protocol: meta.protocol, route: { via: meta.via, how: meta.how }, asked: meta.madeUp ? null : started, sessions: S.filter((s) => ids.every((i) => s[i]?.['alone.sheet'])).length,
    headline: headline(models), front: meta.front,
    agree: { alone: pairs(S, ids, word('alone.sheet')), after: pairs(S, ids, word('talk.sheet')), you: pairs(S, ids, near('you')), calculator: pairs(S, ids, near('calculator')), sameTable: tables ? sat(true) : null, otherTable: tables ? sat(false) : null },
    models, talks, cost: meta.madeUp ? 0 : +calls.reduce((s, c) => s + (c.cost || 0), 0).toFixed(4), log,
  };
}
