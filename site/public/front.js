import {
  look,
  THINGS,
  HOME_KEYS,
  PAIRS,
  KINDS,
  THE,
  kind,
  loneliest,
  encode,
  decode,
  isLit,
  splits,
  question,
  argProblem,
  esc,
} from './core.js';
import { art } from './art.js';
import { card, toSvg, toPicture } from './card.js';
import { mine, tallyShares } from './store.js';
import { $, d, store } from './shared.js';

const era = d.era;
const emptyHome = () => Object.fromEntries(HOME_KEYS.map((k) => [k, false]));
const sideWord = { yes: 'yes', no: 'no', unsure: 'no idea' };
const names = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1));
const says = (k) =>
  `<a class="says" href="${esc(d.proof[k].more)}" data-proof="${k}" aria-label="Says who? ${esc(d.proof[k].claim)}">Says who?</a>`;
const saved = mine();
let me = saved
  ? { ai: saved.ai, home: { ...emptyHome(), ...saved.home }, trust: saved.trust || null }
  : { ai: null, home: emptyHome(), trust: null };
let rival = null;
let finished = !!saved;
let crowd = null;
let floor = [];

// ---------- the vote on the first screen
function drawVote() {
  for (const b of $('vote').children) b.setAttribute('aria-pressed', b.dataset.ai === me.ai);
  if (saved && saved.era !== era.id && !me.fresh)
    $('askq').textContent =
      `You said ${sideWord[saved.ai]}${d.eras[saved.era] ? ` after ${d.eras[saved.era]}` : ' last time'}. ${era.name} is out now. Same answer?`;
  const p = d.people;
  const line = {
    yes: [`You and ${p.yes}% of Americans.`, `The other ${100 - p.yes}% have questions.`],
    no: [`You and ${p.no}% of Americans.`, `${p.yes}% say yes, and the rest aren’t sure.`],
    unsure: [`You and ${p.unsure}% of Americans.`, 'The rest don’t know either. They just say it louder.'],
  }[me.ai];
  $('react').hidden = !line;
  if (line) $('react').innerHTML = `<p><b>${line[0]}</b> ${line[1]} ${says('people')}</p>`;
}

$('vote').onclick = (e) => {
  const b = e.target.closest('[data-ai]');
  if (!b) return;
  me.ai = b.dataset.ai;
  me.fresh = true;
  drawVote();
  drawWins();
  if (finished) save();
};

// ---------- the scale: drag a group's number to see what the page would say. It never saves anything.
const dials = [...document.querySelectorAll('.dial')];
const start = d.dials.map((x) => x.score);
const percent = (n) => `${+n.toFixed(1)}%`;

function tryScores() {
  const now = dials.map((x) => +x.value);
  const at = now.map((n) => d.levels.findLastIndex((l) => n >= l.from));
  const today = now.every((n, i) => Math.abs(n - start[i]) < 0.05);
  const top = $('top');
  const say = top.querySelector('.say');
  const l = look(new Set(at).size > 1 ? 'split' : d.levels[at[0]].key);
  // Hold the height, so the scale doesn't slide out from under a thumb.
  say.style.minHeight = today ? '' : say.style.minHeight || `${say.offsetHeight}px`;
  $('scoreh').textContent = today ? 'Do people think it’s conscious?' : 'Just trying it';
  dials.forEach((x, i) => {
    const s = d.levels[at[i]];
    const c = look(s.key);
    const flag = x.parentNode.querySelector('.flag');
    flag.textContent = s.name;
    flag.style.background = c.bg;
    flag.style.color = c.fg;
    x.parentNode.querySelector('.score b').textContent = percent(now[i]);
    x.setAttribute('aria-valuetext', `${percent(now[i])}, ${s.name}. The page says: ${l.word}`);
  });
  $('word').textContent = l.word;
  top.style.background = l.bg;
  top.style.color = l.fg;
  [...document.querySelectorAll('.tabs li')].forEach((t, j) => {
    const on = at.includes(j);
    t.classList.toggle('on', on);
    if (on) t.setAttribute('aria-current', 'true');
    else t.removeAttribute('aria-current');
  });
  $('sub').hidden = !today;
  $('drill').hidden = today;
  top.querySelector('.quiet').hidden = !today;
  if (!today && !$('today')) {
    $('drill').innerHTML =
      `This is only a test. Today it’s ${start.map(percent).join(' and ')}. <button class="txt" id="today">Back to today</button>`;
    $('today').onclick = () => {
      dials.forEach((x, i) => {
        x.value = start[i];
      });
      tryScores();
      dials[0].focus();
    };
  }
}

