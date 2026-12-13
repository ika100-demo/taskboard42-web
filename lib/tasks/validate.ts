export type FieldErrors = Record<string, string>;

const MAX_TITLE = 200;

/** Client-side title rule (trim, 1..200); also re-run by the Server Action. */
export function validateTask(body: Record<string, unknown>): FieldErrors {
  const title = body.title;
  if (typeof title !== "string" || title.trim().length === 0) {
    return { title: "Enter a title." };
  }
  const n = title.trim().length;
  if (n > MAX_TITLE) {
    return { title: `Title must be ${MAX_TITLE} characters or fewer (it has ${n}).` };
  }
  return {};
}
