import type { ToolConfiguration } from "@aws-sdk/client-bedrock-runtime";
import { CURRENCIES, DESTINATIONS, fxMoney } from "../domain/destinations.ts";
import { fundingGap, missionDays, TERMS } from "../domain/finance.ts";
import { twd } from "../domain/format.ts";
import { financialPassport, insuranceAwareness } from "../domain/mission.ts";
import { premiumTwdMinor } from "../domain/sources.ts";
import type { DemoState } from "../domain/types.ts";
import { callTool, currentModel, failure, invoke, modelConfigured } from "./trip-agent.ts";

// Hua Nan services the agent may recommend; each maps to the page where the traveller acts on it.
export const SERVICES = {
  exchange: { name: "外幣換匯", href: "/autopilot" },
  insurance: { name: "華南產險旅平險", href: "/plan#protection" },
  card: { name: "華南信用卡", href: "/plan#protection" },
  security: { name: "海外刷卡設定", href: "/plan#security" },
  budget: { name: "預算與每日可花", href: "/plan#budget" },
} as const;
export type Service = keyof typeof SERVICES;
export interface AdviceItem { service: Service; title: string; reason: string }
export interface Advice { headline: string; items: AdviceItem[] }
export type AdviceResult = { advice: Advice; source: "model"; model: string } | { advice: Advice; source: "rules"; reason: string };

const ELDER = /爸|媽|父|母|阿公|阿嬤|爺|奶|外公|外婆|長輩|公公|婆婆|岳/;

// Every number the agent may cite comes from the rule engine; the model only chooses, orders and explains.
export function tripFacts(state: DemoState, description: string) {
  const m = state.mission!, money = fxMoney(m.currency), cur = CURRENCIES[m.currency];
  const days = missionDays(m), gap = fundingGap(m, state.wallet), aware = insuranceAwareness(state), passport = financialPassport(state);
  const elders = m.travelers.filter(name => ELDER.test(name));
  const quotes = state.task?.quotes.map(q => `方案 ${q.id}（${q.id === "A" ? "線上結購入華南外幣帳戶，領現鈔時另收匯差，最低 NT$100" : "外幣 ATM／臨櫃直接買現鈔，免手續費"}）：總成本 NT$${twd(q.totalTwdMinor)}`).join("；");
  return [
    `旅客原始描述：${description || "（未提供）"}`,
    `目的地：${m.destination}（${DESTINATIONS[m.country].name}），${m.departureDate} 出發，共 ${days} 天，同行者：${m.travelers.join("、")}${elders.length ? `（其中 ${elders.join("、")} 可能是長輩）` : ""}`,
    `機票：已用華南信用卡支付 ${state.ticket.merchant} NT$${twd(state.ticket.amountMinor)}。目前查不到華南信用卡刷機票的直接折扣或優惠，不可宣稱有。`,
    "華南信用卡刷卡附贈旅遊綜合保險：以華南卡支付全部票款即適用，只保持卡人本人、配偶、受扶養 25 足歲以下未婚子女；一般卡只保搭乘公共運輸期間，不含海外疾病醫療。父母、朋友不在保障內。",
    `保障檢查：${m.protection.confirmedAt ? `${aware.open.length} 位旅客有保障缺口` : "尚未確認同行者關係"}。華南產險旅行綜合保險基本方案估算每人 NT$${twd(premiumTwdMinor(days))}（${days} 天，非正式報價）；長輩可選較高的海外突發疾病醫療保額，保額與保費以華南產險報價為準。`,
    `換匯：需準備${cur.name}，${gap ? `尚缺 ${money(gap)}` : "現鈔已備妥"}${quotes ? `。${quotes}；系統推薦方案 ${state.task!.recommendedQuoteId}` : ""}${m.dailyCash === null ? "。尚未設定每日現金，無法估算換匯量" : ""}。`,
    `海外刷卡：${m.security.overseasEnabled ? "已啟用" : "尚未啟用（出國前須開通才能在海外刷卡）"}。海外交易手續費 ${TERMS.cardFeeBps / 100}%，以華南超鑽現金回饋卡為例國外消費回饋 ${TERMS.rewardBps / 100}%。`,
    `準備進度 ${passport.score}/100：${passport.tasks.map(t => `${t.id}=${t.status === "completed" ? "完成" : t.status === "pending" ? "待估算" : "待處理"}`).join("、")}。`,
  ].join("\n");
}

