// Published figures behind every estimate in the app. Update them here when a new edition is released.
export const SOURCES = {
  bot: { label: "臺灣銀行牌告匯率", url: "https://rate.bot.com.tw/xrt?Lang=zh-TW" },
  taifex: { label: "臺灣期貨交易所每日外幣參考匯率", url: "https://openapi.taifex.com.tw/v1/DailyForeignExchangeRates" },
  jta: { label: "日本觀光廳「インバウンド消費動向調査」2025 年曆年確報（2026-03-31 公布）", url: "https://www.mlit.go.jp/kankocho/content/001992584.pdf" },
  meti: { label: "日本經濟產業省「2025年のキャッシュレス決済比率」（2026-03-31 公布）", url: "https://www.meti.go.jp/press/2025/03/20260331006/20260331006.html" },
  cardInsurance: { label: "華南銀行信用卡旅遊綜合保險：本人、配偶及受扶養 25 足歲以下未婚子女", url: "https://www.hncb.com.tw/wps/portal/HNCB/card/benefit/card/travel_insurance" },
  cardInsuranceScope: { label: "信用卡旅平險不含海外疾病醫療與急難救助（康健雜誌）", url: "https://www.commonhealth.com.tw/article/80803" },
  travelInsurance: { label: "華南產險旅行綜合保險：五天四夜、1,000 萬保額最低 777 元（旺得富 2026-01-08）", url: "https://wantrich.chinatimes.com/news/20260108900622-420501" },
  medicalTransfer: { label: "華南產險旅行綜合保險：日韓定期班機醫療轉送（工商時報 2025-11-26）", url: "https://www.ctee.com.tw/news/20251126701769-430305" },
  cardReward: { label: "華南超鑽現金回饋卡：國外消費 2% 無上限（PChome 新聞 2025-11-22）", url: "https://news.pchome.com.tw/expense/creditcards/20251122/index-76377707176345305013.html" },
  fxFees: { label: "華南銀行國外匯兌業務收費標準（113.06.20 起適用）：賣出外幣現鈔免手續費，自外存帳戶提領現鈔收現鈔與即期匯率差價，最低 NT$100", url: "https://www.hncb.com.tw/wps/wcm/connect/9c0f1ef2-1c10-44ca-b01b-1e59bc853983/%E5%9C%8B%E5%A4%96%E5%8C%AF%E5%85%8C%E6%A5%AD%E5%8B%99%E6%89%8B%E7%BA%8C%E8%B2%BB.pdf?MOD=AJPERES" },
  fxDiscount: { label: "華南 SnY 數位帳戶線上結購：日圓優待 0.07 分（活動頁所載期間為 113 年，是否延續待確認）", url: "https://event.hncb.com.tw/sny/discount.html" },
  cardFee: { label: "國內發卡銀行國外交易手續費：國際組織 1%＋銀行 0.5%（工商時報 2025-11-15）", url: "https://www.ctee.com.tw/news/20251115700090-439901" },
} as const;

// JTA 図表6: leisure visitors from Taiwan, yen per person per trip, and average nights stayed.
export const TAIWAN_LEISURE = { totalJpy: 181_769, lodgingJpy: 57_563, shoppingJpy: 59_870, foodJpy: 38_902, transportJpy: 17_811, entertainmentJpy: 7_452, averageNights: 5.6 } as const;
// METI domestic indicator for 2025; the rest is treated as paid in cash.
export const CASHLESS_PERCENT = 58;

const averageDays = TAIWAN_LEISURE.averageNights + 1;
export const toHundred = (jpy: number) => Math.round(jpy / 100) * 100;

export const DEFAULT_NIGHTS = Math.round(TAIWAN_LEISURE.averageNights);
// Average spending in Japan per person per day, international airfare not included.
export const DAILY_SPEND_JPY = toHundred(TAIWAN_LEISURE.totalJpy / averageDays);
// What the average visitor spends per day on lodging, food and transport alone: below this, one of them has to give.
export const DAILY_ESSENTIALS_JPY = toHundred((TAIWAN_LEISURE.lodgingJpy + TAIWAN_LEISURE.foodJpy + TAIWAN_LEISURE.transportJpy) / averageDays);
// Food, transport and entertainment per day × the share of spending not paid cashless.
// Lodging and shopping are left out: they are usually prepaid or paid by card.
export const DAILY_CASH_JPY = toHundred(
  (TAIWAN_LEISURE.foodJpy + TAIWAN_LEISURE.transportJpy + TAIWAN_LEISURE.entertainmentJpy) / averageDays * (100 - CASHLESS_PERCENT) / 100);

// Published entry price of the supplementary travel plan, scaled by trip length for the simulated premium. Not a quote.
export const PREMIUM_REFERENCE = { twd: 777, days: 5 } as const;
export const premiumTwdMinor = (days: number) => Math.round(PREMIUM_REFERENCE.twd * days / PREMIUM_REFERENCE.days) * 100;
