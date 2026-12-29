// Test paper maker: choose chapters and question types, get a printable paper.
// Questions come from the past papers (data/<subject>.json, shared with the finder) and from the
// generated practice sets (data/practice-<subject>.json, made by build_practice.py).
// Subject buttons are shared with app.js, which loads first.
{
'use strict';
const COLLEGE = 'Madina College for Girls', CITY = 'Samundri', CLASS = '11th';
const $ = id => document.getElementById(id);
const NAMES = {biology: 'Biology', chemistry: 'Chemistry', physics: 'Physics'};
const KINDS = ['mcq', 'short', 'long', 'num'];
const LABEL = {mcq: 'MCQs', short: 'Short questions', long: 'Long questions', num: 'Numericals'};
const lower = k => k === 'mcq' ? 'MCQs' : LABEL[k].toLowerCase();
const ROMAN = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix'];
const roman = n => 'c'.repeat(n / 100) + ((n %= 100) >= 90 ? 'xc' : n >= 50 ? 'l' + 'x'.repeat((n - n % 10 - 50) / 10) : n >= 40 ? 'xl' : 'x'.repeat((n - n % 10) / 10)) + ROMAN[n % 10];
const STORE = 'madina-paper';

const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// "H_2O" and "10^{-3}" become pieces with v = -1 (below), 1 (above) or 0.
function pieces(text) {
  const out = [], re = /([_^])(?:\{([^}]*)\}|([A-Za-z0-9+\-*]))/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    if (m[1] === '_' && m[3] && !/[A-Za-z0-9]/.test(m[3])) continue;
    if (m.index > at) out.push({s: text.slice(at, m.index), v: 0});
    out.push({s: m[2] ?? m[3], v: m[1] === '_' ? -1 : 1});
    at = re.lastIndex;
  }
  if (at < text.length) out.push({s: text.slice(at), v: 0});
  return out;
}
const html = t => pieces(t).map(p => p.v ? `<${p.v > 0 ? 'sup' : 'sub'}>${esc(p.s)}</${p.v > 0 ? 'sup' : 'sub'}>` : esc(p.s)).join('');

// What the teacher has set. Chapters and questions are kept for each subject.
const st = {
  title: 'Class Test', date: '', source: 'both', sets: {}, chapters: {}, items: {},
};
// Numbers, marks and time for one subject. Only Physics papers have separate numericals.
const fresh = s => ({
  time: '1 hour', mcq: {n: 10, m: 1}, short: {n: 6, m: 2},
  long: s === 'physics' ? {n: 1, m: 5} : {n: 2, m: 4}, num: {n: s === 'physics' ? 1 : 0, m: 3},
});
const set = () => st.sets[S] ||= fresh(S);
const kinds = () => S === 'physics' ? KINDS : KINDS.slice(0, 3);
let S = 'physics', D = null, picking = '';
const cache = {};

try {
  const old = JSON.parse(localStorage.getItem(STORE));
  if (old) for (const k of Object.keys(st)) if (old[k] !== undefined) st[k] = old[k];
} catch {}
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch {} };

