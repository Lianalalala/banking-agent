import type { DemoState } from "@/domain/types";

export function missionCommandBase(state: DemoState) {
  return { runId: state.runId, version: state.version, idempotencyKey: crypto.randomUUID(), consent: true as const };
}