const TOOL = "recommend_hncb_services";
const config = (forced: boolean): ToolConfiguration => ({
  tools: [{ toolSpec: { name: TOOL, description: "依旅客情況，推薦應優先使用的華南銀行服務。",
    inputSchema: { json: { type: "object", required: ["headline", "items"], properties: {
      headline: { type: "string", description: "一句繁體中文（30 字內），總結這趟旅行最重要的準備重點" },
      items: { type: "array", minItems: 2, maxItems: 4, description: "依優先順序排列", items: { type: "object", required: ["service", "title", "reason"], properties: {
        service: { type: "string", enum: Object.keys(SERVICES) },
        title: { type: "string", description: "建議行動，15 字內，例如「幫爸媽加保旅平險」" },
        reason: { type: "string", description: "針對這位旅客的理由，60 字內，只能引用提供的事實與數字" },
      } } },
    } } } } }],
  ...(forced ? { toolChoice: { tool: { name: TOOL } } } : {}),
});
const SYSTEM = [
  "你是華南銀行 TravelFlow AI 的旅行財務 agent，負責把旅客的行程需求串聯到華南銀行既有服務：外幣換匯、華南產險旅平險、華南信用卡、海外刷卡設定、預算。",
  `請呼叫 ${TOOL}，挑出 2–4 項最該先做的服務並排序。規則：`,
  "- 只能使用「事實」中的數字與條款，不可編造利率、優惠、保額或保費。",
  "- 針對旅客的描述與同行者個人化，例如長輩同行要特別處理醫療保障，慢節奏或長輩同行可能較常用現金與計程車。",
  "- 已完成的項目不要再推薦。理由用繁體中文、口語、具體。",
].join("\n");

// Rule-based advice for when the model is unavailable: the open passport tasks, elders first for insurance.
function ruleAdvice(state: DemoState): Advice {
  const m = state.mission!, elders = m.travelers.some(name => ELDER.test(name)), passport = financialPassport(state);
  const open = (id: string) => passport.tasks.find(t => t.id === id)?.status !== "completed";
  const items: AdviceItem[] = [];
  if (open("Protection")) items.push({ service: "insurance", title: elders ? "幫長輩加保旅平險" : "檢查旅平險缺口",
    reason: elders ? "刷卡附贈保險不保父母，也不含海外醫療，長輩同行建議投保華南產險旅平險。" : "刷卡附贈保險不含海外疾病醫療，確認每位旅客都有保障。" });
  if (open("Exchange") && state.task) items.push({ service: "exchange", title: `用方案 ${state.task.recommendedQuoteId} 換匯`, reason: "依目前牌告與華南收費規則，這是拿到現鈔總成本較低的方式。" });
  if (open("Security")) items.push({ service: "security", title: "開通海外刷卡", reason: "出國前開通才能在海外刷卡，並可設定單筆上限。" });
  if (open("Budget")) items.push({ service: "budget", title: "調整預算", reason: "目前預算不足以支應估算需求。" });
  return { headline: "依你的準備進度，建議先處理以下項目", items: items.slice(0, 4) };
}

function sanitize(input: unknown): Advice | null {
  const raw = input as { headline?: unknown; items?: unknown };
  if (!raw || typeof raw.headline !== "string" || !Array.isArray(raw.items)) return null;
  const items = raw.items.filter((item): item is AdviceItem => !!item && typeof item === "object" && (item.service as string) in SERVICES
    && typeof item.title === "string" && typeof item.reason === "string").slice(0, 4)
    .map(item => ({ service: item.service, title: item.title.slice(0, 30), reason: item.reason.slice(0, 120) }));
  return items.length ? { headline: raw.headline.slice(0, 60), items } : null;
}

export async function adviseTrip(state: DemoState, description: string): Promise<AdviceResult> {
  if (!modelConfigured()) return { advice: ruleAdvice(state), source: "rules", reason: "尚未設定 BEDROCK_MODEL_ID" };
  try {
    const facts = tripFacts(state, description);
    const advice = sanitize(await invoke(forced => callTool(SYSTEM, `事實：\n${facts}`, config(forced), TOOL, 900)));
    if (!advice) throw new Error("模型回傳的建議格式不正確");
    return { advice, source: "model", model: currentModel() };
  } catch (error) {
    return { advice: ruleAdvice(state), source: "rules", reason: failure(error) };
  }
}
