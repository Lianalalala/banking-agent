import { expect, test, type Page } from "@playwright/test";

function navigation(page: Page) {
  return page.getByRole("navigation", { name: (page.viewportSize()?.width ?? 1440) <= 760 ? "行動版主要導覽" : "主要導覽", exact: true });
}
async function state(page: Page) { return (await (await page.request.get("/api/demo")).json()).state; }
async function applyIdea(page: Page) {
  await page.getByRole("button", { name: "套用今天的想法", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認更新需求" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".funds-panel")).toBeVisible();
}
async function chooseOpenDay(page: Page) {
  await page.getByRole("radio", { name: /^今天再決定/ }).check();
  await page.getByLabel("目前從哪裡出發？").selectOption("shinjuku");
  await page.getByLabel("想玩多久？").selectOption("full-day");
  await page.getByRole("radio", { name: /^近郊走走/ }).check();
}
async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test("morning idea reacts immediately, unsets budget, and requires new funding authorization", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await chooseOpenDay(page);
  await expect(page.getByRole("radio", { name: "先不設預算", exact: true })).toBeChecked();
  await expect(page.locator(".day-estimate-range")).toContainText("¥3,800–7,000");
  await page.getByLabel("目前從哪裡出發？").selectOption("asakusa");
  await expect(page.locator(".day-estimate-range")).toContainText("¥3,900–7,300");
  await page.getByLabel("目前從哪裡出發？").selectOption("shinjuku");
  const before = await state(page);
  expect(before.trip.planningMode).toBe("planned");
  await page.getByRole("button", { name: "套用今天的想法", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "取消", exact: true }).click();
  expect((await state(page)).wallet).toEqual(before.wallet);
  expect((await state(page)).trip.planningMode).toBe("planned");
  await applyIdea(page);
  await expect(page.locator(".funds-panel .hero-number")).toContainText("15,000");
  await expect(page.locator(".budget-panel:visible")).toHaveCount(0);
  await expect(page.locator(".day-card").nth(3)).toContainText("費用未估算");
  await expect(page.locator(".day-card").nth(4)).toContainText("費用未估算");
  const applied = await state(page);
  expect(applied.trip.budgetTwdMinor).toBeNull();
  expect(applied.wallet).toEqual(before.wallet);
  expect(applied.trip.spentTwdMinor).toBe(before.trip.spentTwdMinor);
  expect(applied.task.gapJpy).toBe(2000);
  await noOverflow(page);
  await page.screenshot({ path: `.artifacts/spontaneous-journey-${testInfo.project.name}.png`, fullPage: true });

  await navigation(page).getByRole("link", { name: /Autopilot/ }).click();
  await expect(page.locator(".gap-result")).toContainText("2,000");
  await expect(page.locator(".quote-card.selected")).toContainText("方案 B");
  await page.getByRole("button", { name: "授權模擬換匯 · 方案 B" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "確認授權並執行" })).toBeDisabled();
  await expect(dialog).toContainText("換匯後預估可用資金");
  await expect(dialog.getByText("換匯後剩餘旅遊預算", { exact: true })).toHaveCount(0);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "確認授權並執行" }).click();
  await expect(page.getByRole("heading", { name: "模擬換匯成功", exact: true })).toBeVisible();
  await navigation(page).getByRole("link", { name: /Wallet/ }).click();
  await expect(page.locator(".wallet-number").first()).toContainText("19,110");
  await expect(page.locator(".wallet-number").nth(1)).toContainText("4,000");
  await expect(page.locator(".allocation-panel")).toContainText("尚未設定");
  await expect(page.getByText("剩餘消費預算 · 含預備金", { exact: true })).toHaveCount(0);

  await navigation(page).getByRole("link", { name: /Money Lens/ }).click();
  await expect(page.locator(".impact-number:visible")).toHaveCount(0);
  await expect(page.getByText("佔目前可消費預算", { exact: true })).toHaveCount(0);
  await page.getByLabel("輸入商品的日圓標價").fill("1000");
  await page.getByLabel("這筆消費原本在行程內嗎？").selectOption("spontaneous-day-3");
  await page.getByRole("radio", { name: /日圓現金/ }).check();
  await page.getByRole("button", { name: "記錄這筆模擬消費" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認消費入帳" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const spent = await state(page);
  expect(spent.wallet.jpy).toBe(3000);
  expect(spent.trip.spentTwdMinor).toBe(1022000);
  expect(spent.trip.budgetTwdMinor).toBeNull();
  expect(spent.task.status).toBe("monitoring");
  await navigation(page).getByRole("link", { name: /Journey/ }).click();
  await expect(page.getByRole("heading", { name: "今天，照心情出發。", exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page.locator(".funds-panel .hero-number")).toContainText("14,770");
  await expect(page.getByRole("heading", { name: "今天，照心情出發。", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("undecided scenario waits for information and a smaller idea needs no exchange", async ({ page }, testInfo) => {
  await page.goto("/");
  await page.getByRole("button", { name: "切換情境", exact: true }).click();
  const chooser = page.getByRole("dialog");
  await chooser.getByRole("radio", { name: /^隨興旅遊/ }).check();
  await chooser.getByRole("button", { name: "載入情境並重置" }).click();
  await expect(chooser).toHaveCount(0);
  await expect(page.locator(".insight-panel")).toContainText("等待今天的想法");
  await navigation(page).getByRole("link", { name: /Autopilot/ }).click();
  await expect(page.locator(".autopilot-banner")).toContainText("等待活動資訊");
  await expect(page.locator(".monitoring-panel")).toContainText("先從今天的想法開始");
  await expect(page.locator(".gap-result")).toHaveCount(0);
  await page.getByRole("link", { name: "決定今天想怎麼玩" }).click();
  await page.getByLabel("想玩多久？").selectOption("half-day");
  await page.getByRole("radio", { name: /^街區散步/ }).check();
  await expect(page.locator(".day-estimate-range")).toContainText("¥780–1,980");
  await page.screenshot({ path: `.artifacts/spontaneous-preview-${testInfo.project.name}.png`, fullPage: true });
  await applyIdea(page);
  expect((await state(page)).task.gapJpy).toBe(0);
  await navigation(page).getByRole("link", { name: /Autopilot/ }).click();
  await expect(page.locator(".monitoring-panel")).toContainText("暫時不需要換匯");
  await expect(page.locator(".quote-card:visible")).toHaveCount(0);
  await expect(page.locator(".autopilot-banner")).toContainText("未決定日期尚未估算");
  await noOverflow(page);
});

test("budget is optional and only returns after explicit input; planned mode restores original needs", async ({ page }) => {
  await page.goto("/");
  await chooseOpenDay(page);
  await applyIdea(page);
  const before = await state(page);
  await page.getByRole("button", { name: "修改今天的想法", exact: true }).click();
  await page.getByRole("radio", { name: "設定旅遊總預算", exact: true }).check();
  const input = page.getByLabel("旅遊總預算（台幣整數）");
  await input.fill("100");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "套用今天的想法", exact: true })).toBeDisabled();
  await input.fill("30000");
  await page.getByRole("button", { name: "套用今天的想法", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認更新需求" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".budget-panel")).toBeVisible();
  await expect(page.locator(".budget-panel .hero-number")).toContainText("20,000");
  expect((await state(page)).wallet).toEqual(before.wallet);
  await page.getByRole("radio", { name: /^已有安排/ }).check();
  await page.getByRole("button", { name: "確認沿用安排", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認更新需求" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const restored = await state(page);
  expect(restored.trip.planningMode).toBe("planned");
  expect(restored.trip.cashNeeds).toHaveLength(3);
  expect(restored.trip.budgetTwdMinor).toBe(3000000);
  expect(restored.wallet).toEqual(before.wallet);
  await expect(page.getByRole("heading", { name: "旅途正好，資金就緒。", exact: true })).toBeVisible();
});
