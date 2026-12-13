// Project-owned: wires the create form to the contract check (tests/contract.test.ts, spec 110).
import { createElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ContractAdapter, FieldErrors } from "@/lib/contract/engine";
import { TaskForm } from "@/app/_components/task-form";
import { interpretCreateResponse } from "@/lib/tasks/api";
import { validateTask } from "@/lib/tasks/validate";

function text(id: string): string | undefined {
  return document.getElementById(id)?.textContent?.trim() || undefined;
}

// The contract feeds `loc` as a plain dotted name; the API sends it as a path.
function asApiBody(body: unknown): unknown {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (!Array.isArray(detail)) return body;
  return {
    detail: detail.map((entry: Record<string, unknown>) =>
      typeof entry.loc === "string" ? { ...entry, loc: ["body", ...entry.loc.split(".")] } : entry,
    ),
  };
}

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_endpoint, body): FieldErrors => validateTask(body),
  showResponse: async (_endpoint, { status, body }) => {
    try {
      render(
        createElement(TaskForm, {
          createTask: async () => interpretCreateResponse(status, asApiBody(body)),
          onCreated: () => {},
        }),
      );
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await waitFor(() => {
        if (screen.getByRole("button").textContent !== "Add task") throw new Error("still pending");
      });
      // Let the post-await state updates flush.
      await waitFor(() => {
        if (document.querySelector("form")?.getAttribute("aria-busy") === "true") throw new Error("busy");
      });
      const fields: FieldErrors = {};
      const titleMsg = text("task-title-error");
      const dueMsg = text("task-due-date-error");
      if (titleMsg) fields.title = titleMsg;
      if (dueMsg) fields.due_date = dueMsg;
      const form = text("task-form-error");
      return form === undefined ? { fields } : { fields, form };
    } finally {
      cleanup();
    }
  },
};
