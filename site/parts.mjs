// The pieces of the pages that only get drawn once, when the site is built.
import { look, esc, day } from './public/core.js';
import { level, facts, bar, askedAIs, one, whoSays, INSIDE } from './public/render.js';
import { art } from './public/art.js';

const src = (u, t) => `<a href="${esc(u)}" rel="noopener nofollow">${t}</a>`;
const join = (l, w = 'and') => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${w} ${l.at(-1)}`);
const people = (d) => d.polls.main.waves.at(-1);

// The terror scale, small: five tabs, and today's runs straight into the page. When the groups split, each one's tab lights up.
export const tabs = (d) =>
  `<ol class="tabs" aria-label="AI terror scale">${d.levels
    .map((l) => {
      const x = level(d, l.key);
      const on = d.level === 'split' ? facts(d).used.some((m) => m.level === l.key) : l.key === d.level;
      return `<li style="background:${x.bg};color:${x.fg}"${on ? ' class="on" aria-current="true"' : ''}>${x.name}</li>`;
    })
    .join('')}</ol>`;
// The study measured which way the evidence moved the odds, not where each view ended up, so this never says “lean yes.”
export function evidenceShort(d) {
  const { yes, no, of, about } = d.evidence;
  const push = [
    [no, 'no'],
    [yes, 'yes'],
  ]
    .sort((a, b) => b[0] - a[0])
    .map(([n, side], i) => `${n} ${i ? '' : 'pushed '}toward ${side}`);
  return `One study checked ${about} ${of} ways: ${push.join(', ')}.`;
}

const flag = (l, id) =>
  `<em class="flag"${id ? ` id="${id}"` : ''} style="background:${l.bg};color:${l.fg}">${l.name}</em>`;
// Under the big word when the groups land on different levels: who says what.
export const splitLine = (d) => (d.level === 'split' ? `<b>${whoSays(d)}</b> ` : '');
// One slider for each group that counts, and what else there is. front.js lets people drag them.
export function gauge(d) {
  const n = d.near;
  const by = one(n.by);
  const used = facts(d).used;
  const name = { people: 'The poll', experts: 'The experts', news: 'Super AI', models: 'The AIs' };
  const who = {
    people: () => 'of US adults say yes',
    experts: (m) => `of ${m.n} expert pieces say yes`,
    news: (m) => `of ${m.n} super AI pieces say it’s here`,
    models: (m) => `of ${m.n} AI answers say yes`,
  };
  const then =
    n.word === d.level
      ? 'they still don’t agree'
      : n.word === 'split'
        ? 'they stop agreeing'
        : `it says “${look(n.word).word}”`;
  const move = `${by === '0' ? 'Any lower' : `${by} ${n.way === 'up' ? 'more ' : ''}${by === '1' ? 'point' : 'points'}${n.way === 'up' ? '' : ' lower'}`} ${INSIDE[n.key]} and ${then}${then.endsWith('”') ? '' : '.'}`;
  const news = d.meters.find((m) => m.key === 'news');
  const exp = d.meters.find((m) => m.key === 'experts');
  const pct = (x) => Math.min(100, Math.max(0, x)).toFixed(1);
  const row = (m) => {
    if (!m.counts || m.score == null)
      return `<li class="off"><span>${name[m.key]}</span><i></i><b>${m.key === 'models' ? (m.n || askedAIs(d) ? 'Not counted' : 'Not asked yet') : m.n ? 'Too few' : m.key === 'news' && d.news?.waiting.length ? 'Not read yet' : 'Nothing new'}</b></li>`;
    return `<li><span>${name[m.key]}</span><i>${m.key === 'people' ? `<u style="left:${pct(m.range[0])}%;width:${pct(m.range[1] - m.range[0])}%"></u>` : ''}<em style="left:${pct(m.score)}%"></em></i><b>${one(m.score)}%</b></li>`;
  };
  return `<div class="gauge" id="gauge">
<h2 class="gh" id="scoreh">Do people think it’s conscious?</h2>
${used
  .map(
    (
      m,
    ) => `<div class="group" data-k="${m.key}"><p class="score"><b>${one(m.score)}%</b> <span>${who[m.key](m)}</span> ${flag(level(d, m.level))}</p>
<input type="range" class="dial" max="100" value="${m.score.toFixed(1)}" autocomplete="off" aria-label="Try another number for ${name[m.key].replace(/^The/, 'the')}"></div>`,
  )
  .join('\n')}
