# Teach-Back Review

A private, browser-based transcription dashboard for faculty grading student Teach-Back videos. Drop in a batch of videos, and the app pulls out the audio, transcribes it with OpenAI Whisper running inside the browser, and gives you timestamped, searchable, editable transcripts. A built-in grading panel then checks each transcript against your own answer key and rubric and writes the student feedback.

MedMasters Collaborative, LLC.

## What makes it private

- Transcription runs on the faculty member's own computer through Transformers.js (WebGPU when available, WebAssembly otherwise).
- Student videos, audio and transcripts are never uploaded. There is no server, no API key and no per-minute cost.
- The only network requests are for the app's own files, the Whisper model files (Hugging Face, downloaded once and cached by the browser), the fonts and the Transformers.js library (jsDelivr), and the FFmpeg backup decoder (jsDelivr, only if a file needs it). None of these requests contain student data.
- Transcripts, edits, grades and (optionally) copies of the videos are kept in the browser's own storage (IndexedDB) on that computer. **Clear all student data** deletes all of it.
- The answer key is never part of the website. You load it from a file on your computer and it is saved in that browser only. Clearing student data keeps the key; **Remove answer key from this computer** deletes it.

## Files

| File | What it does |
|---|---|
| `index.html` | The dashboard page |
| `css/app.css` | MedMasters faculty dashboard styling |
| `js/app.js` | Queue, editing, search, playback, exports, clear-all |
| `js/grading.js` | Answer key format, spreadsheet import, evidence matching, scoring, feedback text and PDF |
| `js/grade-ui.js` | The Grade tab and the Answer key and rubric card |
| `js/transcriber.worker.js` | Runs Whisper in a background worker so the page stays responsive |
| `js/audio.js` | Extracts 16 kHz mono audio from video (browser decoder first, FFmpeg.wasm backup) |
| `js/models.js` | The model menu (speed versus accuracy) and the Transformers.js version |
| `js/store.js` | Local browser storage (IndexedDB) |
| `js/zip.js` | Builds the "download all" ZIP file without any outside library |
| `js/vendor/ffmpeg/` | FFmpeg.wasm wrapper files (must be served from the same site) |
| `manifest.webmanifest` | Makes the app installable (name, icons, video file types it can open) |
| `sw.js` | Lets the installed app open and work offline (caches app and library files only, never student media) |
| `icons/` | App icons for the Dock and taskbar |
| `.nojekyll` | Tells GitHub Pages to serve every file as-is |
| `TESTING.md` | Functional testing checklist |
| `compliance-notes.md` | Accessibility compliance notes (WCAG 2.2) |

## Grading with your answer key

1. In **Answer key and rubric**, click **Load answer key** and pick your key file. Two kinds work:
   - a JSON key file (`format: teach-back-key`), or
   - a spreadsheet saved as CSV. Click **Download spreadsheet template** to see the columns: Code, Unit, Part, Question, Rubric section (1, 2 or 3), Key point, Listen for. One row per key point; repeat the code on each row.
2. **Listen for** holds the words that show a point was taught. Words separated by commas are alternatives. Groups separated by semicolons must all be heard within three neighbouring transcript lines. `$UP`, `$DOWN` and `$SAME` stand for the usual direction words (rises, increases, falls, no change and so on).
3. Open a finished transcript and click the **Grade** tab. If the question code is in the file name (for example `Jane Doe HT-LEC-A.mp4`) the question is picked for you; otherwise choose it from the list.
4. Points heard in the transcript are marked **Covered** with the line and a timestamp you can click to replay. You make every final call: set Covered, Partly or Missing on each point, add incorrect statements (1 point off each in section 3), set the drawing mark after watching, and tick any automatic-zero rule.
5. Comments are written from your marks in plain student language. Type over any of them. Then **Copy for SpeedGrader**, **Download PDF feedback**, or **Next student**.
6. The ZIP download adds a `feedback` folder and a `grades.csv` for every graded submission.

Rubric points, zero rules and the signature can be changed under **Rubric points, zero rules and signature**. Download the key back as a spreadsheet or JSON there too.

