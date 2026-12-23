# Responsive Layout, Part 1: Doctor Conflict and Admin Page

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the merge conflict from the doctor page, and make the whole admin page work from 360 px phones to desktop.

**Architecture:** New phone-first files `base.css`, `staff.css` and `print.css` replace `styles.css` on the admin page. HTML ids, `data-*` attributes and class names stay, so `app.js` keeps working. A small `staff-ui.js` adds the "More" menu and the folding Add Patient form. Browser tests with made-up patients record today's behavior first, then prove each screen.

**Tech Stack:** PHP, plain HTML/CSS/JS. Tests: Node 24 `node:test`, `playwright-core` driving the installed Microsoft Edge.

**Spec:** `docs/superpowers/specs/2026-12-23-responsive-layout-design.md`

**Later plans:** doctor page; waiting room; BHW, super admin and removal of `public/assets/styles.css`.

## Global Constraints

- Work on `development`. Do not push until Task 7 passes: between Tasks 3 and 6 some admin screens are unstyled.
- No PHP, API or database changes. No new features.
- Width breakpoints are only `min-width: 768px` (tablet) and `min-width: 1024px` (desktop). Base rules are for phones, from 360 px.
- No `!important` in new files, except `print.css` and `[hidden] { display: none !important; }`.
- A page loads `styles.css` or the new files, never both.
- Keep every existing id, `data-action`, `data-doctor-action`, `data-id` and `data-page`.
- Buttons at least 44 px high. Input text at least 16 px.
- Keep current colors: header `#173653`, page `#F1F5FC`, text `#16324F`, primary `#2563eb`, success `#16a34a`, danger `#dc2626`, warning `#f59e0b`.
- Printed prescription and printed consultation must not change.
- About page wording must not change.
- Made-up patients only in tests. Never use files from `public/uploads/prescriptions/`.
- Leave existing code comments in place.

## Review Focus

1. The queue refreshes while staff type on a phone: typed text stays and the Add Patient form stays open. (Task 4)
2. A desktop user collapsed the side menu, and the same browser opens at phone width: labels still show. (Task 3)
3. Landscape phone, 812x375: every menu item can be reached and content is not squeezed out. (Task 3)
4. The clinic has no internet, so Font Awesome icons do not load: menu items and row buttons still have readable names. (Tasks 3 and 4)
5. Very long unbroken names, playlist links and chat messages wrap and never widen the page. (Tasks 3, 4 and 5)

## File Structure

| File | Purpose |
|---|---|
| `public/assets/css/base.css` | Colors, spacing, text, buttons, badges, forms, cards, table cards, pop-ups |
| `public/assets/css/staff.css` | Header, menu, sign-in and admin screens |
| `public/assets/css/print.css` | Prescription print rules, moved unchanged |
| `public/assets/js/staff-ui.js` | "More" menu and Add Patient folding |
| `tests/layout/package.json` | Test dependency `playwright-core` and `npm test` script |
| `tests/layout/router.php` | PHP server router that answers the API with made-up data |
| `tests/layout/helpers.mjs` | Server start, sign-in, layout checks |
| `tests/layout/*.test.mjs` | The tests |
| `public/admin.html`, `public/doctor.html`, `public/assets/app.js` | Small markup changes |

---

### Task 1: Fix broken markup, with a test tool to prove it

**Files:**
- Create: `tests/layout/package.json`, `tests/layout/router.php`, `tests/layout/helpers.mjs`, `tests/layout/markup.test.mjs`
- Modify: `public/doctor.html:799-862`, `public/admin.html` (logout pop-up near line 1045), `.gitignore`

**Interfaces:**
- Produces, from `helpers.mjs`:
  - `startApp(): Promise<{ baseUrl: string, browser: Browser, stop(): Promise<void> }>` runs `php -S 127.0.0.1:<free port> -t <repo root> tests/layout/router.php` and headless Edge (`channel: 'msedge'`).
  - `openStaff(app, { page: 'admin' | 'doctor', width: number, height?: number, scenario?: string, section?: string, signedIn?: boolean, touch?: boolean, blockCdn?: boolean }): Promise<Page>`. Defaults: height 812, scenario `normal`, signed in, no touch. It sets the scenario cookie, sets `sessionStorage` keys `queue-admin-auth` and `queue-doctor-auth` to `'true'` before load, waits for the first API response, then clicks `[data-page=<section>]` if given.
  - `parentTag(page, selector: string): Promise<string>`, the tag name of the element's parent.
  - `layoutProblems(page): Promise<string[]>`, defined in Task 3.
