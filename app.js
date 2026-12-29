/* Off Book: gets the words (and chords) of a show's songs into your head, a few minutes a day.
   Songs and progress live in the PRIVATE davyrockett/off-book-data repo (songs.json, progress.json), because
   the lyrics are copyrighted and this app's own repo is public. A copy is kept on the device (localStorage
   keys start with "ob.") so it works offline. Nothing here ever speaks or sings: words on screen only. */
'use strict';

/* ---------- saved data ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('ob.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ob.' + k, JSON.stringify(v)); } catch (e) { /* private mode or full */ } },
};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let lib = store.get('songs', null);          // { show: {...}, songs: [...] }
let progress = store.get('progress', {});    // item id -> { box, due, seen, last, n }

/* ---------- dates ---------- */
const pad = (n) => String(n).padStart(2, '0');
const dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dstr(new Date());
function addDays(s, n) { const [y, m, d] = s.split('-').map(Number); return dstr(new Date(y, m - 1, d + n)); }
function daysBetween(a, b) { const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number); return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 864e5); }
function niceDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }); }

/* ---------- GitHub (private data repo) ---------- */
const REPO = 'https://api.github.com/repos/davyrockett/off-book-data/contents/';
// The one access key David's apps share. The Apps screen saves it as ob.sync-token; if that's missing, any other app's copy works.
const KEYS = ['ob.sync-token', 'ct.sync-token', 'lc.sync-token', 'rundown.sync-token', 'sn.sync-token', 'ml.sync-token', 'sp.sync-token',
  'sosed.sync-token', 'ge150.sync-token', 'healthlog-sync-token', 'z4log-sync-token'];
