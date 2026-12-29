{
'use strict';
const $ = id => document.getElementById(id);
const NAMES = {biology: 'Biology', chemistry: 'Chemistry', physics: 'Physics'};
const HINT = {biology: 'photosynthesis', chemistry: 'hybridization', physics: 'projectile motion'};
const KIND = {short: 'Short question', long: 'Long question'};
const PAGE = 60;
// Different names for the same thing in the papers.
const SAME = [
  ['cell membrane', 'plasma membrane'], ['haemoglobin', 'hemoglobin'], ['cnidaria', 'coelenterate', 'coelenterata'],
  ['krebs cycle', 'citric acid cycle'], ['electrocardiogram', 'electrocardiograph', 'ecg'], ['heartbeat', 'heart beat'],
  ['golgi apparatus', 'golgi complex', 'golgi'], ['calvin cycle', 'calvin benson cycle', 'c3 pathway'],
  ['hybridization', 'hybridisation'], ['ionization energy', 'ionisation energy'], ['vapour pressure', 'vapor pressure'],
  ['sulfur', 'sulphur'], ['hydrogen bonding', 'hydrogen bond'], ['electronic configuration', 'electron configuration'],
  ['molarity', 'molar solution'], ['mot', 'molecular orbital theory'], ['vbt', 'valence bond theory'],
  ['polarization', 'polarisation', 'polarized'], ['dot product', 'scalar product'], ['cross product', 'vector product'],
  ['stationary waves', 'standing waves'], ['redox', 'oxidation reduction'], ['pili', 'pilus'], ['kwh', 'kilowatt hour'],
  ['potential energy', 'p e'], ['endocytosis', 'phagocytosis', 'pinocytosis'],
];
const cache = {};
let S = 'physics', D = null, query = '', topic = '', kind = 'all', shown = PAGE, res = null;

const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const norm = s => s.toLowerCase().normalize('NFKD').replace(/[_^{}\u0300-\u036f]/g, '').replace(/['’]s\b/g, 's').replace(/['’]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Singular and plural count as the same word.
const root = w => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w;
const key = s => norm(s).split(' ').map(root).join(' ');
const has = (hay, needle) => (' ' + hay + ' ').includes(' ' + needle + ' ');
const chem = s => s.replace(/_\{([^}]*)\}|_([A-Za-z0-9])/g, (_, a, b) => `<sub>${a ?? b}</sub>`)
  .replace(/\^\{([^}]*)\}|\^([A-Za-z0-9+\-*])/g, (_, a, b) => `<sup>${a ?? b}</sup>`);

function paperName(p) {
  const [y, g] = p.split('-');
  return [y, g === 'G1' ? 'Group 1' : g === 'G2' ? 'Group 2' : g === 'S' ? 'Supplementary' : ''];
}
function partName(q) {
  if (q.k === 'mcq') return 'MCQ ' + q.n;
  if (q.k === 'short') return 'Q' + q.n.replace('.', ', part ');
  return 'Q' + q.n.replace(/([ab])$/, ' ($1)');
}

async function load(s) {
  if (!cache[s]) {
    const r = await fetch(`data/${s}.json`, {cache: 'no-store'});
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    d.count = {};
    d.questions.forEach(q => { q.h = key(q.q); q.ho = q.o ? key(q.o.join(' ; ')) : ''; d.count[q.t] = (d.count[q.t] || 0) + 1; });
    d.keys = Object.entries(d.topics).map(([id, [t, kw]]) => ({id, label: key(t), kw: kw.map(key)}));
    cache[s] = d;
  }
  return cache[s];
}

