// One zip a reviewer can open and check without asking anyone. It takes only the files named here, so .env can't get in.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { here, KIT } from './core.mjs';
import { check } from './check.mjs';
import { readLog, sha, hasKey } from './log.mjs';

export function zip(files, when = new Date()) {
  const parts = [], dir = []; let at = 0; const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1), date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  for (const [name, data] of files) {
    const n = Buffer.from(name), z = zlib.deflateRawSync(data), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); h.writeUInt16LE(0x800, 2); h.writeUInt16LE(8, 4); h.writeUInt16LE(time, 6); h.writeUInt16LE(date, 8); h.writeUInt32LE(zlib.crc32(data), 10); h.writeUInt32LE(z.length, 14); h.writeUInt32LE(data.length, 18); h.writeUInt16LE(n.length, 22);
    const c = Buffer.alloc(14); c.writeUInt32LE(at, 10); parts.push(Buffer.from('PK\x03\x04'), h, n, z); dir.push(Buffer.from('PK\x01\x02'), Buffer.from([20, 0]), h, c, n); at += 30 + n.length + z.length;
  }
  const d = Buffer.concat(dir), e = Buffer.alloc(18); e.writeUInt16LE(files.length, 4); e.writeUInt16LE(files.length, 6); e.writeUInt32LE(d.length, 8); e.writeUInt32LE(at, 12);
  return Buffer.concat([...parts, d, Buffer.from('PK\x05\x06'), e]);
}

const EMAIL = /[\w.+-]+@[\w-]+\.[a-z]{2,}/gi, DOCS = ['README.md', 'ROUTES.md', 'RUN-GUIDE.md', 'package.json', 'panel.test.mjs', 'result-example.json'];
export async function pack(dir, { looked = false, leaveOut = [], out = path.join(here, 'packs') } = {}) {
  const c = await check(dir), name = path.basename(dir); if (!c.answers) return 'There’s nothing to pack yet.';
  if (c.problems.length) return `Nothing was packed. ${c.problems.length === 1 ? 'There’s a problem' : `There are ${c.problems.length} problems`} to sort out first: node panel.mjs check ${name}`;
  const text = ['plan.json', 'log.jsonl', 'result.json', 'answers.csv', 'scores.json', 'for-people.csv'].filter((x) => fs.existsSync(path.join(dir, x))), read = (x) => fs.readFileSync(path.join(dir, x));
  const keys = text.filter((x) => hasKey(read(x).toString())); if (keys.length) return `Nothing was packed. Something that looks like a key is in ${keys.join(' and ')}.`;
  const seen = readLog(path.join(dir, 'log.jsonl')).records, listed = seen.flatMap((r) => r.pictures || []), bad = leaveOut.filter((x) => !listed.some((p) => p.file === x)); if (bad.length) return `There’s no picture called ${bad.join(' or ')}.`;
  const mail = text.flatMap((x) => read(x).toString().split('\n').flatMap((l, i) => [...new Set(l.match(EMAIL) || [])].map((m) => `${m} in ${x}, line ${i + 1}`))), sent = listed.filter((p) => !leaveOut.includes(p.file)), hidden = sent.filter((p) => p.file.endsWith('.jpg') && read(path.join('pictures', p.file)).includes('Exif\0'));
  if (!looked && (sent.length || mail.length)) return [`Nothing was packed yet.`, sent.length ? `Open runs/${name}/pictures and look at all ${sent.length} for your name, email, photo, chat titles or anything else private. I can’t read pictures.` : '', hidden.length ? `Phone photos can carry hidden details, like where they were taken: ${hidden.map((p) => p.file).join(', ')}` : '', mail.length ? `Email addresses show up here:\n${mail.slice(0, 10).map((x) => `  - ${x}`).join('\n')}` : '', 'To hold a picture back: --leave-out NAME.png. The pack says it was held back and keeps its fingerprint.', `When you’ve looked: node panel.mjs pack ${name} --looked`].filter(Boolean).join('\n');
  const held = listed.filter((p) => leaveOut.includes(p.file)), run = `model-panel/runs/${name}`, files = [];
  for (const x of [...KIT, ...DOCS]) if (fs.existsSync(path.join(here, x))) files.push([`model-panel/${x}`, fs.readFileSync(path.join(here, x))]);
  for (const x of text) files.push([`${run}/${x}`, read(x)]);
  for (const p of sent) files.push([`${run}/pictures/${p.file}`, read(path.join('pictures', p.file))]);
  if (held.length) files.push([`${run}/held-back.json`, Buffer.from(JSON.stringify(held.map(({ file, sha256 }) => ({ file, sha256 })), null, 1))]);
  const claude = c.plan.models.some((m) => m.lab === 'Anthropic'), hello = `# Check this run yourself

${c.plan.madeUp ? '**Every answer in here is made up to test the script. No model was asked.**\n\n' : c.plan.practice ? '**This was a practice run, not a result.**\n\n' : ''}${c.plan.models.length} model${c.plan.models.length === 1 ? '' : 's'}, ${c.plan.sessions} session${c.plan.sessions === 1 ? '' : 's'}, ${c.answers} of ${c.total} answers. ${c.plan.how}

1. Install Node 22 or newer from nodejs.org.
2. Open this folder in a terminal.
3. Run \`node panel.mjs check ${name}\`. It plays the run again from the log and lists anything missing, doubled or changed.
4. Run \`node panel.mjs result ${name}\` to work the result out again.

- **What was planned before the first answer:** \`runs/${name}/plan.json\`, made ${c.plan.made}. Fingerprint ${c.plan.fingerprint}
- **Every message, answer, failed try and session done over:** \`runs/${name}/log.jsonl\`. Fingerprint of its last line ${c.last}
- **One row per answer, for a spreadsheet, R or Python:** \`runs/${name}/answers.csv\`
- **The questions, their sources and what was changed:** \`questions.json\`
- **Every scoring rule:** \`result.mjs\`. No AI decides anything there.
- **Fingerprints of every file here:** \`sha256.txt\`

What a model says about itself isn't proof either way. The fingerprints show that nothing changed after it was saved. They can't show that the person running it was honest, which is what the pictures and the dated plan are for.${held.length ? ` ${held.length} picture${held.length === 1 ? ' was' : 's were'} held back for privacy and ${held.length === 1 ? 'is' : 'are'} listed in \`held-back.json\`.` : ''} An AI made by Anthropic helped write this kit${claude ? ', and an Anthropic model is on the panel' : ''}.
`;
  files.push(['model-panel/START-HERE.md', Buffer.from(hello)]); files.push(['model-panel/sha256.txt', Buffer.from(files.map(([n, b]) => `${sha(b)}  ${n.replace('model-panel/', '')}`).join('\n') + '\n')]);
  fs.mkdirSync(out, { recursive: true }); let n = 1; const to = () => path.join(out, `${name}${n > 1 ? `-${n}` : ''}.zip`); while (fs.existsSync(to())) n++;
  fs.writeFileSync(to(), zip(files), { flag: 'wx' });
  return `Packed ${files.length} files into packs/${path.basename(to())}.${c.missing.length ? ` The run isn’t finished, and the pack says so.` : ''}${held.length ? ` Held back: ${held.map((p) => p.file).join(', ')}.` : ''} No keys are in it.`;
}
