import { z } from "zod";
import { COUNTRIES, DESTINATIONS, type Country } from "./destinations.ts";
import { addDays } from "./format.ts";

// What the trip agent may fill in on the mission form. Every field is optional: the agent only fills what the
// traveller said or clearly implied, and the traveller still reviews the form before creating the plan.
export interface TripDraft {
  country?: Country;
  city?: string;
  departureDate?: string;
  returnDate?: string;
  travelers?: string[];
  budgetTwd?: number; // whole NT$, ticket included
  dailyCash?: number; // per person per day, whole units of the trip currency
  summary: string; // one sentence restating what was understood
}
export const DRAFT_FIELDS = ["country", "city", "departureDate", "returnDate", "travelers", "budgetTwd", "dailyCash"] as const;

export const MAX_REQUEST_CHARS = 400;

// Prompts the form offers as examples; one tap puts the text in the box.
export const SAMPLE_PROMPTS = [
  "下個月帶爸媽去京都 5 天，走慢一點，總預算 8 萬",
  "跟男友去首爾 4 天 3 夜，想逛街吃美食，每人每天帶 10 萬韓元現金",
  "一個人 12/20 出發去曼谷，待一週，預算 3 萬內",
  "和三個大學同學去峇里島放空 6 天，不要排太滿",
];

// Loose shape the model returns; anything outside the rules below is dropped rather than trusted.
const raw = z.object({
  country: z.string().nullish(), city: z.string().nullish(), departureDate: z.string().nullish(), returnDate: z.string().nullish(),
  travelers: z.array(z.string()).nullish(), budgetTwd: z.number().nullish(), dailyCash: z.number().nullish(), summary: z.string().nullish(),
});

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const span = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

// Keeps only values the form would accept: a known country, dates from today on, a 1–30 day trip, 1–8 travellers.
export function sanitizeDraft(input: unknown, today: string): TripDraft {
  const parsed = raw.safeParse(input);
  if (!parsed.success) return { summary: "" };
  const d = parsed.data, draft: TripDraft = { summary: (d.summary ?? "").trim().slice(0, 160) };
  const country = d.country?.trim().toUpperCase();
  if (country && (COUNTRIES as string[]).includes(country)) draft.country = country as Country;
  const city = d.city?.trim();
  if (city && city.length <= 40) draft.city = city;
  if (d.departureDate && isDate(d.departureDate) && d.departureDate >= today) draft.departureDate = d.departureDate;
  if (d.returnDate && isDate(d.returnDate)) {
    const from = draft.departureDate ?? today;
    const days = span(from, d.returnDate);
    if (days >= 1 && days <= 30) draft.returnDate = d.returnDate;
  }
  const travelers = (d.travelers ?? []).map(name => name.trim()).filter(name => name && name.length <= 30);
  if (travelers.length >= 1 && travelers.length <= 8) draft.travelers = travelers;
  if (d.budgetTwd && Number.isFinite(d.budgetTwd) && d.budgetTwd >= 1_000 && d.budgetTwd <= 1_000_000) draft.budgetTwd = Math.round(d.budgetTwd);
  if (d.dailyCash && Number.isFinite(d.dailyCash) && d.dailyCash >= 1 && d.dailyCash <= 10_000_000) draft.dailyCash = Math.round(d.dailyCash);
  return draft;
}

