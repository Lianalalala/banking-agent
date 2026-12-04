import { expect, test, type Page } from "@playwright/test";

function navigation(page: Page) {
  return page.getByRole("navigation", { name: (page.viewportSize()?.width ?? 1440) <= 760 ? "行動版主要導覽" : "主要導覽", exact: true });
}
async function state(page: Page) { return (await (await page.request.get("/api/demo")).json()).state; }
async function loadScenario(page: Page, title: string) {
  await page.getByRole("button", { name: "切換情境", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: new RegExp(`^${title}`) }).check();
  await dialog.getByRole("button", { name: "載入情境並重置" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".scenario-summary strong")).toHaveText(title);
}
async function confirmPurchase(page: Page) {
  await page.getByRole("button", { name: "記錄這筆模擬消費" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認消費入帳" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".purchase-success")).toBeVisible();
  await expect(page.getByLabel("輸入商品的日圓標價")).toHaveValue("");
  await expect(page.getByRole("button", { name: "記錄這筆模擬消費" })).toBeDisabled();
}

test("extra shopping creates a new approval and switches recommendation to B", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator(".daily-number")).toHaveText("NT$4,120");
  await loadScenario(page, "額外購物");
  await navigation(page).getByRole("link", { name: /Money Lens/ }).click();
  await page.getByLabel("輸入商品的日圓標價").fill("4800");
  await page.getByRole("radio", { name: /日圓現金/ }).check();
  await page.getByLabel("消費名稱", { exact: true }).fill("東京限定紀念品");
  await expect(page.locator(".payment-option").nth(1)).toContainText("建議");
  const before = await state(page);
  await page.getByRole("button", { name: "記錄這筆模擬消費" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "取消", exact: true }).click();
  expect((await state(page)).wallet).toEqual(before.wallet);
  await confirmPurchase(page);
  await expect(page.locator(".purchase-success")).toContainText("東京限定紀念品");
  await page.screenshot({ path: `.artifacts/adaptive-shopping-${testInfo.project.name}.png`, fullPage: true });
  const purchased = await state(page);
  expect(purchased.wallet.jpy).toBe(7200);
  expect(purchased.trip.spentTwdMinor).toBe(1108600);
  expect(purchased.task.gapJpy).toBe(4800);
  await navigation(page).getByRole("link", { name: /Autopilot/ }).click();
  await expect(page.locator(".gap-result")).toContainText("4,800");
  await expect(page.locator(".quote-card.selected")).toContainText("方案 B");
  await expect(page.locator(".task-history")).toContainText("已完成");
  await page.getByRole("button", { name: "授權模擬換匯 · 方案 B" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("1,080");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "確認授權並執行" }).click();
  await expect(page.getByRole("heading", { name: "模擬換匯成功", exact: true })).toBeVisible();
  await navigation(page).getByRole("link", { name: /Wallet/ }).click();
  await expect(page.locator(".wallet-number").first()).toContainText("16,250");
  await expect(page.locator(".wallet-number").nth(1)).toContainText("12,000");
  await expect(page.locator(".transaction-row")).toHaveCount(7);
  await navigation(page).getByRole("link", { name: /Journey/ }).click();
  await expect(page.locator(".hero-number:visible")).toContainText("18,914");
  await expect(page.locator(".daily-number")).toHaveText("NT$3,758");
  await page.reload();
  await expect(page.locator(".daily-number")).toHaveText("NT$3,758");
  expect(errors).toEqual([]);
});

test("planned cash purchase settles the itinerary and enters monitoring without another exchange", async ({ page }) => {
  await page.goto("/money-lens");
  await loadScenario(page, "額外購物");
  await page.getByLabel("輸入商品的日圓標價").fill("1200");
  await page.getByLabel("這筆消費原本在行程內嗎？").selectOption("day3-local");
  await page.getByRole("radio", { name: /日圓現金/ }).check();
  await confirmPurchase(page);
  const after = await state(page);
  expect(after.wallet.jpy).toBe(10800);
  expect(after.trip.cashNeeds[0].settledJpy).toBe(1200);
  expect(after.task.status).toBe("monitoring");
  expect(after.task.quotes).toHaveLength(0);
  await navigation(page).getByRole("link", { name: /Autopilot/ }).click();
  await expect(page.locator(".monitoring-panel")).toContainText("暫時不需要換匯");
  await expect(page.locator(".gap-result")).toContainText("¥0");
  await navigation(page).getByRole("link", { name: /Journey/ }).click();
  await expect(page.locator(".daily-number")).toHaveText("NT$4,110");
  await expect(page.locator(".hero-number:visible")).toContainText("19,706");
});

test("card comparison records gross expense while estimated reward remains unposted", async ({ page }, testInfo) => {
  await page.goto("/money-lens");
  await loadScenario(page, "額外購物");
  await page.getByLabel("輸入商品的日圓標價").fill("4800");
  await page.getByRole("radio", { name: /模擬信用卡/ }).check();
  await expect(page.locator(".payment-option.selected")).toContainText("1,071.84");
  await expect(page.locator(".payment-option.selected")).toContainText("10.56");
  await confirmPurchase(page);
  const after = await state(page);
  expect(after.wallet.jpy).toBe(12000);
  expect(after.wallet.twdMinor).toBe(1625816);
  expect(after.trip.spentTwdMinor).toBe(1110184);
  await navigation(page).getByRole("link", { name: /Wallet/ }).click();
  await expect(page.locator(".wallet-number").first()).toContainText("16,258.16");
  await expect(page.locator(".transaction-row").first()).toContainText("未入帳");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `.artifacts/adaptive-wallet-${testInfo.project.name}.png`, fullPage: true });
});

test("itinerary and rejection scenarios are reproducible and preserve financial balances", async ({ page }, testInfo) => {
  await page.goto("/autopilot");
  await loadScenario(page, "臨時增加行程");
  const before = await state(page);
  await page.getByRole("button", { name: "加入 Day 4 行程", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認加入行程" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "行程已加入" })).toBeDisabled();
  await expect(page.locator(".gap-result")).toContainText("4,000");
  await expect(page.locator(".quote-card.selected")).toContainText("方案 B");
  const after = await state(page);
  expect(after.wallet).toEqual(before.wallet);
  expect(after.trip.spentTwdMinor).toBe(before.trip.spentTwdMinor);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `.artifacts/adaptive-itinerary-${testInfo.project.name}.png`, fullPage: true });
  await loadScenario(page, "拒絕授權");
  await expect(page.locator(".autopilot-banner")).toContainText("已尊重你的決定");
  const refused = await state(page);
  expect(refused.wallet.jpy).toBe(2000);
  expect(refused.wallet.twdMinor).toBe(1956000);
  expect(refused.trip.spentTwdMinor).toBe(1000000);
  await loadScenario(page, "正常旅程");
  await expect(page.getByRole("button", { name: "授權模擬換匯 · 方案 A" })).toBeEnabled();
});
