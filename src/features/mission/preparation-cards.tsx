"use client";

import { useState } from "react";
import { Check, ListChecks, LockKeyhole, ShieldCheck } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { Modal } from "@/components/ui";
import type { DemoState } from "@/domain/types";
import type { MissionCommand } from "@/domain/mission-types";
import { protectionChecklist } from "@/domain/mission";
import { twd } from "@/domain/format";
import { missionCommandBase } from "./commands";

export function PreparationCards({ state }: { state: DemoState }) {
  const { busy, error, act } = useDemo();
  const m = state.bankingJourney.mission!;
  const [draft, setDraft] = useState(m.protection);
  const [limit, setLimit] = useState(String(m.security.limitTwdMinor / 100));
  const [confirmation, setConfirmation] = useState<MissionCommand | null>(null);
  const [consent, setConsent] = useState(false);
  const [lostCard, setLostCard] = useState(false);
  const checklist = protectionChecklist(m);
  const validLimit = /^\d+$/.test(limit) && Number(limit) >= 1000 && Number(limit) <= 100000;
  const securityAction = confirmation?.action === "configure-security";
  function close() { setConfirmation(null); setConsent(false); }
  function prepareSecurity() {
    setConsent(false);
    setConfirmation({ ...missionCommandBase(state), action: "configure-security", missionId: m.id, missionVersion: m.version,
      securityVersion: m.security.version, overseasEnabled: true, limitTwdMinor: Number(limit) * 100 });
  }
  return <div className="preparation-cards">
    <section className="panel" id="protection-preparation" aria-labelledby="protection-title"><span className="eyebrow">PROTECTION · MOCK CHECKLIST</span><h2 id="protection-title">保障資料缺口，先整理清楚。</h2>
      <p>{m.travelers.length} 位旅客 · 勾選表示資料來源或檢查項目已整理，並非保單驗證或投保。</p>
      <fieldset className="preparation-checks" disabled={busy}><legend>旅客資料與檢查紀錄</legend>
        {m.travelers.map((name, index) => <label className="consent-label" key={index}><input type="checkbox" checked={draft.travelerInfo[index] ?? false} onChange={event => setDraft({ ...draft, travelerInfo: draft.travelerInfo.map((value, i) => i === index ? event.target.checked : value) })} /><span>{name} · 保障資料來源已整理</span></label>)}
        <label className="consent-label"><input type="checkbox" checked={draft.cardBenefitsReviewed} onChange={event => setDraft({ ...draft, cardBenefitsReviewed: event.target.checked })} /><span>已列出信用卡附贈保障的待核對條件</span></label>
        <label className="consent-label"><input type="checkbox" checked={draft.medicalReviewed} onChange={event => setDraft({ ...draft, medicalReviewed: event.target.checked })} /><span>已檢視海外醫療的資料需求</span></label>
        <label className="consent-label"><input type="checkbox" checked={draft.baggageReviewed} onChange={event => setDraft({ ...draft, baggageReviewed: event.target.checked })} /><span>已檢視行李延誤的資料需求</span></label>
      </fieldset>
      <button className="button secondary full-width" disabled={busy} onClick={() => setConfirmation({ ...missionCommandBase(state), action: "review-protection", missionId: m.id, missionVersion: m.version, travelerInfo: [...draft.travelerInfo], cardBenefitsReviewed: draft.cardBenefitsReviewed, medicalReviewed: draft.medicalReviewed, baggageReviewed: draft.baggageReviewed })}><ListChecks size={16} />記錄健檢與產生清單</button>
      <div className="protection-checklist" aria-label="保障待確認清單"><strong>已儲存的待確認清單 · {checklist.length} 項</strong>
        {checklist.length ? <ul>{checklist.map(item => <li key={item}>{item}</li>)}</ul> : <p><Check size={14} />健檢項目已記錄；保障範圍、條件與生效狀態仍須另行核對。</p>}</div>
      <p className="panel-footnote">資訊不足不等於未投保；健檢完成不代表已取得保障。沒有真實保單、投保或承保判斷。</p>
    </section>
    <section className="panel" id="security-preparation" aria-labelledby="security-title"><span className="eyebrow">SECURITY · AUTHORIZED BY YOU</span><h2 id="security-title">出發前，檢查支付準備。</h2>
      <div className="security-summary"><LockKeyhole size={19} /><div><strong>模擬海外交易 · {m.security.overseasEnabled ? "已啟用" : "尚未啟用"}</strong><p>模擬單筆限額 NT${twd(m.security.limitTwdMinor)} · v{m.security.version}</p></div></div>
      <label className="field-label">模擬信用卡單筆限額 · TWD<input type="number" min="1000" max="100000" step="1" value={limit} disabled={busy} onChange={event => setLimit(event.target.value)} /></label>
      <button className="button primary full-width" disabled={busy || !validLimit} onClick={prepareSecurity}><ShieldCheck size={16} />準備模擬海外交易設定</button>
      <p className="panel-footnote">套用後，Money Lens 的模擬卡片支付也會核對此設定與限額；不改變真實卡片或銀行設定。</p>
      <button className="button secondary full-width" disabled={busy} onClick={() => setLostCard(true)}>遺失卡片處理入口</button>
    </section>
    {confirmation && <Modal title={securityAction ? "授權模擬海外交易設定" : "確認保障健檢紀錄"} onClose={close} busy={busy}>
      {securityAction && confirmation.action === "configure-security" ? <><p className="modal-description">啟用模擬海外交易，將模擬信用卡單筆限額設為 NT${twd(confirmation.limitTwdMinor)}。方案版本 v{confirmation.securityVersion}；不涉及真實卡片。</p><label className="consent-label"><input type="checkbox" checked={consent} disabled={busy} onChange={event => setConsent(event.target.checked)} /><span>我授權上述啟用狀態、具體限額與版本的模擬設定。</span></label></>
        : <p className="modal-description">儲存本次資料整理狀態並更新待確認清單。此紀錄不表示已投保、保障有效或取得保險給付。</p>}
      {error && <p className="input-error" role="alert">{error}</p>}<div className="modal-actions"><button className="button secondary" disabled={busy} onClick={close}>取消操作</button><button className="button primary" disabled={busy || securityAction && !consent} onClick={async () => { if (await act(confirmation)) close(); }}>{securityAction ? "授權並套用模擬設定" : "確認記錄健檢"}</button></div>
    </Modal>}
    {lostCard && <Modal title="遺失卡片 · 展示入口" onClose={() => setLostCard(false)}><p className="modal-description">此入口尚未連接銀行掛失、停卡或客服服務。展示中未執行任何卡片操作；正式處理請使用銀行官方管道。</p><div className="modal-actions"><button className="button secondary" onClick={() => setLostCard(false)}>返回安全準備</button></div></Modal>}
  </div>;
}
