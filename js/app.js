// Teach-Back Review: main dashboard logic.
// Queue, local storage, transcript editing, search, playback and exports.
// Student files and transcripts stay in this browser. The only network requests are for the
// app's own code, the speech model files (Hugging Face) and, if needed, FFmpeg (jsDelivr).
import { MODELS } from './models.js';
import { extractAudio } from './audio.js';
import { store } from './store.js';
import { makeZip } from './zip.js';
import { initGrading, renderGrade, gradeSummary, gradeFiles, hasKey } from './grade-ui.js';

const $ = (id) => document.getElementById(id);
const els = {
  drop: $('drop'), fileInput: $('fileInput'), modelSel: $('modelSel'), modelHelp: $('modelHelp'),
  deviceSel: $('deviceSel'), extractSel: $('extractSel'), keepVideo: $('keepVideo'),
  queue: $('queue'), queueEmpty: $('queueEmpty'), queueCount: $('queueCount'), overall: $('overall'),
  startBtn: $('startBtn'), pauseBtn: $('pauseBtn'), zipBtn: $('zipBtn'), clearBtn: $('clearBtn'),
  searchInput: $('searchInput'), scopeSel: $('scopeSel'), searchCount: $('searchCount'), results: $('results'),
  viewerEmpty: $('viewerEmpty'), viewerBody: $('viewerBody'), viewerName: $('viewerName'), viewerMeta: $('viewerMeta'),
  viewerStats: $('viewerStats'), copyBtn: $('copyBtn'), txtBtn: $('txtBtn'), origBtn: $('origBtn'), revertAllBtn: $('revertAllBtn'),
  viewEdit: $('viewEdit'), viewOrig: $('viewOrig'), viewGrade: $('viewGrade'), segments: $('segments'), gradeView: $('gradeView'),
  player: $('player'), video: $('video'), playerNote: $('playerNote'), closePlayer: $('closePlayer'),
  reattach: $('reattach'), reattachInput: $('reattachInput'),
  toast: $('toast'), clearDlg: $('clearDlg'), clearCancel: $('clearCancel'), clearConfirm: $('clearConfirm'),
  engineChip: $('engineChip'), engineDot: $('engineDot'), storageChip: $('storageChip'), storageDot: $('storageDot'),
};

/** @type {any[]} */
let subs = [];
const files = new Map();      // id -> File/Blob kept for this session
const urls = new Map();       // id -> object URL for playback
let selectedId = null;
let viewMode = 'edit';
let running = false;
let pauseRequested = false;
let currentJob = null;        // { id, resolve, reject }
let worker = null;
let storageOK = true;

const ACTIVE = new Set(['extracting', 'model', 'transcribing']);

/* ---------------- helpers ---------------- */
function uid() { return 'sub-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8); }
function fmt(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
function spoken(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(sec / 60), s = sec % 60;
  return (m ? `${m} minute${m === 1 ? '' : 's'} ` : '') + `${s} second${s === 1 ? '' : 's'}`;
}
function fmtDur(sec) { return fmt(Math.round(sec || 0)); }
function mb(bytes) { return (bytes / 1048576).toFixed(bytes > 104857600 ? 0 : 1) + ' MB'; }
function baseName(name) { return name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'transcript'; }
function modelLabel(id) { const m = MODELS.find((x) => x.id === id); return m ? m.label.replace(/\s*\(.*\)/, '') : id; }
function curText(sub, seg) { return Object.prototype.hasOwnProperty.call(sub.edits, seg.id) ? sub.edits[seg.id] : seg.text; }
function editCount(sub) { return Object.keys(sub.edits || {}).length; }
let toastTimer = 0;
function toast(msg) {
  els.toast.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { els.toast.textContent = ''; }, 4200);
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove(); return ok;
  }
}

/* ---------------- persistence ---------------- */
const saveTimers = new Map();
function save(sub, now = false) {
  if (!storageOK) return Promise.resolve();
  const doSave = () => {
    const { live, ...rec } = sub;
    return store.putSub(rec).catch((e) => { console.error(e); toast('Could not save to browser storage: ' + e.message); });
  };
  clearTimeout(saveTimers.get(sub.id));
  if (now) return doSave();
  saveTimers.set(sub.id, setTimeout(doSave, 400));
  return Promise.resolve();
}

