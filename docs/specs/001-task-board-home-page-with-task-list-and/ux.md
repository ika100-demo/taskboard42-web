---
spec_id: 001-task-board-home-page-with-task-list-and
spec_hash: 930456071cc6
---

# UX — 001 Task board home page with task list and create form

One screen: the home page `/` becomes the task board. It replaces the starter content of `app/page.tsx` (hero, feature cards, "Get started") and keeps the root layout (skip link, `SiteHeader`, `SiteFooter`). Nothing in this design is fetched by the browser from the API; the page and the form submit go through the site's server.

## Flows

The spec has no stories, so the flows follow the criteria.

### F1 — See my tasks

1. The person opens `/` (from the address bar or the brand link in the header). The site's server loads the tasks and renders the page. (AC-001.1)
2. Tasks exist: the "Tasks" list shows every task in the order the API returned them, each with its title and, when it has one, its due date as `YYYY-MM-DD`. (AC-001.1)
3. No task exists: the list area shows "No tasks yet". (AC-001.2)
4. The tasks cannot be loaded: the page still renders with header, form and footer, and the list area shows "Tasks are unavailable right now. Please try again later." (AC-001.6)

### F2 — Add a task

1. On `/`, the person moves to the "New task" form, types a title ("Buy milk") and, if they want, picks a due date (2027-01-15) with the date picker. (AC-001.3)
2. They press "Add task" (or Enter in the title field). The button shows "Adding…" and cannot be pressed again until an answer comes. (AC-001.3)
3. Success: the new task appears at the end of the list without a reload ("No tasks yet" is replaced by a one-item list), the form is cleared, and the focus goes back to the empty title field, ready for the next task. With the date left empty, the task is created without a date and shows no date. (AC-001.3)

### F3 — Fix a title the page rejects

1. The person submits with the title empty, only spaces, or longer than 200 characters (counted after trimming). (AC-001.4)
2. Nothing is sent. A message below the title field says what is wrong, the title and date stay as entered, the list does not change, and the focus moves to the title field. (AC-001.4)
3. The person corrects the title and submits again (continues as F2 step 2).

### F4 — The API rejects a field

1. The person submits a form the page accepted, and the API answers that the title or the due date is invalid. (AC-001.5)
2. A message below that field says what is wrong, the values stay as entered, the list does not change, and the focus moves to that field. (AC-001.5)

### F5 — The API is unavailable on submit

1. The person submits a valid form and the API refuses, times out (5 s), answers 503 or anything else unlisted. (AC-001.7)
2. "Tasks are unavailable right now. Please try again later." appears directly below the "Add task" button, the values stay in the form, the list does not change, the button is enabled again and keeps the focus so the person can retry. (AC-001.7)

## Screens

### S1 — Task board (home page)

- **Route:** `/` (`app/page.tsx`), page title (metadata) "Task board · taskboard42-web".
- **Purpose:** see every task and add a new one on the same page.
- **Criteria:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7.
- **Reuses:** root layout with skip link, `SiteHeader` and `SiteFooter` (unchanged); `<main id="main-content">` landmark as the layout expects; CSS from `app/globals.css`: `.section`, `.section-head`, `.section-title`, `.section-sub`, `.card` (surface for the form and the list, without the hover lift), `.btn .btn-primary` for the submit button, `:focus-visible` ring. The starter's `FeatureCard`, icons, `.hero` and `.steps` are no longer used on this page.
- **New pieces** (for the architect to place): a create-form client component (field messages, pending state, clearing, appending the returned task), a task list (server-rendered first, then extended by the form), a field-message style, a form-message style and a visually-hidden live region.

Elements, in reading and tab order:

1. Skip link "Skip to content" and the header (from the layout).
2. Page heading `h1` "Task board", with the line below it (`.section-sub`): "Add a task and see everything on your list."
3. **New task** section (`h2` "New task"), a card holding the form (`noValidate`, so the page shows its own messages):
   - Label "Title", text input (`name="title"`, no `maxlength`, so a too-long title can be typed and then explained). Below it the title message, when there is one.
   - Label "Due date (optional)", date input (`type="date"`, `name="due_date"`). Below it the due-date message, when there is one.
   - Button "Add task" (`.btn .btn-primary`, `type="submit"`).
   - Below the button the form message (only for the unavailable case).
4. **Tasks** section (`h2` "Tasks"), a card holding one of:
   - an ordered list `ol` (order matters), one `li` per task: the title (wraps, long titles never overflow), and at the right the due date in a `<time dateTime="2027-01-15">2027-01-15</time>`, muted; a task without due date shows the title only, no placeholder text;
   - the empty text "No tasks yet";
   - the unavailable message.
5. Footer (from the layout).

```
+--------------------------------------------------------------+
| [T] taskboard42-web                  Health  Ready  Metrics  |
+--------------------------------------------------------------+
| Task board                                       (h1)        |
| Add a task and see everything on your list.                  |
|                                                              |
| New task                                         (h2)        |
| +----------------------------------------------------------+ |
| | Title                                                    | |
| | [______________________________________________]         | |
| | ! Enter a title.               (only when invalid)       | |
| | Due date (optional)                                      | |
| | [ yyyy-mm-dd  [cal] ]                                    | |
| | [ Add task ]                                             | |
| | ! Tasks are unavailable right now. Please try again      | |
| |   later.                       (only on failed submit)   | |
| +----------------------------------------------------------+ |
|                                                              |
| Tasks                                            (h2)        |
| +----------------------------------------------------------+ |
| | Buy milk                                     2027-01-15  | |
| |----------------------------------------------------------| |
| | Call the plumber                                         | |
| +----------------------------------------------------------+ |
+--------------------------------------------------------------+
| taskboard42-web          Built with Next.js and ...          |
+--------------------------------------------------------------+
```

