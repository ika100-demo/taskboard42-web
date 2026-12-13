import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ErrorMessage } from "@/app/_components/error-message";

describe("ErrorMessage", () => {
  it("renders id, role and the sentence only, with a hidden icon", () => {
    render(
      <ErrorMessage id="task-form-error" role="alert">
        Enter a title.
      </ErrorMessage>,
    );
    const el = screen.getByRole("alert");
    expect(el.id).toBe("task-form-error");
    expect(el.className).toContain("message-error");
    expect(el.textContent?.trim()).toBe("Enter a title.");
    const svg = el.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
  });

  it("omits role when not given", () => {
    const { container } = render(<ErrorMessage>Oops.</ErrorMessage>);
    expect(container.querySelector("p")?.hasAttribute("role")).toBe(false);
  });
});
