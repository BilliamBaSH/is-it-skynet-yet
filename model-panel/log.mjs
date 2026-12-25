// The record of a run. One line for every answer, failed try and change of setup, added the moment it happens and never rewritten.
// Each line carries the fingerprint of the line before it, so a line that's changed, moved or taken out breaks the chain.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const sha = (x) => crypto.createHash('sha256').update(x).digest('hex');
export const fileSha = (f) => sha(fs.readFileSync(f));
export const textSha = (f) => sha(fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')); // the same on Windows and in Git

// Keys are taken out before anything is written, whatever a lab or a model sends back.
const LOOKS = /\b(?:sk-[\w-]{16,}|xai-\w{16,}|AIza[\w-]{30,}|AQ\.[\w-]{30,}|gsk_\w{20,})/g;
const secrets = () => Object.entries(process.env).filter(([k, v]) => /(_KEY|_TOKEN|_SECRET)$/.test(k) && v.length >= 8).map(([, v]) => v);
export const clean = (t) => secrets().reduce((s, k) => s.split(k).join('[key removed]'), t).replace(LOOKS, '[key removed]');
export const hasKey = (t) => clean(t) !== t;

const START = '0'.repeat(64), TAIL = /,"sha":"([0-9a-f]{64})"}$/;
export function readLog(file) {
  const records = [], problems = [], raw = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const lines = raw.split('\n'), end = lines.pop();
  if (end) lines.push(end);
  let prev = START, torn = false;
  lines.forEach((l, n) => {
    let r; try { r = JSON.parse(l); } catch { /* handled below */ }
    if (!r) {
      let next; try { next = JSON.parse(lines[n + 1]); } catch { /* none */ }
      if (n === lines.length - 1 && end) torn = true; else if (!next?.torn) problems.push(`Line ${n + 1} of the log can’t be read.`);
      return;
    }
    const s = TAIL.exec(l)?.[1];
    if (!s || sha(l.replace(TAIL, '}')) !== s) problems.push(`Line ${n + 1} of the log was changed after it was saved.`);
    else if (r.prev !== prev) problems.push(`Something is missing or out of order in the log just before line ${n + 1}.`);
    prev = s || prev; records.push({ ...r, line: n + 1 });
  });
  return { records, problems, torn, noNewline: !!end };
}

export class Log {
  constructor(file) {
    this.file = file;
    const r = readLog(file);
    if (r.problems.length) throw new Error(`${r.problems[0]} Nothing more is added to a damaged log. Make a new run.`);
    this.records = r.records; this.i = r.records.at(-1)?.i ?? 0; this.prev = r.records.at(-1)?.sha ?? START;
    if (r.noNewline) fs.appendFileSync(file, '\n');
    if (r.torn) this.add('note', { torn: true, what: 'The script stopped while writing the line above. That answer is asked again.' });
  }
  add(kind, data) {
    const body = clean(JSON.stringify({ i: ++this.i, at: new Date().toISOString(), kind, ...data, prev: this.prev })), s = sha(body), line = `${body.slice(0, -1)},"sha":"${s}"}`;
    const f = fs.openSync(this.file, 'a'); try { fs.writeSync(f, line + '\n'); fs.fsyncSync(f); } finally { fs.closeSync(f); }
    this.prev = s; const rec = JSON.parse(line); this.records.push(rec); return rec;
  }
}

// The answers that count: everything except sessions that were started over, which stay in the log with the reason.
export function answers(records) {
  const redo = {}; for (const r of records) if (r.kind === 'redo') redo[r.session] = r.i;
  return records.filter((r) => r.kind === 'answer' && !(r.i < redo[r.session]));
}
export const cell = (c) => [c.session, c.model, c.condition, c.step].join('|');

// Two scripts writing to one run would tangle its log.
export function lock(dir) {
  const f = path.join(dir, 'busy'), mine = String(process.pid);
  try { fs.writeFileSync(f, mine, { flag: 'wx' }); } catch {
    const pid = +fs.readFileSync(f, 'utf8'); let alive = false; try { process.kill(pid, 0); alive = pid !== process.pid; } catch { /* it's gone */ }
    if (alive) throw new Error('This run is already open in another window. Close that one first.');
    fs.writeFileSync(f, mine);
  }
  return () => fs.rmSync(f, { force: true });
}
