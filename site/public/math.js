import { hours, oneSend } from './core.js';
import { list, years, span, itemTable } from './render.js';
import { $, d, store } from './shared.js';

let shown = 8;
const filter = { q: '', side: 'all', sphere: 'all' };

// ---------- links into a part that's closed open it first
function reveal(id) {
  const spot = id && $(id);
  if (!spot || !$('mathpage').contains(spot)) return;
  for (let x = spot; x; x = x.parentElement) if (x.tagName === 'DETAILS') x.open = true;
  spot.scrollIntoView();
}

addEventListener('hashchange', () => reveal(location.hash.slice(1)));
// Tapping the same link twice doesn't change the address, so taps count too.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (a && !e.defaultPrevented) reveal(a.getAttribute('href').slice(1));
});

// ---------- what’s wrong or broken
$('fb').onsubmit = oneSend($('fbtext'), async (text) => {
  if (text.length < 10) {
    $('fbmsg').textContent = 'Give it a few more words.';
    return false;
  }
  $('fbmsg').textContent = 'Sending…';
  // Only when they tick the box. It goes after their words and gets cut first, so a long note never loses any of them.
  const note = $('fbbroke').checked
    ? `${text}\n\n[Something broke. ${navigator.userAgent}, ${innerWidth} by ${innerHeight}]`.slice(0, 1000)
    : text;
  try {
    await store.feedback(note, d.method.version);
    $('fbtext').value = '';
    $('fbbroke').checked = false;
    $('fbmsg').textContent = d.live
      ? 'Got it. Thank you, really.'
      : `Kept on this device, because this is a preview. On the live site it goes to ${d.site.credit}.`;
    return true;
  } catch (err) {
    console.error(err);
    $('fbmsg').textContent = err.many
      ? 'That’s five from you already. Thank you, I’ve got plenty to fix.'
      : 'That didn’t send. Copy your text and try again tomorrow.';
    return false;
  }
});

// ---------- chart
let W = 0;

function drawYears() {
  const w = Math.min(1160, Math.floor($('chart').clientWidth || 340));
  if (w === W) return;
  W = w;
  $('chart').innerHTML = years(d, w);
  const svg = $('chart').firstElementChild;
  const cur = svg.querySelector('.cur');
  const at = (x) => {
    const { t0, t1 } = span(d);
    const t = new Date(Math.min(Date.parse(d.today), t0 + (Math.max(0, Math.min(w, x)) / w) * (t1 - t0)));
    const iso = t.toISOString().slice(0, 10);
    const px = (w * (t - t0)) / (t1 - t0);
    const sk = d.skills.points.filter((p) => p.date <= iso).at(-1);
    const be = d.polls.main.waves.filter((p) => p.date <= iso).at(-1);
    const re = d.releases.filter((r) => r.date <= iso).at(-1);
    cur.setAttribute('x1', px);
    cur.setAttribute('x2', px);
    cur.setAttribute('visibility', 'visible');
    $('readout').textContent =
      `${t.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}${re ? `, after ${re.name}` : ''}. ${sk ? `Best task length: ${hours(sk.min)} (${sk.name}).` : 'No model measured yet.'} ${be ? `Last poll: ${be.yes}% said yes.` : 'No poll yet.'} Press: ${d.press.years[iso.slice(0, 4)] == null ? 'not counted yet for that year.' : `${d.press.years[iso.slice(0, 4)]} articles that year.`}`;
  };
  svg.onpointermove = svg.onpointerdown = (e) => at(e.clientX - svg.getBoundingClientRect().left);
  // The same reading for a keyboard or a screen reader, one month at a time, taken on the month's last day.
  const m = $('month');
  const { from, t0, t1 } = span(d);
  m.value = m.max = (d.today.slice(0, 4) - from) * 12 + +d.today.slice(5, 7) - 1;
  m.setAttribute('aria-valuetext', 'Today');
  m.oninput = () => {
    at((w * (Date.UTC(from, +m.value + 1) - 432e5 - t0)) / (t1 - t0));
    m.setAttribute('aria-valuetext', $('readout').textContent);
  };
}

new ResizeObserver(drawYears).observe($('chart'));

// ---------- receipts
function drawList() {
  const r = list(d, filter, shown);
  const asked = d.items.some((i) => i.sphere === 'models');
  $('items').innerHTML = r.html;
  $('hits').textContent =
    filter.sphere === 'models' && !asked
      ? 'This list has no AI answers. Look under “How I asked the AIs.”'
      : filter.sphere === 'news' && !r.n && filter.side === 'all' && !filter.q
        ? 'None of these have been read yet, so none of them count.'
        : `${r.n} ${r.n === 1 ? 'match' : 'matches'}`;
  $('more').hidden = r.n <= shown;
}

function pick(id, v) {
  filter[id] = v;
  shown = 8;
  for (const b of $(id).children) b.setAttribute('aria-pressed', b.dataset.v === v);
  drawList();
}

for (const id of ['side', 'sphere'])
  $(id).onclick = (e) => {
    const b = e.target.closest('[data-v]');
    if (b) pick(id, b.dataset.v);
  };
$('q').oninput = (e) => {
  filter.q = e.target.value;
  shown = 8;
  drawList();
};
// Both of these move the focus along, or a keyboard is left behind.
$('more').onclick = () => {
  const next = shown;
  shown += 12;
  drawList();
  const li = $('items').children[next];
  if (li) {
    li.tabIndex = -1;
    li.focus();
  }
};
$('meters').onclick = (e) => {
  const m = e.target.closest('.meter');
  if (!m) return;
  if (m.dataset.to) {
    reveal(m.dataset.to);
    $(m.dataset.to)?.querySelector('summary')?.focus({ preventScroll: true });
  } else {
    pick('sphere', m.dataset.sphere);
    $('receipts').scrollIntoView();
    $('hits').focus({ preventScroll: true });
  }
};

// ---------- for the data nerds
$('allitems').ontoggle = () => {
  if ($('allitems').open && !$('allrows').innerHTML) $('allrows').innerHTML = itemTable(d);
};
if ($('take'))
  $('take').onclick = async () => {
    try {
      await navigator.clipboard.writeText(d.csv);
      $('takemsg').textContent = `Copied ${d.items.length} rows. Paste them into a file that ends in .csv.`;
    } catch {
      $('takemsg').textContent = 'Couldn’t copy here. The live site has a download instead.';
    }
  };

// A table that's wider than the screen has to scroll from the keyboard too.
const reach = () => {
  for (const x of document.querySelectorAll('#mathpage .scroll'))
    if (x.scrollWidth > x.clientWidth + 1) x.tabIndex = 0;
    else x.removeAttribute('tabindex');
};
document.addEventListener('toggle', reach, true);
addEventListener('resize', reach);

drawYears();
drawList();
reach();
reveal(location.hash.slice(1));
