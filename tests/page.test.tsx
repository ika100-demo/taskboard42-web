import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import HomePage, { metadata } from "@/app/page";

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.API_URL = "http://api.test";
  fetchMock = vi.fn().mockResolvedValue(new Response("[]", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.API_URL;
});

describe("HomePage", () => {
  it("owns the main landmark the skip link targets", async () => {
    render(await HomePage());
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");
  });

  it("sets the page title", () => {
    expect(metadata.title).toBe("Task board");
  });

  it("keeps a single level-1 heading and ordered sections", async () => {
    render(await HomePage());
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Task board"]);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["New task", "Tasks"]);
  });

  it("shows the unavailable message without API_URL", async () => {
    delete process.env.API_URL;
    render(await HomePage());
    expect(screen.getByText("Tasks are unavailable right now. Please try again later.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
