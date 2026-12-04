import { CURRENCIES, fxMoney } from "@/domain/destinations";
import { twd } from "@/domain/format";
import { insuranceAwareness } from "@/domain/mission";
import type { Action, DemoState, Relation } from "@/domain/types";

// What the agent can carry out for one service: the prepared details the traveller confirms, then the bank calls it makes.
export interface AgentAction { label: string; done: string | null; details: string[]; steps: (state: DemoState) => Action[] }

const relationOf = (name: string, index: number): Relation => index === 0 || name === "我" ? "self"
  : /爸|媽|父|母|岳|公公|婆婆/.test(name) ? "parent" : /老公|老婆|先生|太太|配偶|丈夫|妻/.test(name) ? "spouse"
  : /小孩|孩子|兒子|女兒|寶寶/.test(name) ? "child" : "other";
const RELATION_LABEL: Record<Relation, string> = { self: "本人", spouse: "配偶", child: "子女", parent: "父母", other: "親友" };
const day = (date: string) => `${+date.slice(5, 7)}/${+date.slice(8, 10)}`;

export function agentActions(state: DemoState): Partial<Record<"exchange" | "insurance" | "security", AgentAction>> {
  const m = state.mission;
  if (!m) return {};
  const period = `${day(m.departureDate)}–${day(m.returnDate)}`;

  const security: AgentAction = {
    label: "一鍵開通", done: m.security.overseasEnabled ? `海外刷卡已開通（旅程 ${period}，單筆上限 NT$${twd(m.security.limitTwdMinor)}）` : null,
    details: [`開通華南信用卡海外交易，期間依你的旅程 ${period}`, `單筆上限 NT$${twd(m.security.limitTwdMinor)}，之後可在旅行計畫頁調整`],
    steps: () => [{ action: "configure-security", limitTwdMinor: m.security.limitTwdMinor }],
  };

  // The agent infers each companion's relation from how they were named; the traveller sees it before confirming.
  const relations = m.travelers.map((name, index) => ({ relation: relationOf(name, index), ticketOnCard: index === 0 }));
  const confirmed = !!m.protection.confirmedAt;
  const preview = structuredClone(state);
  if (!confirmed) preview.mission!.protection = { ...m.protection, confirmedAt: "preview", travelers: relations.map(r => ({ ...r, waived: false })) };
  const aware = insuranceAwareness(preview);
  const insurance: AgentAction = {
    label: "確認投保", done: confirmed && !aware.open.length ? "每位旅客的保障都已確認" : null,
    details: [
      ...!confirmed ? [`同行者關係（Agent 判斷）：${m.travelers.map((name, i) => `${name}＝${RELATION_LABEL[relations[i].relation]}`).join("、")}；只有你的機票以華南卡支付`] : [],
      `為 ${aware.open.map(row => row.name).join("、")} 投保華南產險旅行綜合保險，含海外突發疾病醫療`,
      `保費估算 NT$${twd(aware.premiumTwdMinor)}（${aware.open.length} 人），由台幣帳戶扣款`,
    ],
    steps: () => [
      ...!confirmed ? [{ action: "confirm-travelers" as const, cardTier: m.protection.cardTier, travelers: relations }] : [],
      { action: "fill-insurance", travelers: aware.open.map(row => row.index), premiumTwdMinor: aware.premiumTwdMinor },
    ],
  };

  const task = state.task, quote = task?.quotes.find(q => q.id === task.recommendedQuoteId);
  const money = fxMoney(m.currency);
  const exchange: AgentAction = {
    label: "確認換匯", done: task?.status === "awaiting_authorization" ? null : m.dailyCash === null ? "尚未設定每日現金，無法估算換匯量" : `${CURRENCIES[m.currency].name}已備妥`,
    details: task && quote ? [
      `方案 ${quote.id}：${quote.id === "A" ? "線上結購入華南外幣帳戶" : "外幣 ATM／臨櫃買現鈔，免手續費"}，換 ${money(quote.amountFx)}`,
      `依目前牌告，拿到現鈔總成本 NT$${twd(quote.totalTwdMinor)}；匯率若變動會重新報價`,
    ] : ["目前沒有待授權的換匯方案"],
    // Steps read the newest state, so the quote is whatever is current when the traveller confirms.
    steps: latest => {
      const t = latest.task, q = t?.quotes.find(x => x.id === t.recommendedQuoteId);
      return t?.status === "awaiting_authorization" && q ? [{ action: "authorize", quoteId: q.id, amountFx: q.amountFx, idempotencyKey: t.id }] : [];
    },
  };
  return { security, insurance, exchange };
}