// Cities people type more often than the country, mapped to the country the form needs.
const CITIES: [string, Country][] = [
  ["東京", "JP"], ["大阪", "JP"], ["京都", "JP"], ["北海道", "JP"], ["札幌", "JP"], ["沖繩", "JP"], ["福岡", "JP"], ["名古屋", "JP"], ["奈良", "JP"],
  ["首爾", "KR"], ["釜山", "KR"], ["濟州", "KR"], ["曼谷", "TH"], ["清邁", "TH"], ["普吉", "TH"], ["峴港", "VN"], ["河內", "VN"], ["胡志明", "VN"],
  ["富國島", "VN"], ["吉隆坡", "MY"], ["檳城", "MY"], ["沙巴", "MY"], ["宿霧", "PH"], ["長灘島", "PH"], ["馬尼拉", "PH"], ["峇里島", "ID"],
  ["巴里島", "ID"], ["雅加達", "ID"], ["暹粒", "KH"], ["吳哥", "KH"], ["金邊", "KH"], ["龍坡邦", "LA"], ["永珍", "LA"], ["仰光", "MM"],
  ["斯里巴加灣", "BN"], ["帝力", "TL"], ["新加坡", "SG"],
];
const COMPANIONS: [RegExp, string[]][] = [
  [/爸媽|父母/, ["爸爸", "媽媽"]], [/爸爸|老爸/, ["爸爸"]], [/媽媽|老媽/, ["媽媽"]], [/男友|男朋友/, ["男友"]], [/女友|女朋友/, ["女友"]],
  [/老公|先生/, ["老公"]], [/老婆|太太/, ["老婆"]], [/小孩|孩子|兒子|女兒/, ["小孩"]],
];
const ZH: Record<string, number> = { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const num = (token: string) => /^\d+$/.test(token) ? Number(token) : ZH[token] ?? NaN;

// Fallback when no model is reachable: plain keyword rules, so the demo still fills the form.
export function ruleDraft(text: string, today: string): TripDraft {
  const draft: TripDraft = { summary: "" };
  const hit = CITIES.find(([city]) => text.includes(city));
  const country = hit?.[1] ?? (Object.keys(DESTINATIONS) as Country[]).find(code => text.includes(DESTINATIONS[code].name));
  if (country) { draft.country = country; draft.city = hit?.[0] ?? DESTINATIONS[country].city; }

  const date = text.match(/(\d{1,2})\s*[\/月]\s*(\d{1,2})/);
  let departure = addDays(today, 21);
  if (date) {
    const year = Number(today.slice(0, 4)), md = `${date[1].padStart(2, "0")}-${date[2].padStart(2, "0")}`;
    const candidate = `${year}-${md}` >= today ? `${year}-${md}` : `${year + 1}-${md}`;
    if (!Number.isNaN(Date.parse(candidate))) departure = candidate;
  } else if (/下個?月/.test(text)) departure = addDays(today, 30);
  else if (/下週|下禮拜|下星期/.test(text)) departure = addDays(today, 7);
  const nights = text.match(/([\d一二兩三四五六七八九十]+)\s*(?:晚|夜)/), days = text.match(/([\d一二兩三四五六七八九十]+)\s*(?:天|日)(?!幣)/);
  const length = /一週|一周|一個禮拜/.test(text) ? 7 : days ? num(days[1]) : nights ? num(nights[1]) + 1 : NaN;
  if (date || /下個?月|下週|下禮拜|下星期/.test(text)) draft.departureDate = departure;
  if (length >= 1 && length <= 30) { draft.departureDate = departure; draft.returnDate = addDays(departure, length - 1); }

  const travelers = ["我"];
  for (const [pattern, names] of COMPANIONS) if (pattern.test(text)) for (const name of names) if (!travelers.includes(name)) travelers.push(name);
  const group = text.match(/([\d一二兩三四五六七八九十]+)\s*(?:個|位)?\s*[^\s\d，,、]{0,2}?(朋友|同學|同事)/);
  if (group) for (let i = 1; i <= num(group[1]) && travelers.length < 8; i++) travelers.push(`${group[2]} ${i}`);
  if (travelers.length > 1 || /一個人|自己/.test(text)) draft.travelers = travelers;

  const wan = text.match(/(\d+(?:\.\d+)?)\s*萬(?!韓元|日圓|日幣)/), plain = text.match(/預算\s*(?:NT\$?)?\s*(\d{4,7})/i);
  const budget = wan ? Math.round(Number(wan[1]) * 10_000) : plain ? Number(plain[1]) : NaN;
  if (budget >= 1_000 && budget <= 1_000_000) draft.budgetTwd = budget;
  return sanitizeDraft(draft, today);
}