- Router scenarios, read from cookie `scenario`: `empty`, `normal` (8 patients: 1 serving, 5 waiting, 2 follow-up), `many` (40 patients), `long` (60-character unbroken patient names, playlist URL and chat message). All but `empty` include history entries, 3 prescriptions without image paths (the app then shows `assets/logo.png`), 2 library playlists and 4 messages. Every POST returns `{"success": true}` plus the fields its action normally returns. Other requests return `false` so PHP serves the file.

- [ ] **Step 1: Create the test tool.** Add `node_modules/` to `.gitignore`. In `tests/layout`, set `"type": "module"` and `"test": "node --test"`, then run `npm install --save-dev playwright-core`.

- [ ] **Step 2: Write the failing tests** in `markup.test.mjs`

```js
test('no page contains merge conflict markers', () => {
  for (const f of ['index', 'admin', 'doctor', 'bhw', 'superadmin'])
    assert.doesNotMatch(readFileSync(`${root}/public/${f}.html`, 'utf8'), /^(<{7}|={7}|>{7})/m, f);
});
test('doctor pop-ups are separate blocks', async () => {
  for (const id of ['yakap-half-a4-print-modal', 'yakap-simple-popup', 'logout-confirm-modal'])
    assert.equal(await parentTag(doctor, `#${id}`), 'BODY', id);
});
test('admin alert and footer are not inside the logout pop-up', async () => {
  for (const sel of ['#admin-notification', '.site-credit'])
    assert.equal(await parentTag(admin, sel), 'BODY', sel);
});
```

- [ ] **Step 3: Run** `npm test --prefix tests/layout`. Expected: all three FAIL.

- [ ] **Step 4: Fix `doctor.html`.** Keep both blocks. Remove the three marker lines. Close the print window (`.yakap-print-body`, `.yakap-print-dialog`, `#yakap-half-a4-print-modal`) before the pop-up block starts. The three closing tags after the old `>>>>>>>` line close the pop-up.

- [ ] **Step 5: Fix `admin.html`.** Add the missing `</div>` for `#logout-confirm-modal` before the "Admin Notification Toast" comment. The new patient alert was trapped inside this hidden pop-up, so it now becomes visible on the admin page.

- [ ] **Step 6: Run** `npm test --prefix tests/layout`. Expected: 3 pass.

- [ ] **Step 7: Commit** `fix: resolve doctor page merge conflict and unclosed admin pop-up`

---

### Task 2: Record how the admin page works today

These tests must pass on the old layout first, so they can prove nothing broke later.

**Files:**
- Create: `tests/layout/admin-actions.test.mjs`, `tests/layout/print.test.mjs`, `tests/layout/print-baseline.json`

**Interfaces:**
- Consumes: `startApp`, `openStaff`.
- Produces: `postsFrom(page, act: () => Promise<void>): Promise<object[]>` in `helpers.mjs`, the JSON bodies sent to `api_postgres.php` while `act` runs, without `poll-*` and `get-*` actions.

- [ ] **Step 1: Write the action tests** at 1440x900, one test per row. Each asserts the `action` sent, and the patient `id` where one applies.

| User does | Expected `action` |
|---|---|
| Fill the form and press Add Patient | `add`, with `name`, `philHealthId`, `patientStatus`, `philHealthStatus` |
| Next Patient, Recall, Skip, Finish | the action each button sends today |
| Send to Follow-up, choose Laboratory, Confirm | `send-to-followup` |
| Row buttons: prioritize, edit and save, serve, skip, delete | `prioritize-patient`, `edit`, `serve`, `skip`, `delete` |
| Drag row 4 above row 2 | `reorder-queue`, with `patientIds` in the new order |
| Reset Queue | `reset` |
| Follow-up page: Call Patient, Ready for Doctor | `call-followup`, `ready-for-doctor` |
| History: Edit and save | `edit-history` |
| Send a chat message | `send-message` |
| Video: Save & Apply, Pause | `save-video-config`, `video-control` |
| Prescription: delete and accept the prompt | `delete-prescription` |
| Logout and confirm | sign-in card visible, `#admin-panel` hidden |

Read `app.js` for the exact action of the first button row, and write it into the test as a literal. Accept browser confirm prompts where the app shows them.

