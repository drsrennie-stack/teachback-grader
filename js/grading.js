// Teach-Back grading logic (from chalkcheck), working on finished transcripts.
// The answer key is loaded from a file the instructor chooses and stays on this computer.

/* ---------- answer key format ----------
{
  "format": "teach-back-key", "version": 1, "course": "BIO 005 Human Physiology",
  "rubric": {
    "sections": { "Lecture": [4 section names], "Lab": [4 section names] },
    "points": [8, 8, 6, 3],            // section 4 is the drawing section, marked by hand
    "zeroRules": ["Earbuds or headphones seen", ...],
    "signature": "Dr. Sharilyn Rennie"
  },
  "questions": [
    { "code": "HT-LEC-A", "unit": "Heart Physiology", "part": "Lecture", "question": "...",
      "points": [ { "section": 1|2|3, "text": "Key point shown to the student", "listenFor": "word,word;word,$UP" } ] }
  ]
}
listenFor: groups separated by ";" must ALL be heard (within three neighbouring lines);
inside a group, words separated by "," are alternatives. $UP, $DOWN and $SAME expand to direction words.
*/

export const DEFAULT_RUBRIC = {
  sections: {
    Lecture: ['Names the right structures and says which way each change goes', 'Explains cause and effect in order', 'Gets the problem right and finishes it', 'Draws on the whiteboard while teaching'],
    Lab: ['Says what happens: which way each result moves, or what is high, low or in range', 'Explains why, using the physiology the experiment shows', 'Gets the prediction or interpretation right and connects it to a real person', 'Draws on the whiteboard while teaching'],
  },
  points: [8, 8, 6, 3],
  zeroRules: ['Earbuds or headphones seen', 'A second screen, phone or tablet used', 'Notes of any kind used', 'An AI tool used', 'Speaking without drawing and teaching'],
  signature: 'Dr. Sharilyn Rennie',
};