/* ---------------- settings ---------------- */
function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('tbr-settings') || '{}'); } catch (e) { s = {}; }
  els.modelSel.innerHTML = '';
  for (const m of MODELS) {
    const o = document.createElement('option');
    o.value = m.id; o.textContent = m.label;
    els.modelSel.appendChild(o);
  }
  els.modelSel.value = MODELS.some((m) => m.id === s.model) ? s.model : MODELS.find((m) => m.default).id;
  if (s.device) els.deviceSel.value = s.device;
  if (s.extract) els.extractSel.value = s.extract;
  if (typeof s.keepVideo === 'boolean') els.keepVideo.checked = s.keepVideo;
  updateModelHelp();
}
function saveSettings() {
  try {
    localStorage.setItem('tbr-settings', JSON.stringify({
      model: els.modelSel.value, device: els.deviceSel.value, extract: els.extractSel.value, keepVideo: els.keepVideo.checked,
    }));
  } catch (e) { /* private mode */ }
}
function updateModelHelp() {
  const m = MODELS.find((x) => x.id === els.modelSel.value);
  els.modelHelp.textContent = m ? m.help + ' Applies to files that have not started yet.' : '';
}

/* ---------------- worker ---------------- */
function makeWorker() {
  worker = new Worker(new URL('./transcriber.worker.js', import.meta.url), { type: 'module' });
  worker.addEventListener('message', onWorkerMessage);
  worker.addEventListener('error', (e) => {
    console.error('Worker error', e);
    if (currentJob) { const j = currentJob; currentJob = null; j.reject(new Error(e.message || 'The transcription engine failed to start. Check your internet connection for the first model download.')); }
  });
  worker.postMessage({ type: 'probe' });
}
function resetWorker() {
  if (worker) worker.terminate();
  if (currentJob) { const j = currentJob; currentJob = null; j.reject(Object.assign(new Error('Stopped'), { aborted: true })); }
  makeWorker();
}

function onWorkerMessage(ev) {
  const m = ev.data || {};
  if (m.type === 'probe') {
    if (m.gpu.ok) { els.engineChip.textContent = 'Graphics acceleration ready (WebGPU)'; els.engineDot.className = 'dot ok'; }
    else {
      els.engineChip.textContent = m.gpu.software ? 'No hardware graphics acceleration: using the processor' : 'No WebGPU in this browser: using the processor';
      els.engineDot.className = 'dot warn';
    }
    return;
  }
  const sub = subs.find((s) => s.id === m.id);
  if (!sub || !currentJob || currentJob.id !== m.id) return;
  switch (m.type) {
    case 'stage':
      sub.device = m.device;
      if (m.stage === 'model') setStatus(sub, 'model', 'Loading speech model…', 0);
      if (m.stage === 'transcribing') setStatus(sub, 'transcribing', `Transcribing (${m.device === 'webgpu' ? 'graphics card' : 'processor'})…`, 0);
      break;
    case 'model': {
      const p = m.total ? m.loaded / m.total : 0;
      setStatus(sub, 'model', `Downloading speech model ${Math.round(p * 100)}% (${mb(m.loaded)} of ${mb(m.total)}), first time only`, p);
      break;
    }
    case 'note':
      toast(m.text);
      sub.note = m.text;
      break;
    case 'progress': {
      const p = m.total ? m.done / m.total : 0;
      setStatus(sub, 'transcribing', `Transcribing ${fmt(m.done)} of ${fmt(m.total)}`, p);
      if (m.partial && m.partial.length) {
        sub.live = (sub.live || []).concat(m.partial);
        if (selectedId === sub.id) renderViewer();
      }
      break;
    }
    case 'done': {
      const j = currentJob; currentJob = null; j.resolve(m);
      break;
    }
    case 'error': {
      const j = currentJob; currentJob = null; j.reject(new Error(m.message));
      break;
    }
  }
}

function runInWorker(sub, samples) {
  return new Promise((resolve, reject) => {
    currentJob = { id: sub.id, resolve, reject };
    worker.postMessage({ type: 'transcribe', id: sub.id, audio: samples, model: sub.model, device: els.deviceSel.value }, [samples.buffer]);
  });
}

/* ---------------- queue ---------------- */
async function addFiles(list) {
  const accepted = [];
  const skipped = [];
  for (const f of list) {
    const okType = /^(video|audio)\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv|m4a|mp3|wav|ogg|oga|flac|aac|3gp|avi|wmv)$/i.test(f.name);
    if (!okType) { skipped.push(f.name); continue; }
    const sub = {
      id: uid(), name: f.name, size: f.size, type: f.type, addedAt: Date.now(),
      status: 'queued', stageText: 'Waiting in queue', progress: 0, error: '',
      model: els.modelSel.value, device: '', method: '', duration: 0,
      segments: [], edits: {}, transcribedAt: 0, seconds: 0, hasMedia: false,
    };
    files.set(sub.id, f);
    subs.push(sub);
    accepted.push(sub);
    if (els.keepVideo.checked && storageOK) {
      store.putMedia(sub.id, f).then(() => { sub.hasMedia = true; save(sub); })
        .catch((e) => { console.warn('Video not stored', e); toast('Browser storage is full, so this video is kept only until you close the page.'); });
    }
    await save(sub, true);
  }
  renderQueue();
  const skipNote = skipped.length ? ` ${skipped.length === 1 ? `${skipped[0]} was` : `${skipped.length} files that are not video or audio (such as whiteboard PDFs) were`} skipped.` : '';
  if (!accepted.length && skipNote) toast(skipNote.trim());
  if (accepted.length) {
    toast(`${accepted.length} submission${accepted.length === 1 ? '' : 's'} added.${skipNote}`);
    if (!running) startQueue();
  }
}