- [ ] **Step 2: Write the print tests.**
  - Prescription: open the first prescription's print window, call `emulateMedia({ media: 'print' })` at 1123x794, and compare the rounded `getBoundingClientRect` of `#yakap-printable-a4`, `.yakap-a4-half-left` and `#yakap-print-png-img` with `print-baseline.json`, for one copy and for two copies. With `UPDATE_BASELINE=1` the test writes the file instead.
  - Consultation: stub `window.open`, click Print Consultation, and compare the written HTML with the saved copy in the same file, using the fixed dates from the router.

- [ ] **Step 3: Create the baseline and run everything on the old layout.**
  Run: `UPDATE_BASELINE=1 npm test --prefix tests/layout`, then `npm test --prefix tests/layout`. Expected: all pass. Fix the test, not the app, if one fails here.

- [ ] **Step 4: Commit** `test: record admin actions and print output before layout rebuild`

---

### Task 3: Shared styles, header, sign-in and menu

**Files:**
- Create: `public/assets/css/base.css`, `public/assets/css/staff.css`, `public/assets/css/print.css`, `public/assets/js/staff-ui.js`, `tests/layout/admin-shell.test.mjs`
- Modify: `public/admin.html` (head, header, menu, script tags), `tests/layout/helpers.mjs`

**Interfaces:**
- Produces:
  - `layoutProblems(page): Promise<string[]>`. Returns one line for each: page wider than the window; visible `button, a, input, select, textarea, h1, h2, h3, td, li, img` past the left or right edge; an enabled button, link or field whose center, after scrolling it into view, is covered by something else; a visible button under 44 px high; a text field under 16 px.
  - CSS variables in `base.css`: `--color-header`, `--color-page`, `--color-text`, `--color-primary`, `--color-success`, `--color-danger`, `--color-warning`, `--space-1` to `--space-6` (4, 8, 12, 16, 24, 32 px), `--header-h`, `--bottom-bar-h` (64 px).
  - Table cards: a table with class `card-table` shows each row as a card under 768 px, with each cell's `data-label` as its label.
  - `staff-ui.js`: `initMoreMenu()` and `initAddPatientToggle()`, run on `DOMContentLoaded`. Each does nothing if its elements are missing, because the doctor page will load this file later. Open state is class `is-more-open` on `.admin-sidebar`.

- [ ] **Step 1: Write the failing tests**

```js
for (const width of [360, 390, 768, 1024, 1280, 1440, 1920]) {
  test(`shell and sign-in fit at ${width}`, ...);            // layoutProblems(...) is [] signed out; header and menu only, signed in
}
test('phone bar shows Overview, Queue, Follow-up, History, More', ...);  // exact visible label order at 390
test('More opens Records, Video, Prescription, About and Logout', ...);  // aria-expanded true; choosing one shows its page and closes the menu
test('More closes on Escape and on a tap outside, and focus returns to it', ...);
test('Logout from More resets the menu', ...);               // after signing out, is-more-open is gone
test('saved collapsed menu is ignored on phones and tablets', ...);      // localStorage rhu_sidebar_collapsed = 'true'; labels visible at 390 and 768, hidden at 1440
test('all 8 pages can be reached at 812x375', ...);
test('menu labels are readable without internet icons', ...); // blockCdn: true
test('new patient alert sits below the phone header', ...);   // its top >= header bottom, and it does not cover the bottom bar
test('chat fills the phone screen and its form is reachable', ...);  // scenarios normal and long
```

- [ ] **Step 2: Run** `npm test --prefix tests/layout`. Expected: new tests FAIL, Task 1 and 2 tests pass.

- [ ] **Step 3: Move the print rules.** Copy the `@page` rule and the `@media print` block that starts at `styles.css:6303` into `print.css` without changes.

- [ ] **Step 4: Write `base.css`** with the variables and shared parts above. Port each part's look from `styles.css` (search by class name), using the final values that win today. Pop-ups (`.edit-modal`, `.edit-modal-overlay`, `.modern-modal-overlay`): full screen under 768 px with the action row always visible, centered card from 768 px.

