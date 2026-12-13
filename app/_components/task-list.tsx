import { EMPTY_LIST_MESSAGE } from "@/lib/tasks/messages";
import { UNAVAILABLE_MESSAGE } from "@/lib/tasks/types";
import type { Task } from "@/lib/tasks/types";
import { ErrorMessage } from "./error-message";

export type TaskListProps = { tasks: Task[] | null };

/** The list area: tasks in API order, the empty text, or the unavailable message. */
export function TaskList({ tasks }: TaskListProps) {
  if (tasks === null) return <ErrorMessage>{UNAVAILABLE_MESSAGE}</ErrorMessage>;
  if (tasks.length === 0) return <p className="task-empty">{EMPTY_LIST_MESSAGE}</p>;
  return (
    <ol className="task-list">
      {tasks.map((task) => (
        <li key={task.id}>
          <span className="task-title">{task.title}</span>
          {task.due_date !== null && (
            <time className="task-due" dateTime={task.due_date}>
              {task.due_date}
            </time>
          )}
        </li>
      ))}
    </ol>
  );
}
