import { randomUUID } from "node:crypto";
import { LRUCache } from "lru-cache";
import type { DemoState, Market } from "../domain/types.ts";
import { apply, BankingError, createState, syncMarket } from "./banking.ts";

// In-memory demo sessions: 8 hours idle, at most 250. Kept on globalThis so dev HMR does not drop them.
const TTL = 8 * 60 * 60_000;
const store = ((globalThis as { travelFlowSessions?: LRUCache<string, DemoState> }).travelFlowSessions
  ??= new LRUCache({ max: 250, ttl: TTL, updateAgeOnGet: true }));

export const SESSION_MAX_AGE = TTL / 1000;

export function openSession(id: string | undefined, market: Market): { id: string; state: DemoState } {
  const existing = id && store.get(id);
  if (existing) return { id: id!, state: syncMarket(existing, market) };
  const created = { id: randomUUID(), state: createState(market) };
  store.set(created.id, created.state);
  return created;
}

export function applyCommand(id: string | undefined, command: unknown, market: Market): DemoState {
  const current = id && store.get(id);
  if (!current) throw new BankingError("展示 Session 已失效，請重新整理建立新旅程。", 401);
  // Work on a private copy; a failed operation cannot partially mutate the session.
  const next = apply(structuredClone(current), command, market);
  store.set(id!, next);
  return next;
}