- [ ] **Step 5: Change `admin.html`.**
  - Replace the `styles.css` link with `base.css`, `staff.css` and `print.css`, each with `?v=1`. Add `viewport-fit=cover` to the viewport tag. Load `staff-ui.js?v=1` after `app.js`.
  - Phone header text is "RHU II"; from 768 px it is the current full title. Use two spans, one hidden at each size.
  - Add `data-primary` to the menu buttons `dashboard`, `queue`, `followup` and `history`. Under 768 px their labels read Overview, Queue, Follow-up, History, using a short-label span.
  - Add `<button id="nav-more-btn" class="nav-more" aria-expanded="false" aria-controls="staff-nav">More</button>` and `id="staff-nav"` on the menu. It must not have class `nav-item`, because `app.js` switches pages on every `.nav-item` click.

- [ ] **Step 6: Write the shell in `staff.css`.**
  - Phone: page scrolls; header sticks to the top on one line; `.admin-sidebar` is a fixed bottom bar with `env(safe-area-inset-bottom)` padding. Without `is-more-open`, only `data-primary` items and More show. With it, the other items and Logout show above the bar.
  - Tablet: side menu 88 px wide, icon above label, scrolls by itself. More is hidden.
  - Desktop: header, 270 px menu and content fill `100dvh`, and only the content scrolls. `.collapsed` works only here.
  - `.site-credit` is in normal flow at the end of the content on all sizes. Move the element inside `.admin-main`, after `#admin-panel`, and change the Task 1 footer check from "parent is body" to "not inside `#logout-confirm-modal`".

- [ ] **Step 7: Write `staff-ui.js`** `initMoreMenu()`.

- [ ] **Step 8: Run** `npm test --prefix tests/layout`. Expected: all pass, including Task 2 actions and print. Then view sign-in and menu at 390, 768 and 1440.

- [ ] **Step 9: Commit** `feat: add shared responsive styles and admin menu`

---

### Task 4: Admin queue screen

**Files:**
- Create: `tests/layout/admin-queue.test.mjs`
- Modify: `public/admin.html` (`#page-queue`), `public/assets/app.js` (`renderAdminQueue` row template), `public/assets/css/staff.css`, `public/assets/js/staff-ui.js`

**Interfaces:**
- Consumes: `card-table`, `layoutProblems`, `openStaff`, `postsFrom`.
- Produces: `#add-patient-toggle` (button with `aria-expanded`) and class `is-open` on `.card-add-patient`.

- [ ] **Step 1: Write the failing tests**

```js
// widths 360, 390, 768, 1024, 1280, 1440, 1920 and 812x375; scenarios empty, normal, many, long
test('queue has no layout problems', ...);
test('phone order is current, next, add, waiting', ...);       // by top position at 390, and same order in the HTML
test('add form is closed on phones, open from 768', ...);
test('typed name and open form survive a refresh', ...);       // type, wait for the next two API responses, value and is-open unchanged
test('phone can add, serve, skip and prioritize', ...);        // Task 2 payload checks at 390 with touch: true
test('row cards show Queue No., Patient, Priority, Status labels', ...); // at 390
test('row buttons have names', ...);                           // each .mockup-tbl-btn has a non-empty aria-label
test('drag hint shows only with a mouse', ...);                // hidden with touch: true
```

- [ ] **Step 2: Run** the file. Expected: FAIL.

- [ ] **Step 3: Change the HTML.** Remove the two column wrappers so the four cards are direct children of `.admin-queue-dashboard`, in the order current, next, add, waiting. Put `#add-patient-toggle` in the Add Patient card header. Add `card-table` to `.mockup-queue-table`.

- [ ] **Step 4: Change the row template in `renderAdminQueue`.** Add `data-label` to the queue number, patient, priority and status cells, and an `aria-label` equal to each button's `title`. Change nothing else in the function.

- [ ] **Step 5: Write the styles.**
  - Phone: one column. Next Patient is full width; the other actions are two per row.
  - Tablet: grid areas `"current next" "add add" "waiting waiting"`.
  - Desktop: grid areas `"add next" "current waiting"` at the current column proportions, `align-items: start`, so it looks as it does today.
  - Drag column and hint show only under `@media (hover: hover) and (pointer: fine)`.
  - Names use `overflow-wrap: anywhere`.

- [ ] **Step 6: Write `initAddPatientToggle()`.** It toggles `is-open` and `aria-expanded`, and focuses `#patient-name` on opening. The form stays open after adding, so staff can add several patients in a row.

- [ ] **Step 7: Run** `npm test --prefix tests/layout`. Expected: all pass. View at 390, 768 and 1440 with `normal` and `many`.

