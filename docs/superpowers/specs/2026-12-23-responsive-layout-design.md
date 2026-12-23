# Responsive layout rebuild: design

Date: 2026-12-23
Branch: `development`
Status: approved 2026-12-23

Items marked **(my call)** were chosen by Claude, not requested by the owner.

## Why

The site looks scattered on phones and tablets. The owner named this as the first thing to fix in the redesign.

Checked with made-up patients at 375, 768 and 1024 px wide:

- Waiting room, phone: the video covers the waiting list, the page cannot scroll, and the clock is hidden.
- Waiting room, portrait tablet: the waiting list and follow-up cards shrink to their titles, so no patients show.
- Admin queue, phone: the form and buttons run off the right edge.
- Doctor queue: the patient card is squeezed on phones, and the list scrolls sideways on phones and portrait tablets.
- Staff menu, phone: icons without labels, with overlapping badges.
- BHW, phone: the fixed footer covers the list.

Cause: pages are locked to one screen height, so extra content is hidden or overlapped. `styles.css` has 25 width rule blocks using 13 different widths, and about 1,090 lines with `!important`.

## Goals

- All five pages work at any width from 360 px up: waiting room, admin, doctor, BHW, super admin.
- No sideways page scrolling. No hidden, covered or cut-off content.
- Every existing feature keeps working.
- One shared set of styles and screen sizes, so new features do not break the layout again.

## Not in this work

- PHP, API and database changes.
- New features, or changes to how staff work.
- BHW sign-in. Adding a patient there still needs an admin session.
- The API returning prescriptions without a login check. This needs its own fix.
- Filling the Patient Records page. It is always empty today, because no code fills `admin-records-list`. It keeps its place under "More" on phones.
- Reordering patients by touch dragging. Browser drag and drop is unreliable on touch screens. The existing Prioritize button already moves a patient to the top.

## What would make this a failure

- A feature stops working on desktop.
- The printed prescription or the printed consultation changes.
- The waiting room TV needs scrolling to see who is being served.

## Approaches considered

1. **Rebuild the layout page by page. Chosen by the owner.** Removes the cause and gives all pages one look. Takes more work.
2. Patch the broken parts. Fastest, but the conflicting rules stay and will likely break again.
3. Move to a framework such as React. Rejected: it means rewriting about 7,000 lines of working JavaScript to fix a layout problem.

## Decided by the owner

- New phone-first styles, built page by page.
- Keep the PHP, the features and the JavaScript logic.
- Work on the `development` branch.

## Screen sizes (my call)

| Name | Width | Staff menu | Content |
|---|---|---|---|
| Phone | under 768 px | Bottom bar with labels | One column |
| Tablet | 768 to 1023 px | Narrow side menu, icon above label | One or two columns |
| Desktop | 1024 px and up | Current full side menu, can collapse | Current two-column layout |

These are the only two width breakpoints. The waiting room also checks orientation. The saved "collapsed menu" setting applies only on desktop.

## Style files (my call)

```
public/assets/css/base.css      colors, spacing, text, buttons, badges, forms, cards, pop-ups
public/assets/css/staff.css     header, menu, admin, doctor, BHW and super admin screens
public/assets/css/waiting.css   waiting room
public/assets/css/print.css     prescription printing, moved over unchanged
```

- A page stops loading `styles.css` when it moves to the new files. A page never loads both, because the old `!important` rules would override the new ones.
- `public/assets/styles.css` is deleted after the last page moves. The unused root `styles.css` is left alone.
- No `!important` in new files, except in `print.css` and one rule for `[hidden]`.
- Current colors stay: navy and blue for staff, dark for the waiting room. BHW and super admin take the admin style.

## Shared behavior

- Pages grow with their content and scroll normally. Only the desktop staff screens and the waiting room TV fit to one screen.
- Phone header: small logo, "RHU II" and the messages button, on one line.
- Buttons are at least 44 px high. Input text is at least 16 px, so iPhones do not zoom in.
- Pop-up windows fill the screen on phones, with their buttons always reachable.
- The new patient alert sits below the header on phones, not over the content being used.
- The footer credit sits at the end of the page and never floats over content. The About page stays as it is.

## Staff menu on phones

