"use client";

import { useState } from "react";
import useSWR from "swr";
import { Loader2, Sparkles, WandSparkles } from "lucide-react";
import { rememberDescription } from "./trip-advice";
import { MAX_REQUEST_CHARS, SAMPLE_PROMPTS, type TripDraft } from "@/domain/trip-draft";

type Result = { draft: TripDraft; source: "model"; model: string } | { draft: TripDraft; source: "rules"; reason: string };
type AgentStatus = { connected: true; model: string; region: string } | { connected: false };
export const useAgentStatus = () => useSWR<AgentStatus>("/api/trip-draft", (url: string) => fetch(url).then(r => r.json()), { revalidateOnFocus: false }).data;
const LABELS: Record<string, string> = { country: "國家", city: "城市", departureDate: "出發", returnDate: "返程", travelers: "同行者", budgetTwd: "預算", dailyCash: "每日現金" };

// The traveller describes the trip in their own words; the agent turns it into form fields for them to review.
export function TripPrompt({ disabled, onDraft }: { disabled: boolean; onDraft: (draft: TripDraft) => string[] }) {
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<{ result: Result; filled: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const agent = useAgentStatus();

  async function ask(event?: React.FormEvent) {
    event?.preventDefault();
    if (!text.trim() || pending) return;
    setPending(true); setError(null);
    try {
      const response = await fetch("/api/trip-draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "暫時無法解讀，請再試一次。");
      rememberDescription(text);
      setOutcome({ result: data, filled: onDraft(data.draft) });
    } catch (err) { setError(err instanceof Error ? err.message : "暫時無法解讀，請再試一次。"); }
    finally { setPending(false); }
  }

  return <div className="trip-prompt">
    <div className="trip-prompt-head"><span className="trip-prompt-title"><Sparkles size={17} /> 用一句話描述你的旅行</span>
      {agent && <span className={`status-pill ${agent.connected ? "" : "neutral"}`}>{agent.connected ? "AI Agent · AWS Bedrock" : "規則模式"}</span>}</div>
    <textarea className="trip-prompt-input" rows={3} maxLength={MAX_REQUEST_CHARS} disabled={disabled || pending} value={text}
      placeholder="想去哪裡、幾天、跟誰、預算多少、想要什麼節奏……" onChange={event => setText(event.target.value)}
      onKeyDown={event => { if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void ask(); }} />
    <div className="prompt-chips" aria-label="提示範例">{SAMPLE_PROMPTS.map(sample =>
      <button key={sample} type="button" className="prompt-chip" disabled={disabled || pending} onClick={() => setText(sample)}>{sample}</button>)}</div>
    <button type="button" className="button secondary" disabled={disabled || pending || !text.trim()} onClick={() => void ask()}>
      {pending ? <><Loader2 size={16} className="spin" /> AI 正在理解你的需求…</> : <><WandSparkles size={16} /> 幫我填表</>}</button>
    {error && <p className="input-error">{error}</p>}
    {outcome && <div className="trip-prompt-result">
      {outcome.result.draft.summary && <p><strong>{outcome.result.draft.summary}</strong></p>}
      <p>{outcome.filled.length ? `已幫你填入：${outcome.filled.map(field => LABELS[field]).join("、")}。請確認下方表單，沒說到的欄位維持預設。` : "沒有找到可以填入的資訊，可以再多描述目的地、天數或同行者。"}</p>
      <small>{outcome.result.source === "model" ? `由 AWS Bedrock（${outcome.result.model}）解讀` : `以規則解讀（${outcome.result.reason}）`}</small>
    </div>}
  </div>;
}