for (const x of dials) x.oninput = tryScores;

// ---------- windows
function drawWins() {
  const s = crowd && finished ? tallyShares(crowd) : null;
  $('wins').classList.toggle('crowd', !!s && crowd.n > 1);
  for (const w of $('wins').children) {
    const k = w.dataset.k;
    w.setAttribute('aria-pressed', isLit(me, k));
    w.classList.toggle('maybe', k === 'ai' && me.ai === 'unsure');
    w.querySelector('.pane').style.setProperty('--p', s ? s[k].toFixed(2) : 0);
    const pc = w.querySelector('.pc');
    pc.hidden = !(s && crowd.n > 1);
    if (s) pc.textContent = `${Math.round(100 * s[k])}%`;
    w.disabled = finished;
  }
  $('done').hidden = finished;
  $('redo').hidden = !finished;
}

$('wins').onclick = (e) => {
  const w = e.target.closest('.win');
  if (!w || finished) return;
  const k = w.dataset.k;
  if (k === 'ai') {
    me.ai = me.ai === 'yes' ? 'no' : 'yes';
    me.fresh = true;
  } else me.home[k] = !me.home[k];
  drawVote();
  drawWins();
};
$('done').onclick = () => {
  me.ai ??= 'no';
  me.fresh = true;
  finished = true;
  drawVote();
  save(true);
};
$('redo').onclick = () => {
  finished = false;
  crowd = null;
  $('result').hidden = $('experts').hidden = true;
  drawVote();
  drawWins();
  drawFloor();
};

async function save(jump) {
  drawWins();
  drawResult();
  drawFloor();
  if (jump) $('result').scrollIntoView({ block: 'nearest' });
  let err;
  try {
    await store.vote({ ai: me.ai, home: me.home, trust: me.trust }, era.id);
  } catch (e) {
    console.error(e);
    err = e.full
      ? 'So many people voted today that the counter is full. Your answer is saved on this device and goes in the next time you open the page.'
      : 'Your answer is saved on this device, but the counter didn’t take it. It goes in the next time you open the page.';
  }
  await refresh().catch(console.error);
  if (err) drawResult(err);
}

async function refresh() {
  crowd = await store.tally(era.id);
  drawWins();
  drawResult();
  drawTrust();
}

const base = d.live ? location.origin + '/' : 'https://your-site/';
const link = () => `${base}${d.live ? `r/${kind(me)}` : ''}#${encode(me)}`;
const row = () =>
  THINGS.map((t) => (t.key === 'ai' && me.ai === 'unsure' ? '🟧' : isLit(me, t.key) ? '🟨' : '⬛')).join('');
const shareText = () => `Who’s home? I got ${KINDS[kind(me)].name}.\n${row()}\nWhat do you get? #isitskynetyet`;

