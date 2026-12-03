import { expect, test, type Page } from "@playwright/test";

function navigation(page: Page) {
  return page.getByRole("navigation", { name: (page.viewportSize()?.width ?? 1440) <= 760 ? "行動版主要導覽" : "主要導覽", exact: true });
}

async function noHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("four pages, manual price preview and responsive layout", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "旅途正好，資金就緒。" })).toBeVisible();
  await expect(page.locator(".hero-number:visible")).toContainText("20,000");
  await expect(page.locator(".mindful-note")).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `.artifacts/journey-${testInfo.project.name}.png`, fullPage: true });

  await navigation(page).getByRole("link", { name: /Wallet/ }).click();
  await expect(page.getByRole("heading", { name: "你的旅遊錢包。" })).toBeVisible();
  await expect(page.locator(".wallet-number").first()).toContainText("19,560");
  await noHorizontalOverflow(page);

  await navigation(page).getByRole("link", { name: /Money Lens/ }).click();
  const price = page.getByLabel("輸入商品的日圓標價");
  await expect(price).toBeVisible();
  await price.fill("4800");
  await expect(page.locator(".conversion-panel .hero-number")).toContainText("1,056");
  await expect(page.locator(".impact-number")).toContainText("7.0%");
  await expect(page.locator(".lens-advice")).toContainText("日圓現金不足");
  await price.fill("-3");
  await expect(price).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator(".conversion-panel .hero-number")).toContainText("—");
  await price.fill("100000");
  await expect(page.locator(".lens-advice")).toContainText("超出可消費預算");
  await noHorizontalOverflow(page);

  await navigation(page).getByRole("link", { name: /Autopilot/ }).click();
  await expect(page.getByText("MockAIProvider · 模擬模式", { exact: true })).toBeVisible();
  await expect(page.locator(".quote-total").first()).toContainText("2,230");
  await expect(page.locator(".quote-total").nth(1)).toContainText("2,250");
  await noHorizontalOverflow(page);
  await page.screenshot({ path: `.artifacts/autopilot-${testInfo.project.name}.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("reject, reset, explicitly authorize, receipt, synchronized wallet and reload", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/autopilot");
  await expect(page.getByRole("button", { name: "拒絕授權", exact: true })).toBeEnabled();
  const before = (await (await page.request.get("/api/demo")).json()).state;
  await page.getByRole("button", { name: "拒絕授權", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "確認拒絕授權" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".autopilot-banner")).toContainText("已尊重你的決定");
  const refused = (await (await page.request.get("/api/demo")).json()).state;
  expect(refused.wallet).toEqual(before.wallet);
  expect(refused.trip).toEqual(before.trip);
  const resetButton = (page.viewportSize()?.width ?? 1440) <= 760 ? page.getByRole("button", { name: "重置 Demo", exact: true }) : page.locator(".sidebar-reset");
  await resetButton.click();
  await page.getByRole("dialog").getByRole("button", { name: "確認重置 Demo" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "授權模擬換匯 · 方案 A" })).toBeEnabled();
  await page.getByRole("button", { name: "授權模擬換匯 · 方案 A" }).click();
  const dialog = page.getByRole("dialog");
  const execute = dialog.getByRole("button", { name: "確認授權並執行" });
  await expect(execute).toBeDisabled();
  await expect(dialog).toContainText("2,230");
  await dialog.getByRole("checkbox").check();
  await execute.click();
  await expect(page.getByRole("heading", { name: "模擬換匯成功", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".receipt-amount")).toContainText("10,000");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "下載模擬收據" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/^SIM-.*\.txt$/);
  await download.saveAs(testInfo.outputPath("receipt.txt"));
  await page.screenshot({ path: `.artifacts/receipt-${testInfo.project.name}.png`, fullPage: true });

  await navigation(page).getByRole("link", { name: /Wallet/ }).click();
  await expect(page.locator(".wallet-number").first()).toContainText("17,330");
  await expect(page.locator(".wallet-number").nth(1)).toContainText("12,000");
  await expect(page.locator(".transaction-row")).toHaveCount(5);
  await navigation(page).getByRole("link", { name: /Journey/ }).click();
  await expect(page.locator(".hero-number:visible")).toContainText("19,970");
  await page.reload();
  await expect(page.locator(".hero-number:visible")).toContainText("19,970");
  await expect(page.locator(".insight-panel")).toContainText("已完成");
  expect(errors).toEqual([]);
});

test("alternate quote B keeps the consumption budget unchanged", async ({ page }) => {
  await page.goto("/autopilot");
  await page.getByRole("radio", { name: /方案 B/ }).check();
  await page.getByRole("button", { name: "授權模擬換匯 · 方案 B" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("2,250");
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "確認授權並執行" }).click();
  await expect(page.getByRole("heading", { name: "模擬換匯成功", exact: true })).toBeVisible();
  await navigation(page).getByRole("link", { name: /Journey/ }).click();
  await expect(page.locator(".hero-number:visible")).toContainText("20,000");
  await navigation(page).getByRole("link", { name: /Autopilot/ }).click();
  await expect(page.locator(".quote-card.selected")).toContainText("方案 B");
});
