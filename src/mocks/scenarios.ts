import type { ScenarioId } from "../domain/types.ts";

export const DEMO_SCENARIOS: { id: ScenarioId; title: string; description: string; nextStep: string }[] = [
  { id: "baseline", title: "正常旅程", description: "Day 3，日圓 ¥2,000，等待補足 ¥10,000 現金缺口。", nextStep: "前往 Autopilot，比較並授權第一筆模擬換匯。" },
  { id: "extra-shopping", title: "額外購物", description: "預載已完成方案 A 的測試資料；日圓 ¥12,000，尚未購物。", nextStep: "前往 Money Lens，記錄額外購物 ¥4,800，觀察新的資金建議。" },
  { id: "itinerary-change", title: "臨時增加行程", description: "預載已完成方案 A 的測試資料；原定現金需求已備妥。", nextStep: "加入 Day 4 模擬行程，觀察新增 ¥4,000 需求如何改變方案。" },
  { id: "authorization-rejected", title: "拒絕授權", description: "預載已拒絕換匯的測試資料；所有初始金融餘額保持不變。", nextStep: "查看任務紀錄與錢包，確認拒絕授權不會移動資金。" },
  { id: "spontaneous", title: "隨興旅遊・不設預算", description: "保留模擬錢包，清空未決定的行程，沒有設定旅遊預算。", nextStep: "到 Journey 選擇今天的活動，先估算資金需求，再決定是否換匯。" },
];

export const EXTRA_ITINERARY = {
  id: "day4-excursion", day: 4, label: "臨時追加・近郊交通與小店", jpy: 4_000, settledJpy: 0,
} as const;
