# Design — 001 Task board home page with task list and create form

## Decisions

- **The browser never talks to the Task API.** The home page is an async Server Component that loads the list on the server; the create form calls a Server Action (`app/actions.ts`), which calls the API. `API_URL` is an in-cluster address and stays server-only (never `NEXT_PUBLIC_*`). (AC-001.1, AC-001.3)
- **One server-side API client, `lib/tasks/api.ts`,** owns every call to `taskboard42-api`: base URL from `API_URL` read at call time (not at module load, so tests and e2e can set it), `cache: "no-store"`, `AbortSignal.timeout(5000)`, no retry. It turns every answer into a typed result (`ListResult`, `CreateResult`) and never throws to its callers, so neither the page nor the form can render a raw error or fall into `app/error.tsx`. (AC-001.6, AC-001.7)
- **Response interpretation is a pure function** (`interpretListResponse`, `interpretCreateResponse`) separate from `fetch`, so the contract check's adapter and unit tests feed `{status, body}` straight into it.
- **Messages are the web site's own** (`shown: fixed`): the API client returns the 422 `type` code per field, `lib/tasks/messages.ts` maps codes to the sentences of ux.md. Client validation (`lib/tasks/validate.ts`) runs in the browser before the Server Action is called, so an invalid title never leaves the page. (AC-001.4, AC-001.5)
- **The list after a create is local state, not a refetch:** the 201 task is appended in the client. Only when the list area showed the unavailable message does the board reload the list through a second Server Action (`listTasksAction`) instead of faking a full list (ux.md, States). No `useRouter`, so the components render in jsdom without a router mock.
- **`/api/ready` stays independent of the Task API.** AC-001.6 requires the page to load while the API is down; a readiness check on the API would take the web site out of the Service exactly then.
- **The page is dynamic** (`export const dynamic = "force-dynamic"`): the list changes per request and no API is reachable at `next build`.
- No new package: `fetch`, `AbortSignal.timeout` and React 19 state cover it.
- The server-side backend-access pattern (a `lib/<resource>/api.ts` client plus Server Actions; the browser never calls a backend) outlives this feature and is recorded in ADR-001 (`docs/adr/001-server-side-backend-access.md`).

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `CreateTaskInput`, `ListResult`, `CreateResult`, `TaskField`, `UNAVAILABLE_MESSAGE` | new |
| `lib/tasks/api.ts` | `listTasks()`, `createTask()`, `interpretListResponse()`, `interpretCreateResponse()`; timeout, logging | new |
| `lib/tasks/validate.ts` | `validateTask(body)`: client-side title rule (trim, 1..200) | new |
| `lib/tasks/messages.ts` | sentences per field and 422 `type` code | new |
| `app/_components/error-message.tsx` | `ErrorMessage`: icon + sentence, error style; used by list and form | new |
| `app/_components/icons.tsx` | adds `AlertTriangleIcon`; starter icons removed with the starter page | changed |
| `app/_components/task-list.tsx` | renders `ol` / "No tasks yet" / unavailable message | new |
| `app/_components/task-form.tsx` | client form: validation, pending state, field and form messages, focus, live region | new |
| `app/_components/task-board.tsx` | client: holds the list state, wires form (with `createTaskAction`) to list | new |
| `app/actions.ts` | `"use server"`: `createTaskAction`, `listTasksAction` | new |
| `app/page.tsx` | async Server Component: `listTasks()` → `TaskBoard` | changed (starter content replaced) |
| `app/_components/feature-card.tsx` | starter card, no longer used | removed |
| `app/globals.css` | board layout, list, form, field/form message, visually-hidden styles, `--danger` token | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateTask` and `TaskForm` | changed |

## Contract

### Upstream (consumed, binding from the spec)

`GET {API_URL}/tasks` and `POST {API_URL}/tasks` exactly as in spec.md `### Contract`, `### Errors`, `### Timeouts`. Request for create: `Content-Type: application/json`, body `{"title": string, "due_date": "YYYY-MM-DD" | null}`; no `Authorization` header.

### Types (`lib/tasks/types.ts`)

```ts
export type Task = { id: string; title: string; due_date: string | null };
export type CreateTaskInput = { title: string; due_date: string | null };
export type TaskField = "title" | "due_date";
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; kind: "invalid"; fields: Partial<Record<TaskField, string>> } // value = 422 `type` code, e.g. "string_too_long"
  | { ok: false; kind: "unavailable" };
export const UNAVAILABLE_MESSAGE = "Tasks are unavailable right now. Please try again later.";
```

### API client (`lib/tasks/api.ts`, server only)

```ts
export async function listTasks(): Promise<ListResult>;
export async function createTask(input: CreateTaskInput): Promise<CreateResult>;
export function interpretListResponse(status: number, body: unknown): ListResult;
export function interpretCreateResponse(status: number, body: unknown): CreateResult;
```

- `API_URL` unset or empty → result as unavailable, logged with `error: "config"`; a trailing `/` is stripped.
- `listTasks`: `GET {API_URL}/tasks`. `200` with an array whose every item has `id: string`, `title: string`, `due_date: string | null` → `{ok: true, tasks}` in the API's order; anything else (other status, body not JSON or not that shape) → `{ok: false}`.
- `createTask`: `POST {API_URL}/tasks` with `{title, due_date}` as given (empty date already `null`). Interpretation:
  - `201` with a valid task object → `{ok: true, task}`;
  - `422` with `detail` an array: for each entry whose `loc` is an array whose last element is `"title"` or `"due_date"`, `fields[last] = String(type)` (first entry per field wins). At least one such field → `{ok: false, kind: "invalid", fields}`; none → unavailable;
  - every other status, a body that is not the listed JSON, a refused connection, an abort after 5 s → `{ok: false, kind: "unavailable"}`.