function setStatus(sub, status, text, progress) {
  const was = sub.status;
  sub.status = status; sub.stageText = text;
  if (typeof progress === 'number') sub.progress = progress;
  renderQueueItem(sub);
  renderOverall();
  if (was !== status) save(sub);
}

async function startQueue() {
  if (running) return;
  running = true; pauseRequested = false;
  els.startBtn.disabled = true; els.pauseBtn.disabled = false;
  els.pauseBtn.textContent = 'Pause after this file';
  try {
    for (;;) {
      if (pauseRequested) break;
      const sub = subs.find((s) => s.status === 'queued');
      if (!sub) break;
      await processOne(sub);
    }
  } finally {
    running = false;
    els.pauseBtn.disabled = true;
    els.startBtn.disabled = !subs.some((s) => s.status === 'queued');
    els.startBtn.textContent = 'Start transcribing';
    renderOverall();
    if (pauseRequested) toast('Queue paused. Press Start transcribing to continue.');
    else if (subs.length && !subs.some((s) => s.status === 'queued')) toast('All submissions are transcribed.');
  }
}

async function processOne(sub) {
  sub.error = ''; sub.live = [];
  const t0 = performance.now();
  try {
    let file = files.get(sub.id);
    if (!file) {
      file = await store.getMedia(sub.id).catch(() => null);
      if (file) files.set(sub.id, file);
    }
    if (!file) throw new Error('The video is no longer available. Remove this item and add the file again.');
    setStatus(sub, 'extracting', 'Extracting audio…', 0);
    const { samples, method } = await extractAudio(file, {
      mode: els.extractSel.value,
      onStatus: (t) => setStatus(sub, 'extracting', t, 0),
    });
    sub.method = method;
    sub.duration = samples.length / 16000;
    setStatus(sub, 'model', 'Loading speech model…', 0);
    const result = await runInWorker(sub, samples);
    sub.segments = result.segments;
    sub.device = result.device;
    sub.seconds = (performance.now() - t0) / 1000;
    sub.transcribedAt = Date.now();
    sub.live = [];
    setStatus(sub, 'done', `Done: ${result.segments.length} line${result.segments.length === 1 ? "" : "s"}, ${fmtDur(sub.duration)} of audio in ${fmtDur(sub.seconds)}`, 1);
    await save(sub, true);
    toast(`${sub.name} is transcribed.`);
    if (!selectedId) selectSub(sub.id, false);
    else if (selectedId === sub.id) renderViewer();
    runSearch();
  } catch (e) {
    sub.live = [];
    if (e && e.aborted) {
      if (subs.includes(sub)) setStatus(sub, 'queued', 'Waiting in queue', 0);
      return;
    }
    console.error(e);
    sub.error = (e && e.message) || String(e);
    setStatus(sub, 'error', 'Could not transcribe: ' + sub.error, 0);
    await save(sub, true);
    if (selectedId === sub.id) renderViewer();
  }
}

async function removeSub(id) {
  const sub = subs.find((s) => s.id === id);
  if (!sub) return;
  if (ACTIVE.has(sub.status)) resetWorker();
  subs = subs.filter((s) => s.id !== id);
  files.delete(id);
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
  await store.deleteSub(id).catch(() => {});
  await store.deleteMedia(id).catch(() => {});
  if (selectedId === id) { selectedId = null; closePlayer(); renderViewer(); }
  const li = els.queue.querySelector(`[data-id="${id}"]`);
  if (li) li.remove();
  renderQueue();
  runSearch();
  toast(`${sub.name} was removed.`);
}

function retrySub(id) {
  const sub = subs.find((s) => s.id === id);
  if (!sub) return;
  if (sub.status === 'done') {
    const n = editCount(sub);
    const msg = `Transcribe ${sub.name} again with ${modelLabel(els.modelSel.value)}? The current transcript${n ? ` and your ${n} correction${n === 1 ? '' : 's'}` : ''} will be replaced.`;
    if (!confirm(msg)) return;
  }
  sub.segments = []; sub.edits = {};
  if (selectedId === id) renderViewer();
  sub.model = els.modelSel.value;
  setStatus(sub, 'queued', 'Waiting in queue', 0);
  if (!running) startQueue();
}

