// The picture of your result. One list of shapes, painted two ways: as SVG on the page, and on a canvas when somebody saves or sends it.
import { NAME, THINGS, KINDS, LOOK, kind, isLit } from './core.js';

const FONT = 'Overpass, Arial, sans-serif';
// Rough widths are enough here: every line is ours and short.
const wrap = (text, max) => {
  const out = [''];
  for (const w of text.split(' ')) {
    const l = out.at(-1);
    if (l && (l + ' ' + w).length > max) out.push(w);
    else out[out.length - 1] = l ? `${l} ${w}` : w;
  }
  return out;
};

// wide = the 1200 by 630 picture a chat shows next to a link. Otherwise 1080 by 1350, for sending on its own.
export function card(a, art, { site = '', wide = false } = {}) {
  const k = KINDS[kind(a)];
  const W = wide ? 1200 : 1080;
  const H = wide ? 630 : 1350;
  const ops = [];
  const rect = (x, y, w, h, fill) => ops.push({ t: 'rect', x, y, w, h, fill });
  const text = (s, x, y, size, fill, weight = 900, space = 0) =>
    ops.push({ t: 'text', s, x, y, size, fill, weight, space });
  const stripes = Object.values(LOOK).map((l) => l.bg);
  rect(0, 0, W, H, '#1a1a1a');
  stripes.forEach((c, i) => rect((i * W) / 5, 0, W / 5 + 1, wide ? 18 : 26, c));
  const pad = wide ? 56 : 72;
  const title = wrap(k.name, wide ? 11 : 12);
  const size = wide ? (title.length > 2 ? 74 : 88) : title.length > 2 ? 118 : 138;
  let y = wide ? 92 : 128;
  text('Who’s home? I got', pad, y, wide ? 34 : 46, '#d0d0d0', 700);
  y += size * 0.98;
  for (const l of title) {
    text(l, pad - 4, y, size, '#ffd100', 900, -0.035);
    y += size * 0.92;
  }
  y -= size * 0.62;
  for (const l of wrap(k.line, wide ? 25 : 40)) {
    y += wide ? 40 : 54;
    text(l, pad, y, wide ? 33 : 44, '#ffffff', 700);
  }
  // eight windows, two rows of four
  const gw = wide ? 122 : 206;
  const gh = wide ? 164 : 240;
  const gap = wide ? 20 : 37;
  const x0 = wide ? W - pad - 4 * gw - 3 * gap : pad;
  const y0 = wide ? 84 : H - 2 * gh - 270;
  THINGS.forEach((t, i) => {
    const x = x0 + (i % 4) * (gw + gap);
    const top = y0 + Math.floor(i / 4) * (gh + (wide ? 56 : 66));
    const on = isLit(a, t.key);
    const maybe = t.key === 'ai' && a.ai === 'unsure';
    const b = wide ? 5 : 8;
    rect(x, top, gw, gh, on ? '#ffffff' : '#4d4d4d');
    rect(x + b, top + b, gw - 2 * b, gh - 3 * b, on ? '#ffd100' : maybe ? '#8a7418' : '#2b2b2b');
    const s = gw * 0.7;
    ops.push({
      t: 'art',
      svg: art(t.key),
      ink: on || maybe ? '#111111' : '#5c5c5c',
      cut: on ? '#ffd100' : maybe ? '#8a7418' : '#2b2b2b',
      x: x + (gw - s) / 2,
      y: top + gh - 2 * b - s,
      s,
    });
    text(
      t.name === 'Today’s best AI' ? 'Best AI' : t.name,
      x,
      top + gh + (wide ? 27 : 38),
      wide ? 20 : 30,
      '#e6e6e6',
      700,
    );
  });
  if (wide) text('Who’s home at your place?', pad, H - 48, 30, '#ffffff', 700);
  else {
    text('Who’s home at your place?', pad, H - 92, 44, '#ffffff', 900, -0.01);
    text(site || NAME, pad, H - 42, 32, '#bdbdbd', 700);
  }
  return {
    W,
    H,
    ops,
    alt: `${k.name}. ${k.line} Lit: ${
      THINGS.filter((t) => isLit(a, t.key))
        .map((t) => t.name)
        .join(', ') || 'nobody'
    }.`,
  };
}
const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// The drawings use classes on the page. In a picture on its own they need their colors written in.
const inked = (o) =>
  o.svg
    .replace(/^<svg[^>]*>|<\/svg>$/g, '')
    .replace(/class="cutline"/g, `stroke="${o.cut}" stroke-width="2.5"`)
    .replace(/class="cut"/g, `fill="${o.cut}"`)
    .replace(/currentColor/g, o.ink);

export function toSvg({ W, H, ops, alt }) {
  const one = (o) =>
    o.t === 'rect'
      ? `<rect x="${o.x.toFixed(1)}" y="${o.y}" width="${o.w.toFixed(1)}" height="${o.h}" fill="${o.fill}"/>`
      : o.t === 'text'
        ? `<text x="${o.x}" y="${o.y.toFixed(1)}" font-family="${FONT}" font-weight="${o.weight}" font-size="${o.size}" fill="${o.fill}"${o.space ? ` letter-spacing="${(o.space * o.size).toFixed(1)}"` : ''}>${e(o.s)}</text>`
        : `<svg x="${o.x.toFixed(1)}" y="${o.y.toFixed(1)}" width="${o.s.toFixed(1)}" height="${o.s.toFixed(1)}" viewBox="0 0 64 64"><g fill="${o.ink}">${inked(o)}</g></svg>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(alt)}">${ops.map(one).join('')}</svg>`;
}
export async function toPicture({ W, H, ops }, doc = document) {
  const c = doc.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (!g) return null;
  await Promise.all([700, 900].map((w) => doc.fonts?.load(`${w} 40px Overpass`)));
  for (const o of ops) {
    if (o.t === 'rect') {
      g.fillStyle = o.fill;
      g.fillRect(o.x, o.y, o.w, o.h);
    } else if (o.t === 'text') {
      g.fillStyle = o.fill;
      g.font = `${o.weight} ${o.size}px ${FONT}`;
      if ('letterSpacing' in g) g.letterSpacing = `${(o.space * o.size).toFixed(1)}px`;
      g.fillText(o.s, o.x, o.y);
    } else {
      const i = new Image();
      i.src =
        'data:image/svg+xml,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64"><g fill="${o.ink}">${inked(o)}</g></svg>`,
        );
      await i.decode();
      g.drawImage(i, o.x, o.y, o.s, o.s);
    }
  }
  return c;
}
