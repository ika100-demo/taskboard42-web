"use client";

import { useState } from "react";
import { createTaskAction, listTasksAction } from "@/app/actions";
import type { ListResult, Task } from "@/lib/tasks/types";
import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";

export type TaskBoardProps = { initial: ListResult };

export function TaskBoard({ initial }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[] | null>(initial.ok ? initial.tasks : null);

  async function onCreated(task: Task) {
    if (tasks !== null) {
      setTasks([...tasks, task]);
      return;
    }
    try {
      const result = await listTasksAction();
      if (result.ok) setTasks(result.tasks);
    } catch {
      // the list stays unavailable
    }
  }

  return (
    <div className="board">
      <section className="card" aria-labelledby="new-task-title">
        <h2 id="new-task-title" className="section-title">
          New task
        </h2>
        <TaskForm createTask={createTaskAction} onCreated={onCreated} />
      </section>
      <section className="card" aria-labelledby="tasks-title">
        <h2 id="tasks-title" className="section-title">
          Tasks
        </h2>
        <TaskList tasks={tasks} />
      </section>
    </div>
  );
}
