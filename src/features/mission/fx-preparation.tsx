"use client";

import { useState } from "react";
import { BellRing, ShieldCheck } from "lucide-react";
import { useDemo } from "@/components/demo-provider";
import { Modal } from "@/components/ui";
import { cashGap } from "@/domain/finance";
import { yen } from "@/domain/format";
import type { MissionCommand } from "@/domain/mission-types";
import { missionCommandBase } from "./commands";

export function FxPreparation() {
  const { state, busy, error, act } = useDemo();
  const [target, setTarget] = useState("0.218");
  const [withdrawal, setWithdrawal] = useState<MissionCommand | null>(null);
  if (!state?.bankingJourney.mission || state.bankingJourney.mission.country !== "JP") return null;
  const b = state.bankingJourney;
  const m = b.mission!;
  const physicalGap = cashGap(state.trip, state.wallet);
  const amountJpy = Math.min(physicalGap, state.wallet.jpyAccount ?? 0);
  return <section className="panel fx-preparation" aria-label="外幣與現金準備"><div className="panel-top"><span className="section-label">外幣已備妥，也要安排實體現金。</span><span className="soft-pill">Mock FX</span></div>
    <div className="cash-stats"><div><span>日圓外幣帳戶</span><strong>¥{yen(state.wallet.jpyAccount ?? 0)}</strong></div><div><span>實體日圓現金</span><strong>¥{yen(state.wallet.jpy)}</strong></div><div><span>實體現金缺口</span><strong>¥{yen(physicalGap)}</strong></div></div>
    <p className="panel-footnote">外幣帳戶不等於實體現金，也未連接刷卡扣款。以下領鈔僅示範帳戶轉現金，展示費用 NT$0，非華南銀行實際服務或費率。</p>
    {amountJpy > 0 && <button className="button secondary" disabled={busy} onClick={() => setWithdrawal({ ...missionCommandBase(state), action: "withdraw-jpy-cash", missionId: m.id, missionVersion: m.version, currency: "JPY", amountJpy, feeTwdMinor: 0 })}>準備模擬領鈔 ¥{yen(amountJpy)}</button>}
    <form className="fx-target-form" onSubmit={event => { event.preventDefault(); void act({ ...missionCommandBase(state), action: "set-fx-target", targetRateMilli: target.trim() ? Math.round(Number(target) * 1000) : null }); }}><label>目標匯率 · TWD/JPY<input type="number" step="0.001" min="0.100" max="0.400" placeholder="留空取消" value={target} onChange={event => setTarget(event.target.value)} disabled={busy} /></label><button className="button secondary" type="submit" disabled={busy}>儲存模擬提醒</button><button className="button secondary" type="button" disabled={busy} onClick={() => void act({ ...missionCommandBase(state), action: "simulate-fx-tick" })}>模擬下一筆匯率</button></form>
    {b.targetRateMilli !== null && <p className={b.targetReached ? "target-alert reached" : "target-alert"} role="status"><BellRing size={17} />{b.targetReached ? "模擬到價提醒：已達目標，仍須重新確認方案。" : "等待模擬匯率達到目標。"}目標 {(b.targetRateMilli / 1000).toFixed(3)}；方案 A {(b.market.aRateMilli / 1000).toFixed(3)}。</p>}
    <p className="panel-footnote">固定展示序列，非即時報價或未來預測。僅在此 Session 操作時檢查，無背景通知或自動換匯。</p>
    {withdrawal && <Modal title="確認模擬領鈔" onClose={() => setWithdrawal(null)} busy={busy}><p className="modal-description">模擬外幣帳戶轉出 ¥{yen("amountJpy" in withdrawal ? withdrawal.amountJpy : 0)} 至實體現金錢包。費用 NT$0，不增加消費支出，不動用台幣或預備金。</p>{error && <p role="alert" className="input-error">{error}</p>}<div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setWithdrawal(null)}>取消領鈔</button><button className="button primary" disabled={busy} onClick={async () => { if (await act(withdrawal)) setWithdrawal(null); }}><ShieldCheck size={16} />授權模擬領鈔</button></div></Modal>}
  </section>;
}