/* ---------- questions ---------- */
const FILLER = new Set('the of a an is are in and what define explain write give do does how why to its it by for with as be on at from describe state briefly short note discuss differentiate between distinguish compare'.split(' '));
const words = t => new Set(t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').split(' ').filter(w => w && !FILLER.has(w)).map(w => w.length > 3 ? w.replace(/s$/, '') : w));
function alike(a, b) {
  if (!a.size || !b.size) return false;
  let both = 0;
  for (const w of a) if (b.has(w)) both++;
  return both / (a.size + b.size - both) >= 0.5 || (Math.min(a.size, b.size) > 1 && both / Math.min(a.size, b.size) >= 0.8);
}
async function load(s) {
  if (!cache[s]) {
    const get = async f => { const r = await fetch(f, {cache: 'no-store'}); if (!r.ok) throw new Error(f); return r.json(); };
    const [d, extra] = await Promise.all([get(`data/${s}.json`), get(`data/practice-${s}.json`)]);
    d.by = {};
    const groups = {}, chapter = {};
    d.questions.forEach(q => {
      q.id = `${q.p}/${q.k}/${q.n}`; q.c = q.t.split('.')[0]; q.w = words(q.q); d.by[q.id] = q;
      // In the board's Physics papers part b of a long question is the numerical.
      if (s === 'physics' && q.k === 'long' && q.n.endsWith('b')) q.k = 'num';
      // The same question from different years gets one group number.
      const g = groups[q.t + q.k] ||= [];
      const same = g.find(x => alike(x.w, q.w));
      q.g = same ? same.g : q.id;
      g.push(q);
      (chapter[q.c + q.k] ||= []).push(q);
    });
    // A practice question that is close to a past one joins its group, so a paper never has both.
    const taken = new Set;
    extra.questions.forEach(q => {
      q.w = words(q.q); q.practice = true; d.by[q.id] = q;
      const same = (chapter[q.c + q.k] || []).find(x => !taken.has(x.g) && alike(x.w, q.w));
      q.g = same ? same.g : q.id;
      taken.add(q.g);
    });
    d.questions = d.questions.concat(extra.questions);
    cache[s] = d;
  }
  return cache[s];
}
const chapters = () => st.chapters[S] || Object.keys(D.chapters);
const items = k => (st.items[S] ||= {})[k] ||= [];
const any = () => kinds().some(k => items(k).length);
const pool = k => { const c = new Set(chapters()); return D.questions.filter(q => q.k === k && c.has(q.c) && (st.source === 'both' || !!q.practice === (st.source === 'practice'))); };
// Questions with a note (a gap or doubt) are only used when chosen by hand.
const clean = k => pool(k).filter(q => !q.x);
const count = k => new Set(clean(k).map(q => q.g)).size;

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Take turns between chapters, and inside a chapter between its topics (q.t, the book section), so that
// every chosen chapter gets a fair share and as many topics as possible are covered.
// inPaper counts the topics already used by the other question types of the same paper.
function draw(k, n, inPaper) {
  const by = {}, here = {}, seen = new Set, out = [];
  shuffle(clean(k)).forEach(q => {
    const l = (by[q.c] ||= {})[q.t] ||= [];
    if (!l.some(x => x.g === q.g)) l.push(q);
  });
  let left = shuffle(Object.values(by));
  while (out.length < n && left.length) {
    left = left.filter(topics => {
      if (out.length >= n) return false;
      for (const t in topics) if (!(topics[t] = topics[t].filter(q => !seen.has(q.g))).length) delete topics[t];
      const t = least(Object.keys(topics), here, inPaper);
      if (!t) return false;
      const q = topics[t].pop();
      out.push(q); seen.add(q.g); here[t] = (here[t] || 0) + 1;
      return true;
    });
  }
  Object.keys(here).forEach(t => { inPaper[t] = (inPaper[t] || 0) + here[t]; });
  return shuffle(out).map(q => q.id);
}
// The topic used least in this question type, then least in the whole paper, then by chance.
const least = (topics, here, inPaper) => shuffle(topics).sort((a, b) => (here[a] || 0) - (here[b] || 0) || (inPaper[a] || 0) - (inPaper[b] || 0))[0];
function make() {
  const few = [], inPaper = {};
  kinds().forEach(k => {
    const want = set()[k].n;
    const got = st.items[S][k] = draw(k, want, inPaper);
    if (got.length < want) few.push(`${got.length} ${got.length === 1 ? LABEL[k].slice(0, -1) : LABEL[k]}`.replace(/S|L|N/, c => c.toLowerCase()));
  });
  return few;
}
const changed = new Set; // questions already changed away, so that Change keeps offering new ones
function swap(k, i) {
  const list = items(k), old = D.by[list[i]], used = new Set(list.map(id => D.by[id].g));
  const free = clean(k).filter(q => !used.has(q.g));
  const near = free.filter(q => q.c === old.c), any = near.length ? near : free;
  if (!any.length) return false;
  changed.add(old.g);
  const fresh = any.filter(q => !changed.has(q.g)), from = fresh.length ? fresh : any;
  const here = {}, inPaper = {};
  kinds().forEach(x => items(x).forEach((id, j) => {
    if (x === k && j === i) return;
    const {t} = D.by[id];
    inPaper[t] = (inPaper[t] || 0) + 1; if (x === k) here[t] = (here[t] || 0) + 1;
  }));
  const t = least([...new Set(from.map(q => q.t))], here, inPaper);
  list[i] = shuffle(from.filter(q => q.t === t))[0].id;
  return true;
}

/* ---------- the paper as data, used by the screen and the PDF ---------- */
function paper() {
  const parts = [];
  let total = 0;
  kinds().forEach(k => {
    const qs = items(k).map(id => D.by[id]);
    if (!qs.length) return;
    const {m} = set()[k], marks = qs.length * m;
    total += marks;
    const many = qs.length > 1;
    const ask = k === 'mcq' ? 'Choose the correct option.' : k === 'short' ? `Write ${many ? 'short answers to these questions' : 'a short answer to this question'}.`
      : k === 'num' ? `Solve ${many ? 'these numericals' : 'this numerical'}.` : `Answer ${many ? 'these questions' : 'this question'} in detail.`;
    parts.push({k, qs, ask: `Q${parts.length + 1}. ${ask}`, sum: `(${qs.length} × ${m} = ${marks})`});
  });
  const all = Object.keys(D.chapters), used = new Set(parts.flatMap(p => p.qs.map(q => q.c))), ch = all.filter(c => used.has(c));
  const facts = [['Subject', NAMES[S]], ['Class', CLASS], ['Time', set().time.trim()], ['Total marks', String(total)]].filter(f => f[1]);
  return {title: st.title.trim(), facts, chapters: ch.length === all.length ? 'All chapters' : (ch.length > 1 ? 'Chapters ' : 'Chapter ') + ch.join(', '), date: niceDate(), parts};
}
const answered = q => !!(q.a || q.pts);
const from = q => q.practice ? 'practice question' : `past paper ${q.p.slice(0, 4)}`;
function niceDate() {
  const [y, m, d] = st.date.split('-');
  return d ? `${d}-${m}-${y}` : '';
}

/* ---------- screen ---------- */
function say(t) { $('said').textContent = t; }
function form() {
  const on = new Set(chapters()), all = Object.keys(D.chapters);
  $('chapters').innerHTML = `<label class="all"><input type="checkbox" value="all"${on.size === all.length ? ' checked' : ''}><span>All chapters</span></label>`
    + all.map(c => `<label><input type="checkbox" value="${c}"${on.has(c) ? ' checked' : ''}><span>${c}. ${esc(D.chapters[c])}</span></label>`).join('');
  $('num-row').hidden = S !== 'physics';
  document.querySelectorAll('[name=source]').forEach(b => { b.checked = b.value === st.source; });
  counts();
  kinds().forEach(k => { const s = set()[k]; $(k + '-n').value = s.n; $(k + '-m').value = s.m; });
  $('title').value = st.title; $('time').value = set().time; $('date').value = st.date;
}
function counts() { kinds().forEach(k => { const n = count(k); $(k + '-of').textContent = n; $(k + '-n').max = n; }); }
function sheet() {
  const on = any();
  $('result').hidden = !on;
  $('make').textContent = on ? 'Make a new paper' : 'Make test paper';
  if (!on) return;
  $('save-key').hidden = !kinds().some(k => items(k).some(id => answered(D.by[id])));
  const p = paper();
  $('sheet').innerHTML = `<div class="top"><img src="logo.png" alt=""><div><h2>${COLLEGE}</h2><p>${CITY}</p>${p.title ? `<h3>${esc(p.title)}</h3>` : ''}</div></div>
<div class="facts">${p.facts.map(([a, b]) => `<span>${a}: <b>${esc(b)}</b></span>`).join('')}</div>
<div class="blanks"><span class="name">Name</span><span>Roll No.</span>${p.date ? `<span class="set">Date: <b>${p.date}</b></span>` : '<span>Date</span>'}</div>
<p class="covers">${esc(p.chapters)}</p>
${p.parts.map(s => `<section><h4><span>${s.ask}</span><span>${s.sum}</span></h4><ol>${s.qs.map((q, i) => `<li><i>(${roman(i + 1)})</i><div><p>${html(q.q)}</p>${q.o ? `<ul>${q.o.map((o, j) => `<li><b>(${'ABCD'[j]})</b> <span>${html(o)}</span></li>`).join('')}</ul>` : ''}
<div class="tools"><button type="button" data-swap="${s.k} ${i}" aria-label="Change question ${roman(i + 1)}">Change</button><button type="button" data-drop="${s.k} ${i}" aria-label="Remove question ${roman(i + 1)}">Remove</button><span>Chapter ${q.c}, ${from(q)}</span></div></div></li>`).join('')}</ol></section>`).join('')}`;
}
function openList(k) {
  picking = k;
  $('pick-title').textContent = `Choose ${lower(k)}`;
  $('pick-find').value = '';
  const by = {}, on = new Set(items(k));
  pool(k).forEach(q => (by[q.c] ||= []).push(q));
  $('pick-list').innerHTML = Object.keys(D.chapters).filter(c => by[c]).map(c => `<section><h3>${c}. ${esc(D.chapters[c])}</h3>${by[c].map(q =>
    `<label><input type="checkbox" value="${q.id}"${on.has(q.id) ? ' checked' : ''}><span>${html(q.q)}<small>${from(q).replace(/^p/, 'P')}${q.x ? '. ' + html(q.x) : ''}</small></span></label>`).join('')}</section>`).join('')
    || '<p>No questions of this type in the chosen chapters.</p>';
  picked();
  $('pick').showModal();
  $('pick-list').scrollTop = 0;
}
const picked = () => { $('pick-count').textContent = `${items(picking).length} chosen`; };

/* ---------- PDF ---------- */
let tools = null;
function getTools() {
  return tools ||= (async () => {
    const script = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const font = async f => {
      const r = await fetch(f);
      if (!r.ok) throw new Error(f);
      let t = '';
      for (const b of new Uint8Array(await r.arrayBuffer())) t += String.fromCharCode(b);
      return btoa(t);
    };
    const logo = (async () => {
      const i = new Image; i.src = 'logo.png'; await i.decode();
      const c = document.createElement('canvas'); c.width = 480; c.height = Math.round(480 * i.naturalHeight / i.naturalWidth);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
      return {url: c.toDataURL('image/jpeg', 0.92), ratio: c.height / c.width};
    })();
    const [, regular, bold, mark] = await Promise.all([script, font('paper-regular.ttf'), font('paper-bold.ttf'), logo]);
    return {regular, bold, mark};
  })().catch(e => { tools = null; throw e; });
}
function layout({regular, bold, mark}, {tight, key} = {}) {
  const doc = new jspdf.jsPDF({unit: 'mm', format: 'a4', compress: true});
  doc.addFileToVFS('r.ttf', regular); doc.addFont('r.ttf', 'Paper', 'normal');
  doc.addFileToVFS('b.ttf', bold); doc.addFont('b.ttf', 'Paper', 'bold');
  const W = 210, L = 16, R = W - 16, BOTTOM = 280, SIZE = tight ? 10.8 : 11.5, LINE = tight ? 4.8 : 5.3;
  let y = 14;
  const font = (size, style = 'normal') => { doc.setFont('Paper', style); doc.setFontSize(size); };
  const wide = (s, size) => { doc.setFontSize(size); return doc.getTextWidth(s); };
  const small = SIZE * 0.72;

  // Break text into lines of small runs, never splitting inside a formula.
  function wrap(text, max) {
    doc.setFont('Paper', 'normal');
    const chunks = [[]];
    pieces(text).forEach(p => p.s.split(/( +)/).forEach(s => {
      if (!s) return;
      if (/^ +$/.test(s) && !p.v) { chunks.push([]); return; }
      chunks.at(-1).push({s, v: p.v, w: wide(s, p.v ? small : SIZE)});
    }));
    const space = wide(' ', SIZE), lines = [];
    let line = [], x = 0;
    chunks.filter(c => c.length).forEach(c => {
      const w = c.reduce((t, r) => t + r.w, 0);
      if (line.length && x + space + w > max) { lines.push({runs: line, w: x}); line = []; x = 0; }
      if (line.length) x += space;
      c.forEach(r => { line.push({...r, x}); x += r.w; });
    });
    lines.push({runs: line, w: x});
    return lines;
  }
  function put(lines, x, top) {
    lines.forEach((l, i) => l.runs.forEach(r => {
      font(r.v ? small : SIZE);
      doc.text(r.s, x + r.x, top + i * LINE - (r.v > 0 ? 1.5 : r.v < 0 ? -0.8 : 0));
    }));
  }
  const room = h => { if (y + h > BOTTOM) { doc.addPage(); y = 20; } };

  // Head of the paper
  const lw = 27, lh = lw * mark.ratio, p = paper();
  doc.addImage(mark.url, 'JPEG', L, y - 2, lw, lh);
  const mid = (L + lw + R) / 2;
  doc.setTextColor(7, 76, 38); font(23, 'bold'); doc.text(COLLEGE, mid, y + 7, {align: 'center'});
  doc.setTextColor(0); font(14); doc.text(CITY, mid, y + 13.5, {align: 'center'});
  const title = key ? 'Answer key' + (p.title ? ': ' + p.title : '') : p.title;
  if (title) { font(14, 'bold'); doc.text(doc.splitTextToSize(title, R - L - lw - 6)[0], mid, y + 21, {align: 'center'}); }
  y += lh + 3;
  doc.setLineWidth(0.5); doc.line(L, y, R, y); y += 6;
  const fact = p.facts.map(([a, b]) => { font(SIZE); const w = doc.getTextWidth(a + ': '); font(SIZE, 'bold'); return {a: a + ': ', b, w, all: w + doc.getTextWidth(b)}; });
  const gap = fact.length > 1 ? (R - L - fact.reduce((t, f) => t + f.all, 0)) / (fact.length - 1) : 0;
  let x = L;
  fact.forEach(f => { font(SIZE); doc.text(f.a, x, y); font(SIZE, 'bold'); doc.text(f.b, x + f.w, y); x += f.all + gap; });
  if (!key) {
  y += 9;
  doc.setLineWidth(0.2);
  [['Name', L, 88], ['Roll No.', L + 92, 42], ['Date', L + 138, R - L - 138]].forEach(([t, bx, w]) => {
    font(SIZE); doc.text(t, bx, y); const s = doc.getTextWidth(t) + 2;
    if (t === 'Date' && p.date) { font(SIZE, 'bold'); doc.text(p.date, bx + s, y); } else doc.line(bx + s, y + 0.6, bx + w, y + 0.6);
  });
  }
  y += 4; doc.setLineWidth(0.5); doc.line(L, y, R, y); y += 5;
  font(10); doc.text(p.chapters, L, y); y += 8;

  // Questions
  const qx = L + 11, qw = R - qx;
  if (key) {
    put(wrap('For the teacher. These answers are not official, so please check them before marking.', R - L), L, y); y += 9;
    p.parts.forEach(part => {
      const mcq = part.k === 'mcq', none = 'Past-paper question. No answer available.';
      const blocks = mcq ? [] : part.qs.map(q => { const ls = (q.pts || [none]).map(t => wrap(t, qw - 4)); return {ls, dots: !!q.pts, h: ls.reduce((t, l) => t + l.length, 0) * LINE + 2}; });
      room(7 + (mcq ? LINE + 1 : Math.min(blocks[0].h, 60)));
      font(12.5, 'bold'); doc.text(`${part.ask.split('.')[0]}. ${LABEL[part.k]}`, L, y); y += 7;
      if (mcq) {
        part.qs.forEach((q, i) => {
          const c = i % 5, x = L + c * (R - L) / 5;
          if (!c) room(LINE);
          font(SIZE); doc.text(`(${roman(i + 1)})`, x + 14, y, {align: 'right'});
          font(SIZE, 'bold'); doc.text(q.a || '–', x + 17, y);
          if (c === 4 || i === part.qs.length - 1) y += LINE + 1;
        });
        if (part.qs.some(q => !q.a)) { room(LINE); put(wrap('– means a past-paper question with no answer available.', R - L), L, y); y += LINE; }
      }
      blocks.forEach((b, i) => {
        room(b.h - 2);
        font(SIZE); doc.text(`(${roman(i + 1)})`, qx - 2, y, {align: 'right'});
        b.ls.forEach(l => { if (b.dots) { font(SIZE); doc.text('•', qx, y); } put(l, qx + (b.dots ? 4 : 0), y); y += l.length * LINE; });
        y += 2;
      });
      y += 4;
    });
  } else p.parts.forEach(part => {
    const blocks = part.qs.map(q => {
      const lines = wrap(q.q, qw), h = lines.length * LINE;
      if (!q.o) return {lines, h: h + (part.k === 'long' || part.k === 'num' ? 2.2 : 1.6)};
      const full = q.o.map(o => wrap(o, 1000)[0].w + 8), most = Math.max(...full);
      const cols = most <= qw / 4 - 2 ? 4 : most <= qw / 2 - 2 ? 2 : 1, cw = qw / cols;
      const opts = q.o.map(o => wrap(o, cw - 8)), rows = [];
      for (let i = 0; i < opts.length; i += cols) rows.push(Math.max(...opts.slice(i, i + cols).map(o => o.length)));
      return {lines, opts, rows, cols, cw, h: h + rows.reduce((a, b) => a + b, 0) * LINE + 2.2};
    });
    room(7 + blocks[0].h);
    font(12.5, 'bold'); doc.text(part.ask, L, y); doc.text(part.sum, R, y, {align: 'right'}); y += 7;
    blocks.forEach((b, i) => {
      room(b.h - 2);
      font(SIZE); doc.text(`(${roman(i + 1)})`, qx - 2, y, {align: 'right'});
      put(b.lines, qx, y);
      if (b.opts) {
        let top = y + b.lines.length * LINE;
        b.opts.forEach((o, j) => {
          const c = j % b.cols, ox = qx + c * b.cw;
          font(SIZE, 'bold'); doc.text(`(${'ABCD'[j]})`, ox, top);
          put(o, ox + 7, top);
          if (c === b.cols - 1) top += b.rows[Math.floor(j / b.cols)] * LINE;
        });
      }
      y += b.h;
    });
    y += 4;
  });
  const pages = doc.getNumberOfPages();
  if (pages > 1) for (let i = 1; i <= pages; i++) { doc.setPage(i); font(9); doc.text(`Page ${i} of ${pages}`, W / 2, 290, {align: 'center'}); }
  doc.setProperties({title: `${COLLEGE}, ${CITY}: ${NAMES[S]} ${title}`});
  return doc;
}
// Slightly smaller text when that saves a sheet of paper.
function pdf(t, key) {
  const a = layout(t, {key});
  if (a.getNumberOfPages() === 1) return a.output('blob');
  const b = layout(t, {key, tight: true});
  return (b.getNumberOfPages() < a.getNumberOfPages() ? b : a).output('blob');
}
const saver = window.claude?.use ? window.claude.use('downloads') : null;
async function savePdf(key) {
  const b = $(key ? 'save-key' : 'save'); b.disabled = true; say('Preparing the PDF…');
  try {
    const data = pdf(await getTools(), key);
    const filename = [NAMES[S], st.title.trim(), niceDate(), key && 'answer key'].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g, ' ') + '.pdf';
    if (saver) {
      const d = await saver;
      if (!d) { say('Saving is not available in this view. Open the page in a computer browser while signed in and try again.'); return; }
      await d.save({filename, data});
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    say(key ? 'Answer key saved. Keep it for the teacher only.' : 'PDF saved. Open it and print.');
  } catch (e) {
    console.error(e);
    say(e?.code === 'declined' ? 'The PDF was not saved.' : e?.code === 'host_unavailable' ? 'This app cannot save files. Open the page in a browser or on a computer.' : 'The PDF could not be saved. Please try again.');
  } finally { b.disabled = false; }
}

/* ---------- events ---------- */
function current() {
  const on = document.querySelector('[data-s][aria-pressed=true]')?.dataset.s;
  if (on) return on;
  // app.js has not drawn yet: work out the subject the way it does.
  let last = ''; try { last = localStorage.getItem('fsd-subject'); } catch {}
  return [location.hash.slice(1).split('-')[0], last].find(s => NAMES[s]) || S;
}
// The page is kept in the address (?make, ?find or nothing for the home page) so that the phone's
// Back button works. A link that names a topic opens the finder.
function where() {
  const v = location.search.slice(1);
  return v === 'make' || v === 'find' ? v : /^#[a-z]+-\d/.test(location.hash) ? 'find' : 'home';
}
let fixed = false; // true where the address cannot be changed, as in some embedded previews
function open(view) {
  const url = view === 'home' ? `${location.pathname}#${current()}` : `?${view}${location.hash}`;
  if (view !== where()) try { history.pushState(null, '', url); } catch { fixed = true; }
  show(view); scrollTo({top: 0, behavior: 'instant'});
  (view === 'home' ? $('home') : $('back')).focus({preventScroll: true});
}
async function show(view, s) {
  const on = view === 'make';
  document.body.classList.toggle('making', on);
  document.body.classList.toggle('home', view === 'home');
  $('tab-find').setAttribute('aria-pressed', !on); $('tab-make').setAttribute('aria-pressed', on);
  if (!on) return;
  S = s || current(); say('');
  const mine = S;
  try {
    const d = await load(S);
    if (mine !== S) return;
    D = d;
    KINDS.forEach(k => { st.items[S] = {...st.items[S], [k]: (st.items[S]?.[k] || []).filter(id => D.by[id]?.k === k)}; });
    form(); sheet(); $('maker').hidden = false;
    getTools().catch(() => {});
  } catch (e) { console.error(e); $('maker').hidden = false; say('The questions could not be loaded. Check your connection and choose the subject again.'); }
}
['make', 'find'].forEach(v => ['tab-', 'go-'].forEach(b => $(b + v).addEventListener('click', () => open(v))));
$('home').addEventListener('click', () => open('home'));
$('back').addEventListener('click', () => $('home').click()); // app.js clears the topic on the same click
// Opening a topic adds a step, so Back returns to the list of topics.
document.addEventListener('click', e => { if (e.target.closest('[data-t]')) try { history.pushState(null, '', location.href); } catch {} }, true);
addEventListener('popstate', () => {
  if (fixed) return;
  const view = where();
  // Going back to the home page keeps the subject that was chosen last.
  if (view === 'home') try { history.replaceState(null, '', `${location.pathname}#${current()}`); } catch {}
  show(view);
});
document.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => { if (document.body.classList.contains('making')) show('make', b.dataset.s); }));

