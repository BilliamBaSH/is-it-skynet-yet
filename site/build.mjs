// Turns the results from math/out into the finished pages.
//   node build.mjs                       writes public/, ready to deploy
//   node build.mjs --test                writes public/ for a private test address: no panel while it's made up, votes kept apart, hidden from search
//   node build.mjs --preview             writes preview.html, both pages in one file with everything inside it
//   RESULTS=test/other-day.json node build.mjs --preview    draws the pages from another set of results
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { esc, day, LOOK, KINDS, NAME, QUESTION } from './public/core.js';
import {
  facts,
  scale,
  scaleRead,
  building,
  years,
  yearsTable,
  meterRows,
  split,
  list,
  rule,
  working,
  doubt,
  skillDoubt,
  evidenceTable,
  sourceTable,
  placeTable,
  method,
  follow,
  support,
} from './public/render.js';
import {
  tabs,
  evidenceShort,
  splitLine,
  gauge,
  jobDial,
  proofs,
  topFacts,
  experts,
  claimList,
  proofList,
  panel,
  panelLead,
  panelHow,
  panelMath,
  three,
  dataset,
  datasetMath,
  surveys,
  cases,
  casesMath,
  windowBars,
  team,
} from './parts.mjs';
import { checkResults, checkPapers } from '../contract/check.mjs';

