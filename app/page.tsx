import { listTasks } from "@/lib/tasks/api";
import { TaskBoard } from "./_components/task-board";

export const dynamic = "force-dynamic";
export const metadata = { title: "Task board" };

export default async function HomePage() {
  return (
    <main id="main-content">
      <section className="section">
        <div className="section-head">
          <h1 className="section-title">Task board</h1>
          <p className="section-sub">Add a task and see everything on your list.</p>
        </div>
        <TaskBoard initial={await listTasks()} />
      </section>
    </main>
  );
}
