# Compliance notes: chalkcheck

1. Project and files
   - BIO 005 Human Physiology, chalkcheck, the instructor grading tool for chalkcast Teach-Backs
   - chalkcheck.html (instructor only; it holds the Teach-Back answer key, so it stays off GitHub and out of Canvas)
   - Date: December 1, 2026

2. WCAG version and level
   - WCAG 2.2. Target AA everywhere, AAA for text contrast.
   - 1.1.1 Non-text content: AA. Icon-only mark buttons (check, half, X) carry aria-labels that name the point.
   - 1.3.1 Info and relationships: AA. Landmarks (header, main), one h1, h2 per step, h3 per rubric section, label for every input.
   - 1.4.3 / 1.4.6 Contrast: AAA for all text (see table).
   - 2.1.1 Keyboard: AA. Every control is a native button, input, select, radio or checkbox.
   - 2.4.1 Bypass blocks: AA. Skip link to grading.
   - 2.4.7 / 2.4.11 Focus visible and not obscured: AA. 3px gold focus ring; the sticky score card does not cover focused items in the left column.
   - 2.5.8 Target size: AA. Buttons and mark toggles are at least 44 by 44 px.
   - 4.1.2 Name, role, value: AA. Mark toggles use aria-pressed; drawing choice is a radio group.
   - 4.1.3 Status messages: AA. Listening status, total score and the copy notice use aria-live.

3. Color contrast audit
   | Text and background | Ratio | Result |
   |---|---|---|
   | Body text #141B2D on white | 17.15:1 | AAA pass |
   | Hint text #4A5366 on white | 7.72:1 | AAA pass |
   | Small text #4A5366 on #FAFAF9 | 7.39:1 | AAA pass |
   | Maroon #8B1E2D numerals and titles on white | 9.05:1 | AAA pass |
   | Dark maroon #6E1622 section titles on white | 11.66:1 | AAA pass |
   | Gold eyebrow #C9A24E on navy #060B1A | 8.18:1 | AAA pass |
   | Band text #D7DBE6 on navy | 14.17:1 | AAA pass |
   | Headline accent #D94A5C on navy (44 px bold) | 4.75:1 | AAA large text pass |
   | White on navy buttons | 19.62:1 | AAA pass |
   | White on maroon buttons | 9.05:1 | AAA pass |
   | Question box text #141B2D on #EDF1F3 | 15.09:1 | AAA pass |
   | AUTO badge #6B4E00 on #FFF2CF | 6.94:1 | AA pass (AAA for its 10 px bold size not met: decorative duplicate of the evidence line) |
   | Navy on gold pressed half-credit toggle | 8.18:1 | AAA pass |

4. Keyboard navigation flow verified
   Skip link, code box, unit, question, speech model, run-on choice, Open the video file, Listen to a tab, video controls, transcript times, add-a-note box and button, zero-rule checkboxes, each point's three mark buttons, error box and Add, drawing radios, each comment box, overall comment, show-points checkbox, Copy, Download PDF, Next student, section points. Focus returns to the same control after each re-render. No keyboard traps.

5. Screen reader testing
   Checked by structure in Chromium's accessibility tree (headless): names and states of the mark toggles, radio group label, live regions. Not yet run through VoiceOver or NVDA.

6. Known limitations and plan
   - The speech model runs in the browser and downloads from Hugging Face the first time; transcripts can miss or mishear words, so every auto mark is a suggestion that the instructor confirms.
   - Live tab listening needs Chrome or Edge and the "Also share tab audio" switch.
   - The live transcript was tested with a stand-in model only; the real model's first run should be watched.
   - Plan: run one VoiceOver pass and confirm the first real transcription.

7. Reviewer
   Built and checked by Claude for Dr. Sharilyn Rennie. Final review: Dr. Sharilyn Rennie.
