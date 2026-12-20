# Teach-Back Review: functional testing checklist

Run this checklist after deploying, after changing the code, and before each grading term. Use real Teach-Back recordings when you can; a short test clip is enough for a quick check.

Mark each line Pass or Fail and note the browser, computer and model you used.

## A. First load

- [ ] Page loads with the navy header, three status chips and the three dashboard cards.
- [ ] The "graphics acceleration" chip reports WebGPU ready (Chrome or Edge on a recent computer) or says the processor is being used.
- [ ] The storage chip says "Saved in this browser only".
- [ ] No errors in the browser console (View > Developer > JavaScript Console).

## B. Adding and queuing files

- [ ] **Choose files** opens a file picker and accepts several videos at once.
- [ ] Dragging several videos onto the dashed box adds them all.
- [ ] Dropping a non-media file (for example a PDF) shows a message and skips it.
- [ ] Files are processed one at a time, in the order added. Each shows its own status line and progress bar.
- [ ] First run only: the status shows the model download percentage.
- [ ] **Pause after this file** finishes the current file, then stops. **Start transcribing** resumes.
- [ ] The X button removes an item (including the one being processed).

## C. Formats

- [ ] MP4 (H.264 and AAC, typical from phones and Zoom)
- [ ] MOV (iPhone)
- [ ] WebM (Chrome screen or camera recordings)
- [ ] An audio file (M4A, MP3 or WAV)
- [ ] Settings > Audio extraction > **Always use FFmpeg**: a file still transcribes (the first time downloads about 31 MB).
- [ ] A video with no audio track shows a clear "no audio" error instead of a blank transcript.

## D. Transcripts

- [ ] Each finished file shows timestamped lines that match what the student said.
- [ ] Clicking a timestamp opens the video player at that moment and plays it.
- [ ] **Close video** hides the player.
- [ ] Typing in a line marks it **Corrected** and shows the original text underneath.
- [ ] **Undo correction** restores that one line.
- [ ] **Original machine transcript** tab shows the untouched text, even after edits.
- [ ] **Undo all edits** asks first, then restores the whole original.
- [ ] Reload the page: transcripts, edits and queue are still there, and timestamps still replay the video (with "Keep a copy of each video" turned on).
- [ ] With "Keep a copy" turned off, after a reload a timestamp asks you to choose the video file again, then plays it.

## E. Search

- [ ] Typing a word lists every matching line across all submissions, with the match highlighted.
- [ ] Search finds your corrected wording, not only the machine wording.
- [ ] "Open submission only" limits results to the transcript on screen.
- [ ] Clicking a result opens that transcript and moves to the line.

## F. Exports

- [ ] **Copy** puts the transcript on the clipboard (paste into a document to check).
- [ ] **Download TXT** saves the instructor version with a header and timestamps.
- [ ] **Download original** saves the untouched machine transcript.
- [ ] **Download all transcripts (ZIP)** saves one ZIP with a corrected TXT per student and an `originals` folder. It opens without errors.

## F2. Grading

- [ ] **Load answer key** with your JSON key file: the card shows the course and the number of questions.
- [ ] **Download spreadsheet template**, open it in Excel, save as CSV and load it: the app asks before replacing the current key, then shows 1 question.
- [ ] Name a test video with a question code (for example `Test HT-LEC-A.mp4`), transcribe it, open the **Grade** tab: the question is picked for you.
- [ ] Points the student said show **Heard** with the line; the timestamp replays the video there.
- [ ] Correct a transcript line in the Instructor version: the Grade tab picks up the corrected words.
- [ ] Change marks, add an incorrect statement, set drawing, tick a zero rule: the score updates each time.
- [ ] **Copy for SpeedGrader** pastes the full feedback with your signature. **Download PDF feedback** opens a one-page PDF.
- [ ] The queue shows "Graded X / 25"; the score survives a reload.
- [ ] **Clear all student data** removes grades but keeps the answer key.

## G. Privacy and clean-up

- [ ] With the browser's Network panel open, transcribe a file: no request contains the video, audio or transcript (only model, library, font and FFmpeg files are fetched).
- [ ] **Clear all student data** asks for confirmation, then empties the queue, transcripts, edits and stored videos. A reload shows nothing left.

## H. Desktop app

- [ ] In Chrome or Edge, the header shows **Install as a desktop app**; installing adds a Dock icon and opens its own window.
- [ ] Dragging videos onto the app window queues them.
- [ ] Chrome on Mac: right-click a video in Finder, **Open With > Teach-Back Review** adds it to the queue.
- [ ] After one transcription, turn off Wi-Fi, reopen the app and transcribe a short file: it still works.

## I. Accessibility spot check

- [ ] Every control can be reached and used with Tab, Shift+Tab, Enter and Space.
- [ ] The skip link appears on the first Tab press and jumps to the transcript area.
- [ ] Focus outlines are clearly visible on every control.
- [ ] VoiceOver (Mac: Command+F5) reads queue status changes, search result counts and toast messages.
- [ ] With "Reduce motion" turned on in system settings, cards do not lift or animate.

---

## Verification record (December 19, 2026)

Tested by Claude in headless Chrome 158 on a 4-core Linux cloud machine with no graphics card (WebAssembly path), plus the WebGPU code path on a software adapter. Test media: real speech recordings (a 60-second TED talk excerpt, a 42-second interview and the 11-second JFK inaugural clip from the Transformers.js sample set) muxed into video files with FFmpeg.

| Check | Result |
|---|---|
| MP4 (H.264/AAC), 1:53 of speech, Balanced model | Pass: 25 timestamped lines, about 40 s to transcribe, text matches the recording |
| MOV, same content | Pass: identical transcript |
| WebM (VP9/Opus), browser decoder, WebGPU path | Pass |
| WebM through the FFmpeg backup | Pass |
| MP3 audio | Pass |
| Video with no audio track | Pass: clear "This file has no audio track." message |
| Drag and drop onto the dashed box | Pass |
| Sequential queue, per-file progress, model download progress | Pass |
| Edit a line, original preserved, Original tab, Undo | Pass |
| Search across submissions, including corrected text | Pass |
| Timestamp replays video at the right time, also after reload | Pass |
| Reload persistence, interrupted job re-queued and finished from stored video | Pass |
| Copy, TXT, original TXT, ZIP (verified with `unzip -t`) | Pass |
| Clear all student data (IndexedDB empty afterwards) | Pass |
| Installable web app: Chrome reports no installability or manifest errors, service worker active | Pass (December 19) |
| Offline: page reload and a new transcription with the network switched off | Pass (December 19) |
| axe-core automated accessibility scan (WCAG 2.0 to 2.2 A/AA plus best practice) | 0 violations |
| Grading (December 20): BIO 005 key loaded (132 questions), question picked from file name, transcript evidence and a typed note matched, manual marks, incorrect statement, drawing, zero rule, comments | Pass: scores matched hand calculation at each step |
| Copy for SpeedGrader text, PDF feedback, ZIP with `feedback/` and `grades.csv`, reload persistence, clear keeps key, CSV template import | Pass (December 20) |
| axe-core scan with the Grade tab open | 0 violations (December 20) |

Not yet tested: Safari, Firefox, a real Mac graphics card (WebGPU hardware), and actual student Teach-Back recordings. Run sections A to H on your own computer with a few real submissions before using it for grading.
