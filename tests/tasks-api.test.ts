import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTaskAction, listTasksAction } from "@/app/actions";
import { createTask, interpretCreateResponse, interpretListResponse, listTasks } from "@/lib/tasks/api";
import { UNAVAILABLE_MESSAGE } from "@/lib/tasks/types";
import { titleMessageForCode, DUE_DATE_MESSAGE, EMPTY_LIST_MESSAGE } from "@/lib/tasks/messages";
import { validateTask } from "@/lib/tasks/validate";

const API = "http://api.test";
const T1 = { id: "11111111-1111-4111-8111-111111111111", title: "Buy milk", due_date: "2027-01-15" };
const T2 = { id: "22222222-2222-4222-8222-222222222222", title: "Call the plumber", due_date: null };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.API_URL = API;
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.API_URL;
});

describe("listTasks", () => {
  it("AC-001.1 GETs {API_URL}/tasks without credentials and returns tasks in the API order", async () => {
    fetchMock.mockResolvedValue(json(200, [T2, T1]));
    const result = await listTasks();
    expect(result).toEqual({ ok: true, tasks: [T2, T1] });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit | undefined];
    expect(String(url)).toBe(`${API}/tasks`);
    expect(init?.method ?? "GET").toBe("GET");
    expect(JSON.stringify(init?.headers ?? {}).toLowerCase()).not.toContain("authorization");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("AC-001.1 strips a trailing slash of API_URL", async () => {
    process.env.API_URL = `${API}/`;
    fetchMock.mockResolvedValue(json(200, []));
    await listTasks();
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(`${API}/tasks`);
  });

  it("AC-001.2 returns an empty list for []", async () => {
    fetchMock.mockResolvedValue(json(200, []));
    expect(await listTasks()).toEqual({ ok: true, tasks: [] });
  });

  it("AC-001.6 treats a refused connection as unavailable", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 treats a timeout (5 s abort) as unavailable", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockRejectedValue(new DOMException("The operation was aborted due to timeout", "TimeoutError"));
    expect(await listTasks()).toEqual({ ok: false });
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    timeoutSpy.mockRestore();
  });

  it("AC-001.6 treats 503, an unlisted status and a non-JSON body as unavailable", async () => {
    fetchMock.mockResolvedValueOnce(json(503, { detail: "storage unavailable" }));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValueOnce(json(500, { detail: "boom" }));
    expect(await listTasks()).toEqual({ ok: false });
    fetchMock.mockResolvedValueOnce(new Response("<html>oops</html>", { status: 200 }));
    expect(await listTasks()).toEqual({ ok: false });
  });

  it("AC-001.6 treats an unset API_URL as unavailable without calling fetch", async () => {
    delete process.env.API_URL;
    expect(await listTasks()).toEqual({ ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.6 interpretListResponse accepts only 200 with well-shaped items", () => {
    expect(interpretListResponse(200, [T1])).toEqual({ ok: true, tasks: [T1] });
    expect(interpretListResponse(200, { tasks: [] })).toEqual({ ok: false });
    expect(interpretListResponse(200, [{ id: 1, title: "x", due_date: null }])).toEqual({ ok: false });
    expect(interpretListResponse(503, { detail: "storage unavailable" })).toEqual({ ok: false });
    expect(interpretListResponse(404, [])).toEqual({ ok: false });
  });
});

describe("createTask", () => {
  it("AC-001.3 POSTs {title, due_date} as JSON and returns the 201 task", async () => {
    fetchMock.mockResolvedValue(json(201, T1));
    const result = await createTask({ title: "Buy milk", due_date: "2027-01-15" });
    expect(result).toEqual({ ok: true, task: T1 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe(`${API}/tasks`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
    expect(new Headers(init.headers).get("content-type")).toContain("application/json");
    expect(new Headers(init.headers).get("authorization")).toBeNull();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("AC-001.3 sends due_date null when the date is empty", async () => {
    fetchMock.mockResolvedValue(json(201, { ...T1, due_date: null }));
    await createTask({ title: "Buy milk", due_date: null });
    const init = (fetchMock.mock.calls[0] as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: null });
  });

  it("AC-001.5 maps 422 by the last loc element, carrying the type code", () => {
    expect(
      interpretCreateResponse(422, { detail: [{ loc: ["body", "title"], type: "string_too_long", msg: "x" }] }),
    ).toEqual({ ok: false, kind: "invalid", fields: { title: "string_too_long" } });
    expect(
      interpretCreateResponse(422, { detail: [{ loc: ["body", "due_date"], type: "date_from_datetime_parsing", msg: "x" }] }),
    ).toEqual({ ok: false, kind: "invalid", fields: { due_date: "date_from_datetime_parsing" } });
    expect(
      interpretCreateResponse(422, {
        detail: [
          { loc: ["body", "title"], type: "missing", msg: "x" },
          { loc: ["body", "title"], type: "string_too_short", msg: "x" },
          { loc: ["body", "due_date"], type: "bad", msg: "x" },
        ],
      }),
    ).toEqual({ ok: false, kind: "invalid", fields: { title: "missing", due_date: "bad" } });
  });

  it("AC-001.5 a 422 that names neither field is unavailable", () => {
    expect(interpretCreateResponse(422, { detail: [{ loc: ["body", "other"], type: "x", msg: "x" }] })).toEqual({
      ok: false,
      kind: "unavailable",
    });
    expect(interpretCreateResponse(422, { detail: "nope" })).toEqual({ ok: false, kind: "unavailable" });
  });

  it("AC-001.5 createTask returns invalid fields for a 422 answer", async () => {
    fetchMock.mockResolvedValue(json(422, { detail: [{ loc: ["body", "title"], type: "string_too_short", msg: "m" }] }));
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      ok: false,
      kind: "invalid",
      fields: { title: "string_too_short" },
    });
  });

  it("AC-001.7 refused connection and timeout are unavailable and never retried", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ ok: false, kind: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    fetchMock.mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ ok: false, kind: "unavailable" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(timeoutSpy).toHaveBeenCalledWith(5000);
    timeoutSpy.mockRestore();
  });

  it("AC-001.7 503, unlisted status and non-JSON body are unavailable", async () => {
    expect(interpretCreateResponse(503, { detail: "storage unavailable" })).toEqual({ ok: false, kind: "unavailable" });
    expect(interpretCreateResponse(500, null)).toEqual({ ok: false, kind: "unavailable" });
    expect(interpretCreateResponse(200, T1)).toEqual({ ok: false, kind: "unavailable" });
    expect(interpretCreateResponse(201, "not json object")).toEqual({ ok: false, kind: "unavailable" });
    fetchMock.mockResolvedValueOnce(new Response("<html/>", { status: 201 }));
    expect(await createTask({ title: "x", due_date: null })).toEqual({ ok: false, kind: "unavailable" });
  });
});

describe("validateTask and messages", () => {
  it("AC-001.4 rejects empty, whitespace-only and over-200 titles, counting after trim", () => {
    expect(validateTask({ title: "" })).toEqual({ title: "Enter a title." });
    expect(validateTask({ title: "   " })).toEqual({ title: "Enter a title." });
    expect(validateTask({})).toEqual({ title: "Enter a title." });
    expect(validateTask({ title: "a".repeat(201) })).toEqual({
      title: "Title must be 200 characters or fewer (it has 201).",
    });
    expect(validateTask({ title: `  ${"a".repeat(200)}  ` })).toEqual({});
    expect(validateTask({ title: "Buy milk", due_date: "" })).toEqual({});
  });

  it("AC-001.5 maps 422 type codes to the site's own messages", () => {
    expect(titleMessageForCode("missing")).toBe("Enter a title.");
    expect(titleMessageForCode("string_too_short")).toBe("Enter a title.");
    expect(titleMessageForCode("string_too_long")).toBe("Title must be 200 characters or fewer.");
    expect(titleMessageForCode("whatever")).toBe("Enter a valid title.");
    expect(DUE_DATE_MESSAGE).toBe("Enter a valid date (YYYY-MM-DD) or leave it empty.");
  });

  it("AC-001.2 and AC-001.6 expose the fixed texts", () => {
    expect(EMPTY_LIST_MESSAGE).toBe("No tasks yet");
    expect(UNAVAILABLE_MESSAGE).toBe("Tasks are unavailable right now. Please try again later.");
  });
});

describe("Server Actions", () => {
  it("AC-001.4 createTaskAction does not call the API for an invalid title", async () => {
    expect(await createTaskAction({ title: "   ", due_date: null })).toEqual({
      ok: false,
      kind: "invalid",
      fields: { title: "string_too_short" },
    });
    expect(await createTaskAction({ title: "a".repeat(201), due_date: null })).toEqual({
      ok: false,
      kind: "invalid",
      fields: { title: "string_too_long" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("AC-001.3 createTaskAction posts the title and maps an empty date to null", async () => {
    fetchMock.mockResolvedValue(json(201, { ...T2, title: "Buy milk" }));
    const result = await createTaskAction({ title: "Buy milk", due_date: "" });
    expect(result.ok).toBe(true);
    const init = (fetchMock.mock.calls[0] as [string, RequestInit])[1];
    expect(JSON.parse(String(init.body))).toEqual({ title: "Buy milk", due_date: null });
  });

  it("AC-001.1 listTasksAction returns the server-side list", async () => {
    fetchMock.mockResolvedValue(json(200, [T1]));
    expect(await listTasksAction()).toEqual({ ok: true, tasks: [T1] });
  });
});