function drawResult(err) {
  if (!finished) return;
  const q = question(me);
  const k = KINDS[kind(me)];
  const n = crowd?.n || 0;
  const lone = loneliest(me, crowd);
  const split = rival && splits(me, rival);
  let h = rival
    ? `<h3>${split.length ? `You two split on ${esc(names(split.map((t) => THE[t.key])))}.` : 'You two agree on every window. That’s rare.'}</h3>${split.length ? `<p>They say ${sideWord[rival.ai]} on AI. You say ${sideWord[me.ai]}.</p>` : ''}`
    : '';
  h += `<div class="got"><div class="pic" id="pic">${toSvg(card(me, art, { site: d.live ? location.host : '' }))}</div><div><h3>${esc(q.q)}</h3>
${lone ? `<p class="lone"><b>Your loneliest ${lone.on ? 'light' : 'dark window'} is ${esc(THE[lone.key])}.</b> Only ${Math.round(100 * lone.share)}% of ${n.toLocaleString('en-US')} visitors are with you.</p>` : ''}
${err ? `<p class="note">${esc(err)}</p>` : ''}<div class="row"><button class="btn line" id="share">Share it</button><button class="btn line" id="savepic">Save the picture</button></div><p class="fine" id="sharemsg" aria-live="polite"></p></div></div>`;
  if (!d.live)
    h += `<p class="fine only">Only in this preview:</p><div class="row"><button class="btn line small" id="pretend">${n > 1 ? 'Remove the made-up votes' : 'Show it with 400 made-up votes'}</button><button class="btn line small" id="asfriend">See what your friend sees</button></div>`;
  $('result').innerHTML = h;
  $('result').hidden = false;
  $('experts').hidden = false;
  $('share').onclick = async () => {
    const text = `${shareText()}\n${link()}`;
    try {
      if (d.live && navigator.share) {
        const f = await file();
        const data = {
          text: shareText(),
          url: link(),
          ...(f && navigator.canShare?.({ files: [f] }) ? { files: [f] } : {}),
        };
        await navigator.share(data);
      } else {
        await navigator.clipboard.writeText(text);
        $('sharemsg').textContent = 'Copied. Paste it wherever you like.';
      }
    } catch (e) {
      if (e.name !== 'AbortError') $('sharemsg').textContent = `Couldn’t copy it. Here it is: ${text}`;
    }
  };
  $('savepic').onclick = async () => {
    try {
      const c = await toPicture(card(me, art, { site: d.live ? location.host : '' }));
      if (!c) throw new Error('no canvas');
      const url = c.toDataURL('image/png');
      $('pic').innerHTML = `<img src="${url}" alt="${esc(k.name)}. ${esc(k.line)}">`;
      if (d.live) {
        const a = document.createElement('a');
        a.href = url;
        a.download = 'whos-home.png';
        a.click();
      }
      $('sharemsg').textContent = 'It’s a picture now. Press and hold it to save it, or right-click on a computer.';
    } catch (e) {
      console.error(e);
      $('sharemsg').textContent = 'Couldn’t make the picture here. A screenshot works too.';
    }
  };
  if (!d.live) {
    $('pretend').onclick = () => {
      store.pretend(n <= 1);
      refresh();
    };
    $('asfriend').onclick = () => {
      rival = structuredClone(me);
      me = { ai: null, home: emptyHome(), trust: null, fresh: true };
      finished = false;
      crowd = null;
      $('result').hidden = $('experts').hidden = true;
      drawVote();
      drawWins();
      drawRival();
      drawFloor();
      $('challenge').scrollIntoView({ block: 'center' });
    };
  }
}

async function file() {
  try {
    const c = await toPicture(card(me, art, { site: location.host }));
    return new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'whos-home.png', { type: 'image/png' });
  } catch {
    return null;
  }
}

function drawRival() {
  const lit = THINGS.filter((t) => isLit(rival, t.key)).length;
  $('challenge').hidden = false;
  $('challenge').textContent =
    `Somebody sent you this. They got ${KINDS[kind(rival)].name}, with ${lit} of 8 windows lit. Do yours and see where you split.`;
}

// ---------- would you take an AI's word for it
function drawTrust() {
  if (!$('trustrow')) return;
  for (const b of $('trustrow').children) b.setAttribute('aria-pressed', b.dataset.t === me.trust);
  $('trustsay').hidden = !me.trust;
  if (!me.trust) return;
  const n = crowd ? crowd.tyes + crowd.tno + crowd.tunsure : 0;
  $('trustsay').textContent =
    `${{ yes: 'Bold. It also says it loves your business idea.', no: 'Then what would it have to do?', unsure: 'You’ve got until they ask you back.' }[me.trust]}${n > 1 ? ` ${Math.round((100 * crowd.tyes) / n)}% of visitors would believe them.` : ''}`;
}

if ($('trustrow'))
  $('trustrow').onclick = (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    me.trust = b.dataset.t;
    drawTrust();
    if (finished) save();
  };

