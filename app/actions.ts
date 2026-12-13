"use server";

import { createTask, listTasks } from "@/lib/tasks/api";
import type { CreateResult, CreateTaskInput, ListResult } from "@/lib/tasks/types";
import { validateTask } from "@/lib/tasks/validate";

/** Server Action: the input is untrusted, so the title rule runs again before the API is called. */
export async function createTaskAction(input: CreateTaskInput): Promise<CreateResult> {
  const raw: Record<string, unknown> = typeof input === "object" && input !== null ? input : {};
  const title = raw.title;
  if (validateTask(raw).title) {
    const code = typeof title === "string" && title.trim().length > 0 ? "string_too_long" : "string_too_short";
    return { ok: false, kind: "invalid", fields: { title: code } };
  }
  const dueDate = typeof raw.due_date === "string" && raw.due_date !== "" ? raw.due_date : null;
  return createTask({ title: title as string, due_date: dueDate });
}

export async function listTasksAction(): Promise<ListResult> {
  return listTasks();
}
