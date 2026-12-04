import type { AgentTask, TaskStatus } from "../../domain/types.ts";

const transitions: Record<TaskStatus, readonly TaskStatus[]> = {
  detecting: ["comparing", "monitoring"],
  comparing: ["awaiting_authorization"],
  awaiting_authorization: ["authorized", "rejected", "superseded"],
  authorized: ["executing"],
  executing: ["completed"],
  completed: [],
  rejected: [],
  monitoring: [],
  superseded: [],
};

export function transitionTask(
  task: AgentTask,
  next: TaskStatus,
  title: string,
  detail: string,
  at: string,
): void {
  if (!transitions[task.status].includes(next)) {
    throw new Error(`不允許的任務狀態：${task.status} → ${next}`);
  }
  task.status = next;
  task.events.push({ status: next, title, detail, at });
}
