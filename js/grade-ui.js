// Teach-Back Review: grading panel and answer-key card.
// The answer key is loaded from a file the instructor picks and is saved only in this browser.
import {
  DEFAULT_RUBRIC, prepareKey, serializeKey, keyFromCSV, keyToCSV, templateCSV, toCSV,
  matchQuestion, freshGrade, applyAuto, scores, autoComment, report, reportText, reportPDF, codeFromName, val,
  detectRemarks, overallDraft, normT,
} from './grading.js';

let key = null;
let ctx = null;          // helpers handed in by app.js
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function hasKey() { return !!key; }

/* ---------------- answer key card ---------------- */
export async function initGrading(c) {
  ctx = c;
  try { const raw = await ctx.store.getMeta('key'); if (raw) key = prepareKey(raw); } catch (e) { console.warn('No saved key', e); }
  $('keyInput').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) await loadKeyFile(f);
  });
  $('templateBtn').addEventListener('click', () => ctx.download(new Blob([templateCSV()], { type: 'text/csv;charset=utf-8' }), 'teach-back-answer-key-template.csv'));
  $('keyCsvBtn').addEventListener('click', () => { if (key) ctx.download(new Blob([keyToCSV(key)], { type: 'text/csv;charset=utf-8' }), fileStem() + '.csv'); });
  $('keyJsonBtn').addEventListener('click', () => { if (key) ctx.download(new Blob([JSON.stringify(serializeKey(key), null, 1)], { type: 'application/json' }), fileStem() + '.json'); });
  $('keyRemoveBtn').addEventListener('click', async () => {
    if (!key || !confirm('Remove the answer key from this computer? Grades you already gave stay with each submission. You can load the key file again any time.')) return;
    key = null;
    try { await ctx.store.deleteMeta('key'); } catch (e) { /* storage off */ }
    renderKeyCard(); ctx.refresh();
    ctx.toast('The answer key was removed from this browser.');
  });
  $('zeroRulesIn').addEventListener('change', () => {
    if (!key) return;
    const old = key.rubric.zeroRules;
    key.rubric.zeroRules = $('zeroRulesIn').value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    // keep existing ticks lined up with rules that did not change
    for (const s of ctx.subs()) {
      if (!s.grade) continue;
      s.grade.zero = key.rubric.zeroRules.map((r) => { const i = old.indexOf(r); return i >= 0 ? !!s.grade.zero[i] : false; });
      ctx.save(s);
    }
    saveKey(); ctx.refresh();
  });
  $('sigIn').addEventListener('change', () => { if (!key) return; key.rubric.signature = $('sigIn').value.trim(); saveKey(); ctx.refresh(); });
  renderKeyCard();
}

