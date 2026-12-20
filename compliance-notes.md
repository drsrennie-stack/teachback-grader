# Compliance notes: Teach-Back Review

## 1. Project, files, date

- Project: Teach-Back Review, MedMasters Collaborative faculty tool (browser-based transcription for student Teach-Back videos)
- Files covered: `index.html`, `manifest.webmanifest`, `sw.js`, `css/app.css`, `js/app.js`, `js/transcriber.worker.js`, `js/audio.js`, `js/models.js`, `js/store.js`, `js/zip.js`, `js/grading.js`, `js/grade-ui.js`
- Date: December 19, 2026 (grading panel added December 20, 2026)

## 2. WCAG version and level achieved per criterion

Target: WCAG 2.2 AA everywhere, AAA for text contrast.

| Criterion | Level achieved | How |
|---|---|---|
| 1.1.1 Non-text content | AA | Icon-only buttons (retry, remove) have aria-labels naming the file. Decorative SVGs are aria-hidden. |
| 1.2.x Time-based media | Note | The app plays student-submitted video for faculty review. The transcript produced by the app is the text alternative for that video. |
| 1.3.1 Info and relationships | AA | Landmarks (banner, main, search, contentinfo), one h1, h2 per card, every input has a label (visible or screen-reader-only via for/id). Queue and transcript are ordered lists. |
| 1.3.2 Meaningful sequence | AA | DOM order matches visual order (left column, then right column). |
| 1.4.1 Use of color | AA | Status is written in words ("Done", "Could not transcribe", "Corrected" badge), not shown by color alone. |
| 1.4.3 / 1.4.6 Contrast (text) | AAA | Every text pair is 7:1 or higher (table below). |
| 1.4.4 Resize text | AA | Relative layout and no fixed-height text containers. Browser zoom to 200% still to be spot-checked by a person. |
| 1.4.10 Reflow | AA | Single column below 980 px; tested at 390 px wide with no horizontal scrolling. |
| 1.4.11 Non-text contrast | AA | Input and dropzone borders 4.13:1, focus rings 7.46:1 and higher, progress fill 6.12:1. |
| 1.4.12 Text spacing | AA | No clipped text containers; textareas grow with content. |
| 1.4.13 Content on hover or focus | AA | No hover-only content. |
| 2.1.1 Keyboard | AA | All controls are native buttons, inputs, selects, details/summary and textareas. File picking works by keyboard through the labeled file input. |
| 2.1.2 No keyboard trap | AA | Native dialog returns focus; video player controls are native. |
| 2.2.1 Timing adjustable | AA | Toast messages also appear in persistent status text (queue status, counts). |
| 2.3.3 Animation from interactions | AAA | prefers-reduced-motion removes the card lift and line flash. |
| 2.4.1 Bypass blocks | AA | Skip link to the transcript workspace. |
| 2.4.2 Page titled | AA | "Teach-Back Review, MedMasters Collaborative". |
| 2.4.3 Focus order | AA | Verified Tab order: skip link, file picker, settings, queue items, export, search, viewer. |
| 2.4.6 Headings and labels | AA | Descriptive headings and labels on every control. |
| 2.4.7 Focus visible | AA | 3 px oxblood ring on light surfaces, gold ring on navy. |
| 2.4.11 Focus not obscured | AA | The sticky video player sits above the transcript but scrolls with it and leaves focused lines visible. |
| 1.3.4 Orientation | AA | Installed app and page work in any window shape and orientation. |
| 2.5.3 Label in name | AA | Accessible names start with the visible label text. |
| 2.5.7 Dragging movements | AA | Drag-and-drop always has the "Choose files" button as a single-pointer alternative. |
| 2.5.8 Target size | AA | Buttons, timestamps and text fields are at least 44 by 44 px. |
| 3.2.1 / 3.2.2 On focus, on input | AA | No context changes on focus or input. |
| 3.3.1 Error identification | AA | Failed files show the reason in text on the queue item and in the viewer. |
| 3.3.2 Labels or instructions | AA | Help text under each setting. |
| 3.3.4 Error prevention | AA | Clear-all and undo-all-edits ask for confirmation. Re-transcribing a corrected file asks first. |
| 4.1.2 Name, role, value | AA | View tabs use aria-pressed; settings use native details (expanded state exposed); progress bars have aria-labels. |
| 4.1.3 Status messages | AA | aria-live on queue count, overall status, search count, transcript stats, player note and toast (role="status"). |

## 3. Color contrast audit

