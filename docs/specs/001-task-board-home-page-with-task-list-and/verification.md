# Verification — 001 Task board home page with task list and create form

**Result:** pass
**Commit:** a56f8fe · **Base:** 48af550 · **Trace:** 7/7 criteria named by tests · **Cycle:** 2

Since cycle 1 (1612bd2) only `tests/tasks-api.test.ts` changed (+6 lines, commit a56f8fe); no code changed.

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-board-page.test.tsx::AC-001.1 lists every task in API order with YYYY-MM-DD or no date, fetched by the server`; `tests/tasks-api.test.ts::AC-001.1 GETs {API_URL}/tasks without credentials …` | `app/page.tsx:15`, `lib/tasks/api.ts:24`, `lib/tasks/api.ts:99`, `app/_components/task-list.tsx:13` | API order [T2, T1] kept, `<time dateTime>` text `2027-01-15`, no `time` for null; one server-side fetch to `{API_URL}/tasks`, API URL absent from markup |
| AC-001.2 | met | `tests/task-board-page.test.tsx::AC-001.2 shows 'No tasks yet' for an empty list` | `app/_components/task-list.tsx:11`, `lib/tasks/messages.ts` | exact text, zero list items |
| AC-001.3 | met | `tests/task-board-page.test.tsx::AC-001.3 posts title and due date, appends …`, `::AC-001.3 sends due_date null when the date is left empty`; `tests/tasks-api.test.ts::AC-001.3 POSTs {title, due_date} as JSON …` | `app/_components/task-form.tsx:47`, `app/_components/task-form.tsx:54`, `app/_components/task-board.tsx:16`, `app/actions.ts:15`, `lib/tasks/api.ts:70` | body parsed and compared to `{"title":"Buy milk","due_date":"2027-01-15"}` / `null`; task appended at the end; both inputs cleared |
| AC-001.4 | met | `tests/task-board-page.test.tsx::AC-001.4 a %s title sends no request …` (empty, whitespace, 201 chars), `::AC-001.4 an over-long title message names the trimmed count`; `tests/tasks-api.test.ts::AC-001.4 rejects empty, whitespace-only and over-200 titles …` | `lib/tasks/validate.ts:6`, `app/_components/task-form.tsx:36`, `app/actions.ts:11` | exact sentence per case asserted in `tasks-api.test.ts:170` against the same `validateTask` the form renders verbatim; zero POSTs, values kept, list unchanged |
| AC-001.5 | met | `tests/task-board-page.test.tsx::AC-001.5 a 422 on title …`, `::AC-001.5 a 422 on due_date …`; `tests/tasks-api.test.ts::AC-001.5 maps 422 by the last loc element …` | `lib/tasks/api.ts:40`, `app/_components/task-form.tsx:60`, `lib/tasks/messages.ts` | site's own sentence shown, API `msg` not shown, `aria-invalid` on the field, values kept, list unchanged |
| AC-001.6 | met | `tests/task-board-page.test.tsx::AC-001.6 shows the unavailable message instead of the list on %s`; `tests/tasks-api.test.ts::AC-001.6 treats a timeout (5 s abort) as unavailable`, `::AC-001.6 treats a refused connection …`, `::AC-001.6 treats 503, an unlisted status and a non-JSON body …` | `lib/tasks/api.ts:5`, `lib/tasks/api.ts:66`, `lib/tasks/api.ts:83`, `lib/tasks/api.ts:101`, `app/_components/task-list.tsx:10` | the 5 s bound is now asserted: `tasks-api.test.ts:63` expects `AbortSignal.timeout` called with `5000` on `GET` (a 30 s value would fail); refused / 503 / 500 / non-JSON give `{ok:false}`, the page shows the exact sentence in place of the list |
| AC-001.7 | met | `tests/task-board-page.test.tsx::AC-001.7 %s on submit shows the unavailable message next to the form …`; `tests/tasks-api.test.ts::AC-001.7 refused connection and timeout are unavailable and never retried`, `::AC-001.7 503, unlisted status and non-JSON body are unavailable` | `lib/tasks/api.ts:66`, `lib/tasks/api.ts:114`, `app/_components/task-form.tsx:67`, `app/_components/task-form.tsx:106` | `tasks-api.test.ts:155` expects `AbortSignal.timeout(5000)` on `POST`; a single request (no retry), `role="alert"` text, kept values and unchanged list asserted |

Residual note (not a gap in the criterion): the spy checks the value given to `AbortSignal.timeout`, and `tasks-api.test.ts:39`/`:102` check that an `AbortSignal` reaches `fetch`, but not that it is the same object. Code passes it directly (`lib/tasks/api.ts:66`). The spies are restored after the assertion rather than in `afterEach`, so a failing assertion would leak the spy into later tests; harmless since it calls through.

## Tightened acceptance tests

| File | Reason | Asserts the criterion as written |
|---|---|---|
| `tests/tasks-api.test.ts` | AC-001.6, AC-001.7: the 5 s limit on `GET` and `POST /tasks` was not asserted; tests now spy on `AbortSignal.timeout` and expect `5000` (commit a56f8fe) | yes: "no answer within 5 seconds" is now bound to 5000 ms on both methods; the existing failure-kind, message and no-retry assertions are unchanged |

## Non-goals

The spec lists no non-goals. Template-owned layout (`app/layout.tsx`, `SiteHeader`, `SiteFooter`, navigation) is unchanged, and the `globals.css` additions are scoped to `.board`, `.task-*`, `.message-error` and `.visually-hidden`.

## Deviations from the plan

- `tests/task-board-page.test.tsx` is in no task's `files`. It is the red-first acceptance test file written from the criteria. Acceptable.
- `contract/001-persistent-tasks-in-postgres-with-web.json`, `docs/adr/001-server-side-backend-access.md`, `docs/adr/README.md` and `docs/backlog.md` are in no task's `files`. They are generated by the spec tooling (contract copy, spec index) or the ADR named in design.md `## Decisions`. Acceptable.
- `app/_components/task-form.tsx:47` sends `title.trim()`, but design.md says the title is sent as entered. Acceptable: the API trims and stores the trimmed title, so the stored task is the same and AC-001.3's body for "Buy milk" is unchanged.
- `lib/tasks/api.ts:90` logs the `config` failure at `error`, but design.md says `warn`. Acceptable: still one log line, without the title.
- All tasks t1 to t5 are `done: true`. Every screen and state of ux.md is present: list success, empty and error; form idle, pending, success with live region, title errors, 422 title and due_date, 422 naming another field, and unavailable.

## Contract

Matches design.md: the `GET`/`POST` client with `cache: "no-store"`, `AbortSignal.timeout(5000)` and no retry; no `Authorization` header; 422 mapped by the last `loc` element; everything else unavailable; types, DOM hooks and messages as specified. The contract adapter is wired (`tests/contract/adapter.ts`).

## Smoke

`e2e/smoke.spec.ts` adds a read-only `@smoke` check that the `h2` "Tasks" and the "Add task" button show. Both locators are specific to this feature.

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
