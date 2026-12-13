# ADR-001: Server side backend access

**Status:** Proposed (2026-12-13)

## Context

The web UI needs data from backend services such as `taskboard42-api`. Their addresses (`API_URL`) are in-cluster and must not reach the browser, and a backend outage must not break page loads (AC-001.6, AC-001.7).

## Decision

Backend APIs are called only from the Next.js server via a lib/<resource>/api.ts client and Server Actions; the browser never calls a backend

## Consequences

- Backend URLs stay server-only (never `NEXT_PUBLIC_*`), and no CORS setup is needed.
- Each client turns every outcome into a typed result and never throws, so pages and forms show their own messages instead of raw errors.
- Every new resource follows the same layout: `lib/<resource>/api.ts` plus Server Actions in `app/`.
- Interactive updates cost a Server Action round trip rather than a direct browser call.
