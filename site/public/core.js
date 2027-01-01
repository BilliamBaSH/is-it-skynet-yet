// What the page itself needs: the words, the windows, the challenge links and the arguments.
// Every number comes from math/out/results.json. Nothing here works out the answer.

// The site's name, and the real question that sits right under it.
export const NAME = 'Is it Skynet yet?';
export const QUESTION = 'Is AI conscious right now?';
// What each level says out loud, and its color. The math only knows the keys.
export const LOOK = {
  low: { word: 'Not right now.', bg: '#00843d', fg: '#ffffff' },
  guarded: { word: 'Maybe a little.', bg: '#0057b8', fg: '#ffffff' },
  elevated: { word: 'Depends who you ask.', bg: '#ffd100', fg: '#111111' },
  high: { word: 'Looks like it.', bg: '#ff8200', fg: '#111111' },
  severe: { word: 'Yes.', bg: '#c8102e', fg: '#ffffff' },
};
// What it says when the groups land on different levels. It isn't a level itself, so it stays out of LOOK.
export const SPLIT = { name: 'Split', word: 'They don’t agree.', bg: '#3a3a3a', fg: '#ffffff' };
export const look = (key) => (key === 'split' ? SPLIT : LOOK[key]);
export const SIDES = ['yes', 'unsure', 'no'];
// Roughly from the ones scientists are surest about to the one they aren't.
export const THINGS = [
  { key: 'you', name: 'You' },
  { key: 'baby', name: 'Newborn' },
  { key: 'dog', name: 'Dog' },
  { key: 'cow', name: 'Cow' },
  { key: 'chicken', name: 'Chicken' },
  { key: 'frog', name: 'Frog' },
  { key: 'bee', name: 'Bee' },
  { key: 'ai', name: 'Today’s best AI' },
];
export const HOME_KEYS = THINGS.map((t) => t.key).filter((k) => k !== 'ai');

// Votes are added up across this many counters, so a rush of people doesn't queue for one. firestore.rules has the same number.
export const SHARDS = 10;
// How many times one visitor can save. Without a limit, one person could use up everybody's free day. firestore.rules has the same number.
export const MOST_SAVES = 20;

export function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
}

// 100 = everybody gives the same answers. 0 = every window is a coin flip.
export function sharpness(shares) {
  if (!shares.length) return null;
  return Math.round((100 * shares.reduce((s, p) => s + Math.abs(2 * p - 1), 0)) / shares.length);
}

// --- challenge links: eight answers packed into "vs-" plus two or three characters
export function encode(a) {
  const bits = HOME_KEYS.reduce((n, k, i) => n + (a.home[k] ? 1 << i : 0), 0);
  return 'vs-' + (bits * 3 + Math.max(0, SIDES.indexOf(a.ai))).toString(36);
}
export function decode(hash) {
  const m = /^#?vs-([0-9a-z]{1,2})(?:[&?].*)?$/.exec(hash || ''); // some apps glue their own tags onto the end of a link
  if (!m) return null;
  const n = parseInt(m[1], 36);
  if (n >= 128 * 3) return null;
  const bits = Math.floor(n / 3);
  return { ai: SIDES[n % 3], home: Object.fromEntries(HOME_KEYS.map((k, i) => [k, !!(bits & (1 << i))])) };
}
export const isLit = (a, k) => (k === 'ai' ? a.ai === 'yes' : !!a.home[k]);

export function splits(a, b) {
  return THINGS.filter((t) => (t.key === 'ai' ? a.ai !== b.ai : !!a.home[t.key] !== !!b.home[t.key]));
}

