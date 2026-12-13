import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TaskBoard } from "@/app/_components/task-board";

const T1 = { id: "11111111-1111-4111-8111-111111111111", title: "Buy milk", due_date: null };
const T2 = { id: "22222222-2222-4222-8222-222222222222", title: "Call the plumber", due_date: "2027-01-15" };
const UNAVAILABLE = "Tasks are unavailable right now. Please try again later.";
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

function items() {
  return within(screen.getByRole("region", { name: "Tasks" })).queryAllByRole("listitem");
}

function add(title: string) {
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}

describe("TaskBoard", () => {
  it("appends a created task to the list", async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(T2), { status: 201 }));
    render(<TaskBoard initial={{ ok: true, tasks: [T1] }} />);
    add("Call the plumber");
    await waitFor(() => expect(items()).toHaveLength(2));
    expect(items()[1]).toHaveTextContent("Call the plumber");
  });

  it("reloads the list after a create when it was unavailable", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(T2), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([T1, T2]), { status: 200 }));
    render(<TaskBoard initial={{ ok: false }} />);
    expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument();
    add("Call the plumber");
    await waitFor(() => expect(items()).toHaveLength(2));
    expect(screen.queryByText(UNAVAILABLE)).not.toBeInTheDocument();
  });

  it("keeps the unavailable message when the reload fails too", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(T2), { status: 201 }))
      .mockResolvedValueOnce(new Response("boom", { status: 503 }));
    render(<TaskBoard initial={{ ok: false }} />);
    add("Call the plumber");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await screen.findByText('Task "Call the plumber" added.');
    expect(screen.getByText(UNAVAILABLE)).toBeInTheDocument();
  });
});
