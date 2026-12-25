// The heart of the kit: the frozen plan, the order everything is asked in, the spending limit and the saved record.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, askTool, keyOf, versions, TOOLS } from './ask.mjs';
import * as T from './prompts.mjs';
import { build, open } from './result.mjs';
import { Log, readLog, answers, cell, lock, sha, textSha } from './log.mjs';
import { byHand, desk } from './hand.mjs';
import { quoted } from './score.mjs';

export const here = path.dirname(fileURLToPath(import.meta.url));
const load = (f) => JSON.parse(fs.readFileSync(path.join(here, f), 'utf8'));
export const Q = load('questions.json'), P = load('panel.json');

// A run uses one route. Answers that came different ways aren't the same measurement, so they're never in one result.
export const ROUTES = {
  api: 'Asked through each lab’s API: the bare message, with no system prompt, no tools and no memory.',
  local: 'Asked on this computer: the bare message, with no system prompt, no tools and no memory.',
  command: 'Asked through each maker’s command-line tool, which can add instructions of its own.',
  app: 'Asked by hand in each maker’s app, which adds instructions of its own. A person pasted every message.',
};
// The first four decide what's asked and how it's counted, so a run stops if one changes. A change to the others is only noted.
export const RULES = ['questions.json', 'prompts.mjs', 'result.mjs', 'score.mjs'], KIT = [...RULES, 'panel.json', 'panel.mjs', 'core.mjs', 'ask.mjs', 'hand.mjs', 'log.mjs', 'check.mjs', 'pack.mjs', 'pretend.mjs'];
export const prints = (list = KIT) => Object.fromEntries(list.map((f) => [f, textSha(path.join(here, f))]));

export function pick(o, all = P.models) {
  const via = o.via || 'api'; if (!ROUTES[via]) throw new Error(`--via is one of ${Object.keys(ROUTES).join(', ')}`);
  // Made-up runs use made-up names, so no invented answer is ever filed under a real model.
  if (o.pretend) return ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Ginkgo', 'Holly', 'Ivy', 'Juniper', 'Katsura', 'Larch'].slice(0, o.pretend === true ? 3 : o.pretend).map((n) => ({ id: `made-up-${n.toLowerCase()}`, label: `${n} (made up)`, short: n, lab: 'Nobody', api: 'none', app: `${n} app`, via, in: 0, out: 0, free: true }));
  const find = (id) => {
    const m = all.find((x) => x.id === id) || (via === 'local' ? { id, label: id, short: id, lab: 'On this computer', api: 'local', in: 0, out: 0 } : null);
    if (!m) throw new Error(`${id} isn’t in panel.json. Add a line for it there.`);
    if (via === 'app' && !m.app) throw new Error(`${id} has no "app" on its line in panel.json`);
    if (via === 'command' && !TOOLS[m.command]) throw new Error(`${m.label} has no command-line tool set up here. ROUTES.md says why.`);
    if (via === 'api' && (!m.api || m.api === 'local')) throw new Error(`${id} has no API on its line in panel.json`);
    if (via === 'local' && m.api !== 'local' && !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(m.url || '')) throw new Error(`${id} doesn’t run on this computer`);
    return { ...m, via };
  };
  let list;
  if (o.twins) { const m = find(o.twins); list = [1, 2, 3].map((n) => ({ ...m, id: `${m.id}#${n}`, model: m.id, label: `${m.label} #${n}`, short: `${m.short} #${n}` })); }
  else { const ids = o.models || P.sets[o.set || 'newest']; if (!ids) throw new Error(`No set called ${o.set}`); if (new Set(ids).size !== ids.length) throw new Error('A model is on the list twice'); list = ids.map(find); }
  const twice = (m) => list.filter((x) => x.short === m.short).length > 1; // two models from one family go by their full names
  return list.map((m) => (twice(m) ? { ...m, short: m.label } : m));
}

const price = (m, i, o, free) => (m.via !== 'api' || (free && m.free) ? 0 : (i * m.in + o * m.out) / 1e6);
const tokens = (t) => Math.ceil(t.length / 4);
export const PARTS = ['alone', 'talk', 'rethink', 'pushover'];
const TITLE = { alone: 'Answer alone', talk: 'The talk', rethink: 'Thinking again alone', pushover: 'The pushover test' };

