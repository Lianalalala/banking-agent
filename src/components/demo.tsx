"use client";

import { createContext, useContext } from "react";
import useSWR from "swr";
import useSWRMutation from "swr/mutation";
import type { Action, DemoState } from "@/domain/types";

export const REFRESH_SECONDS = 10;

async function request(url: string, command?: object): Promise<DemoState> {
  const response = await fetch(url, command && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "連線失敗，請再試一次。");
  return data.state;
}

function useDemoSession() {
  // Polling (and re-checking when the tab regains focus) keeps the rates, the quotes and every figure derived from them current.
  const { data: state, error: loadError, mutate } = useSWR("/api/demo", url => request(url), { refreshInterval: REFRESH_SECONDS * 1000 });
  const { trigger, isMutating, error: actionError } = useSWRMutation("/api/demo",
    (url, { arg }: { arg: object }) => request(url, arg), { populateCache: true, revalidate: false, throwOnError: false });
  // Every action carries the run, the version it was based on and an idempotency key.
  async function act(action: Action) {
    if (!state || isMutating) return false;
    const done = await trigger({ runId: state.runId, version: state.version, idempotencyKey: crypto.randomUUID(), ...action });
    if (!done) void mutate(); // show the latest server state after a refused action
    return !!done;
  }
  return { state, busy: isMutating || !state, error: ((actionError ?? loadError) as Error | undefined)?.message ?? null, act };
}

const DemoContext = createContext<ReturnType<typeof useDemoSession> | null>(null);
export const DemoProvider = ({ children }: { children: React.ReactNode }) => <DemoContext value={useDemoSession()}>{children}</DemoContext>;
export const useDemo = () => useContext(DemoContext)!;
