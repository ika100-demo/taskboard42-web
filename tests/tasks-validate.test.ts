import { describe, expect, it } from "vitest";
import { DUE_DATE_MESSAGE, EMPTY_LIST_MESSAGE, titleMessageForCode } from "@/lib/tasks/messages";
import { validateTask } from "@/lib/tasks/validate";

describe("validateTask", () => {
  it("rejects missing, non-string, empty and blank titles", () => {
    for (const body of [{}, { title: 5 }, { title: null }, { title: "" }, { title: "   " }]) {
      expect(validateTask(body)).toEqual({ title: "Enter a title." });
    }
  });

  it("accepts 1 and 200 characters, also when padded", () => {
    expect(validateTask({ title: "a" })).toEqual({});
    expect(validateTask({ title: "a".repeat(200) })).toEqual({});
    expect(validateTask({ title: `  ${"a".repeat(200)}  ` })).toEqual({});
  });

  it("rejects 201 characters with the trimmed count", () => {
    const msg = "Title must be 200 characters or fewer (it has 201).";
    expect(validateTask({ title: "a".repeat(201) })).toEqual({ title: msg });
    expect(validateTask({ title: ` ${"a".repeat(201)} ` })).toEqual({ title: msg });
  });
});

describe("messages", () => {
  it("maps title codes", () => {
    expect(titleMessageForCode("missing")).toBe("Enter a title.");
    expect(titleMessageForCode("string_too_short")).toBe("Enter a title.");
    expect(titleMessageForCode("string_too_long")).toBe("Title must be 200 characters or fewer.");
    expect(titleMessageForCode("whatever")).toBe("Enter a valid title.");
  });

  it("exposes fixed sentences", () => {
    expect(DUE_DATE_MESSAGE).toBe("Enter a valid date (YYYY-MM-DD) or leave it empty.");
    expect(EMPTY_LIST_MESSAGE).toBe("No tasks yet");
  });
});
