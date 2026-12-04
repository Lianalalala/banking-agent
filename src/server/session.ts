import { randomUUID } from "node:crypto";
import type { DemoState } from "../domain/types.ts";
import { BankingError, MockBankingService } from "./banking/mock-banking-service.ts";

const TTL = 8 * 60 * 60_000;
const MAX_SESSIONS = 250;
interface SessionEntry { state: DemoState; touchedAt: number }

// A temporary session repository, not a Next/React response cache. Each opaque
// cookie resolves only its own state. No state is embedded in static page output.
export class DemoSessionStore {
  private sessions: Map<string, SessionEntry>;
  private banking = new MockBankingService();

  constructor(entries = new Map<string, SessionEntry>()) { this.sessions = entries; }

  open(id?: string): { id: string; state: DemoState } {
    this.prune();
    if (id && this.sessions.has(id)) return { id, state: this.read(id) };
    if (this.sessions.size >= MAX_SESSIONS) {
      const oldest = this.sessions.keys().next().value;
      if (oldest) this.sessions.delete(oldest);
    }
    const newId = randomUUID();
    const state = this.banking.createState();
    this.sessions.set(newId, { state, touchedAt: Date.now() });
    return { id: newId, state: structuredClone(state) };
  }

  read(id: string): DemoState {
    const entry = this.get(id);
    return structuredClone(entry.state);
  }

  apply(id: string, command: unknown): DemoState {
    const entry = this.get(id);
    // Work on a private copy; a failed operation cannot partially mutate state.
    const next = this.banking.apply(structuredClone(entry.state), command);
    entry.state = next;
    return structuredClone(next);
  }

  private get(id: string) {
    const entry = this.sessions.get(id);
    if (!entry || Date.now() - entry.touchedAt >= TTL) {
      this.sessions.delete(id);
      throw new BankingError("展示 Session 已失效，請重新整理建立新旅程。", 401);
    }
    entry.touchedAt = Date.now();
    return entry;
  }

  private prune() {
    for (const [id, entry] of this.sessions) {
      if (Date.now() - entry.touchedAt >= TTL) this.sessions.delete(id);
    }
  }
}

// Schema-specific key prevents old HMR sessions from retaining an incompatible shape.
const globalSession = globalThis as typeof globalThis & { travelFlowSessionEntriesV4?: Map<string, SessionEntry> };
// Persist data across HMR, while each module load uses the latest service code.
export const sessions = new DemoSessionStore(globalSession.travelFlowSessionEntriesV4 ??= new Map());