function syncKey() {
  for (const k of KEYS) { try { let v = localStorage.getItem(k); if (v) { if (v.startsWith('"')) v = JSON.parse(v); if (v) return v; } } catch (e) { /* blocked */ } }
  try { return JSON.parse(localStorage.getItem('js.syncToken')) || ''; } catch (e) { return ''; }
}
const toB64 = (s) => { let bin = ''; new TextEncoder().encode(s).forEach((b) => { bin += String.fromCharCode(b); }); return btoa(bin); };
const fromB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
function gh(file, key, opts = {}) {
  return fetch(REPO + file, { cache: 'no-store', ...opts, headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github+json' } });
}
const sync = { state: '', at: 0, timer: 0, busy: false };

// Songs: GitHub's copy when there's a key (it only changes when songs are added), else the copy on this device.
// For testing on the Mac, a private/songs.json next to the app is used when there's nothing else (never published).
async function loadSongs(force) {
  const key = syncKey();
  if (key && navigator.onLine) {
    try {
      const res = await gh('songs.json', key);
      if (res.ok) {
        const file = await res.json();
        if (force || file.sha !== store.get('songs-sha', '')) {
          lib = JSON.parse(fromB64(file.content));
          store.set('songs', lib); store.set('songs-sha', file.sha);
          return true;
        }
        return false;
      }
      sync.state = res.status === 401 ? 'bad-key' : 'no-access';
    } catch (e) { sync.state = 'offline'; }
  }
  if (!lib) {
    try {
      const res = await fetch('private/songs.json', { cache: 'no-store' });
      if (res.ok) { lib = await res.json(); store.set('songs', lib); return true; }
    } catch (e) { /* not there */ }
  }
  return false;
}

// Progress: the same on every device, and the Mac's morning "Today" note reads it. The newest change wins.
const progContent = () => JSON.stringify(progress);
let lastProg = progContent();
function changed() {
  store.set('progress', progress);
  const c = progContent();
  if (c === lastProg) return;
  lastProg = c;
  store.set('edit-at', Date.now());
  clearTimeout(sync.timer);
  sync.timer = setTimeout(syncNow, 1500);
}
async function syncNow() {
  const key = syncKey();
  if (!key) { sync.state = 'no-key'; drawSync(); return; }
  if (sync.busy || !navigator.onLine) return;
  sync.busy = true;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await gh('progress.json', key).catch(() => null);
      if (!res) { sync.state = 'offline'; break; }
      let file = null, remote = { updated: 0, progress: {} };
      if (res.ok) { file = await res.json(); remote = JSON.parse(fromB64(file.content)); }
      else if (res.status !== 404) { sync.state = res.status === 401 ? 'bad-key' : 'no-access'; break; }
      const seen = store.get('sync-last', 0), editAt = store.get('edit-at', 0);
      const dirty = progContent() !== store.get('synced', '');
      if (remote.updated > seen && (!dirty || remote.updated > editAt)) {
        if (state.view === 'practice' || state.view === 'guitar') break;   // not in the middle of practising
        progress = remote.progress || {};
        store.set('progress', progress);
        lastProg = progContent();
        store.set('synced', lastProg); store.set('sync-last', remote.updated);
        sync.state = 'ok'; sync.at = Date.now();
        render();
        break;
      }
      if (!dirty && file) { sync.state = 'ok'; sync.at = Date.now(); break; }
      const updated = Date.now();
      const body = JSON.stringify({ updated, summary: summary(), progress }, null, 1) + '\n';
      const put = await gh('progress.json', key, { method: 'PUT', body: JSON.stringify({ message: 'Off Book progress', content: toB64(body), ...(file ? { sha: file.sha } : {}) }) }).catch(() => null);
      if (!put) { sync.state = 'offline'; break; }
      if (put.ok) { store.set('synced', progContent()); store.set('sync-last', updated); sync.state = 'ok'; sync.at = Date.now(); break; }
      if (put.status !== 409 && put.status !== 422) { sync.state = 'no-access'; break; }
    }
  } finally {
    sync.busy = false;
    drawSync();
  }
}
// What the Mac's morning note needs, worked out here so it doesn't have to know the songs.
function summary() {
  if (!lib) return {};
  const next = nextNewSections(1)[0];
  return {
    show: lib.show.title, deadline: lib.show.deadline,
    nextNew: next ? `${next.song.title}: ${next.sec.label}` : '',
    newPerDay: pace(),
    items: allItems().map((it) => it.id),
    names: Object.fromEntries(allItems().map((it) => [it.id, `${it.song.title}: ${it.label}`])),
  };
}
function drawSync() {
  const line = $('sync-line');
  if (!line) return;
  const when = sync.at ? ` Last saved ${new Date(sync.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : '';
  line.textContent = {
    'no-key': 'No access key on this device, so the songs can’t load from GitHub and your progress stays here. Add your key below or on the Apps screen.',
    'bad-key': 'GitHub didn’t accept the access key on this device (mistyped or expired).',
    'no-access': 'Your access key can’t reach the off-book-data repo yet. Give it access on GitHub.',
    offline: 'Offline. Your progress is saved here and goes to GitHub when you’re back online.',
    ok: `Your songs and progress are saved to GitHub (private), so they’re the same on your phone and iPad.${when}`,
  }[sync.state] || 'Checking…';
  $('key-form').hidden = Boolean(syncKey()) && sync.state !== 'bad-key';
}

/* ---------- David's own marks: key words + pictures per line (PRIVATE marks.json in off-book-data) ---------- */
// marks.json = { updated, songs: { songId: { "sectionId/lineIndex": { keys: [{ w: "key words", p: "🌽" }] } } } }
// keys: [] = no key words, so in the comic the line folds into the panel before it. w: "" = a picture for the whole line.
// up: true = the line keeps its own key words and picture but shares the comic panel before it (IOU: the first 3 lines of each verse).
// hide: true = left out of the memory views (comic, Story, story map, practice); the full words, chart and guitar mode keep it.
// A line's marked pictures become its picture everywhere (story map, Story, Picture help, guitar mode).
let marks = store.get('marks', { updated: 0, songs: {} });
let marksTimer = 0;
const lineKey = (sec, li) => `${sec.id}/${li}`;
function applyMarks() {
  for (const song of songs()) {
    const m = marks.songs[song.id] || {};
    song.sections.forEach((sec) => {
      if (!('pic0' in sec)) sec.pic0 = sec.pic || '';
      const sm = m[lineKey(sec, 'sec')];   // the section's own picture
      sec.pic = sm ? sm.p : sec.pic0;
    });
    song.sections.forEach((sec) => (sec.lines || []).forEach((l, li) => {
      if (!('pic0' in l)) l.pic0 = l.pic || '';
      const mk = m[lineKey(sec, li)];
      l.keys = mk ? mk.keys : null;
      l.up = Boolean(mk && mk.up);
      l.hide = Boolean(mk && mk.hide);
      // mk.pic = a picture for the other views on a line that folds away in the comic; mk.nopic = its picture was taken off
      l.nopic = Boolean(mk && mk.nopic);
      l.pic = l.nopic ? '' : (mk ? mk.keys.map((k) => k.p).filter(Boolean).join('') || mk.pic : '') || l.pic0;
    }));
  }
}
const pendingMarks = () => store.get('marks-pending', {});   // "songId|lineKey" -> entry, or null = back to the original
function takeMarks(remote) {
  const m = { updated: remote.updated || 0, songs: JSON.parse(JSON.stringify(remote.songs || {})) };
  for (const [k, v] of Object.entries(pendingMarks())) {
    const [sid, lk] = k.split('|');
    m.songs[sid] = m.songs[sid] || {};
    if (v === null) delete m.songs[sid][lk]; else m.songs[sid][lk] = v;
  }
  marks = m;
  store.set('marks', marks);
  applyMarks();
}
async function loadMarks() {
  const key = syncKey();
  try {
    if (key && navigator.onLine) {
      const res = await gh('marks.json', key);
      if (res.ok) takeMarks(JSON.parse(fromB64((await res.json()).content)));
    } else if (!key) {
      const res = await fetch('private/marks.json', { cache: 'no-store' });   // testing on the Mac
      if (res.ok) takeMarks(await res.json());
    }
  } catch (e) { /* offline: keep this device's copy */ }
  if (Object.keys(pendingMarks()).length) pushMarks();
}
function setMark(song, sec, li, entry) {
  const k = `${song.id}|${lineKey(sec, li)}`;
  const pend = pendingMarks(); pend[k] = entry; store.set('marks-pending', pend);
  takeMarks(marks);
  clearTimeout(marksTimer);
  marksTimer = setTimeout(pushMarks, 800);
}
// Saves this device's changes on top of GitHub's copy, so edits from the phone and the iPad both survive.
async function pushMarks() {
  const key = syncKey();
  const sent = pendingMarks();
  if (!key || !navigator.onLine || !Object.keys(sent).length) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await gh('marks.json', key).catch(() => null);
    if (!res) return;
    let file = null, remote = { songs: {} };
    if (res.ok) { file = await res.json(); remote = JSON.parse(fromB64(file.content)); } else if (res.status !== 404) return;
    takeMarks(remote);
    const body = JSON.stringify({ updated: Date.now(), songs: marks.songs }, null, 1) + '\n';
    const put = await gh('marks.json', key, { method: 'PUT', body: JSON.stringify({ message: 'Off Book: key words and pictures', content: toB64(body), ...(file ? { sha: file.sha } : {}) }) }).catch(() => null);
    if (put && put.ok) {
      const now = pendingMarks();
      for (const k of Object.keys(sent)) if (JSON.stringify(now[k]) === JSON.stringify(sent[k])) delete now[k];
      store.set('marks-pending', now);
      return;
    }
    if (!put || (put.status !== 409 && put.status !== 422)) return;
  }
}

/* ---------- what there is to learn ---------- */
// For every sung section: "words" (sing the whole section) and "start" (how does it start?).
// For every different chord progression in a song: "chords".
const songs = () => (lib ? lib.songs : []);
// Songs come in sets (One Man, Two Guvnors; Elder Care…). The set with a deadline drives the pace and comes first.
const sets = () => (lib && lib.sets) || (lib ? [{ id: 'show', ...lib.show }] : []);
const setOf = (song) => { const all = sets(); return all.find((x) => x.id === song.set) || all[0]; };
const deadlineSet = () => sets().find((x) => x.deadline) || null;
function queueSongs() {
  const all = songs(), d = deadlineSet();
  return d ? all.filter((s) => setOf(s) === d).concat(all.filter((s) => setOf(s) !== d)) : all;
}
const sung = (sec) => Boolean(sec.lines && sec.lines.length);
function progKey(sec) { return sec.chords.map((c) => c.c).join(' '); }
const itemCache = new Map();
function itemsFor(song) {
  if (itemCache.has(song)) return itemCache.get(song);
  const out = [], chordSeen = new Map();
  song.sections.forEach((sec, i) => {
    if (!sung(sec)) return;
    out.push({ id: `w|${song.id}|${sec.id}`, type: 'words', song, sec, i, label: sec.label });
    out.push({ id: `s|${song.id}|${sec.id}`, type: 'start', song, sec, i, label: `${sec.label} start` });
    if (sec.chords && sec.chords.length > 1) {
      const k = progKey(sec);
      if (!chordSeen.has(k)) {
        const it = { id: `c|${song.id}|${sec.id}`, type: 'chords', song, sec, i, label: `${sec.label} chords`, same: [] };
        chordSeen.set(k, it); out.push(it);
      } else chordSeen.get(k).same.push(sec.label);
    }
  });
  itemCache.set(song, out);
  return out;
}
const allItems = () => songs().flatMap(itemsFor);
const itemById = (id) => allItems().find((it) => it.id === id);
const st = (it) => progress[it.id];
const isSeen = (it) => Boolean(progress[it.id]);
const isDue = (it, d = today()) => isSeen(it) && progress[it.id].due <= d;

function nextNewSections(n) {
  const out = [];
  for (const song of queueSongs()) for (const it of itemsFor(song)) {
    if (it.type === 'words' && !isSeen(it)) { out.push({ song, sec: it.sec }); if (out.length >= n) return out; }
  }
  return out;
}
function unseenCount() {
  const d = deadlineSet();
  return songs().filter((s) => !d || setOf(s) === d).flatMap(itemsFor).filter((it) => it.type === 'words' && !isSeen(it)).length;
}
// New sections a day so everything is learned a week before the deadline.
function pace() {
  const d = deadlineSet() || (lib && lib.show);
  if (!d || !d.deadline) return 1;
  const days = Math.max(1, daysBetween(today(), d.deadline) - 7);
  return Math.max(1, Math.ceil(unseenCount() / days));
}
const started = (song) => itemsFor(song).some(isSeen);
function mastery(song, type) {
  const its = itemsFor(song).filter((it) => it.type === type);
  if (!its.length) return 0;
  return its.reduce((a, it) => a + Math.min(1, (st(it) ? st(it).box : 0) / 5), 0) / its.length;
}

/* ---------- spacing ---------- */
const INTERVALS = [0, 1, 2, 4, 7, 12, 20];   // days until it comes back, by box
function grade(it, g) {
  const t = today();
  const s = progress[it.id] || { box: 0, seen: t, n: 0 };
  if (g === 'got') s.box = Math.min(6, s.box + 1);
  else if (g === 'shaky') s.box = Math.max(1, Math.min(s.box, 2));
  else s.box = 0;
  s.due = g === 'missed' ? t : addDays(t, g === 'shaky' ? 1 : INTERVALS[s.box]);
  s.last = t; s.n = (s.n || 0) + 1;
  progress[it.id] = s;
  changed();
}

/* ---------- building a practice session ---------- */
const MODES = {
  quick: { name: 'Quick', reviews: 8, newOnes: 0, sub: '~5 min · shaky ones first' },
  normal: { name: 'Normal', reviews: 18, newOnes: -1, sub: '~12 min · review + something new' },
  long: { name: 'Long', reviews: 36, newOnes: -2, sub: '~25 min · more review + more new' },
};
function buildSession(mode, onlySong) {
  const m = MODES[mode];
  let due = allItems().filter((it) => isDue(it) && (!onlySong || it.song === onlySong));
  due.sort((a, b) => (st(a).box - st(b).box) || (st(a).due < st(b).due ? -1 : 1));
  if (mode === 'quick') due = due.filter((it) => st(it).box <= 2).concat(due.filter((it) => st(it).box > 2));
  const cards = due.slice(0, m.reviews).map((it) => ({ it }));
  let newN = m.newOnes < 0 ? pace() + (-m.newOnes - 1) : 0;
  if (mode !== 'quick' && newN === 0) newN = 1;
  if (newN) {
    const fresh = onlySong ? itemsFor(onlySong).filter((it) => it.type === 'words' && !isSeen(it)).slice(0, newN).map((it) => ({ song: onlySong, sec: it.sec })) : nextNewSections(newN);
    for (const { song, sec } of fresh) {
      for (const it of itemsFor(song).filter((x) => x.sec === sec && !isSeen(x))) cards.push({ it, learn: true });
    }
  }
  return cards;
}
function describe(cards) {
  const rows = [];
  const learn = cards.filter((c) => c.learn && c.it.type === 'words');
  for (const c of learn) rows.push({ dot: '', text: `${c.it.song.title}: learn ${c.it.sec.label}`, tag: 'new', mins: 4 });
  const rev = cards.filter((c) => !c.learn);
  const shaky = rev.filter((c) => st(c.it).box <= 1 && c.it.type !== 'chords');
  const solid = rev.filter((c) => st(c.it).box > 1 && c.it.type !== 'chords');
  const chords = rev.filter((c) => c.it.type === 'chords');
  const names = (list) => [...new Set(list.map((c) => c.it.song.title))].slice(0, 3).join(', ');
  if (shaky.length) rows.push({ dot: 'red', text: `${shaky.length} shaky: ${names(shaky)}`, mins: Math.ceil(shaky.length * 0.5) });
  if (solid.length) rows.push({ dot: 'grey', text: `${solid.length} to keep fresh: ${names(solid)}`, mins: Math.ceil(solid.length * 0.4) });
  if (chords.length) rows.push({ dot: 'teal', text: `Chord check: ${chords.map((c) => `${c.it.song.title} ${c.it.sec.label.toLowerCase()}`).slice(0, 2).join(', ')}${chords.length > 2 ? ` +${chords.length - 2}` : ''}`, mins: chords.length });
  return rows;
}

/* ---------- fading the words ---------- */
const LEVELS = ['Full', 'Gaps', 'A b c', '1st word', 'Picture'];
function fadeLine(line, level) {
  const words = line.split(' ');
  if (level === 1) return words.map((w, i) => (i % 3 === 1 ? w.replace(/[A-Za-z0-9'’]/g, '_') : w)).join(' ');
  if (level === 2) return words.map((w) => { const m = w.match(/[.,!?;:]+$/); return w.replace(/^["'“‘(]+/, '').charAt(0) + (m ? m[0] : ''); }).join(' ');
  if (level === 3) return `${words[0]} …`;
  return line;
}
function defaultLevel(card) {
  const box = st(card.it) ? st(card.it).box : 0;
  if (card.it.type === 'start') return box >= 3 ? 4 : box >= 2 ? 3 : 2;
  if (card.learn || !st(card.it)) return 0;
  return Math.min(4, Math.max(1, box));
}

/* ---------- app state + views ---------- */
const state = { view: 'today', mode: store.get('mode', 'normal'), songId: null, secIdx: 0, session: null, gm: null, openSets: new Set(), songQuery: {} };
// only = pictures and nothing else (chords if they're on); lines = every line written out, which takes the place of starts and key words
const mapShow = { pics: true, starts: true, chords: false, lines: false, only: false, ...store.get('map-show', {}) };
const app = $('app');
function songById(id) { return songs().find((s) => s.id === id); }

function render() {
  if (!lib) return renderWelcome();
  app.classList.toggle('wide', state.view === 'song' || state.view === 'chart' || state.view === 'comic');
  if (state.view === 'song') return renderSong();
  if (state.view === 'story') return renderStory();
  if (state.view === 'comic') return renderComic();
  if (state.view === 'chart') return renderChart();
  if (state.view === 'accent') return renderAccent();
  if (state.view === 'section') return renderSection();
  if (state.view === 'practice') return renderPractice();
  if (state.view === 'guitar') return renderGuitar();
  return renderToday();
}
function go(view, extra = {}) {
  if (state.view === 'comic') state.comicY = window.scrollY;
  if (view !== state.view) state.picEdit = false;
  Object.assign(state, { view }, extra);
  if (view !== 'guitar') releaseWake();
  render();
  window.scrollTo(0, 0);
}

// The chart, a section, guitar mode and practice go back to the page they were opened from: the song page or the comic.
function goHome(extra) {
  const comic = state.home === 'comic', y = state.comicY || 0;
  go(comic ? 'comic' : 'song', extra);
  if (comic) window.scrollTo(0, y);
}

const ICON = {
  gear: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6a.5.5 0 0 0 .1-.6l-2-3.5a.5.5 0 0 0-.6-.2l-2.5 1a7.4 7.4 0 0 0-1.7-1l-.4-2.6a.5.5 0 0 0-.5-.5h-4a.5.5 0 0 0-.5.4l-.4 2.7a7.6 7.6 0 0 0-1.7 1l-2.5-1a.5.5 0 0 0-.6.2l-2 3.5a.5.5 0 0 0 .1.6L4.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6a.5.5 0 0 0-.1.6l2 3.5c.1.2.4.3.6.2l2.5-1c.5.4 1.1.7 1.7 1l.4 2.6c0 .3.2.5.5.5h4c.3 0 .5-.2.5-.4l.4-2.7c.6-.3 1.2-.6 1.7-1l2.5 1c.2.1.5 0 .6-.2l2-3.5a.5.5 0 0 0-.1-.6zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  guitar: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4l6 6"/><path d="M17 7l-9.5 9.5a3 3 0 1 1-2-2L15 5"/><circle cx="7" cy="17" r="1"/></svg>',
  next: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
  prev: '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  book: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/><path d="M8 7h7"/></svg>',
  sheet: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h8"/></svg>',
  comic: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="18" height="7" rx="1"/></svg>',
  speak: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8 8 0 0 1-8 8H4l2.2-3.1A8 8 0 1 1 21 11.5z"/><path d="M9 10h8M9 14h5"/></svg>',
  music: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
};

/* ----- welcome (no songs yet) ----- */
function renderWelcome() {
  app.innerHTML = `<div class="welcome">
    <div class="brand">Off Book</div>
    <p class="cap">Your songs are kept private on GitHub. Off Book needs your access key once to load them on this device.</p>
    <button type="button" class="btn primary big" id="w-settings">Add your access key</button>
    <p class="cap" id="w-state"></p></div>`;
  $('w-settings').onclick = openSettings;
  $('w-state').textContent = sync.state === 'offline' ? 'You look offline. Connect once to load your songs.' : '';
}

/* ----- Today ----- */
function renderToday() {
  state.home = 'song';
  const show = deadlineSet() || lib.show, left = daysBetween(today(), show.deadline);
  const cards = buildSession(state.mode);
  state.preview = cards;
  const rows = describe(cards);
  const mins = rows.reduce((a, r) => a + r.mins, 0);
  app.innerHTML = `
    <header class="top">
      <div>
        <h1 class="brand">Off Book</h1>
        <div class="show-name">${esc(show.title)}</div>
      </div>
      <div class="row-actions">
        <div class="count"><div class="count-big">${Math.max(0, left)}</div><div class="count-small">days until ${esc(show.deadlineLabel || 'the deadline')} · ${esc(niceDate(show.deadline))}</div></div>
        <button type="button" class="btn icon" id="open-settings" aria-label="Settings" title="Settings">${ICON.gear}</button>
      </div>
    </header>
    <section class="card" aria-labelledby="today-title">
      <div class="card-head"><h2 class="card-title" id="today-title">Today's practice</h2><span class="cap">How much time have you got?</span></div>
      <div class="modes" role="group" aria-label="Session length">
        ${Object.entries(MODES).map(([k, m]) => `<button type="button" class="mode${state.mode === k ? ' on' : ''}" data-mode="${k}" aria-pressed="${state.mode === k}"><b>${m.name}</b><span>${m.sub}</span></button>`).join('')}
      </div>
      <div class="plan">
        <div class="kicker">In this session${mins ? ` · about ${mins} min` : ''}</div>
        ${rows.length ? rows.map((r) => `<div class="plan-item"><span class="dot ${r.dot}"></span><span class="grow">${esc(r.text)}${r.tag ? ` <span class="cap">· ${r.tag}</span>` : ''}</span><span class="mins">${r.mins} min</span></div>`).join('')
          : `<p class="empty">${state.mode === 'quick' ? 'Nothing due right now. Pick Normal to learn something new.' : 'All caught up, and every song is started. Pick a song below to run it.'}</p>`}
      </div>
      <div class="go-row">
        <button type="button" class="btn primary big" id="start" ${cards.length ? '' : 'disabled'}>Start</button>
        <button type="button" class="btn big" id="gm-pick">${ICON.guitar} Guitar mode</button>
      </div>
    </section>
    <section class="songs" aria-labelledby="songs-title">
      <div class="songs-head"><h2 class="card-title" id="songs-title">Your songs</h2>
        <div class="legend" aria-hidden="true"><span>Starts</span><span>Words</span><span>Chords</span></div></div>
      ${sets().map((set) => {
        const all = songs().filter((s) => setOf(s) === set);
        // A big set (Elder Care) shows the songs you've started; the rest open with "All N songs", with a search box.
        const big = !set.deadline && all.length > 8, open = big && state.openSets.has(set.id);
        const q = (state.songQuery[set.id] || '').trim().toLowerCase();
        const list = !big ? all : open ? all.filter((s) => !q || `${s.title} ${s.artist || ''}`.toLowerCase().includes(q)) : all.filter(started);
        const head = sets().length > 1 ? `<div class="set-head">${esc(set.title)}${big ? ` <span class="set-count">${all.length} songs</span>` : ''}</div>` : '';
        const tools = big ? `<div class="set-tools">${open ? `<input type="search" class="set-search" data-search="${esc(set.id)}" placeholder="Find a song" value="${esc(state.songQuery[set.id] || '')}" aria-label="Find a song in ${esc(set.title)}">` : ''}
          <button type="button" class="btn small" data-set-toggle="${esc(set.id)}">${open ? 'Show just the ones I’ve started' : `All ${all.length} songs`}</button></div>` : '';
        const empty = big && !list.length ? `<p class="empty">${open ? 'No song matches that.' : 'None started yet. Tap “All songs” to pick one.'}</p>` : '';
        return all.length ? `${head}${tools}${empty}${list.map((s) => `<button type="button" class="songrow" data-song="${esc(s.id)}">
        <span class="num">${esc(s.num || songPic(s))}</span>
        <span class="t"><b>${esc(s.title)}</b><span>${esc(s.artist ? `${s.artist} · ${s.role}` : s.role)}</span></span>
        <span class="bars" aria-label="Starts ${pct(mastery(s, 'start'))}, words ${pct(mastery(s, 'words'))}, chords ${pct(mastery(s, 'chords'))}">
          <span class="bar"><i style="width:${pct(mastery(s, 'start'))}"></i></span>
          <span class="bar"><i style="width:${pct(mastery(s, 'words'))}"></i></span>
          <span class="bar teal"><i style="width:${pct(mastery(s, 'chords'))}"></i></span>
        </span></button>`).join('')}` : '';
      }).join('')}
    </section>`;
  app.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { state.mode = b.dataset.mode; store.set('mode', state.mode); renderToday(); }; });
  app.querySelectorAll('[data-song]').forEach((b) => { b.onclick = () => go('song', { songId: b.dataset.song }); });
  app.querySelectorAll('[data-set-toggle]').forEach((b) => { b.onclick = () => {
    const id = b.dataset.setToggle;
    if (state.openSets.has(id)) state.openSets.delete(id); else state.openSets.add(id);
    renderToday();
  }; });
  app.querySelectorAll('[data-search]').forEach((inp) => { inp.oninput = () => {
    state.songQuery[inp.dataset.search] = inp.value;
    const pos = inp.selectionStart;
    renderToday();
    const again = app.querySelector(`[data-search="${inp.dataset.search}"]`);
    if (again) { again.focus(); again.setSelectionRange(pos, pos); }
  }; });
  $('open-settings').onclick = openSettings;
  $('start').onclick = () => startSession(state.preview, 'Today');
  $('gm-pick').onclick = () => {
    // Guitar mode for the song being learned now (the next new section's song), else the first song.
    const next = nextNewSections(1)[0];
    startGuitar(next ? next.song : songs()[0]);
  };
}
const pct = (x) => `${Math.round(x * 100)}%`;
const songPic = (song) => (song.sections.find((x) => x.pic) || {}).pic || '♪';
const linePics = (sec) => (sec.lines || []).filter((l) => !l.others && !l.hide).map((l) => l.pic).filter(Boolean);
const hasStory = (song) => song.sections.some((x) => x.story || linePics(x).length);
const altKind = (sec) => (sec.kind === 'chorus' || sec.kind === 'bridge' ? 'chorus' : '');

/* ----- Story map ----- */
function mapRows(song) {
  const rows = [];
  let cur = [], seenVerse = false;
  for (const sec of song.sections) {
    if (sec.kind === 'verse' && seenVerse && cur.length) { rows.push(cur); cur = []; }
    if (sec.kind === 'verse') seenVerse = true;
    cur.push(sec);
  }
  if (cur.length) rows.push(cur);
  return rows;
}
// The first few words of a section: enough to tell it apart from the song's other sections
// (four verses that all start "Hey Jude, don't…" show "…don't make it bad", "…don't be afraid").
function startWords(sec, song) {
  const firstLine = (x) => ((x.lines || []).find((l) => !l.others) || { t: '' }).t.split(' ');
  const w = firstLine(sec);
  const others = song ? song.sections.filter((x) => x !== sec && sung(x)).map(firstLine) : [];
  const plain = (ws, k) => ws.slice(0, k).join(' ').toLowerCase().replace(/[,.!?;:"“”]/g, '');
  let n = Math.min(3, w.length);
  // lines word-for-word the same as this one can't be told apart, so they don't count
  const rivals = others.filter((o) => plain(o, 99) !== plain(w, 99));
  while (n < Math.min(7, w.length) && rivals.some((o) => o.length >= n && plain(o, n) === plain(w, n))) n++;
  return `“${w.slice(0, n).join(' ')}${w.length > n ? '…' : ''}”`;
}
// The same buttons on the song page and in the comic: Chart, Listen, Accent guide, Guitar mode, Quiz, Learn the next section.
const freshIn = (song) => itemsFor(song).find((it) => it.type === 'words' && !isSeen(it));
function songLinks(song) {
  return `${song.chart ? `<button type="button" class="chip" id="chart">${ICON.sheet} Chart</button>` : ''}
      <a class="chip" href="https://music.apple.com/us/search?term=${encodeURIComponent(song.listen || `${setOf(song).title} ${song.title}`)}" target="_blank" rel="noopener">${ICON.music} Listen</a>
      ${hasAccent(song) ? `<button type="button" class="chip" id="accent">${ICON.speak} Accent guide</button>` : ''}`;
}
function songButtons(song) {
  const fresh = freshIn(song);
  return `<button type="button" class="btn" id="song-gm">${ICON.guitar} Guitar mode</button>
        <button type="button" class="btn${fresh ? '' : ' primary'}" id="quiz">Quiz me on this song</button>
        ${fresh ? `<button type="button" class="btn primary" id="learn">Learn ${esc(fresh.sec.label)}</button>` : ''}`;
}
function wireSongButtons(song) {
  const fresh = freshIn(song);
  $('song-gm').onclick = () => startGuitar(song);
  $('quiz').onclick = () => startSession(itemsFor(song).filter((it) => it.type === 'start').map((it) => ({ it })), song.title);
  if ($('learn')) $('learn').onclick = () => startSession(itemsFor(song).filter((it) => it.sec === fresh.sec && !isSeen(it)).map((it) => ({ it, learn: true })), `${song.title}: ${fresh.sec.label}`);
  if ($('chart')) $('chart').onclick = () => go('chart');
  if ($('accent')) $('accent').onclick = () => go('accent');
}
function renderSong() {
  const song = songById(state.songId);
  if (!song) return go('today');
  const rows = mapRows(song);
  const hidden = state.hideMap;
  state.home = 'song';
  const edit = Boolean(state.picEdit);
  const { only, lines } = mapShow, showPics = mapShow.pics || only || edit;
  const secCard = (sec) => {
    const idx = song.sections.indexOf(sec);
    const chs = mapShow.chords && (sec.chords || []).length ? `<span class="chs">${esc(sec.chords.map((c) => c.c).join(' '))}</span>` : '';
    if (!sung(sec)) {
      const mine = sec.mine || /^you/i.test(sec.note || '') ? ' mine' : '';
      return only ? `<div class="pill${mine}" role="img" aria-label="${esc(sec.label)}"><b class="pic">♪</b>${chs}</div>`
        : `<div class="pill${mine}"><b>${esc(sec.label)}</b><span>${esc(sec.note || '')}</span>${chs}</div>`;
    }
    const pics = linePics(sec);
    const strip = pics.length ? pics.join(' ') : sec.pic || '';
    if (edit) {
      const ls = sec.lines.map((l, li) => ({ l, li, si: idx })).filter((x) => !x.l.others && !x.l.hide);
      return `<div class="sec editing ${altKind(sec)}"><span class="lab"><span>${esc(sec.label)}</span>${pics.length ? '' : secPicButton(sec, idx)}</span>
        ${lines ? `<span class="m-lines">${ls.map((x) => `<span class="m-line ed-tap" ${editAttrs(x.si, x.li)}><span class="m-pic">${esc(x.l.pic || '＋')}</span><span>${fullLine(song, x, mapShow.chords)}</span></span>`).join('')}</span>`
          : `<span class="ed-strip">${ls.map((x) => picButton(x.l, x.si, x.li)).join('')}</span>`}</div>`;
    }
    if (only) return `<button type="button" class="sec ${altKind(sec)}" data-sec="${idx}" aria-label="${esc(sec.label)}"><span class="strip">${esc(strip || '♪')}</span>${chs}</button>`;
    const rows = lines ? sec.lines.map((l, li) => ({ l, li, si: idx })).filter((x) => !x.l.others && !x.l.hide) : [];
    return `<button type="button" class="sec ${altKind(sec)}" data-sec="${idx}">
      <span class="lab"><span>${esc(sec.label)}</span>${showPics && sec.pic && !pics.length ? `<span class="pic">${esc(sec.pic)}</span>` : ''}</span>
      ${lines ? `<span class="m-lines">${rows.map((x) => `<span class="m-line">${showPics && pics.length ? `<span class="m-pic">${esc(x.l.pic || '')}</span>` : ''}<span>${fullLine(song, x, mapShow.chords)}</span></span>`).join('')}</span>` : `
      ${showPics && pics.length ? `<span class="strip">${esc(strip)}</span>` : ''}
      ${mapShow.starts ? `<span class="start">${esc(startWords(sec, song))}</span>` : ''}
      <span class="keys">${esc(sec.keys || '')}</span>
      ${chs}`}
    </button>`;
  };
  const show = (key, label, ok = true) => `<button type="button" class="chip${mapShow[key] && ok ? ' on' : ''}" data-show="${key}" aria-pressed="${Boolean(mapShow[key] && ok)}"${ok ? '' : ' disabled'}>${label}</button>`;
  app.innerHTML = `
    <div class="song-head">
      <button type="button" class="btn icon" id="back" aria-label="Back to Today" title="Back">${ICON.back}</button>
      <div class="grow"><h1 class="song-title">${esc(song.title)}</h1>
        <p class="facts">${song.artist ? `${esc(song.artist)} · ` : ''}Key of ${esc(song.key)} · ${song.tempo ? `${esc(song.tempo)} · ` : ''}you: ${esc(song.role.charAt(0).toLowerCase() + song.role.slice(1))}</p></div>
      ${editButton()}
    </div>
    <div class="chips" role="group" aria-label="Show on the map">
      ${show('pics', 'Pictures', !only)}${show('starts', 'Starts', !only && !lines)}${show('chords', 'Chords')}${show('lines', 'Whole lines')}${show('only', 'Pictures only')}${accentChip(song, lines && !only)}
    </div>
    <div class="chips" role="group" aria-label="Open">
      ${hasStory(song) ? `<button type="button" class="chip" id="story">${ICON.book} Story</button>` : ''}
      <button type="button" class="chip" id="comic">${ICON.comic} Comic</button>
      ${songLinks(song)}
    </div>
    ${edit ? `<p class="cap">${lines ? 'Tap a line to change its picture.' : 'Tap a picture to change it.'}</p>` : ''}
    <div class="map${hidden ? ' hidden' : ''}${only ? ' only' : ''}${lines ? ' lines' : ''}">
      ${rows.map((row) => `<div class="map-row">${row.map((sec, i) => `${i ? `<span class="arrow">${ICON.arrow}</span>` : ''}${secCard(sec)}`).join('')}</div>`).join('')}
    </div>
    <div class="hide-tip">
      <span class="cap">Look at the page for a minute, then test yourself: what comes next, and how does it start?</span>
      <div class="btns">
        <button type="button" class="btn" id="hide">${hidden ? 'Show the words' : 'Hide the words'}</button>
        ${songButtons(song)}
      </div>
    </div>`;
  $('back').onclick = () => go('today');
  app.querySelectorAll('[data-show]').forEach((b) => { b.onclick = () => { const k = b.dataset.show; mapShow[k] = !mapShow[k];
    if (mapShow[k] && k === 'lines') mapShow.only = false;
    if (mapShow[k] && k === 'only') mapShow.lines = false;
    store.set('map-show', mapShow); renderSong(); }; });
  app.querySelectorAll('[data-sec]').forEach((b) => { b.onclick = () => go('section', { secIdx: Number(b.dataset.sec), level: 0 }); });
  wireAccent(renderSong);
  wireEdit(song);
  $('hide').onclick = () => { state.hideMap = !state.hideMap; renderSong(); };
  wireSongButtons(song);
  if ($('story')) $('story').onclick = () => go('story', { storyOpen: new Set() });
  $('comic').onclick = () => go('comic', { comicEdit: false });
}

/* ----- The story: each part told in a sentence, then one picture per line ----- */
function renderStory() {
  const song = songById(state.songId);
  if (!song) return go('today');
  const open = state.storyOpen || (state.storyOpen = new Set());
  const firsts = store.get('story-firsts', true), edit = Boolean(state.picEdit);
  const all = [];
  song.sections.forEach((sec, si) => { if (sung(sec)) sec.lines.forEach((l, li) => { if (!l.others && !l.hide) all.push(`${si}-${li}`); }); });
  const allOpen = all.length && all.every((k) => open.has(k));
  app.innerHTML = `
    <div class="song-head">
      <button type="button" class="btn icon" id="back" aria-label="Back to the story map" title="Back">${ICON.back}</button>
      <div class="grow"><div class="kicker">${esc(song.title)}</div><h1 class="song-title">The story</h1></div>
      ${editButton()}
    </div>
    <p class="cap">${edit ? 'Tap a line to change its picture.' : "Read each part's little story and picture it. Then sing it looking only at the pictures. Tap a picture to see its line."}</p>
    <div class="chips">
      <button type="button" class="chip${firsts ? ' on' : ''}" id="st-firsts" aria-pressed="${firsts}">First words</button>
      <button type="button" class="chip" id="st-all">${allOpen ? 'Hide all the lines' : 'Show all the lines'}</button>${accentChip(song)}
    </div>
    <div class="story-list">
      ${song.sections.map((sec, si) => (!sung(sec)
        ? `<div class="story-gap"><b>${esc(sec.label)}</b>${sec.note ? ` · ${esc(sec.note)}` : ''}</div>`
        : `<section class="story-sec ${altKind(sec)}">
            <div class="story-head"><span class="lab">${esc(sec.label)}</span>${sec.keys ? `<span class="cap">${esc(sec.keys)}</span>` : ''}</div>
            ${sec.story ? `<p class="story-text">${esc(sec.story)}</p>` : ''}
            <div class="slines">${sec.lines.map((l, li) => {
              if (l.others || l.hide) return '';
              const k = `${si}-${li}`, w = l.t.split(' ');
              return `<button type="button" class="sline${open.has(k) ? ' open' : ''}${edit ? ' ed-tap' : ''}" ${edit ? `data-edit="${si}/${li}"` : `data-k="${k}" aria-expanded="${open.has(k)}"`}>
                <span class="sp">${esc(l.pic || (l.nopic ? '' : sec.pic) || (edit ? '＋' : '•'))}</span>
                <span class="st">${open.has(k) && accentOn(song) ? saidLine(song, l.t) : firsts || open.has(k) ? `<b>${esc(w[0])}</b>` : ''}${open.has(k) ? (accentOn(song) ? '' : ` ${esc(w.slice(1).join(' '))}`) : (firsts ? ' <span class="dots">…</span>' : '<span class="dots">tap to see the line</span>')}</span>
              </button>`;
            }).join('')}</div>
          </section>`)).join('')}
    </div>
    <div class="go-row">
      <button type="button" class="btn big" id="st-gm">${ICON.guitar} Guitar mode</button>
      <button type="button" class="btn primary big" id="st-quiz">Quiz me on how each part starts</button>
    </div>`;
  $('back').onclick = () => go('song');
  $('st-firsts').onclick = () => { store.set('story-firsts', !firsts); renderStory(); };
  $('st-all').onclick = () => { if (allOpen) open.clear(); else all.forEach((k) => open.add(k)); renderStory(); };
  app.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { const k = b.dataset.k; if (open.has(k)) open.delete(k); else open.add(k); renderStory(); }; });
  wireAccent(renderStory);
  wireEdit(song);
  $('st-gm').onclick = () => startGuitar(song);
  $('st-quiz').onclick = () => startSession(itemsFor(song).filter((it) => it.type === 'start').map((it) => ({ it })), song.title);
}

/* ----- Comic: a small panel for each line with key words; lines without fold into the panel before ----- */
const COMIC_SKY = ['#BFE3F7', '#D9C8F2', '#CDEFD9', '#FFD9A8', '#9CC3E6', '#C9D3DC', '#F6C9B8'];
const graphemes = (s) => (window.Intl && Intl.Segmenter ? [...new Intl.Segmenter().segment(s || '')].map((x) => x.segment) : Array.from(s || '')).filter((g) => g.trim());
const firstWord = (l) => (l.t.trim().split(/\s+/)[0] || '').replace(/[^\w']+$/, '');
const lineKeys = (l) => (l.keys ? l.keys : l.pic ? [{ w: '', p: l.pic }] : []);
function comicLines(song) {
  const out = [];
  song.sections.forEach((sec, si) => (sec.lines || []).forEach((l, li) => { if (!l.others) out.push({ sec, si, li, l, n: out.length + 1 }); }));
  return out;
}
// The entire line, with its key words marked in red (ones that can't be found in the line go underneath), its chords over
// the words, and optionally faded (level 1 = gaps, 2 = first letters).
function fullLine(song, x, chords, level = 0) {
  const l = x.l, words = l.t.split(/\s+/).filter(Boolean), on = new Set(), lost = [];
  for (const k of lineKeys(l)) {
    if (!k.w) continue;
    const run = findRun(words, k.w);
    if (run) { for (let i = run[0]; i <= run[1]; i++) on.add(i); } else lost.push(k.w);
  }
  const shown = level ? fadeLine(words.join(' '), level).split(' ') : words;
  const say = level ? [] : sayLine(song, words), said = say.some(Boolean);
  const red = (i) => (on.has(i) ? `<b class="c-key${say[i] ? ' ac' : ''}">${esc(shown[i])}</b>` : say[i] ? `<b class="ac">${esc(shown[i])}</b>` : esc(shown[i]));
  const under = (i) => (say[i] ? `<span class="say">${esc(say[i].say)}</span>` : '');
  let html = '';
  if (chords) {
    const at = {};
    lineChords(song, x.si, x.li).forEach((c) => { const i = c.carry ? 0 : Math.min(c.i, words.length); (at[i] = at[i] || []).push(c.carry ? `(${c.c})` : c.c); });
    html = words.concat(at[words.length] ? [''] : []).map((w, i) => `<span class="cw"><span class="cc">${esc((at[i] || []).join(' '))}</span><span>${i < words.length ? red(i) : '&nbsp;'}</span>${said ? under(i) || '<span class="say">&nbsp;</span>' : ''}</span>`).join(' ');
  } else if (said) html = words.map((w, i) => `<span class="cw"><span>${red(i)}</span>${under(i)}</span>`).join(' ');
  else html = words.map((w, i) => red(i)).join(' ');
  return `<span class="c-line${chords ? ' chorded' : said ? ' chorded accented' : ''}${level === 2 ? ' letters' : ''}">${html}</span>${level ? '' : lost.map((w) => `<span class="c-cap">${esc(w)}</span>`).join('')}`;
}
// A panel's chords in a row (several lines: the chord carried over from the line before isn't repeated).
function panelChords(song, group) {
  const out = [];
  group.forEach((x) => lineChords(song, x.si, x.li).forEach((c) => { if (!c.carry || !out.length || out[out.length - 1].c !== c.c) out.push(c); }));
  return out.map((c) => (c.carry ? `<i>(${esc(c.c)})</i>` : `<b>${esc(c.c)}</b>`)).join('');
}
// Tap a panel: its whole line (or lines) pops up over it, one panel at a time, without moving anything else.
function closePeek() {
  document.querySelectorAll('.c-pop').forEach((p) => { p.parentElement.setAttribute('aria-expanded', 'false'); p.remove(); });
}
function peekPanel(panel, song, group, chords) {
  const was = panel.querySelector('.c-pop');
  closePeek();
  if (was) return;
  const pop = document.createElement('span');
  pop.className = 'c-pop';
  pop.innerHTML = group.map((x) => fullLine(song, x, chords)).join('');
  const pics = panel.querySelector('.c-pics');
  pop.style.top = `${pics.offsetTop + pics.offsetHeight}px`;
  panel.appendChild(pop);
  panel.setAttribute('aria-expanded', 'true');
  const over = pop.getBoundingClientRect().right - panel.closest('.comic').getBoundingClientRect().right + 4;
  if (over > 0) pop.style.left = `${pop.offsetLeft - over}px`;
}
document.addEventListener('click', (e) => { if (!e.target.closest('.c-panel')) closePeek(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePeek(); });
// How the words show, most help first. Full lines, gaps and first letters write every line out in the panels.
const COMIC_WORDS = [['full', 'Full lines'], ['gaps', 'Gaps'], ['letters', 'A b c'], ['all', 'Key words'], ['keys', 'Hide key words'], ['none', 'No words']];
const COMIC_LEVEL = { full: 0, gaps: 1, letters: 2 };
const COMIC_DEFAULTS = { words: 'all', group: 'line', pics: true, firsts: true, chords: false, story: false };
function renderComic() {
  const song = songById(state.songId);
  if (!song) return go('today');
  state.home = 'comic';
  const saved = { ...COMIC_DEFAULTS, ...store.get('comic', {}) };
  const edit = Boolean(state.comicEdit);
  const cs = edit ? COMIC_DEFAULTS : saved;   // while editing, every panel shows its pictures and key words
  const none = cs.words === 'none', bySec = cs.group === 'section', lines = cs.words in COMIC_LEVEL;
  const firsts = cs.firsts && !none && !lines;
  const hasChords = song.sections.some((x) => (x.chords || []).length), hasStories = song.sections.some((x) => sung(x) && x.story);
  const all = comicLines(song);
  const peeks = [];
  let body = '';
  song.sections.forEach((sec, si) => {
    const ls = all.filter((x) => x.si === si && (edit || !x.l.hide));
    if (!ls.length) {
      if (!none || cs.chords) body += `<div class="c-row"><div class="c-gap">${esc(sec.label)}${sec.note ? ` · ${esc(sec.note)}` : ''}${cs.chords && (sec.chords || []).length ? `<span class="c-chs">${sec.chords.map((c) => `<b>${esc(c.c)}</b>`).join('')}</span>` : ''}</div></div>`;
      return;
    }
    let groups = [];
    if (bySec) groups = [ls];
    else ls.forEach((x) => { if (edit || (lineKeys(x.l).length && !x.l.up) || !groups.length) groups.push([x]); else groups[groups.length - 1].push(x); });
    const tag = none ? '<div class="c-tag blank"></div>' : edit ? `<div class="c-tag">${esc(sec.label)}</div>`
      : `<button type="button" class="c-tag" data-sec="${si}" title="Open ${esc(sec.label)}">${esc(sec.label)}</button>`;
    body += `<div class="c-row${cs.story && sec.story ? ' told' : ''}">${tag}<div class="c-body">${cs.story && sec.story ? `<p class="c-story">${esc(sec.story)}</p>` : ''}<div class="c-panels">`;
    groups.forEach((g) => {
      const ks = g.flatMap((x) => lineKeys(x.l));
      const pics = ks.map((k) => k.p).filter(Boolean), caps = ks.map((k) => k.w).filter(Boolean);
      const n = graphemes(pics.join('')).length;
      const a = g[0].n, b = g[g.length - 1].n;
      const rest = g.slice(1).filter((x) => !lineKeys(x.l).length);
      const act = edit ? ` role="button" tabindex="0" data-edit="${g[0].si}/${g[0].li}"` : cs.words === 'full' ? '' : ` role="button" tabindex="0" aria-expanded="false" data-peek="${peeks.push(g) - 1}"`;
      body += `<div class="c-panel${pics.length ? '' : ' flow'}${bySec ? ' wide' : ''}${edit ? ' edit' : ''}${edit && g[0].l.hide ? ' off' : ''}" style="--sky:${COMIC_SKY[si % COMIC_SKY.length]}"${act}>
        <span class="c-top">${firsts ? `<span class="c-bal">${esc(firstWord(g[0].l))}</span>` : '<span></span>'}<span class="c-num">${edit ? '✎ ' : ''}${a === b ? a : `${a}–${b}`}</span></span>
        <span class="c-pics${n >= 3 ? ' lots' : n === 2 ? ' many' : ''}">${!cs.pics ? '' : pics.length ? esc(pics.join(' ')) : '↪'}</span>
        ${cs.chords && !lines ? `<span class="c-chs">${panelChords(song, g)}</span>` : ''}
        ${lines ? `<span class="c-lines">${g.map((x) => fullLine(song, x, cs.chords, COMIC_LEVEL[cs.words])).join('')}</span>` : ''}
        ${none || lines || !caps.length ? '' : `<span class="c-caps">${caps.map((c) => `<span class="c-cap">${cs.words === 'all' ? esc(c) : '?'}</span>`).join('')}</span>`}
        ${firsts && rest.length && !bySec ? `<span class="c-more">↪ ${rest.map((x) => esc(firstWord(x.l))).join(' · ')}</span>` : ''}
      </div>`;
    });
    body += '</div></div></div>';
  });
  const pick = (key, v, label) => `<button type="button" class="chip${cs[key] === v ? ' on' : ''}" data-pick="${key}" data-v="${v}" aria-pressed="${cs[key] === v}">${label}</button>`;
  const flip = (key, label, ok = true) => `<button type="button" class="chip${cs[key] && ok ? ' on' : ''}" data-flip="${key}" aria-pressed="${Boolean(cs[key] && ok)}"${ok ? '' : ' disabled'}>${label}</button>`;
  app.innerHTML = `
    <div class="song-head">
      <button type="button" class="btn icon" id="back" aria-label="Back to the story map" title="Back">${ICON.back}</button>
      <div class="grow"><div class="kicker">${esc(song.title)}</div><h1 class="song-title">Comic</h1></div>
      <button type="button" class="btn${edit ? ' on' : ''}" id="c-edit">${edit ? 'Done' : '✎ Edit'}</button>
    </div>
    ${edit ? '<p class="cap">Tap any panel to choose its key words and change its pictures. Each line gets its own panel while you edit.</p>' : `
    <div class="c-tools">
      <div class="chips" role="group" aria-label="Words">${COMIC_WORDS.map(([v, label]) => pick('words', v, label)).join('')}</div>
      <div class="chips" role="group" aria-label="Show in the comic">${flip('chords', 'Chords', hasChords)}${flip('pics', 'Pictures')}${flip('firsts', 'First words', !none && !lines)}${flip('story', 'Story', hasStories)}${accentChip(song)}</div>
      <div class="chips" role="group" aria-label="Panels">${pick('group', 'line', 'Per line')}${pick('group', 'section', 'Per section')}</div>
    </div>
    <p class="cap">${cs.words === 'full' ? 'Tap a red section name to practise it.' : none ? 'Tap a panel for its whole line.' : 'Tap a panel for its whole line, or a red section name to practise it.'}</p>`}
    <div class="comic${bySec ? ' bysec' : ''}${none ? ' nowords' : ''}${lines ? ' full' : ''}">${body}</div>
    ${edit ? '' : `<div class="hide-tip"><div class="chips">${songLinks(song)}</div><div class="btns">${songButtons(song)}</div></div>`}`;
  $('back').onclick = () => { state.comicEdit = false; go('song'); };
  $('c-edit').onclick = () => { state.comicEdit = !edit; renderComic(); };
  if (!edit) wireSongButtons(song);
  wireAccent(renderComic);
  const keep = (change) => { store.set('comic', { ...saved, ...change }); renderComic(); };
  app.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => keep({ [b.dataset.pick]: b.dataset.v }); });
  app.querySelectorAll('[data-flip]').forEach((b) => { b.onclick = () => keep({ [b.dataset.flip]: !cs[b.dataset.flip] }); });
  app.querySelectorAll('[data-sec]').forEach((b) => { b.onclick = () => go('section', { secIdx: Number(b.dataset.sec), level: 0 }); });
  app.querySelectorAll('[data-peek]').forEach((p) => {
    const peek = () => peekPanel(p, song, peeks[Number(p.dataset.peek)], cs.chords);
    p.onclick = peek;
    p.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); peek(); } };
  });
  wireEdit(song);
}

/* ----- Changing pictures: the same editor in every view ----- */
// Song page, story, section and practice have an Edit button; while it's on, tapping a line or its picture opens the editor.
// The comic has its own Edit (each line gets a panel); guitar mode's Edit opens the line you're on.
const editButton = (small) => `<button type="button" class="btn${state.picEdit ? ' on' : ''}${small ? ' small' : ''}" id="pic-edit" aria-pressed="${Boolean(state.picEdit)}">${state.picEdit ? 'Done' : '✎ Edit'}</button>`;
const editAttrs = (si, li) => `role="button" tabindex="0" data-edit="${si}/${li}"`;
const picButton = (l, si, li) => `<button type="button" class="ed-pick" data-edit="${si}/${li}" aria-label="Change the picture for line ${li + 1}">${esc(l.pic || '＋')}</button>`;
const secPicButton = (sec, si) => `<button type="button" class="ed-pick" data-edit="${si}/sec" aria-label="Change the picture for ${esc(sec.label)}">${esc(sec.pic || '＋')}</button>`;
function wireEdit(song) {
  if ($('pic-edit')) $('pic-edit').onclick = () => { state.picEdit = !state.picEdit; render(); };
  app.querySelectorAll('[data-edit]').forEach((p) => {
    const open = () => { const [si, li] = p.dataset.edit.split('/'); if (li === 'sec') openSectionPicture(song, Number(si)); else openLineEditor(song, Number(si), Number(li)); };
    p.onclick = open;
    if (p.tagName !== 'BUTTON') p.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  });
}
// One row of pictures in the editor: tap one to remove it, type an emoji to add it, or tap a suggestion.
const picSlot = (id, p, sugg) => `<div class="ed-pics">${graphemes(p).map((g, i) => `<button type="button" class="ed-pic" data-slot="${esc(id)}" data-gi="${i}" aria-label="Remove ${esc(g)}">${esc(g)}<span>×</span></button>`).join('')}
          <input class="ed-add" data-slot="${esc(id)}" placeholder="+ emoji" aria-label="Add a picture" autocomplete="off" autocorrect="off" spellcheck="false">
          ${sugg.filter((g) => !graphemes(p).includes(g)).map((g) => `<button type="button" class="ed-sugg" data-slot="${esc(id)}" data-add="${esc(g)}" title="Add">${esc(g)}</button>`).join('')}
        </div>`;
function wireSlots(card, getP, setP, draw) {
  card.querySelectorAll('.ed-pic').forEach((b) => { b.onclick = () => { const gs = graphemes(getP(b.dataset.slot)); gs.splice(Number(b.dataset.gi), 1); setP(b.dataset.slot, gs.join('')); draw(); }; });
  card.querySelectorAll('.ed-sugg').forEach((b) => { b.onclick = () => { setP(b.dataset.slot, getP(b.dataset.slot) + b.dataset.add); draw(); }; });
  card.querySelectorAll('.ed-add').forEach((inp) => {
    inp.oninput = () => {
      const add = graphemes(inp.value).filter((g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g)).join('');
      if (!add) return;
      const id = inp.dataset.slot;
      setP(id, getP(id) + add); draw();
      const again = card.querySelector(`.ed-add[data-slot="${CSS.escape(id)}"]`); if (again) again.focus();
    };
  });
}
// The section's own picture (beside its name).
function openSectionPicture(song, si) {
  const sec = song.sections[si], card = $('line-card'), sheet = $('line-sheet');
  const sugg = graphemes(sec.pic0).concat(linePics(sec).flatMap(graphemes)).filter((g, i, a) => a.indexOf(g) === i);
  let p = sec.pic || '';
  const draw = () => {
    card.innerHTML = `
      <div class="sheet-head"><h2>${esc(sec.label)}</h2>
        <button type="button" class="btn icon" data-close aria-label="Close" title="Close">${ICON.close}</button></div>
      <div class="ed-slot"><div class="ed-w">Picture for the whole section</div>${picSlot('', p, sugg)}</div>
      <div class="ed-btns"><button type="button" class="btn" id="ed-reset"${p === sec.pic0 ? ' disabled' : ''}>Original picture</button><span class="grow"></span>
        <button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" id="ed-save">Save</button></div>`;
    wireSlots(card, () => p, (id, v) => { p = v; }, draw);
    $('ed-reset').onclick = () => { p = sec.pic0; draw(); };
    $('ed-save').onclick = () => { setMark(song, sec, 'sec', p === sec.pic0 ? null : { p }); sheet.hidden = true; render(); };
  };
  draw();
  sheet.hidden = false;
}
/* ----- Line editor: tap the words that matter (key words), give each one pictures ----- */
const normW = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function findRun(words, phrase) {
  const target = normW(phrase);
  if (!target) return null;
  for (let i = 0; i < words.length; i++) {
    let acc = '';
    for (let j = i; j < words.length; j++) {
      acc += normW(words[j]);
      if (acc === target) return [i, j];
      if (acc.length >= target.length || !target.startsWith(acc)) break;
    }
  }
  return null;
}
function openLineEditor(song, si, li) {
  const sec = song.sections[si], l = sec.lines[li];
  const words = l.t.split(/\s+/).filter(Boolean);
  const sel = new Set(), picsFor = {};
  let whole = '';
  for (const k of lineKeys(l)) {
    const run = k.w ? findRun(words, k.w) : null;
    if (run) { for (let i = run[0]; i <= run[1]; i++) sel.add(i); picsFor[normW(k.w)] = k.p || ''; }
    else if (!k.w) whole = k.p || '';
  }
  const phrases = () => {
    const out = [];
    for (let i = 0; i < words.length; i++) {
      if (!sel.has(i) || sel.has(i - 1)) continue;
      let j = i; while (sel.has(j + 1)) j++;
      const w = words.slice(i, j + 1).join(' ').replace(/^[^\w']+|[^\w']+$/g, '');
      out.push({ w, key: normW(w) });
    }
    return out;
  };
  const picFor = (ph) => {
    if (ph.key in picsFor) return picsFor[ph.key];
    const near = Object.keys(picsFor).find((k) => k && (ph.key.includes(k) || k.includes(ph.key)));
    return near ? picsFor[near] : '';
  };
  // Outside the comic, a line with no marked picture is showing its original (or one given to it there): start from that one.
  // A line the comic folds away (marked, but with nothing on it) stays folded.
  const inComic = state.view === 'comic', marked = lineKeys(l).some((k) => k.p);
  const folded = Boolean(l.keys && !l.keys.length);
  const setAll = (p) => { const phs = phrases(); if (phs.length) phs.forEach((ph, i) => { picsFor[ph.key] = i ? '' : p; }); else whole = p; };
  if (!inComic && !marked && l.pic) setAll(l.pic);
  const card = $('line-card'), sheet = $('line-sheet');
  const n = comicLines(song).find((x) => x.si === si && x.li === li);
  const draw = () => {
    const phs = phrases();
    const slots = phs.length ? phs.map((ph) => ({ id: ph.key, w: ph.w, p: picFor(ph) })) : [{ id: '', w: '', p: whole }];
    const sugg = graphemes(l.pic0 || '').concat(graphemes(sec.pic || '')).filter((g, i, a) => a.indexOf(g) === i);
    card.innerHTML = `
      <div class="sheet-head"><h2>${esc(sec.label)} · line ${n ? n.n : li + 1}</h2>
        <button type="button" class="btn icon" data-close aria-label="Close" title="Close">${ICON.close}</button></div>
      <p class="cap">${inComic ? 'Tap the words that matter most. They become the key words in the comic.' : 'Change the picture below. Tap words to make them key words, each with its own picture.'}</p>
      <div class="ed-words">${words.map((w, i) => `<button type="button" class="ed-word${sel.has(i) ? ' on' : ''}" data-wi="${i}">${esc(w)}</button>`).join('')}</div>
      ${slots.map((s) => `<div class="ed-slot">
        <div class="ed-w">${s.w ? `<span class="ed-k">${esc(s.w)}</span>` : (phs.length ? '' : `Picture for the whole line${inComic ? ' <span class="cap">(leave empty and the line folds into the panel before)</span>' : ''}`)}</div>
        ${picSlot(s.id, s.p, sugg)}</div>`).join('')}
      <div class="ed-btns">
        <button type="button" class="btn" id="ed-reset">${inComic ? 'Clear this line' : 'Original picture'}</button><span class="grow"></span>
        <button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" id="ed-save">Save</button>
      </div>`;
    const setP = (id, p) => { if (phs.length) picsFor[id] = p; else whole = p; };
    const getP = (id) => slots.find((s) => s.id === id).p;
    card.querySelectorAll('[data-wi]').forEach((b) => { b.onclick = () => { const i = Number(b.dataset.wi); phs.forEach((ph) => { picsFor[ph.key] = picFor(ph); }); if (sel.has(i)) sel.delete(i); else sel.add(i); draw(); }; });
    wireSlots(card, getP, setP, draw);
    $('ed-reset').onclick = () => { if (!inComic) { setAll(l.pic0); draw(); return; } setMark(song, sec, li, null); sheet.hidden = true; render(); };
    $('ed-save').onclick = () => {
      const keys = phs.length ? slots.map((s) => ({ w: s.w, p: s.p })) : (whole ? [{ w: '', p: whole }] : []);
      const has = keys.some((k) => k.p), old = (marks.songs[song.id] || {})[lineKey(sec, li)] || {};
      const entry = { keys, ...(l.up ? { up: true } : {}), ...(l.hide ? { hide: true } : {}) };
      if (inComic) { if (!has && old.nopic) entry.nopic = true; else if (!has && old.pic) entry.pic = old.pic; }
      else if (!has) entry.nopic = true;
      else if (folded && !phs.length) { entry.keys = []; if (whole !== l.pic0) entry.pic = whole; }
      setMark(song, sec, li, entry);
      sheet.hidden = true;
      render();
    };
  };
  draw();
  sheet.hidden = false;
}