/* ---------------- queue rendering ---------------- */
function renderOverall() {
  const n = subs.length;
  const done = subs.filter((s) => s.status === 'done').length;
  const waiting = subs.filter((s) => s.status === 'queued').length;
  const errors = subs.filter((s) => s.status === 'error').length;
  els.queueCount.textContent = n ? `${done} of ${n} transcribed` : 'No submissions';
  let t = '';
  if (running) {
    const cur = subs.find((s) => ACTIVE.has(s.status));
    t = cur ? `Working on ${cur.name}. ${waiting} waiting.` : '';
  } else if (waiting) {
    t = `${waiting} waiting. Press Start transcribing to continue.`;
  }
  if (errors) t += ` ${errors} could not be transcribed.`;
  els.overall.textContent = t.trim();
  els.zipBtn.disabled = done === 0;
  if (!running) els.startBtn.disabled = waiting === 0;
}

function renderQueue() {
  els.queueEmpty.hidden = subs.length > 0;
  // keep DOM order in sync with subs order
  for (const sub of subs) {
    let li = els.queue.querySelector(`[data-id="${sub.id}"]`);
    if (!li) li = buildQueueItem(sub);
    els.queue.appendChild(li);
    renderQueueItem(sub);
  }
  renderOverall();
}

function buildQueueItem(sub) {
  const li = document.createElement('li');
  li.className = 'qitem';
  li.dataset.id = sub.id;
  li.innerHTML = `
    <button type="button" class="qopen">
      <span class="qname"></span>
      <span class="qstatus"></span>
      <progress max="100" value="0"></progress>
    </button>
    <div class="qside">
      <button type="button" class="btn btn-icon btn-sm qretry" hidden>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/></svg>
      </button>
      <button type="button" class="btn btn-icon btn-sm qremove">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>`;
  li.querySelector('.qopen').addEventListener('click', () => {
    if (sub.status === 'done' || sub.status === 'transcribing' || sub.status === 'error') selectSub(sub.id, true);
    else toast(`${sub.name} is ${sub.stageText.toLowerCase()}`);
  });
  li.querySelector('.qremove').addEventListener('click', () => removeSub(sub.id));
  li.querySelector('.qretry').addEventListener('click', () => retrySub(sub.id));
  return li;
}

function renderQueueItem(sub) {
  const li = els.queue.querySelector(`[data-id="${sub.id}"]`);
  if (!li) return;
  li.classList.toggle('done', sub.status === 'done');
  li.classList.toggle('error', sub.status === 'error');
  li.classList.toggle('selected', sub.id === selectedId);
  const open = li.querySelector('.qopen');
  open.setAttribute('aria-current', sub.id === selectedId ? 'true' : 'false');
  li.querySelector('.qname').textContent = sub.name;
  li.querySelector('.qstatus').textContent = sub.stageText + (sub.status === 'done' && editCount(sub) ? ` · ${editCount(sub)} edited` : '') + (sub.status === 'done' && gradeSummary(sub) ? ` · ${gradeSummary(sub)}` : '');
  const pr = li.querySelector('progress');
  pr.value = Math.round((sub.status === 'done' ? 1 : sub.progress || 0) * 100);
  pr.setAttribute('aria-label', `Progress for ${sub.name}`);
  const retry = li.querySelector('.qretry');
  retry.hidden = !(sub.status === 'error' || sub.status === 'done');
  retry.setAttribute('aria-label', `${sub.status === 'done' ? 'Transcribe again with the selected model' : 'Try again'}: ${sub.name}`);
  retry.title = sub.status === 'done' ? 'Transcribe again (keeps nothing from the old transcript)' : 'Try again';
  const rm = li.querySelector('.qremove');
  rm.setAttribute('aria-label', `Remove ${sub.name}`);
  rm.title = 'Remove';
}

/* ---------------- viewer ---------------- */
function selectSub(id, focus, mode) {
  selectedId = id;
  viewMode = mode || (viewMode === 'grade' && hasKey() ? 'grade' : 'edit');
  closePlayer();
  subs.forEach(renderQueueItem);
  renderViewer();
  if (focus) els.viewerName.focus();
  if (els.scopeSel.value === 'one') runSearch();
}

