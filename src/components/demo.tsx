"use client";

import { createContext, useContext, useEffect, useRef } from "react";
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
  // The newest state seen, so the agent can chain several actions in one handler without a stale version.
  const latest = useRef(state);
  useEffect(() => {
    const seen = latest.current;
    if (state && (!seen || state.version >= seen.version || state.runId !== seen.runId)) latest.current = state;
  }, [state]);
  // Every action carries the run, the version it was based on and an idempotency key.
  async function act(action: Action) {
    const current = latest.current;
    if (!current) return false;
    const done = await trigger({ runId: current.runId, version: current.version, idempotencyKey: crypto.randomUUID(), ...action });
    if (done) latest.current = done;
    else void mutate(); // show the latest server state after a refused action
    return !!done;
  }
  return { state, busy: isMutating || !state, error: ((actionError ?? loadError) as Error | undefined)?.message ?? null, act, current: () => latest.current };
}

const DemoContext = createContext<ReturnType<typeof useDemoSession> | null>(null);
export const DemoProvider = ({ children }: { children: React.ReactNode }) => <DemoContext value={useDemoSession()}>{children}</DemoContext>;
export const useDemo = () => useContext(DemoContext)!;