/* ----- The chart the words came from (page pictures kept in the private data repo, saved for offline) ----- */
const CHART_CACHE = 'ob-charts';   // not "offbook-…": the service worker clears those on every update
const chartKey = (path) => new URL(`chart-cache/${path}`, location.href).href;
async function chartPage(path) {
  try { const hit = await (await caches.open(CHART_CACHE)).match(chartKey(path)); if (hit) return URL.createObjectURL(await hit.blob()); } catch (e) { /* no cache here */ }
  const key = syncKey();
  let res = null;
  if (key && navigator.onLine) {
    try { res = await fetch(REPO + path, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github.raw' } }); } catch (e) { res = null; }
  }
  if (!res || !res.ok) { try { res = await fetch(`private/${path}`, { cache: 'no-store' }); } catch (e) { res = null; } }   // testing on the Mac
  if (!res || !res.ok) return '';
  const blob = await res.blob();
  try { await (await caches.open(CHART_CACHE)).put(chartKey(path), new Response(blob, { headers: { 'Content-Type': 'image/png' } })); } catch (e) { /* full or private mode */ }
  return URL.createObjectURL(blob);
}
// Save charts for offline (a gig with no signal): the deadline set's songs and every song you've started; others save the
// first time you open them. Pages no song uses any more are dropped.
async function keepCharts() {
  if (!lib || !('caches' in window)) return;
  try {
    const want = new Set(songs().flatMap((s) => (s.chart ? s.chart.pages : [])).map(chartKey));
    const cache = await caches.open(CHART_CACHE);
    for (const req of await cache.keys()) if (!want.has(req.url)) await cache.delete(req);
    const d = deadlineSet();
    for (const s of songs().filter((x) => (d && setOf(x) === d) || started(x))) for (const p of (s.chart ? s.chart.pages : [])) {
      if (!(await cache.match(chartKey(p)))) { const u = await chartPage(p); if (u) URL.revokeObjectURL(u); }
    }
  } catch (e) { /* try again next time */ }
}
function renderChart() {
  const song = songById(state.songId);
  if (!song || !song.chart) return go('song');
  const pages = song.chart.pages;
  app.innerHTML = `
    <div class="song-head">
      <button type="button" class="btn icon" id="back" aria-label="Back" title="Back">${ICON.back}</button>
      <div class="grow"><div class="kicker">${esc(song.title)}</div><h1 class="song-title">The chart</h1>
        <p class="facts">${esc(song.chart.file || '')} · ${pages.length} page${pages.length === 1 ? '' : 's'} · pinch to zoom</p></div>
    </div>
    <div class="chart-pages">${pages.map((p, i) => `<figure class="chart-page" id="cp-${i}"><div class="cap">Page ${i + 1}: loading…</div></figure>`).join('')}</div>`;
  $('back').onclick = () => goHome();
  const token = (state.chartToken = {});
  pages.forEach(async (p, i) => {
    const url = await chartPage(p);
    const fig = $(`cp-${i}`);
    if (state.chartToken !== token || state.view !== 'chart' || !fig) { if (url) URL.revokeObjectURL(url); return; }
    fig.innerHTML = url ? `<img src="${url}" alt="${esc(song.title)}, page ${i + 1} of the chart">`
      : `<div class="cap">Page ${i + 1} didn’t load. ${navigator.onLine ? 'Check your access key in Settings.' : 'You look offline; it loads once you’re back online.'}</div>`;
  });
}

/* ----- Accent: which words change for the show's London accent, and how to say them (word list in accent.js) ----- */
const hasAccent = (song) => ACCENT_SETS.includes(song.set);
const accentThick = () => store.get('accent-thick', 'light');   // light = light London, cockney = adds the cockney extras
const accentOn = (song) => hasAccent(song) && store.get('accent-on', true);   // one switch for every view that writes whole lines out
const sayLine = (song, words) => (accentOn(song) ? accentLine(words, accentThick() === 'cockney') : []);
// A line of plain words with the accent underneath (story, practice, guitar mode).
const saidLine = (song, t) => { const ws = t.split(/\s+/).filter(Boolean), say = sayLine(song, ws); return `<span class="said">${ws.map((w, i) => `<span class="w">${sayHTML(w, say[i])}</span>`).join(' ')}</span>`; };
const accentChip = (song, ok = true) => (hasAccent(song) ? `<button type="button" class="chip ac-chip${accentOn(song) && ok ? ' on' : ''}" data-accent aria-pressed="${accentOn(song) && ok}"${ok ? '' : ' disabled'}>Accent</button>` : '');
const wireAccent = (redraw) => app.querySelectorAll('[data-accent]').forEach((b) => { b.onclick = () => { store.set('accent-on', !store.get('accent-on', true)); redraw(); }; });
const sayHTML = (w, a) => (a ? `<span class="ac">${esc(w)}</span><span class="say">${esc(a.say)}</span>` : `<span>${esc(w)}</span>`);
function renderAccent() {
  const song = songById(state.songId);
  if (!song || !hasAccent(song)) return go('today');
  const thick = accentThick(), cockney = thick === 'cockney', list = store.get('accent-view', 'lines') === 'list';
  const mine = (sec) => (sec.lines || []).filter((l) => !l.others);
  let body = '';
  if (list) {
    const found = new Map();
    song.sections.forEach((sec) => mine(sec).forEach((l) => l.t.split(/\s+/).forEach((w) => {
      const a = accentWord(w, cockney);
      if (a) found.set(a.key, { ...a, n: (found.get(a.key) || { n: 0 }).n + 1 });
    })));
    const all = [...found.values()].sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
    body = ACCENT_SOUNDS.map(([id, name, how]) => {
      const ws = all.filter((a) => a.sounds.includes(id));
      return ws.length ? `<section class="card ac-sound"><div><h2 class="card-title">${esc(name)}</h2><p class="cap">${esc(how)}</p></div>
        <div class="ac-words">${ws.map((a) => `<span class="ac-word"><span>${esc(a.key)}</span><b>${esc(a.say)}</b>${a.n > 1 ? `<i>×${a.n}</i>` : ''}</span>`).join('')}</div></section>` : '';
    }).join('');
  } else {
    body = song.sections.map((sec) => (mine(sec).length
      ? `<section class="card ac-sec"><h2 class="kicker">${esc(sec.label)}</h2><div class="lyrics no-chords">${mine(sec).map((l) => lineHTML({ ...l, pic: '' }, 0, false, true)).join('')}</div></section>` : '')).join('');
  }
  const pick = (key, v, now, label) => `<button type="button" class="chip${now === v ? ' on' : ''}" data-ac="${key}" data-v="${v}" aria-pressed="${now === v}">${label}</button>`;
  app.innerHTML = `
    <div class="song-head">
      <button type="button" class="btn icon" id="back" aria-label="Back" title="Back">${ICON.back}</button>
      <div class="grow"><div class="kicker">${esc(song.title)}</div><h1 class="song-title">Accent guide</h1></div>
    </div>
    <div class="chips" role="group" aria-label="How thick">${pick('accent-thick', 'light', thick, 'Light London')}${pick('accent-thick', 'cockney', thick, 'Cockney')}</div>
    <div class="chips" role="group" aria-label="Show">${pick('accent-view', 'lines', list ? 'list' : 'lines', 'In the lines')}${pick('accent-view', 'list', list ? 'list' : 'lines', 'Word list')}</div>
    <p class="cap">${list ? 'Every word that changes in this song, by sound.' : 'Change the purple words; how to say each one is under it. <b>ŏ</b> = short O, rounded lips. <b>ă</b> = short, flat A. <b>-r</b> = keep the R, the next word starts with a vowel.'}</p>
    <div class="ac-page">${body}</div>`;
  $('back').onclick = () => goHome();
  app.querySelectorAll('[data-ac]').forEach((b) => { b.onclick = () => { store.set(b.dataset.ac, b.dataset.v); renderAccent(); }; });
}

/* ----- One section, all the words ----- */
function lineHTML(line, level, chords, accent) {
  if (line.others) return `<div class="lline others">(${esc(line.t)})</div>`;
  const words = fadeLine(line.t, level === 4 ? 0 : level).split(' ');
  const say = accent && !level ? accentLine(words, accentThick() === 'cockney') : [];
  const at = {};
  (line.ch || []).forEach((c) => { at[c.i] = (at[c.i] ? `${at[c.i]} ` : '') + c.c; });
  return `<div class="lline">${line.pic ? `<span class="w lpic"><span class="c"></span><span>${esc(line.pic)}</span></span>` : ''}${words.map((w, i) => `<span class="w"><span class="c">${chords && at[i] ? esc(at[i]) : ''}</span>${sayHTML(w, say[i])}</span>`).join('')}</div>`;
}
function renderSection() {
  const song = songById(state.songId);
  const sung_ = song.sections.map((s, i) => [s, i]).filter(([s]) => sung(s));
  const pos = sung_.findIndex(([, i]) => i === state.secIdx);
  const sec = song.sections[state.secIdx];
  const level = state.level || 0, edit = Boolean(state.picEdit);
  app.innerHTML = `
    <div class="song-head">
      <button type="button" class="btn icon" id="back" aria-label="Back" title="Back">${ICON.back}</button>
      <div class="grow"><div class="kicker">${esc(song.title)}</div><h1 class="song-title">${esc(sec.label)} ${edit ? secPicButton(sec, state.secIdx) : sec.pic ? esc(sec.pic) : ''}</h1>
      ${sec.note ? `<p class="facts">${esc(sec.note)}</p>` : ''}</div>
      ${editButton()}
    </div>
    ${sec.story ? `<p class="story-text">${esc(sec.story)}</p>` : ''}
    <div class="levels" role="group" aria-label="Help level">${LEVELS.slice(0, 4).concat('Chords off').map((l, i) => `<button type="button" class="btn${(i < 4 ? level === i : state.noChords) ? ' on' : ''}" data-l="${i}" aria-pressed="${i < 4 ? level === i : Boolean(state.noChords)}">${l}</button>`).join('')}</div>
    ${hasAccent(song) ? `<div class="chips">${accentChip(song, !level)}</div>` : ''}
    <div class="card"><div class="lyrics${state.noChords ? ' no-chords' : ''}">${sec.lines.map((l, li) => (edit && !l.others ? `<div class="ed-tap" ${editAttrs(state.secIdx, li)}>${lineHTML({ ...l, pic: l.pic || '＋' }, level, true, accentOn(song))}</div>` : lineHTML(l, level, true, accentOn(song)))).join('')}</div></div>
    ${edit ? '<p class="cap">Tap a line to change its picture, or the one beside the title.</p>' : ''}
    <p class="cap">Chord changes: ${esc(sec.chords.map((c) => c.c).join(' → '))}</p>
    <div class="go-row">
      <button type="button" class="btn" id="prev" ${pos > 0 ? '' : 'disabled'}>${ICON.prev} ${pos > 0 ? esc(sung_[pos - 1][0].label) : 'Start'}</button>
      <button type="button" class="btn" id="next" ${pos < sung_.length - 1 ? '' : 'disabled'}>${pos < sung_.length - 1 ? esc(sung_[pos + 1][0].label) : 'End'} ${ICON.next}</button>
      <button type="button" class="btn primary" id="prac">Practise ${esc(sec.label)}</button>
    </div>`;
  $('back').onclick = () => goHome();
  app.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { const l = Number(b.dataset.l); if (l === 4) state.noChords = !state.noChords; else state.level = l; renderSection(); }; });
  wireAccent(renderSection);
  wireEdit(song);
  $('prev').onclick = () => go('section', { secIdx: sung_[pos - 1][1] });
  $('next').onclick = () => go('section', { secIdx: sung_[pos + 1][1] });
  $('prac').onclick = () => startSession(itemsFor(song).filter((it) => it.sec === sec).map((it) => ({ it, learn: !isSeen(it) })), `${song.title}: ${sec.label}`);
}

