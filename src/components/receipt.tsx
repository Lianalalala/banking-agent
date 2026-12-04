"use client";

import { Check, Download, ShieldCheck } from "lucide-react";
import { CURRENCIES, fxMoney, type Currency } from "@/domain/destinations";
import { money, useUnit } from "./unit";
import { localTime, rate, twd } from "@/domain/format";
import type { Receipt as ExchangeReceipt } from "@/domain/types";

export function Receipt({ receipt, currency }: { receipt: ExchangeReceipt; currency: Currency }) {
  // On screen the amount follows the display choice, at this receipt's own rate; the downloaded copy keeps the exact figure.
  const unit = useUnit(), fxm = money(unit, currency, receipt.rateE5), exact = fxMoney(currency), name = CURRENCIES[currency].name;
  const rows = [["換匯方案", `方案 ${receipt.quoteId}`], ["交付方式", receipt.delivery === "account" ? `入${name}外幣帳戶（還不是現鈔）` : `直接領出${name}現鈔`], ["成交匯率", `${rate(receipt.rateE5)} TWD / ${currency} · ${receipt.basis}`],
    ["台幣扣款", `NT$${twd(receipt.principalTwdMinor)}`],
    ...receipt.delivery === "account" ? [["之後領現鈔的匯差（預估）", `NT$${twd(receipt.cashOutFeeTwdMinor)}`]] : [], ["交易時間", `${localTime(receipt.at)}（台北）`]];
  const text = ["TravelFlow AI — 模擬交易收據（非真實金融交易）", `交易編號：${receipt.id}`, `換入${name}：${currency} ${exact(receipt.amountFx)}`,
    ...rows.map(([label, value]) => `${label}：${value}`), "換匯是資產幣別轉換，不計入旅遊支出；領鈔匯差在領出時才收取並計入。"].join("\n");
  return <section className="panel receipt" aria-labelledby="receipt-title">
    <div className="receipt-heading"><span className="receipt-check"><Check size={25} /></span><span className="eyebrow">SIMULATED TRANSACTION</span>
      <h2 id="receipt-title">模擬換匯成功</h2><p>資金已就緒，下一站更從容。</p></div>
    <div className="receipt-amount"><span>換入{name}</span><strong>{fxm(receipt.amountFx)}{unit === "fx" && <small> {currency}</small>}</strong></div>
    <dl className="detail-list">{rows.map(([label, value]) => <div key={label} className={label === "台幣扣款" ? "detail-total" : ""}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className="receipt-id">{receipt.id}</p>
    <p className="accounting-note"><ShieldCheck size={17} />換匯是資產轉換，不計入支出。{receipt.delivery === "account" && "外幣帳戶裡的錢要領出才是現鈔。"}</p>
    <a className="button secondary full-width" download={`${receipt.id}.txt`} href={`data:text/plain;charset=utf-8,${encodeURIComponent(`﻿${text}`)}`}><Download size={16} />下載模擬收據</a>
  </section>;
}