## Deploy on GitHub Pages

1. Create a new repository on GitHub, for example `teach-back-review`. Public or private both work for Pages on paid plans; on a free plan the repository must be public. The repository holds only app code, never student files.
2. Upload everything in this folder, keeping the folder structure (`css/`, `js/`, `js/vendor/ffmpeg/`) and the hidden `.nojekyll` file. On github.com: **Add file > Upload files**, drag the whole folder contents in, then **Commit changes**.
3. Go to **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and press **Save**.
4. After a minute or two the site is live at `https://<your-username>.github.io/teach-back-review/`.
5. Open it in Chrome or Edge, add one short test video, and confirm a transcript appears. The first run downloads the model, so it takes longer.

### Install it as a desktop app (Mac or Windows)

Teach-Back Review is an installable web app, so it can live in your Dock like any other app.

1. Open the GitHub Pages link in **Chrome** or **Edge**.
2. Click **Install as a desktop app** in the header (or the install icon at the right end of the address bar).
3. It now opens in its own window from the Dock, Launchpad or Applications (Chrome Apps folder).
4. Drag videos onto the window to queue them. In Chrome on a Mac you can also right-click a video in Finder and choose **Open With > Teach-Back Review**.
5. After the first transcription, the app and the speech model are stored on your computer, so it opens and transcribes even with no internet.

Safari on macOS Sonoma or later: open the link, then choose **File > Add to Dock**. (Open With from Finder is a Chrome and Edge feature.)

When you publish an update, change `VERSION` at the top of `sw.js` (for example `tbr-v3`) so installed copies pick up the new files.

### Embedding in Kajabi or an LMS

The page already includes the iframe height-sender script. It posts `{ id: 'teach-back-review', type: 'iframe-height', height }` to the parent page whenever the page size changes. Embed it with an iframe and allow fullscreen for the video player:

```html
<iframe id="teach-back-review" src="https://<your-username>.github.io/teach-back-review/" title="Teach-Back Review" style="width:100%;border:0;min-height:900px" allow="fullscreen; clipboard-write"></iframe>
```

Note: browser storage inside an iframe can be partitioned or blocked by some browsers. For daily grading, opening the GitHub Pages link directly is the most reliable.

### Running it locally (optional)

The page uses JavaScript modules and a Web Worker, so it must be served over `http://` (not opened as a `file://`). From this folder run `python3 -m http.server 8000` and open `http://localhost:8000`.

## Choosing a model

| Menu choice | Model | Download | Best for |
|---|---|---|---|
| Fastest | Whisper Tiny (English) | about 40 MB | Quick first pass |
| Balanced (default) | Whisper Base (English) | about 80 MB (about 200 MB on WebGPU) | Most recordings |
| Accurate | Whisper Small (English) | about 250 MB | Anatomy and clinical vocabulary |
| Most accurate | Whisper Large v3 Turbo | about 600 MB to 1 GB | Best accuracy, needs a graphics card (WebGPU) |

Speed measured during testing (4-core cloud machine, no graphics card, Balanced model): a 1 minute 53 second video transcribed in about 40 seconds. A laptop with WebGPU is usually faster.

## Browser support

- **Best:** Chrome or Edge 113+ on Mac or Windows (WebGPU plus fast video decoding).
- **Works:** Safari 18+ and Firefox; they fall back to the processor (WebAssembly) where WebGPU is unavailable.
- Memory: each video is decoded in memory. Large batches are processed one file at a time, so memory use stays at roughly one video at a time. Very long videos (over about an hour) on the Most accurate model may need a computer with 16 GB of RAM.

## Updating the Transformers.js version

The library version is pinned in `js/models.js` (`TRANSFORMERS_URL`). To upgrade, change the version number, then run through `TESTING.md` before publishing.

## Ideas for the next phase

- Competency roll-up across a term (per student, per unit).
- Optional speaker labels and word-level timestamps.
- Faster processor-only mode on GitHub Pages using cross-origin isolation (enables multi-threaded WebAssembly).