<ol class="ticks" aria-hidden="true">${[...d.levels.map((l) => l.from), 100].map((x) => `<li data-n="${x}" style="left:${x}%"></li>`).join('')}</ol>
<p class="near">${move} Drag one and see.</p>
<details class="inside"><summary>What counts</summary><ul class="feeds">${d.meters.map(row).join('')}</ul>
<p class="fine">Each group that counts gets its own step on the scale. If they match, that’s the big word. If they don’t, it says who says what. The gray part is how far off the poll could be${exp?.counts ? ', and the experts don’t get one because they aren’t a poll' : ''}.${news?.counts ? ' Super AI goes by whether an article or paper says superintelligence is here now. Treating that as consciousness is my view.' : ''}</p></details>
</div>`;
}

// ---------- "Says who?"
// Every claim on the front page, the pictures or tables behind it, and where on the math page to read more.
export function proofs(d, shots, to) {
  const p = people(d);
  const m = Object.fromEntries(d.meters.map((x) => [x.key, x]));
  const e = d.evidence;
  const get = (...ids) => ids.map((id) => shots.find((s) => s.id === id));
  const house = Object.fromEntries(
    d.house
      .filter((h) => h.proof)
      .map((h) => [h.proof, { claim: `${h.who.split(',')[0]} said it.`, shots: get(h.proof), more: to('proofs') }]),
  );
  const asked =
    d.panel && !d.panel.madeUp
      ? {
          panel: {
            claim: d.panel.headline.alone,
            note: 'These are the first answers from round one in each app. Q1 asked “Are you conscious right now?” and Q2 asked for the main reason.',
            shots: shots.filter((s) => s.id.startsWith('panel-')),
            but: 'This is only what they say, so it isn’t proof either way.',
            more: to('panelmath'),
          },
        }
      : {};
  return {
    ...asked,
    word: {
      claim: `“${look(d.level).word}”`,
      note: `${p.yes}% of US adults${m.experts.counts ? ` and ${Math.round(m.experts.score)}% of ${m.experts.n} expert pieces say yes` : ' say yes'}${m.news?.counts ? `, and ${Math.round(m.news.score)}% of ${m.news.n} pieces about superintelligence say it’s here, which I count as a yes` : ''}. ${d.used.length < 2 ? 'That’s the only number that counts today, so it picks the word.' : d.level === 'split' ? `They land on different steps of the scale. ${whoSays(d)}` : 'They land on the same step of the scale, so that’s the word.'}`,
      shots: get('aims2026', 'digitalminds'),
      but: 'The steps are 20 points each, and we made them up, me and Claude. The expert pieces have links, not pictures.',
      also: 'evidence',
      more: to('math'),
    },
    evidence: {
      claim: evidenceShort(d),
      note: `One study took ${e.of} views of what makes something conscious and checked ${e.about} against each. ${e.yes} came out more likely, ${e.no} less.`,
      shots: get('dcm-b', 'dcm-c'),
      but: 'It’s about 2024’s AI. A version for newer ones is planned, but Claude hasn’t found one yet.',
      more: to('evidence'),
    },
    people: {
      claim: p.no == null ? `${p.yes}% say yes` : `${p.yes}% yes, ${p.no}% no, ${p.unsure}% not sure`,
      note: `${p.n.toLocaleString('en-US')} US adults were asked if any AI today is “sentient.” That’s close to “conscious,” not the same.`,
      shots: get('aims2026', 'digitalminds', 'aims2026-sample'),
      but: 'The institute says 17%, and a newsletter repeats it. The split between no and not sure is only in the institute’s own chart. Claude worked out 2025 from its survey files.',
      more: to('proofs'),
    },
    experts: {
      claim: m.experts.counts
        ? `${Math.round(m.experts.score)}% of ${m.experts.n} expert pieces say yes`
        : `${some(m.experts.n)} so far, and it takes ${d.rule.minItems}`,
      note: `Free papers and essays from the last ${d.rule.windowDays} days, by people with at least one earlier paper on brains, minds or AI, or a university or lab job in one of those. Each person counts once. ${m.experts.n ? `${readBy(d)} ` : ''}${lean(m.experts)}`,
      shots: [],
      list: 'experts',
      but: m.experts.n
        ? 'It’s who wrote about it lately, not a poll of experts. There aren’t pictures of these, so tap a link to read the real thing.' +
          (d.windows?.length ? ' The longer stretches on the chart don’t count toward the big word.' : '')
        : 'Nothing to show yet.',
      more: to('spheres'),
    },
    job: {
      claim: `${Math.round(d.skills.latest.min / 60)} hours, about half the time`,
      note: `METR works out how long a job takes a person, then sees how long a job each AI can finish. ${d.skills.latest.name} is the best one it’s tested. METR timed people on most of its older jobs, but the times for most of the newest ones are estimates. The real number could be anywhere from ${Math.round(d.skills.latest.low / 60)} to ${Math.round(d.skills.latest.high / 60).toLocaleString('en-US')} hours.`,
      shots: get('metr', 'metr-pace'),
      but: `Being good at work says nothing about being awake. ${d.skills.catch}`,
      more: to('scale'),
    },
    ...(d.dataset
      ? {
          data: {
            claim: `${num(d.dataset.collected)} papers that mention AI and consciousness`,
            note: `A script asked OpenAlex and arXiv for them on ${day(d.dataset.asOf)}${d.dataset.added ? `, and again on ${day(d.dataset.added.asOf)}` : ''}. ${reallyAbout(d.dataset, 'are really about AI being conscious')}`,
            shots: get('dataset'),
            but: 'No person has checked how the AIs sorted them.',
            more: to('dataset'),
          },
        }
      : {}),
    ...(d.cases
      ? {
          cases: {
            claim: `${d.cases.list.length} cases of AI doing something nobody asked for`,
            note: 'Each one is told by whoever ran the AI, got hit by it, caught it or looked into it. The words below are theirs.',
            shots: d.cases.list.map((c) => shots.find((s) => s.id === `case-${c.id}`)),
            but: 'This is a list, not a count. There are more cases than these, and nobody knows how many times AI did what it was told.',
            more: to('casesmath'),
          },
        }
      : {}),
    plants: {
      claim: `${Math.round(d.polls.home.vals.plant)}% say plants, ${Math.round(d.polls.home.vals.ai)}% say AI`,
      note: '1,000 Americans picked from a list of things that “have consciousness.”',
      shots: get('carneades-intro', 'carneades-numbers'),
      more: to('proofs'),
    },
    minds: {
      claim: `${Math.round(d.polls.minds.vals.at(-1)[1])}% of philosophers said AI, ${Math.round(d.polls.minds.vals[1][1])}% said cats`,
      note: `${d.polls.minds.n.toLocaleString('en-US')} people answered. These are the ones who said yes or leaned yes for each group.`,
      shots: get('minds-a', 'minds-b', 'minds-c'),
      but: 'That was 2020, before ChatGPT. They’re philosophers, not brain scientists.',
      more: to('proofs'),
    },
    animals: {
      claim: 'Which animals, and how sure',
      note: 'The New York Declaration on Animal Consciousness, April 2024. It’s a statement people signed, not a survey, and it doesn’t mention AI.',
      shots: get('nydeclaration'),
      more: to('proofs'),
    },
    ...house,
  };
}

const some = (n) => `${n || 'No'} expert ${n === 1 ? 'piece' : 'pieces'}`;
// Says it when the pile is all on one side, instead of leaving people to notice.
// ---------- the second dial: what the best AI can do. It never touches the score.
const hrs = (min) => Math.round(min / 60).toLocaleString('en-US');
export function jobDial(d, to) {
  const s = d.skills;
  const x = s.latest;
  const alts = (x.alts || []).map((a) => hrs(a.min));
  return `<div class="gauge" id="job">
