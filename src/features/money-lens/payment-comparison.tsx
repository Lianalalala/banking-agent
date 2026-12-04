"use client";

import { Banknote, CreditCard, ShieldCheck } from "lucide-react";
import type { comparePayments } from "@/domain/payments";
import type { PaymentMethod } from "@/domain/types";
import { twd, yen } from "@/domain/format";

export function PaymentComparison({ comparison, selected, onSelect, disabled, hasBudget }: {
  comparison: ReturnType<typeof comparePayments>;
  selected: PaymentMethod;
  onSelect: (method: PaymentMethod) => void;
  disabled: boolean;
  hasBudget: boolean;
}) {
  return <section className="panel payment-comparison" aria-label="模擬支付方式比較">
    <div className="panel-top"><span className="section-label">怎麼付，也先想一步。</span><span className="muted-label">模擬條件</span></div>
    <fieldset className="payment-options" disabled={disabled}><legend className="sr-only">選擇支付方式</legend>
      {comparison.options.map(option => <label key={option.method} className={`payment-option ${selected === option.method ? "selected" : ""}`}>
        <div className="payment-option-heading"><input type="radio" name="payment-method" checked={selected === option.method} onChange={() => onSelect(option.method)} />
          {option.method === "cash" ? <Banknote size={18} /> : <CreditCard size={18} />}<strong>{option.method === "cash" ? "日圓現金" : "模擬信用卡"}</strong>
          {comparison.recommendedMethod === option.method && <span className="recommended">建議</span>}</div>
        <dl className="quote-details"><div><dt>本次旅遊支出</dt><dd>NT${twd(option.chargedTwdMinor)}</dd></div><div><dt>手續費</dt><dd>NT${twd(option.feeTwdMinor)}</dd></div>
          <div><dt>預估回饋 · 未入帳</dt><dd>NT${twd(option.estimatedRewardTwdMinor)}</dd></div><div><dt>預估回饋後成本</dt><dd>NT${twd(option.estimatedNetTwdMinor)}</dd></div>
          <div><dt>支付後現金缺口</dt><dd>{option.gapAfterJpy === null ? "無法支付" : `¥${yen(option.gapAfterJpy)}`}</dd></div></dl>
        <span className={`payment-eligibility ${option.eligible ? "text-green" : "text-amber"}`}>{!comparison.allocationValid ? "請確認原定行程剩餘金額" : !option.enoughBudget ? hasBudget ? "可消費預算不足" : "可用資金不足" : !option.securityAllowed ? "海外交易未啟用或超過模擬限額" : !option.enoughFunds ? "支付餘額不足" : option.gapAfterJpy ? "可支付，需留意已知現金需求" : "可支付，已知現金需求已備妥"}</span>
      </label>)}
    </fieldset>
    <p className="payment-terms">純展示條件：匯率 0.220、卡片費用 1.5%、預估回饋 1%。模擬卡片從台幣即時結算；回饋不入帳、不增加可用預算。</p>
    <p className="accounting-note"><ShieldCheck size={17} />優先保留後續行程現金，再比較支付費用。預估回饋僅作次要參考。所有條件均非真實銀行優惠。</p>
  </section>;
}
