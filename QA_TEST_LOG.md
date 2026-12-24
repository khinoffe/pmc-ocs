# QA test log

| Date | Test | Expected | Actual |
|---|---|---|---|
| 2026-12-23 | CI "quality" on the office portal and records release | schema, types, tests, builds pass | Pass |
| 2026-12-23 | Staging API health after deploy | ok | Pass |
| 2026-12-23 | Menu click (real components, mocked API, Chromium 1366px) | same sidebar element, same position and scroll, one session request | Pass |
| 2026-12-23 | Collapse, then reload | rail 76px, content adjusts, preference kept | Pass |
| 2026-12-23 | Phone 375px: drawer via close button, Escape, outside tap, link | opens and closes; no sideways scroll | Pass |
| 2026-12-24 | Degree application: draft, blocked submit, upload, submit, staff queue, approve, decided view, applicant view, 403 for applicant (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Staging web serves client navigation payload for /staff/personnel | RSC payload | Pass |
| 2026-12-24 | Recruitment application: submit, applicant view, staff review, exam start, save answers, resume with same deadline, submit, PASSED in both views; rejected saves (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Returned application: note shown to applicant, owner-only edit, blocked unless returned, resubmit (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Grading: roster lists enrolled candidates only; refuses unenrolled, over-maximum and candidate accounts; score reaches the transcript (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Cadet registry: create batch, enrol accepted applicant once, refuse candidate accounts and manual graduation, change status (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Held exam: time runs out, saved answer graded, late answers ignored, score hidden, release once by staff only, result then visible (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Staging database: `holdResults` column added and migration recorded | applied | Pass |
| 2026-12-24 | Personnel: account search excludes candidates, position/office mismatch refused, reassignment history, own identity, access refused (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Staging database: position columns, 22 classified positions, 6 retired | as described | Pass |
| 2026-12-24 | Discipline: non-assigned officer refused case and evidence until sent for decision; subject with elevated permissions sees notice only; full lifecycle (unit tests, and real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Handoffs: non-office accounts refused, early-stage application refused, duplicate refused, return, resubmit, receive, complete, history, command view (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Staging database: handoff tables created and migration recorded | applied | Pass |
| 2026-12-24 | Command overview: candidate and office staff refused, counts only, audit totals need audit access (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Search: results limited by role, candidate gets nothing, signed-out refused (real API and Postgres in CI) | each step as described | Pass |
| 2026-12-24 | Summary card layout at 360, 768, 1280 px (sample markup with real stylesheet) | no horizontal overflow | Pass |
| 2026-12-24 | Signed-in browser: every menu page for five roles at 1280 and 390 px, refused pages, phone menu (real browser, API and Postgres in CI, empty data) | loads cleanly, refused where expected | Pass after phone menu focus fix |

## Not tested
- Dashboard summary cards with real accounts.
- Command overview screen in a browser.
- Handoffs screen in a browser (API tested; web only type-checked and built).
- Signed-in use of each function on staging, per role.
- Real Android or iOS devices; screen readers.
- Exam page and dashboard application card in a browser (API tested; web only type-checked and built).
- Grading and cadet registry screens in a browser (API tested; web only type-checked and built).
- Invitations and email history have no automated tests.