function find(text) {
  const k = key(text);
  const names = [k, ...SAME.filter(g => g.some(x => key(x) === k)).flat().map(key)];
  const words = k.split(' ').filter(w => !/^(the|of|and|in|a|an|to|for|on|by)$/.test(w));
  const direct = new Set, near = new Set, topics = new Set;
  const chapters = Object.entries(D.chapters).filter(([, t]) => names.some(n => has(key(t), n))).map(([n]) => n);
  D.keys.forEach(t => {
    if (names.some(n => has(t.label, n)) || chapters.includes(t.id.split('.')[0])) direct.add(t.id);
    else if (names.some(n => t.kw.includes(n))) near.add(t.id);
  });
  const main = [], more = [];
  D.questions.forEach(q => {
    const said = names.some(n => has(q.h, n)) || (words.length > 1 && words.every(w => has(q.h, w)));
    if (said || direct.has(q.t)) main.push(q);
    else if (near.has(q.t) || names.some(n => has(q.ho, n))) { more.push(q); if (near.has(q.t)) topics.add(q.t); }
  });
  const list = a => a.some(x => key(x) === k || (k.includes(' ') && has(k, key(x))));
  return {main, more, topics, marks: names.concat(words.length > 1 ? words : []), out: list(D.out), gone: list(D.gone)};
}

function distance(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
function suggest(text) {
  const k = key(text), all = new Map;
  Object.values(D.topics).forEach(([t, kw]) => [t, ...kw].forEach(x => all.set(key(x), x)));
  return [...all].map(([n, x]) => [distance(k, n), x]).filter(([d]) => d <= Math.max(1, Math.floor(k.length / 4)))
    .sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]);
}

function paint(text, marks) {
  let h = esc(text);
  if (marks.length) {
    const alt = marks.filter(m => m.length > 1).sort((a, b) => b.length - a.length)
      .map(m => m.split(' ').map(w => w.endsWith('y') ? reEsc(w.slice(0, -1)) + '(?:y|ies)' : reEsc(w) + '(?:es|s)?').join('[^\\p{L}\\p{N}]+'));
    if (alt.length) h = h.replace(new RegExp(`(?<![\\p{L}\\p{N}&#])(?:${alt.join('|')})(?![\\p{L}\\p{N}])`, 'giu'), '<mark>$&</mark>');
  }
  return chem(h);
}
function card(q) {
  const [y, g] = paperName(q.p);
  return `<article><div class="when"><strong>${y}</strong>${g ? `<span>${g}</span>` : ''}${q.k === 'mcq' ? '' : `<span>${KIND[q.k]}</span>`}<span>${esc(partName(q))}</span></div>
<div><p>${paint(q.q, res.marks)}</p>${q.o ? `<ol>${q.o.map((o, i) => `<li><b>${'ABCD'[i]}</b><span>${chem(esc(o))}</span></li>`).join('')}</ol>` : ''}
${q.x ? `<p class="x">${chem(esc(q.x))}</p>` : ''}${topic ? '' : `<button type="button" class="t" data-t="${q.t}">${esc(D.topics[q.t][0])}</button>`}</div></article>`;
}

function browse() {
  const by = {};
  Object.keys(D.topics).forEach(t => (by[t.split('.')[0]] ||= []).push(t));
  $('browse').innerHTML = `<div class="chapters">${Object.entries(by).map(([c, ts]) => `<div class="chapter"><h3>${esc(c)}. ${esc(D.chapters[c])}</h3>${ts.map(t =>
    `<button type="button" data-t="${t}"><span>${esc(D.topics[t][0])}</span><b>${D.count[t]}</b></button>`).join('')}</div>`).join('')}</div>`;
}