```
Admin:   Overview | Queue | Follow-up | History | More
Doctor:  Overview | Queue | Follow-up | History | More
```

- "More" opens a sheet with the remaining pages and Logout.
- There is one set of `.nav-item[data-page]` buttons for all sizes, because `app.js` uses them for page switching and badges. "More" needs a small new piece of JavaScript, and must not use the `nav-item` class, because every `.nav-item` click switches pages.

## Page designs

### Admin queue

```
PHONE
┌──────────────────────┐
│ ◎ RHU II          💬 │
│ Patient Queue        │
│ CURRENT  #1 Name     │
│ [    Next Patient   ]│
│ [ Recall ] [ Skip   ]│
│ [ Finish ] [Follow-up]
│ NEXT     #2 Name     │
│ [ + Add Patient    v]│
│ Search...            │
│ #2 Name       Senior │
│ Waiting  ⇑ ✎ ▶ » 🗑  │
├──────────────────────┤
│ Overview Queue ...   │
└──────────────────────┘
```

- Phone order: current patient, next patient, add patient, waiting list. The add form starts closed and opens with one tap.
- Tablet: current and next side by side, then the form, then the list.
- Desktop: the current two-column layout.
- Print Consultation and Reset Queue stay at the top. The Reset confirmation does not change.
- The "Drag & Drop" hint shows only on devices with a mouse.

### Doctor queue

- Phone order: current patient, ICD-10 code, notes, action buttons, next patient, waiting list.
- "Finish" and "Prescribe Yakap" come first among the actions while a patient is being served.
- Text being typed in the notes must survive the automatic refresh, as it does today.

### Tables

- On phones, each table row becomes a card with labels: admin and doctor queues, prescriptions and users. Follow-up and history are already card lists and only need to stack properly.
- On tablets, less important columns move under the patient name, so nothing scrolls sideways.
- Rows are drawn in `app.js`. Each cell gets a `data-label` attribute. Existing ids, `data-action`, `data-doctor-action` and `data-id` attributes stay.

### Waiting room

```
TV / LANDSCAPE                 PHONE / PORTRAIT TABLET
┌───────────┬────────────┐     ┌──────────────┐
│ SERVING   │            │     │ RHU II 10:44 │
│   #1      │   VIDEO    │     │ SERVING  #1  │
│ NEXT #2   │            │     │ NEXT     #2  │
│ Waiting   │            │     │ Waiting list │
│ Follow-up │            │     │ Follow-up    │
└───────────┴────────────┘     │ Video        │
                               └──────────────┘
```

- 1024 px and up in landscape: fits one screen with no scrolling. If the waiting list is too long, it shows the patients that fit and a "+N more" line.
- All other sizes: one scrolling column. The clock always shows.
- Video commands and sound do not change.

### BHW and super admin

- They use the shared header, cards, forms and table cards.
- They have no side menu, because each has only one screen.
- The styles inside `superadmin.html` move to `staff.css`.

## Doctor page merge conflict

`public/doctor.html` lines 799 to 859 contain an unresolved merge conflict. Keep both sides, the print window and the small pop-up, because `app.js` uses both. Remove the markers and close each block correctly.

## Build order

1. Fix the doctor page conflict.
2. Shared styles and the whole admin page. Its eight screens share one HTML file, so they move together.
3. Doctor page.
4. Waiting room.
5. BHW, then super admin.
6. Delete the old `public/assets/styles.css`, and point `tests/test_api.php` and `tests/test_frontend.html` at the new files, because both check that it exists.

Each step leaves the site working and can be reviewed by itself.

## How it will be checked

- Widths: 360, 390, 768, 1024, 1280, 1440 and 1920 px, plus landscape phone.
- Data: empty queue, 8 patients, 40 patients, and very long names. Made-up patients only.
- An automatic check on every screen for sideways scrolling, cut-off controls and covered content.
- Actions checked against a real local database: add, edit, serve, recall, skip, finish, follow-up, prioritize, drag on desktop, delete, reset, messages, prescription upload and print, video controls, user management.
- Print preview compared before and after.
- The owner tries it on a real phone, tablet and the waiting room TV before it goes to `main`.

## Left to the builder

- Exact spacing, text sizes and which columns move first on tablets.
- How the "More" sheet opens and closes, as long as it works by touch and keyboard.
