"use client";

import { Check, Download, ShieldCheck } from "lucide-react";
import type { ExchangeReceipt } from "@/domain/types";
import { localTime, twd, yen } from "@/domain/format";

export function Receipt({ receipt }: { receipt: ExchangeReceipt }) {
  function download() {
    const content = ["TravelFlow AI — 模擬交易收據（非真實金融交易）", `交易編號：${receipt.id}`,
      `方案：${receipt.quoteId} / v${receipt.version}`, `時間：${localTime(receipt.at)}（台北）`,
      `入帳方式：${receipt.delivery === "jpy-account" ? "模擬日圓外幣帳戶（不是實體現金）" : "模擬現金錢包"}`, `換入日圓：JPY ${yen(receipt.amountJpy)}`, `匯率：${(receipt.rateMilli / 1000).toFixed(3)} TWD/JPY`,
      `本金：TWD ${twd(receipt.principalTwdMinor)}`, `手續費：TWD ${twd(receipt.feeTwdMinor)}`,
      `台幣總扣款：TWD ${twd(receipt.totalTwdMinor)}`, "本金為資產幣別轉換；僅手續費計入旅遊支出。"].join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${receipt.id}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="panel receipt" aria-labelledby="receipt-title">
    <div className="receipt-heading"><span className="receipt-check"><Check size={25} /></span><span className="eyebrow">SIMULATED TRANSACTION</span>
      <h2 id="receipt-title">模擬換匯成功</h2><p>{receipt.source === "scenario" ? "情境預載的既有模擬交易・非本次新授權" : "資金已就緒，下一站更從容。"}</p></div>
    <div className="receipt-amount"><span>換入日圓</span><strong>¥{yen(receipt.amountJpy)}<small> JPY</small></strong></div>
    <dl className="detail-list"><div><dt>換匯方案</dt><dd>方案 {receipt.quoteId} · v{receipt.version}</dd></div>
      <div><dt>入帳方式</dt><dd>{receipt.delivery === "jpy-account" ? "模擬日圓外幣帳戶" : "模擬現金錢包"}</dd></div><div><dt>成交匯率</dt><dd>{(receipt.rateMilli / 1000).toFixed(3)} TWD / JPY</dd></div>
      <div><dt>換匯本金</dt><dd>NT${twd(receipt.principalTwdMinor)}</dd></div>
      <div><dt>手續費 · 計入支出</dt><dd>NT${twd(receipt.feeTwdMinor)}</dd></div>
      <div className="detail-total"><dt>台幣總扣款</dt><dd>NT${twd(receipt.totalTwdMinor)}</dd></div>
      <div><dt>交易時間</dt><dd>{localTime(receipt.at)}（台北）</dd></div></dl>
    <p className="receipt-id">{receipt.id}</p>
    <p className="accounting-note"><ShieldCheck size={17} />本金是資產轉換，不重複計入支出。{receipt.delivery === "jpy-account" ? "外幣帳戶不等於實體現金，未連接刷卡。" : ""}</p>
    <button className="button secondary full-width" onClick={download}><Download size={16} />下載模擬收據</button>
  </section>;
}
