import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction, listTasksAction } from "@/app/actions";

const TASK = { id: "11111111-1111-4111-8111-111111111111", title: "Buy milk", due_date: null };
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.API_URL = "http://api.test";
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.API_URL;
});

describe("createTaskAction", () => {
  it.each([
    ["", "string_too_short"],
    ["   ", "string_too_short"],
    ["a".repeat(201), "string_too_long"],
  ])("rejects title %j without calling the API", async (title, code) => {
    const result = await createTaskAction({ title, due_date: null });
    expect(result).toEqual({ ok: false, kind: "invalid", fields: { title: code } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a non-object input", async () => {
    const result = await createTaskAction(null as unknown as { title: string; due_date: null });
    expect(result).toEqual({ ok: false, kind: "invalid", fields: { title: "string_too_short" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps an empty date to null and posts the title as entered", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(TASK), { status: 201 }));
    const result = await createTaskAction({ title: " Buy milk ", due_date: "" });
    expect(result).toEqual({ ok: true, task: TASK });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ title: " Buy milk ", due_date: null });
  });

  it("passes a date through", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...TASK, due_date: "2027-01-15" }), { status: 201 }));
    await createTaskAction({ title: "Buy milk", due_date: "2027-01-15" });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
  });
});

describe("listTasksAction", () => {
  it("returns the list", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify([TASK]), { status: 200 }));
    expect(await listTasksAction()).toEqual({ ok: true, tasks: [TASK] });
  });
});