function renderViewer() {
  const sub = subs.find((s) => s.id === selectedId);
  els.viewerEmpty.hidden = !!sub;
  els.viewerBody.hidden = !sub;
  if (!sub) return;
  els.viewerName.textContent = sub.name;
  const bits = [];
  if (sub.duration) bits.push(fmtDur(sub.duration));
  if (sub.model) bits.push(modelLabel(sub.model));
  if (sub.device) bits.push(sub.device === 'webgpu' ? 'WebGPU' : 'WebAssembly');
  els.viewerMeta.textContent = bits.join(' · ');
  els.viewEdit.setAttribute('aria-pressed', String(viewMode === 'edit'));
  els.viewOrig.setAttribute('aria-pressed', String(viewMode === 'orig'));
  els.viewGrade.setAttribute('aria-pressed', String(viewMode === 'grade'));
  els.segments.hidden = viewMode === 'grade';
  els.gradeView.hidden = viewMode !== 'grade';
  const done = sub.status === 'done';
  [els.copyBtn, els.txtBtn, els.origBtn].forEach((b) => { b.disabled = !done; });
  els.revertAllBtn.disabled = !done || !editCount(sub);
  updateStats(sub);
  if (viewMode === 'grade') { els.segments.innerHTML = ''; renderGrade(sub, els.gradeView); return; }
  els.gradeView.innerHTML = '';

  const frag = document.createDocumentFragment();
  els.segments.innerHTML = '';
  if (!done) {
    const li = document.createElement('li');
    li.className = 'empty';
    if (sub.status === 'error') li.textContent = 'This submission could not be transcribed. ' + sub.error;
    else if (sub.live && sub.live.length) {
      li.textContent = 'Transcription in progress. Lines appear as each section finishes; editing opens when the file is done.';
      frag.appendChild(li);
      for (const seg of sub.live) frag.appendChild(segRow(sub, seg, true));
      els.segments.appendChild(frag);
      return;
    } else li.textContent = 'This submission is still being processed.';
    frag.appendChild(li);
    els.segments.appendChild(frag);
    return;
  }
  if (!sub.segments.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'No speech was detected in this file.';
    frag.appendChild(li);
  }
  for (const seg of sub.segments) frag.appendChild(segRow(sub, seg, viewMode === 'orig'));
  els.segments.appendChild(frag);
  els.segments.querySelectorAll('textarea').forEach(autoGrow);
  markHits();
}

function updateStats(sub) {
  if (sub.status !== 'done') { els.viewerStats.textContent = sub.stageText; return; }
  const words = sub.segments.reduce((n, s) => n + (curText(sub, s).match(/\S+/g) || []).length, 0);
  const n = editCount(sub);
  els.viewerStats.textContent = `${sub.segments.length} line${sub.segments.length === 1 ? "" : "s"}, ${words} words. ${n ? `${n} line${n === 1 ? '' : 's'} corrected by you.` : 'No corrections yet.'}`;
  els.revertAllBtn.disabled = !n;
}

function segRow(sub, seg, readOnly) {
  const li = document.createElement('li');
  li.className = 'seg';
  li.dataset.seg = seg.id || '';
  const ts = document.createElement('button');
  ts.type = 'button';
  ts.className = 'ts';
  ts.textContent = fmt(seg.start);
  ts.setAttribute('aria-label', `Play video from ${spoken(seg.start)}`);
  ts.addEventListener('click', () => playAt(sub, seg.start));
  li.appendChild(ts);

  if (readOnly) {
    const p = document.createElement('p');
    p.className = 'ro';
    p.textContent = viewMode === 'orig' || sub.status !== 'done' ? seg.text : curText(sub, seg);
    li.appendChild(p);
    return li;
  }

  const taId = `ta-${seg.id}`;
  const label = document.createElement('label');
  label.className = 'sr-only';
  label.htmlFor = taId;
  label.textContent = `Transcript line at ${spoken(seg.start)}`;
  const ta = document.createElement('textarea');
  ta.id = taId;
  ta.rows = 1;
  ta.spellcheck = true;
  ta.value = curText(sub, seg);
  li.append(label, ta);

  const foot = document.createElement('div');
  foot.className = 'seg-foot';
  li.appendChild(foot);

  const paintFoot = () => {
    const edited = Object.prototype.hasOwnProperty.call(sub.edits, seg.id);
    li.classList.toggle('edited', edited);
    foot.innerHTML = '';
    foot.hidden = !edited;
    if (!edited) return;
    const badge = document.createElement('span');
    badge.className = 'badge'; badge.textContent = 'Corrected';
    const undo = document.createElement('button');
    undo.type = 'button'; undo.className = 'linkbtn';
    undo.textContent = 'Undo correction';
    undo.setAttribute('aria-label', `Undo correction at ${spoken(seg.start)}`);
    undo.addEventListener('click', () => {
      delete sub.edits[seg.id];
      ta.value = seg.text; autoGrow(ta); paintFoot(); updateStats(sub); renderQueueItem(sub); save(sub); runSearch();
      ta.focus();
    });
    const orig = document.createElement('span');
    orig.className = 'orig-line';
    orig.append('Original: ');
    const s = document.createElement('s'); s.textContent = seg.text; orig.appendChild(s);
    foot.append(badge, undo, orig);
  };
  paintFoot();

  ta.addEventListener('input', () => {
    autoGrow(ta);
    const v = ta.value;
    if (v.trim() === seg.text.trim()) delete sub.edits[seg.id];
    else sub.edits[seg.id] = v;
    paintFoot(); updateStats(sub); renderQueueItem(sub); save(sub);
    clearTimeout(ta._s); ta._s = setTimeout(runSearch, 300);
  });
  return li;
}