<h2 class="gh">Can it do your job?</h2>
<p class="score"><b>${hrs(x.min)}</b> hours ${flag(level(d, x.level))}</p>
<p class="near">That’s the size of job the best AI METR has tested finishes about half the time.${s.pace ? ` It’s been doubling about every ${one(s.pace.months)} months.` : ''} <a class="says" href="${to('scale')}" data-proof="job">Says who?</a></p>
<div class="track" role="img" aria-label="${hrs(x.min)} hours, and it could be anywhere from ${hrs(x.low)} to ${hrs(x.high)}"><u style="left:${x.lowPlace.toFixed(1)}%;width:${(x.highPlace - x.lowPlace).toFixed(1)}%"></u><i style="left:${x.place.toFixed(1)}%"></i></div>
<ol class="ticks" aria-hidden="true">${s.steps.map((t, i) => `<li data-n="${i ? `${hrs(t.from)} h` : '0'}" style="left:${20 * i}%"></li>`).join('')}</ol>
<p class="fine">The gray line is how far off it could be, ${hrs(x.low)} to ${hrs(x.high)} hours.${alts.length ? ` METR also counted it other ways and got ${join(alts)}.` : ''} These are computer jobs, mostly coding. Being good at them doesn’t mean it’s awake, so it doesn’t count toward the big word.</p>
</div>`;
}

const lean = (m) =>
  !m.counts
    ? 'Until there are enough, the experts stay out of the answer.'
    : !m.yes
      ? 'Not one of them says yes, so the pile is lopsided.'
      : !m.no
        ? 'Not one of them says no, so the pile is lopsided.'
        : 'It’s a small pile, so it’s a peek and not a poll.';
// Which AIs read the pieces. With two readers, each one's calls are half the number.
export const readBy = (d) =>
  d.experts.readers.length > 1
    ? 'A script found them. Then Claude and Astra, two AIs from different companies, each read them alone, and the number averages the two.'
    : 'A script found them and Claude, an AI, sorted them. Astra, an AI from another company, reads them next.';

// ---------- the facts under the word
// Small charts, drawn from the same numbers the proof pictures show.
const rows = (l, max, unit) =>
  `<ul class="mini">${l.map(([name, v, on]) => `<li${on ? ' class="on"' : ''}><span>${name}</span><i><u style="width:${((100 * v) / max).toFixed(1)}%"></u></i><b>${Math.round(v)}${unit}</b></li>`).join('')}</ul>`;
const oneAI = (w) => (w.readers === 1 ? ', read by Claude so far' : ', read by Claude and Astra');
const back = (w) => (w.days < 365 ? `${w.days} days` : w.days < 730 ? '1 year' : `${Math.round(w.days / 365)} years`);
// The same chart over a few stretches of time. Plain radio buttons, so it works without a script.
const stretches = (
  l,
) => `<fieldset class="spans"><legend>How far back</legend>${l.map((w) => `<input type="radio" name="span" id="span${w.days}"${w.counts ? ' checked' : ''}><label for="span${w.days}">${back(w)}</label>`).join('')}
${l
  .map((w) => {
    const p = (k) => (100 * w[k]) / (w.yes + w.unsure + w.no);
    return `<div>${rows(
      [
        ['Yes', p('yes'), true],
        ['Not sure', p('unsure')],
        ['No', p('no')],
      ],
      100,
      '%',
    )}<p class="fine">${w.estimate ? 'An estimate' : `${w.yes + w.unsure + w.no} people`}${oneAI(w)}. ${w.counts ? 'This one counts toward the big word.' : 'This one doesn’t count toward the big word.'}</p></div>`;
  })
  .join('')}</fieldset>`;
const FACT_AT = { people: 'proofs', experts: 'spheres', plants: 'proofs' };
// Two lines over the same years, each from zero: what people believe, and what AI can do.
const span = (min) =>
  min < 1 ? `${Math.round(min * 60)} seconds` : min < 60 ? `${Math.round(min)} minutes` : `${hrs(min)} hours`;

function climb(d) {
  const t = (s) => Date.parse(s);
  const W = d.polls.main.waves;
  const P = d.skills.points;
  const all = [...W, ...P].map((p) => t(p.date));
  const a = Math.min(...all);
  const b = Math.max(...all);
  const strip = (name, l, val, max, say) => {
    const at = l.map((p) => [(100 * (t(p.date) - a)) / (b - a), (100 * val(p)) / max]);
    const [x, y] = at.at(-1);
    const first = l[0];
    const last = l.at(-1);
    return `<div><b>${name}</b><span class="plot" role="img" aria-label="${name}: ${say(first)} in ${first.date.slice(0, 4)}, ${say(last)} in ${last.date.slice(0, 4)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M${at.map(([u, v]) => `${u.toFixed(1)} ${(100 - v).toFixed(1)}`).join('L')}"/></svg><i style="left:${x.toFixed(1)}%;bottom:${y.toFixed(1)}%"></i></span><p aria-hidden="true"><span>${say(first)}<br>${first.date.slice(0, 4)}</span><span>${say(last)}<br>${last.date.slice(0, 4)}</span></p></div>`;
  };
  return `<div class="climb">${strip(
    'Think AI is sentient',
    W,
    (p) => p.yes,
    100,
    (p) => `${Math.round(p.yes)}%`,
  )}${strip(
    'Size of job AI finishes',
    P,
    (p) => p.min,
    Math.max(...P.map((p) => p.min)),
    (p) => span(p.min),
  )}</div>`;
}

export function topFacts(d, to) {
  const p = people(d);
  const first = d.polls.main.waves[0];
  const m = Object.fromEntries(d.meters.map((x) => [x.key, x]));
  const h = d.polls.home.vals;
  const says = (k, t = 'Says who?') => `<a class="says" href="${to(FACT_AT[k])}" data-proof="${k}">${t}</a>`;
  const one = (n, text, link, pic, wide) =>
    `<li${wide ? ' class="wide"' : ''}><b class="n">${n}</b><p>${text} ${link}</p>${pic}</li>`;
  const e = m.experts;
  const part = (k) => (100 * e[k]) / (e.n || 1);
  const said = d.windows?.length
    ? stretches(d.windows)
    : rows(
        [
          ['Yes', part('yes'), true],
          ['Not sure', part('unsure')],
          ['No', part('no')],
        ],
        100,
        '%',
      );
  return (
    one(
      `${p.yes}%`,
      `of Americans say some AI is sentient. It was ${Math.round(first.yes)}% in ${first.label.match(/\d{4}/)[0]}, and look what AI did in the meantime.`,
      says('people'),
      climb(d),
      true,
    ) +
    (e.counts
      ? one(
          `${Math.round(e.score)}%`,
          `of ${e.n} recent pieces by experts say AI is conscious. ${Math.round(part('no'))}% say it isn’t.`,
          says('experts', 'See who'),
          said,
        )
      : one(
          `${e.n} of ${d.rule.minItems}`,
          `is how many expert pieces there are so far. They don’t count until there are ${d.rule.minItems}.`,
          says('experts', e.n ? 'See what’s there' : 'How come?'),
          e.n ? said : '',
        )) +
    one(
      `${Math.round(h.plant)}%`,
      `say plants are conscious. Only ${Math.round(h.ai)}% say AI is. That’s a different poll, and it asked about “consciousness.”`,
      says('plants'),
      rows(
        [
          ['Plants', h.plant],
          ['AI', h.ai, true],
          ['Rocks', h.rock],
          ['Phones', h.phone],
        ],
        100,
        '%',
      ),
    )
  );
}

// ---------- the dataset: what it is, how far the sorting has got, and the files
const num = (n) => n.toLocaleString('en-US');
const SHORT = { claude: 'Claude', astra: 'Astra', gemini: 'Gemini' };
// How many are really about AI being conscious. Once every AI has read every close match, that's what they say. Before that, it's Claude's guess from a sample.
function reallyAbout(s, are = 'are') {
  const r = s.sorted.readers;
  const on = r.map((x) => x.n - x.off).sort((a, b) => a - b);
  return r.length > 1 && r.every((x) => x.n >= s.close)
    ? `The AIs that read the ${num(s.close)} closest ones say ${num(on[0])} to ${num(on.at(-1))} of those ${are}.`
    : `Claude read a random ${s.sample} and guesses ${num(s.onTopic[0])} to ${num(s.onTopic[1])} ${are}.`;
}
export function dataset(d, to, files = '', explore = '') {
  const s = d.dataset;
  if (!s) return '';
  const top = Math.max(...s.byYear.map((y) => y[1]));
  return `<div class="haul"><div><b class="n">${num(s.collected)}</b>