/* ----- Practice ----- */
function startSession(cards, title) {
  if (!cards.length) return;
  state.session = { cards: cards.map((c) => ({ ...c })), i: 0, title, tally: { got: 0, shaky: 0, missed: 0 }, again: new Set(), from: state.view };
  prepCard();
  go('practice');
}
function prepCard() {
  const s = state.session, card = s.cards[s.i];
  if (!card) return;
  s.revealed = false;
  s.level = defaultLevel(card);
  if (card.it.type === 'chords') { s.chordPos = 0; s.wrong = 0; s.wrongAt = null; }
}
// What came just before a section: the last line sung before it (and any solo in between).
function before(song, secIdx) {
  let between = '';
  for (let i = secIdx - 1; i >= 0; i--) {
    const sec = song.sections[i];
    if (sung(sec)) {
      const last = [...sec.lines].reverse().find((l) => !l.others) || sec.lines[sec.lines.length - 1];
      return { label: sec.label, pic: sec.pic || '', line: last.t, between };
    }
    between = between || `${sec.label}${sec.note ? ` (${sec.note})` : ''}`;
  }
  const intro = song.sections.find((x) => x.kind === 'intro');
  return { label: '', line: '', between: intro ? `Intro: ${intro.note || ''}` : 'Top of the song' };
}
function renderPractice() {
  const s = state.session, card = s.cards[s.i];
  if (!card) return renderDone();
  const it = card.it, song = it.song, sec = it.sec;
  const n = s.cards.length;
  const b = before(song, it.i);
  const prevHTML = b.line
    ? `<div class="kicker">You just sang</div><p class="before">${esc(b.label)} ${esc(b.pic)} · “…${esc(b.line.split(' ').slice(-6).join(' '))}”${b.between ? `<br>then ${esc(b.between)}` : ''}</p>`
    : `<div class="kicker">${esc(song.title)}</div><p class="before">${esc(b.between)}</p>`;
  let body = '';
  if (it.type === 'chords') body = chordBody(s, card);
  else body = wordsBody(s, card);
  app.innerHTML = `<div class="prac">
    <div class="prac-top">
      <button type="button" class="btn icon" id="quit" aria-label="Stop practising" title="Stop">${ICON.close}</button>
      <div class="grow">
        <div class="prog-line"><span>${esc(song.title)}</span><span>${s.i + 1} of ${n}</span></div>
        <div class="prog"><i style="width:${Math.round((s.i / n) * 100)}%"></i></div>
      </div>
      ${it.type === 'chords' ? '' : editButton()}
    </div>
    ${it.type === 'chords' ? '' : `<div>${prevHTML}</div>`}
    ${body}
  </div>`;
  $('quit').onclick = () => { state.session = null; if (['song', 'section', 'comic'].includes(s.from)) goHome(); else go('today'); };
  wirePractice(s, card);
}
function wordsBody(s, card) {
  const it = card.it, sec = it.sec;
  const isStart = it.type === 'start';
  const level = s.revealed ? 0 : s.level;
  const edit = Boolean(state.picEdit), si = it.song.sections.indexOf(sec), at = (l) => sec.lines.indexOf(l);
  const lines = isStart ? sec.lines.filter((l) => !l.others && !l.hide).slice(0, s.revealed ? 2 : 1) : sec.lines.filter((l) => !l.hide);
  const ask = card.learn && it.type === 'words' && !s.revealed && s.level === 0
    ? `Learn <em>${esc(sec.label)}</em>`
    : isStart ? `How does <em>${esc(sec.label)}</em> start?` : `Sing <em>${esc(sec.label)}</em>`;
  let inner;
  if (level === 4) {
    // Picture only: one picture per line when the song has them (just the first for "how does it start?")
    const pics = lines.filter((l) => !l.others).map((l) => l.pic).filter(Boolean);
    if (edit) inner = `<div class="pic-only"><span class="ed-strip">${lines.filter((l) => !l.others).map((l) => picButton(l, si, at(l))).join('')}</span></div>`;
    else inner = `<div class="pic-only"><span class="p${pics.length > 1 ? ' many' : ''}">${esc(pics.length ? pics.join(' ') : sec.pic || '?')}</span><span>${esc(isStart ? sec.label : sec.keys || '')}</span></div>`;
  } else {
    inner = lines.map((l, i) => l.others
      ? `<div class="ln others">(${esc(l.t)})</div>`
      : `<div class="ln${i === 0 ? ' first' : ''}${edit ? ' ed-tap' : ''}"${edit ? ` ${editAttrs(si, at(l))}` : ''}>${l.pic || edit ? `<span class="lp">${esc(l.pic || '＋')}</span>` : ''}${!level && accentOn(it.song) ? saidLine(it.song, l.t) : esc(fadeLine(l.t, level))}</div>`).join('');
  }
  const learnNote = card.learn && it.type === 'words' && s.level === 0 && !s.revealed
    ? '<p class="cap">New one. Read it through, sing it a couple of times, then try it with less help (tap A b c).</p>' : '';
  const story = card.learn && !isStart && sec.story && !s.revealed ? `<p class="story-text">${esc(sec.story)}</p>` : '';
  return `<h1 class="ask">${ask}</h1>${learnNote}${story}
    <div class="box${level === 2 ? ' letters' : ''}${isStart ? ' small' : ''}">${inner}</div>
    <div><div class="cap" style="margin-bottom:6px">Help level</div>
    <div class="levels" role="group" aria-label="Help level">${LEVELS.map((l, i) => `<button type="button" class="btn${!s.revealed && s.level === i ? ' on' : ''}" data-level="${i}" aria-pressed="${!s.revealed && s.level === i}">${l}</button>`).join('')}</div>${hasAccent(it.song) ? `<div class="chips" style="margin-top:8px">${accentChip(it.song, !level)}</div>` : ''}</div>
    ${s.revealed
      ? `<div class="grades"><button type="button" class="btn g-miss" data-g="missed">Missed</button><button type="button" class="btn g-shaky" data-g="shaky">Shaky</button><button type="button" class="btn g-got" data-g="got">Got it</button></div>`
      : `<button type="button" class="btn primary big block" id="reveal">${s.level === 0 ? 'I’ve sung it through' : 'Say it, then show me'}</button>`}`;
}
function chordBody(s, card) {
  const it = card.it, sec = it.sec, song = it.song;
  const seq = sec.chords;
  const palette = [...new Set(song.sections.flatMap((x) => x.chords.map((c) => c.c)))];
  const done = s.chordPos >= seq.length;
  const bars = seq.map((c, i) => {
    let cls = 'todo', label = '·';
    if (i < s.chordPos) { cls = s.wrongAt && s.wrongAt.has(i) ? 'wrong' : 'done'; label = c.c; }
    else if (i === s.chordPos) { cls = 'ask'; label = '?'; }
    return `<div class="cbar ${cls}"><b>${esc(label)}</b><span>${esc(c.cue || ' ')}</span></div>`;
  }).join('');
  const same = it.same.length ? `<div class="note">Same chords in ${esc(it.same.join(', '))}.</div>` : '';
  const cur = seq[s.chordPos];
  return `<h1 class="ask teal">Chords for <em>${esc(sec.label)}</em></h1>
    <p class="cap">${esc(song.title)} · key of ${esc(song.key)} · ${seq.length} changes, in order</p>
    <div class="cgrid">${bars}</div>${same}
    ${done
      ? `<p class="before">${s.wrong ? `${s.wrong} wrong. The red ones are where it slipped.` : 'All right first time.'}</p><button type="button" class="btn primary big block" id="chord-next">Next</button>`
      : `<div><div class="cap" style="margin-bottom:8px">${cur.cue ? `Which chord on “${esc(cur.cue)}”?` : 'Which chord comes next?'}</div>
        <div class="palette">${palette.map((c) => `<button type="button" class="btn" data-chord="${esc(c)}">${esc(c)}</button>`).join('')}</div></div>
        <button type="button" class="btn ghost" id="chord-show">Show me the rest</button>`}`;
}
function wirePractice(s, card) {
  wireAccent(renderPractice);
  wireEdit(card.it.song);
  app.querySelectorAll('[data-level]').forEach((b) => { b.onclick = () => { s.level = Number(b.dataset.level); s.revealed = false; renderPractice(); }; });
  const rv = $('reveal'); if (rv) rv.onclick = () => { s.revealed = true; renderPractice(); };
  app.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => finishCard(b.dataset.g); });
  app.querySelectorAll('[data-chord]').forEach((b) => {
    b.onclick = () => {
      const want = card.it.sec.chords[s.chordPos].c;
      if (b.dataset.chord !== want) {
        s.wrong++; s.wrongAt = s.wrongAt || new Set(); s.wrongAt.add(s.chordPos);
        b.classList.add('g-miss');
        setTimeout(() => { s.chordPos++; renderPractice(); }, 650);
        return;
      }
      s.chordPos++; renderPractice();
    };
  });
  const cs = $('chord-show'); if (cs) cs.onclick = () => { const left = card.it.sec.chords.length - s.chordPos; s.wrong += left; s.wrongAt = s.wrongAt || new Set(); for (let i = s.chordPos; i < card.it.sec.chords.length; i++) s.wrongAt.add(i); s.chordPos = card.it.sec.chords.length; renderPractice(); };
  const cn = $('chord-next'); if (cn) cn.onclick = () => finishCard(s.wrong === 0 ? 'got' : s.wrong === 1 ? 'shaky' : 'missed');
}
function finishCard(g) {
  const s = state.session, card = s.cards[s.i];
  // A new section read through at full help isn't a test yet: it's learned, and comes back tomorrow.
  if (card.learn && card.it.type === 'words' && s.level === 0) g = g === 'missed' ? 'missed' : 'shaky';
  grade(card.it, g);
  s.tally[g]++;
  if (g === 'missed' && !s.again.has(card.it.id)) { s.again.add(card.it.id); s.cards.push({ it: card.it }); }
  s.i++;
  prepCard();
  renderPractice();
}
function renderDone() {
  const s = state.session;
  app.innerHTML = `<div class="prac"><div class="done">
    <div class="kicker">${esc(s.title)}</div>
    <h1 class="ask">That's it for now</h1>
    <div class="tally"><div class="g-got">${s.tally.got} got it</div><div class="g-shaky">${s.tally.shaky} shaky</div><div class="g-miss">${s.tally.missed} missed</div></div>
    <p class="cap">Shaky and missed ones come back tomorrow. The rest come back later, less often each time.</p>
    <button type="button" class="btn primary big" id="home">Back to Today</button>
  </div></div>`;
  $('home').onclick = () => { state.session = null; go('today'); };
}

