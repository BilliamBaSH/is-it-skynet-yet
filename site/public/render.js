// Draws the page from the results. It never works anything out: if a number is wrong here, fix it in math/.
import { look, SPLIT, THINGS, esc, day, hours, search, currentRelease } from './core.js';
import { art } from './art.js';

// A level with everything the page needs to show it.
export const level = (d, key) => {
  if (key === 'split') return { key, ...SPLIT, index: -1 };
  const i = d.levels.findIndex((l) => l.key === key);
  return { ...d.levels[i], ...look(key), index: i, to: d.levels[i + 1]?.from ?? 100 };
};
export function facts(d) {
  const last = currentRelease(d.releases, d.today);
  return {
    ms: d.meters,
    used: d.meters.filter((m) => d.used.includes(m.key)),
    v: level(d, d.level),
    skill: level(d, d.skills.latest.level),
    last,
  };
}

const join = (l, w = 'and') => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${w} ${l.at(-1)}`);
const when = (s) =>
  s.length > 10
    ? new Date(s).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/New_York',
      }) + ' ET'
    : day(s, false);

export function scale(d) {
  const { v, used, skill } = facts(d);
  const rows = d.levels
    .map((l) => level(d, l.key))
    .reverse()
    .map((l) => {
      return `<li style="background:${l.bg};color:${l.fg}"><b>${l.name}</b><span class="flags">${
        l.key === v.key
          ? '<em>Do people think it’s conscious?</em>'
          : v.key === 'split'
            ? used
                .filter((m) => m.level === l.key)
                .map((m) => `<em>${GROUP[m.key]}</em>`)
                .join('')
            : ''
      }${l.key === skill.key ? '<em class="b">Can it do your job?</em>' : ''}</span></li>`;
    });
  return `<ol class="scale" aria-label="AI terror scale, highest first">${rows.join('')}</ol>`;
}
export function scaleRead(d) {
  const { v, used, skill } = facts(d);
  const s = d.skills.latest;
  return `<div><h3>Do people think it’s conscious? ${v.name}.</h3><p>${standings(used)} Each level is 20 points.</p></div>