const root = new URL('.', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const preview = process.argv.includes('--preview');
const trial = process.argv.includes('--test');
const out = process.env.OUT || 'preview.html';
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
const from = process.env.RESULTS
  ? pathToFileURL(fs.realpathSync(process.env.RESULTS))
  : new URL('../math/out/results.json', root);
if (!fs.existsSync(from)) stop('No results yet. Run "node math/build.mjs" first.');
const results = JSON.parse(fs.readFileSync(from, 'utf8'));
const bad = [
  ...checkResults(results),
  ...(results.levels || [])
    .filter((l) => !LOOK[l.key])
    .map((l) => `level "${l.key}" has no word or color yet, add it to LOOK in site/public/core.js`),
];
if (bad.length) stop('Can’t draw these results:\n- ' + bad.join('\n- '));
// Made-up answers are fine in a private preview. They never go online.
if (trial && results.panel?.madeUp) results.panel = null;
if (!preview && results.panel?.madeUp)
  stop(
    'The AI panel still holds made-up answers, so the real site won’t build.\nPut real ones in math/data/panel.json, or delete that file to leave the panel out.',
  );

const site = JSON.parse(read('site.json'));
const house = JSON.parse(read('quotes.json'));
const shots = JSON.parse(read('proof.json')).filter(
  (s) => (s.id !== 'dataset' || results.dataset) && (!s.id.startsWith('case-') || results.cases),
);
// The dataset's table is our own counts, so it's filled in from the results and can't go stale.
if (results.dataset)
  shots.find((s) => s.id === 'dataset').table.rows = [
    ...results.dataset.byYear.map((y) => y.map((n, i) => (i ? n.toLocaleString('en-US') : String(n)))),
    ['All of them', ...[results.dataset.collected, results.dataset.close].map((n) => n.toLocaleString('en-US'))],
  ];
const sheet = new URL('everything.csv', from);
const answers = new URL('answers/', from);
const table = fs.existsSync(sheet) ? fs.readFileSync(sheet, 'utf8') : '';
const d = {
  ...results,
  live: !preview,
  house,
  site: { credit: site.credit, method: site.method, repo: site.repo, firebase: site.firebase || null },
};
const { v, ms, skill, last } = facts(d);
// In the preview both pages are one file, so a link to the other page is a jump. On the site they're two files.
const math = (id = 'math') => (preview ? `#${id}` : id === 'math' ? 'math.html' : `math.html#${id}`);
const front = preview ? '#top' : './';

// What each page's script needs, and nothing more. The front page has to stay light.
const p = d.polls.main.waves.at(-1);
const base = {
  live: d.live,
  today: d.today,
  site: d.site,
  method: { version: d.method.version },
  proof: proofs(d, shots, math),
};
// The expert pieces that count today, for the list that opens where you tap.
const brief = (sphere) =>
  d.items
    .filter((i) => i.sphere === sphere && !i.old)
    .map(({ side, second, text, url, src, date, paid, free }) => ({ side, second, text, url, src, date, paid, free }));
const forFront = {
  ...base,
  dials: ms.filter((m) => d.used.includes(m.key)).map((m) => ({ key: m.key, score: +m.score.toFixed(1) })),
  levels: d.levels,
  era: { id: (trial ? 'test-' : '') + last.id, name: last.name },
  eras: Object.fromEntries(d.releases.map((r) => [(trial ? 'test-' : '') + r.id, r.name])),
  people: { yes: p.yes, no: p.no, unsure: p.unsure },
  house,
  lists: {
    experts: brief('experts'),
    news: [
      ...brief('news'),
      ...(d.news?.waiting || []).map(({ text, url, src, date }) => ({ side: 'wait', text, url, src, date })),
    ],
  },
};
const forMath = {
  ...base,
  items: d.items,
  releases: d.releases,
  skills: d.skills,
  polls: d.polls,
  press: d.press,
  shots,
  lists: {
    experts: brief('experts'),
    news: [
      ...brief('news'),
      ...(d.news?.waiting || []).map(({ text, url, src, date }) => ({ side: 'wait', text, url, src, date })),
    ],
  },
  ...(preview ? { csv: table.replace(/^\ufeff/, '') } : {}),
};
const pictures = preview
  ? Object.fromEntries(
      shots
        .filter((s) => !s.table && !s.quote)
        .map((s) => [
          s.id,
          'data:image/png;base64,' + fs.readFileSync(new URL(`public/proof/${s.id}.png`, root)).toString('base64'),
        ]),
    )
  : undefined;

const title = NAME;
const url = (site.url || '').replace(/\/$/, '');
const files = preview && url ? `${url}/` : ''; // The preview is one page with no files beside it, so its downloads come from the live site.
const papersFile = new URL('papers.json', from);
const papers = results.dataset && fs.existsSync(papersFile) ? JSON.parse(fs.readFileSync(papersFile, 'utf8')) : null;
if (papers) {
  const off = checkPapers(papers);
  if (off.length) stop('Can’t draw the explore page:\n- ' + off.join('\n- '));
}
const explore = papers ? (preview ? `${files}explore` : 'explore.html') : '';
const desc = `${QUESTION} ${v.word} That’s what people believe, not what’s true.`;
if (!preview && !trial && !url)
  console.warn(
    'site.json has no "url" yet, so links people share won’t show a picture. Add it after your first deploy.',
  );
if (!preview && !site.firebase)
  console.warn('site.json has no "firebase" settings yet, so votes can’t be saved. README.md says where to get them.');
// Each result page says its own address in og:url, or some apps go fetch the front page's picture instead. Search engines still get sent to the front page.
const social = (t, about, card, alt, at = '', own = at) =>
  preview
    ? ''
    : `${trial ? '<meta name="robots" content="noindex">' : ''}<meta property="og:type" content="website"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(about)}"><meta property="og:image" content="${url}/og/${card}.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(alt)}"><meta property="og:url" content="${url}/${own}"><meta name="twitter:card" content="summary_large_image">${url ? `<link rel="canonical" href="${url}/${at}">` : ''}\n<link rel="icon" href="${url}/icon.svg" type="image/svg+xml" sizes="any"><link rel="icon" href="${url}/icon.png" type="image/png" sizes="180x180"><link rel="apple-touch-icon" href="${url}/icon.png">\n`;

let css = read('public/style.css');
const strip = (s) => s.replace(/^import [^;]*;$/gm, '').replace(/^export (?=(async )?(function|const))/gm, '');
if (preview)
  css = css.replace(
    /url\((fonts\/[^)]+)\)/g,
    (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(new URL('public/' + f, root)).toString('base64')})`,
  );
// One script tag for the preview. The two pages' own scripts sit in blocks so their names can't clash.
const inline = () =>
  `<script type="module">\n${['core.js', 'art.js', 'render.js', 'card.js', 'store.js', 'shared.js'].map((f) => strip(read('public/' + f))).join('\n')}\n{\n${strip(read('public/front.js'))}\n}\n{\n${strip(read('public/math.js'))}\n}\n${read('preview-only.js')}\n</script>`;
const side = { yes: 'Yes', no: 'No', unsure: 'Not sure' };
const says = (k) => `<a class="says" href="${esc(base.proof[k].more)}" data-proof="${k}">Says who?</a>`;
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

const fill = {
  TITLE: title,
  DESC: esc(desc),
  COLOR: v.bg,
  FG: v.fg,
  SEARCH: preview
    ? '<meta name="claude:search" content="A one-question joke site called “Is it Skynet yet?” that answers “Is AI conscious right now?” with a big word on a terror-alert color scale. Visitors vote, light up windows for whoever they think is conscious, get a result to send a friend, see what AI models say, and argue. A second view shows the math and pictures of the sources. Preview version.">\n'
    : '',
  CSS: preview
    ? `<style>\n${css}</style>`
    : '<link rel="preload" href="fonts/overpass-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="style.css">',
  BANNER: preview
    ? `<p class="preview">Preview.${d.panel?.madeUp ? ' The AI panel is made up.' : ''} Votes stay on this device.</p>\n`
    : trial
      ? '<p class="preview">Test version. Votes here don’t count.</p>\n'
      : '',
  MATH: math(),
  FRONT: front,
  HIDDEN: preview ? ' hidden' : '',
  TABS: tabs(d),
  GAUGE: gauge(d),
  NAME,
  QUESTION,
  WORD: v.word,
  EVLINE: evidenceShort(d),
  SPLITLINE: splitLine(d),
  EVSCORE: `${Math.max(d.evidence.no, d.evidence.yes)} to ${Math.min(d.evidence.no, d.evidence.yes)}`,
  BUILDING: building(),
  PANEL: panel(d, math),
  ARGS: house
    .map(
      (h) =>
        `<li><div class="top"><i class="chip ${h.side}">${side[h.side]}</i></div><q>${esc(h.text)}</q><small><a href="${esc(h.url)}">${esc(h.who)}</a></small></li>`,
    )
    .join(''),
  JOB: jobDial(d, math),
  THREE: three(d),
  WORKING: working(d),
  RULE: rule(d),
  DOUBT: doubt(d),
  EVIDENCE: evidenceTable(d),
  CLAIMS: claimList(base.proof),
  PROOFS: proofList(d, shots),
  EVOF: d.evidence.of,
  ARROWS: `Do people think it’s conscious? ${v.name}. Can it do your job? ${skill.name}.`,
  SINCE: d.polls.main.waves[0].date.slice(0, 4),
  FACTS: topFacts(d, math),
  DATASET: dataset(d, math, files, explore),
  EXPLORELINK: explore ? `<a href="${explore}">Explore it your way</a>` : '',
  DATASETMATH: datasetMath(d, files),
  SURVEYS: surveys(d),
  CASES: cases(d, math),
  CASESMATH: casesMath(d),
  WINDOWS: windowBars(d),
  TEAM: team(d, site.credit),
  GETDATA: d.dataset ? ' <a href="#data-spot">Get the data</a>' : '',
  EXPERTS: experts(d, math),
  TAKEN: day(shots[0].taken),
  PANELMATH: panelMath(d),
  PANELLEAD: panelLead(d),
  PANELHOW: panelHow(d),
  SCALE: scale(d),
  READ: scaleRead(d),
  SKILLDOUBT: skillDoubt(d),
  YEARS: years(d, 340),
  TABLE: yearsTable(d),
  SPLIT: split(d),
  METERS: meterRows(d),
  SKILLURL: esc(d.skills.url),
  SKILLURL2: esc(d.skills.url2),
  SKILLREPORT: esc(d.skills.report),
  POLLURL: esc(d.polls.main.url),
  MARGIN: d.polls.main.margin,
  POLLASIDE: esc(d.polls.aside),
  OUTLETS: d.press.outlets,
  PRESSURL: esc(d.press.url),
  ITEMS: list(d, {}, 8).html,
  DATE: day(d.today),
  PLACES: placeTable(d),
  METHOD: method(d),
  FOLLOW: follow(site),
  SUPPORT: support(site),
  CREDIT: esc(site.credit),
  CODE: site.repo ? `, and <a href="${esc(site.repo)}">here’s the code</a>` : '',
  SOURCES: sourceTable(d),
  ALLCOUNT: d.items.length,
  STORE: preview
    ? 'This preview has no account, no tracking and no server.'
    : `No account and no ads. Cloudflare counts visits without cookies. If you answer, I store it under a random ID, with how many times you’ve changed your mind and when you last saved. <a href="${math('learn')}">Everything I keep</a>`,
  ISSUES: site.repo
    ? `<p class="fine">On GitHub? <a href="${esc(site.repo)}/issues/new/choose">Open an issue</a>, and everybody can see it.</p>\n`
    : '',
  CONTACT: site.contact
    ? `Write to <a href="mailto:${esc(site.contact)}">${esc(site.contact)}</a>.`
    : 'Tell me in <a href="#wrong">the box above</a> and paste its link.',
  TAKE: preview
    ? '<button class="btn line" id="take">Copy every piece as a spreadsheet</button>'
    : '<a class="btn line go" href="everything.csv" download>Download every piece as a spreadsheet</a>',
};
// A screen reader can list every link on the page, so each “Says who?” also says what it's about.
// Without panel answers, that whole part stays off the front page.
const draw = (html, extra) =>
  html
    .replace(/<!--panel-->([\s\S]*?)<!--\/panel-->/g, (_, x) => (d.panel ? x : ''))
    .replace(/<!--dataset-->([\s\S]*?)<!--\/dataset-->/g, (_, x) => (d.dataset ? x : ''))
    .replace(/<!--cases-->([\s\S]*?)<!--\/cases-->/g, (_, x) => (d.cases ? x : ''))
    .replace(/\{\{(\w+)(?::([\w-]+))?\}\}/g, (_, k, arg) => {
      if (k === 'SAYS') return says(arg);
      if (k === 'MATH' && arg) return math(arg);
      const all = { ...fill, ...extra };
      if (!(k in all)) throw new Error('No value for ' + k);
      return all[k];
    })
    .replace(/data-proof="([\w-]+)">Says who\?</g, (x, k) =>
      base.proof[k] ? `data-proof="${k}" aria-label="Says who? ${esc(base.proof[k].claim)}">Says who?<` : x,
    );
const NEEDS = {
  'front.js': ['shared.js', 'core.js', 'store.js', 'art.js', 'card.js'],
  'math.js': ['shared.js', 'core.js', 'store.js', 'render.js'],
  'explore.js': ['core.js', 'explore-core.js'],
};
const module = (f) =>
  `${NEEDS[f].map((x) => `<link rel="modulepreload" href="${x}">`).join('')}\n<script type="module" src="${f}"></script>`;

let size;
if (preview) {
  const both = read('math.html').match(/<!--start-->([\s\S]*)<!--end-->/)[1];
  const html = draw(
    read('front.html').replace('{{REST}}', () => both),
    { SOCIAL: '', DATA: json({ ...forFront, ...forMath, pictures }), JS: inline() + '\n' + read('preview-tail.html') },
  );
  fs.writeFileSync(new URL(out, root), html);
  size = html.length;
} else {
  const pictured = `${NAME} ${QUESTION} ${v.word}`;
  const put = (f, s) => {
    const u = new URL('public/' + f, root);
    fs.mkdirSync(new URL('.', u), { recursive: true });
    fs.writeFileSync(u, s);
  };
  const page = (extra) =>
    draw(read('front.html'), { REST: '', DATA: json(forFront), JS: module('front.js'), ...extra });
  put('index.html', page({ SOCIAL: social(title, desc, v.key, pictured) }));
  size = page({ SOCIAL: '' }).length;
  put(
    'math.html',
    draw(read('math.html'), {
      SOCIAL: social(
        `Check our math: ${NAME}`,
        'Where every number comes from, how the big word gets picked, and what’s wrong with it.',
        v.key,
        pictured,
        'math',
      ),
      DATA: json(forMath),
      JS: module('math.js'),
    }),
  );
  // One small page per result, so a dare shows the sender's result in the chat. They all open the same site.
  fs.rmSync(new URL('public/r/', root), { recursive: true, force: true });
  for (const [k, x] of Object.entries(KINDS))
    put(
      `r/${k}/index.html`,
      page({
        SOCIAL: social(
          `I got ${x.name}. Who’s home at your place?`,
          'Tap everyone you think is conscious, and see where we split.',
          `r-${k}`,
          `${NAME} I got ${x.name}.`,
          '',
          `r/${k}/`,
        ),
      })
        .replace('<head>', '<head>\n<base href="/">')
        .replace(/href="#/g, `href="r/${k}/#`),
    );
  // The explore page: every sorted paper, filtered in the browser. Its data is a file of its own, so the other pages stay light.
  for (const f of ['explore.html', 'papers.json']) fs.rmSync(new URL('public/' + f, root), { force: true });
  if (papers) {
    const about =
      'Pick how far back to look, who’s speaking and which AI read the papers, and see what they say about AI being conscious.';
    const wave = ({ date, label, yes, no, unsure, n, url }) => ({ date, label, yes, no, unsure, n, url });
    const poll = (x) => ({ question: x.question, waves: x.waves.map(wave) });
    put(
      'explore.html',
      draw(read('explore.html'), {
        EXPLOREDESC: about,
        SOCIAL: social(`See it your way: ${NAME}`, about, v.key, pictured, 'explore'),
        HELD: `${papers.held} papers that are also on the expert or superintelligence lists are left out for now.`,
        DATA: json({
          today: d.today,
          gathered: [d.dataset.asOf, d.dataset.added?.asOf || ''].sort().at(-1),
          windows: d.windows,
          poll: poll(d.polls.main),
          second: poll(d.polls.second),
        }),
        JS: module('explore.js'),
      }),
    );
    fs.copyFileSync(papersFile, new URL('public/papers.json', root));
  }
  // Without this, the host answers a mistyped address with the front page, and it can't find its own files from there.
  put('404.html', draw(read('404.html'), {}));
  // Which code and which day this site came from, so anybody can match it to the public copy. Cloudflare knows the commit, and nobody else does.
  put(
    'version.json',
    JSON.stringify({
      commit: process.env.CF_PAGES_COMMIT_SHA?.slice(0, 7) || null,
      method: d.method.version,
      date: d.today,
    }) + '\n',
  );
  put('everything.csv', table);
  fs.rmSync(new URL('public/dataset/', root), { recursive: true, force: true });
  if (d.dataset)
    for (const f of fs.readdirSync(new URL('../dataset/', root))) {
      const file = new URL('../dataset/' + f, root);
      if (fs.statSync(file).size > 24 * 1024 * 1024) stop(`dataset/${f} is too big for the host.`);
      fs.mkdirSync(new URL('public/dataset/', root), { recursive: true });
      fs.copyFileSync(file, new URL('public/dataset/' + (f === 'README.md' ? 'guide.txt' : f), root));
    }
  fs.rmSync(new URL('public/answers/', root), { recursive: true, force: true });
  if (fs.existsSync(answers)) fs.cpSync(answers, new URL('public/answers/', root), { recursive: true });
}
console.log(
  `${d.today}  "${v.word}"  ${v.name}, jobs ${skill.name}  ${Math.round(size / 1024)} KB  ${preview ? out : 'public/'}`,
);
