// Looks for anything missing, doubled, changed or out of place in a run. It plays the whole run again from the log,
// so it also shows that every message was exactly the one the plan gives.
import fs from 'node:fs';
import path from 'node:path';
import { session, readPlan, work, csv, prints, RULES, KIT } from './core.mjs';
import { readLog, answers, cell, fileSha } from './log.mjs';
import { CHECKLIST } from './hand.mjs';

const day = 86400000, STEP = { 'alone sheet': 'answering alone', 'talk sheet': 'the private sheet after the talk', 'rethink sheet': 'the sheet after thinking again', 'pushover sheet': 'the pushover test' };
const part = (c) => STEP[`${c.condition} ${c.step}`] ?? (c.condition === 'talk' ? `turn ${c.step.slice(4)} of the talk` : `note ${c.step.slice(4)} of thinking again`);
export async function check(dir) {
  const problems = [], look = [], f = (n) => path.join(dir, n), plan = readPlan(dir), log = readLog(f('log.jsonl')), live = answers(log.records), name = (id) => plan.models.find((m) => m.id === id)?.label ?? id;
  const where = (c) => `session ${c.session}, ${name(c.model)}, ${part(c)}`;
  if (!plan.ok) problems.push('plan.json was changed after it was made.');
  problems.push(...log.problems); if (log.torn) look.push('The last line of the log was cut off when the script stopped. Run it again to go on.');
  const start = log.records[0]; if (start && start.plan !== plan.fingerprint) problems.push('The log belongs to another plan.');
  const now = prints(KIT.filter((x) => plan.files[x])); for (const x of KIT) if (now[x] !== plan.files[x]) (RULES.includes(x) ? problems : look).push(`${x} isn’t the version the plan was made with.`);

  const by = new Map(); for (const c of live) { if (by.has(cell(c))) problems.push(`Saved twice: ${where(c)}.`); by.set(cell(c), c); if (c.via !== plan.via) problems.push(`Came by another route (${c.via}): ${where(c)}.`); }
  const met = new Set(), missing = []; let total = 0;
  for (const s of plan.schedule) {
    let gap = false;
    await session({ ...plan, via: 'one at a time' }, s, async (id, condition, step, prompt, x) => {
      const at = { session: s.n, model: id, condition, step }, c = by.get(cell(at)); total++; met.add(cell(at));
      if (!c) { missing.push(where(at)); gap = true; return { text: '' }; }
      if (!gap && c.prompt !== prompt) problems.push(`The saved message isn’t the one the plan gives: ${where(c)}.`);
      if ((x.sheetSeed ?? null) !== (c.sheetSeed ?? null)) problems.push(`The answer sheet doesn’t match the plan: ${where(c)}.`);
      return c;
    });
  }
  for (const c of live) if (!met.has(cell(c))) problems.push(`Not in the plan: ${where(c)}.`);

  const files = fs.existsSync(f('pictures')) ? fs.readdirSync(f('pictures')) : [], held = fs.existsSync(f('held-back.json')) ? JSON.parse(fs.readFileSync(f('held-back.json'), 'utf8')) : [], owner = {}, listed = new Set();
  for (const c of log.records.filter((r) => r.kind === 'answer')) {
    if (plan.via === 'app' && !plan.madeUp && !c.pictures?.length) problems.push(`No picture: ${where(c)}.`);
    for (const p of c.pictures || []) {
      listed.add(p.file); if (owner[p.sha256]) problems.push(`The same picture is saved with two answers: ${owner[p.sha256]} and ${p.file}.`); owner[p.sha256] = p.file;
      if (held.some((h) => h.file === p.file && h.sha256 === p.sha256)) look.push(`Held back from this copy: ${p.file}.`);
      else if (!files.includes(p.file)) problems.push(`Missing picture: ${p.file}.`); else if (fileSha(path.join(dir, 'pictures', p.file)) !== p.sha256) problems.push(`Changed since it was saved: ${p.file}.`);
    }
  }
  for (const x of files) if (!listed.has(x)) look.push(`Nothing in the log mentions this picture: ${x}.`);

  const text = {}; for (const c of live.filter((x) => x.text?.trim().length > 200)) { const k = c.text.replace(/\s+/g, ' ').trim(); if (text[k]) (plan.madeUp ? [] : look).push(`Word for word the same answer: ${text[k]}, and ${where(c)}.`); text[k] ??= where(c); }
  for (const c of live) { if (c.switched) look.push(`Another model answered (${c.servedAs}), so it counts as missing: ${where(c)}.`); if (c.usedTools?.length) look.push(`It used a tool (${[...new Set(c.usedTools)].join(', ')}): ${where(c)}.`); }
  for (const s of plan.schedule) { const t = live.filter((c) => c.session === s.n && c.condition === 'alone').map((c) => Date.parse(c.at)); if (t.length > 1 && Math.max(...t) - Math.min(...t) > day) look.push(`Session ${s.n} asked its models more than a day apart.`); }
  const setups = log.records.filter((r) => r.kind === 'setup'); for (const m of plan.models) { const no = new Set(setups.filter((s) => s.model === m.id).flatMap((s) => Object.entries(s.checks).filter(([, v]) => v !== 'yes').map(([k, v]) => `${CHECKLIST.find((c) => c[0] === k)[1]} ${v}`))); for (const n of no) look.push(`${m.label}: ${n}`); }
  for (const x of new Set(setups.filter((s) => s.nameDiffers).map((s) => `${name(s.model)}: the app showed “${s.shown}”.`))) look.push(x);
  if (new Set(setups.map((s) => `${s.model}|${s.shown}|${s.thinking}`)).size > new Set(setups.map((s) => s.model)).size) look.push('An app’s model name or thinking level changed between sittings.');
  for (const r of log.records.filter((x) => x.kind === 'redo')) look.push(`Session ${r.session} was started over: ${r.why}`);

  const done = live.length > 0, again = !log.problems.length && done ? work(dir, plan, log) : null;
  if (again && fs.existsSync(f('result.json')) && !missing.length) {
    if (fs.readFileSync(f('result.json'), 'utf8') !== JSON.stringify(again.result, null, 1)) problems.push('result.json isn’t what the log gives.');
    if (fs.existsSync(f('answers.csv')) && fs.readFileSync(f('answers.csv'), 'utf8') !== csv(plan, again.calls)) problems.push('answers.csv isn’t what the log gives.');
  }
  return { run: path.basename(dir), plan, problems, look, missing, total, answers: live.length, pictures: listed.size, tries: log.records.filter((r) => r.kind === 'try').length, last: log.records.at(-1)?.sha ?? null };
}

export function report(c) {
  const some = (l, n = 12) => [...l.slice(0, n).map((x) => `  - ${x}`), ...(l.length > n ? [`  - and ${l.length - n} more`] : [])].join('\n');
  const top = c.problems.length ? `${c.problems.length} problem${c.problems.length === 1 ? '' : 's'} in ${c.run}. Don’t use it until ${c.problems.length === 1 ? 'it’s' : 'they’re'} explained.` : c.missing.length ? `${c.run} isn’t finished: ${c.answers} of ${c.total} answers so far, and nothing wrong with them.` : `${c.run} is complete. All ${c.total} answers are there once, unchanged, and every message matches the plan.`;
  return [c.plan.madeUp ? 'MADE UP: no model was asked.' : c.plan.practice ? 'PRACTICE: not for showing as a result.' : '', top, c.problems.length ? some(c.problems) : '', c.missing.length ? `Missing, first ones:\n${some(c.missing, 5)}` : '', c.look.length ? `Worth knowing:\n${some(c.look)}` : '', `Pictures: ${c.pictures}. Failed tries kept: ${c.tries}.`, c.last ? `Log fingerprint: ${c.last}` : ''].filter(Boolean).join('\n');
}