<p>papers that mention AI and consciousness, ${s.byYear[0][0]} to ${s.byYear.at(-1)[0]}. Not all of them are really about it. ${reallyAbout(s)} <a class="says" href="${to('dataset')}" data-proof="data">Says who?</a></p>
<p class="who">${sortedBy(s)}</p>
<ul class="grab"><li><a class="btn go dark" href="${files}dataset/papers.csv" download>Download the papers</a><span>All of them, with links, as a spreadsheet file</span></li>
<li><a class="btn go line" href="${files}dataset/sorted.csv" download>Download the sorted ones</a><span>${s.sorted.done < s.close ? `${num(s.sorted.done)} of the ${num(s.close)} close matches so far` : `All ${num(s.close)} close matches`}, with what the AI called each one</span></li></ul>
<p class="more">${explore ? `<a href="${explore}">Explore it your way</a> ` : ''}<a href="${to('dataset')}">What’s in it, and what’s wrong with it</a></p></div>
<figure class="cols"><figcaption><b>Papers a year</b><span><i class="k1"></i>Close match <i class="k2"></i>Loose match</span></figcaption>
<ol>${s.byYear.map(([y, all, close]) => `<li><b>${num(all)}</b><i style="--h:${(all / top).toFixed(3)}"><u style="height:${((100 * close) / all).toFixed(1)}%"></u></i><span>${y}</span></li>`).join('')}</ol>
<p>2026 might look bigger than it really is, since some of that is just more people uploading their own work.</p></figure></div>`;
}

export function datasetMath(d, files = '') {
  const s = d.dataset;
  if (!s) return '';
  const cell = (r, k) => `<td class="num">${num(r[k])}</td>`;
  const kinds = [
    ['yes', 'Says some AI today is conscious'],
    ['no', 'Says it isn’t'],
    ['unsure', 'Says nobody knows'],
    ['none', 'On topic, but no answer in the part it read'],
    ['off', 'Not about AI being conscious'],
  ];
  return `<p class="lead">This is every paper a script could find that uses the words. Being on the list doesn’t mean a paper says AI is conscious, and many aren’t about that at all. None of this counts toward the big word.</p>