<div><h3>Can it do your job? ${skill.name}.</h3><p>${esc(s.name)} finishes a ${hours(s.min).replace(' h', '-hour')} job about half the time, <a href="${d.skills.url}">says METR</a>. That’s ${d.skills.steps[skill.index].says.replace(' or more', '')}${s.min < 1.1 * d.skills.steps[skill.index].from ? ', just barely' : ''}. METR’s own range runs from ${hours(s.low)} to ${Math.round(s.high / 60).toLocaleString('en-US')} h, so don’t lean on that number too hard.</p></div>`;
}
// One decimal, and no “.0”.
export const one = (x) => String(+x.toFixed(1));
// What each group is called in a sentence, and what each one says today.
export const GROUP = {
  people: 'The poll',
  experts: 'The experts',
  news: 'The superintelligence pieces',
  models: 'The models',
};
export const INSIDE = {
  people: 'in the poll',
  experts: 'with the experts',
  news: 'in the superintelligence pieces',
  models: 'with the models',
};
const be = (m) => (m.key === 'people' ? 'is' : 'are');
const lower = (s) => s[0].toLowerCase() + s.slice(1);
export const standings = (used) =>
  `${GROUP[used[0].key]} ${be(used[0])} at ${one(used[0].score)}%${used
    .slice(1)
    .map((m, i, l) => `${i === l.length - 1 ? ' and' : ','} ${lower(GROUP[m.key])} ${be(m)} at ${one(m.score)}%`)
    .join('')}.`;
export const whoSays = (d) =>
  facts(d)
    .used.map((m) => `${GROUP[m.key]} ${m.key === 'people' ? 'says' : 'say'} “${look(m.level).word}”`)
    .join(' ');

export function bar(c, label) {
  const t = c.yes + c.unsure + c.no;
  // The word goes in when there's room, so nobody has to tell the colors apart.
  const word = { yes: [20, 'yes'], unsure: [32, 'not sure'], no: [20, 'no'] };
  const seg = ['yes', 'unsure', 'no']
    .filter((k) => c[k] > 0)
    .map((k) => {
      const p = (100 * c[k]) / t;
      return `<i class="${k}${p < 11 ? ' thin' : ''}" style="width:${p.toFixed(2)}%">${p >= 4.5 ? Math.round(p) : ''}${p >= word[k][0] ? ` ${word[k][1]}` : ''}</i>`;
    });
  return `<span class="bar" role="img" aria-label="${esc(label)}: ${['yes', 'unsure', 'no'].map((k) => `${Math.round((100 * c[k]) / t)}% ${k === 'unsure' ? 'not sure' : k}`).join(', ')}">${seg.join('')}</span>`;
}

// The panel's answers are shown, but they never feed the word. Until there are real ones, nobody's been asked.
export const askedAIs = (d) => !!d.panel && !d.panel.madeUp;
export function meterRows(d) {
  const { ms } = facts(d);
  const { windowDays, minItems } = d.rule;
  const note = {
    people: (m) => `${m.n.toLocaleString('en-US')} US adults, ${m.asOf}, asked if any AI today is “sentient”`,
    experts: (m) => `${m.n} ${m.n === 1 ? 'piece' : 'pieces'} in the last ${windowDays} days, one per person`,
    news: (m) =>
      `${m.n} ${m.n === 1 ? 'article or paper' : 'articles and papers'} read from the last ${windowDays} days, ${d.news?.waiting.length || 0} waiting. Do they say superintelligence is here now?`,
    models: (m) =>
      m.n || askedAIs(d)
        ? `I asked a few${m.n ? '' : ' by hand'}. That doesn’t count toward the word.`
        : `Not run yet. Every model gets the same question, ${d.roster.protocol.runs} times.`,
  };
  return ms
    .map(
      (m) =>
        `<button class="meter" type="button" data-sphere="${m.key}" ${m.key === 'people' || (!m.n && m.key !== 'news') ? 'data-to="' + (m.key === 'people' ? 'years' : 'panelmath') + '"' : ''}><b>${m.name}</b>${m.n ? bar(m, m.name) : `<span class="bar empty">${m.key === 'news' && d.news?.waiting.length ? 'Not read yet' : m.key === 'experts' || m.key === 'news' ? 'Nothing new enough' : 'No answers yet'}</span>`}<small>${note[m.key](m)}${m.n && !m.counts && m.key !== 'models' ? ` Needs ${minItems} to count.` : ''}</small></button>`,
    )
    .join('');
}

export function split(d) {
  const r = [...facts(d).used].sort((a, b) => b.score - a.score);
  const hi = r[0];
  const lo = r.at(-1);
  if (r.length < 2) return '';
  const many = (m) => m.key !== 'news';
  return `${hi.name} ${many(hi) ? 'lean' : 'leans'} furthest toward yes, at ${Math.round(hi.score)} in 100. ${lo.name} ${many(lo) ? 'lean' : 'leans'} least, at ${Math.round(lo.score)}. Tap one to read what’s behind it.`;
}

// Shown on every piece it applies to: who pays the author, and when the two readers didn't agree.
const SAID = { yes: 'yes', no: 'no', unsure: 'not sure' };
export const paid = (i) => (i.paid ? `<p class="why"><b>Works for an AI company:</b> ${esc(i.paid)}</p>` : '');
const split2 = (i) =>
  i.second && i.second !== i.side ? `<p class="why">The second reader said ${SAID[i.second]}: ${esc(i.why2)}</p>` : '';
export function item(i) {
  return `<li class="item"><i class="chip ${i.side}">${i.side === 'unsure' ? 'Not sure' : i.side === 'yes' ? 'Yes' : 'No'}</i><div><b>${esc(i.text)}</b><p>${esc(i.src)}, ${day(i.date)}${i.old ? ', too old to count now' : ''}</p>${i.why ? `<p class="why">${esc(i.why)}</p>` : ''}${paid(i)}${split2(i)}<p><a class="real" href="${esc(i.url)}" rel="noopener nofollow">${i.from === 'experts' || i.free ? 'Read it, free' : i.from === 'news' && !i.free ? `Read it at ${esc(i.src)}` : 'Read the whole answer'}</a></p></div></li>`;
}
export function list(d, f, max) {
  const hits = search(d.items, f);
  return {
    n: hits.length,
    html: hits.slice(0, max).map(item).join('') || '<li class="none">Nothing matches. Try one short word.</li>',
  };
}

export function building() {
  return THINGS.map(
    (t) =>
      `<button type="button" class="win" data-k="${t.key}" aria-pressed="false"><span class="pane">${art(t.key)}</span><span class="nm">${t.name}</span><span class="pc" hidden></span></button>`,
  ).join('');
}

// Three strips on one clock: what it can do, what people believe, how much the press talks.
export function span(d) {
  const from = +d.polls.main.waves[0].date.slice(0, 4);
  const to = +d.today.slice(0, 4) + 1;
  return { from, to, t0: Date.parse(`${from}-01-01`), t1: Date.parse(`${to}-01-01`) };
}
export function years(d, W) {
  const L = 0;
  const R = 0;
  const w = W - L - R;
  const { from, to, t0, t1 } = span(d);
  const x = (s) => L + (w * (Date.parse(s) - t0)) / (t1 - t0);
  const wide = W > 620;
  // Newest first. A line never runs through a newer name: where it would, its own name goes one row lower.
  const labels = d.releases.filter((r) => r.big).map((r, i) => ({ name: r.name, at: x(r.date), end: i !== 1, row: 0 }));
  [...labels].reverse().forEach((r, i, l) => {
    for (const n of l.slice(0, i))
      if (n.end && n.at - 12 - 9 * n.name.length < r.at) r.row = Math.max(r.row, n.row + 1);
  });
  const top = 34 + 18 * Math.max(...labels.map((r) => r.row));
  const A = 150;
  const B = 150;
  const C = 130;
  const G = 58;
  const yA = top + 30;
  const yB = yA + A + G;
  const yC = yB + B + G;
  const H = yC + C + 30;
  const la = (m) => yA + A - (A * Math.log10(m / 0.5)) / Math.log10(6000 / 0.5);
  const lb = (p) => yB + B - (B * p) / 60;
  const lc = (n) => yC + C - (C * n) / 92;
  const f = (n) => n.toFixed(1);
  let s = '';
  for (let y = from; y < to; y++)
    s += `<line class="yr" x1="${f(x(y + '-01-01'))}" x2="${f(x(y + '-01-01'))}" y1="${top}" y2="${yC + C}"/><text class="ax" x="${f(x(y + '-01-01') + 4)}" y="${H - 8}">${wide ? y : '’' + String(y).slice(2)}</text>`;
  for (const { name, at, end, row } of labels)
    s += `<line class="rel" x1="${f(at)}" x2="${f(at)}" y1="${14 + row * 18}" y2="${yC + C}"/><text class="rl" x="${f(at + (end ? -4 : 4))}" y="${16 + row * 18}" text-anchor="${end ? 'end' : 'start'}">${esc(name)}</text>`;
  s += `<text class="hd" x="0" y="${yA - 8}">What it can do</text>`;
  for (const [m, n] of [
    [1, '1 min'],
    [60, '1 hour'],
    [2400, '40 hours'],
  ])
    s += `<line class="gr" x1="0" x2="${W}" y1="${f(la(m))}" y2="${f(la(m))}"/><text class="ax" x="0" y="${f(la(m) - 4)}">${n}</text>`;
  const P = d.skills.points;
  s +=
    `<path class="ln" d="M${P.map((p) => `${f(x(p.date))} ${f(la(p.min))}`).join('L')}"/>` +
    P.map(
      (p, i) =>
        `<circle class="pt${i === P.length - 1 ? '' : ' small'}" r="${i === P.length - 1 ? 5 : 3}" cx="${f(x(p.date))}" cy="${f(la(p.min))}"/>`,
    ).join('');
  s += `<text class="hd" x="0" y="${yB - 8}">Who says some AI is sentient</text>`;
  for (const p of [0, 50])
    s += `<line class="gr" x1="0" x2="${W}" y1="${f(lb(p))}" y2="${f(lb(p))}"/><text class="ax" x="0" y="${f(lb(p) - 4)}">${p}%</text>`;
  const V = d.polls.main.waves;
  for (const p of V.filter((p) => p.unsure))
    s += `<rect class="fog" x="${f(x(p.date) - 9)}" width="18" y="${f(lb(p.yes + p.unsure))}" height="${f(lb(p.yes) - lb(p.yes + p.unsure))}"/>`;
  const fog = V.find((p) => p.unsure);
  s += `<text class="ax" x="${f(x(fog.date) - 14)}" y="${f(lb(fog.yes + fog.unsure) + 12)}" text-anchor="end">Not sure</text>`;
  s +=
    `<path class="ln" d="M${V.map((p) => `${f(x(p.date))} ${f(lb(p.yes))}`).join('L')}"/>` +
    V.map(
      (p, i) =>
        `<circle class="pt" r="5" cx="${f(x(p.date))}" cy="${f(lb(p.yes))}"/><text class="vl" x="${f(x(p.date) + (i === V.length - 1 ? 3 : 0))}" y="${f(lb(p.yes) + 21)}" text-anchor="${i === V.length - 1 ? 'end' : 'middle'}">${Math.round(p.yes)}</text>`,
    ).join('');
  s += `<text class="hd" x="0" y="${yC - 8}">How much the press talks about it</text>`;
  const bw = w / (to - from);
  Object.entries(d.press.years).forEach(([y, n]) => {
    const i = y - from;
    if (i < 0 || +y >= to) return;
    s += `<rect class="br" x="${f(L + i * bw + 3)}" width="${f(bw - 6)}" y="${f(lc(n))}" height="${f(yC + C - lc(n))}"/><text class="vl" x="${f(L + (i + 0.5) * bw)}" y="${f(lc(n) - 6)}" text-anchor="middle">${n}</text>`;
  });
  return `<svg class="years" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Since ${from} AI went from tasks of ${P[0].min < 1 ? 'under a minute' : hours(P[0].min)} to about ${hours(P.at(-1).min).replace(' h', ' hours')}. The share who say some AI is sentient stayed between ${Math.round(Math.min(...V.map((p) => p.yes)))} and ${Math.round(Math.max(...V.map((p) => p.yes)))} percent. Press articles per year went ${Object.values(d.press.years).join(', ')}.">${s}<line class="cur" y1="${top}" y2="${yC + C}" visibility="hidden"/></svg>`;
}

