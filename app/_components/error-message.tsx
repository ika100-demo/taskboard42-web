import { AlertTriangleIcon } from "./icons";

export type ErrorMessageProps = {
  id?: string;
  role?: "alert";
  children: string;
};

/** Icon plus sentence in the error style; the text content is the sentence only. */
export function ErrorMessage({ id, role, children }: ErrorMessageProps) {
  return (
    <p id={id} role={role} className="message-error">
      <AlertTriangleIcon />
      {children}
    </p>
  );
}