// The question that a visitor's own answers raise. First match wins.
export function question(a) {
  const h = a.home;
  const ai = a.ai === 'yes';
  if (!h.you) return { pair: 'you', q: 'You turned your own light off. So who tapped the screen?' };
  if (a.ai === 'unsure') return { pair: 'ai', q: 'You left the AI’s light half on. What would settle it?' };
  if (ai && !h.bee)
    return { pair: 'bee-ai', q: 'The AI is home and the bee isn’t. What has the AI got that a bee hasn’t?' };
  if (ai) return { pair: 'ai', q: 'You’d say the AI is home. What would change your mind?' };
  if (h.bee) return { pair: 'bee-ai', q: 'A bee is home and the AI isn’t. What has the bee got?' };
  if (h.frog) return { pair: 'frog-ai', q: 'A frog is home and the AI isn’t. What has the frog got?' };
  if (h.chicken)
    return { pair: 'chicken-ai', q: 'The chicken made it in and the AI didn’t. What has the chicken got?' };
  if (h.cow) return { pair: 'cow-ai', q: 'The cow made it in and the AI didn’t. What has the cow got?' };
  if (h.dog) return { pair: 'dog-ai', q: 'What would the AI have to do to get the same light as a dog?' };
  if (h.baby) return { pair: 'ai', q: 'What would the AI have to do to get the same light as a newborn?' };
  return { pair: 'you', q: 'Only you? How did you rule out everybody else?' };
}
// What a visitor's lights say about them. This is the part people send each other, so each one has to work with no explaining.
export const KINDS = {
  dark: { name: 'Lights Out', line: 'You turned off every light, your own included.' },
  ghost: { name: 'Nobody Special', line: 'You lit other people’s windows and left your own dark.' },
  solo: { name: 'The Last One Here', line: 'You’re conscious. Everybody else has to prove it.' },
  human: { name: 'People Only', line: 'If it isn’t human, nobody’s home.' },
  dog: { name: 'The Dog Person', line: 'The dog’s in. Dinner can wait outside.' },
  farm: { name: 'The Awkward Dinner Guest', line: 'You lit up the farm. Dinner’s going to be weird.' },
  frog: { name: 'The Pond Keeper', line: 'The frog’s in. The AI can wait on the lily pad.' },
  bee: { name: 'The Bee Defender', line: 'A bee is home, and the smartest software on earth isn’t.' },
  porch: { name: 'The Porch Light', line: 'You’d leave a light on for the AI, just in case.' },
  lawyer: { name: 'The Machine’s Lawyer', line: 'The AI is in and the dog is out.' },
  early: { name: 'The Early Believer', line: 'You’d let the AI in before the bee.' },
  open: { name: 'The Open House', line: 'The AI is in, and so is nearly everybody else.' },
  everything: { name: 'Everything’s Awake', line: 'Every light on the block is on. At least you’re consistent.' },
};
export function kind(a) {
  const h = a.home;
  const any = HOME_KEYS.some((k) => h[k]);
  if (!any && a.ai !== 'yes') return 'dark';
  if (!h.you) return 'ghost';
  if (a.ai === 'yes')
    return HOME_KEYS.every((k) => h[k]) ? 'everything' : !h.dog ? 'lawyer' : !h.bee ? 'early' : 'open';
  if (a.ai === 'unsure') return 'porch';
  return h.bee ? 'bee' : h.frog ? 'frog' : h.cow || h.chicken ? 'farm' : h.dog ? 'dog' : h.baby ? 'human' : 'solo';
}
// A new vote count starts at each big release. The page and the counter both ask here, so they can't land on different ones.
export const currentRelease = (releases, today) =>
  releases
    .filter((r) => r.big && r.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
// With fewer visitors than this, a percent is only a handful of people, so the page leaves it out.
export const CROWD = 30;
// The window where the fewest people agree with you.
export function loneliest(a, t) {
  if (!(t?.n >= CROWD)) return null;
  return THINGS.map(({ key, name }) => {
    const lit = (key === 'ai' ? t.yes : t[key]) / t.n;
    const on = isLit(a, key);
    return { key, name, on, share: on ? lit : 1 - lit };
  }).sort((x, y) => x.share - y.share)[0];
}
export const THE = {
  you: 'yourself',
  baby: 'the newborn',
  dog: 'the dog',
  cow: 'the cow',
  chicken: 'the chicken',
  frog: 'the frog',
  bee: 'the bee',
  ai: 'the AI',
};
export const PAIRS = {
  ai: 'Is the AI home?',
  'bee-ai': 'Bee v. AI',
  'frog-ai': 'Frog v. AI',
  'chicken-ai': 'Chicken v. AI',
  'cow-ai': 'Cow v. AI',
  'dog-ai': 'Dog v. AI',
  you: 'Only you?',
};

export const ARG_MAX = 240;
export function argProblem(text) {
  const t = (text || '').trim();
  if (t.length < 10) return 'Give it a few more words.';
  if (t.length > ARG_MAX) return `Keep it to ${ARG_MAX} characters.`;
  if (/https?:|www\.|\.(com|net|org|io|ru|me)\b|@/i.test(t)) return 'No links or @names, please.';
  return '';
}

// Two quick taps on a send button are one send. The second one used to get turned away, and then the page said nothing was sent when it was.
// "work" says whether it went through. The box empties when it does, so a late second tap finds nothing in there and leaves the thank-you alone.
export const oneSend = (box, work) => {
  let busy = false;
  let sent = false;
  return async (e) => {
    e.preventDefault();
    const text = box.value.trim();
    if (busy || (sent && !text)) return;
    busy = true;
    try {
      sent = await work(text);
    } finally {
      busy = false;
    }
  };
};

export function search(items, { q = '', side = 'all', sphere = 'all' }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return items
    .filter(
      (i) => (side === 'all' || i.side === side) && (sphere === 'all' || i.sphere === sphere || i.from === sphere),
    )
    .filter((i) => {
      const hay = `${i.text} ${i.src} ${i.why || ''} ${i.date}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function day(d, year = true) {
  const [y, m, n] = d.split('-').map(Number);
  return `${M[m - 1]} ${n}${year ? `, ${y}` : ''}`;
}
export const hours = (min) =>
  min < 1 ? `${Math.round(min * 60)} sec` : min < 60 ? `${Math.round(min)} min` : `${Math.round(min / 60)} h`;