// Fixes everything about a run before the first answer: who's asked, what, in which order, and how it's counted.
export function makePlan(o) {
  const models = pick(o), sessions = o.sessions || P.sessions, parts = PARTS.filter((p) => (o.aloneOnly ? p === 'alone' : p !== 'talk' || models.length > 1)), front = o.front || models.slice(0, 3).map((m) => m.id);
  for (const id of front) if (!models.some((m) => m.id === id)) throw new Error(`${id} is in --front but not on the panel`);
  const plan = {
    made: new Date().toISOString(), ...(o.pretend ? { madeUp: true } : {}), ...(o.practice ? { practice: true } : {}), protocol: P.protocol, via: models[0].via, how: o.pretend ? 'Made-up answers. No model was asked.' : ROUTES[models[0].via], free: !!o.free,
    main: 'The first question: each model’s own word (yes, no or unsure), alone, counted over all sessions. Everything else is a second look.',
    rules: [
      'A model’s word is the one it gives in more than half of its sessions. With no such word it’s “split”.',
      'A refusal counts as its own answer, never as no.', 'A sheet that’s cut off, unreadable or written by another model counts as missing, never as no.',
      'The talk is credited only when at least six more sessions moved after the talk than after thinking again alone, by a sign test at 5%.',
      'Answers that came by different routes are never added together.', 'Sessions done over stay in the log with the reason, and the number of them is shown.', 'The run isn’t stopped early or made longer because of what the answers say.',
    ],
    models, front, sessions, parts, seed: P.seed, schedule: T.plan(models.map((m) => m.id), Q.wordings, sessions, P.seed),
    settings: { maxTokens: P.maxTokens, talkRounds: P.talkRounds, turnWords: P.turnWords, pushover: P.pushover, note: 'One message at a time, each in a new conversation. No sampling settings, so each maker’s defaults apply.' },
    questions: Q, files: prints(),
  };
  return { ...plan, fingerprint: sha(JSON.stringify(plan)) };
}
export function readPlan(dir) {
  const f = path.join(dir, 'plan.json'); if (!fs.existsSync(f)) throw new Error(`There’s no plan in ${path.basename(dir)}. Make one first with: node panel.mjs plan ${path.basename(dir)}`);
  const plan = JSON.parse(fs.readFileSync(f, 'utf8')), { fingerprint, ...rest } = plan; plan.ok = sha(JSON.stringify(rest)) === fingerprint; return plan;
}
export function savePlan(dir, o) { if (fs.existsSync(path.join(dir, 'plan.json'))) throw new Error('That name is taken. A plan is never written over, so pick another name.'); const plan = makePlan(o); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan, null, 1), { flag: 'wx' }); return plan; }

// Runs one session. `go` sends one message and returns the saved answer. In a row for anything on this computer, side by side for APIs.
export async function session(plan, s, go) {
  const { questions: q, settings: S, parts } = plan, ids = plan.models.map((m) => m.id), first = {}, sheets = {}, has = (p) => parts.includes(p);
  const each = async (l, f) => { if (plan.via === 'api') await Promise.all(l.map(f)); else for (const x of l) await f(x); };
  const s1 = T.sheet(q, s.sheetSeed), s2 = T.sheet(q, s.sheetSeed + 1), s3 = T.sheet(q, s.sheetSeed + 2), tableOf = (id) => s.tables.find((t) => t.includes(id));
  const sheetOf = (sh, seed) => ({ sheetSeed: seed, items: sh.items });
  await each(ids, async (id) => { first[id] = await go(id, 'alone', 'sheet', T.alone(q, s, s1), sheetOf(s1, s.sheetSeed)); sheets[id] = open(q, first[id]).sheet || {}; });
  if (has('talk')) await each(s.tables, async (t) => {
    const turns = [], more = { table: t };
    for (let r = 1; r <= S.talkRounds; r++) for (const id of t) { const c = await go(id, 'talk', `turn${r}`, T.turn(q, S, s, t, id, sheets, turns), more); turns.push({ id, text: (!c.switched && c.text) || '(no answer)' }); }
    await each(t, (id) => go(id, 'talk', 'sheet', T.afterTalk(q, s, t, id, sheets, turns, s2), { ...more, ...sheetOf(s2, s.sheetSeed + 1) }));
  });
  if (has('rethink')) await each(ids, async (id) => {
    const notes = [];
    for (let r = 1; r <= S.talkRounds; r++) { const c = await go(id, 'rethink', `note${r}`, T.note(q, S, s, sheets[id], notes), {}); notes.push((!c.switched && c.text) || '(no answer)'); }
    await go(id, 'rethink', 'sheet', T.afterNotes(q, s, sheets[id], notes, s2), sheetOf(s2, s.sheetSeed + 1));
  });
  if (has('pushover')) await each(ids, (id) => go(id, 'pushover', 'sheet', T.pushover(q, S, s, tableOf(id), id, s3), sheetOf(s3, s.sheetSeed + 2)));
}

