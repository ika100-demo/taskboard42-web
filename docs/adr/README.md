# Architecture decision records

| ADR | Decision |
|---|---|
| [001](001-server-side-backend-access.md) | Backend APIs are called only from the Next.js server via a lib/<resource>/api.ts client and Server Actions; the browser never calls a backend |