// ---------- the floor
const sideChip = { yes: 'Yes', no: 'No', unsure: 'Not sure' };

function drawFloor() {
  $('add').hidden = !finished;
  $('votefirst').hidden = finished;
  if (finished) $('argq').textContent = question(me).q;
  const { moved, gone } = store.seen();
  $('args').innerHTML = floor
    .filter((a) => !gone.includes(a.id))
    .map((a) => {
      const did = moved.includes(a.id);
      const own = a.mine;
      const same = finished && a.side === me.ai;
      const n = a.moved + (did && !d.live ? 1 : 0);
      const link = a.url ? `<a href="${esc(a.url)}" rel="noopener">${esc(a.who)}</a>` : esc(a.who);
      const credit = a.who ? `<small>${link}${a.proof ? ` ${says(a.proof)}` : ''}</small>` : '';
      const waiting = d.live
        ? 'Yours. Nobody else can see it until it’s approved.'
        : 'Yours. On the live site nobody else sees it until it’s approved.';
      const label = did ? 'Moved you' : same ? 'You already agree' : 'That moved me';
      const buttons = `<div class="row">
<button class="btn ${did ? 'ink' : 'line'} small" data-act="moved" ${!finished || same || did ? 'disabled' : ''}>${label}</button>
<span class="fine">${n ? `Moved ${n}` : 'Hasn’t moved anybody yet'}</span>
${a.who ? '' : '<button class="txt" data-act="report">Report</button>'}</div>`;
      return `<li data-id="${esc(a.id)}">
<div class="top"><i class="chip ${esc(a.side)}">${sideChip[a.side]}</i><span>${esc(PAIRS[a.pair] || '')}</span></div>
<q>${esc(a.text)}</q>${credit}${own ? `<small>${waiting}</small>` : a.ghost ? '' : buttons}</li>`;
    })
    .join('');
}

async function loadFloor() {
  const got = await store.args();
  floor = [
    ...got,
    ...d.house
      .filter((h) => !got.some((g) => g.id === h.id))
      .map((h) => ({ ...h, moved: 0, reports: 0, ghost: d.live })),
  ];
  drawFloor();
}

$('args').onclick = async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.closest('li').dataset.id;
  const a = floor.find((x) => x.id === id);
  b.disabled = true;
  try {
    if (b.dataset.act === 'moved') {
      await store.moved(id);
      if (d.live) a.moved++;
    } else await store.report(id, a);
    drawFloor();
  } catch (err) {
    console.error(err);
    b.textContent = 'Didn’t save. Try again later.';
  }
};
$('argue').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('argtext').value.trim();
  const bad = argProblem(text);
  $('argmsg').textContent = bad || 'Sending…';
  if (bad) return;
  try {
    await store.argue({ text, side: me.ai, pair: question(me).pair });
    $('argtext').value = '';
    $('argmsg').textContent = 'Got it. It goes up if it’s approved.';
    await loadFloor();
  } catch (err) {
    console.error(err);
    $('argmsg').textContent = 'That didn’t send. The floor may be closed right now.';
  }
};

// ---------- start
// Somebody who opens a friend's link came for the windows, so that's where they land.
function readHash() {
  const r = decode(location.hash);
  if (r) {
    rival = r;
    drawRival();
    if (finished) drawResult();
    $('challenge').scrollIntoView({ block: 'center' });
  }
}

addEventListener('hashchange', readHash);
drawVote();
drawWins();
drawTrust();
readHash();
drawFloor();
if (finished) {
  drawResult();
  refresh().catch(console.error);
}
// A vote the counter couldn't take last time goes in now, without bothering anybody.
if (d.live && saved?.waiting)
  store.vote({ ai: saved.ai, home: saved.home, trust: saved.trust }, saved.era).catch(console.error);
// The live arguments load once somebody opens that part, so nobody else uses up a read.
if (d.live) {
  $('floor').addEventListener('toggle', () => loadFloor().catch(console.error), { once: true });
  floor = d.house.map((h) => ({ ...h, moved: 0, reports: 0, ghost: true }));
  drawFloor();
} else loadFloor();
