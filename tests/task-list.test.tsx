import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TaskList } from "@/app/_components/task-list";

describe("TaskList", () => {
  it("lists tasks in the given order with date or none", () => {
    const { container } = render(
      <TaskList
        tasks={[
          { id: "b", title: "Second", due_date: "2026-01-02" },
          { id: "a", title: "First", due_date: null },
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toBe("Second2026-01-02");
    expect(items[1].textContent).toBe("First");
    expect(container.querySelectorAll("time")).toHaveLength(1);
    expect(container.querySelector("time")?.getAttribute("datetime")).toBe("2026-01-02");
  });

  it("shows the empty text", () => {
    render(<TaskList tasks={[]} />);
    expect(screen.getByText("No tasks yet")).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("shows the unavailable message without alert role", () => {
    render(<TaskList tasks={null} />);
    expect(
      screen.getByText("Tasks are unavailable right now. Please try again later."),
    ).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders titles as plain text", () => {
    const { container } = render(
      <TaskList tasks={[{ id: "x", title: "<b>bold</b>", due_date: null }]} />,
    );
    expect(container.querySelector("b")).toBeNull();
    expect(screen.getByText("<b>bold</b>")).toBeTruthy();
  });
});
