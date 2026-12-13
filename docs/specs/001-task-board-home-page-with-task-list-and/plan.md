---
spec_id: 001-task-board-home-page-with-task-list-and
shape: web-nextjs
spec_hash: 930456071cc6
summary: Task board home page listing tasks from taskboard42-api and a create form, all API calls on the Next.js server
tasks:
  - id: t1
    title: Add the server-side Task API client and its result types
    files: [lib/tasks/types.ts, lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Add title validation, UI messages and the ErrorMessage component
    files: [lib/tasks/validate.ts, lib/tasks/messages.ts, app/_components/error-message.tsx, app/_components/icons.tsx, tests/tasks-validate.test.ts, tests/error-message.test.tsx]
    covers: [AC-001.4, AC-001.5]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t3
    title: Add the TaskList component (list, empty, unavailable)
    files: [app/_components/task-list.tsx, tests/task-list.test.tsx]
    covers: [AC-001.1, AC-001.2, AC-001.6]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
  - id: t4
    title: Add the TaskForm client component and wire the contract check
    files: [app/_components/task-form.tsx, tests/task-form.test.tsx, tests/contract/adapter.ts]
    covers: [AC-001.3, AC-001.4, AC-001.5, AC-001.7]
    parallel_safe: true
    depends_on: [t1, t2]
    done: true
  - id: t5
    title: Replace the starter home page with the task board (actions, board, page, styles)
    files: [app/actions.ts, app/_components/task-board.tsx, app/page.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/actions.test.ts, tests/task-board.test.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7]
    parallel_safe: false
    depends_on: [t1, t2, t3, t4]
    done: true
---

# Plan — 001 Task board home page with task list and create form

The contract, types, DOM hooks and messages all live in [design.md](design.md); every task builds against it. Levels: t1, t2 → t3, t4 → t5.

## t1 — Add the server-side Task API client and its result types

**Files:** lib/tasks/types.ts, lib/tasks/api.ts, tests/tasks-api.test.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.5, AC-001.6, AC-001.7
**Goal:** one module that is the only caller of `taskboard42-api`, turning every answer, failure and timeout into a typed result, so no caller ever sees a raw error.

**Implementation notes:**
- `lib/tasks/types.ts` exactly as in design.md (`Task`, `CreateTaskInput`, `TaskField`, `ListResult`, `CreateResult`, `UNAVAILABLE_MESSAGE`). No imports, so it is safe in client bundles.
- `lib/tasks/api.ts`: `listTasks`, `createTask`, `interpretListResponse`, `interpretCreateResponse`. Read `process.env.API_URL` inside each call; strip a trailing `/`; unset → unavailable.
- `fetch` with `cache: "no-store"`, `signal: AbortSignal.timeout(5000)`, no retry; `POST` sends `Content-Type: application/json` and only `{title, due_date}`, no `Authorization`.
- Parse the body defensively (`res.text()` then `JSON.parse` in try); shape-check every task (`id` string, `title` string, `due_date` string or null).
- 422 mapping by the last element of `loc` to `title` / `due_date`, value `String(type)`; a 422 naming neither field → unavailable.
- Log each non-ok outcome once through `@/lib/logger` (`warn`, fields `method`, `path`, `status` or `error`); never log the title.
- Unit tests stub `globalThis.fetch` (`vi.stubGlobal`): 200 list, `[]`, 503, 500, non-JSON body, wrong shape, rejected fetch, abort (`DOMException` `TimeoutError`), 201, 422 on title / due_date / other field, missing `API_URL`; assert the request URL, method, headers and body.
- `docs/env-vars.md`: add `API_URL` under Core as in design.md `## Config`.

**Done when:** `tests/tasks-api.test.ts` passes and `devbox run quality` is clean; acceptance tests need the UI tasks to pass.

## t2 — Add title validation, UI messages and the ErrorMessage component

**Files:** lib/tasks/validate.ts, lib/tasks/messages.ts, app/_components/error-message.tsx, app/_components/icons.tsx, tests/tasks-validate.test.ts, tests/error-message.test.tsx
**Covers:** AC-001.4, AC-001.5
**Goal:** the pure pieces the form and list share: the client-side title rule, the fixed sentences, and the error message element.

**Implementation notes:**
- `validateTask(body)` per design.md: missing / non-string / empty after trim → "Enter a title."; trimmed length > 200 → "Title must be 200 characters or fewer (it has <n>)."; else `{}`. Matches `FieldErrors` of `lib/contract/engine.ts`.
- `messages.ts`: `titleMessageForCode`, `DUE_DATE_MESSAGE`, `EMPTY_LIST_MESSAGE` exactly as in design.md.
- `icons.tsx`: add `AlertTriangleIcon` (Lucide "triangle-alert" path, through the existing `Icon` wrapper, `aria-hidden`); keep the starter icons and the licence notice (t5 removes the unused icons with the starter page).
- `ErrorMessage({id, role, children})`: `<p id role className="message-error">` with the icon then the sentence; text content is the sentence only. No `"use client"`.
- Tests: boundaries (`""`, `"   "`, 1, 200, 201 chars after trim, padded 200), code mapping, `ErrorMessage` renders id, role and text, icon hidden.

**Done when:** both unit test files pass, coverage stays at the gate, `devbox run quality` is clean.

## t3 — Add the TaskList component (list, empty, unavailable)

**Files:** app/_components/task-list.tsx, tests/task-list.test.tsx
**Covers:** AC-001.1, AC-001.2, AC-001.6
**Goal:** the list area of S1 in its three states.

**Implementation notes:**
- `TaskList({tasks})`: `tasks === null` → `ErrorMessage` with `UNAVAILABLE_MESSAGE` (no `role="alert"`); `[]` → `<p className="task-empty">No tasks yet</p>`; otherwise `<ol className="task-list">` in the given order.
- Each `li`: `<span className="task-title">{title}</span>` and, only when `due_date !== null`, `<time className="task-due" dateTime={due_date}>{due_date}</time>`; the date is rendered verbatim, no locale formatting.
- Key by `id`. Use class names only (styles land in t5's `globals.css`).
- Tests: order preserved, date shown / absent, empty text, unavailable text, no raw content.

**Done when:** `tests/task-list.test.tsx` passes; list-rendering parts of the AC-001.1/.2/.6 acceptance tests that render `TaskList` directly pass.

## t4 — Add the TaskForm client component and wire the contract check

**Files:** app/_components/task-form.tsx, tests/task-form.test.tsx, tests/contract/adapter.ts
**Covers:** AC-001.3, AC-001.4, AC-001.5, AC-001.7
**Goal:** the create form of S1 with every state of ux.md, driven by an injected `createTask` so it is testable without a server.

**Implementation notes:**
- `"use client"`; props `{createTask, onCreated}`; controlled `title` and `dueDate`; DOM ids, labels and ARIA exactly as the design.md DOM hooks table.
- Submit flow per the design.md pseudocode: clear messages, `validateTask`, stop on a title error (no `createTask` call), pending state ("Adding…", `aria-disabled`, `aria-busy` on the form, second submit ignored).
- Outcomes: ok → `onCreated`, clear both inputs, focus title, live region `Task "<title>" added.`; invalid → field messages via `titleMessageForCode` / `DUE_DATE_MESSAGE`, focus first invalid field; unavailable or rejected promise → `#task-form-error` `role="alert"` with `UNAVAILABLE_MESSAGE`, focus stays on the button. Values kept on every non-ok outcome.
- `aria-invalid` / `aria-describedby` set only while a field message is shown.
- `tests/contract/adapter.ts`: `base` → `{title: "Buy milk", due_date: null}`; `validate` → `validateTask(body)`; `showResponse` → render `TaskForm` with `createTask = async () => interpretCreateResponse(status, body)`, type a valid title, submit, wait for the button to read "Add task" again, return `fields` from `#task-title-error` / `#task-due-date-error` (`textContent.trim()`, keyed `title` / `due_date`, only when present) and `form` from `#task-form-error`; unmount (`cleanup`) afterwards.
- Unit tests with `fireEvent` (no user-event package): each state, focus targets, pending lock, rejected promise.

**Done when:** `tests/task-form.test.tsx` and `tests/contract.test.ts` (all cases of `contract/001-persistent-tasks-in-postgres-with-web.json`) pass.

## t5 — Replace the starter home page with the task board (actions, board, page, styles)

**Files:** app/actions.ts, app/_components/task-board.tsx, app/page.tsx, app/globals.css, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/actions.test.ts, tests/task-board.test.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7
**Goal:** assemble S1 at `/`: server-side load, Server Actions, the board wiring form to list, and the styles; remove the starter content and update the starter tests that assert it.

**Implementation notes:**
- `app/actions.ts` (`"use server"`): `createTaskAction` (re-validate, `""` date → `null`, call `createTask`) and `listTasksAction` per design.md.
- `task-board.tsx` (`"use client"`): state `Task[] | null` from `initial`; renders the "New task" section (`TaskForm` with `createTask={createTaskAction}`) then the "Tasks" section (`TaskList`), headings and `aria-labelledby` per design.md; `onCreated` appends, or reloads through `listTasksAction` when the list was unavailable.
- `app/page.tsx`: async, `dynamic = "force-dynamic"`, `metadata.title = "Task board"`, `<main id="main-content">`, `h1` "Task board", sub line, `<TaskBoard initial={await listTasks()} />`.
- Delete `app/_components/feature-card.tsx`; remove the starter icons from `icons.tsx` (keep `Icon`, `AlertTriangleIcon` and the licence notice), so function coverage does not count dead code.
- `globals.css`: `--danger` token for light and dark (at least 4.5:1 on `--surface`), `.board` grid (stacked below 48rem, form column about one third above), `.task-list` rows with dividers, `.task-title { overflow-wrap: anywhere }`, muted `.task-due`, `.task-empty`, `.message-error` (danger colour, left border, icon), form field layout, `.visually-hidden`, optional fade-in under `prefers-reduced-motion: no-preference`; `.card` without hover lift for these surfaces.
- `tests/page.test.tsx`: replace the starter assertions with the board (stub `fetch`, set `API_URL`, `render(await HomePage())`): main landmark, one `h1` "Task board", `h2`s "New task" then "Tasks", unavailable state without `API_URL`.
- `tests/actions.test.ts`, `tests/task-board.test.tsx`: action validation and null-date mapping; append and reload-after-unavailable paths.
- `e2e/home.spec.ts`: drop the "taskboard42-web" `h1` and "Check health" link checks; the locally started app has no `API_URL`, so assert the `h1` "Task board", the form, and the unavailable message; keep the 404 and phone-width checks.
- `e2e/smoke.spec.ts`: add a read-only `@smoke` check that `/` shows the `h2` "Tasks" and the "Add task" button (runs in staging and prod).

**Done when:** all acceptance tests of AC-001.1 to AC-001.7 pass, `devbox run ci` is green (coverage gate included) and `devbox run e2e` passes.