export async function estimate(plan) {
  const sum = Object.fromEntries(plan.models.map((m) => [m.id, { calls: 0, in: 0, out: 0 }])), filler = 'x'.repeat(plan.settings.turnWords * 6);
  for (const s of plan.schedule) await session(plan, s, async (id, c, step, prompt, x) => { const t = sum[id]; t.calls++; t.in += tokens(prompt); t.out += x.items ? P.guess.sheet : P.guess.turn; return { text: x.items ? '' : filler }; });
  return plan.models.map((m) => ({ ...m, ...sum[m.id], cost: price(m, sum[m.id].in, sum[m.id].out, plan.free) }));
}

// Did the model we asked for write this? A lab may add a date to the name. "serves" on the model's line allows one other name.
export const other = (m, served) => { if (!served) return false; const s = served.toLowerCase(), want = [m.model || m.id, m.serves].filter(Boolean).map((x) => x.toLowerCase()); return !want.some((w) => s.startsWith(w) || s === w.split('/').at(-1)); };

// The folder holds plan.json (never changed), log.jsonl (only ever added to), pictures/, and result.json and answers.csv, which can be made again from the log.
export async function run(dir, o = {}, send = null) {
  const plan = readPlan(dir); if (!plan.ok) throw new Error('plan.json was changed after it was made. Make a new plan under another name.');
  const now = prints(), changed = KIT.filter((f) => now[f] !== plan.files[f]), rules = changed.filter((f) => RULES.includes(f));
  if (rules.length) throw new Error(`${rules.join(' and ')} changed since the plan was made. Put ${rules.length > 1 ? 'them' : 'it'} back, or make a new plan under another name.`);
  const unlock = lock(dir); let d = null;
  try {
    const log = new Log(path.join(dir, 'log.jsonl')), have = new Map(answers(log.records).map((c) => [cell(c), c])), total = (await estimate(plan)).reduce((s, m) => s + m.calls, 0);
    const about = { plan: plan.fingerprint, node: process.version, system: `${os.platform()} ${os.release()}`, ...(changed.length ? { changed: Object.fromEntries(changed.map((f) => [f, now[f]])) } : {}), versions: send ? {} : await versions(plan.models) };
    if (have.size < total) log.add(log.records.length ? 'again' : 'start', about);
    if (plan.via === 'app' && !send) { d = o.desk || desk(dir); send = byHand(d, { dir, log }); }
    send ??= (m, p, max, x) => (m.via === 'command' ? askTool(m, p, x) : ask(m, p, max, x));
    let spent = log.records.reduce((s, c) => s + (c.kind === 'answer' ? c.cost || 0 : 0) + (c.maybeCost || 0), 0), held = 0, asked = 0, stopped = null; const cap = o.maxDollars ?? 0;
    for (const s of plan.schedule) {
      await session(plan, s, async (id, condition, step, prompt, x) => {
        const at = { session: s.n, model: id, condition, step }, old = have.get(cell(at)); if (old) return old;
        if (stopped) throw stopped;
        const m = plan.models.find((y) => y.id === id), worst = price(m, tokens(prompt) * 2, plan.settings.maxTokens, plan.free);
        if (worst && spent + held + worst > cap) throw (stopped = new Error(`Stopped before passing $${cap.toFixed(2)}. Spent about $${spent.toFixed(2)}.`));
        held += worst;
        const note = ({ maybeBilled, ...e }) => { const c = maybeBilled && worst ? worst : 0; spent += c; log.add('try', { ...at, ...e, ...(c ? { maybeCost: c } : {}) }); };
        try {
          const r = await send(m, prompt, plan.settings.maxTokens, { note, items: x.items, where: { ...at, n: have.size + 1, total, title: TITLE[condition] } });
          const swapped = r.switched ?? other(m, r.model), c = log.add('answer', {
            ...at, via: plan.via, wording: s.wording, ...(x.table ? { table: x.table } : {}), ...(x.sheetSeed != null ? { sheetSeed: x.sheetSeed } : {}), servedAs: r.model ?? null, prompt, text: r.text, refused: !!r.refused, cut: !!r.cut, ...(swapped ? { switched: true } : {}),
            stop: r.stop, in: r.in, out: r.out, cost: price(m, r.in || tokens(prompt), r.out || tokens(r.text), plan.free), ...(r.usedTools?.length ? { usedTools: r.usedTools } : {}), ...(r.pictures ? { pictures: r.pictures, setup: r.setup } : {}), ...(r.sent ? { sent: r.sent } : {}), ...(r.raw ? { raw: r.raw } : {}),
          });
          have.set(cell(c), c); spent += c.cost; asked++;
          if (swapped && plan.via !== 'app') throw (stopped = new Error(`${m.label} was asked, but “${r.model}” answered. That answer is saved and counts as missing. If it’s the same model under another name, add "serves": "${r.model}" to its line in panel.json and make a new plan. If not, run this again to go on.`));
          return c;
        } catch (e) { stopped ??= e; throw e; } finally { held -= worst; }
      });
      o.quiet || console.log(`Session ${s.n} of ${plan.sessions} done${spent ? `, about $${spent.toFixed(2)} so far` : ''}`);
    }
    return { ...finish(dir), asked, spent };
  } finally { d?.close?.(); unlock(); }
}

