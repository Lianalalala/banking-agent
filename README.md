# TravelFlow AI

Travel Financial Autopilot — 2026 臺大 × 華南金融科技黑客松 Phase 1 MVP。

根據旅程與錢包主動準備資金方案，由旅人明確授權後執行模擬換匯。所有資料、匯率與交易均為模擬；MockAIProvider 使用程式規則，未呼叫真實 AI 模型、AWS 或銀行 API。

## 本機啟動

建議使用 Node.js 24（核心測試使用 Node 原生 TypeScript 支援）與 npm。依 package-lock.json 安裝：

```powershell
npm ci
npm run dev
```

開啟 http://localhost:3000。若 3000 已由其他工作使用：

```powershell
npm run dev -- --port 3100
```

不需要 API Key 或 `.env`。字型使用本機系統字型，插畫為專案內 SVG，啟動與建置不需下載 Google Fonts 或圖片。

## 展示操作

1. Journey `/`：查看東京五天四夜 Day 3、預算、時間軸與主動現金缺口提醒。
2. Autopilot `/autopilot`：比較方案 A/B；選擇方案、點選授權、核對金額並勾選同意，再執行模擬換匯。或拒絕授權，確認所有餘額不變。
3. Wallet `/wallet`：查看同步更新的台幣、日圓、預備金、交易紀錄及可下載的模擬收據。
4. Money Lens `/money-lens`：手動輸入日圓標價，查看台幣換算、預算占比及現金是否足夠。僅試算，不記錄購買或扣款。
5. 桌面左下角或手機右上角「重置 Demo」：確認後恢復初始狀態，可再次體驗另一方案或拒絕流程。

## 資金與記帳規則

TWD 使用整數分、JPY 使用整數日圓；匯率使用 TWD/JPY × 1,000 的整數。換算以整數運算，四捨五入至台幣分。金融計算均由程式執行。

| 項目 | 初始值 | 方案 A 後 | 方案 B 後 |
| --- | ---: | ---: | ---: |
| 旅遊總預算 | NT$30,000 | NT$30,000 | NT$30,000 |
| 已支出 | NT$10,000 | NT$10,030 | NT$10,000 |
| 剩餘預算（含預備金） | NT$20,000 | NT$19,970 | NT$20,000 |
| 緊急預備金 | NT$5,000 | NT$5,000 | NT$5,000 |
| 台幣資金餘額 | NT$19,560 | NT$17,330 | NT$17,310 |
| 日圓錢包 | ¥2,000 | ¥12,000 | ¥12,000 |
| 換匯本金 | — | NT$2,200 | NT$2,250 |
| 手續費（計入支出） | — | NT$30 | NT$0 |
| 台幣總扣款 | — | NT$2,230 | NT$2,250 |

初始台幣 NT$19,560，加上既有日圓 ¥2,000 以展示匯率 0.220 計價的 NT$440，對應 NT$20,000 剩餘預算。這是本 Demo 的資金配置假設。

剩餘預算是消費上限；錢包是各幣別資產，兩者分開管理。換匯本金只改變資產幣別，後續消費才能再列為消費。方案 B 的匯差反映於資產取得成本，本版不另列為旅遊支出。緊急預備金包含於台幣餘額與剩餘預算，會從可動用台幣及可消費預算排除。

## 模組

```text
src/domain/             共用型別、整數金融計算與格式化
src/mocks/              初始旅程、錢包與既有支出
src/server/ai/          AIProvider 介面、MockAIProvider
src/server/agent/       任務狀態機
src/server/banking/     MockBankingService、驗證、模擬入帳
src/server/session.ts   Session 儲存與隔離
src/app/api/demo/       GET 狀態、POST authorize/reject/reset
src/components/         共用 Session Provider、導覽、確認對話框
src/features/           Journey、Budget、Wallet、Money Lens、Autopilot
tests/                  核心金融與服務測試、瀏覽器測試
scripts/verify-demo.mjs  HTTP 整合測試
```

任務流程：`detecting → comparing → awaiting_authorization → authorized → executing → completed`；等待授權時亦可轉為 `rejected`。任務成立即自動偵測並準備方案；不需使用者先輸入聊天訊息。

## 驗證與授權

- API 每次在伺服器重新核對方案 ID、JPY 金額、幣別、版本、任務 ID、授權同意、報價有效期與資金餘額，並從可信規則重算成本。
- 任務 ID 同時是固定 idempotency key。相同完成授權重送會回傳原收據；改用其他方案重送會拒絕。拒絕後不能再授權同一任務。
- Session 以不可預測 UUID 的 HttpOnly、SameSite=Strict Cookie 識別；HTTPS 下設定 Secure。POST 另外核對同源 Origin。
- GET 與 POST 回應均使用 `Cache-Control: private, no-store` 及 `Vary: Cookie`，不把 Session 資料放進 Next/React 共用快取或靜態頁面。
- 重置會更換 run/task ID，使先前的授權失效。

## 測試

```powershell
npm test
npm run lint
npm run typecheck
npm run build
```

HTTP 整合測試需先啟動 dev 或 production server，預設 http://localhost:3100：

```powershell
npm run dev -- --port 3100
# 另一個終端機
npm run test:integration
# 自訂網址
$env:DEMO_BASE_URL = 'http://localhost:3000'
npm run test:integration
```

瀏覽器測試涵蓋桌面 1440px 與手機 390px；安裝 Chromium 至專案內快取後，使用同一台伺服器執行：

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.cache/ms-playwright'
npx playwright install chromium --only-shell
$env:DEMO_BASE_URL = 'http://localhost:3000'
npm run test:e2e
```

測試截圖位於 `.artifacts/`，失敗追蹤位於 `test-results/`，均已排除 Git。無須啟動或停止其他團隊成員的服務；若本專案已有 dev server，沿用該網址即可。

## 已知限制與後續

- Session 儲存於單一 Node.js 程序記憶體，閒置 8 小時失效，最多 250 個；伺服器重啟、不同 worker 或容量淘汰會使狀態消失。適用本機展示，不適用多實例正式部署。並行交易的原子性建立於單程序同步入帳；正式服務需持久儲存與資料庫交易。
- 沒有完整登入或真實身分驗證。同一瀏覽器 Cookie 共用一個 Session；不同瀏覽器、無痕視窗分開。這不是正式金融交易授權機制。
- 模擬旅程固定在 Day 3，沒有背景排程、旅程編輯、實際消費入帳或完整動態行程規劃。預算會隨本次換匯手續費更新。
- 報價準備後 30 分鐘到期；到期需重置 Demo。
- AWS Bedrock、串流模型工具呼叫、相機 Vision、真實支付及支付方式比較尚未串接。現階段 Provider 為同步規則實作，串接 Bedrock 時需加入非同步模型協調；銀行執行與金融計算仍須維持伺服器端驗證。
- Next.js 16.5 啟用 Cache Components，使用本機 `node_modules/next/dist/docs/` 的版本文件；Route Handler 不加入 `runtime`/`dynamic` 等不相容的 segment config。

請勿提交 AWS 金鑰、`.env`、憑證、瀏覽器測試快取或真實銀行資料。未經團隊確認不 Commit／Push。
