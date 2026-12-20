// Audio extraction for Teach-Back Review.
// Pulls the soundtrack out of a video file as 16 kHz mono samples, entirely in the browser.
// 1) The browser's own decoder (Web Audio decodeAudioData) handles MP4, MOV, WebM, M4A, MP3, WAV in most browsers.
// 2) FFmpeg.wasm is a backup for anything the browser cannot decode. It is loaded only when needed.

export const SAMPLE_RATE = 16000;
const FFMPEG_CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';

function toMono(buffer) {
  const n = buffer.numberOfChannels;
  if (n === 1) return buffer.getChannelData(0).slice();
  const out = new Float32Array(buffer.length);
  for (let c = 0; c < n; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) out[i] += d[i] / n;
  }
  return out;
}

async function decodeWithBrowser(file) {
  const data = await file.arrayBuffer();
  // An OfflineAudioContext at 16 kHz decodes and resamples in one step.
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let ctx = null;
  try {
    ctx = new Offline(1, SAMPLE_RATE, SAMPLE_RATE);
  } catch (e) {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SAMPLE_RATE });
  }
  const decoded = await new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(data, resolve, reject);
    if (p && typeof p.then === 'function') p.then(resolve, reject);
  });
  if (typeof ctx.close === 'function') { try { await ctx.close(); } catch (e) { /* offline contexts may not close */ } }
  if (decoded.sampleRate !== SAMPLE_RATE) return resample(toMono(decoded), decoded.sampleRate);
  return toMono(decoded);
}

async function resample(samples, fromRate) {
  const len = Math.ceil(samples.length * SAMPLE_RATE / fromRate);
  const ctx = new OfflineAudioContext(1, len, SAMPLE_RATE);
  const buf = ctx.createBuffer(1, samples.length, fromRate);
  buf.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = buf; src.connect(ctx.destination); src.start();
  const out = await ctx.startRendering();
  return out.getChannelData(0).slice();
}

let ffmpegPromise = null;
async function getFFmpeg(onStatus) {
  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      onStatus && onStatus('Loading FFmpeg (first time only)…');
      const { FFmpeg } = await import('./vendor/ffmpeg/index.js');
      const ff = new FFmpeg();
      await ff.load({
        coreURL: await toBlobURL(`${FFMPEG_CORE}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${FFMPEG_CORE}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      return ff;
    })();
    ffmpegPromise.catch(() => { ffmpegPromise = null; });
  }
  return ffmpegPromise;
}

async function toBlobURL(url, type) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not download ' + url + ' (' + res.status + ')');
  return URL.createObjectURL(new Blob([await res.arrayBuffer()], { type }));
}

async function decodeWithFFmpeg(file, onStatus) {
  const ff = await getFFmpeg(onStatus);
  onStatus && onStatus('Extracting audio with FFmpeg…');
  const ext = (file.name.match(/\.[a-z0-9]{1,5}$/i) || ['.bin'])[0].toLowerCase();
  const inName = 'input' + ext;
  const outName = 'output.f32';
  const log = [];
  const onLog = ({ message }) => { log.push(message); if (log.length > 40) log.shift(); };
  ff.on('log', onLog);
  try {
    await ff.writeFile(inName, new Uint8Array(await file.arrayBuffer()));
    const code = await ff.exec(['-i', inName, '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 'f32le', outName]);
    if (code !== 0) {
      const noAudio = log.some((l) => /does not contain any stream|matches no streams|Output file .* does not contain/i.test(l));
      throw new Error(noAudio ? 'This file has no audio track.' : 'FFmpeg could not read this file.');
    }
    const bytes = await ff.readFile(outName);
    const copy = new Uint8Array(bytes.byteLength); copy.set(bytes);
    return new Float32Array(copy.buffer);
  } finally {
    ff.off('log', onLog);
    try { await ff.deleteFile(inName); } catch (e) { /* ignore */ }
    try { await ff.deleteFile(outName); } catch (e) { /* ignore */ }
  }
}

/**
 * Extract 16 kHz mono audio from a File or Blob.
 * @param {File|Blob} file
 * @param {{mode?: 'auto'|'ffmpeg', onStatus?: (s:string)=>void}} opts
 * @returns {Promise<{samples: Float32Array, method: string}>}
 */
export async function extractAudio(file, { mode = 'auto', onStatus } = {}) {
  if (mode !== 'ffmpeg') {
    try {
      onStatus && onStatus('Extracting audio…');
      const samples = await decodeWithBrowser(file);
      if (samples.length > SAMPLE_RATE * 0.2) return { samples, method: 'browser' };
    } catch (e) {
      console.warn('[Teach-Back Review] Browser decoder could not open this file, trying FFmpeg.', e);
    }
  }
  const samples = await decodeWithFFmpeg(file, onStatus);
  if (!samples.length) throw new Error('No audio could be found in this file.');
  return { samples, method: 'ffmpeg' };
}