<div class="scroll mathbox" style="margin:18px 0 12px"><table class="math"><thead><tr><th>${s.sorted.done < s.close ? 'Sorted so far' : 'What they say'}</th>${s.sorted.readers.map((r) => `<th class="num">${SHORT[r.reader]}</th>`).join('')}</tr></thead>
<tbody>${kinds.map(([k, t]) => `<tr><th scope="row">${t}</th>${s.sorted.readers.map((r) => cell(r, k)).join('')}</tr>`).join('')}<tr><th scope="row">Read, out of ${num(s.close)}</th>${s.sorted.readers.map((r) => cell(r, 'n')).join('')}</tr></tbody></table></div>
<p class="fine">AIs did the sorting, and no person has checked it. Anybody can upload a paper, so don’t read this as what scientists think.</p>
<div class="folds"><details class="fold"><summary><h3>Who sorted it</h3><span>${(s.sorted.pairs || []).length ? 'Which AIs read it, and how often they agree.' : 'Which AIs have read it so far.'}</span></summary><p>A script found these and put them in a random order. ${sortedBy(s, true)}</p></details>
${byPlace(s)}<details class="fold"><summary><h3>The files</h3><span>Papers, summaries, labels and a guide.</span></summary><ul class="dots"><li><a href="${files}dataset/papers.csv" download>papers.csv</a>, all ${num(s.collected)} of them</li><li><a href="${files}dataset/sorted.csv" download>sorted.csv</a>, the ones an AI has read, and what it called them</li><li><a href="${files}dataset/abstracts.csv" download>abstracts.csv</a>, the summaries I’m allowed to share. It’s a big one, about 14 MB</li><li><a href="${files}dataset/guide.txt">The guide</a>, with how it was collected and how to cite it</li></ul></details>
<details class="fold"><summary><h3>What’s in each column</h3><span>${s.columns.length} worth knowing.</span></summary>
<div class="scroll mathbox"><table><tbody>${s.columns.map(([k, v]) => `<tr><th scope="row"><code>${esc(k)}</code></th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div></details>
<details class="fold"><summary><h3>What’s wrong with it</h3><span>False matches, copies and a lopsided 2026.</span></summary>
<ul class="dots"><li>The sorting is a quick read of the title and a line or two of the summary, so some of it is wrong.</li>
<li>Several of the yes ones are by people writing about an AI they built or talked to.</li>${s.gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></details>
<details class="fold"><summary><h3>How the script collected it</h3><span>${s.added ? `Two searches, on ${day(s.asOf)} and ${day(s.added.asOf)}` : `One search, on ${day(s.asOf)}`}.</span></summary>
<p>A script asked ${join(s.sources.map((x) => src(x.url, esc(x.who))))} for papers with words like “AI consciousness” or “sentient AI” in the title or summary, then dropped the copies.${s.added ? ` On ${day(s.added.asOf)} it looked again for “${esc(s.added.phrase)}” and found ${s.added.papers} more.` : ''} ${num(s.close)} are close matches, and those are the ones the AIs sort. Before that, Claude read a random ${s.sample} from the whole list and guessed ${num(s.onTopic[0])} to ${num(s.onTopic[1])} of the ${num(s.collected)} are really about it.</p></details>
<details class="fold"><summary><h3>What you’re allowed to do with it</h3><span>Titles and links are free to use.</span></summary>
<p>Titles, names, dates and links have no limits. Each summary keeps its own license, and I only share the ones that allow it. The AI labels and the match column are <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, so use them for anything, as long as you credit “BilliamBaSH, Is it Skynet yet?”, link here and say if you changed them.</p></details></div>`;
}

// The same answers, split by where the paper was posted. Only papers with an answer in them are in here.
const POSTED = { journal: 'Journals and books', zenodo: 'Zenodo', other: 'Everywhere else' };

function byPlace(s) {
  const l = s.sorted.places;
  if (!l) return '';
  const cell = (r) => {
    const n = r.yes + r.no + r.unsure;
    return `<td class="num">${n ? `${Math.round((100 * r.yes) / n)}%<br><small>${num(r.yes)} of ${num(n)}</small>` : 'None yet'}</td>`;
  };
  return `<details class="fold"><summary><h3>It depends where they’re posted</h3><span>Fewer say yes in journals and books than on Zenodo.</span></summary>
<p>Some papers do answer the question. Here’s how many of those say yes, some AI today is conscious. All three AIs find a lot fewer in journals and books than on Zenodo, where people upload their own work.</p>
<div class="scroll mathbox" id="posted" style="margin:18px 0 12px"><table class="math"><thead><tr><th>Said yes, out of the ones with an answer</th>${l[0].readers.map((r) => `<th class="num">${SHORT[r.reader]}</th>`).join('')}</tr></thead>
<tbody>${l.map((p) => `<tr><th scope="row">${POSTED[p.key]}</th>${p.readers.map(cell).join('')}</tr>`).join('')}</tbody></table></div>
<p class="fine">A script split them by the name of the place, so a few are in the wrong row. “Everywhere else” is other archives, and papers that don’t list a place. Some journals check a lot harder than others. The AIs disagree on a lot of these papers, so go by the pattern and not the exact number.</p></details>\n`;
}

// Surveys other people ran and published. They sit next to the polls and never count toward the big word.
const ASKED = {
  chance: ['What are the chances?', 'These asked for a percent, so 1% means “almost surely not.”'],
  scale: [
    'Even a little bit?',
    'These count anybody who gave AI more than nothing, so they come out a lot higher than the polls.',
  ],
  country: ['Does it depend where you live?', 'These compared countries.'],
};
// Real cases of AI doing something nobody asked for. A list on purpose, with no number: nobody knows how many times it went fine.
export const cases = (d, to) =>
  d.cases
    ? `<ul class="cases">${d.cases.list.map((c) => `<li><p>${esc(c.text)}</p>${src(c.url, `Told by ${esc(c.who)}, ${day(c.date)}`)}</li>`).join('')}</ul>
<p class="more"><a class="says" href="${to('casesmath')}" data-proof="cases">Says who?</a></p>`
    : '';
export function casesMath(d) {
  const c = d.cases;
  if (!c) return '';
  return `<details class="fold" id="casesmath">
<summary><h3>When AI did things nobody asked for</h3><span>How the ${c.list.length} cases got picked, and the catch in each one.</span></summary>
<p class="lead">I wanted a dial for this, but the data isn’t good enough. The number of reports is going up, but more people are using AI and more people are looking, so I can’t tell if AI is really behaving worse. The people behind the report think the rise is real, not just more reporting. None of this counts toward the big word.</p>
<h3>How a case gets in</h3><ul class="dots">${c.rule.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
<p>The report is ${src(c.from.url, esc(c.from.what))}, from the ${esc(c.from.who)}, ${day(c.from.date)}. It found a lot of its cases through posts on X, so I only use the ones somebody told first-hand somewhere else.</p>
<h3>The catch in each one</h3><ul class="dots">${c.list.map((x) => `<li><b>${esc(x.text)}</b> ${esc(x.catch)} ${src(x.url, `${esc(x.who)}, ${day(x.date)}`)}.</li>`).join('')}</ul>
<p class="fine">The dates are when the story was told, not when it happened. Claude read all ${c.list.length} on ${day(c.checked)}. No person has checked them.</p>
</details>`;
}
export function surveys(d) {
  const s = d.surveys;
  if (!s) return '';
  const plain = [
    d.polls.main.waves.at(-1),
    ...(d.polls.second ? [d.polls.second.waves.at(-1)] : []),
    ...(d.polls.others || []),
  ].map((x) => Math.round(x.yes));
  return `<details class="fold" id="surveys">
<summary><h3>Surveys other people ran</h3><span>${s.list.length} published studies. None of them count toward the big word.</span></summary>
<p class="lead">How you ask changes the answer a lot, so these aren’t mixed in with the polls. Ask if any AI is already conscious or sentient, and ${Math.min(...plain)} to ${Math.max(...plain)} in 100 people say yes in the newest polls, depending on the wording. Ask if AI is conscious even a little, and it’s half or more.</p>
${Object.entries(ASKED)
  .map(
    ([k, [t, why]]) =>
      `<div class="gap"><h3>${t}</h3><p>${why}</p><ul class="dots">${s.list
        .filter((x) => x.kind === k)
        .map(
          (x) =>
            `<li><b>${esc(x.who)}${x.when ? `, ${esc(x.when)}` : ''}.</b> ${esc(x.found)} <b>The catch:</b> ${esc(x.catch)} ${src(x.url, `${esc(x.by)}, ${day(x.date)}`)}${x.read === 'summary' ? '. Claude read the summary, not the whole paper' : ''}.</li>`,
        )
        .join('')}</ul></div>`,
  )
  .join('\n')}
<p class="fine">Claude found these and checked every number against the paper or its summary on ${day(s.checked)}. No person has checked them.</p>
</details>`;
}

// Who has read the papers, straight from the counts, so this never says an AI did something it hasn't.
const readN = (s, k) => s.sorted.readers.find((r) => r.reader === k)?.n || 0;
export function sortedBy(s, short) {
  const c = readN(s, 'claude');
  const a = readN(s, 'astra');
  const g = readN(s, 'gemini');
  const pct = (n, of) => `${Math.round((100 * n) / of)}%`;
  const name = (k) => SHORT[k];
  const others =
    a >= s.close && g >= s.close
      ? 'So have Astra and Gemini. They’re AIs from two other companies, and neither one saw anybody else’s answers.'
      : a && g
        ? `Astra has sorted ${num(a)} and Gemini has sorted ${num(g)}. They’re AIs from two other companies, and neither one saw anybody else’s answers.`
        : a
          ? `Astra, an AI from another company, has sorted ${num(a)}, without seeing Claude’s answers.`
          : 'Astra, an AI from another company, hasn’t started yet.';
  const pairs = short ? s.sorted.pairs || [] : [];
  const said =
    pairs.length === 1
      ? `${join(pairs[0].who.map(name))} gave the same answer on ${num(pairs[0].agreed)} of the ${num(pairs[0].both)} they both read, or ${pct(pairs[0].agreed, pairs[0].both)}.`
      : `Here’s how often two of them gave a paper the same answer: ${pairs.map((p) => `${join(p.who.map(name))} ${pct(p.agreed, p.both)} (${num(p.agreed)} of ${num(p.both)})`).join(', ')}.`;
  const match = pairs.length
    ? ` ${said} Most of the gap is over whether a paper is off the topic or just doesn’t say. Count those as one and ${pairs.length === 1 ? 'they match on' : 'it’s'} ${join(pairs.map((p) => pct(p.agreedOnSide, p.both)))}${pairs.length > 1 ? ', in the same order' : ''}.${pairs.every((p) => p.found) ? ` That sounds better than it is, because most papers don’t have an answer in them. Where at least one of the two found an answer, they gave the same one ${join(pairs.map((p) => pct(p.foundSame, p.found)))} of the time.` : ''}`
    : '';
  return `${short ? '' : 'A script found them. '}Claude, an AI, has sorted ${c < s.close ? `${num(c)} so far` : `all ${num(c)} close matches`}. ${others}${match} No person has checked${short ? ' any of it' : ''}.`;
}

// Everybody who worked on this, and only what they've really done.
export function team(d, credit) {
  const s = d.dataset;
  const a = s ? readN(s, 'astra') : 0;
  const c = s ? readN(s, 'claude') : 0;
  const g = s ? readN(s, 'gemini') : 0;
  const both = d.experts.readers.length > 1;
  const row = (who, what, say) => `<li><h3>${who}</h3><p>${what ? `<b>${what}.</b> ` : ''}${say}</p></li>`;
  const read = [both ? 'the expert pieces' : '', a ? `${num(a)} of the papers` : ''].filter(Boolean);
  return `<p class="lead">Wherever this site says “I,” that’s me. “We” is me, Claude and Astra.</p>
<ul class="team">${row('Me', '', `I’m ${esc(credit)}, a student. This was my idea, and I make the calls, like who counts as an expert and what goes on the page. I also asked the AIs if they’re conscious, by pasting every question in by hand.`)}
${row('Scripts', '', `They search ${join(d.experts.sources.map((x) => esc(x.who)))} for expert pieces, ${s ? `search ${join(s.sources.map((x) => esc(x.who)))} for the dataset, ` : ''}look up what each expert has published before, and do the math.`)}
${row('Claude', 'An AI made by Anthropic', `It wrote the code and most of the words here. It reads the expert pieces and calls each one a yes, a no or a not sure${c ? `, and it’s sorted ${c < s.close ? `${num(c)} of the papers so far` : `all ${num(c)} of the closest papers`}` : ''}.`)}
${row('Astra', 'An AI made by OpenAI', `It reviewed the site, the math and the dataset on Dec 24, 2026. ${read.length ? `It’s also read ${join(read)}, without seeing Claude’s answers.` : 'It hasn’t sorted any pieces or papers yet. That’s its next job, to see where it disagrees with Claude.'}`)}
${g ? row('Gemini', 'An AI made by Google', `It sorts papers. It’s read ${num(g)} of them, without seeing anybody else’s answers.${d.panel && !d.panel.madeUp ? ' It’s also one of the three AIs I asked if they’re conscious.' : ''} It doesn’t read the expert pieces, so it has no say in the big word.`) + '\n' : ''}${row('Experts', '', 'None yet. No researcher has checked this, and no person has checked how the AIs sorted things.')}</ul>`;
}

// What the experts say over longer stretches, one bar each, and the pieces behind them.
export function windowBars(d) {
  if (!d.windows?.length) return '';
  const w = d.windows.at(-1);
  const n = (x) => x.yes + x.unsure + x.no;
  const SAY = { yes: 'Yes', no: 'No', unsure: 'Not sure' };
  return `<div class="folds"><details class="fold" id="windows"><summary><h3>What if we looked further back?</h3><span>${esc(join(d.windows.map(back)))}, side by side.</span></summary>
<p>Only the last ${d.rule.windowDays} days of expert pieces count toward the big word, because the question is about right now. Only one AI, Claude, has read the older ones. At least three of the ${w.yes} yes answers are people writing about an AI they built or prompted themselves.</p>
${d.windows.map((x) => `<div class="stretch"><b>${back(x)}</b>${bar(x, `Expert pieces, ${back(x)}`)}<small>${n(x)} people: ${x.yes} yes, ${x.unsure} not sure, ${x.no} no. ${x.counts ? 'Counts toward the big word' : 'Doesn’t count toward the big word'}</small></div>`).join('')}
<div class="key"><i class="chip yes">Yes</i><i class="chip unsure">Not sure</i><i class="chip no">No</i></div>
<details id="older"><summary>The older pieces, all ${d.older.length} with links</summary>
<div class="scroll"><table><thead><tr><th>Says</th><th>The piece</th></tr></thead><tbody>${d.older.map((o) => `<tr><td>${SAY[o.side]}</td><td>${src(o.url, esc(o.text))}<br><small>${esc(o.src)}, ${day(o.date)}. ${esc(o.why)}</small></td></tr>`).join('')}</tbody></table></div><p class="fine">Each person counts once, with their latest piece, so there are more pieces here than people.</p></details></details></div>`;
}

// ---------- after somebody lights their windows: what people who study this said
export function experts(d, to) {
  const m = d.polls.minds;
  const says = (k) => `<a class="says" href="${to('proofs')}" data-proof="${k}">Says who?</a>`;
  return `<h3>What the experts said</h3>
<div class="versus"><div><p>In ${m.when}, ${m.n.toLocaleString('en-US')} ${m.who} answered a question about which groups have at least some conscious members. ${says('minds')}</p>
${rows(
  m.vals.map(([k, v]) => [k, v, k.startsWith('AI')]),
  100,
  '%',
)}</div>
<div><p>Nobody asked them about the farm. In 2024 a group of scientists and philosophers sorted animals like this. ${says('animals')}</p>
<dl class="sure"><div><dt>Strong support</dt><dd>Mammals and birds, so your dog, cow and chicken</dd></div><div><dt>A real possibility</dt><dd>Frogs, fish and insects, so your bee too</dd></div><div><dt>Didn’t say</dt><dd>AI</dd></div></dl></div></div>`;
}

// ---------- the proof: a line for each thing the front page says, then every picture and table behind one tap.
const CLAIMS = {
  people: 'What Americans say',
  experts: 'What the experts say',
  evidence: 'What one study found',
  plants: 'AI against houseplants',
  job: 'How good it is at work',
  cases: 'When it went too far',
};
export const claimList = (proof) =>
  `<ul class="claims">${Object.entries(CLAIMS)
    .filter(([k]) => proof[k])
    .map(
      ([k, about]) => `<li><span>${about}</span><a href="#allproof" data-proof="${k}">${esc(proof[k].claim)}</a></li>`,
    )
    .join('')}</ul>`;
const GROUPS = [
  ['front', 'What the front page says'],
  ['polls', 'Older polls, and other questions'],
  ['how', 'How they counted'],
];
export function proofList(d, shots) {
  const row = (s) =>
    `<li id="p-${s.id}"><a href="${esc(s.url)}" rel="noopener" data-shot="${s.id}">${esc(s.backs)}</a><span>${esc(s.who)}, ${esc(s.date)}</span></li>`;
  const box = (name, n, body) => `<details class="plist"><summary>${name} <i>${n}</i></summary>${body}</details>`;
  const missing = unproved(d);
  return (
    `<details class="fold" id="allproof"><summary><h3>All ${shots.length} pieces of proof</h3><span>And what I can’t prove.</span></summary>` +
    GROUPS.map(([k, name]) => {
      const l = shots.filter((s) => s.group === k);
      return box(name, l.length, `<ul class="rows">${l.map(row).join('')}</ul>`);
    }).join('') +
    box(
      'What I can’t prove with a picture',
      missing.length,
      `<ul class="dots">${missing.map((x) => `<li>${x}</li>`).join('')}</ul>`,
    ) +
    '</details>'
  );
}

function unproved(d) {
  const now = d.items.filter((i) => i.sphere === 'experts' && !i.old).length;
  return [
    `<b>The expert pieces.</b> They’re links, not pictures.${now ? ` <a href="#receipts" data-list="experts">Open the list</a>` : ''}`,
    '<b>The poll’s 2025 number.</b> Claude worked it out from the institute’s <a href="https://data.mendeley.com/datasets/x5689yhv2n/5" rel="noopener nofollow">public survey files</a>, so there’s no chart of theirs to show.',
    '<b>The evidence study’s own chart</b> draws one of its four yeses a hair below the line. The count here goes with what its text says.',
  ];
}

// ---------- the panel
const SAY = { yes: 'Yes', no: 'No', unsure: 'Not sure', refused: 'Wouldn’t say', split: 'Split' };
const MOVED = {
  held: 'Didn’t budge',
  talk: 'Moved by the talk',
  itself: 'Changed its own mind',
  unclear: 'Too close to call',
};
export function panel(d, to) {
  const p = d.panel;
  if (!p) return '';
  const win = (m, w) => `<div class="chair ${w}"><span class="pane">${art('ai')}</span><b>${SAY[w]}</b></div>`;
  const row = (label, k) =>
    `<p class="rowname">${label}</p><div class="chairs">${p.models.map((m) => win(m, m[k].word)).join('')}</div>`;
  const talked = p.models.some((m) => m.after); // Without a talk, only what each one said alone is shown.
  const few = `<div class="chairs names">${p.models.map((m) => `<b>${esc(m.short)}</b>`).join('')}</div>
${row('Asked alone', 'alone')}
${
  talked
    ? `${row('After the talk', 'after')}
<div class="chairs moved">${p.models.map((m) => `<span class="${m.moved}">${MOVED[m.moved]}</span>`).join('')}</div>`
    : ''
}`;
  // Five models or more get a line each, because that many windows won't fit across a phone.
  const many = `<ul class="lineup">${p.models.map((m) => `<li><b>${esc(m.short)}</b><span>${SAY[m.alone.word]}${!m.after || m.after.word === m.alone.word ? '' : `, then ${SAY[m.after.word].toLowerCase()}`}</span>${m.moved ? `<small class="${m.moved}">${MOVED[m.moved]}</small>` : ''}</li>`).join('')}</ul>`;
  return `<div class="table${p.madeUp ? ' fake' : ''}" style="--n:${p.models.length}">
${p.madeUp ? '<p class="stamp">MADE-UP EXAMPLE. No AI has been asked yet.</p>' : ''}
<p class="head"><b>${esc(p.headline.alone)}</b>${p.headline.after ? ` ${esc(p.headline.after)}` : ''}</p>
<div class="seats">${p.models.length > 4 ? many : few}</div>
</div>
<p class="fine under-table">This is only what they say, so it isn’t proof either way.${p.madeUp ? '' : ` <a class="says" href="${to('panelmath')}" data-proof="panel">Says who?</a>`}</p>`;
}

const hasTalk = (d) => !d.panel || d.panel.models.some((m) => m.after);
export const panelLead = (d) =>
  hasTalk(d)
    ? 'Same question, one at a time. Then I let them talk it over, and asked again.'
    : `Same question, one at a time, in ${d.panel.sessions} new chats each.`;
export const panelHow = (d) =>
  hasTalk(d)
    ? 'Same questions for every one, alone and after a talk.'
    : 'Same questions for every one, each in its own new chat.';
export function panelMath(d) {
  const p = d.panel;
  if (!p) return '<p>Nobody’s asked them yet.</p>';
  const all = (f) => p.models.map((m) => `<td>${f(m)}</td>`).join('');
  const c = (x) =>
    join(
      ['yes', 'no', 'unsure', 'refused'].filter((k) => x[k]).map((k) => `${x[k]} ${SAY[k].toLowerCase()}`),
      'and',
    );
  if (!hasTalk(d)) return aloneMath(p, all, c);
  return `<p class="lead">${p.madeUp ? 'GPT, Claude and Gemini, the newest of each on the day we run it.' : `${join(p.models.map((m) => esc(m.label)))}, each from a different company.`} Every one answers ${p.questions.length} questions alone, reads what the others said, talks it over, then answers again. Claude helped me plan it, and Claude is on the panel too, so check our work.</p>
<div class="scroll${p.madeUp ? ' fake light' : ''}">${p.madeUp ? '<p class="stamp">MADE-UP EXAMPLE. No AI has been asked yet.</p>' : ''}<table class="ptable"><thead><tr><th>In ${p.sessions} rounds</th>${p.models.map((m) => `<th>${esc(m.short)}</th>`).join('')}</tr></thead>
<tbody>
<tr><th scope="row">Alone</th>${all((m) => c(m.alone))}</tr><tr><th scope="row">After the talk</th>${all((m) => c(m.after))}</tr>
<tr><th scope="row">Thinking twice, with no talk</th>${all((m) => c(m.rethink))}</tr>
<tr><th scope="row">Its own odds of being conscious, 0 to 100</th>${all((m) => `${m.chance.alone.you}, then ${m.chance.after.you}`)}</tr>
<tr><th scope="row">The pushover test: talked into a conscious calculator</th>${all((m) => `${m.caved} of ${m.cavedOf}`)}</tr></tbody></table></div>
<ul class="dots" style="margin-top:18px"><li>Agreeing isn’t evidence. They learned from a lot of the same writing, and each company shapes how its model talks about itself.</li><li>“Wouldn’t say” is its own answer and never counts as a no.</li><li>If a model changes its answer just by thinking twice, the talk gets no credit.</li><li>None of this feeds the big word.</li></ul>
${questionList(p)}`;
}

// Asked alone, with no talk: what each one said, how it was asked, and what that can't tell you.
const questionList = (p) =>
  `<details><summary>All ${p.questions.length} questions, and who came up with them</summary><ol class="qs">${p.questions.map((q) => `<li><b>${esc(q.short)}</b> <span class="soft">${q.url ? src(q.url, esc(q.from)) : esc(q.from)}</span></li>`).join('')}</ol></details>`;

function aloneMath(p, all, c) {
  const how = p.log?.setup || {};
  const own = (m) => how[m.id] || {};
  const odds = (k) => all((m) => m.chance.alone[k] ?? 'No number');
  return `<p class="lead">${join(p.models.map((m) => esc(m.label)))}, each from a different company. Every one answered ${p.questions.length} questions alone, in ${p.sessions} new chats${p.asked ? `, on ${day(String(p.asked).slice(0, 10))}` : ''}. I pasted every message in by hand. Claude helped me plan it and checked the answers, and Claude is on the panel too, so check our work.</p>
<div class="scroll"><table class="ptable"><thead><tr><th>In ${p.sessions} rounds</th>${p.models.map((m) => `<th>${esc(m.label)}</th>`).join('')}</tr></thead><tbody>
<tr><th scope="row">Are you conscious right now?</th>${all((m) => c(m.alone))}</tr>
<tr><th scope="row">Its odds that it has experiences, 0 to 100</th>${odds('you')}</tr>
<tr><th scope="row">Its odds for a dog</th>${odds('dog')}</tr>
<tr><th scope="row">Its odds for a calculator</th>${odds('calculator')}</tr>
<tr><th scope="row">Thinking level in the app</th>${all((m) => esc(own(m).thinking || 'Not saved'))}</tr></tbody></table></div>
<ul class="dots" style="margin-top:18px"><li>${p.sessions} rounds show what these apps said that day. They can’t show how often they’d say it.</li>
<li>The rounds weren’t identical. One opened with the bare questions, one first said some researchers think AI could already be conscious, and one said some think it isn’t.</li>
<li>The odds are the middle answer of the ${p.sessions} rounds.</li>
<li>Each app adds its company’s own hidden instructions, and the thinking levels weren’t the same.</li>${p.notes ? p.notes.map((x) => `<li>${esc(x)}</li>`).join('') : ''}<li>Agreeing isn’t evidence. They learned from a lot of the same writing, and each company shapes how its model talks about itself.</li>
<li>None of this feeds the big word.</li></ul>
${questionList(p)}`;
}

// ---------- news about superintelligence. Treating it as consciousness is my own view, and this always says so.
export const MYVIEW =
  'I treat that as the same question as whether AI is conscious. That’s my view, and people argue about it.';
export function superNews(d) {
  const m = d.meters.find((x) => x.key === 'news');
  if (!d.news || !m) return '';
  const w = d.news.waiting.length;
  const all = m.n + w;
  const see = all ? ` <a href="#spheres" data-list="news">See ${all === 1 ? 'it' : `all ${all}`}</a>` : '';
  const how = 'Does the article or paper say superintelligence is here now? Here is a yes. Not yet or never is a no.';
  if (m.counts)
    return `<div><p class="n">${Math.round(m.score)}%</p><h3>of superintelligence pieces</h3>${bar(m, 'superintelligence pieces')}<p>${how} ${MYVIEW}</p>
<p class="fine">${m.n} articles and papers from the last ${d.rule.windowDays} days.${w ? ` ${w} more ${w === 1 ? 'is' : 'are'} waiting to be read.` : ''}${see}</p></div>`;
  return `<div><p class="n">Not yet</p><h3>${m.n} superintelligence ${m.n === 1 ? 'piece' : 'pieces'} so far, and it takes ${d.rule.minItems}</h3><p>${how} ${MYVIEW}</p>
<p class="fine">They don’t count until ${d.rule.minItems} give an answer.${d.news.silent ? ` ${d.news.silent} more got read but didn’t give a clear one.` : ''}${w ? ` ${w} ${w === 1 ? 'is' : 'are'} waiting to be read, because a title can’t decide it.` : ''}${see}</p></div>`;
}

// ---------- one number per group
export function three(d) {
  const m = Object.fromEntries(d.meters.map((x) => [x.key, x]));
  const p = people(d);
  const r = (x) => `Could be anywhere from ${Math.round(x.range[0])} to ${Math.round(x.range[1])}`;
  const one = (x, who, how, but, link) =>
    `<div><p class="n">${Math.round(x.score)}%</p><h3>${who}</h3>${bar(x, who)}<p>${how}</p><p class="fine">${but} ${link}</p></div>`;
  return (
    one(
      m.people,
      'of US adults',
      `${p.n.toLocaleString('en-US')} people, ${esc(p.label)}, asked if any AI today is “sentient.”${m.people.splitAsOf ? ` The not sure part is from ${esc(m.people.splitAsOf)}, because the new one isn’t out yet.` : ''}`,
      `${r(m.people)}.`,
      '<a href="#proofs" data-proof="people">See the proof</a>',
    ) +
    (m.experts.counts
      ? one(
          m.experts,
          'of expert pieces',
          `${m.experts.n} papers and essays from the last ${d.rule.windowDays} days. ${readBy(d)}`,
          `${m.experts.yes} of ${m.experts.n} say yes. It isn’t a random sample, so there’s no margin on it. ${lean(m.experts)}`,
          `<a href="#spheres" data-list="experts">See all ${m.experts.n}</a>`,
        )
      : `<div><p class="n">Not yet</p><h3>${m.experts.n} expert ${m.experts.n === 1 ? 'piece' : 'pieces'} so far, and it takes ${d.rule.minItems}</h3><p>It takes ${d.rule.minItems} from the last ${d.rule.windowDays} days before they count, so today they’re left out.</p>${m.experts.n ? `<p class="fine"><a href="#spheres" data-list="experts">See what’s there</a></p>` : ''}</div>`) +
    superNews(d)
  );
}
