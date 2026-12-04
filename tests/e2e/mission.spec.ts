import { expect, test, type Page } from "@playwright/test";

async function createMission(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "模擬收到機票交易" }).click();
  await expect(page.getByRole("heading", { name: "這筆交易，與你的旅行有關嗎？" })).toBeVisible();
  await expect(page.getByRole("region", { name: "模擬銀行交易通知" })).toContainText("12,800");
  await page.getByRole("button", { name: "是，我正在準備旅行。", exact: true }).click();
  const form = page.getByRole("form", { name: "確認旅程資訊" });
  await expect(form).toContainText("展示預填");
  await expect(form.getByRole("button", { name: "建立 Travel Mission" })).toBeDisabled();
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "建立 Travel Mission" }).click();
  await expect(form).toHaveCount(0);
  await expect(page.locator(".mission-context")).toContainText("東京，日本");
}

test("transaction, editable mission, budget stamp, authorized account FX and passport synchronization", async ({ page }, info) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await createMission(page);
  await expect(page.getByTestId("preparation-score")).toHaveText("0 / 100");
  await page.getByRole("button", { name: "確認配置", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認資金配置", exact: true }).click();
  await expect(page.getByTestId("passport-Budget")).toContainText("已完成");
  await expect(page.getByTestId("preparation-score")).toHaveText("25 / 100");
  await page.getByTestId("passport-Exchange").getByRole("link").click();
  await expect(page.locator(".quote-total").first()).toContainText("2,230");
  await page.getByRole("button", { name: "授權模擬換匯 · 方案 A" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("不會增加實體現金");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "確認授權並執行" }).click();
  await expect(page.getByRole("heading", { name: "模擬換匯成功", exact: true })).toBeVisible();
  await expect(page.locator(".receipt")).toContainText("模擬日圓外幣帳戶");
  await page.goto("/wallet");
  await expect(page.locator(".wallet-number").first()).toContainText("17,330");
  await expect(page.locator(".wallet-number").nth(1)).toContainText("2,000");
  await expect(page.getByRole("region", { name: "日圓外幣帳戶" })).toContainText("10,000");
  await page.goto("/");
  await expect(page.getByTestId("passport-Exchange")).toContainText("已完成");
  await expect(page.getByTestId("preparation-score")).toHaveText("50 / 100");
  await expect(page.locator(".hero-number:visible")).toContainText("17,170");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: `.artifacts/passport-${info.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("declined travel intent leaves balances and ledger untouched, reset clears passport and event", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "模擬收到機票交易" })).toBeEnabled();
  const before = (await (await page.request.get("/api/demo")).json()).state;
  await page.getByRole("button", { name: "模擬收到機票交易" }).click();
  await page.getByRole("button", { name: "不是我的旅程。", exact: true }).click();
  await expect(page.getByText("已停止建立旅程。", { exact: true })).toBeVisible();
  const after = (await (await page.request.get("/api/demo")).json()).state;
  expect(after.wallet).toEqual(before.wallet); expect(after.transactions).toEqual(before.transactions);
  expect(after.bankingJourney.mission).toBeNull();
  await page.goto("/autopilot");
  await expect(page.getByRole("button", { name: /授權模擬換匯 ·/ })).toHaveCount(0);
  const reset = (page.viewportSize()?.width ?? 1440) <= 760 ? page.getByRole("button", { name: "重置 Demo", exact: true }) : page.locator(".sidebar-reset");
  await reset.click();
  await page.getByRole("dialog").getByRole("button", { name: "確認重置 Demo" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByRole("button", { name: "模擬收到機票交易" })).toBeEnabled();
  await expect(page.getByTestId("preparation-score")).toHaveText("0 / 100");
});

test("mock rate target requires new authorization and cash withdrawal remains a separate operation", async ({ page }) => {
  await createMission(page);
  await page.goto("/autopilot");
  await page.getByRole("button", { name: "儲存模擬提醒" }).click();
  await expect(page.locator(".target-alert")).toContainText("等待模擬匯率");
  await page.getByRole("button", { name: "模擬下一筆匯率" }).click();
  await expect(page.locator(".target-alert")).toContainText("已達目標");
  await expect(page.locator(".quote-total").first()).toContainText("2,210");
  await page.getByRole("button", { name: "授權模擬換匯 · 方案 A" }).click();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await page.getByRole("dialog").getByRole("button", { name: "確認授權並執行" }).click();
  await page.getByRole("button", { name: "準備模擬領鈔 ¥10,000" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "授權模擬領鈔" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /準備模擬領鈔/ })).toHaveCount(0);
  const s = (await (await page.request.get("/api/demo")).json()).state;
  expect(s.wallet.jpyAccount).toBe(0); expect(s.wallet.jpy).toBe(12_000); expect(s.trip.spentTwdMinor).toBe(1_283_000);
});

test("protection saves an explicit checklist; security cancel is inert and authorized settings stamp the passport", async ({ page }) => {
  await createMission(page);
  const protection = page.locator("#protection-preparation");
  await expect(protection.getByLabel("保障待確認清單")).toContainText("4 項");
  for (const checkbox of await protection.getByRole("checkbox").all()) await checkbox.check();
  await expect(page.getByTestId("passport-Protection")).toContainText("待你確認");
  await protection.getByRole("button", { name: "記錄健檢與產生清單" }).click();
  await expect(page.getByRole("dialog")).toContainText("不表示已投保");
  await page.getByRole("dialog").getByRole("button", { name: "確認記錄健檢" }).click();
  await expect(page.getByTestId("passport-Protection")).toContainText("已完成");
  const security = page.locator("#security-preparation");
  await security.getByLabel("模擬信用卡單筆限額 · TWD").fill("50000");
  await security.getByRole("button", { name: "準備模擬海外交易設定" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "取消操作" }).click();
  await expect(security).toContainText("尚未啟用");
  await security.getByRole("button", { name: "準備模擬海外交易設定" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "授權並套用模擬設定" })).toBeDisabled();
  await expect(dialog).toContainText("50,000");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "授權並套用模擬設定" }).click();
  await expect(security).toContainText("已啟用");
  await expect(security).toContainText("50,000");
  await expect(page.getByTestId("passport-Security")).toContainText("已完成");
  await expect(page.getByTestId("preparation-score")).toHaveText("50 / 100");
  await security.getByRole("button", { name: "遺失卡片處理入口" }).click();
  await expect(page.getByRole("dialog")).toContainText("尚未連接銀行掛失");
  await page.getByRole("dialog").getByRole("button", { name: "返回安全準備" }).click();
});
