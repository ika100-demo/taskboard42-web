---
spec_id: 001-task-board-home-page-with-task-list-and
title: Task board home page with task list and create form
status: done
priority: P1
shape: web-nextjs
parent: ika100-demo/taskboard42-gitops:001-persistent-tasks-in-postgres-with-web
---

# 001 — Task board home page with task list and create form

## Problem

The Task API keeps tasks in the memory of one process: every restart, redeploy or crash of the API empties the list, and a second replica would hold a different list. The web site of the system has no features yet, so the only way to create or read a task is to call the API by hand. People who want to use the task board therefore cannot rely on it to remember anything, and cannot use it from a browser. Now that the API's create-and-list contract exists, tasks need durable storage and a page people can use.

## System context

Slice of the system plan `001-persistent-tasks-in-postgres-with-web` in `ika100-demo/taskboard42-gitops` for `taskboard42-web` (web-nextjs). The system criteria and the contract below are binding: every criterion of this spec implements one of them and names it: `(system AC-<NNN>.<n>)`.

### System criteria

- **AC-001.3** Given tasks were created through the API, when a person opens the task board home page of the web site, then the page lists every task, in creation order, each showing its title and its due date as `YYYY-MM-DD` (or no date when `due_date` is null); given no task exists, the page shows the text "No tasks yet".
- **AC-001.4** Given the task board home page is open, when a person enters the title "Buy milk" and the due date 2027-01-15 in the create form and submits it, then "Buy milk" with 2027-01-15 appears in the list on the page without a manual reload, the form is cleared, and a following `GET /tasks` on the API contains that task; submitting with the due date left empty creates the task without a due date.
- **AC-001.5** Given the task board home page is open, when a person submits the create form with a title that is empty, only whitespace, or longer than 200 characters, then the page shows a message next to the title field saying what is wrong, the entered values stay in the form, and no task is created (the list on the page and `GET /tasks` are unchanged).
- **AC-001.7** Given the API cannot serve tasks (database or API unreachable), when a person opens the task board home page or submits the create form, then the page still loads and shows the message "Tasks are unavailable right now. Please try again later." instead of the list or next to the form, keeping the entered values, and never a blank page or a raw error.

### Contract

Provider: `taskboard42-api`. Consumer: `taskboard42-web`, which calls the API only from its server at the base URL `API_URL` (`http://taskboard42-api` in the cluster). No authentication on either endpoint; no credentials or `Authorization` header are sent or required.

`POST /tasks`, body `application/json`:

| Field | Type | Rule |
|---|---|---|
| `title` | string, required | trimmed, then 1 to 200 characters; stored trimmed |
| `due_date` | string or null, optional | calendar date `YYYY-MM-DD` (no time, no zone); past dates accepted; absent = `null` |
| any other field (including `id`) | | ignored |

- `201` → `{"id": "<uuid4 string>", "title": "<trimmed title>", "due_date": "YYYY-MM-DD" | null}`; the task is stored durably before the answer.
- `422` → FastAPI's native validation body, nothing stored (see `### Errors`).
- `503` → `{"detail": "storage unavailable"}` when the database cannot be reached; nothing stored.

`GET /tasks`:

- `200` → JSON array of `{"id", "title", "due_date"}` objects, every stored task, in creation order (oldest first), unpaginated; `[]` when none.
- `503` → `{"detail": "storage unavailable"}` when the database cannot be reached.

Probes: `GET /health` answers 200 while the process runs, independent of the database; `GET /ready` answers 200 when the database answers a check query and 503 when it does not.

Data: one table of tasks in the database `postgres` (`id` text/uuid primary key, `title` text, `due_date` date nullable, a creation sequence or timestamp that defines the list order). The schema is created by the API at startup and is the API's private detail; no other component reads it.

### Rules

```yaml
rules:
  - id: title-required
    endpoint: POST /tasks
    field: title
    kind: required
    value: true
    code: missing
    provider: taskboard42-api
    consumers: [taskboard42-web]
  - id: title-min
    endpoint: POST /tasks
    field: title
    kind: min_length
    value: 1
    code: string_too_short
    provider: taskboard42-api
    consumers: [taskboard42-web]
  - id: title-max
    endpoint: POST /tasks
    field: title
    kind: max_length
    value: 200
    code: string_too_long
    provider: taskboard42-api
    consumers: [taskboard42-web]
```

The title lengths count after trimming surrounding whitespace, so a whitespace-only title fails `title-min`. `due_date` must be a real calendar date in exactly `YYYY-MM-DD` form (`"2027-02-30"`, `"tomorrow"`, `"2027-01-15T10:00:00"` and numbers answer 422 naming `due_date`); the web form produces it with a date picker, so it never sends another form, and sends `null` when the field is empty.

### Errors

`service-python` provider:

```yaml
errors:
  status: 422
  body: {list: detail, field: loc, rule: type, message: msg}
  unlisted: {message: "Tasks are unavailable right now. Please try again later."}
  shown: {taskboard42-web: fixed}
```

A 422 names the field in `loc` (`["body", "title"]` or `["body", "due_date"]`); the web site maps it by the last part of `loc` and shows its own English message next to that field (`shown: fixed`), keeping the entered values. A 503 `{"detail": "storage unavailable"}`, any status the contract does not list, a body that is not the listed JSON, a refused connection and a timeout are all treated alike by the web site: it shows "Tasks are unavailable right now. Please try again later." in place of the list (on `GET`) or next to the form (on `POST`), keeps the entered values, logs the status, and never renders a blank page or the raw response.

