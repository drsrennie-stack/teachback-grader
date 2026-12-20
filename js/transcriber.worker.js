// Teach-Back Review transcription worker.
// Runs Whisper (Transformers.js) off the main thread so the dashboard stays responsive.
// Audio arrives as 16 kHz mono Float32 samples. Nothing in this file sends audio or text anywhere.
import { TRANSFORMERS_URL, dtypeFor } from './models.js';

const SR = 16000;
const MAX_WIN = 29.5;   // Whisper listens to 30 seconds at a time
const MIN_WIN = 18;     // look for a pause between 18 and 29.5 seconds to cut the next window
const FRAME = 0.1;      // 100 ms energy frames

let T = null;
let asr = null;
let asrKey = '';
let gpu = null;

async function lib() {
  if (!T) {
    T = await import(TRANSFORMERS_URL);
    T.env.allowLocalModels = false;
    T.env.useBrowserCache = true;
  }
  return T;
}

async function gpuInfo() {
  if (gpu) return gpu;
  gpu = { ok: false, f16: false, reason: 'This browser does not offer WebGPU.' };
  try {
    if (self.navigator && 'gpu' in self.navigator) {
      const adapter = await self.navigator.gpu.requestAdapter();
      const info = adapter ? (adapter.info || {}) : {};
      const software = !!adapter && (info.isFallbackAdapter === true || /swiftshader|software/i.test(info.architecture || '') || /swiftshader|llvmpipe|software/i.test(info.description || ''));
      if (adapter && !software) gpu = { ok: true, f16: adapter.features.has('shader-f16'), reason: '' };
      else if (software) gpu = { ok: false, software: true, f16: false, reason: 'Only a software (emulated) graphics adapter is available, which is slower than the processor path.' };
      else gpu.reason = 'WebGPU is present but no compatible graphics adapter was found.';
    }
  } catch (e) {
    gpu.reason = 'WebGPU could not start: ' + (e && e.message ? e.message : e);
  }
  return gpu;
}

function post(msg, transfer) { self.postMessage(msg, transfer || []); }

async function loadPipeline(modelId, devicePref, jobId) {
  const g = await gpuInfo();
  let device = 'wasm';
  if (devicePref === 'webgpu' || devicePref === 'auto') device = g.ok ? 'webgpu' : 'wasm';
  if (devicePref === 'webgpu' && !g.ok) {
    post({ type: 'note', id: jobId, text: 'WebGPU is not available here, so the processor (WebAssembly) is being used. ' + g.reason });
  }
  const key = modelId + '|' + device;
  if (asr && asrKey === key) return device;
  if (asr) { try { await asr.dispose(); } catch (e) { /* ignore */ } asr = null; asrKey = ''; }

  const { pipeline } = await lib();
  const progress_callback = (p) => {
    if (p.status === 'progress_total') {
      post({ type: 'model', id: jobId, loaded: p.loaded, total: p.total });
    }
  };
  const make = (dev) => pipeline('automatic-speech-recognition', modelId, {
    device: dev,
    dtype: dtypeFor(modelId, dev, g.f16),
    progress_callback,
  });

  post({ type: 'stage', id: jobId, stage: 'model', device });
  try {
    asr = await make(device);
  } catch (e) {
    if (device !== 'webgpu') throw e;
    post({ type: 'note', id: jobId, text: 'The graphics card could not run this model (' + (e.message || e) + '). Switching to the processor.' });
    device = 'wasm';
    asr = await make(device);
  }
  asrKey = modelId + '|' + device;
  return device;
}

