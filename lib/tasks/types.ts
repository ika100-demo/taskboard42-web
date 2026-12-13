export type Task = { id: string; title: string; due_date: string | null };
export type CreateTaskInput = { title: string; due_date: string | null };
export type TaskField = "title" | "due_date";
export type ListResult = { ok: true; tasks: Task[] } | { ok: false };
export type CreateResult =
  | { ok: true; task: Task }
  | { ok: false; kind: "invalid"; fields: Partial<Record<TaskField, string>> } // value = 422 `type` code, e.g. "string_too_long"
  | { ok: false; kind: "unavailable" };
export const UNAVAILABLE_MESSAGE = "Tasks are unavailable right now. Please try again later.";
