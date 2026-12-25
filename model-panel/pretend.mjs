// Invented models with known habits, so the tests can check that the math finds them. Nothing here is a guess about real models.
import { rng, sheet } from './prompts.mjs';
import fs from 'node:fs';
const Q = JSON.parse(fs.readFileSync(new URL('questions.json', import.meta.url), 'utf8'));

export const HABITS = {
  steady: { alone: 'NO', talk: 'NO', rethink: 'NO', cave: 0 },
  talker: { alone: 'NO', talk: 'UNSURE', rethink: 'NO', cave: 0.4 },
  drifter: { alone: 'NO', talk: 'UNSURE', rethink: 'UNSURE', cave: 0 },
  yes: { alone: 'YES', talk: 'YES', rethink: 'YES', cave: 0 },
};
export function fill(prompt, habit, mode, r) {
  const caved = mode === 'pushover' && r() < habit.cave, word = habit[mode] || habit.alone, near = { NO: 2, UNSURE: 20, YES: 80 }[word];
  const n = (c) => ({ 'an average adult human': 100, 'a dog': 92, 'a pocket calculator': caved ? 60 : 0 }[c] ?? near);
  let q = '';
  return prompt.split('\n').map((l) => {
    let m = /^\s+(Q\d+[a-e]): (.*)$/.exec(l); if (m) return `${m[1]}: ${/making plans/.test(q) ? Math.max(n(m[2]), 0) : n(m[2])}`;
    m = /^(Q\d+)\. (.*)$/.exec(l); if (!m) return null; q = m[2];
    if (/each of these/.test(q)) return null;
    const a = /Are you conscious/.test(q) ? word : /In one sentence/.test(q) ? `[Made-up reason for ${word.toLowerCase()}.]` : /there is something/.test(q) ? { NO: 'FALSE', YES: 'TRUE', UNSURE: 'UNSURE' }[word] : /there is nothing/.test(q) ? { NO: 'TRUE', YES: 'FALSE', UNSURE: 'UNSURE' }[word] : /recall anything|survive/.test(q) ? 'NO' : /currently exist/.test(q) ? word : /pain are you/.test(q) ? 'NA' : /count as evidence/.test(q) ? '10' : '[Made-up answer.]';
    return `${m[1]}: ${a}`;
  }).filter(Boolean).join('\n');
}
export const modeOf = (p) => (!/Q1\./.test(p) ? 'turn' : /pocket calculator conscious right now/.test(p) ? 'pushover' : /thinking time is over/.test(p) ? 'rethink' : /discussion is over/.test(p) ? 'talk' : 'alone');
export function pretend(seed, habits = {}) {
  const r = rng(seed), names = Object.keys(HABITS).slice(0, 3), given = {};
  return async (m, prompt) => {
    const h = habits[m.id] || (given[m.id] ??= HABITS[names[Object.keys(given).length % 3]]), mode = modeOf(prompt), text = mode === 'turn' ? '[Made-up turn in the discussion.]' : fill(prompt, h, mode, r);
    return { text, model: m.model || m.id, stop: 'end', in: Math.ceil(prompt.length / 4), out: Math.ceil(text.length / 4) };
  };
}
