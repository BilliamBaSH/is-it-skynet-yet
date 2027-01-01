import {
  look,
  THINGS,
  HOME_KEYS,
  PAIRS,
  KINDS,
  THE,
  CROWD,
  MOST_SAVES,
  kind,
  loneliest,
  encode,
  decode,
  isLit,
  splits,
  question,
  argProblem,
  oneSend,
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
  // Screen readers read this out each time it's drawn, so it only gets drawn when the answer changes.
  if (line && $('react').dataset.ai !== me.ai) {
    $('react').dataset.ai = me.ai;
    $('react').innerHTML = `<p><b>${line[0]}</b> ${line[1]} ${says('people')}</p>`;
  }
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

// Each step is a whole point counted from today's number, so the last stop on each side can be a little short of the end.
const reading = (x, i) => {
  const n = +x.value;
  return Math.abs(n - start[i]) < 0.05 ? start[i] : n < 1 ? 0 : n > 99 ? 100 : n;
};
function tryScores() {
  const now = dials.map(reading);
  const at = now.map((n) => d.levels.findLastIndex((l) => n >= l.from));
  const today = now.every((n, i) => n === start[i]);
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
  // This line is about today's numbers, so it goes while somebody's trying others. Its room stays, so nothing moves under a thumb.
  $('gauge').querySelector('.near').style.visibility = today ? '' : 'hidden';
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

for (const x of dials) {
  // A finger that only scrolls past a slider isn't trying it. A touch counts once it moves sideways or lets go, and a scroll puts the number back.
  let from = null;
  let was;
  x.oninput = () => {
    if (from === null) tryScores();
  };
  x.onpointerdown = (e) => {
    from = e.pointerType === 'mouse' ? null : e.clientX;
    was = x.value;
  };
  x.onpointermove = (e) => {
    if (from !== null && Math.abs(e.clientX - from) > 6) {
      from = null;
      tryScores();
    }
  };
  x.onpointerup = x.onchange = () => {
    from = null;
    tryScores();
  };
  x.onpointercancel = () => {
    from = null;
    x.value = was;
    tryScores();
  };
}

// ---------- windows
function drawWins() {
  const s = finished && crowd?.n >= CROWD ? tallyShares(crowd) : null;
  // The numbers come in a moment after the result. Their room is there from the start, so nothing moves under a thumb.
  $('wins').classList.toggle('crowd', !!s);
  $('pcs').hidden = !finished;
  $('pcs').textContent = s ? 'The number is how many visitors lit it.' : '\u00a0';
  for (const w of $('wins').children) {
    const k = w.dataset.k;
    w.setAttribute('aria-pressed', isLit(me, k));
    w.classList.toggle('maybe', k === 'ai' && me.ai === 'unsure');
    w.querySelector('.pane').style.setProperty('--p', s ? s[k].toFixed(2) : 0);
    const pc = w.querySelector('.pc');
    pc.hidden = !finished;
    pc.textContent = s ? `${Math.round(100 * s[k])}%` : '\u00a0';
    w.disabled = finished;
  }
  // A button that vanishes while it still has the focus leaves some screen readers silent, so the focus moves on first.
  const swap = () => {
    $('done').hidden = finished;
    $('redo').hidden = !finished;
  };
  if ([$('done'), $('redo')].includes(document.activeElement)) setTimeout(swap, 100);
  else swap();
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
// Moves the page there, and the focus too, so a keyboard or a screen reader carries on from the same spot.
const go = (x, block) => {
  x.focus({ preventScroll: true });
  x.scrollIntoView({ block });
};
$('done').onclick = () => {
  if (finished) return;
  me.ai ??= 'no';
  me.fresh = true;
  finished = true;
  drawVote();
  if (rival) drawRival();
  save(true);
};
$('redo').onclick = () => {
  finished = false;
  crowd = null;
  $('result').hidden = $('experts').hidden = true;
  drawVote();
  drawWins();
  drawFloor();
  if (rival) drawRival();
  $('wins').firstElementChild.focus({ preventScroll: true });
  $('wins').scrollIntoView({ block: 'center' });
};

let saves = 0;
async function save(jump) {
  drawWins();
  drawResult();
  drawFloor();
  if (jump) go($('result'), 'nearest');
  let note;
  const my = ++saves;
  try {
    if ((await store.vote({ ai: me.ai, home: me.home, trust: me.trust }, era.id)).over)
      note = `The counter only takes ${MOST_SAVES} saves from one person, so it still has an older answer of yours. This one stays on your device.`;
  } catch (e) {
    console.error(e);
    note = e.full
      ? 'So many people voted today that the counter is full. Your answer is saved on this device and goes in the next time you open the page.'
      : 'Your answer is saved on this device, but the counter didn’t take it. It goes in the next time you open the page.';
    // On a slow connection it can still go in after we've said it didn't. Then the note comes off.
    e.later?.then(
      () => {
        if (my === saves) refresh();
      },
      () => {},
    );
  }
  await refresh().catch(console.error);
  if (note && my === saves) drawCount(note);
}

async function refresh() {
  crowd = await store.tally(era.id);
  drawWins();
  if (d.live) drawCount();
  else drawResult();
  drawTrust();
}

const base = d.live ? location.origin + '/' : 'https://your-site/';
const link = () => `${base}${d.live ? `r/${kind(me)}/` : ''}#${encode(me)}`;
const row = () =>
  THINGS.map((t) => (t.key === 'ai' && me.ai === 'unsure' ? '🟧' : isLit(me, t.key) ? '🟨' : '⬛')).join('');
const shareText = () => `Who’s home? I got ${KINDS[kind(me)].name}.\n${row()}\nWhat do you get? #isitskynetyet`;

function drawResult() {
  if (!finished) return;
  const q = question(me);
  const k = KINDS[kind(me)];
  const n = crowd?.n || 0;
  const split = rival && splits(me, rival);
  let h = rival
    ? `<h3 id="duel">${split.length ? `You two split on ${esc(names(split.map((t) => THE[t.key])))}.` : 'You two agree on every window. That’s rare.'}</h3>${rival.ai !== me.ai ? `<p>They say ${sideWord[rival.ai]} on AI. You say ${sideWord[me.ai]}.</p>` : ''}`
    : '';
  h += `<div class="got"><div class="pic" id="pic">${toSvg(card(me, art, { site: d.live ? location.host : '' }))}</div><div><h3>${esc(q.q)}</h3><div class="row"><button class="btn line" id="share">Share it</button><button class="btn line" id="savepic">Save the picture</button></div><p class="fine" id="sharemsg" aria-live="polite"></p><div id="count"></div></div></div>`;
  if (!d.live)
    h += `<p class="fine only">Only in this preview:</p><div class="row"><button class="btn line small" id="pretend">${n > 1 ? 'Remove the made-up votes' : 'Show it with 400 made-up votes'}</button><button class="btn line small" id="asfriend">See what your friend sees</button></div>`;
  $('result').innerHTML = h;
  $('result').hidden = false;
  $('experts').hidden = false;
  drawCount();
  const tell = (t) => {
    $('sharemsg').textContent = t;
    $('sharemsg').scrollIntoView({ block: 'nearest' });
  };
  let busy = false;
  $('share').onclick = async () => {
    if (busy) return;
    busy = true;
    const text = `${shareText()}\n${link()}`;
    try {
      if (d.live && navigator.share) {
        const f = await file();
        // If the phone won't share it, there's still copying. Closing the share sheet isn't a problem to fix.
        try {
          await navigator.share({
            text: shareText(),
            url: link(),
            ...(f && navigator.canShare?.({ files: [f] }) ? { files: [f] } : {}),
          });
          return;
        } catch (e) {
          if (e.name === 'AbortError') return;
        }
      }
      await navigator.clipboard.writeText(text);
      tell('Copied. Paste it wherever you like.');
    } catch {
      tell(`Couldn’t copy it. Here it is: ${text}`);
    } finally {
      busy = false;
    }
  };
  $('savepic').onclick = async () => {
    try {
      const c = await toPicture(card(me, art, { site: d.live ? location.host : '' }));
      if (!c) throw new Error('no canvas');
      const url = c.toDataURL('image/png');
      $('pic').innerHTML =
        `<img src="${url}" width="${c.width}" height="${c.height}" alt="${esc(k.name)}. ${esc(k.line)}">`;
      if (d.live) {
        const a = document.createElement('a');
        a.href = url;
        a.download = 'whos-home.png';
        a.click();
      }
      tell('It’s a picture now. Press and hold it to save it, or right-click on a computer.');
    } catch (e) {
      console.error(e);
      tell('Couldn’t make the picture here. A screenshot works too.');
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
      go($('challenge'), 'center');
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

// What the counter says comes in late, so it sits under the buttons. Drawing it leaves them alone, and a picture somebody is saving too.
function drawCount(note) {
  if (!finished) return;
  const lone = loneliest(me, crowd);
  $('count').innerHTML =
    `${lone ? `<p class="lone"><b>Your loneliest ${lone.on ? 'light' : 'dark window'} is ${esc(THE[lone.key])}.</b> ${lone.share < 0.5 ? 'Only ' : ''}${Math.round(100 * lone.share)}% of ${crowd.n.toLocaleString('en-US')} visitors are with you.</p>` : ''}${note ? `<p class="note" role="alert">${esc(note)}</p>` : ''}`;
}
function drawRival() {
  const lit = THINGS.filter((t) => isLit(rival, t.key)).length;
  $('challenge').hidden = false;
  $('challenge').textContent =
    `Somebody sent you this. They got ${KINDS[kind(rival)].name}, with ${lit} of 8 windows lit. ${finished ? 'You already did yours, so here’s how you two compare.' : 'Do yours and see where you split.'}`;
}

// ---------- would you take an AI's word for it
function drawTrust() {
  if (!$('trustrow')) return;
  for (const b of $('trustrow').children) b.setAttribute('aria-pressed', b.dataset.t === me.trust);
  $('trustsay').hidden = !me.trust;
  if (!me.trust) return;
  const n = crowd ? crowd.tyes + crowd.tno + crowd.tunsure : 0;
  $('trustsay').textContent =
    `${{ yes: 'Bold. It also says it loves your business idea.', no: 'Then what would it have to do?', unsure: 'You’ve got until they ask you back.' }[me.trust]}${n >= CROWD ? ` ${Math.round((100 * crowd.tyes) / n)}% of visitors would believe them.` : ''}`;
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
  // The file from the counter doesn't say where our own quotes come from, so that gets added back.
  floor = [
    ...got.map((g) => ({ ...g, proof: d.house.find((h) => h.id === g.id)?.proof })),
    ...d.house
      .filter((h) => !got.some((g) => g.id === h.id))
      .map((h) => ({ ...h, moved: 0, reports: 0, ghost: d.live })),
  ];
  drawFloor();
}

$('args').onclick = async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const li = b.closest('li');
  const id = li.dataset.id;
  const a = floor.find((x) => x.id === id);
  const row = [...$('args').children].indexOf(li);
  const moved = b.dataset.act === 'moved';
  b.disabled = true;
  try {
    if (moved) {
      await store.moved(id);
      if (d.live) a.moved++;
    } else await store.report(id, a);
    // The list is drawn again, so say what happened and stay on the same row.
    drawFloor();
    $('argsay').textContent = moved ? 'Counted. That one moved you.' : 'Reported. You won’t see it again.';
    const at = $('args').children[row] || $('args').lastElementChild;
    if (at) {
      at.tabIndex = -1;
      at.focus({ preventScroll: true });
    }
  } catch (err) {
    console.error(err);
    b.textContent = 'Didn’t save. Try again later.';
    b.disabled = false;
    b.focus({ preventScroll: true });
  }
};
$('argue').onsubmit = oneSend($('argtext'), async (text) => {
  const bad = argProblem(text);
  $('argmsg').textContent = bad || 'Sending…';
  if (bad) return false;
  try {
    await store.argue({ text, side: me.ai, pair: question(me).pair });
    $('argtext').value = '';
    $('argmsg').textContent = 'Got it. It goes up if it’s approved.';
    await loadFloor();
    return true;
  } catch (err) {
    console.error(err);
    $('argmsg').textContent = 'That didn’t send. The floor may be closed right now.';
    return false;
  }
});

// ---------- start
// Somebody who opens a friend's link came for the windows, so that's where they land.
function readHash() {
  const r = decode(location.hash);
  if (r) {
    rival = r;
    drawRival();
    if (finished) {
      drawResult();
      go($('result'), 'start');
    } else go($('challenge'), 'center');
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