$('chapters').addEventListener('change', e => {
  const boxes = [...$('chapters').querySelectorAll('input')], all = boxes.shift();
  if (e.target === all) boxes.forEach(b => { b.checked = all.checked; });
  else all.checked = boxes.every(b => b.checked);
  st.chapters[S] = boxes.filter(b => b.checked).map(b => b.value);
  if (all.checked) delete st.chapters[S];
  counts(); keep();
});
$('setup').addEventListener('input', e => {
  const [k, f] = e.target.id.split('-');
  if (e.target.name === 'source') { st.source = e.target.value; counts(); keep(); return; }
  if (f && set()[k]) {
    const v = Math.floor(Math.abs(+e.target.value)) || 0;
    set()[k][f] = f === 'n' ? Math.min(v, count(k)) : Math.min(v, 100) || 1;
  } else if (e.target.id === 'time') set().time = e.target.value;
  else if (['title', 'date'].includes(e.target.id)) st[e.target.id] = e.target.value;
  else return;
  keep(); sheet();
});
// Asking for more than there are puts the largest possible number in the box.
$('setup').addEventListener('change', e => {
  const [k, f] = e.target.id.split('-');
  if (f !== 'n' || !D) return;
  const max = count(k), over = +e.target.value > max;
  if (over) e.target.value = max;
  say(over ? `Only ${max} ${lower(k)} available here, so the number was set to ${max}.` : '');
});
$('setup').addEventListener('submit', e => {
  e.preventDefault();
  if (!D) return;
  if (!chapters().length) { say('Choose at least one chapter first.'); return; }
  if (!kinds().some(k => set()[k].n)) { say('Enter how many questions you want.'); return; }
  const few = make(); keep(); sheet();
  say(few.length ? `There are only ${few.join(' and ')} to pick from here, so the paper is shorter than you asked.` : '');
  if (any()) $('result').scrollIntoView({block: 'start'});
});
$('maker').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pick) { if (D) openList(b.dataset.pick); return; }
  if (b.id === 'save' || b.id === 'save-key') { savePdf(b.id === 'save-key'); return; }
  const act = b.dataset.swap || b.dataset.drop; if (!act) return;
  const [k, i] = act.split(' ');
  if (b.dataset.swap) say(swap(k, +i) ? '' : 'No other question of this type is left in the chosen chapters.');
  else { items(k).splice(+i, 1); say(''); }
  keep(); sheet();
  if (b.dataset.swap) document.querySelector(`[data-swap="${act}"]`)?.focus({preventScroll: true});
});
$('pick-list').addEventListener('change', e => {
  const l = items(picking), id = e.target.value, at = l.indexOf(id);
  if (e.target.checked && at < 0) l.push(id); else if (!e.target.checked && at >= 0) l.splice(at, 1);
  picked(); keep(); sheet();
});
$('pick-find').addEventListener('input', e => {
  const t = e.target.value.toLowerCase().trim();
  $('pick-list').querySelectorAll('section').forEach(s => {
    let n = 0;
    s.querySelectorAll('label').forEach(l => { l.hidden = !l.textContent.toLowerCase().includes(t); n += !l.hidden; });
    s.hidden = !n;
  });
});
$('pick-done').addEventListener('click', () => $('pick').close());

show(where());
}