- [ ] **Step 8: Commit** `feat: make admin queue responsive`

---

### Task 5: Overview, follow-up, history, records and video screens

**Files:**
- Create: `tests/layout/admin-pages.test.mjs`
- Modify: `public/assets/css/staff.css`, `public/assets/css/base.css`

- [ ] **Step 1: Write the failing tests** for sections `dashboard`, `followup`, `history`, `records` and `video`, at 360, 390, 768, 1024, 1280, 1440, 1920 and 812x375, in scenarios `empty`, `normal`, `many` and `long`:

```js
test('section has no layout problems', ...);
test('overview cards: 2 per row at 390, 4 at 1440', ...);
test('chart is not wider than its card', ...);         // after resizing 1440 to 390 without reload
test('video preview keeps 16:9', ...);
test('edit checkup and follow-up pop-ups keep Save and Cancel in view', ...); // at 390 and 812x375
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Write the styles**, porting today's look by class name: `.dashboard-grid`, `.stat-card`, `.chart-container`, `.queue-list`, `.queue-item`, and the `video-*` and `playlist-item-*` classes. Video cards sit side by side from 1024 px. Playlist IDs and URLs use `overflow-wrap: anywhere`.
- [ ] **Step 4: Run** `npm test --prefix tests/layout`. Expected: all pass. View each section at 390, 768 and 1440.
- [ ] **Step 5: Commit** `feat: make admin overview, lists and video responsive`

---

### Task 6: Prescription and About screens, and their pop-ups

**Files:**
- Modify: `public/assets/app.js` (`renderAdminPrescriptions` row template), `public/admin.html`, `public/assets/css/staff.css`, `public/assets/css/base.css`, `tests/layout/admin-pages.test.mjs`

- [ ] **Step 1: Write the failing tests** at the Task 5 widths and scenarios:

```js
test('prescription and about sections have no layout problems', ...);
test('prescription cards label every value', ...);       // at 390: Rx Number, Patient, Queue #, Uploaded, Doctor, Status
test('tablet table needs no sideways scroll', ...);      // at 768: scrollWidth <= clientWidth on .queue-table-wrap
test('print window: Print Now and Close stay reachable', ...);  // at 390, 768 and 812x375
test('image viewer: Download and Close stay reachable', ...);
```

- [ ] **Step 2: Run** the file. Expected: FAIL.
- [ ] **Step 3: Change the row template.** Add `data-label` to each cell. Replace the inline flex style on the action wrapper with class `rx-actions`, and add `aria-label` to the two icon-only buttons. Add `card-table` to `.yakap-table`. The empty row keeps no label.
- [ ] **Step 4: Write the styles.** On tablets, hide the Doctor and Uploaded columns' headers and show both values under the patient name, using grid placement of the same cells. On screens narrower than the A4 sheet, the preview scrolls inside `.yakap-print-body`; its on-screen size must not affect `print.css`. Port the About styles; do not touch its text.
- [ ] **Step 5: Run** `npm test --prefix tests/layout`. Expected: all pass, including `print.test.mjs` against the old baseline.
- [ ] **Step 6: Commit** `feat: make admin prescriptions and about page responsive`

---

### Task 7: Check with a real database and hand over

**Files:**
- Modify: only what a failed check requires

- [ ] **Step 1: Search the new files.** `!important` appears only in `print.css` and the `[hidden]` rule. `@media (min-width` uses only 768 and 1024. `admin.html` does not load `styles.css`. Every class used in `admin.html` that `styles.css` styled is styled in the new files, or is listed in the commit message as unused.
- [ ] **Step 2: Start the real app** with `docker compose up -d --build` (Docker Desktop must be running). Use made-up patients in this local database.
- [ ] **Step 3: Go through every row of the Task 2 table** at 390 and 1440 against the real database. Also upload a made-up PDF from the doctor page, then receive and print-preview it on the admin page.
- [ ] **Step 4: Confirm the doctor page still works** on the old styles: sign in, serve, notes, prescription print window and pop-up message.
- [ ] **Step 5: Compare desktop before and after** at 1440 with screenshots of all eight admin screens. List any visible difference for the owner.
- [ ] **Step 6: Run** `npm test --prefix tests/layout` once more. Expected: all pass.
- [ ] **Step 7: Ask the owner** to try the admin page on a real phone and tablet, and whether to push `development`.
