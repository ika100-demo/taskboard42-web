"use client";

import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { validateTask } from "@/lib/tasks/validate";
import { DUE_DATE_MESSAGE, titleMessageForCode } from "@/lib/tasks/messages";
import { UNAVAILABLE_MESSAGE } from "@/lib/tasks/types";
import type { CreateResult, CreateTaskInput, Task } from "@/lib/tasks/types";
import { ErrorMessage } from "./error-message";

export type TaskFormProps = {
  createTask: (input: CreateTaskInput) => Promise<CreateResult>;
  onCreated: (task: Task) => void;
};

export function TaskForm({ createTask, onCreated }: TaskFormProps) {
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [titleError, setTitleError] = useState<string | null>(null);
  const [dueDateError, setDueDateError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const dueDateRef = useRef<HTMLInputElement>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    setTitleError(null);
    setDueDateError(null);
    setFormError(null);
    setAnnouncement("");

    const errors = validateTask({ title, due_date: dueDate });
    if (errors.title) {
      setTitleError(errors.title);
      titleRef.current?.focus();
      return;
    }

    pendingRef.current = true;
    setPending(true);
    let result: CreateResult;
    try {
      result = await createTask({ title: title.trim(), due_date: dueDate || null });
    } catch {
      result = { ok: false, kind: "unavailable" };
    }
    pendingRef.current = false;
    setPending(false);

    if (result.ok) {
      onCreated(result.task);
      setTitle("");
      setDueDate("");
      setAnnouncement(`Task "${result.task.title}" added.`);
      titleRef.current?.focus();
    } else if (result.kind === "invalid") {
      const titleCode = result.fields.title;
      const dueCode = result.fields.due_date;
      if (titleCode !== undefined) setTitleError(titleMessageForCode(titleCode));
      if (dueCode !== undefined) setDueDateError(DUE_DATE_MESSAGE);
      if (titleCode !== undefined) titleRef.current?.focus();
      else if (dueCode !== undefined) dueDateRef.current?.focus();
    } else {
      setFormError(UNAVAILABLE_MESSAGE);
    }
  }

  return (
    <form aria-labelledby="new-task-title" aria-busy={pending ? "true" : undefined} noValidate onSubmit={onSubmit}>
      <div>
        <label htmlFor="task-title">Title</label>
        <input
          ref={titleRef}
          id="task-title"
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-invalid={titleError ? "true" : undefined}
          aria-describedby={titleError ? "task-title-error" : undefined}
        />
        {titleError ? <ErrorMessage id="task-title-error">{titleError}</ErrorMessage> : null}
      </div>
      <div>
        <label htmlFor="task-due-date">Due date (optional)</label>
        <input
          ref={dueDateRef}
          id="task-due-date"
          name="due_date"
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-invalid={dueDateError ? "true" : undefined}
          aria-describedby={dueDateError ? "task-due-date-error" : undefined}
        />
        {dueDateError ? <ErrorMessage id="task-due-date-error">{dueDateError}</ErrorMessage> : null}
      </div>
      <button type="submit" className="btn btn-primary" aria-disabled={pending ? "true" : undefined}>
        {pending ? "Adding…" : "Add task"}
      </button>
      {formError ? (
        <ErrorMessage id="task-form-error" role="alert">
          {formError}
        </ErrorMessage>
      ) : null}
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </form>
  );
}