function fileStem() { return ((key.course || 'teach-back') + ' answer key').replace(/[\\/:*?"<>|]+/g, '-'); }
function saveKey() { return ctx.store.putMeta('key', serializeKey(key)).catch(() => ctx.toast('The key is loaded for now but could not be saved in this browser.')); }

async function loadKeyFile(f) {
  if (key && !confirm(`Replace the answer key that is loaded now (${key.questions.length} questions) with ${f.name}? Grades you already gave stay with each submission.`)) return;
  try {
    const text = await f.text();
    let next;
    if (/\.csv$/i.test(f.name) || (!/^\s*[{[]/.test(text) && text.includes(','))) {
      next = keyFromCSV(text, key ? key.rubric : DEFAULT_RUBRIC, key ? key.course : f.name.replace(/\.[^.]+$/, '').replace(/answer key|template/ig, '').trim());
    } else {
      next = prepareKey(JSON.parse(text));
    }
    key = next;
    await saveKey();
    renderKeyCard(); ctx.refresh();
    ctx.toast(`Answer key loaded: ${key.questions.length} question${key.questions.length === 1 ? '' : 's'}.`);
  } catch (e) {
    $('keyStatus').textContent = 'That file could not be used. ' + (e instanceof SyntaxError ? 'It is not a valid key file.' : e.message);
  }
}

function renderKeyCard() {
  const st = $('keyStatus');
  ['keyCsvBtn', 'keyJsonBtn', 'keyRemoveBtn', 'zeroRulesIn', 'sigIn'].forEach((id) => { $(id).disabled = !key; });
  const grid = $('ptsGrid');
  grid.innerHTML = '';
  if (!key) {
    st.textContent = 'No answer key loaded yet.';
    $('zeroRulesIn').value = DEFAULT_RUBRIC.zeroRules.join('\n');
    $('sigIn').value = DEFAULT_RUBRIC.signature;
    return;
  }
  const units = new Set(key.questions.map((q) => q.unit)).size;
  st.textContent = `${key.course ? key.course + ': ' : ''}${key.questions.length} question${key.questions.length === 1 ? '' : 's'} in ${units} unit${units === 1 ? '' : 's'}. Saved in this browser only.`;
  $('zeroRulesIn').value = key.rubric.zeroRules.join('\n');
  $('sigIn').value = key.rubric.signature || '';
  const names = key.rubric.sections.Lecture;
  key.rubric.points.forEach((p, i) => {
    const wrap = document.createElement('div');
    wrap.className = 'field pts-field';
    wrap.innerHTML = `<label for="pts${i}">Section ${i + 1} points</label><input type="number" min="0" max="100" step="0.5" id="pts${i}" class="plain" value="${esc(p)}"><span class="help">${esc(names[i] || '')}</span>`;
    wrap.querySelector('input').addEventListener('change', (e) => {
      key.rubric.points[i] = Math.max(0, Number(e.target.value) || 0);
      saveKey(); ctx.refresh();
    });
    grid.appendChild(wrap);
  });
}

/* ---------------- per-submission grading ---------------- */
function linesFor(sub) {
  const out = sub.segments.map((seg) => ({ s: seg.start, text: ctx.curText(sub, seg) }));
  (sub.grade && sub.grade.notes || []).forEach((n) => out.push({ s: null, text: n }));
  return out;
}
function questionFor(sub) { return key && sub.grade ? key.questions.find((q) => q.code === sub.grade.code) || null : null; }

function ensureGrade(sub) {
  if (sub.grade) {
    // a changed key can change the number of points: keep marks lined up by count
    const q = questionFor(sub);
    if (q && sub.grade.mark.length !== q.points.length) {
      sub.grade.mark = q.points.map((p, i) => sub.grade.mark[i] ?? null);
      sub.grade.manual = q.points.map((p, i) => !!sub.grade.manual[i]);
    }
    if (key && sub.grade.zero.length !== key.rubric.zeroRules.length) sub.grade.zero = key.rubric.zeroRules.map((r, i) => !!sub.grade.zero[i]);
    if (sub.grade.overallEdited == null) sub.grade.overallEdited = !!(sub.grade.overall || '').trim();
    if (!sub.grade.replies) sub.grade.replies = {};
    return sub.grade;
  }
  const code = codeFromName(sub.name, key);
  const q = key.questions.find((x) => x.code === code) || null;
  sub.grade = freshGrade(q, key.rubric);
  sub.grade.detected = !!q;
  return sub.grade;
}

/** Score text for the queue, or '' when not graded. */
export function gradeSummary(sub) {
  if (!sub.grade || sub.grade.total == null || !sub.grade.code) return '';
  return `Graded ${sub.grade.total} / ${sub.grade.max}`;
}

function evaluate(sub) {
  const g = sub.grade, q = questionFor(sub);
  if (!q) { g.total = null; return { q: null, ev: [], sc: null }; }
  const lines = linesFor(sub);
  const evRaw = matchQuestion(q, lines);
  applyAuto(q, g, evRaw);
  const sc = scores(q, g, key.rubric);
  g.total = sc.total; g.max = sc.max;
  const ev = evRaw.map((e) => (e ? { ...e, line: lines[e.i] } : null));
  const remarks = detectRemarks(lines).map((r) => ({ ...r, hint: hintFor(q, r.text) }));
  g.overallAuto = overallDraft(q, g, key.rubric, ev, remarks, ctx.fmt);
  return { q, ev, sc, remarks };
}

// a key point that shares words with what the student asked, as a starting point for the reply
function hintFor(q, text) {
  const n = normT(text);
  let best = null, bestHits = 0;
  q.points.forEach((p) => {
    const hits = p.G.flat().filter((t) => t.re.test(n)).length;
    if (hits > bestHits) { best = p.text; bestHits = hits; }
  });
  return best;
}

export function renderGrade(sub, host) {
  const active = document.activeElement && host.contains(document.activeElement) ? document.activeElement.id : null;
  host.innerHTML = '';
  if (!key) {
    host.innerHTML = `<div class="g-empty"><h3>Load your answer key to start grading</h3>
      <p>Use <strong>Answer key and rubric</strong> on the left to load your key file (JSON) or a spreadsheet saved as CSV. The key stays on this computer.</p>
      <button type="button" class="btn btn-primary" id="gGoKey">Go to the answer key</button></div>`;
    $('gGoKey').addEventListener('click', () => { const l = document.querySelector('label[for="keyInput"]'); l.scrollIntoView({ block: 'center' }); $('keyInput').focus(); });
    return;
  }
  if (sub.status !== 'done') { host.innerHTML = '<p class="g-empty">Grading opens when this transcript is finished.</p>'; return; }
  const g = ensureGrade(sub);
  const { q, ev, sc, remarks } = evaluate(sub);
  ctx.save(sub);
  ctx.queueChanged(sub);

  // question picker
  const pick = document.createElement('div');
  pick.className = 'g-pick';
  const units = [...new Set(key.questions.map((x) => x.unit))];
  pick.innerHTML = `<div class="field"><label for="gQuestion">Question this student answered</label>
    <select id="gQuestion"><option value="">Choose a question…</option>${units.map((u) => `<optgroup label="${esc(u)}">${key.questions.filter((x) => x.unit === u).map((x) => `<option value="${esc(x.code)}"${x.code === g.code ? ' selected' : ''}>${esc(x.code)} · ${esc(x.part)}: ${esc(x.question.slice(0, 80))}${x.question.length > 80 ? '…' : ''}</option>`).join('')}</optgroup>`).join('')}</select></div>
    ${g.detected && q ? '<p class="help">Picked from the file name. Change it if that is wrong.</p>' : ''}`;
  host.appendChild(pick);
  $('gQuestion').addEventListener('change', (e) => {
    const nq = key.questions.find((x) => x.code === e.target.value) || null;
    const keep = { notes: g.notes, zero: g.zero, overall: g.overall, overallEdited: g.overallEdited, replies: g.replies, showPts: g.showPts, showAnswer: g.showAnswer, showGuide: g.showGuide, draw: g.draw };
    sub.grade = Object.assign(freshGrade(nq, key.rubric), keep, { detected: false });
    renderGrade(sub, host);
  });
  if (!q) {
    const p = document.createElement('p');
    p.className = 'g-empty';
    p.textContent = 'Choose the question to see the key points and a suggested score. Tip: put the question code in the file name (for example HT-LEC-A) and it is picked for you.';
    host.appendChild(p);
    restore(active);
    return;
  }

  const head = document.createElement('div');
  head.className = 'g-head';
  head.innerHTML = `<div><p class="eyebrow-dark">${esc(q.unit)} · ${esc(q.part)} · ${esc(q.code)}</p><p class="g-q">${esc(q.question)}</p></div>
    <p class="g-total" aria-live="polite"><span class="sr-only">Suggested score: </span><strong>${sc.total}</strong> / ${sc.max}</p>`;
  host.appendChild(head);

  const note = document.createElement('p');
  note.className = 'help g-note';
  note.textContent = 'Marks with “Heard” were found in the transcript automatically. You make every final call: change any mark, and replay the moment to check.';
  host.appendChild(note);

  // zero rules
  const zf = document.createElement('fieldset');
  zf.className = 'g-zero';
  zf.innerHTML = `<legend>Automatic zero (tick any that happened)</legend>` + key.rubric.zeroRules.map((r, i) =>
    `<div class="field check"><input type="checkbox" id="gZero${i}"${g.zero[i] ? ' checked' : ''}><label for="gZero${i}">${esc(r)}</label></div>`).join('');
  host.appendChild(zf);
  key.rubric.zeroRules.forEach((r, i) => $(`gZero${i}`).addEventListener('change', (e) => { g.zero[i] = e.target.checked; renderGrade(sub, host); }));

  const names = key.rubric.sections[q.part] || key.rubric.sections.Lecture;
  for (let r = 0; r < 4; r++) host.appendChild(sectionBlock(sub, host, q, g, ev, sc, names[r], r));

  // things the transcript missed
  const nb = document.createElement('section');
  nb.className = 'g-sec';
  nb.innerHTML = `<h3>Something you heard that the transcript missed</h3>
    <p class="help">Type it in plain words. It is checked against the key points like the transcript.</p>
    <ul class="g-list">${g.notes.map((n, i) => `<li><span>${esc(n)}</span> <button type="button" class="linkbtn" id="gNoteDel${i}">Remove<span class="sr-only">: ${esc(n)}</span></button></li>`).join('')}</ul>
    <div class="g-add"><label for="gNoteIn" class="sr-only">What you heard</label><input type="text" id="gNoteIn" class="plain" autocomplete="off" placeholder="For example: the student said the slope gets steeper">
    <button type="button" class="btn btn-sm" id="gNoteAdd">Add</button></div>`;
  host.appendChild(nb);
  g.notes.forEach((n, i) => $(`gNoteDel${i}`).addEventListener('click', () => { g.notes.splice(i, 1); renderGrade(sub, host); $('gNoteIn').focus(); }));
  const addNote = () => { const v = $('gNoteIn').value.trim(); if (!v) return; g.notes.push(v); renderGrade(sub, host); $('gNoteIn').focus(); };
  $('gNoteAdd').addEventListener('click', addNote);
  $('gNoteIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addNote(); } });

  // questions and remarks the student made to the instructor
  const rb = document.createElement('section');
  rb.className = 'g-sec';
  rb.innerHTML = `<h3>Questions and comments the student made to you</h3>
    <p class="help">${remarks.length ? 'Found by their wording (questions, doubts, problems they mention). Listen to check each one. Anything you type in a reply goes into the overall comment, so the student knows you listened. Leave a reply empty to skip it.' : 'None found in the transcript. If you heard one, add it under “Something you heard that the transcript missed” or answer it in the overall comment.'}</p>`;
  if (remarks.length) {
    const ul = document.createElement('ul');
    ul.className = 'g-remarks';
    remarks.forEach((r, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<div class="g-ev"><button type="button" class="ts" id="gRmTs${i}" aria-label="Said at ${esc(ctx.spoken(r.s))}. Play the video from there">${esc(ctx.fmt(r.s))}</button>
        <p><span class="badge">${r.question ? 'Asked' : 'Said'}</span> “${esc(r.text)}”</p></div>
        <div class="field"><label for="gRm${i}">Your reply</label><textarea id="gRm${i}" class="plain" rows="2"></textarea>
        ${r.hint ? `<p class="help">Key point that may help: ${esc(r.hint)} <button type="button" class="linkbtn" id="gRmHint${i}">Start my reply from this<span class="sr-only">: ${esc(r.text)}</span></button></p>` : ''}</div>`;
      ul.appendChild(li);
    });
    rb.appendChild(ul);
  }
  host.appendChild(rb);
  remarks.forEach((r, i) => {
    $(`gRmTs${i}`).addEventListener('click', () => ctx.playAt(sub, r.s));
    const ta = $(`gRm${i}`);
    ta.value = g.replies[r.id] || '';
    requestAnimationFrame(() => grow(ta));
    ta.addEventListener('input', () => { grow(ta); g.replies[r.id] = ta.value; refreshOverall(); ctx.save(sub); });
    const hb = $(`gRmHint${i}`);
    if (hb) hb.addEventListener('click', () => { ta.value = (ta.value ? ta.value.trim() + ' ' : '') + 'Good question. ' + r.hint.replace(/\.?$/, '.'); g.replies[r.id] = ta.value; grow(ta); refreshOverall(); ctx.save(sub); ta.focus(); });
  });

  // overall comment, options and output
  const out = document.createElement('section');
  out.className = 'g-sec';
  out.innerHTML = `<div class="field"><label for="gOverall">Overall comment</label><textarea id="gOverall" class="plain" rows="6"></textarea>
    <p class="help" id="gOverallHelp">${g.overallEdited ? '' : 'Written from your marks and replies: what went well, where points were lost, what needs the most attention. Type to change it.'}</p>
    ${g.overallEdited ? '<button type="button" class="linkbtn" id="gOverallReset">Rewrite it from the marks and replies</button>' : ''}</div>
    <div class="field check"><input type="checkbox" id="gShowPts"${g.showPts ? ' checked' : ''}><label for="gShowPts">List each key point in the student's feedback</label></div>
    <div class="field check"><input type="checkbox" id="gShowGuide"${g.showGuide !== false ? ' checked' : ''}><label for="gShowGuide">End the feedback with what earns full credit, in general terms (no answers given)</label></div>
    <div class="field check"><input type="checkbox" id="gShowAns"${g.showAnswer === true ? ' checked' : ''}><label for="gShowAns">Also include the full answer, section by section (gives away the key; best after every section's due date)</label></div>
    <div class="g-actions">
      <button type="button" class="btn btn-primary" id="gCopy">Copy for SpeedGrader</button>
      <button type="button" class="btn" id="gPdf">Download PDF feedback</button>
      <button type="button" class="btn" id="gNext">Next student</button>
    </div>`;
  host.appendChild(out);
  const ov = $('gOverall');
  function refreshOverall() {
    if (g.overallEdited) return;
    g.overallAuto = overallDraft(q, g, key.rubric, ev, remarks, ctx.fmt);
    ov.value = g.overallAuto; grow(ov);
  }
  ov.value = g.overallEdited ? (g.overall || '') : g.overallAuto;
  requestAnimationFrame(() => grow(ov));
  ov.addEventListener('input', () => { grow(ov); g.overall = ov.value; if (!g.overallEdited) { g.overallEdited = true; const h = $('gOverallHelp'); if (h) h.textContent = 'You changed this comment. It no longer updates from your marks.'; } ctx.save(sub); });
  const ovr = $('gOverallReset');
  if (ovr) ovr.addEventListener('click', () => { g.overallEdited = false; g.overall = ''; renderGrade(sub, host); $('gOverall').focus(); });
  $('gShowGuide').addEventListener('change', (e) => { g.showGuide = e.target.checked; ctx.save(sub); });
  $('gShowAns').addEventListener('change', (e) => { g.showAnswer = e.target.checked; ctx.save(sub); });
  $('gShowPts').addEventListener('change', (e) => { g.showPts = e.target.checked; renderGrade(sub, host); });
  $('gCopy').addEventListener('click', async () => {
    const ok = await ctx.copyText(reportText(report(q, g, key.rubric)));
    ctx.toast(ok ? 'Feedback copied. Paste it into the SpeedGrader comment box.' : 'Copy was blocked by the browser. Use Download PDF instead.');
  });
  $('gPdf').addEventListener('click', async () => {
    const b = $('gPdf'); b.disabled = true; b.textContent = 'Making PDF…';
    try { ctx.download(await reportPDF(report(q, g, key.rubric), key.course), `${ctx.baseName(sub.name)} - feedback.pdf`); }
    catch (e) { ctx.toast(e.message); }
    b.disabled = false; b.textContent = 'Download PDF feedback';
  });
  $('gNext').addEventListener('click', () => {
    const done = ctx.subs().filter((s) => s.status === 'done');
    const i = done.findIndex((s) => s.id === sub.id);
    const next = done.slice(i + 1).find((s) => !s.grade || s.grade.total == null) || done[i + 1];
    if (!next) { ctx.toast('That was the last finished submission.'); return; }
    ctx.openGrade(next.id);
  });
  restore(active);
}

function grow(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; }

function restore(id) {
  if (!id) return;
  const el = $(id);
  if (el) el.focus({ preventScroll: true });
}

const MARKS = [['y', '✓ Covered'], ['h', '½ Partly'], ['n', '✗ Missing']];

function sectionBlock(sub, host, q, g, ev, sc, name, r) {
  const sec = document.createElement('section');
  sec.className = 'g-sec';
  sec.innerHTML = `<div class="g-sec-head"><h3>${r + 1}. ${esc(name)}</h3><p class="g-pts">${sc.sc[r]} / ${key.rubric.points[r]}</p></div>`;
  if (r < 3) {
    let list = sc.items[r];
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'help';
      p.textContent = 'The key has no points tagged for this section, so it is scored from all key points.';
      sec.appendChild(p);
    }
    const ul = document.createElement('ul');
    ul.className = 'g-points';
    for (const n of list) ul.appendChild(pointRow(sub, host, q, g, ev, n));
    sec.appendChild(ul);
    if (r === 2) {
      const errs = document.createElement('div');
      errs.className = 'g-errs';
      errs.innerHTML = `<p class="g-sub">Incorrect statements (each takes off 1 point here)</p>
        <ul class="g-list">${g.errs.map((x, i) => `<li><span>${esc(x)}</span> <button type="button" class="linkbtn" id="gErrDel${i}">Remove<span class="sr-only">: ${esc(x)}</span></button></li>`).join('')}</ul>
        <div class="g-add"><label for="gErrIn" class="sr-only">Incorrect statement</label><input type="text" id="gErrIn" class="plain" autocomplete="off" placeholder="For example: said the vagus nerve speeds the heart">
        <button type="button" class="btn btn-sm" id="gErrAdd">Add</button></div>`;
      sec.appendChild(errs);
      const q$ = (id) => errs.querySelector('#' + id);
      g.errs.forEach((x, i) => q$(`gErrDel${i}`).addEventListener('click', () => { g.errs.splice(i, 1); renderGrade(sub, host); $('gErrIn').focus(); }));
      const add = () => { const v = q$('gErrIn').value.trim(); if (!v) return; g.errs.push(v); renderGrade(sub, host); $('gErrIn').focus(); };
      q$('gErrAdd').addEventListener('click', add);
      q$('gErrIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    }
  } else {
    const fs = document.createElement('fieldset');
    fs.className = 'g-marks';
    fs.innerHTML = '<legend class="sr-only">Drawing</legend>' + [['all', 'Drew the whole time'], ['some', 'Drew for part of it'], ['none', 'No drawing seen']].map(([v, l]) =>
      `<input type="radio" name="gDraw" id="gDraw-${v}" value="${v}"${g.draw === v ? ' checked' : ''}><label for="gDraw-${v}">${l}</label>`).join('');
    fs.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => { g.draw = i.value; renderGrade(sub, host); }));
    sec.appendChild(fs);
    const p = document.createElement('p');
    p.className = 'help';
    p.textContent = 'A transcript cannot show drawing. Watch the video and set this yourself.';
    sec.appendChild(p);
  }
  // comment
  const auto = autoComment(q, g, r, sc.items[r] || []);
  const cw = document.createElement('div');
  cw.className = 'field';
  cw.innerHTML = `<label for="gCmt${r}">Comment to the student</label><textarea id="gCmt${r}" class="plain" rows="3"></textarea>
    ${g.cmtEdited[r] ? `<button type="button" class="linkbtn" id="gCmtReset${r}">Rewrite it from the marks</button>` : '<p class="help">Written from your marks. Type to change it.</p>'}`;
  sec.appendChild(cw);
  const ta = cw.querySelector('textarea');
  ta.value = g.cmtEdited[r] ? (g.cmt[r] || '') : auto;
  requestAnimationFrame(() => grow(ta));
  ta.addEventListener('input', () => { grow(ta); g.cmt[r] = ta.value; g.cmtEdited[r] = true; ctx.save(sub); });
  const reset = cw.querySelector('.linkbtn');
  if (reset) reset.addEventListener('click', () => { g.cmtEdited[r] = false; g.cmt[r] = null; renderGrade(sub, host); $(`gCmt${r}`).focus(); });
  return sec;
}

function pointRow(sub, host, q, g, ev, n) {
  const p = q.points[n];
  const li = document.createElement('li');
  li.className = 'g-point';
  const m = g.mark[n];
  const cur = m === 'auto' ? 'y' : m === 'h' ? 'h' : val(m) === 1 ? 'y' : 'n';
  const e = ev[n];
  const fs = document.createElement('fieldset');
  fs.className = 'g-marks';
  fs.innerHTML = `<legend>${esc(p.text)}</legend>` + MARKS.map(([v, l]) =>
    `<input type="radio" name="gm${n}" id="gm${n}-${v}" value="${v}"${cur === v ? ' checked' : ''}><label for="gm${n}-${v}">${l}</label>`).join('');
  fs.querySelectorAll('input').forEach((i) => i.addEventListener('change', () => {
    g.mark[n] = i.value; g.manual[n] = true; renderGrade(sub, host);
  }));
  li.appendChild(fs);
  const evp = document.createElement('div');
  evp.className = 'g-ev';
  if (e && e.line) {
    if (e.line.s != null) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ts';
      b.textContent = ctx.fmt(e.line.s);
      b.setAttribute('aria-label', `Heard at ${ctx.spoken(e.line.s)}. Play the video from there`);
      b.addEventListener('click', () => ctx.playAt(sub, e.line.s));
      evp.appendChild(b);
    }
    const t = document.createElement('p');
    t.innerHTML = `<span class="badge">Heard</span> ${e.line.s == null ? '<em>Your note:</em> ' : ''}“${esc(e.line.text)}”`;
    evp.appendChild(t);
  } else {
    const t = document.createElement('p');
    t.className = 'help';
    t.textContent = p.G.length ? 'Not heard in the transcript.' : 'No listen-for words in the key. Mark this yourself.';
    evp.appendChild(t);
  }
  if (g.manual[n]) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'linkbtn';
    b.id = `gAuto${n}`;
    b.innerHTML = `Go back to the automatic mark<span class="sr-only">: ${esc(p.text)}</span>`;
    b.addEventListener('click', () => { g.manual[n] = false; renderGrade(sub, host); });
    evp.appendChild(b);
  }
  li.appendChild(evp);
  return li;
}

/* ---------------- exports for the ZIP ---------------- */
export function gradeFiles(done, nameFor) {
  if (!key) return [];
  const files = [];
  const rows = [['File', 'Question', 'Score', 'Out of', 'Zero reason']];
  for (const sub of done) {
    const q = questionFor(sub);
    if (!q || !sub.grade) continue;
    const g = sub.grade;
    const R = report(q, g, key.rubric);
    files.push({ name: `feedback/${nameFor(sub)} - feedback.txt`, text: reportText(R).replace(/\n/g, '\r\n') + '\r\n' });
    rows.push([sub.name, q.code, R.total, R.max, R.zero.join('; ')]);
  }
  if (rows.length > 1) files.push({ name: 'grades.csv', text: toCSV(rows) });
  return files;
}
