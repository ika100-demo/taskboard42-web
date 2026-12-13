import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage from "@/app/page";

const API = "http://api.test";
const UNAVAILABLE = "Tasks are unavailable right now. Please try again later.";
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

async function openPage(listResponse: Response | Error) {
  if (listResponse instanceof Error) fetchMock.mockRejectedValueOnce(listResponse);
  else fetchMock.mockResolvedValueOnce(listResponse);
  render(await HomePage());
}

function listItems() {
  const section = screen.getByRole("region", { name: "Tasks" });
  return within(section).queryAllByRole("listitem");
}

function titleInput() {
  return screen.getByLabelText("Title") as HTMLInputElement;
}
function dateInput() {
  return screen.getByLabelText("Due date (optional)") as HTMLInputElement;
}
function fill(title: string, date = "") {
  fireEvent.change(titleInput(), { target: { value: title } });
  fireEvent.change(dateInput(), { target: { value: date } });
}
function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}
function postCalls() {
  return fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === "POST");
}

describe("home page list", () => {
  it("AC-001.1 lists every task in API order with YYYY-MM-DD or no date, fetched by the server", async () => {
    await openPage(json(200, [T2, T1]));
    expect(screen.getByRole("heading", { level: 1, name: "Task board" })).toBeInTheDocument();
    const items = listItems();
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Call the plumber");
    expect(items[0].querySelector("time")).toBeNull();
    expect(items[1]).toHaveTextContent("Buy milk");
    const time = items[1].querySelector("time");
    expect(time?.textContent).toBe("2027-01-15");
    expect(time).toHaveAttribute("datetime", "2027-01-15");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${API}/tasks`);
    // The API address never reaches the browser markup.
    expect(document.body.innerHTML).not.toContain(API);
  });

  it("AC-001.2 shows 'No tasks yet' for an empty list", async () => {
    await openPage(json(200, []));
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(listItems()).toHaveLength(0);
  });

  it.each([
    ["connection refused", new TypeError("fetch failed")],
    ["timeout", new DOMException("timeout", "TimeoutError")],
    ["503", json(503, { detail: "storage unavailable" })],
    ["unlisted status 500", json(500, { detail: "x" })],
    ["non-JSON body", new Response("<html>boom</html>", { status: 200 })],
  ])("AC-001.6 shows the unavailable message instead of the list on %s", async (_name, failure) => {
    await openPage(failure as Response | Error);
    expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    expect(listItems()).toHaveLength(0);
    expect(screen.getByRole("heading", { level: 1, name: "Task board" })).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("storage unavailable");
    expect(document.body.textContent).not.toContain("boom");
  });
});

describe("create form", () => {
  it("AC-001.3 posts title and due date, appends the returned task and clears the form", async () => {
    await openPage(json(200, [T2]));
    fetchMock.mockResolvedValueOnce(json(201, T1));
    fill("Buy milk", "2027-01-15");
    submit();
    await waitFor(() => expect(listItems()).toHaveLength(2));
    const calls = postCalls();
    expect(calls).toHaveLength(1);
    expect(String(calls[0][0])).toBe(`${API}/tasks`);
    expect(JSON.parse(String((calls[0][1] as RequestInit).body))).toEqual({ title: "Buy milk", due_date: "2027-01-15" });
    const items = listItems();
    expect(items[1]).toHaveTextContent("Buy milk");
    expect(items[1].querySelector("time")?.textContent).toBe("2027-01-15");
    await waitFor(() => expect(titleInput().value).toBe(""));
    expect(dateInput().value).toBe("");
  });

  it("AC-001.3 sends due_date null when the date is left empty", async () => {
    await openPage(json(200, []));
    fetchMock.mockResolvedValueOnce(json(201, { ...T1, due_date: null }));
    fill("Buy milk");
    submit();
    await waitFor(() => expect(listItems()).toHaveLength(1));
    const body = JSON.parse(String((postCalls()[0][1] as RequestInit).body));
    expect(body).toEqual({ title: "Buy milk", due_date: null });
    expect(listItems()[0].querySelector("time")).toBeNull();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "    "],
    ["over 200 characters", "a".repeat(201)],
  ])("AC-001.4 a %s title sends no request, shows a message and keeps the values", async (_n, title) => {
    await openPage(json(200, [T1]));
    fill(title, "2027-03-04");
    submit();
    await waitFor(() => expect(titleInput()).toHaveAttribute("aria-invalid", "true"));
    expect(postCalls()).toHaveLength(0);
    const msgId = titleInput().getAttribute("aria-describedby");
    expect(msgId).toBeTruthy();
    expect(document.getElementById(msgId as string)?.textContent?.trim()).toMatch(/^(Enter a title\.|Title must be 200 characters or fewer)/);
    expect(titleInput().value).toBe(title);
    expect(dateInput().value).toBe("2027-03-04");
    expect(listItems()).toHaveLength(1);
  });

  it("AC-001.4 an over-long title message names the trimmed count", async () => {
    await openPage(json(200, []));
    fill(`  ${"a".repeat(214)}  `);
    submit();
    expect(await screen.findByText("Title must be 200 characters or fewer (it has 214).")).toBeInTheDocument();
  });

  it("AC-001.5 a 422 on title shows the site's message next to the title and keeps the values", async () => {
    await openPage(json(200, [T1]));
    fetchMock.mockResolvedValueOnce(
      json(422, { detail: [{ loc: ["body", "title"], type: "string_too_long", msg: "API words" }] }),
    );
    fill("Some title", "2027-02-02");
    submit();
    expect(await screen.findByText("Title must be 200 characters or fewer.")).toBeInTheDocument();
    expect(screen.queryByText("API words")).not.toBeInTheDocument();
    expect(titleInput()).toHaveAttribute("aria-invalid", "true");
    expect(titleInput().value).toBe("Some title");
    expect(dateInput().value).toBe("2027-02-02");
    expect(listItems()).toHaveLength(1);
  });

  it("AC-001.5 a 422 on due_date shows a message next to the date and keeps the values", async () => {
    await openPage(json(200, [T1]));
    fetchMock.mockResolvedValueOnce(
      json(422, { detail: [{ loc: ["body", "due_date"], type: "date_parsing", msg: "API words" }] }),
    );
    fill("Some title", "2027-02-02");
    submit();
    expect(await screen.findByText("Enter a valid date (YYYY-MM-DD) or leave it empty.")).toBeInTheDocument();
    expect(dateInput()).toHaveAttribute("aria-invalid", "true");
    expect(titleInput().value).toBe("Some title");
    expect(dateInput().value).toBe("2027-02-02");
    expect(listItems()).toHaveLength(1);
  });

  it.each([
    ["connection refused", () => new TypeError("fetch failed")],
    ["timeout", () => new DOMException("timeout", "TimeoutError")],
    ["503", () => json(503, { detail: "storage unavailable" })],
    ["unlisted status 500", () => json(500, { detail: "x" })],
    ["non-JSON body", () => new Response("<html>boom</html>", { status: 201 })],
  ])("AC-001.7 %s on submit shows the unavailable message next to the form and keeps the values", async (_n, make) => {
    await openPage(json(200, [T1]));
    const failure = make();
    if (failure instanceof Error) fetchMock.mockRejectedValueOnce(failure);
    else fetchMock.mockResolvedValueOnce(failure);
    fill("Buy bread", "2027-05-06");
    submit();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent?.trim()).toBe(UNAVAILABLE);
    expect(titleInput().value).toBe("Buy bread");
    expect(dateInput().value).toBe("2027-05-06");
    expect(listItems()).toHaveLength(1);
    expect(postCalls()).toHaveLength(1);
    expect(document.body.textContent).not.toContain("boom");
    expect(screen.getByRole("button", { name: "Add task" })).not.toHaveAttribute("aria-disabled", "true");
  });
});