/* ----- Guitar mode ----- */
// One line at a time, big, with that line's chords. Tap the right side (or a page-turner pedal) for the next line.
function startGuitar(song) {
  const steps = [];
  song.sections.forEach((sec, si) => {
    if (!sung(sec)) { steps.push({ si, solo: true }); return; }
    sec.lines.forEach((l, li) => { if (!l.others) steps.push({ si, li }); });
    steps.push({ si, grade: true });
  });
  state.gm = { song, steps, i: 0, level: store.get('gm-level', 2), peek: false };
  go('guitar');
  wake();
}
function carried(song, step) {
  // The chord still ringing at the start of this line: the last chord before it.
  for (let si = step.si; si >= 0; si--) {
    const sec = song.sections[si];
    const lines = sec.lines || [];
    const from = si === step.si ? step.li - 1 : lines.length - 1;
    for (let li = from; li >= 0; li--) { const ch = lines[li] && lines[li].ch; if (ch && ch.length) return ch[ch.length - 1].c; }
    if (si !== step.si && !lines.length && sec.chords.length) return sec.chords[sec.chords.length - 1].c;
  }
  return '';
}
// A line's chords in order; the one still ringing from before comes first when the line doesn't start on a new chord.
function lineChords(song, si, li) {
  const list = song.sections[si].lines[li].ch || [], carry = carried(song, { si, li });
  return (carry && !(list[0] && list[0].c === carry) && !list.some((c) => c.i === 0) ? [{ c: carry, carry: true }] : []).concat(list);
}
function renderGuitar() {
  const g = state.gm, song = g.song, step = g.steps[g.i];
  if (!step) { releaseWake(); return goHome({ songId: song.id }); }
  const sec = song.sections[step.si];
  const lvl = g.peek ? 0 : g.level;
  const letters = lvl === 2 ? ' letters' : '';
  let middle = '', chordsHTML = '';
  if (step.solo) {
    chordsHTML = sec.chords.map((c, i) => `<div class="${i === 0 ? 'now' : ''}">${esc(c.c)}</div>`).join('');
    middle = `<div class="gm-solo">${esc(sec.label)}</div><div class="gm-next">${esc(sec.note || '')}</div>`;
  } else if (step.grade) {
    middle = `<div class="gm-grade"><div class="gm-now" style="font-size:clamp(28px,5vw,56px)">How was ${esc(sec.label)}?</div>
      <div class="grades"><button type="button" class="btn g-miss" data-gg="missed">Missed</button><button type="button" class="btn g-shaky" data-gg="shaky">Shaky</button><button type="button" class="btn g-got" data-gg="got">Got it</button></div>
      <p class="cap">Or just keep going: next skips this.</p></div>`;
  } else {
    const line = sec.lines[step.li];
    const sungLines = sec.lines.filter((l) => !l.others);
    const k = sungLines.indexOf(line);
    const prev = k > 0 ? sungLines[k - 1] : null, next = sungLines[k + 1] || null;
    const strip = lineChords(song, step.si, step.li).map((c) => c.c);
    chordsHTML = (strip.length ? strip : ['—']).map((c, i) => `<div class="${i === 0 ? 'now' : ''}">${esc(c)}</div>`).join('');
    const word = (l) => (lvl === 4 ? (l.pic ? '' : fadeLine(l.t, 3)) : fadeLine(l.t, lvl));
    const say = !lvl && accentOn(song);
    const pic = (l, cls) => (l.pic ? `<span class="${cls}">${esc(l.pic)}</span> ` : '');
    middle = `${prev ? `<div class="gm-prev${letters}">${esc(fadeLine(prev.t, Math.max(2, lvl === 4 ? 3 : lvl)))}</div>` : `<div class="gm-prev">${sec.pic ? esc(sec.pic) + ' ' : ''}${esc(sec.label)}</div>`}
      <div class="gm-now${letters}${say ? ' gm-said' : ''}">${pic(line, 'gm-pic')}${say ? saidLine(song, line.t) : esc(word(line))}</div>
      ${next ? `<div class="gm-next${letters}">${pic(next, 'gm-pic-s')}${esc(fadeLine(next.t, Math.max(lvl, 2) === 4 ? 3 : Math.max(lvl, 2)))}</div>` : '<div class="gm-next"> </div>'}`;
  }
  app.innerHTML = `<div class="gm">
    <div class="gm-top">
      <div class="row-actions"><button type="button" class="btn" id="gm-done">${ICON.close} Done</button>
        <span class="t">${esc(song.title)} <em>· ${esc(sec.label)}</em></span></div>
      <div class="row-actions">
        ${hasAccent(song) ? `<button type="button" class="btn${accentOn(song) && !lvl ? ' on' : ''} ac-chip" id="gm-accent" aria-pressed="${accentOn(song) && !lvl}"${lvl ? ' disabled title="Shows with the full words: tap Help or Peek"' : ''}>Accent</button>` : ''}
        <button type="button" class="btn" id="gm-level">Help: <span style="color:var(--accent)">${esc(LEVELS[g.level].toLowerCase())}</span></button>
        <button type="button" class="btn" id="gm-edit" ${step.solo || step.grade ? 'disabled' : ''}>✎ Edit</button>
        <span class="cap">${g.i + 1}/${g.steps.length}</span>
      </div>
    </div>
    <div class="gm-chords">${chordsHTML}</div>
    <div class="gm-lines" id="gm-lines">${middle}</div>
    <div class="gm-bottom">
      <button type="button" class="btn" id="gm-back">${ICON.prev} Back</button>
      <button type="button" class="btn" id="gm-peek" ${step.solo || step.grade ? 'disabled' : ''}>${g.peek ? 'Hide again' : 'Peek'}</button>
      <button type="button" class="btn primary" id="gm-next">Next ${ICON.next}</button>
    </div>
    <div class="gm-hint"><span>Tap the right side of the words for the next line, the left side to go back. A Bluetooth page-turner pedal works too.</span><span>${wakeLock ? 'Screen stays on' : ''}</span></div>
  </div>`;
  $('gm-done').onclick = () => { releaseWake(); goHome({ songId: song.id }); };
  $('gm-level').onclick = () => { g.level = (g.level + 1) % 5; store.set('gm-level', g.level); renderGuitar(); };
  if ($('gm-accent')) $('gm-accent').onclick = () => { store.set('accent-on', !accentOn(song)); renderGuitar(); };
  $('gm-edit').onclick = () => openLineEditor(song, step.si, step.li);
  $('gm-back').onclick = () => gmMove(-1);
  $('gm-next').onclick = () => gmMove(1);
  $('gm-peek').onclick = () => { g.peek = !g.peek; renderGuitar(); };
  $('gm-lines').onclick = (e) => {
    if (e.target.closest('button')) return;
    const r = e.currentTarget.getBoundingClientRect();
    gmMove(e.clientX - r.left > r.width * 0.4 ? 1 : -1);
  };
  app.querySelectorAll('[data-gg]').forEach((b) => {
    b.onclick = () => { const it = itemsFor(song).find((x) => x.type === 'words' && x.sec === sec); if (it) grade(it, b.dataset.gg); gmMove(1); };
  });
}
function gmMove(d) {
  const g = state.gm;
  g.i = Math.max(0, Math.min(g.steps.length, g.i + d));
  g.peek = false;
  renderGuitar();
}
document.addEventListener('keydown', (e) => {
  if (!$('line-sheet').hidden) return;   // changing a picture: the pedal waits
  if (state.view !== 'guitar' || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.closest && e.target.closest('input, textarea')) return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); gmMove(1); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); gmMove(-1); }
});
// Keep the screen on while playing.
let wakeLock = null;
async function wake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); if (state.view === 'guitar') renderGuitar(); } } catch (e) { wakeLock = null; }
}
function releaseWake() { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (state.view === 'guitar') wake();
  syncNow();
  if (state.view === 'today') renderToday();   // a new day may have started
});
addEventListener('online', () => { syncNow(); pushMarks(); });