/* ---------- direction words and matching ---------- */
const MAC = {
  UP: 'up,rise,rising,rose,increase,higher,high,more,elevat,raise,goes up,bigger,greater,boost',
  DOWN: 'down,fall,falls,fell,drop,decrease,lower,low,less,reduc,declin,smaller,go down',
  SAME: 'same,no change,unchanged,does not change,doesnt change,stays,stay,constant,normal,about the same',
};
export function norm(s) {
  return ' ' + String(s).toLowerCase()
    .replace(/%/g, ' percent ').replace(/[’']/g, '')
    .replace(/(\d)\.(\d)/g, '$1$2')
    .replace(/[^a-z0-9+]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
}
// spoken forms -> the words the key uses
const SPOKEN = [[/ p ?a ?c ?o ?2 | p ?c ?o ?2 | c o 2 | co two /g, ' pco2 co2 carbon dioxide '], [/ h ?c ?o ?3 | bicarb /g, ' hco3 bicarbonate '], [/ h ?(\+|plus) /g, ' hydrogen h '],
  [/ k ?(\+|plus) /g, ' potassium '], [/ na ?(\+|plus) /g, ' sodium '], [/ ca ?2? ?(\+|plus)+ /g, ' calcium '], [/ o ?2 /g, ' oxygen o2 '], [/ fev ?1 | fev one /g, ' fev1 '], [/ a ?v node /g, ' av node '], [/ s ?a node /g, ' sa node ']];
export function normT(s) { let n = norm(s); for (let i = 0; i < 2; i++) SPOKEN.forEach(([re, to]) => { n = n.replace(re, to); }); return n.replace(/\s+/g, ' '); }
function termRe(t) {
  const n = norm(t).trim();
  const whole = n.length <= 2 || /^[0-9 ]+$/.test(n);
  const body = n.split(' ').map((w) => w.replace(/[+]/g, '\\+')).join(' ');
  return { n, re: new RegExp(' ' + body + (whole ? ' ' : ''), '') };
}
function compileGroups(g) {
  return String(g || '').split(';').map((grp) => grp.split(',').flatMap((t) => {
    t = t.trim(); if (!t) return [];
    if (t[0] === '$') { const mac = MAC[t.slice(1).toUpperCase()]; return mac ? mac.split(',').map(termRe) : []; }
    return [termRe(t)];
  })).filter((grp) => grp.length);
}

/* ---------- loading and validating a key ---------- */
export function prepareKey(raw) {
  if (!raw || !Array.isArray(raw.questions) || !raw.questions.length) throw new Error('This file has no questions in it.');
  const rubric = Object.assign({}, DEFAULT_RUBRIC, raw.rubric || {});
  rubric.sections = Object.assign({}, DEFAULT_RUBRIC.sections, (raw.rubric && raw.rubric.sections) || {});
  if (!Array.isArray(rubric.points) || rubric.points.length !== 4) rubric.points = DEFAULT_RUBRIC.points.slice();
  rubric.points = rubric.points.map((n) => Math.max(0, Number(n) || 0));
  if (!Array.isArray(rubric.zeroRules)) rubric.zeroRules = DEFAULT_RUBRIC.zeroRules.slice();
  const questions = raw.questions.map((q, i) => {
    const code = String(q.code || '').trim().toUpperCase();
    if (!code) throw new Error(`Question ${i + 1} has no code.`);
    const part = String(q.part || 'Lecture').trim();
    if (!rubric.sections[part]) rubric.sections[part] = rubric.sections.Lecture.slice();
    return {
      code, unit: String(q.unit || 'Questions').trim(), part, question: String(q.question || '').trim(),
      points: (q.points || []).map((p) => ({
        section: Math.min(3, Math.max(1, parseInt(p.section, 10) || 1)),
        text: String(p.text || '').trim(),
        listenFor: String(p.listenFor || ''),
        G: compileGroups(p.listenFor),
      })).filter((p) => p.text),
    };
  });
  const seen = new Set();
  for (const q of questions) { if (seen.has(q.code)) throw new Error(`The code ${q.code} is used twice.`); seen.add(q.code); }
  return { format: 'teach-back-key', version: 1, course: String(raw.course || '').trim(), rubric, questions };
}
export function serializeKey(key) {
  return {
    format: 'teach-back-key', version: 1, course: key.course, rubric: key.rubric,
    questions: key.questions.map((q) => ({ code: q.code, unit: q.unit, part: q.part, question: q.question, points: q.points.map((p) => ({ section: p.section, text: p.text, listenFor: p.listenFor })) })),
  };
}

/* ---------- spreadsheet (CSV) version of the key ---------- */
export const CSV_HEADER = ['Code', 'Unit', 'Part', 'Question', 'Rubric section (1, 2 or 3)', 'Key point', 'Listen for'];
export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}
export function keyFromCSV(text, rubric, course) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('The spreadsheet needs a header row and at least one key point.');
  const h = rows[0].map((x) => x.trim().toLowerCase());
  const col = (name) => h.findIndex((x) => x.startsWith(name));
  const ci = { code: col('code'), unit: col('unit'), part: col('part'), question: col('question'), section: col('rubric'), text: col('key point'), listen: col('listen') };
  if (ci.code < 0 || ci.text < 0) throw new Error('The header row must include at least "Code" and "Key point" columns. Download the template to see the layout.');
  const byCode = new Map();
  for (const r of rows.slice(1)) {
    const code = (r[ci.code] || '').trim().toUpperCase();
    if (!code) continue;
    if (!byCode.has(code)) byCode.set(code, { code, unit: ci.unit >= 0 ? r[ci.unit] : '', part: ci.part >= 0 ? r[ci.part] : 'Lecture', question: ci.question >= 0 ? r[ci.question] : '', points: [] });
    const q = byCode.get(code);
    if (!q.question && ci.question >= 0 && r[ci.question]) q.question = r[ci.question];
    const text = (r[ci.text] || '').trim();
    if (text) q.points.push({ section: ci.section >= 0 ? r[ci.section] : 1, text, listenFor: ci.listen >= 0 ? r[ci.listen] : '' });
  }
  return prepareKey({ course: course || '', rubric, questions: [...byCode.values()] });
}
const csvCell = (v) => { v = String(v == null ? '' : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
export const toCSV = (rows) => '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
export function keyToCSV(key) {
  const rows = [CSV_HEADER];
  for (const q of key.questions) q.points.forEach((p, i) => rows.push([q.code, q.unit, q.part, i === 0 ? q.question : '', p.section, p.text, p.listenFor]));
  return toCSV(rows);
}
export function templateCSV() {
  // A made-up example so the layout is clear. Replace these rows with your own questions.
  return toCSV([CSV_HEADER,
    ['EX-LEC-A', 'Example unit', 'Lecture', 'Blood pressure suddenly falls. Explain how the baroreceptor reflex responds.', 1, 'Baroreceptors in the carotid sinus and aortic arch fire less', 'baroreceptor;fire,firing,signal;$DOWN'],
    ['EX-LEC-A', '', '', '', 2, 'The cardiovascular center in the medulla raises sympathetic and lowers parasympathetic output', 'medulla,cardiovascular center;sympath'],
    ['EX-LEC-A', '', '', '', 3, 'Heart rate, contractility and vasoconstriction rise, so blood pressure comes back up', 'heart rate,contractility,vasoconstrict;$UP'],
  ]);
}

/* ---------- matching a transcript ---------- */
// lines: [{ s, text }] in time order. Returns evidence for each key point.
export function matchQuestion(q, lines) {
  const N = lines.map((l) => normT(l.text));
  const win = (i) => (N[i - 1] || '') + (N[i] || '') + (N[i + 1] || '');
  return q.points.map((p) => {
    if (!p.G.length) return null;
    for (let i = 0; i < N.length; i++) {
      const w = win(i);
      if (!p.G.every((grp) => grp.some((t) => t.re.test(w)))) continue;
      let at = i;
      for (const j of [i, i - 1, i + 1]) if (N[j] && p.G[0].some((t) => t.re.test(N[j]))) { at = j; break; }
      return { i: at, terms: p.G.flatMap((grp) => grp.filter((t) => t.re.test(w)).map((t) => t.n)) };
    }
    return null;
  });
}

/* ---------- scoring ---------- */
export function freshGrade(q, rubric) {
  return {
    code: q ? q.code : '', mark: q ? q.points.map(() => null) : [], manual: q ? q.points.map(() => false) : [],
    errs: [], draw: 'all', zero: rubric.zeroRules.map(() => false), cmt: [null, null, null, null], cmtEdited: [false, false, false, false],
    overall: '', overallAuto: '', overallEdited: false, replies: {}, showAnswer: false, showGuide: true, notes: [], showPts: true, total: null,
  };
}
export const val = (m) => (m === 'y' || m === 'auto' ? 1 : m === 'h' ? 0.5 : 0);
const r1 = (x) => Math.round(x * 10) / 10;
const r5 = (x) => Math.round(x * 2) / 2;
export function applyAuto(q, g, ev) {
  q.points.forEach((p, n) => { if (!g.manual[n]) g.mark[n] = ev[n] ? 'auto' : null; });
}
export function scores(q, g, rubric) {
  const W = rubric.points;
  const sc = [0, 0, 0, 0], items = [[], [], []];
  if (!q) return { sc, items, total: 0, max: W.reduce((a, b) => a + b, 0) };
  q.points.forEach((p, n) => items[p.section - 1].push(n));
  const all = q.points.map((p, n) => n);
  const frac = (list) => { const L = list.length ? list : all; return L.length ? L.reduce((a, n) => a + val(g.mark[n]), 0) / L.length : 0; };
  sc[0] = W[0] * frac(items[0]);
  sc[1] = W[1] * frac(items[1]);
  sc[2] = Math.max(0, W[2] * frac(items[2]) - g.errs.length);
  sc[3] = g.draw === 'all' ? W[3] : g.draw === 'some' ? W[3] / 2 : 0;
  let total = r5(sc.reduce((a, b) => a + b, 0));
  if (g.zero.some(Boolean)) total = 0;
  return { sc: sc.map(r1), items, total, max: W.reduce((a, b) => a + b, 0) };
}

/* ---------- turning key points and rubric wording into "you" sentences ---------- */
const VERBS = { names: ['named', 'name'], says: ['said', 'say'], explains: ['explained', 'explain'], gives: ['gave', 'give'], lists: ['listed', 'list'], identifies: ['identified', 'identify'], describes: ['described', 'describe'], states: ['stated', 'state'], connects: ['connected', 'connect'], links: ['linked', 'link'], predicts: ['predicted', 'predict'], uses: ['used', 'use'], compares: ['compared', 'compare'], interprets: ['interpreted', 'interpret'], calculates: ['calculated', 'calculate'], shows: ['showed', 'show'], recognizes: ['recognized', 'recognize'], relates: ['related', 'relate'], gets: ['got', 'get'], draws: ['drew', 'draw'], finishes: ['finished', 'finish'], defines: ['defined', 'define'], traces: ['traced', 'trace'], applies: ['applied', 'apply'], includes: ['included', 'include'], mentions: ['mentioned', 'mention'], walks: ['walked', 'walk'] };
const VERB_RE = new RegExp('\\b(' + Object.keys(VERBS).join('|') + ')\\b', 'gi');
const lc1 = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const tidy = (t) => String(t).trim().replace(/\s*\((any|at least|either|one of|both)\b[^)]*\)/gi, '').replace(/\.$/, '');
const startsWithVerb = (t) => Object.prototype.hasOwnProperty.call(VERBS, t.split(/\s+/)[0].toLowerCase());
const verbs = (t, k) => t.replace(VERB_RE, (m) => VERBS[m.toLowerCase()][k]);
/** "you named two fixes" / "you explained preload" / "you explained that venous return rises" */
export function youDid(text) {
  const t = tidy(text);
  if (startsWithVerb(t)) return 'you ' + lc1(verbs(t, 0));
  const i = t.indexOf(':');
  if (i > 0 && i < 45) return 'you explained ' + lc1(t.slice(0, i).trim());
  return 'you explained that ' + lc1(t);
}
/** "name two fixes" / "explain preload" / "explain that venous return rises" */
export function youNeed(text) {
  const t = tidy(text);
  if (startsWithVerb(t)) return lc1(verbs(t, 1));
  const i = t.indexOf(':');
  if (i > 0 && i < 45) return 'explain ' + lc1(t.slice(0, i).trim());
  return 'explain that ' + lc1(t);
}
const secDid = (name) => { const t = tidy(name); const i = t.indexOf(':'); return lc1(verbs(i > 0 ? t.slice(0, i) : t, 0)); };

/* ---------- comments in plain student language ---------- */
export function autoComment(q, g, row, items) {
  if (row === 3) return g.draw === 'all' ? 'Full credit. You drew the whole time you taught.' : g.draw === 'some' ? 'You drew for part of the time. Keep drawing the whole way through; it is part of the grade.' : 'No drawing was seen. Drawing on the whiteboard while you teach is part of the grade.';
  const own = items.length > 0;
  const list = own ? items : q.points.map((p, n) => n);
  const got = list.filter((n) => val(g.mark[n]) === 1), part = list.filter((n) => g.mark[n] === 'h'), miss = list.filter((n) => val(g.mark[n]) === 0);
  const errs = row === 2 ? g.errs.length : 0;
  const bits = [];
  if (!own) {
    bits.push(!miss.length && !part.length ? 'Full credit.' : 'This part is scored across your whole answer, so the ideas you missed below cost points here too.');
  } else if (!miss.length && !part.length) {
    bits.push(errs ? 'You covered every key idea here.' : 'Full credit. Nicely done.');
  } else if (!got.length && !part.length) {
    bits.push('This part was missing. Review it before your next Teach-Back.');
  } else {
    if (!g.showPts) bits.push('You covered ' + got.length + ' of ' + list.length + ' key ideas here.');
    else bits.push(got.length ? 'Good start.' : 'You have the beginning of this.');
    if (part.length) bits.push('A half-finished idea earns half credit, so carry each step through to its result.');
    if (miss.length) bits.push(miss.length === 1 ? 'Review the idea you missed before your next Teach-Back.' : 'Review the ideas you missed before your next Teach-Back.');
  }
  if (errs) bits.push(errs === 1 ? 'One statement was not correct, and each one takes off a point. Check each fact as you teach.' : errs + ' statements were not correct, and each one takes off a point. Check each fact as you teach.');
  return bits.join(' ');
}

/* ---------- personal overall comment ---------- */
const TIPS = [
  'name each structure and say which way each value changes (rises, falls or stays the same)',
  'walk through the steps in order and link each cause to its effect',
  'work the problem all the way to the end and check each statement against the physiology',
  'keep drawing on the whiteboard the whole time you teach',
];
const lc = (t) => { t = String(t).trim().replace(/\.$/, ''); return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t; };
const listAnd = (a) => a.length < 2 ? (a[0] || '') : a.length === 2 ? a[0] + ' and ' + a[1] : a.slice(0, -1).join(', ') + ', and ' + a[a.length - 1];
const listJoin = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join('; ') + '; and ' + a[a.length - 1];
const clip = (t, n = 150) => { t = String(t).trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; };

/** Lines where the student seems to speak to the instructor: questions, doubts, problems, remarks. */
const REMARK = /\b(is (that|this|it) (right|correct|ok(ay)?)|am i (right|correct)|did i (do|get|say|explain|miss)|was i (right|supposed)|should i|do you (want|think|know)|can you|could you|would you|i('m| am| was) (not sure|unsure|confused|wondering)|i wasn'?t sure|not sure (if|whether|about)|i (don'?t|didn'?t) (really )?(know|understand|get|remember)|i (wonder|was wondering)|let me know|any (feedback|tips|advice)|hopefully (that|this|i)|i hope (that|this|i)|i (forgot|messed up|struggled|had (a hard time|trouble))|i'?m sorry|sorry (about|for|if)|(dr\.?|doctor|professor) rennie|my (camera|mic|microphone|audio|board|whiteboard|internet|connection|marker)|confus(ing|ed)|(this|that|it) was (really )?(hard|difficult|tricky)|i (really )?(liked|enjoyed|love|loved) (this|that|learning)|question for you|i have a question)\b/i;
const sentences = (t) => (String(t).replace(/\b(Dr|Mr|Mrs|Ms|Prof)\./g, '$1\u2024').match(/[^.?!]+[.?!]*/g) || []).map((x) => x.replace(/\u2024/g, '.').trim()).filter(Boolean);
const label = (t) => { const i = t.indexOf(':'); return lc(i > 0 && i < 45 ? t.slice(0, i) : t); };
// the sentence of an evidence line that holds the matched words
function bestSentence(text, terms) {
  const S = sentences(text);
  if (S.length < 2) return text;
  let best = S[0], hit = -1;
  S.forEach((x) => { const n = normT(x); const h = (terms || []).filter((t) => n.includes(normT(t))).length; if (h > hit) { hit = h; best = x; } });
  return best;
}
export function detectRemarks(lines) {
  const out = [];
  lines.forEach((l, li) => {
    if (l.s == null) return;
    const parts = sentences(l.text);
    parts.forEach((t) => {
      t = t.trim();
      if (t.length < 8 || !REMARK.test(t)) return;
      out.push({ id: li + ':' + t.slice(0, 24).toLowerCase(), s: l.s, text: t, question: /\?\s*$/.test(t) || /^(is|am|did|was|should|do|can|could|would)\b/i.test(t) });
    });
  });
  return out;
}

/** Overall comment written from the marks, the evidence lines and the instructor's replies. */
export function overallDraft(q, g, rubric, ev, remarks, fmt) {
  const { sc, items } = scores(q, g, rubric);
  const W = rubric.points;
  const names = rubric.sections[q.part] || rubric.sections.Lecture;
  const paras = [];
  const replied = (remarks || []).filter((r) => (g.replies && g.replies[r.id] || '').trim());
  const replyText = replied.map((r) => (r.question ? 'You asked, ' : 'You said, ') + '"' + clip(r.text, 160) + '" ' + g.replies[r.id].trim()).join('\n');
  if (g.zero.some(Boolean)) {
    paras.push('This Teach-Back earns a zero because of the following: ' + rubric.zeroRules.filter((z, i) => g.zero[i]).map(lc).join('; ') + '. Please review the Teach-Back rules before your next one.');
    if (replyText) paras.push(replyText);
    return paras.join('\n\n');
  }
  const all = q.points.map((p, n) => n);
  const got = all.filter((n) => val(g.mark[n]) === 1).length;
  const total = r5(sc.reduce((a, b) => a + b, 0)), max = W.reduce((a, b) => a + b, 0);
  const pct = max ? total / max : 0;
  const frac = [0, 1, 2, 3].map((r) => (W[r] ? sc[r] / W[r] : 1));
  const full = [0, 1, 2, 3].filter((r) => W[r] && frac[r] >= 1);
  if (full.length === 4) {
    paras.push('Full credit on every part of the rubric. You explained the key ideas clearly, in order, and you drew the whole time. Keep teaching it this way.');
  } else {
    const open = pct >= 0.9 ? 'This is a strong Teach-Back.' : pct >= 0.75 ? 'This is a solid Teach-Back.' : pct >= 0.5 ? 'You have a good start here, but some key ideas are missing.' : 'This Teach-Back is missing several key ideas, but the problems are fixable.';
    const p1 = [open, 'You explained ' + got + ' of ' + all.length + ' key ideas fully.'];
    if (full.length) p1.push('You earned full credit in ' + listAnd(full.map((r) => 'Section ' + (r + 1) + ' (you ' + secDid(names[r]) + ')')) + '.');
    paras.push(p1.join(' '));
    const lossBy = [0, 1, 2, 3].map((r) => W[r] - sc[r]);
    const worst = lossBy.indexOf(Math.max(...lossBy));
    const ask = lc1(verbs(tidy(names[worst]).split(':')[0], 1));
    paras.push('You lost the most points in Section ' + (worst + 1) + ', which asks you to ' + ask + '. For your next Teach-Back, ' + TIPS[worst] + '. ' + (pct >= 0.75 ? 'You are close to full credit.' : 'With these changes, your next Teach-Back can score much higher.') + ' The best way to prepare is to study the material until you understand it well enough to teach it, not to practice an answer to one question.');
  }
  if (replyText) paras.push(replyText);
  return paras.join('\n\n');
}

/* ---------- what full credit looks like, section by section, in plain words ---------- */
const IONS = [[/\bNa\+/g, 'sodium (Na+)'], [/\bK\+/g, 'potassium (K+)'], [/\bCa2\+/g, 'calcium (Ca2+)'], [/\bCl-/g, 'chloride (Cl-)'], [/\bH\+/g, 'hydrogen ions (H+)'], [/\bHCO3-/g, 'bicarbonate (HCO3-)']];
function friendly(t) {
  t = String(t).trim().replace(/\.$/, '');
  const i = t.indexOf(':');
  if (i > 0 && i < 45) t = t.slice(0, i) + ', meaning ' + lc(t.slice(i + 1).trim());   // "Funny current: HCN..." -> "Funny current, meaning HCN..."
  t = t.replace(/;\s*/g, ', and ');
  for (const [re, to] of IONS) { let first = true; t = t.replace(re, (m) => (first ? ((first = false), to) : m)); }
  return t[0].toUpperCase() + t.slice(1) + '.';
}
const ORDER = ['First', 'Next', 'Then', 'After that', 'Also'];
export function fullCredit(q, rubric, items) {
  const names = rubric.sections[q.part] || rubric.sections.Lecture;
  const W = rubric.points;
  const out = [];
  for (let r = 0; r < 4; r++) {
    if (!W[r]) continue;
    const head = names[r] + ' (' + W[r] + ' points)';
    if (r === 3) { out.push({ head, text: 'Draw on the whiteboard the whole time you teach. Build the diagram step by step as you explain each part, so the drawing and your words tell the same story.' }); continue; }
    const list = items[r] || [];
    if (!list.length) { out.push({ head, text: 'Use the key ideas in the other sections, and as you explain them, ' + TIPS[r] + '.' }); continue; }
    const steps = list.map((n, k) => {
      const f = friendly(q.points[n].text);
      if (list.length === 1) return f;
      const w = k === list.length - 1 ? 'Finally' : ORDER[Math.min(k, ORDER.length - 1)];
      return w + ', ' + (/^[A-Z][a-z]/.test(f) ? f[0].toLowerCase() + f.slice(1) : f);
    });
    const lead = r === 2 ? 'To get every point here, work the problem through to the end without any incorrect statements:' : 'To get every point here, explain these ideas in this order:';
    out.push({ head, text: lead + ' ' + steps.join(' ') });
  }
  return out;
}

/** Same structure as fullCredit, but general: how many ideas each section needs, what the student got, topic hints only. */
export function creditGuide(q, g, rubric, items) {
  const names = rubric.sections[q.part] || rubric.sections.Lecture;
  const W = rubric.points;
  const { sc } = scores(q, g, rubric);
  const out = [];
  for (let r = 0; r < 4; r++) {
    if (!W[r] || sc[r] >= W[r]) continue;
    const head = 'Section ' + (r + 1) + ': ' + names[r];
    if (r === 3) { out.push({ head, text: 'Draw on the whiteboard the whole time you teach, building the diagram as you explain each step.' }); continue; }
    const list = items[r] || [];
    let t = list.length ? 'A full-credit answer covers ' + (list.length === 1 ? 'one key idea' : list.length + ' key ideas') + ' here' + (r === 2 ? ', with no incorrect statements' : '') + '. ' : '';
    t += TIPS[r][0].toUpperCase() + TIPS[r].slice(1) + '.';
    out.push({ head, text: t });
  }
  return out;
}

/* ---------- feedback report ---------- */
export function report(q, g, rubric) {
  const { sc, items, total, max } = scores(q, g, rubric);
  const rows = rubric.sections[q.part] || rubric.sections.Lecture;
  const secs = rows.map((name, r) => {
    const lines = [];
    if (r < 3 && g.showPts) (items[r] || []).forEach((n) => { const m = g.mark[n]; lines.push({ sym: val(m) === 1 ? 'y' : m === 'h' ? 'h' : 'n', text: tidy(q.points[n].text) }); });
    if (r === 2) g.errs.forEach((x) => lines.push({ sym: 'x', text: x.replace(/\.$/, '') }));
    if (r === 3) lines.push({ sym: g.draw === 'all' ? 'y' : g.draw === 'some' ? 'h' : 'n', text: g.draw === 'all' ? 'Drew the whole time you taught' : g.draw === 'some' ? 'Drew for part of the time' : 'No drawing seen' });
    const cmt = g.cmtEdited[r] ? g.cmt[r] : autoComment(q, g, r, items[r] || []);
    return { name, pts: sc[r], max: rubric.points[r], lines, cmt: (cmt || '').trim() };
  });
  return { title: q.part + ' Teach-Back (' + q.code + ')', unit: q.unit, q: q.question, total, max, zero: g.zero.some(Boolean) ? rubric.zeroRules.filter((z, i) => g.zero[i]) : [], secs, fullCredit: g.showAnswer === true ? fullCredit(q, rubric, items) : [], guide: g.showGuide === false ? [] : creditGuide(q, g, rubric, items), overall: ((g.overallEdited || (g.overall && g.overallAuto == null) ? g.overall : g.overallAuto) || '').trim(), signature: rubric.signature || '' };
}
const SYM = { y: '✓', h: '½', n: '✗', x: '✗' };
export const GROUPS = [['y', 'Earned credit'], ['h', 'Half credit'], ['n', 'Missed'], ['x', 'Not correct (1 point off each)']];
export function reportText(R) {
  let t = R.unit + ', ' + R.title + '\nScore: ' + R.total + ' / ' + R.max + '\n';
  if (R.zero.length) t += 'This Teach-Back earns a zero: ' + R.zero.join('; ').toLowerCase() + '.\n';
  if (R.overall) t += '\n' + R.overall + '\n';
  R.secs.forEach((s, i) => {
    t += '\nSection ' + (i + 1) + '. ' + s.name + ': ' + s.pts + ' / ' + s.max + '\n';
    GROUPS.forEach(([k, label]) => {
      const L = s.lines.filter((l) => l.sym === k);
      if (L.length) t += label + ':\n' + L.map((l) => '  ' + SYM[k] + ' ' + l.text + '\n').join('');
    });
    if (s.cmt) t += s.cmt + '\n';
  });
  if (R.guide && R.guide.length) t += '\nHow to earn full credit next time\n' + R.guide.map((x) => x.head + '\n  ' + x.text + '\n').join('');
  if (R.fullCredit && R.fullCredit.length) t += '\nWhat a full-credit Teach-Back looks like\n' + R.fullCredit.map((x) => '\n' + x.head + '\n' + x.text + '\n').join('');
  return t + (R.signature ? '\n' + R.signature : '');
}

/* ---------- PDF (jsPDF, loaded only when needed) ---------- */
const JSPDF_URL = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js';
let jspdfP = null;
function loadJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  if (!jspdfP) {
    jspdfP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = JSPDF_URL; s.onload = () => res(window.jspdf); s.onerror = () => { jspdfP = null; rej(new Error('The PDF tool could not load. Check the internet connection.')); };
      document.head.appendChild(s);
    });
  }
  return jspdfP;
}
const ascii = (s) => String(s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/…/g, '...').replace(/·/g, '-');
function icon(doc, sym, x, y) {
  doc.setLineWidth(0.6); doc.setDrawColor(0);
  doc.rect(x, y - 9, 11, 11);
  if (sym === 'y') { doc.setLineWidth(1.4); doc.line(x + 2.2, y - 3.6, x + 4.6, y - 1.2); doc.line(x + 4.6, y - 1.2, x + 9, y - 7); }
  else if (sym === 'n') { doc.setLineWidth(1.2); doc.line(x + 2.5, y - 6.5, x + 8.5, y - 0.5); doc.line(x + 8.5, y - 6.5, x + 2.5, y - 0.5); }
  else { doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text('1/2', x + 0.8, y - 1.2); }
}
export async function reportPDF(R, course) {
  const { jsPDF } = await loadJsPDF();
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const M = 54, Wd = 612 - 2 * M; let y = M;
  const need = (h) => { if (y + h > 792 - M) { doc.addPage(); y = M; } };
  const para = (txt, size, style, indent) => { doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); const L = doc.splitTextToSize(ascii(txt), Wd - (indent || 0)); L.forEach((l) => { need(size * 1.35); doc.text(l, M + (indent || 0), y); y += size * 1.35; }); };
  doc.setTextColor(0);
  para((course ? course + '  -  ' : '') + R.unit, 9, 'bold');
  y += 10; para(R.title, 18, 'bold'); y += 2;
  if (R.q) { para('Question: ' + R.q, 10, 'normal'); y += 6; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(22); need(30); doc.text('Score: ' + R.total + ' / ' + R.max, M, y + 6); y += 24;
  if (R.zero.length) para('This Teach-Back earns a zero: ' + R.zero.join('; ').toLowerCase() + '.', 11, 'bold');
  if (R.overall) { R.overall.split(/\n\s*\n/).forEach((p) => { y += 6; para(p, 11, 'normal'); }); }
  R.secs.forEach((s, i) => {
    y += 18; need(40); doc.setLineWidth(0.5); doc.setDrawColor(150); doc.line(M, y - 12, M + Wd, y - 12);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
    const head = doc.splitTextToSize(ascii('Section ' + (i + 1) + '. ' + s.name), Wd - 70);
    head.forEach((l, k) => { need(16); doc.text(l, M, y); if (k === 0) doc.text(s.pts + ' / ' + s.max, M + Wd, y, { align: 'right' }); y += 16; });
    GROUPS.forEach(([key, label]) => {
      const L0 = s.lines.filter((l) => l.sym === key);
      if (!L0.length) return;
      para(label, 10, 'bold'); y += 1;
      L0.forEach((l) => {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
        const L = doc.splitTextToSize(ascii(l.text), Wd - 20);
        need(L.length * 14 + 2); icon(doc, l.sym === 'x' ? 'n' : l.sym, M, y);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
        L.forEach((t) => { doc.text(t, M + 18, y); y += 14; });
      });
      y += 3;
    });
    if (s.cmt) { y += 2; para(s.cmt, 10.5, 'italic'); }
  });
  if (R.guide && R.guide.length) { y += 16; para('How to earn full credit next time', 12, 'bold'); R.guide.forEach((x) => { y += 4; para(x.head, 10.5, 'bold'); para(x.text, 10.5, 'normal'); }); }
  if (R.fullCredit && R.fullCredit.length) { y += 14; para('What a full-credit Teach-Back looks like', 12, 'bold'); R.fullCredit.forEach((x) => { y += 6; para(x.head, 10.5, 'bold'); para(x.text, 10.5, 'normal'); }); }
  if (R.signature) { y += 14; para(R.signature, 11, 'bold'); }
  return doc.output('blob');
}

/* ---------- find a question code in a file name ---------- */
export function codeFromName(name, key) {
  if (!key) return '';
  const up = String(name).toUpperCase();
  let best = '';
  for (const q of key.questions) {
    const parts = q.code.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    if (!parts.length) continue;
    const re = new RegExp('(^|[^A-Z0-9])' + parts.join('[^A-Z0-9]*') + '($|[^A-Z0-9])');
    if (re.test(up) && q.code.length > best.length) best = q.code;
  }
  return best;
}
