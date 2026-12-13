import { logger } from "@/lib/logger";
import type { CreateResult, CreateTaskInput, ListResult, Task, TaskField } from "@/lib/tasks/types";

const PATH = "/tasks";
const TIMEOUT_MS = 5000;

type Method = "GET" | "POST";
type Failure = "timeout" | "connection" | "config";
type Raw = { status: number; body: unknown } | { error: Failure };

function isTask(value: unknown): value is Task {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" && typeof v.title === "string" && (typeof v.due_date === "string" || v.due_date === null)
  );
}

function pickTask(value: unknown): Task | null {
  if (!isTask(value)) return null;
  return { id: value.id, title: value.title, due_date: value.due_date };
}

export function interpretListResponse(status: number, body: unknown): ListResult {
  if (status !== 200 || !Array.isArray(body)) return { ok: false };
  const tasks: Task[] = [];
  for (const item of body) {
    const task = pickTask(item);
    if (!task) return { ok: false };
    tasks.push(task);
  }
  return { ok: true, tasks };
}

export function interpretCreateResponse(status: number, body: unknown): CreateResult {
  if (status === 201) {
    const task = pickTask(body);
    return task ? { ok: true, task } : { ok: false, kind: "unavailable" };
  }
  if (status === 422 && typeof body === "object" && body !== null) {
    const detail = (body as { detail?: unknown }).detail;
    if (Array.isArray(detail)) {
      const fields: Partial<Record<TaskField, string>> = {};
      for (const entry of detail) {
        if (typeof entry !== "object" || entry === null) continue;
        const { loc, type } = entry as { loc?: unknown; type?: unknown };
        if (!Array.isArray(loc)) continue;
        const last: unknown = loc[loc.length - 1];
        if ((last === "title" || last === "due_date") && fields[last] === undefined) {
          fields[last] = String(type);
        }
      }
      if (Object.keys(fields).length > 0) return { ok: false, kind: "invalid", fields };
    }
  }
  return { ok: false, kind: "unavailable" };
}

async function call(method: Method, payload?: CreateTaskInput): Promise<Raw> {
  const base = (process.env.API_URL ?? "").trim().replace(/\/+$/, "");
  if (!base) return { error: "config" };
  try {
    const res = await fetch(`${base}${PATH}`, {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...(payload
        ? {
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: payload.title, due_date: payload.due_date }),
          }
        : {}),
    });
    let body: unknown = null;
    try {
      body = JSON.parse(await res.text());
    } catch {
      body = null;
    }
    return { status: res.status, body };
  } catch (err) {
    const name = err instanceof Error ? err.name : "";
    return { error: name === "TimeoutError" || name === "AbortError" ? "timeout" : "connection" };
  }
}

function logFailure(method: Method, raw: Raw, bodyInvalid: boolean): void {
  if ("error" in raw) {
    const fields = { method, path: PATH, error: raw.error };
    if (raw.error === "config") logger.error("tasks api call failed", fields);
    else logger.warn("tasks api call failed", fields);
  } else if (bodyInvalid) {
    logger.warn("tasks api call failed", { method, path: PATH, status: raw.status, error: "invalid_body" });
  } else {
    logger.warn("tasks api call failed", { method, path: PATH, status: raw.status });
  }
}

export async function listTasks(): Promise<ListResult> {
  const raw = await call("GET");
  if ("error" in raw) {
    logFailure("GET", raw, false);
    return { ok: false };
  }
  const result = interpretListResponse(raw.status, raw.body);
  if (!result.ok) logFailure("GET", raw, raw.status === 200);
  return result;
}

export async function createTask(input: CreateTaskInput): Promise<CreateResult> {
  const raw = await call("POST", input);
  if ("error" in raw) {
    logFailure("POST", raw, false);
    return { ok: false, kind: "unavailable" };
  }
  const result = interpretCreateResponse(raw.status, raw.body);
  if (!result.ok) logFailure("POST", raw, raw.status === 201);
  return result;
}
