"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { DemoCommand, DemoState } from "@/domain/types";

interface DemoContextValue {
  state: DemoState | null;
  busy: boolean;
  error: string | null;
  load: () => Promise<void>;
  act: (command: DemoCommand) => Promise<boolean>;
}
const DemoContext = createContext<DemoContextValue | null>(null);

async function fetchState(): Promise<DemoState> {
  const response = await fetch("/api/demo", { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "無法載入旅程。");
  return data.state;
}

export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DemoState | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const bootstrap = useRef<Promise<DemoState> | null>(null);
  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      setState(await fetchState());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "連線失敗，請再試一次。");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    inFlight.current = true;
    // Reuse the request during React Strict Mode's setup/cleanup cycle so that
    // the browser receives a single initial session cookie.
    bootstrap.current ??= fetchState();
    bootstrap.current.then(
      next => { if (active) setState(next); },
      cause => { if (active) setError(cause instanceof Error ? cause.message : "連線失敗。"); },
    ).finally(() => {
      if (active) { inFlight.current = false; setBusy(false); }
    });
    return () => { active = false; };
  }, []);

  const act = useCallback(async (command: DemoCommand) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/demo", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "操作未完成。");
      setState(data.state);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "連線失敗，請確認狀態後重試。");
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);
  return <DemoContext.Provider value={{ state, busy, error, load, act }}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const context = useContext(DemoContext);
  if (!context) throw new Error("DemoProvider is required");
  return context;
}
