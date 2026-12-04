"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { ArrowLeftRight, ArrowRight, Bot, Check, CreditCard, Loader2, PiggyBank, ShieldCheck, ShieldPlus, Zap } from "lucide-react";
import { agentActions, type AgentAction } from "./agent-actions";
import { useDemo } from "./demo";
import type { AdviceResult, Service } from "@/server/trip-advice";

const DESCRIPTION_KEY = "travelflow:description";
// The traveller's own words carry over from the form to the advice; browser storage may be unavailable, so failures are ignored.
export function rememberDescription(text: string) { try { sessionStorage.setItem(DESCRIPTION_KEY, text); } catch { /* ignore */ } }
function recallDescription() { try { return sessionStorage.getItem(DESCRIPTION_KEY) ?? ""; } catch { return ""; } }

const SERVICE_UI: Record<Service, { name: string; href: string; icon: React.ReactNode }> = {
  exchange: { name: "外幣換匯", href: "/autopilot", icon: <ArrowLeftRight size={19} /> },
  insurance: { name: "華南產險旅平險", href: "/plan#protection", icon: <ShieldPlus size={19} /> },
  card: { name: "華南信用卡", href: "/plan#protection", icon: <CreditCard size={19} /> },
  security: { name: "海外刷卡設定", href: "/plan#security", icon: <ShieldCheck size={19} /> },
  budget: { name: "預算與每日可花", href: "/plan#budget", icon: <PiggyBank size={19} /> },
};

async function fetchAdvice(): Promise<AdviceResult> {
  const response = await fetch("/api/trip-advice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: recallDescription() }) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "暫時無法取得建議。");
  return data;
}

type Doable = "exchange" | "insurance" | "security";
const ORDER: Doable[] = ["security", "insurance", "exchange"];

// The agent reads the trip and the rule engine's figures, lines up the bank's services, and carries them out once confirmed.
export function TripAdvice({ missionId }: { missionId: string }) {
  const { state, busy, act, current } = useDemo();
  const { data, error, isLoading, mutate } = useSWR(["trip-advice", missionId], fetchAdvice, { revalidateOnFocus: false, revalidateIfStale: false });
  const [open, setOpen] = useState<Doable | "all" | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  if (!state) return null;
  const actions = agentActions(state);
  const pending = ORDER.filter(id => actions[id] && !actions[id]!.done);

  // Runs each prepared bank call in turn against the newest state; stops at the first refusal.
  async function run(ids: Doable[]) {
    setFailed(null); setLog([]);
    for (const id of ids) {
      setRunning(id);
      const latest = current();
      const steps = latest ? agentActions(latest)[id]?.steps(latest) ?? [] : [];
      for (const step of steps) if (!await act(step)) { setFailed(`${SERVICE_UI[id].name}未完成，請到對應頁面確認。`); setRunning(null); return; }
      setLog(done => [...done, `${SERVICE_UI[id].name}：完成`]);
    }
    setRunning(null); setOpen(null);
  }

  const confirmBox = (ids: Doable[]) => <div className="agent-confirm">
    {ids.map(id => <div key={id}><strong>{SERVICE_UI[id].name}</strong><ul>{actions[id]!.details.map(line => <li key={line}>{line}</li>)}</ul></div>)}
    <div className="agent-confirm-actions">
      <button className="button secondary" disabled={!!running} onClick={() => setOpen(null)}>取消</button>
      <button className="button primary" disabled={busy || !!running} onClick={() => void run(ids)}>
        {running ? <><Loader2 size={16} className="spin" /> Agent 執行中：{SERVICE_UI[running as Doable].name}</> : <><ShieldCheck size={16} /> 確認，交給 Agent 執行</>}</button>
    </div></div>;

  return <section className="panel trip-advice" aria-labelledby="advice-title">
    <div className="panel-top"><h2 id="advice-title" className="section-label"><Bot size={18} /> TravelFlow Agent · 華南服務建議</h2>
      {data && <span className={`status-pill ${data.source === "model" ? "" : "neutral"}`}>{data.source === "model" ? "AWS Bedrock" : "規則模式"}</span>}</div>
    {isLoading && <p className="advice-loading"><Loader2 size={16} className="spin" /> Agent 正在比對你的行程與華南的換匯、保險、信用卡服務…</p>}
    {error && <p className="input-error">{error.message} <button className="text-link" onClick={() => void mutate()}>重試</button></p>}
    {data && <>
      <p className="advice-headline">{data.advice.headline}</p>
      {pending.length > 1 && <div className="agent-all">
        {open === "all" ? confirmBox(pending) : <button className="button primary" disabled={busy || !!running} onClick={() => setOpen("all")}>
          <Zap size={16} /> 全部交給 Agent 處理（{pending.map(id => SERVICE_UI[id].name).join("、")}）</button>}</div>}
      <ol className="advice-list">{data.advice.items.map((item, index) => {
        const action: AgentAction | undefined = actions[item.service as Doable];
        return <li key={index}>
          <i>{action?.done ? <Check size={19} /> : SERVICE_UI[item.service].icon}</i>
          <div><small>{SERVICE_UI[item.service].name}</small><strong>{item.title}</strong><p>{action?.done ? `✓ ${action.done}` : item.reason}</p></div>
          {action && !action.done
            ? <button className="button primary" disabled={busy || !!running} onClick={() => setOpen(open === item.service ? null : item.service as Doable)}><Zap size={15} /> {action.label}</button>
            : <Link className="button secondary" href={SERVICE_UI[item.service].href}>{action?.done ? "查看" : "前往"} <ArrowRight size={15} /></Link>}
          {open === item.service && action && !action.done && confirmBox([item.service as Doable])}
        </li>;
      })}</ol>
      {log.length > 0 && <p className="task-outcome"><Check size={16} /> {log.join("　")}</p>}
      {failed && <p className="input-error">{failed}</p>}
      <p className="panel-footnote">{data.source === "model" ? `由 AWS Bedrock（${data.model}）依規則引擎算出的數字產生建議；每個動作都要你確認才會執行。匯率、費用與保費以華南銀行與華南產險公告為準。`
        : `以規則產生（${data.reason}）。`} <button className="text-link" onClick={() => void mutate()}>重新產生</button></p>
    </>}
  </section>;
}
