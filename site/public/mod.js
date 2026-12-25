// One screen for one busy person. Nothing here works unless Firestore's rules know you as a moderator.
import { connect } from './store.js';
import { esc, PAIRS } from './core.js';
const $ = (id) => document.getElementById(id);
const { house, site } = JSON.parse(
  new DOMParser().parseFromString(await (await fetch('/')).text(), 'text/html').getElementById('data').textContent,
);
const { auth, fs, db, au } = await connect(site.firebase);

auth.onAuthStateChanged(au, async (u) => {
  $('list').innerHTML = $('bar').innerHTML = '';
  if (!u || u.isAnonymous) {
    $('who').textContent = 'Sign in with the Google account you use for this.';
    $('bar').innerHTML = '<button class="btn ink" id="in">Sign in with Google</button>';
    $('in').onclick = () =>
      auth.signInWithPopup(au, new auth.GoogleAuthProvider()).catch((e) => {
        $('who').textContent = `Sign-in didn’t work: ${e.code}`;
      });
    return;
  }
  const ok = (await fs.getDoc(fs.doc(db, 'admins', u.uid))).exists();
  if (!ok) {
    $('who').innerHTML =
      `You’re signed in but not a moderator yet. In the Firebase console, open Firestore, make a collection called <code>admins</code>, and add a document with this ID: <code>${esc(u.uid)}</code>. Give it any field. Then reload.`;
    return;
  }
  draw();
});

async function draw() {
  const get = async (s) =>
    (await fs.getDocs(fs.query(fs.collection(db, 'args'), fs.where('status', '==', s), fs.limit(50)))).docs;
  const cfg = await fs.getDoc(fs.doc(db, 'config', 'site'));
  const open = cfg.data()?.open !== false;
  const [held, pending, seeded, notes] = await Promise.all([
    get('held'),
    get('pending'),
    fs.getDoc(fs.doc(db, 'args', house[0].id)),
    fs.getDocs(fs.query(fs.collection(db, 'feedback'), fs.limit(50))),
  ]);
  $('notes').innerHTML =
    notes.docs
      .map((x) => {
        const n = x.data();
        return `<li class="a" data-note="${esc(x.id)}">Method ${esc(n.version)}<p>${esc(n.text)}</p><div class="row"><button class="btn line" data-do="read">Done with it</button></div></li>`;
      })
      .join('') || '<li class="a">Nobody’s complained yet.</li>';
  $('who').textContent =
    `${pending.length} waiting, ${held.length} taken down by reports. The floor is ${open ? 'open' : 'closed'}.`;
  $('bar').innerHTML =
    `<button class="btn line" data-do="floor">${open ? 'Close the floor' : 'Open the floor'}</button>${seeded.exists() ? '' : '<button class="btn ink" data-do="seed">Put the opening quotes up</button>'}`;
  $('list').innerHTML =
    [...held, ...pending]
      .map((x) => {
        const a = x.data();
        return `<li class="a" data-id="${esc(x.id)}"><i class="chip ${esc(a.side)}">${esc(a.side)}</i> ${esc(PAIRS[a.pair] || a.pair)}${a.status === 'held' ? `, reported ${Number(a.reports)} times` : ''}<p>${esc(a.text)}</p><div class="row"><button class="btn ink" data-do="up">Put it up</button><button class="btn line" data-do="no">Turn it down</button></div></li>`;
      })
      .join('') || '<li class="a">Nothing to read.</li>';
  document.onclick = async (e) => {
    const b = e.target.closest('[data-do]');
    if (!b) return;
    b.disabled = true;
    const note = b.closest('li')?.dataset.note;
    const id = b.closest('li')?.dataset.id;
    const ref = id && fs.doc(db, 'args', id);
    try {
      if (b.dataset.do === 'up') await fs.updateDoc(ref, { status: 'live', cleared: true });
      if (b.dataset.do === 'no') await fs.updateDoc(ref, { status: 'down' });
      if (b.dataset.do === 'floor') await fs.setDoc(fs.doc(db, 'config', 'site'), { open: !open });
      if (b.dataset.do === 'seed')
        for (const h of house)
          await fs.setDoc(fs.doc(db, 'args', h.id), {
            ...h,
            by: 'house',
            status: 'live',
            moved: 0,
            reports: 0,
            cleared: true,
          });
      if (b.dataset.do === 'read') await fs.deleteDoc(fs.doc(db, 'feedback', note));
      if (id || note) b.closest('li').remove();
      else draw();
    } catch (err) {
      b.disabled = false;
      b.textContent = `Didn’t work: ${err.code || err}`;
    }
  };
}
