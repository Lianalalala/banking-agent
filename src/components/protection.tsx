"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { twd } from "@/domain/format";
import { insuranceAwareness } from "@/domain/mission";
import type { CardTier, DemoState, Relation } from "@/domain/types";
import { useDemo } from "./demo";

const RELATIONS: Record<Relation, string> = { self: "持卡人本人", spouse: "配偶", child: "未滿 25 歲未婚子女", parent: "父母", other: "其他同行者" };
// Grouping follows the bank's card insurance table: only the top tiers add whole-trip accident cover.
const TIERS: Record<CardTier, string> = { standard: "御璽／鈦金／晶緻／白金／金／普卡", premium: "無限／世界／極緻／商務御璽／尊榮卡" };
const STATUS = {
  unknown: { label: "待確認", tone: "neutral" }, none: { label: "沒有保障", tone: "warning" }, "card-only": { label: "只有搭機期間保障", tone: "warning" },
  "card-trip": { label: "有全程意外，缺海外醫療", tone: "warning" },
  hnic: { label: "已補齊", tone: "success" }, external: { label: "自行投保", tone: "success" }, waived: { label: "先不補", tone: "neutral" },
};

// Insurance awareness: read the Wallet, show each traveller's gap, close all of them with one click.
export function Protection({ state }: { state: DemoState }) {
  const { busy, act } = useDemo();
  const saved = state.mission!.protection;
  const [draft, setDraft] = useState(saved.travelers.map(({ relation, ticketOnCard }) => ({ relation, ticketOnCard })));
  const [tier, setTier] = useState(saved.cardTier);
  const aware = insuranceAwareness(state);
  const changed = tier !== saved.cardTier || draft.some((traveler, i) => traveler.relation !== saved.travelers[i].relation || traveler.ticketOnCard !== saved.travelers[i].ticketOnCard);
  const update = (index: number, patch: Partial<(typeof draft)[number]>) => setDraft(draft.with(index, { ...draft[index], ...patch }));
  return <section className="panel protection" id="protection" aria-labelledby="protection-title">
    <div className="panel-top"><h2 id="protection-title" className="section-label">保障缺口</h2>
      {aware.cardTicket && <span className="soft-pill">Wallet 偵測到華南卡機票消費</span>}</div>
    <label className="field-label">機票刷的卡別<select value={tier} disabled={busy} onChange={event => setTier(event.target.value as CardTier)}>
      {Object.entries(TIERS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <ul className="cover-list">{aware.rows.map(row => <li key={row.index}>
      <strong>{row.name}</strong>
      <select aria-label={`${row.name} 與持卡人的關係`} value={draft[row.index].relation} disabled={busy} onChange={event => update(row.index, { relation: event.target.value as Relation })}>
        {Object.entries(RELATIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <label><input type="checkbox" checked={draft[row.index].ticketOnCard} disabled={busy} onChange={event => update(row.index, { ticketOnCard: event.target.checked })} />機票刷這張卡</label>
      <span className={`status-pill ${STATUS[row.status].tone}`}>{STATUS[row.status].label}</span>
      {aware.open.includes(row) && !changed && <span className="cover-actions">
        <button className="text-link" disabled={busy} onClick={() => void act({ action: "resolve-insurance", traveler: row.index, how: "external" })}>已另外投保</button>
        <button className="text-link" disabled={busy} onClick={() => void act({ action: "resolve-insurance", traveler: row.index, how: "waived" })}>先不補</button></span>}
    </li>)}</ul>
    {!saved.confirmedAt || changed
      ? <button className="button primary full-width" disabled={busy} onClick={() => void act({ action: "confirm-travelers", cardTier: tier, travelers: draft })}>確認同行者，檢查保障</button>
      : aware.open.length > 0 && <button className="button primary full-width" disabled={busy}
        onClick={() => void act({ action: "fill-insurance", travelers: aware.open.map(row => row.index), premiumTwdMinor: aware.premiumTwdMinor })}>
        <ShieldCheck size={16} />一鍵補齊 {aware.open.length} 位 · NT${twd(aware.premiumTwdMinor)}</button>}
    <p className="panel-footnote">刷卡附贈只保持卡人、配偶、未滿 25 歲未婚子女。{tier === "premium" ? "頂級卡另含海外全程意外（限身故、失能），不含海外醫療。" : "一般卡別僅限搭機期間。"}補齊後含全程意外與海外突發疾病{["JP", "KR"].includes(state.mission!.country) ? "，日本、韓國行程另含醫療轉送" : ""}。保費為估算。</p>
  </section>;
}