function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; }

/* ---------------- playback ---------------- */
async function mediaFor(sub) {
  if (urls.has(sub.id)) return urls.get(sub.id);
  let blob = files.get(sub.id);
  if (!blob) blob = await store.getMedia(sub.id).catch(() => null);
  if (!blob) return null;
  files.set(sub.id, blob);
  const u = URL.createObjectURL(blob);
  urls.set(sub.id, u);
  return u;
}

let pendingSeek = null;
async function playAt(sub, t) {
  els.player.hidden = false;
  const u = await mediaFor(sub);
  if (!u) {
    els.video.hidden = true;
    els.reattach.hidden = false;
    els.playerNote.textContent = '';
    pendingSeek = { id: sub.id, t };
    els.reattachInput.focus();
    return;
  }
  els.reattach.hidden = true;
  els.video.hidden = false;
  if (els.video.dataset.sub !== sub.id) {
    els.video.src = u;
    els.video.dataset.sub = sub.id;
    await new Promise((r) => { els.video.addEventListener('loadedmetadata', r, { once: true }); els.video.addEventListener('error', r, { once: true }); });
  }
  try { els.video.currentTime = t; } catch (e) { /* ignore */ }
  els.playerNote.textContent = `Playing ${sub.name} from ${fmt(t)}`;
  els.video.play().catch(() => { /* autoplay blocked; controls remain */ });
}
function closePlayer() {
  els.video.pause();
  els.player.hidden = true;
  els.reattach.hidden = true;
  els.playerNote.textContent = '';
}

/* ---------------- search ---------------- */
function runSearch() {
  const q = els.searchInput.value.trim().toLowerCase();
  els.results.innerHTML = '';
  if (!q) { els.searchCount.textContent = ''; markHits(); return; }
  const pool = els.scopeSel.value === 'one' ? subs.filter((s) => s.id === selectedId) : subs;
  let count = 0;
  const frag = document.createDocumentFragment();
  for (const sub of pool) {
    if (sub.status !== 'done') continue;
    for (const seg of sub.segments) {
      const text = curText(sub, seg);
      const lower = text.toLowerCase();
      if (!lower.includes(q)) continue;
      count++;
      if (count > 300) continue;
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      const time = document.createElement('span'); time.className = 'r-time'; time.textContent = fmt(seg.start);
      const name = document.createElement('span'); name.className = 'r-name'; name.textContent = sub.name;
      const body = document.createElement('span'); body.className = 'r-text';
      highlight(body, text, q);
      b.append(time, name, body);
      b.setAttribute('aria-label', `${sub.name}, ${spoken(seg.start)}: ${text}`);
      b.addEventListener('click', () => jumpTo(sub.id, seg.id));
      li.appendChild(b);
      frag.appendChild(li);
    }
  }
  els.results.appendChild(frag);
  els.searchCount.textContent = count ? `${count} match${count === 1 ? '' : 'es'}${count > 300 ? ' (first 300 shown)' : ''}` : 'No matches';
  markHits();
}
function highlight(node, text, q) {
  const lower = text.toLowerCase();
  let i = 0;
  for (;;) {
    const j = lower.indexOf(q, i);
    if (j < 0) { node.append(text.slice(i)); break; }
    node.append(text.slice(i, j));
    const m = document.createElement('mark'); m.textContent = text.slice(j, j + q.length); node.appendChild(m);
    i = j + q.length;
  }
}
function markHits() {
  const q = els.searchInput.value.trim().toLowerCase();
  const sub = subs.find((s) => s.id === selectedId);
  els.segments.querySelectorAll('.seg').forEach((li) => {
    const seg = sub && sub.segments.find((s) => s.id === li.dataset.seg);
    const t = seg ? (viewMode === 'orig' ? seg.text : curText(sub, seg)) : '';
    li.classList.toggle('hit', !!q && t.toLowerCase().includes(q));
  });
}
function jumpTo(subId, segId) {
  if (selectedId !== subId) selectSub(subId, false);
  const li = els.segments.querySelector(`[data-seg="${segId}"]`);
  if (!li) return;
  li.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  li.classList.remove('flash'); void li.offsetWidth; li.classList.add('flash');
  const target = li.querySelector('textarea') || li.querySelector('.ts');
  target.focus({ preventScroll: true });
}