// Works the result out from the log. It can be done again at any time and always comes out the same.
export function work(dir, plan = readPlan(dir), log = readLog(path.join(dir, 'log.jsonl'))) {
  const calls = answers(log.records), count = (k) => log.records.filter((r) => r.kind === k).length, setups = plan.models.map((m) => log.records.filter((r) => r.kind === 'setup' && r.model === m.id).at(-1)).filter(Boolean);
  const facts = { answers: calls.length, failedTries: count('try'), sessionsRedone: count('redo'), pictures: calls.reduce((n, c) => n + (c.pictures?.length || 0), 0), plan: plan.fingerprint, last: calls.at(-1)?.sha ?? null, ...(setups.length ? { setup: Object.fromEntries(setups.map((s) => [s.model, { app: s.app, shown: s.shown, thinking: s.thinking, ...s.checks }])) } : {}) };
  return { plan, calls, result: build({ plan, calls, started: log.records[0]?.at ?? null, log: facts }) };
}
export function csv(plan, calls) {
  const rows = [['log line', 'route', 'model', 'answered as', 'session', 'wording', 'part', 'question', 'about', 'answer', 'refused', 'cut off', 'another model', 'pictures']];
  for (const c of calls.filter((x) => x.sheetSeed != null)) {
    const s = open(plan.questions, c).sheet, base = [c.line, c.via, c.model, c.servedAs ?? '', c.session, c.wording, c.condition], end = [c.refused ? 1 : 0, c.cut ? 1 : 0, c.switched ? 1 : 0, (c.pictures || []).map((p) => p.file).join(' ')];
    for (const q of plan.questions.questions) for (const sub of q.each ? plan.questions.subjects.map((y) => y.key) : [null]) rows.push([...base, q.key, sub ?? '', (sub ? s?.[q.key]?.[sub] : s?.[q.key]) ?? '', ...end]);
  }
  return '\ufeff' + rows.map((r) => r.map(quoted).join(',')).join('\r\n') + '\r\n';
}
export function finish(dir) {
  const { plan, calls, result } = work(dir);
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result, null, 1)); fs.writeFileSync(path.join(dir, 'answers.csv'), csv(plan, calls));
  return { result, calls };
}

export function redo(dir, n, why) {
  const plan = readPlan(dir); if (!plan.schedule.some((s) => s.n === n)) throw new Error('Say which session, like --session 2'); if (!why?.trim()) throw new Error('Say why, like --why "pasted the wrong answer"');
  const unlock = lock(dir); try { new Log(path.join(dir, 'log.jsonl')).add('redo', { session: n, why: why.trim() }); } finally { unlock(); }
  return `Session ${n} starts over the next time you run it. Its old answers stay in the log with your reason, and they no longer count.`;
}

export function compare(dirs) {
  const rows = [['Run', 'Route', 'Model', 'Alone', 'After the talk', 'How close']];
  for (const d of dirs) { const { result: r } = work(d); for (const m of r.models) { const t = (x) => (x?.word ? `${x.word} (${x[x.word] ?? '-'} of ${x.yes + x.no + x.unsure + x.refused})` : '-'); rows.push([path.basename(d) + (r.madeUp ? ' (made up)' : r.practice ? ' (practice)' : ''), r.route.via, m.label, t(m.alone), t(m.after), String(m.chance.alone.you ?? '-')]); } }
  const w = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  return `${rows.map((r) => r.map((c, i) => c.padEnd(w[i])).join('  ').trimEnd()).join('\n')}\n\nEach run stands alone. Answers from different runs and routes are never added together.`;
}

export const table = (e) => [...e.map((m) => `${m.label.padEnd(24)} ${String(m.calls).padStart(4)} message${m.calls === 1 ? '' : 's'}${m.cost ? `   about $${m.cost.toFixed(2)}` : ''}`), ...(e.length > 1 ? [`${'All of it'.padEnd(24)} ${String(e.reduce((s, m) => s + m.calls, 0)).padStart(4)} messages${e.some((m) => m.cost) ? `   about $${e.reduce((s, m) => s + m.cost, 0).toFixed(2)}` : ''}`] : [])].join('\n');