/* ---------- settings ---------- */
function openSettings() {
  const sheet = $('settings-sheet');
  sheet.hidden = false;
  drawSettings();
  drawSync();
}
function drawSettings() {
  const theme = store.get('theme', 'dark');
  document.querySelectorAll('.seg[data-key="theme"] .btn').forEach((b) => { b.classList.toggle('on', b.dataset.v === theme); b.setAttribute('aria-pressed', b.dataset.v === theme); });
  $('ver-line').textContent = `${window.APP_VERSION}${lib ? ` · ${songs().length} songs` : ''}`;
}
function applyTheme(t) {
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}
document.querySelectorAll('.seg[data-key="theme"] .btn').forEach((b) => {
  b.onclick = () => { store.set('theme', b.dataset.v); applyTheme(b.dataset.v); drawSettings(); };
});
document.querySelectorAll('.tmodal').forEach((m) => {
  m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; });
});
$('key-form').onsubmit = async (e) => {
  e.preventDefault();
  const v = $('key-input').value.trim();
  if (!v) return;
  try { localStorage.setItem('ob.sync-token', v); } catch (err) { /* private mode */ }
  $('key-input').value = '';
  $('sync-line').textContent = 'Checking the key…';
  sync.state = '';
  const got = await loadSongs(true);
  applyMarks(); loadMarks();
  if (got || lib) { itemCache.clear(); render(); }
  await syncNow();
};
$('reload-songs').onclick = async () => {
  $('sync-line').textContent = 'Loading…';
  const got = await loadSongs(true);
  applyMarks(); await loadMarks();
  if (got) { itemCache.clear(); render(); }
  drawSync();
  if (got) $('sync-line').textContent = `Songs loaded again. ${$('sync-line').textContent}`;
};
$('reset-progress').onclick = () => {
  if (!confirm('Start over? This forgets everything you’ve learned in Off Book, on every device.')) return;
  progress = {};
  changed();
  $('settings-sheet').hidden = true;
  go('today');
};