/* ---------------- exports ---------------- */
function buildTxt(sub, version) {
  const orig = version === 'original';
  const lines = [
    'Teach-Back Review transcript',
    `File: ${sub.name}`,
    `Length: ${fmtDur(sub.duration)}`,
    `Transcribed: ${new Date(sub.transcribedAt).toLocaleString()} with ${modelLabel(sub.model)}`,
    orig ? 'Version: Original machine transcript (no instructor edits)'
      : `Version: Instructor version (${editCount(sub)} line${editCount(sub) === 1 ? '' : 's'} corrected)`,
    '',
  ];
  for (const seg of sub.segments) {
    lines.push(`[${fmt(seg.start)} - ${fmt(seg.end)}] ${orig ? seg.text : curText(sub, seg).replace(/\s+/g, ' ').trim()}`);
  }
  return lines.join('\r\n') + '\r\n';
}
function downloadTxt(sub, version) {
  const name = `${baseName(sub.name)}${version === 'original' ? ' - original' : ''} - transcript.txt`;
  download(new Blob([buildTxt(sub, version)], { type: 'text/plain;charset=utf-8' }), name);
}
function downloadZip() {
  const done = subs.filter((s) => s.status === 'done');
  if (!done.length) return;
  const used = new Set();
  const files = [];
  const names = new Map();
  const unique = (n) => { let x = n, k = 2; while (used.has(x.toLowerCase())) x = `${n} (${k++})`; used.add(x.toLowerCase()); return x; };
  for (const sub of done) {
    const b = unique(baseName(sub.name));
    files.push({ name: `${b}.txt`, text: buildTxt(sub, 'edited') });
    files.push({ name: `originals/${b} - original.txt`, text: buildTxt(sub, 'original') });
    names.set(sub.id, b);
  }
  files.push(...gradeFiles(done, (sub) => names.get(sub.id)));
  const stamp = new Date().toISOString().slice(0, 10);
  download(makeZip(files), `teach-back-transcripts-${stamp}.zip`);
  toast(`Downloaded ${done.length} transcript${done.length === 1 ? '' : 's'} as a ZIP file.`);
}

/* ---------------- clear all ---------------- */
async function clearAll() {
  pauseRequested = true;
  resetWorker();
  for (const u of urls.values()) URL.revokeObjectURL(u);
  urls.clear(); files.clear();
  subs = []; selectedId = null;
  els.queue.innerHTML = '';
  els.searchInput.value = '';
  closePlayer();
  els.video.removeAttribute('src'); els.video.load(); delete els.video.dataset.sub;
  try { await store.clearAll(); } catch (e) { toast('Some stored data could not be removed: ' + e.message); }
  renderQueue(); renderViewer(); runSearch();
  toast('All student videos, transcripts, edits and grades were deleted from this browser. Your answer key was kept.');
}

