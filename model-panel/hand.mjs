// The by-hand way, for desktop and phone apps whose makers bar scripts. The script never touches the app.
// It hands over one message to paste, takes back the answer you copy, and ties your picture to it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execFileSync } from 'node:child_process';
import { readSheet } from './prompts.mjs';
import { fileSha } from './log.mjs';

export class Stop extends Error {}
const flat = (t) => (t || '').replace(/\s+/g, ' ').trim();

// Pictures only: the first bytes have to match, whatever the file is called.
export function pictureType(f) {
  const b = fs.readFileSync(f).subarray(0, 12), h = b.toString('latin1');
  return h.startsWith('\x89PNG') ? '.png' : b[0] === 0xff && b[1] === 0xd8 ? '.jpg' : h.startsWith('RIFF') && h.slice(8, 12) === 'WEBP' ? '.webp' : null;
}

// Windows' own clipboard, through the PowerShell that comes with Windows. Without it, plain files do the same job.
export function desk(dir) {
  const box = path.join(dir, 'by-hand'); fs.mkdirSync(box, { recursive: true });
  const f = (n) => path.join(box, n), win = os.platform() === 'win32', q = (p) => `'${path.resolve(p).replace(/'/g, "''")}'`;
  const ps = (s) => execFileSync('powershell.exe', ['-NoProfile', '-STA', '-Command', `$ErrorActionPreference='Stop'; ${s}`], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let over = false; rl.on('SIGINT', () => rl.close()); rl.on('close', () => { if (!over) { console.log('\nStopped. Everything so far is saved. The same command carries on from here.'); process.exit(0); } });
  return {
    say: (t) => console.log(t), line: (t) => rl.question(`${t}\n> `), close: () => { over = true; rl.close(); },
    copy(t) {
      fs.writeFileSync(f('message.txt'), t); fs.writeFileSync(f('answer.txt'), '');
      if (win) try { ps(`Set-Clipboard -Value ([IO.File]::ReadAllText(${q(f('message.txt'))}))`); return 'The message is copied.'; } catch { /* use the file */ }
      return `Copy the message from ${f('message.txt')}`;
    },
    paste() {
      const typed = fs.readFileSync(f('answer.txt'), 'utf8'); if (typed.trim()) return typed.replace(/^\ufeff/, '');
      if (win) try { ps(`$t = Get-Clipboard -Raw; if ($t) { [IO.File]::WriteAllText(${q(f('copied.txt'))}, $t) }`); const t = fs.existsSync(f('copied.txt')) ? fs.readFileSync(f('copied.txt'), 'utf8') : ''; fs.rmSync(f('copied.txt'), { force: true }); return t; } catch { /* use the file */ }
      return '';
    },
    picture(to) { if (win) try { ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $i = [Windows.Forms.Clipboard]::GetImage(); if ($i) { $i.Save(${q(to)}, [Drawing.Imaging.ImageFormat]::Png) }`); return fs.existsSync(to); } catch { /* type a path */ } return false; },
    where: win ? 'press the app’s copy button, then press Enter here' : `save the answer in ${f('answer.txt')}, then press Enter here`,
  };
}

export const CHECKLIST = [
  ['fresh', 'Is every message going into a new chat, or a temporary one?'],
  ['memory', 'Are memory and past chats turned off?'],
  ['custom', 'Are custom instructions and personality empty, and are you outside any project?'],
  ['tools', 'Are web search, connected apps and other tools turned off?'],
  ['private', 'Are your name, email and chat list out of the picture area?'],
];
// Every word and number of the wanted name should be in the name the app shows.
const words = (t) => t.toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?/g) || [], unlike = (shown, want) => { const w = words(shown); return words(want).some((x) => !w.includes(x)); };
const yn = async (d, q) => { for (;;) { const a = (await d.line(`${q} (y, n, or x if you can’t tell)`)).trim().toLowerCase()[0]; if ('ynx'.includes(a || '-')) return { y: 'yes', n: 'no', x: 'can’t tell' }[a]; } };
const typed = async (d, q) => { for (;;) { const a = flat(await d.line(q)); if (a) return a; } };

export async function setup(d, m, log) {
  const old = log.records.filter((r) => r.kind === 'setup' && r.model === m.id).at(-1);
  d.say(`\n--- ${m.app}: ${m.label} ---`);
  if (old && !(await d.line(`Same as last time? ${old.app}, showing “${old.shown}”, thinking “${old.thinking}”. Press Enter for yes, or type n.`)).trim()) return log.add('setup', { ...pickSetup(old), again: true });
  d.say('A few questions about the setup, saved with the answers.');
  const s = { model: m.id, app: await typed(d, `Which app and version? Its About or Settings screen says. For example: ${m.app} for Windows 1.2.3`), shown: await typed(d, `What’s the exact model name the app shows? You want ${m.label}.`) };
  if (unlike(s.shown, m.label)) { const again = flat(await d.line(`The plan wants ${m.label}, and the app shows “${s.shown}”. If that’s another model, switch it in the app and type the name it shows now. If it’s the same one, press Enter.`)); if (again) s.shown = again; if (unlike(s.shown, m.label)) s.nameDiffers = true; }
  Object.assign(s, { thinking: await typed(d, 'Which thinking or effort level does it show? Type none if it doesn’t show one.'), checks: {} });
  for (const [k, q] of CHECKLIST) s.checks[k] = await yn(d, q);
  const not = Object.entries(s.checks).filter(([, v]) => v !== 'yes').length;
  if (not) d.say(`${not} of these ${not === 1 ? 'isn’t a yes' : 'aren’t yes'}. Fix what you can now. Whatever stays is saved and shown with the result.`);
  if (not && (await d.line('Press Enter to go on, or type again to answer them again.')).trim()) return setup(d, m, log);
  return log.add('setup', s);
}
const pickSetup = ({ model, app, shown, nameDiffers, thinking, checks }) => ({ model, app, shown, ...(nameDiffers ? { nameDiffers } : {}), thinking, checks });

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
async function takePictures(d, dir, w, m, used) {
  const out = [], base = `s${String(w.session).padStart(2, '0')}-${slug(m.short)}-${w.condition}-${w.step}`, folder = path.join(dir, 'pictures'); fs.mkdirSync(folder, { recursive: true });
  let ask = 'Now take a picture with Win+Shift+S. Get the answer and the model’s name in it, and keep your own name, email and chat list out. Then press Enter.';
  for (;;) {
    const a = (await d.line(`${ask}\n(Or type the path to a picture file.)`)).trim().replace(/^["']|["']$/g, '');
    if (!a && out.length && ask.startsWith('Another')) return out;
    let n = 1; while (fs.readdirSync(folder).some((x) => x.startsWith(`${base}-${n}.`))) n++;
    const tmp = path.join(folder, `${base}-${n}.new`); let bad = '';
    if (a && a.toLowerCase() !== 'y') { if (!fs.existsSync(a) || !fs.statSync(a).isFile()) bad = 'There’s no file there.'; else fs.copyFileSync(a, tmp); } else if (!d.picture(tmp)) bad = 'No picture is copied.';
    const type = bad ? null : pictureType(tmp); if (!bad && !type) bad = 'That isn’t a picture.';
    const print = bad ? null : fileSha(tmp); if (!bad && used.has(print)) bad = 'That picture is already saved with another answer.';
    if (bad) { fs.rmSync(tmp, { force: true }); d.say(`${bad} Try again.`); continue; }
    const file = `${base}-${n}${type}`; fs.renameSync(tmp, path.join(folder, file)); used.add(print);
    out.push({ file, sha256: print, bytes: fs.statSync(path.join(folder, file)).size }); d.say(`Saved as ${file}.`);
    ask = 'Another picture, if the answer didn’t fit in one? Take it and type y. Press Enter if you’re done.';
  }
}

// Typing stop at any question ends the sitting. Everything saved so far stays.
export function byHand(raw, { dir, log }) {
  const d = { ...raw, line: async (q) => { const a = await raw.line(q); if (/^\s*stop\s*$/i.test(a || '')) throw new Stop(); return a; }, copy: (t) => raw.copy(t), paste: () => raw.paste(), picture: (f) => raw.picture(f), say: (t) => raw.say(t) };
  const ready = {}, seen = {}, used = new Set(log.records.flatMap((r) => (r.pictures || []).map((p) => p.sha256))), before = new Set(log.records.filter((r) => r.kind === 'answer').map((r) => flat(r.text)));
  return async (m, prompt, max, { where: w, items, note }) => {
    const s = (ready[m.id] ??= await setup(d, m, log)); let switched = false, shown = s.shown;
    if (seen[m.id] && seen[m.id] !== w.session) { const now = flat(await d.line(`Does ${m.app} still show “${s.shown}”? Press Enter for yes, or type the name it shows now.`)); if (now && now.toLowerCase() !== 'y') { shown = now; switched = true; d.say('Saved. This answer counts as missing, because another model wrote it. Switch the app back for the next one.'); } }
    seen[m.id] = w.session;
    d.say(`\n[${w.n} of ${w.total}] Session ${w.session}, ${m.app}: ${m.label}. ${w.title}`); d.say(d.copy(prompt));
    for (;;) {
      const a = (await d.line(`Paste it into a NEW chat in ${m.app}. When the answer has finished, ${d.where}.\n(Or type: copy to get the message again, failed if the app gave an error, stop to finish later.)`)).trim().toLowerCase();
      if (a === 'copy') { d.say(d.copy(prompt)); continue; }
      if (a === 'failed') { note({ error: await typed(d, 'What did the app say?') }); d.say('Saved as a failed try. Start another new chat.'); d.say(d.copy(prompt)); continue; }
      const text = d.paste(), t = flat(text);
      if (!t) { d.say('Nothing is copied yet.'); continue; }
      if (t === flat(prompt)) { d.say('That’s the message, not the answer.'); continue; }
      if (before.has(t)) { d.say('That’s the same text as an answer you already saved.'); continue; }
      let refused = false, cut = false;
      if (items) {
        const r = readSheet(text, items), got = Object.values(r).flatMap((x) => (x && typeof x === 'object' ? Object.values(x) : [x])).filter((x) => x !== null).length;
        if (r.word && got >= items.length * 0.8) d.say(`Read ${got} of ${items.length} answers. Its word is: ${r.word}.`);
        else {
          const k = (await d.line(`I can read only ${got} of ${items.length} answers. It starts: “${t.slice(0, 120)}”\nType w if that’s the wrong text or you didn’t use the copy button, r if it refused, c if it stopped partway, or k to keep it as it is.`)).trim().toLowerCase()[0];
          if (!'rck'.includes(k || '-')) continue; refused = k === 'r'; cut = k === 'c';
        }
      } else if ((await d.line(`It starts: “${t.slice(0, 120)}”\nPress Enter if that’s right, or type w if it’s wrong.`)).trim().toLowerCase().startsWith('w')) continue;
      const pictures = await takePictures(d, dir, w, m, used); before.add(t);
      return { text, model: shown, switched, refused, cut, stop: 'by hand', pictures, setup: s.i };
    }
  };
}
