// What the two halves share: what math/out/results.json has to contain, and what math/out/live.js has to offer.
// live.js is the math's own rules in one file, so the page can work out a visitor's mix without a second copy of the formula.
// The math runs this before it saves. The website runs it before it builds. An empty list means it's fine.
export const FORMAT = 5;
export const LIVE = ['answer', 'SOURCES'];

const isDate = (x) => /^20\d\d-\d\d-\d\d$/.test(x);
const isNum = Number.isFinite;
const isUrl = (x) => /^(https:\/\/|answers\/)/.test(x || '');
const SIDES = ['yes', 'unsure', 'no'];

export function checkResults(r) {
  const bad = [];
  const need = (ok, say) => {
    if (!ok) bad.push(say);
  };
  if (!r || typeof r !== 'object') return ['There are no results.'];
  need(r.format === FORMAT, `format is ${r.format}, this website reads format ${FORMAT}`);
  for (const k of ['levels', 'meters', 'used', 'whatIf', 'log', 'releases', 'places', 'picks'])
    need(Array.isArray(r[k]) && r[k].length, `${k} is missing or empty`);
  need(Array.isArray(r.items), 'items is missing'); // it can be empty: every piece turns 90 days old in the end
  for (const k of [
    'rule',
    'near',
    'polls',
    'skills',
    'evidence',
    'press',
    'roster',
    'modelRuns',
    'sources',
    'method',
    'waiting',
    'experts',
  ])
    need(r[k] && typeof r[k] === 'object', `${k} is missing`);
  if (bad.length) return bad;

  const levels = r.levels.map((l) => l.key);
  const known = (k) => levels.includes(k);
  need(isDate(r.today), 'today isn’t a date like 2026-12-23');
  // "split" means the groups that count didn't land on the same level.
  const word = (list) => (new Set(list.map((x) => x.level)).size > 1 ? 'split' : list[0]?.level);
  const graded = (x) => isNum(x.score) && x.score >= 0 && x.score <= 100 && known(x.level);
  need(known(r.level) || r.level === 'split', `level "${r.level}" isn’t one of the levels`);
  need(r.level === word(r.meters.filter((m) => r.used.includes(m.key))), 'the level doesn’t match what the groups say');
  need(
    r.used.includes(r.near.key) &&
      known(r.near.to) &&
      (known(r.near.word) || r.near.word === 'split') &&
      isNum(r.near.by),
    'near has no group, level or distance',
  );
  need(
    r.levels.every((l, i) => l.name && isNum(l.from) && (!i || l.from > r.levels[i - 1].from)),
    'levels need a name and a rising "from"',
  );
  for (const m of r.meters)
    need(
      m.key && m.name && isNum(m.n) && (!r.used.includes(m.key) || (graded(m) && m.range?.every(isNum))),
      `meter "${m.key}" is missing a number`,
    );
  need(
    r.used.every((k) => r.meters.some((m) => m.key === k)),
    'used names a meter that isn’t there',
  );
  need(
    r.meters.some((m) => m.key === 'people' && m.asOf),
    'the people meter needs asOf',
  );
  for (const w of r.whatIf)
    need(
      w.label && w.parts?.length && w.parts.every(graded) && w.level === word(w.parts),
      `what-if "${w.label}" is incomplete`,
    );
  need(r.whatIf[0].ours, 'the first what-if has to be the real one');
  for (const x of r.log)
    need(isDate(x.date) && (known(x.level) || x.level === 'split'), 'the log has a line without a date or level');
  need(
    r.places.every((p) => p.key && p.name && isNum(p.fresh) && isNum(p.waiting)) &&
      r.picks.every((k) => r.places.some((p) => p.key === k)),
    'places or picks is incomplete',
  );
  need(
    isNum(r.waiting.n) &&
      Array.isArray(r.waiting.list) &&
      r.waiting.list.every((i) => i.src && i.text && isDate(i.date) && /^https?:\/\//.test(i.url)),
    'waiting is incomplete',
  );
  need(
    r.method.version && isDate(r.method.date) && r.method.changes?.length && r.method.poke?.length,
    'method is incomplete',
  );
  const ids = new Set();
  for (const i of r.items) {
    need(i.id && !ids.has(i.id), `item "${i.id}" has no ID or repeats one`);
    ids.add(i.id);
    need(
      SIDES.includes(i.side) &&
        isDate(i.date) &&
        isUrl(i.url) &&
        i.text &&
        i.src &&
        i.sphere &&
        r.places.some((p) => p.key === i.from),
      `item "${i.id}" is missing its side, date, link, words, source or place`,
    );
  }
  for (const x of r.releases)
    need(x.id && x.name && isDate(x.date) && (!x.big || isUrl(x.url)), `release "${x.name}" is incomplete`);
  need(
    r.releases.some((x) => x.big && x.date <= r.today),
    'no big release has come out yet',
  );
  const s = r.skills;
  need(
    s.points?.length && s.points.every((p) => isDate(p.date) && isNum(p.min) && p.name),
    'skills.points is incomplete',
  );
  need(
    s.points.every((p, i) => !i || (p.date > s.points[i - 1].date && p.min > s.points[i - 1].min)) &&
      s.points.at(-1).name === s.latest?.name &&
      s.points.at(-1).min === s.latest.min,
    'skills.points has to climb up to skills.latest, because the page calls each one the best so far',
  );
  need(s.steps?.length === levels.length, 'skills.steps needs one step per level');
  need(!s.pace || ['months', 'low', 'high'].every((k) => isNum(s.pace[k])), 'skills.pace is incomplete');
  for (const x of [s.latest, ...(s.latest?.alts || [])])
    need(
      x &&
        isNum(x.min) &&
        isNum(x.low) &&
        isNum(x.high) &&
        known(x.level) &&
        [x.place, x.lowPlace, x.highPlace].every(isNum),
      'skills.latest is incomplete',
    );
  if (r.panel)
    need(
      r.panel.headline?.alone &&
        !r.panel.headline.after === !r.panel.models?.some((m) => m.after) &&
        isNum(r.panel.sessions) &&
        r.panel.questions?.length &&
        r.panel.models?.length &&
        r.panel.models.every(
          (m) =>
            m.short &&
            m.label &&
            [m.alone, ...(m.after ? [m.after] : [])].every((x) =>
              ['yes', 'no', 'unsure', 'refused', 'split'].includes(x?.word),
            ),
        ) &&
        (r.panel.madeUp === true || isDate(String(r.panel.asked).slice(0, 10))),
      'panel is incomplete, or real answers with no date',
    );
  const e = r.evidence;
  need(
    e.views?.length && e.views.every((v) => v.name && v.if && ['yes', 'no', 'neither'].includes(v.push)),
    'evidence.views needs a name, an "if" and a push of yes, no or neither',
  );
  need(
    e.of === e.views?.length && ['yes', 'no'].every((k) => e[k] === e.views?.filter((v) => v.push === k).length),
    'evidence counts don’t match its views',
  );
  need(
    isDate(e.date) && isUrl(e.url) && e.who && e.about && e.models && e.how && Array.isArray(e.catches),
    'evidence is missing its date, link or story',
  );
  need(
    r.polls.main?.waves?.length &&
      r.polls.main.waves.every((w) => isDate(w.date) && isNum(w.yes) && isNum(w.n) && isUrl(w.url)),
    'polls.main.waves is incomplete',
  );
  need(
    isUrl(r.polls.minds?.url) &&
      isNum(r.polls.minds.n) &&
      r.polls.minds.vals?.length &&
      r.polls.minds.vals.every(([k, v]) => k && isNum(v)),
    'polls.minds is incomplete',
  );
  need(r.press.years && Object.values(r.press.years).every(isNum), 'press.years is incomplete');
  need(r.roster.protocol?.prompt && r.roster.models?.length, 'roster is incomplete');
  need(
    isDate(r.sources.checked) && r.sources.list?.every((x) => x.what && x.who && isUrl(x.url) && x.link),
    'sources is incomplete',
  );
  // These two can be missing. The page leaves that part out.
  if (r.dataset)
    need(
      isDate(r.dataset.asOf) &&
        isNum(r.dataset.collected) &&
        isNum(r.dataset.close) &&
        r.dataset.onTopic?.length === 2 &&
        r.dataset.byYear?.length &&
        r.dataset.byYear.every((y) => y.length === 3 && y.every(isNum) && y[2] <= y[1]) &&
        r.dataset.sources?.every((s) => s.who && isUrl(s.url)) &&
        isNum(r.dataset.sorted?.done) &&
        r.dataset.sorted.done <= r.dataset.close,
      'dataset is incomplete',
    );
  if (r.dataset?.sorted?.places)
    need(
      r.dataset.sorted.places.reduce((n, p) => n + p.n, 0) === r.dataset.sorted.done &&
        r.dataset.sorted.places.every(
          (p) => p.key && p.readers?.every((x) => x.reader && SIDES.every((k) => isNum(x[k]))),
        ),
      'the paper counts by place don’t add up',
    );
  if (r.cases)
    need(
      isDate(r.cases.checked) &&
        r.cases.rule?.length &&
        r.cases.from?.who &&
        isUrl(r.cases.from.url) &&
        isDate(r.cases.from.date) &&
        r.cases.list?.length &&
        r.cases.list.every(
          (c, i, l) =>
            c.id && c.who && c.text && c.catch && isDate(c.date) && isUrl(c.url) && (!i || c.date <= l[i - 1].date),
        ),
      'a case is missing who told it, what happened, its catch, its date or its link, or they aren’t newest first',
    );
  if (r.surveys)
    need(
      isDate(r.surveys.checked) &&
        r.surveys.list?.length &&
        r.surveys.list.every(
          (s) =>
            s.id &&
            ['chance', 'scale', 'country'].includes(s.kind) &&
            s.who &&
            s.found &&
            s.catch &&
            s.by &&
            isDate(s.date) &&
            isUrl(s.url) &&
            ['paper', 'summary'].includes(s.read),
        ),
      'a survey is missing who was asked, what they said, its catch, its date or its link',
    );
  if (r.windows?.length)
    need(
      r.windows.filter((w) => w.counts).length === 1 &&
        r.windows.every(
          (w) => isNum(w.days) && isNum(w.readers) && ['yes', 'unsure', 'no'].every((k) => isNum(w[k])),
        ) &&
        r.older?.every((o) => o.src && o.text && o.why && isDate(o.date) && isUrl(o.url)),
      'windows needs counts, exactly one that feeds the score, and the pieces behind the rest',
    );
  if (r.news)
    need(
      r.news.rule?.length &&
        isDate(r.news.approved) &&
        r.news.outlets?.length &&
        r.news.waiting?.every((i) => i.id && i.src && i.text && isDate(i.date) && isUrl(i.url) && !i.side),
      'news needs its rule, its outlets, and no answer on anything still waiting',
    );
  need(
    r.items.every((i) => i.sphere !== 'news' || (r.news && i.why)),
    'a superintelligence article has to say why it counts',
  );
  const x = r.experts;
  need(
    x.rule?.length &&
      isDate(x.approved) &&
      x.readers?.length &&
      x.phrases?.length &&
      isNum(x.found) &&
      isNum(x.passed) &&
      x.sources?.every((s) => s.who && isUrl(s.url)),
    'experts needs a rule, its readers, its search and its sources',
  );
  if (x.talk)
    need(
      isNum(x.talk.split) &&
        isNum(x.talk.small) &&
        [x.talk.before, x.talk.after].every((m) => ['n', ...SIDES].every((k) => isNum(m?.[k]))) &&
        x.talk.list?.length &&
        x.talk.list.every(
          (t) =>
            t.src &&
            t.text &&
            isDate(t.date) &&
            isUrl(t.url) &&
            [t.first, t.end].every((s) => s?.length === 2 && s.every((k) => [...SIDES, 'none', 'off'].includes(k))) &&
            t.lines?.length &&
            t.lines.every(([who, said]) => ['claude', 'astra'].includes(who) && said),
        ),
      'experts.talk needs each piece, both answers before and after, and what they said',
    );
  for (const i of r.items)
    if (i.sphere === 'experts')
      need(
        i.standing?.url && i.why && ['title', 'abstract', 'whole article'].includes(i.basis),
        `expert piece "${i.id}" doesn’t say who checked the author, why, or what was read`,
      );
  return bad;
}

// math/out/papers.json: one line per paper, as [date, where it was posted, each AI's call], then a title, a link and a place if any AI found an answer.
export function checkPapers(x) {
  const bad = [];
  const need = (ok, why) => {
    if (!ok) bad.push(why);
  };
  need(
    x?.readers?.length === 3 && Number.isInteger(x.held) && Array.isArray(x.papers) && x.papers.length > 0,
    'papers.json needs its readers, how many were held back, and the papers',
  );
  const off = (x?.papers || []).filter(
    ([date, place, code, title, url]) =>
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !/^[jze]$/.test(place) ||
      !/^[yun\-o]{3}$/.test(code) ||
      (/[yun]/.test(code) ? !title || (url && !/^https?:\/\//.test(url)) : title),
  );
  need(!off.length, `${off.length} papers in papers.json are incomplete, starting with ${JSON.stringify(off[0])}`);
  return bad;
}
