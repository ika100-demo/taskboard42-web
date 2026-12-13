import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TaskForm } from "@/app/_components/task-form";
import { UNAVAILABLE_MESSAGE } from "@/lib/tasks/types";
import type { CreateResult, CreateTaskInput } from "@/lib/tasks/types";

afterEach(cleanup);

function setup(createTask: (input: CreateTaskInput) => Promise<CreateResult>) {
  const onCreated = vi.fn();
  render(<TaskForm createTask={createTask} onCreated={onCreated} />);
  const title = screen.getByLabelText("Title") as HTMLInputElement;
  const due = screen.getByLabelText("Due date (optional)") as HTMLInputElement;
  const submit = () => fireEvent.click(screen.getByRole("button"));
  return { onCreated, title, due, submit };
}

const created: CreateResult = { ok: true, task: { id: "1", title: "Buy milk", due_date: "2027-01-15" } };

describe("TaskForm", () => {
  it("sends the values, clears the form, focuses the title and announces", async () => {
    const createTask = vi.fn(async () => created);
    const { onCreated, title, due, submit } = setup(createTask);
    fireEvent.change(title, { target: { value: "Buy milk" } });
    fireEvent.change(due, { target: { value: "2027-01-15" } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created.ok && created.task));
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: "2027-01-15" });
    expect(title.value).toBe("");
    expect(due.value).toBe("");
    expect(document.activeElement).toBe(title);
    expect(screen.getByRole("status").textContent).toBe('Task "Buy milk" added.');
  });

  it("sends null for an empty due date", async () => {
    const createTask = vi.fn(async () => created);
    const { title, submit, onCreated } = setup(createTask);
    fireEvent.change(title, { target: { value: "Buy milk" } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: null });
  });

  it.each([["empty", ""], ["whitespace", "   "], ["too long", "x".repeat(201)]])(
    "rejects a %s title without a request",
    (_name, value) => {
      const createTask = vi.fn(async () => created);
      const { title, submit } = setup(createTask);
      fireEvent.change(title, { target: { value } });
      submit();
      expect(createTask).not.toHaveBeenCalled();
      expect(document.getElementById("task-title-error")).not.toBeNull();
      expect(title.getAttribute("aria-invalid")).toBe("true");
      expect(title.getAttribute("aria-describedby")).toBe("task-title-error");
      expect(document.activeElement).toBe(title);
      expect(title.value).toBe(value);
    },
  );

  it("shows 422 messages per field, keeps values and focuses the first invalid field", async () => {
    const createTask = vi.fn(async (): Promise<CreateResult> => ({
      ok: false,
      kind: "invalid",
      fields: { due_date: "date_from_datetime_parsing" },
    }));
    const { title, due, submit } = setup(createTask);
    fireEvent.change(title, { target: { value: "Buy milk" } });
    fireEvent.change(due, { target: { value: "2027-01-15" } });
    submit();
    await waitFor(() => expect(document.getElementById("task-due-date-error")).not.toBeNull());
    expect(document.getElementById("task-due-date-error")?.textContent).toBe(
      "Enter a valid date (YYYY-MM-DD) or leave it empty.",
    );
    expect(due.getAttribute("aria-describedby")).toBe("task-due-date-error");
    expect(document.activeElement).toBe(due);
    expect(title.value).toBe("Buy milk");
    expect(due.value).toBe("2027-01-15");
  });

  it("shows a title 422 message and focuses the title", async () => {
    const createTask = vi.fn(async (): Promise<CreateResult> => ({
      ok: false,
      kind: "invalid",
      fields: { title: "string_too_long", due_date: "x" },
    }));
    const { title, submit } = setup(createTask);
    fireEvent.change(title, { target: { value: "Buy milk" } });
    submit();
    await waitFor(() => expect(document.getElementById("task-title-error")).not.toBeNull());
    expect(document.getElementById("task-title-error")?.textContent).toBe("Title must be 200 characters or fewer.");
    expect(document.activeElement).toBe(title);
  });

  it("shows the unavailable message and keeps focus on the button", async () => {
    const createTask = vi.fn(async (): Promise<CreateResult> => ({ ok: false, kind: "unavailable" }));
    const { title, submit } = setup(createTask);
    fireEvent.change(title, { target: { value: "Buy milk" } });
    screen.getByRole("button").focus();
    submit();
    await waitFor(() => expect(document.getElementById("task-form-error")).not.toBeNull());
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(UNAVAILABLE_MESSAGE);
    expect(document.activeElement).toBe(screen.getByRole("button"));
    expect(title.value).toBe("Buy milk");
  });

  it("treats a rejected promise as unavailable", async () => {
    const createTask = vi.fn(async (): Promise<CreateResult> => {
      throw new Error("boom");
    });
    const { title, submit } = setup(createTask);
    fireEvent.change(title, { target: { value: "Buy milk" } });
    submit();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(UNAVAILABLE_MESSAGE));
  });

  it("locks while pending and ignores a second submit", async () => {
    let resolve: (r: CreateResult) => void = () => {};
    const createTask = vi.fn(() => new Promise<CreateResult>((r) => (resolve = r)));
    const { title, submit, onCreated } = setup(createTask);
    fireEvent.change(title, { target: { value: "Buy milk" } });
    submit();
    const button = screen.getByRole("button");
    await waitFor(() => expect(button.textContent).toBe("Adding…"));
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector("form")?.getAttribute("aria-busy")).toBe("true");
    submit();
    expect(createTask).toHaveBeenCalledTimes(1);
    resolve(created);
    await waitFor(() => expect(button.textContent).toBe("Add task"));
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(button.getAttribute("aria-disabled")).toBeNull();
  });

  it("clears earlier messages on the next submit", async () => {
    const createTask = vi.fn(async () => created);
    const { title, submit, onCreated } = setup(createTask);
    submit();
    expect(document.getElementById("task-title-error")).not.toBeNull();
    fireEvent.change(title, { target: { value: "Buy milk" } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(document.getElementById("task-title-error")).toBeNull();
  });
});
