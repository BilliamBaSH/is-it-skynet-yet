// What both pages need: the data, somewhere to keep votes, and the pop-ups that open where you tap.
import { esc, day } from './core.js';
import { connect, localStore, fireStore } from './store.js';

export const $ = (id) => document.getElementById(id);
export const d = JSON.parse($('data').textContent);
export const store = d.live ? fireStore(() => connect(d.site.firebase)) : localStore();
// Pictures are inside the preview's data, and beside the page on the real site.
const pic = (id) => d.pictures?.[id] || `proof/${id}.png`;
const out = (url, text) => `<a href="${esc(url)}" rel="noopener nofollow">${text}</a>`;

// A picture of the source. Where its owner doesn't let us show one, it's our own table of the same numbers, or a short quote.
const own = ({ head, rows }) =>
  `<div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(([a, ...b]) => `<tr><th scope="row">${esc(a)}</th>${b.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const shot = (s) =>
  `<figure>${s.table ? own(s.table) : s.quote ? `<blockquote>“${esc(s.quote)}”</blockquote>` : out(s.url, `<img src="${pic(s.id)}" width="${s.w}" height="${s.h}" alt="${esc(s.says)}">`)}<figcaption>${s.table ? 'Our own table. ' : ''}${esc(s.who)}, ${esc(s.date)}. ${s.credit ? `${esc(s.credit)}. ` : ''}${s.license ? `${out(s.license[1], esc(s.license[0]))}. ` : ''}${out(s.url, 'Open the page')}</figcaption></figure>`;
const SIDE = { yes: 'Yes', unsure: 'Not sure', no: 'No' };
// Expert pieces, grouped by what they say, each with a link to the real thing.
const WAIT = { ...SIDE, wait: 'Not read yet' };
const listed = (name) =>
  Object.keys(WAIT)
    .map((k) => {
      const l = d.lists[name].filter((i) => i.side === k);
      return l.length
        ? `<h4><i class="chip ${k}">${WAIT[k]}</i> ${l.length}</h4><ul class="posts">${l.map((i) => `<li><span>${esc(i.text)}</span><small>${esc(i.src)}, ${day(i.date)}</small>${i.paid ? `<small>Works for an AI company: ${esc(i.paid)}</small>` : ''}${i.second && i.second !== i.side ? `<small>The second reader said ${SIDE[i.second].toLowerCase()}.</small>` : ''}${out(i.url, name === 'news' && !i.free ? `Read it at ${esc(i.src)}` : 'Read it, free')}</li>`).join('')}</ul>`
        : '';
    })
    .join('');
const claim = (p, i) =>
  `<h3${i ? '' : ' id="proofh"'}>${esc(p.claim)}</h3>${p.note ? `<p>${esc(p.note)}</p>` : ''}${p.shots.map(shot).join('')}${p.but ? `<p class="fine">${esc(p.but)}</p>` : ''}${p.list ? listed(p.list) : ''}`;

function open(html, more) {
  const box = $('proof');
  $('proofbox').innerHTML =
    `<button class="shut" id="proofx" aria-label="Close">Close</button>${html}${more ? `<p class="more"><a href="${esc(more)}" id="proofmore">See all the math</a></p>` : ''}`;
  box.showModal();
  box.scrollTop = 0;
  $('proofx').onclick = () => box.close();
  if (more) $('proofmore').onclick = () => box.close();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-proof],[data-shot],[data-list]');
  if (!a || !$('proof').showModal) return;
  const { proof, shot: id, list } = a.dataset;
  const p = d.proof[proof];
  const s = id && d.shots?.find((x) => x.id === id);
  if (p)
    open(
      [p, d.proof[p.also]].filter(Boolean).map(claim).join(''),
      $('mathpage')?.contains(a) || !$('front') ? '' : p.more,
    );
  else if (s) open(`<h3 id="proofh">${esc(s.backs)}</h3><p>${esc(s.what)}</p>${shot(s)}`);
  else if (d.lists?.[list])
    open(
      `<h3 id="proofh">The ${d.lists[list].length} ${list === 'news' ? 'superintelligence pieces' : 'expert pieces'}</h3><p>The words are each one’s own title.${list === 'news' ? ' A yes means it says superintelligence is here now. Counting that as consciousness is my view. A title by itself never counts.' : ''}</p>${listed(list)}`,
    );
  else return;
  e.preventDefault();
});
$('proof').onclick = (e) => {
  if (e.target === $('proof')) $('proof').close();
};
