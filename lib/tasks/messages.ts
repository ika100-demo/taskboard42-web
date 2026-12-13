/** Maps a 422 `type` code of the title field to the web site's own sentence. */
export function titleMessageForCode(code: string): string {
  if (code === "missing" || code === "string_too_short") return "Enter a title.";
  if (code === "string_too_long") return "Title must be 200 characters or fewer.";
  return "Enter a valid title.";
}

export const DUE_DATE_MESSAGE = "Enter a valid date (YYYY-MM-DD) or leave it empty.";
export const EMPTY_LIST_MESSAGE = "No tasks yet";
