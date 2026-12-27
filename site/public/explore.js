// The explore page: pick who's speaking, how far back and whose reading to go by, and everything below follows.
import { esc } from './core.js';
import { NAMES, READERS, CLASS, answered, call, countUp, since, buckets } from './explore-core.js';

const $ = (id) => document.getElementById(id);
const num = (n) => n.toLocaleString('en-US');
const web = (u) => (/^https?:\/\//.test(u) ? esc(u) : '');
const SIDES = [
  ['yes', 'y', 'Yes'],
  ['unsure', 'u', 'Not sure'],
  ['no', 'n', 'No'],
];
const SAID = { y: 'yes', u: 'not sure', n: 'no', '-': 'no answer in it', o: 'not about this' };
const PICKS = {
  who: [
    ['people', 'Americans'],
    ['experts', 'Experts'],
    ['papers', 'Papers'],
  ],
  span: [
    ['90', '90 days'],
    ['365', '1 year'],
    ['1095', '3 years'],
    ['all', 'All of it'],
  ],
  reader: [
    ['claude', 'Claude'],
    ['astra', 'Astra'],
    ['gemini', 'Gemini'],
    ['agree', 'Where they agree'],
  ],
  place: [
    ['any', 'Anywhere'],
    ['j', 'Journals and books'],
    ['z', 'Zenodo'],
    ['e', 'Everywhere else'],
  ],
  side: [
    ['any', 'Any answer'],
    ['y', 'Yes'],
    ['u', 'Not sure'],
    ['n', 'No'],
  ],
};
const pick = { who: 'papers', span: '365', reader: 'claude', place: 'any', side: 'any' };
const KEY = 'see-it-your-way-1';
try {
  const old = JSON.parse(localStorage.getItem(KEY));
  for (const k in pick) if (PICKS[k].some(([v]) => v === old?.[k])) pick[k] = old[k];
} catch {
  /* nothing saved */
}
for (const k in PICKS)
  $(k).innerHTML = PICKS[k]
    .map(
      ([v, t]) =>
        `<input type="radio" name="${k}" id="${k}-${v}" value="${v}"${pick[k] === v ? ' checked' : ''}><label for="${k}-${v}">${t}</label>`,
    )
    .join('');

const d = { ...JSON.parse($('data').textContent), papers: null };
let shown = 10;
let failed = false;
let mine = [];
let later;
const from = () => since(pick.who === 'papers' ? d.gathered : d.today, pick.span);
const when = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
// One line for screen readers, said once the page has stopped moving. Said right away, it gets lost among everything else that changes.
const say = (text) => {
  clearTimeout(later);
  later = setTimeout(
    (x) => {
      x.textContent = text;
    },
    500,
    $('say'),
  );
};
const spanSay = () =>
  ({ 90: 'from the last 90 days', 365: 'from the last year', 1095: 'from the last 3 years', all: 'since 2018' })[
    pick.span
  ];
const bar = (t, label) => {
  const n = t.yes + (t.unsure || 0) + (t.no || 0) + (t.rest || 0);
  const p = (k) => (100 * (t[k] || 0)) / n;
  const l = ['yes', 'unsure', 'no', 'rest'].filter((k) => t[k]);
  return n
    ? `<div class="bar" role="img" aria-label="${label}: ${l.map((k) => `${Math.round(p(k))}% ${{ yes: 'yes', unsure: 'not sure', no: 'no', rest: 'no or not sure' }[k]}`).join(', ')}">${l.map((k) => `<i class="${k}${p(k) < 9 ? ' thin' : ''}" style="flex:${p(k)} 1 0">${k === 'rest' || p(k) < 3 ? '' : Math.round(p(k))}</i>`).join('')}</div>`
    : '';
};
const key = `<ul class="key">${SIDES.map(([k, , t]) => `<li><i class="${k}"></i>${t}</li>`).join('')}</ul>`;
const small = (n) => (n < 30 ? ` That’s only ${n}, so one or two papers can swing it.` : '');
const pct = (a, b) => (a && Math.round((100 * a) / b) === 0 ? 'Under 1%' : `${Math.round((100 * a) / b)}%`);

function drawPeople() {
  const inside = d.poll.waves.filter((w) => w.date >= from());
  const W = inside.length ? inside : d.poll.waves.slice(-1);
  const w = W.at(-1);
  const more = d.second.waves.filter((x) => x.date >= from());
  $('result').innerHTML = `<p class="n">${Math.round(w.yes)}%</p><h2>of US adults say some AI today is sentient</h2>
${bar(w, w.label)}${key}<p class="fine">${inside.length ? '' : 'There’s no newer poll, so this is the latest one. '}${num(w.n)} people, ${esc(w.label)}, asked “${esc(d.poll.question)}” It’s good to about 3 points either way. <a href="${web(w.url)}">Sentience Institute</a></p>`;
  $('timebox').hidden = W.length < 2;
  $('timeh').textContent = 'The same question over the years';
  $('timesay').textContent =
    `It was ${Math.round(W[0].yes)}% in ${W[0].date.slice(0, 4)} and it’s ${Math.round(w.yes)}% now${Math.abs(W[0].yes - w.yes) < 3 ? ', so it’s barely moved' : ''}.`;
  $('cols').hidden = true;
  $('people')?.remove();
  $('cols').insertAdjacentHTML(
    'afterend',
    `<div id="people">${W.map((x) => `<div class="who"><b>${esc(x.label)}</b>${bar(x.no == null ? { yes: x.yes, rest: 100 - x.yes } : x, esc(x.label))}</div>`).join('')}</div>`,
  );
  $('timefine').innerHTML =
    `${W.some((x) => x.no == null) ? 'The striped part is no and not sure together, because we don’t have the split for 2021. ' : ''}${more.length ? `YouGov asks a different question, how likely AI is to become conscious someday, and ${more.map((x) => `${x.yes}% said it already has (<a href="${web(x.url)}">${esc(x.label)}</a>)`).join(', ')}.` : ''}`;
}

function drawExperts() {
  const x = d.windows.find((w) => String(w.days) === pick.span);
  const n = x ? x.yes + x.unsure + x.no : 0;
  if (!n) {
    $('result').innerHTML = '<h2>No expert pieces in this one</h2>';
    $('timebox').hidden = true;
    return;
  }
  $('result').innerHTML =
    `<p class="n">${pct(x.yes, n)}</p><h2>of ${n} expert pieces ${spanSay()} say AI is conscious</h2>
${bar(x, 'Expert pieces')}${key}<p class="fine">${x.readers > 1 ? 'Claude and Astra each read these alone, and this is the average of the two. It’s the expert number on the front page.' : 'Only Claude has read the older ones, so this one doesn’t count toward the big word.'} Each person counts once, with their latest piece. No person has checked it.${x.readers > 1 ? '' : ` At least three of the ${d.windows.at(-1).yes} yes answers in the last 3 years are people writing about an AI they built or prompted themselves.`}</p>`;
  $('timebox').hidden = true;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function drawPapers() {
  const all = d.papers.filter((p) => p[0] >= from() && (pick.place === 'any' || p[1] === pick.place));
  const t = countUp(all, pick.reader);
  const agree = pick.reader === 'agree';
  const name = NAMES[pick.reader];
  const where =
    pick.place === 'any'
      ? ''
      : pick.place === 'e'
        ? ' posted everywhere else'
        : pick.place === 'z'
          ? ' on Zenodo'
          : ' in journals and books';
  const rest = all.length - t.n;
  const off = agree ? 0 : all.filter((p) => call(p[2], pick.reader) === 'o').length;
  $('result').innerHTML = t.n
    ? `<p class="n">${pct(t.yes, t.n)}</p><h2>${agree ? `of the ${num(t.n)} papers where all three AIs gave the same answer say AI is conscious` : `of the ${num(t.n)} papers where ${name} found an answer say AI is conscious`}</h2>
${bar(t, 'Papers')}${key}<p class="fine">There are ${num(all.length)} papers${where} ${spanSay()}, up to ${when(d.gathered)}. ${agree ? `On the other ${num(rest)} they gave different answers, or found none.` : `In the other ${num(rest)}, ${name} found no answer. It called ${num(off)} of those not about AI being conscious at all.`}${small(t.n)}</p>
<p class="fine" style="margin-top:8px">${pick.place === 'j' ? 'Some journals check a lot harder than others' : 'Anybody can upload a paper'}, and no person has checked how the AIs read them, so this isn’t what scientists think.${pick.place === 'any' ? '' : ' A script split them by the name of the place, so some are in the wrong group.'}</p>`
    : `<h2>No answers in this one</h2>
<p class="fine" style="margin-top:8px">None of the ${num(all.length)} papers${where} ${spanSay()} ${agree ? 'got the same answer from all three AIs' : `had an answer ${name} could find`}. Try looking further back.</p>`;
  $('three').innerHTML =
    [...READERS, 'agree']
      .map((r) => {
        const x = countUp(all, r);
        return `<div class="who"><b>${NAMES[r] || 'All three agree'}</b>${bar(x, NAMES[r] || 'All three agree') || '<span></span>'}<p class="fine">${x.n ? `${num(x.n)} with an answer: ${num(x.yes)} yes, ${num(x.unsure)} not sure, ${num(x.no)} no` : 'No answers'}</p>
</div>`;
      })
      .join('') + key;
  // Over time
  $('timebox').hidden = !t.n;
  $('cols').hidden = false;
  $('people')?.remove();
  const { step, out } = buckets(d.gathered, pick.span);
  const T = out.map((b) => ({
    ...b,
    ...countUp(
      all.filter((p) => p[0].slice(0, 7) >= b.from && p[0].slice(0, 7) < b.to),
      pick.reader,
    ),
  }));
  const max = Math.max(1, ...T.map((x) => x.n));
  const phone = innerWidth < 600;
  $('timeh').textContent = { 12: 'Year by year', 3: 'Every three months', 1: 'Month by month' }[step];
  $('timesay').textContent =
    `How many papers had an answer, and what it was, ${agree ? 'where all three AIs agree' : `going by ${name}`}. Each column goes yes, not sure and no, from the top down.`;
  $('cols').innerHTML = T.map((x, i) => {
    const y = x.from.slice(0, 4);
    const m = MON[+x.from.slice(5) - 1];
    const lab =
      step === 12
        ? phone
          ? `’${y.slice(2)}`
          : y
        : step === 3
          ? x.from.endsWith('-01') || (!i && !T[1]?.from.endsWith('-01'))
            ? y
            : ''
          : `${phone ? m[0] : m}${!i || m === 'Jan' ? `<br>${phone ? `’${y.slice(2)}` : y}` : ''}`;
    const full = step === 12 ? y : `${m} ${y}`;
    return `<li><div role="img" aria-label="${full}: ${x.yes} yes, ${x.unsure} not sure, ${x.no} no" title="${full}: ${x.yes} yes, ${x.unsure} not sure, ${x.no} no"><b>${x.n || ''}</b>
${SIDES.map(([k]) => (x[k] ? `<u class="${k}" style="height:${((72 * x[k]) / max).toFixed(2)}%"></u>` : '')).join('')}<span>${lab}</span></div></li>`;
  }).join('');
  const jan = all.filter((p) => p[0].endsWith('-01-01') && answered(call(p[2], pick.reader))).length;
  $('timefine').textContent =
    `${step < 12 && jan ? `Some sources only know the year and put January 1, so January looks bigger than it was. ${jan} of these ${jan === 1 ? 'is' : 'are'} dated that way. ` : ''}${step === 12 ? '2026 may look bigger than it is, because more people are uploading their own work. ' : ''}${step < 12 ? 'The first and last ones are only part of their stretch.' : ''}`;
  mine = all;
  drawList();
}

function drawList() {
  const q = $('q').value.trim().toLowerCase();
  const l = mine.filter((p) => {
    const c = call(p[2], pick.reader);
    return answered(c) && (pick.side === 'any' || c === pick.side) && (!q || p[3].toLowerCase().includes(q));
  });
  $('listsay').textContent =
    pick.reader === 'agree'
      ? 'These are the papers where all three AIs gave the same answer, newest first.'
      : `These are the papers where ${NAMES[pick.reader]} found an answer, newest first. The tags show what each AI called it.`;
  $('hits').textContent = `${num(l.length)} ${l.length === 1 ? 'paper' : 'papers'}`;
  $('list').innerHTML = l
    .slice(0, shown)
    .map(
      ([date, , code, title, url, where]) =>
        `<li>${web(url) ? `<a href="${web(url)}" rel="noopener nofollow">${esc(title)}</a>` : `<strong>${esc(title)}</strong>`}<p class="fine">${where ? `${esc(where)}, ` : ''}${date.endsWith('-01-01') ? date.slice(0, 4) : when(date)}</p>
<div class="said">${READERS.map((r, i) => `<span class="${CLASS[code[i]]}">${NAMES[r]}: ${SAID[code[i]]}</span>`).join(' ')}</div></li>`,
    )
    .join('');
  $('more').hidden = l.length <= shown;
}

// After the back button, Chrome puts back the buttons you’d left on, whatever’s been picked in another tab since.
const match = () => {
  for (const k in pick) $(`${k}-${pick[k]}`).checked = true;
};
addEventListener('pageshow', match);
function draw() {
  const who = pick.who;
  const no = who === 'experts';
  const wait = who === 'papers' && !d.papers;
  $('span-all').disabled = no;
  if (no && pick.span === 'all') pick.span = '1095';
  match();
  $('spanhint').hidden = !no;
  $('spanhint').textContent = 'The expert list goes back 3 years.';
  for (const id of ['paperbox', 'threebox', 'timebox', 'listbox']) $(id).hidden = who !== 'papers' || wait;
  if (wait)
    $('result').innerHTML = failed
      ? '<h2>The papers didn’t load</h2><p class="fine" style="margin-top:8px">Reload the page to try again. Americans and Experts still work.</p>'
      : '<p class="fine" style="min-height:90vh">Loading the papers…</p>';
  else ({ people: drawPeople, experts: drawExperts, papers: drawPapers })[who]();
}

$('picks').onsubmit = (e) => e.preventDefault();
document.addEventListener('change', (e) => {
  if (!(e.target.name in pick)) return;
  pick[e.target.name] = e.target.value;
  shown = 10;
  draw();
  say(
    e.target.name === 'side'
      ? $('hits').textContent
      : ['.n', 'h2'].map((x) => $('result').querySelector(x)?.textContent).join(' '),
  );
  try {
    localStorage.setItem(KEY, JSON.stringify(pick));
  } catch {
    /* fine without it */
  }
});
$('q').oninput = () => {
  shown = 10;
  drawList();
  say($('hits').textContent);
};
$('more').onclick = () => {
  const at = shown;
  shown += 10;
  drawList();
  $('list').children[at]?.querySelector('a')?.focus({ preventScroll: true });
};
let wide = innerWidth < 600;
addEventListener('resize', () => {
  if (wide !== innerWidth < 600) {
    wide = !wide;
    draw();
  }
});
draw();
fetch('papers.json')
  .then((r) => {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  })
  .then((x) => {
    if (!x?.papers?.length) throw new Error('No papers');
    d.papers = x.papers;
  })
  .catch((e) => {
    console.error(e);
    failed = true;
  })
  .then(() => {
    if (pick.who === 'papers') draw();
  });