### Timeouts

- `taskboard42-web` → `GET /tasks` and `POST /tasks`: 5 seconds per request (connect plus answer), no retry; on timeout or refused connection the web site shows the unavailable message as in `### Errors`. A `POST` that timed out is not repeated automatically, so a slow API cannot create the task twice; the person may submit again.
- `taskboard42-api` → database: connect timeout 3 seconds, statement timeout 3 seconds; connections are taken from a pool that drops broken connections and reconnects on the next request, so the API recovers without a restart once the database is back. When the database is down or slow, `POST /tasks` and `GET /tasks` answer 503 `storage unavailable` within 5 seconds, so the web site's timeout is never the first to fire for a database outage.
- `GET /ready` checks the database with a 2 second timeout and answers 503 while it fails; Kubernetes then stops routing to that instance, and the web site's call finds no ready endpoint and gets a refused connection or timeout, which it treats the same way.

### Contract rules

Copy: `contract/001-persistent-tasks-in-postgres-with-web.json`, from plan `001-persistent-tasks-in-postgres-with-web` at `ika100-demo/taskboard42-gitops@b96ba40`. The repo's contract check reads it.

| Rule | Endpoint | Field | Kind | Value | Status | Code | Role |
|---|---|---|---|---|---|---|---|
| title-max | POST /tasks | title | max_length | 200 | 422 | string_too_long | consumer |
| title-min | POST /tasks | title | min_length | 1 | 422 | string_too_short | consumer |
| title-required | POST /tasks | title | required | True | 422 | missing | consumer |

Errors: status 422; body `detail[]` of objects with `loc`, `type`, `msg`; the message shown: the repo's own message at the field; responses the contract does not list: show "Tasks are unavailable right now. Please try again later.".

### Provided by the system

The gitops part of this plan wires these for this repo; rely on them, do not ask for them again:

- env `API_URL=http://taskboard42-api`

### Notes for this repo

The API base URL is read from the environment variable API_URL (in the cluster http://taskboard42-api, set by the gitops entry).
Calls to the API run on the Next.js server (server component / server action or route handler), since API_URL is an in-cluster address.

## Stories

<!-- As a <persona>, I want <goal>, so that <benefit>. -->

## Acceptance criteria

- **AC-001.1** Given `GET {API_URL}/tasks` answers 200 with tasks, when a person opens the home page `/`, then the page lists every task in the order the API returned them, each showing its `title` and its `due_date` as `YYYY-MM-DD`, and no date when `due_date` is null; the browser never calls the API directly, the site's server does (system AC-001.3)
- **AC-001.2** Given `GET {API_URL}/tasks` answers 200 with `[]`, when a person opens the home page, then the page shows the text "No tasks yet" (system AC-001.3)
- **AC-001.3** Given the home page is open, when a person enters the title "Buy milk" and picks the due date 2027-01-15 in the create form and submits it, then `POST {API_URL}/tasks` is sent with `{"title": "Buy milk", "due_date": "2027-01-15"}`, and on 201 the returned task appears at the end of the list without a manual reload and the form is cleared; with the due date left empty the request carries `"due_date": null` (system AC-001.4)
- **AC-001.4** Given the home page is open, when a person submits a title that is empty, only whitespace, or longer than 200 characters after trimming, then no request is sent, a message next to the title field says what is wrong, the entered values stay in the form and the list is unchanged (system AC-001.5)
- **AC-001.5** Given the API answers `POST /tasks` with 422 whose `detail` entry has `loc` ending in `title` or `due_date`, when the form was submitted, then a message is shown next to that field, the entered values stay in the form and the list is unchanged (system AC-001.5)
- **AC-001.6** Given `GET {API_URL}/tasks` fails (connection refused, no answer within 5 seconds, 503 or any status the contract does not list), when a person opens the home page, then the page still loads and shows "Tasks are unavailable right now. Please try again later." in place of the list, never a blank page or a raw error (system AC-001.7)
- **AC-001.7** Given `POST {API_URL}/tasks` fails (connection refused, no answer within 5 seconds, 503 or any status the contract does not list), when a person submits the create form, then the message "Tasks are unavailable right now. Please try again later." is shown next to the form, the entered values stay in the form and the list is unchanged (system AC-001.7)

## Non-goals

## Assumptions

<!-- Spec 149: decisions taken by default, approved with the spec. One bullet each: - **A1** <the decision> (other option: <…>; affects AC-…). A revised one is struck through (~~…~~), never deleted. -->

## Open questions

<!-- Only what may not be decided by default (spec 149): security or access, money, destroying or migrating data, or a request too ambiguous to build. Approval is refused while any is open. Strike answered ones (~~…~~) and fold the answer into the criteria. -->

<!-- Priority levels (spec 196) for the product-manager's PRIORITY line: P0 an outage, data loss, a security problem, or something that blocks all other work; P1 a normal bug or feature; the fallback when nothing signals urgency; P2 cosmetic, a convenience, or something with an easy workaround. A reason is "P<n>: <phrase>", one of: P0: outage, data loss, security problem, blocks all other work; P1: normal bug or feature; P2: cosmetic, convenience, easy workaround. -->

## Changelog

- 2026-12-13 created from the system plan, with its criteria (spec 147)
- 2026-12-13 approved
- 2026-12-13 building
- 2026-12-13 done