/* ---------------- events ---------------- */
function wire() {
  els.fileInput.addEventListener('change', () => { addFiles([...els.fileInput.files]); els.fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => els.drop.addEventListener(t, (e) => { e.preventDefault(); els.drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => els.drop.addEventListener(t, (e) => { e.preventDefault(); els.drop.classList.remove('over'); }));
  els.drop.addEventListener('drop', (e) => addFiles([...(e.dataTransfer?.files || [])]));
  // dropping anywhere on the page should not navigate away
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => { e.preventDefault(); if (!els.drop.contains(e.target)) addFiles([...(e.dataTransfer?.files || [])]); });

  els.modelSel.addEventListener('change', () => {
    updateModelHelp(); saveSettings();
    subs.filter((s) => s.status === 'queued').forEach((s) => { s.model = els.modelSel.value; save(s); });
  });
  els.deviceSel.addEventListener('change', saveSettings);
  els.extractSel.addEventListener('change', saveSettings);
  els.keepVideo.addEventListener('change', saveSettings);

  els.startBtn.addEventListener('click', startQueue);
  els.pauseBtn.addEventListener('click', () => {
    pauseRequested = true;
    els.pauseBtn.disabled = true;
    els.pauseBtn.textContent = 'Pausing after this file…';
  });
  els.zipBtn.addEventListener('click', downloadZip);
  els.clearBtn.addEventListener('click', () => {
    if (typeof els.clearDlg.showModal === 'function') els.clearDlg.showModal();
    else if (confirm('Delete every video, transcript and edit stored by Teach-Back Review in this browser?')) clearAll();
  });
  els.clearCancel.addEventListener('click', () => els.clearDlg.close());
  els.clearConfirm.addEventListener('click', async () => { els.clearDlg.close(); await clearAll(); els.clearBtn.focus(); });

  let st = 0;
  els.searchInput.addEventListener('input', () => { clearTimeout(st); st = setTimeout(runSearch, 150); });
  els.scopeSel.addEventListener('change', runSearch);

  const sel = () => subs.find((s) => s.id === selectedId);
  els.copyBtn.addEventListener('click', async () => {
    const sub = sel(); if (!sub) return;
    const ok = await copyText(buildTxt(sub, viewMode === 'orig' ? 'original' : 'edited'));
    toast(ok ? 'Transcript copied to the clipboard.' : 'Copy was blocked by the browser. Use Download TXT instead.');
  });
  els.txtBtn.addEventListener('click', () => { const s = sel(); if (s) downloadTxt(s, 'edited'); });
  els.origBtn.addEventListener('click', () => { const s = sel(); if (s) downloadTxt(s, 'original'); });
  els.revertAllBtn.addEventListener('click', () => {
    const s = sel(); if (!s) return;
    const n = editCount(s);
    if (!n || !confirm(`Undo all ${n} correction${n === 1 ? '' : 's'} in ${s.name}? The original machine transcript will be restored.`)) return;
    s.edits = {}; save(s, true); renderViewer(); renderQueueItem(s); runSearch();
    toast('All corrections were undone.');
  });
  els.viewEdit.addEventListener('click', () => { viewMode = 'edit'; renderViewer(); });
  els.viewOrig.addEventListener('click', () => { viewMode = 'orig'; renderViewer(); });
  els.viewGrade.addEventListener('click', () => { viewMode = 'grade'; renderViewer(); });
  els.closePlayer.addEventListener('click', closePlayer);
  els.reattachInput.addEventListener('change', async () => {
    const f = els.reattachInput.files[0]; els.reattachInput.value = '';
    if (!f || !pendingSeek) return;
    const sub = subs.find((s) => s.id === pendingSeek.id);
    if (!sub) return;
    if (f.name !== sub.name && !confirm(`This file is named ${f.name}, but the submission is ${sub.name}. Use it anyway?`)) return;
    files.set(sub.id, f);
    if (els.keepVideo.checked) store.putMedia(sub.id, f).then(() => { sub.hasMedia = true; save(sub); }).catch(() => {});
    playAt(sub, pendingSeek.t);
  });

  window.addEventListener('beforeunload', (e) => {
    if (running) { e.preventDefault(); e.returnValue = ''; }
  });
}

/* ---------------- start ---------------- */
async function init() {
  loadSettings();
  wire();
  makeWorker();
  storageOK = await store.available();
  if (storageOK) {
    try {
      const saved = await store.allSubs();
      saved.sort((a, b) => a.addedAt - b.addedAt);
      for (const s of saved) {
        s.edits = s.edits || {};
        s.segments = s.segments || [];
        if (ACTIVE.has(s.status)) { s.status = 'queued'; s.stageText = 'Interrupted. Waiting in queue'; s.progress = 0; }
        subs.push(s);
      }
    } catch (e) { console.error(e); }
    store.persist();
    const est = await store.estimate();
    els.storageChip.textContent = 'Saved in this browser only' + (est && est.usage ? ` (${mb(est.usage)} used)` : '');
    els.storageDot.className = 'dot ok';
  } else {
    els.storageChip.textContent = 'Browser storage is off: work is lost when you close the page';
    els.storageDot.className = 'dot warn';
  }
  await initGrading({
    store, subs: () => subs, save, curText, fmt, spoken, playAt, toast, download, copyText, baseName,
    refresh: () => { if (viewMode === 'grade') renderViewer(); subs.forEach(renderQueueItem); },
    queueChanged: (s) => renderQueueItem(s),
    openGrade: (id) => { selectSub(id, true, 'grade'); },
  });
  renderQueue();
  renderViewer();
  const firstDone = subs.find((s) => s.status === 'done');
  if (firstDone) selectSub(firstDone.id, false);
}

init();

/* ---------------- desktop app (installable web app) ---------------- */
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Offline support unavailable', e));
}
let installPrompt = null;
const installItem = document.getElementById('installItem');
const installBtn = document.getElementById('installBtn');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  installItem.hidden = false;
});
installBtn.addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  const choice = await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  installItem.hidden = true;
  if (choice && choice.outcome === 'accepted') toast('Teach-Back Review is installed. Open it from your Dock or Applications folder.');
});
window.addEventListener('appinstalled', () => { installItem.hidden = true; });
// Files opened with "Open With > Teach-Back Review" (Chrome and Edge desktop app)
if ('launchQueue' in window) {
  window.launchQueue.setConsumer(async (params) => {
    if (!params.files || !params.files.length) return;
    const list = [];
    for (const h of params.files) { try { list.push(await h.getFile()); } catch (e) { /* ignore */ } }
    if (list.length) addFiles(list);
  });
}

// Small hook for automated testing and troubleshooting in the browser console.
window.teachBackReview = { get subs() { return subs; }, buildTxt, makeZip };
