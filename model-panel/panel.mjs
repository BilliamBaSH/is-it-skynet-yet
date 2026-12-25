// The model panel. RUN-GUIDE.md has the steps, and README.md says what's where.
//   node panel.mjs pretend                                     a full run on made-up answers, free
//   node panel.mjs plan NAME --via app --models a,b,c          fixes the plan in a dated file. Asks nothing
//   node panel.mjs run NAME                                    starts the run, or carries on where it stopped
//   node panel.mjs check NAME                                  looks for missing, doubled or changed data
//   node panel.mjs pack NAME                                   one zip for a reviewer, without keys
//   node panel.mjs redo NAME --session 2 --why "..."           starts one session over. The old answers stay in the log
//   node panel.mjs compare NAME OTHER                          two runs side by side, never added together
//   node panel.mjs score NAME      people NAME                 sort the written answers, then check the sorting by hand
import fs from 'node:fs';
import path from 'node:path';
import { here, P, readPlan, savePlan, run, finish, redo, compare, estimate, table } from './core.mjs';
import { keyOf } from './ask.mjs';
import { Stop } from './hand.mjs';
import { check, report } from './check.mjs';
import { pack } from './pack.mjs';
import { pretend } from './pretend.mjs';
import { score, people } from './score.mjs';

async function main([verb, ...a]) {
  // PowerShell turns a,b,c into three separate words, so a list runs on until the next --flag.
  const v = (n) => { const i = a.indexOf(n); return i < 0 ? undefined : a[i + 1]; }, has = (n) => a.includes(n), list = (n) => { const i = a.indexOf(n), out = []; if (i < 0) return undefined; for (const x of a.slice(i + 1)) { if (x.startsWith('--')) break; out.push(...x.split(',')); } return out.map((x) => x.trim()).filter(Boolean); }, names = []; for (const x of a) { if (x.startsWith('--')) break; names.push(x); }
  const dirOf = (n) => { if (!n || !/^[\w-]+$/.test(n)) throw new Error('Give the run a name made of letters, numbers and dashes, like first-try'); return path.join(here, 'runs', n); }, dir = () => dirOf(names[0]);
  const say = (r) => console.log(`\n${r.madeUp ? 'MADE UP: ' : r.practice ? 'PRACTICE: ' : ''}${r.headline.alone}${r.headline.after ? ` ${r.headline.after}` : ''}`);
  if (verb === 'pretend') {
    const d = dirOf('pretend'); if (fs.existsSync(path.join(d, 'plan.json')) && !readPlan(d).madeUp) throw new Error('runs/pretend holds a real run. Rename that folder first.'); fs.rmSync(d, { recursive: true, force: true }); console.log('Made-up answers. No model is being asked.');
    savePlan(d, { pretend: +(v('--models') ?? 3), sessions: +(v('--sessions') ?? P.sessions) }); say((await run(d, { quiet: true }, pretend(P.seed))).result); console.log('It’s all in runs/pretend. Look it over with: node panel.mjs check pretend');
  } else if (verb === 'plan') {
    const plan = savePlan(dir(), { via: v('--via'), models: list('--models'), set: v('--set'), twins: v('--twins'), front: list('--front'), sessions: v('--sessions') && +v('--sessions'), aloneOnly: has('--alone-only'), free: has('--free'), practice: has('--practice') });
    console.log(`The plan is fixed in runs/${names[0]}/plan.json\n\n${plan.how}\n${plan.sessions} session${plan.sessions === 1 ? '' : 's'}\n${table(await estimate(plan))}\n\nPlan fingerprint: ${plan.fingerprint}\nPut that line somewhere dated before you start, like a commit on GitHub. It shows the plan came first.\n\nNothing has been asked. To start: node panel.mjs run ${names[0]}`);
  } else if (verb === 'run') {
    const d = dir(), plan = readPlan(d), e = await estimate(plan), cost = e.reduce((s, m) => s + m.cost, 0), limit = v('--max-dollars') ? +v('--max-dollars') : 0, missing = [...new Set(plan.models.map(keyOf).filter((k) => k && !process.env[k]))];
    console.log(`${plan.how}\n${table(e)}${cost ? '\nIt could be half or double that. How long the models think is a guess until a real run.' : ''}`);
    if (missing.length) return console.log(`\nNothing was asked. Missing from .env: ${missing.join(', ')}`);
    if (['api', 'command'].includes(plan.via) && !has('--yes')) return console.log(`\nNothing was asked. Add --yes to start.${plan.via === 'command' ? ' It uses the limits of the plan you’re signed in with.' : ''}`);
    if (cost && !(limit > 0)) return console.log('\nNothing was asked. This costs money, so set a limit too, like --max-dollars 3');
    const r = await run(d, { maxDollars: limit }); say(r.result); if (r.spent) console.log(`Spent about $${r.spent.toFixed(2)}.`); console.log(`Next: node panel.mjs check ${names[0]}`);
  } else if (verb === 'check') { const c = await check(dir()); console.log(report(c)); if (c.problems.length) process.exitCode = 1; }
  else if (verb === 'pack') console.log(await pack(dir(), { looked: has('--looked'), leaveOut: list('--leave-out') }));
  else if (verb === 'redo') console.log(redo(dir(), +v('--session'), v('--why')));
  else if (verb === 'result') say(finish(dir()).result);
  else if (verb === 'compare') console.log(compare(names.map(dirOf)));
  else if (verb === 'score') console.log(await score(dir(), { P, use: list('--by'), yes: has('--yes'), maxDollars: v('--max-dollars') && +v('--max-dollars') }));
  else if (verb === 'people') console.log(people(dir()));
  else if (verb === 'models') console.log(P.models.map((m) => `${m.id.padEnd(20)} ${m.label.padEnd(20)} ${[m.api && 'api', m.app && `app (${m.app})`, m.command && `command (${m.command})`].filter(Boolean).join(', ')}`).join('\n'));
  else console.log('Start with RUN-GUIDE.md, or see it work on made-up answers: node panel.mjs pretend');
}
const env = path.join(here, '.env');
if (fs.existsSync(env) && fs.readFileSync(env).includes(0)) console.log('.env is saved in a format this can’t read. Open it in Notepad, choose Save as, and pick UTF-8.\n');
else if (!fs.existsSync(env) && fs.existsSync(env + '.txt')) console.log('Notepad saved your keys as .env.txt. Rename that file to .env\n');
try { process.loadEnvFile(env); } catch { /* no .env file */ }
try { await main(process.argv.slice(2)); } catch (e) { console.log(e instanceof Stop ? '\nStopped. Everything so far is saved. The same command carries on from here.' : `\n${e.message}${process.argv[2] === 'run' ? '\nEverything asked so far is saved. The same command carries on from there.' : ''}`); process.exitCode = e instanceof Stop ? 0 : 1; }