| Text and background | Ratio | Result |
|---|---|---|
| Body text #141B2D on white | 17.15:1 | AAA pass |
| Navy headings #0B1530 on white | 18.04:1 | AAA pass |
| Help text #4A5366 on white | 7.72:1 | AAA pass |
| Help text #4A5366 on page #FAFAF9 | 7.39:1 | AAA pass |
| Finished queue status #3A4252 on tint #EDF1F3 | 8.88:1 | AAA pass |
| Navy on tint #EDF1F3 | 15.87:1 | AAA pass |
| Oxblood #8B3A2E on white (eyebrows, timestamps, links) | 7.66:1 | AAA pass |
| Oxblood on hover tint #FBF6F4 | 7.14:1 | AAA pass |
| White on oxblood button #8B3A2E | 7.66:1 | AAA pass |
| White on oxblood hover #6F2D23 | 10.12:1 | AAA pass |
| Gold eyebrow #C9A14A on navy #0B1530 | 7.46:1 | AAA pass |
| Gold title accent #D9BC82 on navy | 9.85:1 | AAA pass |
| Header text #D7DBE6 on navy | 13.03:1 | AAA pass |
| Status chip text #E6E9F0 on navy | 14.84:1 | AAA pass |
| Ink on search highlight #F3E3B8 | 13.47:1 | AAA pass |
| Ink on corrected line #F7F8FA | 16.14:1 | AAA pass |
| White toast text on navy | 18.04:1 | AAA pass |
| Non-text: input and dropzone borders #767D8C on white | 4.13:1 | AA pass (3:1 needed) |
| Non-text: progress fill vs track | 6.12:1 | AA pass |

New pairs in the Grade tab: white on navy #0B1530 (selected mark) 18.04:1; oxblood #8B3A2E score and section points on white 7.66:1; navy on white (unselected mark labels) 18.04:1; unselected mark border #767D8C on white 4.13:1. All reuse pairs audited in the table above.

Disabled buttons are exempt from contrast requirements and are also marked disabled for assistive technology.

## 4. Keyboard navigation flow verified

Tab order (verified in Chrome): skip link, Choose files, Transcription settings (summary), Speech model, Processor, Audio extraction, Keep a copy checkbox, each queue item (open, retry, remove), Start, Pause, Download ZIP, Clear all, search field, search scope, each search result, transcript toolbar (Copy, Download TXT, Download original, Undo all edits), version tabs, each timestamp and transcript line, Undo correction links. In the Grade tab: question picker, zero-rule checkboxes, each key point's Covered/Partly/Missing radio group (arrow keys move within a group), timestamp buttons, comment boxes, incorrect-statement field and Add, drawing radio group, note field and Add, overall comment, the key-points option, Copy for SpeedGrader, Download PDF, Next student. Enter and Space activate every button. The clear-all dialog opens with focus inside and Escape closes it. Clicking a search result moves focus to the matching transcript line.

## 5. Screen reader testing

- Automated: axe-core 4.x scan (WCAG 2.0, 2.1, 2.2 A and AA rules plus best practice) on the fully loaded state with transcripts, an edit, search results, open settings and the video player showing: 0 violations.
- Accessibility tree reviewed in Chrome: every control has a name; timestamps announce as "Play video from 1 minute 5 seconds"; transcript lines announce as "Transcript line at 1 minute 5 seconds, edit text".
- Grade tab (December 20): axe-core scan with key points, evidence, comments and lists showing: 0 violations. Each mark group is a fieldset whose legend is the key point, so a screen reader announces the point with each choice. The score is in an aria-live region.
- Not yet done: a manual pass with VoiceOver (Safari, Mac) and NVDA (Firefox or Chrome, Windows). Listed in TESTING.md section H.

## 6. Known limitations and remediation plan

| Limitation | Plan |
|---|---|
| Manual VoiceOver and NVDA testing not yet done | Run TESTING.md section H before the first grading term |
| Student videos have no captions inside the player | The transcript is the text alternative; a future version could show the current transcript line under the video while it plays |
| Browser storage inside an iframe may be blocked in some browsers | README recommends opening the GitHub Pages link directly for grading |
| Machine transcripts can contain errors, especially medical terms | Instructor correction workflow with the original preserved; "Accurate" and "Most accurate" models for clinical vocabulary |

## 7. Reviewer

Built and audited by Claude (Anthropic) for MedMasters Collaborative, December 19, 2026. Human review pending: Dr. Sharilyn Rennie.
