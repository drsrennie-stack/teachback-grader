# Compliance notes: Teach-Back Review

## 1. Project, files, date

- Project: Teach-Back Review, MedMasters Collaborative faculty tool (browser-based transcription for student Teach-Back videos)
- Files covered: `index.html`, `manifest.webmanifest`, `sw.js`, `css/app.css`, `js/app.js`, `js/transcriber.worker.js`, `js/audio.js`, `js/models.js`, `js/store.js`, `js/zip.js`, `js/grading.js`, `js/grade-ui.js`
- Date: December 19, 2026 (grading panel and Launch Studio skin added December 20, 2026)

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
| 1.4.11 Non-text contrast | AA | Input and button borders 4.99:1, dropzone border and focus ring 8.86:1, progress fill vs track 6.16:1. |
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
| Headings and wordmark #FAFAF9 on page #141416 | 17.62:1 | AAA pass |
| Body text #E4E4E8 on panel #202024 | 12.80:1 | AAA pass |
| Body text #E4E4E8 on panel top #26262B | 11.88:1 | AAA pass |
| Help text #B4B4BB on panel #202024 | 7.88:1 | AAA pass |
| Champagne #D9BC82 eyebrows, timestamps, links, scores on panel #202024 | 8.86:1 | AAA pass |
| Champagne on field #18181B | 9.67:1 | AAA pass |
| Input text #FAFAF9 on field #18181B | 16.96:1 | AAA pass |
| Placeholder #ABABB3 on field #18181B | 7.77:1 | AAA pass |
| Warm accent #F0A08E (danger button, errors, undo links) on panel #202024 | 7.83:1 | AAA pass |
| Warm accent #F0A08E on panel top #26262B | 7.26:1 | AAA pass |
| Warm accent #F0A08E on field #18181B | 8.54:1 | AAA pass |
| White on oxblood button #8B3A2E | 7.66:1 | AAA pass |
| Metal button text #1B1B1D on darkest metal stop #B4B4BA | 8.34:1 | AAA pass |
| Dark text #141416 on champagne (selected mark, badge, search highlight) | 10.05:1 | AAA pass |
| Toast #141416 on #FAFAF9 | 17.62:1 | AAA pass |
| Non-text: input and button borders #8E8E96 on panel #202024 | 4.99:1 | AA pass (3:1 needed) |
| Non-text: dropzone dashed border #D9BC82 on panel | 8.86:1 | AA pass (3:1 needed) |
| Non-text: focus ring #D9BC82 on panel | 8.86:1 | AA pass (3:1 needed) |
| Non-text: progress fill #D9BC82 vs track #3A3A41 | 6.16:1 | AA pass (3:1 needed) |

Launch Studio skin applied December 20, 2026 (charcoal, graphite panels, oxblood, champagne, brushed metal). All ratios above computed with the WCAG relative luminance formula. Grade tab pairs (selected marks, section points, Heard badge) reuse the champagne pairs above.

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