// Split long audio into windows of at most 29.5 s, cutting at the quietest moment
// so words are not chopped in half.
function planWindows(audio) {
  const total = audio.length / SR;
  const fl = Math.round(FRAME * SR);
  const nFrames = Math.ceil(audio.length / fl);
  const rms = new Float32Array(nFrames);
  for (let f = 0; f < nFrames; f++) {
    let s = 0; const a = f * fl; const b = Math.min(audio.length, a + fl);
    for (let i = a; i < b; i++) s += audio[i] * audio[i];
    rms[f] = Math.sqrt(s / Math.max(1, b - a));
  }
  const wins = [];
  let start = 0;
  while (start < total - 0.05) {
    if (total - start <= MAX_WIN) { wins.push([start, total]); break; }
    const f0 = Math.floor((start + MIN_WIN) / FRAME);
    const f1 = Math.floor((start + MAX_WIN) / FRAME);
    let best = f1, bestV = Infinity;
    for (let f = f0; f <= f1 && f < nFrames; f++) {
      // average with neighbours so a single quiet frame inside a word is not chosen
      const v = (rms[f - 1] || rms[f]) + rms[f] * 2 + (rms[f + 1] || rms[f]);
      if (v < bestV) { bestV = v; best = f; }
    }
    const cut = Math.min(start + MAX_WIN, (best + 0.5) * FRAME);
    wins.push([start, cut]);
    start = cut;
  }
  return { wins, rms };
}

function windowLoudness(rms, a, b) {
  const f0 = Math.floor(a / FRAME), f1 = Math.max(f0 + 1, Math.floor(b / FRAME));
  let peak = 0;
  for (let f = f0; f < f1 && f < rms.length; f++) peak = Math.max(peak, rms[f]);
  return peak;
}

// Phrases Whisper sometimes invents for silence or music.
const HALLUCINATIONS = /^(\s*(thank you( for watching)?|thanks for watching|you|bye|\[?(music|silence|blank_audio|inaudible)\]?|\.+)[.!\s]*)$/i;

function cleanText(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }

async function transcribe(job) {
  const { id, audio, model, device: devicePref } = job;
  const device = await loadPipeline(model, devicePref, id);
  post({ type: 'stage', id, stage: 'transcribing', device });

  const multilingual = model.includes('large-v3') || !model.endsWith('.en');
  const { wins, rms } = planWindows(audio);
  const duration = audio.length / SR;
  const segments = [];
  const t0 = performance.now();

  for (let w = 0; w < wins.length; w++) {
    const [a, b] = wins[w];
    // Skip near-silent windows; Whisper tends to invent text for silence.
    if (windowLoudness(rms, a, b) < 0.004) {
      post({ type: 'progress', id, done: b, total: duration, window: w + 1, windows: wins.length });
      continue;
    }
    const slice = audio.subarray(Math.floor(a * SR), Math.min(audio.length, Math.ceil(b * SR)));
    const opts = { return_timestamps: true };
    if (multilingual) { opts.language = 'english'; opts.task = 'transcribe'; }
    const before = segments.length;
    const out = await asr(slice, opts);
    const chunks = Array.isArray(out.chunks) && out.chunks.length ? out.chunks : [{ timestamp: [0, b - a], text: out.text }];
    for (const c of chunks) {
      const text = cleanText(c.text);
      if (!text || HALLUCINATIONS.test(text)) continue;
      let s = Array.isArray(c.timestamp) && c.timestamp[0] != null ? c.timestamp[0] : 0;
      let e = Array.isArray(c.timestamp) && c.timestamp[1] != null ? c.timestamp[1] : (b - a);
      s = Math.max(0, Math.min(s, b - a)); e = Math.max(s, Math.min(e, b - a));
      segments.push({ start: +(a + s).toFixed(2), end: +(a + e).toFixed(2), text });
    }
    post({ type: 'progress', id, done: b, total: duration, window: w + 1, windows: wins.length, partial: segments.slice(before) });
  }

  segments.forEach((s, i) => { s.id = 's' + i; });
  post({ type: 'done', id, segments, device, seconds: (performance.now() - t0) / 1000, duration });
}

self.addEventListener('message', async (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'probe') {
    const g = await gpuInfo();
    post({ type: 'probe', gpu: g });
    return;
  }
  if (msg.type === 'transcribe') {
    try {
      await transcribe(msg);
    } catch (e) {
      post({ type: 'error', id: msg.id, message: (e && e.message) ? e.message : String(e) });
    }
  }
});