function draw() {
  document.querySelectorAll('[data-s]').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === S));
  document.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === kind));
  $('q').placeholder = `Try ${HINT[S]}`;
  const note = $('note'), on = !!(topic || query.trim());
  $('browse').hidden = on; $('found').hidden = !on; note.hidden = true;
  if (!on) { browse(); return; }
  const name = topic ? D.topics[topic][0] : query.trim();
  res = topic ? {main: D.questions.filter(q => q.t === topic), more: [], topics: new Set, marks: []} : find(query);
  const total = res.main.length + res.more.length;
  if (res.out || res.gone) {
    note.hidden = false;
    note.textContent = `“${name}” is ${res.out ? 'deleted from the 2027 smart syllabus' : 'not a topic in the new textbook'}, so questions on it were left out.`
      + (total ? ' These are the nearest ones still included.' : '');
  }
  if (!total) {
    $('found').hidden = true; $('browse').hidden = false; browse();
    if (note.hidden) {
      const s = suggest(name);
      note.hidden = false;
      note.innerHTML = `No ${NAMES[S]} questions found for “${esc(name)}”. ` + (s.length ? 'Did you mean ' + s.map(x => `<button type="button" class="sug">${esc(x)}</button>`).join(' or ') + '?' : 'Try another word, or pick a topic below.');
    }
    return;
  }
  const ok = q => kind === 'all' || q.k === kind, main = res.main.filter(ok), more = res.more.filter(ok), n = main.length || more.length;
  $('summary').textContent = `${name}: ${n} ${n === 1 ? 'question' : 'questions'}`;
  const all = main.concat(more).slice(0, shown), a = all.slice(0, main.length), b = all.slice(main.length);
  const heads = [...res.topics].map(t => D.topics[t][0]);
  const title = heads.length && heads.length < 3 ? 'More from ' + heads.join(' and ') : 'More from related topics';
  $('list').innerHTML = a.map(card).join('') + (b.length ? (main.length ? `<h3>${esc(title)} (${more.length})</h3>` : '') + b.map(card).join('') : '')
    + (main.length + more.length > shown ? '<button type="button" class="more">Show more</button>' : '')
    + (main.length + more.length ? '' : '<p>None of this type. Choose All to see the others.</p>');
}

const wait = () => { let t; return f => { clearTimeout(t); t = setTimeout(f, 180); }; };
const soon = wait();
function save() {
  try { localStorage.setItem('fsd-subject', S); } catch {}
  const h = topic ? `#${S}-${topic.replaceAll('.', '-')}` : '#' + S;
  if (location.hash !== h) history.replaceState(null, '', h);
}
async function go(st) {
  if (st.s !== undefined) S = st.s;
  topic = st.t ?? ''; query = st.q ?? ''; if (st.k) kind = st.k; shown = PAGE;
  const mine = S;
  if ($('q').value !== query) $('q').value = query;
  try {
    const d = await load(S);
    if (mine !== S) return;
    D = d; if (topic && !D.topics[topic]) topic = '';
    draw(); save();
  } catch (e) {
    console.error(e);
    delete cache[S]; $('found').hidden = true; $('browse').hidden = false;
    $('browse').innerHTML = '<p>The questions could not be loaded. Check your connection and choose the subject again.</p>';
  }
}
const top_ = () => scrollTo(0, Math.min(scrollY, document.querySelector('main').offsetTop));

$('form').addEventListener('submit', e => { e.preventDefault(); go({q: $('q').value}); $('q').blur(); });
$('q').addEventListener('input', () => soon(() => go({q: $('q').value})));
$('home').addEventListener('click', () => go({k: 'all'}));
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.s) go({s: b.dataset.s, q: topic ? '' : query});
  else if (b.dataset.k) { kind = b.dataset.k; shown = PAGE; draw(); }
  else if (b.dataset.t) { go({t: b.dataset.t, k: 'all'}); top_(); }
  else if (b.className === 'sug') { go({q: b.textContent}); top_(); }
  else if (b.className === 'more') { shown += PAGE; draw(); }
});
function fromHash() {
  const m = location.hash.slice(1).match(/^(biology|chemistry|physics)(?:-(\d+(?:-\d+)+))?$/);
  return m ? {s: m[1], t: m[2] ? m[2].replaceAll('-', '.') : ''} : null;
}
addEventListener('hashchange', () => { const h = fromHash(); if (h && (h.s !== S || h.t !== topic)) go(h); });

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({s: S, t: topic, q: query, k: kind}));
const start = d => {
  let last = null; try { last = localStorage.getItem('fsd-subject'); } catch {}
  go(d?.s ? d : fromHash() || {s: NAMES[last] ? last : 'physics'});
};
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