/* ---------- offline copy + updates ---------- */
let reg = null;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((r) => {
    reg = r;
    const watch = (w) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) $('update-banner').hidden = false; });
    if (r.waiting && navigator.serviceWorker.controller) $('update-banner').hidden = false;
    r.addEventListener('updatefound', () => watch(r.installing));
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; location.reload(); } });
}
$('update-btn').onclick = () => { if (reg && reg.waiting) reg.waiting.postMessage('skipWaiting'); else location.reload(); };
$('set-update').onclick = async () => {
  const b = $('set-update');
  if (!reg) { b.textContent = 'Not available here'; return; }
  b.textContent = 'Checking…';
  try { await reg.update(); } catch (e) { /* offline */ }
  setTimeout(() => {
    if (reg.waiting) { b.textContent = 'Update ready'; $('update-banner').hidden = false; } else b.textContent = 'Up to date';
    setTimeout(() => { b.textContent = 'Check for updates'; }, 2500);
  }, 1500);
};

/* ---------- start ---------- */
applyMarks();
render();
(async () => {
  const got = await loadSongs(false);
  applyMarks();
  if (got) { itemCache.clear(); render(); }
  else if (!lib) render();
  loadMarks().then(() => { if (lib && state.view !== 'practice' && state.view !== 'guitar') render(); });
  syncNow();
  keepCharts();
})();