export function yearsTable(d) {
  const r = (a) => `<tr>${a.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  const pw = d.polls.main.waves.map((w) =>
    r([
      w.label,
      `${w.yes}%`,
      w.no != null ? `${w.no}% no, ${w.unsure}% not sure` : 'we don’t have the split',
      `<a href="${w.url}">${w.n.toLocaleString('en-US')} adults</a>`,
    ]),
  );
  const yg = d.polls.second.waves.map((w) =>
    r([
      w.label,
      `${w.yes}%`,
      '“They already have”',
      `<a href="${w.url}">YouGov, ${w.n.toLocaleString('en-US')} adults</a>`,
    ]),
  );
  const ot = d.polls.others.map((w) => r([w.who, `${w.yes}%`, w.q, `<a href="${w.url}">Source</a>`]));
  return `<div class="scroll"><table><thead><tr><th>Who and when</th><th>Yes</th><th>The rest, or the wording</th><th>Source</th></tr></thead>
<tbody>${[...pw, ...yg, ...ot].join('')}</tbody></table></div><p>${esc(d.polls.main.gap)}</p>`;
}

export function rule(d) {
  const { v, used } = facts(d);
  const on = (l) => (v.key === 'split' ? used.some((m) => m.level === l.key) : l.key === v.key);
  return `<ol class="steps">${d.levels
    .map((x) => level(d, x.key))
    .map(
      (l) =>
        `<li${on(l) ? ' class="on"' : ''}><i style="background:${l.bg}"></i>${l.from} to ${l.to}<span><b>${l.word}</b></span></li>`,
    )
    .join('')}</ol>
<p class="fine">If the groups land on different steps, the page says “${SPLIT.word}” and who says what.</p>
<details><summary>Every answer so far</summary><ul class="log">${d.log.map((x) => `<li>${day(x.date)}<b>${look(x.level).word}</b></li>`).join('')}</ul>
<p class="fine">${d.log.length > 1 ? `It has changed its mind ${d.log.length - 1} ${d.log.length === 2 ? 'time' : 'times'}.` : 'It hasn’t changed its mind yet. Give it a model release or two.'}</p></details>`;
}

// ---------- for the data nerds
const src = (u, t) => `<a href="${esc(u)}" rel="noopener nofollow">${t}</a>`;
// p is one place on the scale, or one per group.
const track = (p, level, num, label, on) =>
  `<li${on ? ' class="on"' : ''}><div class="wr"><span>${label}</span><span class="wv">${num} <b>${level}</b></span></div><div class="track" aria-hidden="true">${[
    p,
  ]
    .flat()
    .map((x) => `<i style="left:${Math.min(99.2, Math.max(0.8, x)).toFixed(1)}%"></i>`)
    .join('')}</div></li>`;
const spell = (n) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][n] ?? n;

export function working(d) {
  const { ms, v, used } = facts(d);
  const what = { experts: 'pieces', news: 'pieces', models: 'answers' };
  const row = (m) => {
    if (!m.counts || m.score == null)
      return `<tr class="off"><th scope="row">${m.name}</th><td colspan="3">${m.key === 'models' ? (m.n || askedAIs(d) ? 'I asked them just to show what they say. Never counted.' : 'Nobody’s asked them yet. Left out.') : m.n ? `${m.n} so far. Left out until there are ${d.rule.minItems}.` : m.key === 'news' && d.news?.waiting.length ? `${d.news.waiting.length} found, none read yet. Left out.` : 'Nothing fresh. Left out.'}</td></tr>`;
    const [a, b] = m.range;
    return `<tr><th scope="row">${m.name}</th><td>${m.key === 'people' ? `${m.yes} of every 100 adults` : `${m.yes} of ${m.n} ${what[m.key]}`}</td><td class="num">${m.score.toFixed(1)}</td><td class="num">${m.key === 'people' ? `${Math.round(a)} to ${Math.round(b)}` : 'Not a poll'}</td></tr>`;
  };
  return `<p class="eq">${standings(used)} ${used.length < 2 ? 'Only one counts today, so its step is the word' : v.key === 'split' ? `They land on different steps. ${whoSays(d)} So the big word is` : `${used.length === 2 ? 'Both' : `All ${spell(used.length)}`} land between ${v.from} and ${v.to}, so that’s the word`}: <b>“${esc(v.word)}”</b></p>
<details><summary>Show the working</summary><div class="scroll mathbox"><table class="math"><thead><tr><th>Who</th><th>Said yes</th><th class="num">Share</th><th class="num">Give or take</th></tr></thead><tbody>${ms.map(row).join('')}</tbody></table></div>
<p class="fine">“Give or take” is how far off the poll could be, since it only asked some people. The rest aren’t random samples, so a range would make them look surer than they are.</p>
<p class="fine">The word only follows yes, so by itself it can’t tell “no” from “nobody knows.” Not sure is ${join(used.map((m) => `${one((100 * m.unsure) / (m.yes + m.unsure + m.no))}% ${INSIDE[m.key]}`))}.</p></details>`;
}

export function doubt(d) {
  const all = d.whatIf;
  const rest = all.slice(1);
  const ours = all[0].level;
  const off = rest.filter((x) => x.level !== ours).length;
  const to = [...new Set(rest.filter((x) => x.level !== ours).map((x) => `“${look(x.level).word}”`))];
  const say = `${off ? `${off} of ${rest.length}` : `None of ${rest.length}`} other ways to do the math ${off === 1 ? 'changes' : 'change'} it.`;
  return `<h3>How sure is the big word? ${say}</h3>
<p>A script did the same math ${spell(rest.length)} other fair ways. ${off ? `${spell(off)[0].toUpperCase() + spell(off).slice(1)} of them ${off === 1 ? 'says' : 'say'} ${to.join(' or ')} instead.` : 'Every one of them gives the same word.'}</p>
<details><summary>See all ${spell(all.length)}</summary><ol class="tracks">${all
    .map((x) =>
      track(
        x.parts.map((p) => p.score),
        esc(look(x.level).word),
        join(x.parts.map((p) => one(p.score))),
        x.label,
        x.ours,
      ),
    )
    .join('')}</ol>
${second(d)}</details>${talk(d)}`;
}
// What the two AIs told each other where they disagreed. The score never uses it.
const CALL = { yes: 'yes', no: 'no', unsure: 'not sure', none: 'no answer in it', off: 'not about this' };
export function talk(d) {
  const t = d.experts.talk;
  if (!t) return '';
  const pct = (m) => (m.n ? Math.round((100 * m.yes) / m.n) : 0);
  const was = (s) => `Claude said ${CALL[s[0]]}, Astra said ${CALL[s[1]]}`;
  const agree = t.list.filter((x) => x.end[0] === x.end[1]).length;
  return `<details id="talk"><summary>What Claude and Astra said to each other</summary>
<p>They read ${t.split} ${t.split === 1 ? 'piece' : 'pieces'} differently, so afterward they talked ${t.list.length === t.split ? (t.split === 1 ? 'it' : 'them') : `${t.list.length} of them`} over. They ended up agreeing on ${agree}.${t.small ? ` Another ${t.small} they only split between “no answer in it” and “not about this,” and neither of those counts.` : ''} None of this changes the big word, which only uses what each one said alone.</p>
<p>Alone, ${pct(t.before)}% yes over ${t.before.n} pieces. After talking, it’d be ${pct(t.after)}% yes over ${t.after.n}.</p>
<ul class="items">${t.list.map((x) => `<li class="item"><div>${src(x.url, esc(x.text))}<p>${esc(x.src)}, ${day(x.date)}. ${was(x.first)}.</p>${x.lines.map(([who, said]) => `<p class="why"><b>${who === 'claude' ? 'Claude' : 'Astra'}:</b> ${esc(said)}</p>`).join('')}<p>${x.end[0] === x.end[1] ? `After talking, both said ${CALL[x.end[0]]}.` : `They still don’t agree. ${was(x.end)}.`}</p></div></li>`).join('')}</ul></details>`;
}

function second(d) {
  const e = d.experts;
  return `<p class="fine">Who sorted the expert pieces: ${e.readers.length > 1 ? `${join(e.readers.map(esc))}. Neither saw the other’s answers.${e.both ? ` They agreed on ${e.agreed} of the ${e.both} they both read.` : ''}` : `${esc(e.readers[0])}, by itself so far.`} No person has checked them.</p>`;
}

export function skillDoubt(d) {
  const s = d.skills.latest;
  const all = [{ ...s, label: 'METR’s standard number', ours: true }, ...(s.alts || [])];
  const lv = (x) => level(d, x.level);
  const off = all.slice(1).filter((x) => lv(x) !== lv(all[0]));
  return `<h3>How sure is the job dial?</h3>
<p>${esc(s.name)} gets ${hours(s.min).replace(' h', ' hours')}, and ${lv(s).name} starts at ${hours(d.skills.steps[lv(s).index].from).replace(' h', '')}. ${off.length ? `METR ran the numbers ${spell(all.length - 1)} other ways, and ${off.length === all.length - 1 ? (off.length === 2 ? 'both land' : 'all land') : `${spell(off.length)} lands`} on ${lv(off[0]).name}.` : ''}</p>
<ol class="tracks">${all.map((x) => track(x.place, lv(x).name, hours(x.min), x.label, x.ours)).join('')}</ol>
<p class="fine">METR’s ranges are wide: ${all.map((x) => `${Math.round(x.low / 60)} to ${Math.round(x.high / 60).toLocaleString('en-US')} hours`).join(', ')}. ${esc(d.skills.aside || '')} ${src(d.skills.url, esc(d.skills.report))}</p>`;
}

// The study behind the evidence line, view by view.
export function evidenceTable(d) {
  const e = d.evidence;
  const group = { yes: 'Pushes toward yes', neither: 'Neither way', no: 'Pushes toward no' };
  const box = (k) => {
    const l = e.views.filter((v) => v.push === k);
    return l.length
      ? `<div><h4>${group[k]} <span class="nb">(${l.length})</span></h4><ul class="views">${l.map((v) => `<li><b>${esc(v.name)}.</b> It’s conscious if ${esc(v.if)}.${v.note ? ` <span class="soft">${esc(v.note)}.</span>` : ''}</li>`).join('')}</ul></div>`
      : '';
  };
  return `<p>${esc(e.how)} It never touches the big word. ${src(e.url, 'Read the study')}, ${day(e.date)}${e.revised ? `, revised ${day(e.revised)}` : ''}.</p>
<div class="pair views2">${['yes', 'neither', 'no'].map(box).join('')}</div>
<h4 class="catch">The catch</h4><ul class="dots">${e.catches.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
}

// How each place gets here, how fresh it is, and why some of them can't be live.
export function placeTable(d) {
  const how = {
    polls: 'Typed in by hand when a new one comes out.',
    experts: `A script searches ${join(d.experts.sources.map((s) => src(s.url, esc(s.who))))} and checks each author’s earlier work.`,
    news: 'Claude looks for headlines with a web search, and a script finds free papers and essays the way it does for the experts. Where an outlet doesn’t let AIs read its articles, they wait for a person.',
    models: askedAIs(d) ? 'Asked by hand, just to show what they say. It never counts.' : 'Nobody’s asked them yet.',
  };
  return `<div class="stacks"><table><thead><tr><th>Place</th><th>How it gets here</th><th>Last looked</th><th class="num">Counting</th><th class="num">Waiting</th></tr></thead>
<tbody>${d.places.map((p) => `<tr><td><b>${p.name}</b></td><td>${p.key === 'models' && p.fresh ? 'Each one gets the same question 20 times.' : how[p.key]}</td><td data-l="Last looked">${p.looked || p.read ? when(p.looked || p.read) : 'Not yet'}</td><td class="num" data-l="Counting">${p.key === 'polls' ? '1 poll' : p.fresh}</td><td class="num" data-l="Waiting">${p.waiting || 0}</td></tr>`).join('')}</tbody></table></div>
<p class="fine">Only the last ${d.rule.windowDays} days count. “Waiting” means it’s been found but not read yet, so it doesn’t count.</p>
${
  d.waiting.list.length
    ? `<details><summary>Newest ones waiting</summary>
<ul class="recipe">${d.waiting.list.map((i) => `<li>${src(i.url, esc(i.text))} <span class="fine">${esc(i.src)}, ${day(i.date, false)}</span></li>`).join('')}</ul></details>`
    : ''
}
${expertRule(d)}${newsRule(d)}`;
}

export const newsRule = (d) =>
  d.news
    ? `<details id="newsrule"><summary>How superintelligence counts</summary><ul class="dots">${d.news.rule.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p>The outlets are ${join(d.news.outlets.map(esc))}.</p></details>`
    : '';

// Who counts as an expert, what we search for, and how much that leaves out.
export function expertRule(d) {
  const e = d.experts;
  const on = d.items.filter((i) => i.sphere === 'experts' && !i.old);
  const by = (k) => on.filter((i) => i.basis === k).length;
  const aside = [
    e.offTopic && `${e.offTopic} ${e.offTopic === 1 ? 'wasn’t' : 'weren’t'} about AI and consciousness`,
    e.repeats && `${e.repeats} ${e.repeats === 1 ? 'was a repeat' : 'were repeats'}`,
  ].filter(Boolean);
  return `<details id="expertrule"><summary>Who counts as an expert</summary><ul class="dots">${e.rule.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<p>${esc(e.fields)} It’s a low bar on purpose, so nobody can say I picked my favorites.</p>
<p>The search turned up ${e.found} pieces. ${aside.length ? `${join(aside)}. Of the rest, ` : ''}${e.passed} were by authors who passed, and ${on.length} of those say something about today’s AI and count.</p></details>
<details><summary>The exact words the script searches for</summary>
<p>${e.phrases.map((w) => `“${esc(w)}”`).join(', ')}, plus titles that put a word like “conscious” next to a word like “AI.” Every side gets the same search.</p></details>
<details><summary>How they get sorted</summary>
<p>${e.readers.length > 1 ? `Two AIs do it: ${join(e.readers.map(esc))}. Each one reads every piece without seeing the other’s answer. The number here is the average of the two.` : `An AI does it: ${esc(e.readers[0])}. One reading isn’t enough, so a second AI from another company is next, and then the number will be the average of the two.`} Each one is a yes, a no or a not sure.</p>
<p>For papers they go by the author’s own summary (${by('abstract')}), for essays the whole thing (${by('whole article')})${by('title') ? `, and ${by('title') === 1 ? 'one had' : `${by('title')} had`} only a title to go on` : ''}. A full paper could say more than its summary does.</p></details>`;
}

// ---------- the part that asks for help
export function method(d) {
  const m = d.method;
  const n = m.changes;
  return `<details class="fold"><summary><h3>Good places to start poking</h3><span>The weak spots we already know about.</span></summary>
<div class="wrongs tight">${m.poke.map((p) => `<div><h4>${esc(p.what)}</h4><p>${esc(p.why)}</p></div>`).join('')}</div></details>
<details class="fold"><summary><h3>Method ${esc(m.version)}</h3><span>Every change to the math, last one ${day(m.date)}.</span></summary>
<p>It gets a new number every time the math changes, so you can say which one you’re picking on.${d.site?.method ? ` ${src(d.site.method, 'Read the whole method')}.` : ''}${d.site?.repo ? ` ${src(d.site.repo, 'Read the code')}.` : ''}</p>
<ul class="dots">${n.map((c) => `<li><b>${esc(c.version)}, ${day(c.date)}.</b> ${esc(c.what)}</li>`).join('')}</ul></details>`;
}
const linked = (l) => (l || []).filter((s) => /^https:\/\//.test(s.url)).map((s) => src(s.url, esc(s.name)));
export function follow(site) {
  const l = linked(site.follow);
  return l.length ? `<p>${esc(site.credit)} is on ${join(l)}.</p>` : '';
}
export function support(site) {
  const l = linked(site.support);
  return l.length
    ? `<p>If you like this kind of thing, you can support ${esc(site.credit)}’s projects on ${join(l, 'or')}.</p>`
    : '';
}

const LINK = { opened: 'Opened', blocked: 'Wouldn’t load' };
export function sourceTable(d) {
  const all = d.sources.list;
  const urls = new Map(all.map((x) => [x.url, x.link]));
  const n = (k) => [...urls.values()].filter((x) => x === k).length;
  return `<p>On ${day(d.sources.checked)} Claude tried ${urls.size} links. ${n('opened') === urls.size ? 'All of them' : n('opened')} opened, and the numbers, quotes and headlines here match them.${n('blocked') ? ` ${n('blocked')} wouldn’t load.` : ''}</p>
<details><summary>Every source that isn’t an expert piece</summary>
<div class="scroll"><table><thead><tr><th>What it’s for</th><th>Where</th><th>Link check</th></tr></thead>
<tbody>${d.sources.list.map((s) => `<tr><td>${esc(s.what)}</td><td>${src(s.url, esc(s.who))}${s.note ? `<br><small>${esc(s.note)}</small>` : ''}</td><td>${LINK[s.link]}</td></tr>`).join('')}</tbody></table></div></details>`;
}
export function itemTable(d) {
  return `<ul class="items">${d.items
    .map((i) => {
      const who =
        i.by === 'model'
          ? 'Taken from the model’s last word.'
          : i.second
            ? i.second === i.side
              ? 'Both readers agreed.'
              : `The second reader said ${SAID[i.second]}.`
            : 'Read once.';
      return `<li class="item"><i class="chip ${i.side}">${i.side === 'unsure' ? 'Not sure' : i.side === 'yes' ? 'Yes' : 'No'}</i><div>${src(i.url, esc(i.text.length > 120 ? i.text.slice(0, 119) + '…' : i.text))}<p>${esc(i.src)}, ${day(i.date)}. ${esc(i.why || '')}${i.paid ? ` Works for an AI company: ${esc(i.paid)}.` : ''}</p>
<p>${who}${i.standing ? ` ${src(i.standing.url, 'Who the author is')}.` : ''}${i.old ? ' Too old to count now.' : ''}</p></div></li>`;
    })
    .join('')}</ul>`;
}