Wide screens (above 48rem) may place "New task" and "Tasks" side by side (form left, about one third); narrow screens stack them, form first, as in the sketch. Tab and reading order stay form first in both.

## States

### S1 — list area

| State | When | What the person sees |
|---|---|---|
| Loading | first request to `/` | No client spinner: the server renders the page with the list (the API call is bounded at 5 s). The browser's own page-load indicator is the loading signal. |
| Success | `GET /tasks` 200 with tasks | The ordered list, API order, title plus `YYYY-MM-DD` or title alone. (AC-001.1) |
| Empty | `GET /tasks` 200 `[]` | Muted centred text "No tasks yet". (AC-001.2) |
| Error | refused, timeout, 503, any unlisted status or body | In place of the list: "Tasks are unavailable right now. Please try again later." with a warning sign icon (decorative, `aria-hidden`). The form above stays usable; no stack trace, status code or raw body is shown, and the route error page (`app/error.tsx`, "Something went wrong") must not take over. (AC-001.6) |

### S1 — create form

| State | When | What the person sees |
|---|---|---|
| Empty (idle) | page loaded or after a success | Empty title, empty date, "Add task" enabled, no messages. |
| Loading (submitting) | request in flight | Button text "Adding…", button disabled (`aria-disabled` and ignores clicks), inputs keep their values and stay readable. No second request can be sent. (AC-001.3) |
| Success | API 201 | Returned task appended at the end of the list (if the list showed "No tasks yet", it becomes a one-item list); title and date cleared; all messages removed; the live region announces "Task "Buy milk" added." (AC-001.3) |
| Error — title empty or only spaces | before sending | Below Title: "Enter a title." Values kept, list unchanged, nothing sent. (AC-001.4) |
| Error — title over 200 characters after trimming | before sending | Below Title: "Title must be 200 characters or fewer (it has 214)." with the actual trimmed count. Values kept, list unchanged, nothing sent. (AC-001.4) |
| Error — API 422 on `title` | `loc` ends in `title` | Below Title, by `type`: `missing` or `string_too_short` → "Enter a title."; `string_too_long` → "Title must be 200 characters or fewer."; any other type → "Enter a valid title." Values kept, list unchanged. (AC-001.5) |
| Error — API 422 on `due_date` | `loc` ends in `due_date` | Below Due date: "Enter a valid date (YYYY-MM-DD) or leave it empty." Values kept, list unchanged. (AC-001.5) |
| Error — API 422 naming neither field | `loc` ends in another name | Treated as unlisted: the unavailable message below the button. |
| Error — unavailable | refused, timeout, 503, unlisted status or body | Below the button: "Tasks are unavailable right now. Please try again later." Values kept, list unchanged, button enabled for a manual retry (never retried automatically). (AC-001.7) |

Messages clear on the next submit; a field message is not cleared while typing, so it stays readable until the person tries again. When the list area shows the unavailable message and a submit succeeds, the appended task replaces neither the message nor fakes a full list: the page refreshes the list from the server; if that load still fails, the unavailable message stays and the live region still announces the added task.

## Accessibility

- **Headings:** one `h1` "Task board"; `h2` "New task" and `h2` "Tasks"; each section is labelled by its heading (`aria-labelledby`). No heading levels skipped.
- **Landmarks:** header (`banner`, primary `nav`), `main#main-content` (skip link target), footer (`contentinfo`); the form has an accessible name from its heading.
- **Keyboard order:** skip link → brand → Health → Ready → Metrics → Title → Due date → Add task → (list has no controls) → footer. Enter in the title field submits. The native date input is operable by keyboard.
- **Labels:** every input has a visible `<label for>`: "Title", "Due date (optional)". The button's name is its text ("Add task"; "Adding…" while pending, with `aria-busy="true"` on the form). The list is named by its heading "Tasks".
- **Field messages:** each has an id; the input gets `aria-invalid="true"` and `aria-describedby` pointing at it while the message is shown; removed again when cleared.
- **Focus after each action:**
  - client-side title error (AC-001.4) or API 422 (AC-001.5): focus moves to the first invalid field, so its message is read with it;
  - success (AC-001.3): focus returns to the cleared Title field; the polite live region (`role="status"`, visually hidden, always present in the DOM) announces "Task "<title>" added.";
  - unavailable on submit (AC-001.7): focus stays on "Add task"; the form message has `role="alert"` so it is announced;
  - page load with the list unavailable (AC-001.6): no focus change; the message is plain text in the list area (not an alert on load), reached by reading order under "Tasks".
- **Colour-independent messages:** every error is a text sentence starting with an icon (decorative, `aria-hidden`) and shown in the error colour plus a left border; meaning never depends on colour alone. A new error colour token must reach 4.5:1 contrast on `--surface` in both light and dark themes. Due dates are muted text but also meet 4.5:1 (`--muted` does).
- **Dates:** shown as the literal `YYYY-MM-DD` the API returned, inside `<time dateTime>`; no locale reformatting, so what is read equals what is stored.
- **Motion:** the appended task may fade in only under `prefers-reduced-motion: no-preference`; the existing reduced-motion rules in `globals.css` apply.
- **Zoom and small screens:** layout stacks below 48rem; titles wrap (`overflow-wrap: anywhere`), no horizontal scrolling at 320 px width or 200 % zoom.