- Logging: every non-ok outcome logs once via `@/lib/logger`: `logger.warn("tasks api call failed", {method, path: "/tasks", status})` or with `error: "timeout" | "connection" | "invalid_body" | "config"` instead of `status`. Never logs the title.

### Validation (`lib/tasks/validate.ts`, runs in the browser)

```ts
export type FieldErrors = Record<string, string>;            // same shape as lib/contract/engine.ts
export function validateTask(body: Record<string, unknown>): FieldErrors;
```

`title` missing, not a string, or empty after `trim()` → `{title: "Enter a title."}`; trimmed length > 200 → `{title: "Title must be 200 characters or fewer (it has <n>)."}` with `<n>` the trimmed length; otherwise `{}`. `due_date` is not validated here (the date picker produces it).

### Messages (`lib/tasks/messages.ts`)

```ts
export function titleMessageForCode(code: string): string;   // "missing" | "string_too_short" → "Enter a title."; "string_too_long" → "Title must be 200 characters or fewer."; other → "Enter a valid title."
export const DUE_DATE_MESSAGE = "Enter a valid date (YYYY-MM-DD) or leave it empty.";
export const EMPTY_LIST_MESSAGE = "No tasks yet";
```

### Server Actions (`app/actions.ts`, `"use server"`)

```ts
export async function createTaskAction(input: CreateTaskInput): Promise<CreateResult>;
export async function listTasksAction(): Promise<ListResult>;
```

`createTaskAction` treats its input as untrusted: re-runs `validateTask` (an invalid title returns `{ok: false, kind: "invalid", fields: {title: "string_too_short" | "string_too_long"}}` without calling the API), maps `due_date` `""`/missing to `null`, sends the title as entered (the API trims), then returns `createTask(...)`. `listTasksAction` returns `listTasks()`.

### Components (props are the contract the tests render against)

```ts
// app/_components/task-list.tsx: no "use client" needed; rendered inside TaskBoard
export function TaskList(props: { tasks: Task[] | null }): JSX.Element; // null = unavailable

// app/_components/task-form.tsx: "use client"
export function TaskForm(props: {
  createTask: (input: CreateTaskInput) => Promise<CreateResult>;
  onCreated: (task: Task) => void;
}): JSX.Element;

// app/_components/task-board.tsx: "use client"; passes createTaskAction to TaskForm
export function TaskBoard(props: { initial: ListResult }): JSX.Element;

// app/_components/error-message.tsx
export function ErrorMessage(props: { id?: string; role?: "alert"; children: string }): JSX.Element;
```

DOM hooks (stable for tests and the contract adapter):

| Element | Markup |
|---|---|
| new-task section | `<section aria-labelledby="new-task-title">`, `h2#new-task-title` "New task" |
| form | `<form aria-labelledby="new-task-title" noValidate>`; `aria-busy="true"` while pending |
| title input | `<input id="task-title" name="title" type="text">` with `<label for="task-title">Title</label>`; no `maxLength` |
| due date input | `<input id="task-due-date" name="due_date" type="date">`, label "Due date (optional)" |
| title message | `<p id="task-title-error">` (via `ErrorMessage`); input gets `aria-invalid="true"` and `aria-describedby="task-title-error"` while shown |
| due date message | `<p id="task-due-date-error">`, same pattern |
| submit | `<button type="submit" class="btn btn-primary">Add task</button>`; text "Adding…" and `aria-disabled="true"` while pending, clicks ignored |
| form message | `<p id="task-form-error" role="alert">` below the button; text exactly `UNAVAILABLE_MESSAGE` |
| live region | `<p role="status" class="visually-hidden">` always present; after success `Task "<title>" added.` |
| list section | `<section aria-labelledby="tasks-title">`, `h2#tasks-title` "Tasks"; inside `<ol>` of `<li>`: title text, then `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` only when `due_date` is not null |
| empty / unavailable | `<p>` "No tasks yet" / `ErrorMessage` with `UNAVAILABLE_MESSAGE` (no `role="alert"` on page load) |

The message text content is the sentence only (the icon is an `aria-hidden` SVG without text), so `textContent.trim()` equals the sentence.

`TaskForm` behaviour on submit (pseudocode):

```
clear all messages
errors = validateTask({title, due_date})
if errors.title: show it, focus #task-title, return            // AC-001.4, no call
pending = true
result = await createTask({title, due_date: due_date || null})
pending = false
ok          → onCreated(result.task); clear inputs; focus #task-title; announce  // AC-001.3
invalid     → title code → titleMessageForCode; due_date → DUE_DATE_MESSAGE; focus first invalid field  // AC-001.5
unavailable → show form message; keep focus on the button                       // AC-001.7
```

Inputs are controlled; values are kept on every non-ok outcome. A rejected promise from `createTask` (failure of the Server Action call itself) is treated as unavailable.

`TaskBoard`: state `tasks: Task[] | null` from `initial`. `onCreated(task)`: if `tasks !== null` append; else `listTasksAction()` and set `tasks` to its tasks when ok (stays `null` otherwise).

### Page (`app/page.tsx`)

`export const dynamic = "force-dynamic"`; `export const metadata = { title: "Task board" }` (the layout template yields "Task board · taskboard42-web"). `export default async function HomePage()` returns `<main id="main-content">` with `h1` "Task board", the `.section-sub` line "Add a task and see everything on your list.", and `<TaskBoard initial={await listTasks()} />`. Tests render it with `render(await HomePage())` after stubbing global `fetch` and setting `process.env.API_URL`.

## Config

| Variable | Default | Description |
|---|---|---|
| `API_URL` | _(unset: the page shows the unavailable message)_ | Base URL of `taskboard42-api`, server-only; `http://taskboard42-api` in the cluster, set by the gitops entry. |
