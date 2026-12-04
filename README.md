# TravelFlow AI

Event-driven Travel Banking Agent — 2026 臺大 × 華南金融科技黑客松 MVP。

**Your journey begins with a transaction. 從第一筆旅遊交易開始，銀行就已經準備好陪你出發。**

產品從交易情境辨識需求，準備外匯、支付與保障確認任務；不依賴高額卡片回饋，也不以聊天或排行程作為首頁。

根據旅程與錢包主動準備資金方案，由旅人明確授權後執行模擬換匯。所有資料、匯率與交易均為模擬；MockAIProvider 使用程式規則，未呼叫真實 AI 模型、AWS 或銀行 API。

## Phase 2：從交易開始的完整展示

首頁保留 Journey 工具，新增銀行事件、旅遊意圖卡、Travel Mission 與 Financial Passport。SDK 已安裝，但目前 **沒有 Bedrock 模型呼叫**；意圖辨識及任務規劃使用明確標示的 MockAIProvider。

1. 點「模擬收到機票交易」：Japan Airlines / Airline / NT$12,800 / TWD / completed。只收到已完成交易通知，沒有再次扣款，也不推定目的地、日期或人數。
2. 選「不是我的旅程。」：停止建立 Mission，不允許這筆事件執行換匯或支付；可重置再展示。
3. 選「是，我正在準備旅行。」：修改 Mock 預填的目的地、日期、旅客暱稱及選填預算，確認後建立 Mission。每個 Session 同時一個 Mission。
4. Passport 顯示 Budget、Exchange、Protection、Security。點「確認配置」查看資金並確認，Budget 才完成；單純勾選畫面不會取得任何印章。
5. 日本旅程依每人每天 ¥2,400 估算現金需求，預設五天一人共 ¥12,000，減掉實體現金 ¥2,000，需準備外幣 ¥10,000。這是固定 Mock 模型，未包含其他費用；其他國家明確顯示待估算。
6. 前往 Autopilot 比較方案 A（0.220＋NT$30，合計 NT$2,230）與 B（0.225＋NT$0，合計 NT$2,250），明確授權後才模擬入帳。
7. 新 Mission 的換匯進入 **日圓外幣帳戶**：台幣 NT$17,330、外幣帳戶 ¥10,000、實體現金仍 ¥2,000、預備金 NT$5,000；Passport Exchange 同步完成。未宣稱支援外幣帳戶直接刷卡。
8. 如需現金，另行確認「模擬領鈔」；將帳戶日圓轉到現金，展示費用 NT$0，不新增消費支出。帳戶、現金及轉移紀錄保持分開。
9. 可儲存目標匯率、點「模擬下一筆匯率」展示到價提醒。固定序列 0.220 → 0.218 → 0.222 → 0.219，會使舊報價失效，仍需新授權；無即時行情、背景通知或自動換匯。
10. Protection 整理每位旅客資料來源、信用卡保障條件、海外醫療及行李延誤待確認清單；紀錄完整才完成健檢任務，不代表已投保或保障有效。Security 需核對具體限額、版本及同意才套用模擬海外交易設定；Money Lens 的卡片支付會驗證是否啟用及限額。掛失入口僅說明，未連接銀行服務。
11. 「重置 Demo」清除事件、Mission、設定、印章、提醒及本次交易，回到舊東京 Day 3 初始情境；其他 Session 不受影響。

**支出歸屬：** 新 Mission 的 NT$30,000 總預算包含已完成機票 NT$12,800，僅歸入一次；期初帳戶是假設已支付機票後的 Mock 餘額，不再次扣款。舊 Day 3 的 NT$10,000 歷史仍保留於 Wallet，標記為本 Mission 以外歷史。方案 A 執行後，本 Mission 支出 NT$12,830、剩餘預算 NT$17,170；換匯本金不列為消費。預算是消費上限，與資產餘額分開。

**任務完成度：** 每項完成計 25 分，印章由伺服器資料及資金狀態推導，支援 reduced motion。Preparation Score 僅是清單完成度，不是旅遊安全評估或信用評分。

本輪主要增量檔案：

| 檔案 | 用途 |
| --- | --- |
| `src/domain/mission-types.ts`、`src/domain/mission.ts` | 事件、Mission、Passport、保障清單與型別 |
| `src/server/banking/mission-service.ts`、`src/server/banking/errors.ts` | 事件命令、版本、具體授權與去重驗證 |
| `src/features/mission/mission-dashboard.tsx`、`financial-passport.tsx`、`fx-preparation.tsx`、`preparation-cards.tsx`、`commands.ts` | 首頁卡片、印章、提醒、保障及安全設定 |
| `src/domain/types.ts`、`finance.ts`、`payments.ts`、`day-planning.ts` | 相容擴充帳戶／現金、資金缺口與支付限制 |
| `src/server/ai/provider.ts`、`src/server/banking/mock-banking-service.ts`、`src/server/session.ts`、`src/mocks/data.ts` | Mock 意圖辨識、換匯入帳、Session schema 與初始帳戶 |
| `src/features/journey/journey-view.tsx`、`day-planner.tsx`、`src/features/agent/autopilot-view.tsx`、`src/features/demo/demo-director.tsx` | 導入 Mission、重用既有旅程與 Agent 操作 |
| `src/features/wallet/wallet-view.tsx`、`receipt.tsx`、`src/features/money-lens/payment-comparison.tsx`、`money-lens-view.tsx` | 帳戶／現金、歷史歸屬、收據與安全設定提示 |
| `src/features/budget/budget-chart.tsx`、`daily-budget.tsx` | Mission 支出顯示、未知目的地提示 |
| `src/components/ui.tsx`、`dashboard-shell.tsx`、`src/app/globals.css`、`layout.tsx` | 語意層級、重置文案、響應式護照與產品定位 |
| `tests/mission.test.ts`、`tests/e2e/mission.spec.ts`、`scripts/verify-demo.mjs`、`README.md` | 核心、瀏覽器、HTTP 驗證及展示說明 |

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
4. Money Lens `/money-lens`：手動輸入日圓標價，查看台幣換算、預算影響與現金／模擬信用卡比較。選擇額外或原定消費，確認後才模擬入帳。
5. 桌面左下角或手機右上角「重置 Demo」：確認後恢復初始狀態，可再次體驗另一方案或拒絕流程。

## 今天再決定：隨興旅遊模式

Journey 上的「今天想怎麼玩？」提供「已有安排」與「今天再決定」。第一版採活動選項，未提供自由文字理解或即時旅遊資訊。

1. 選「今天再決定」，填起點（新宿／淺草／東京車站）、半天或一整天，以及街區散步、市場美食或近郊活動。
2. 即時試算接下來的交通、餐飲、活動費用區間，以及日圓現金需求區間；尚未套用時不改動伺服器資料。
3. 可選「先不設預算」；也可明確填入旅遊總預算，金額需涵蓋已入帳支出與預備金。
4. 點「套用今天的想法」並確認，替換尚未完成的行程預測。Agent 依現金估算上緣準備方案，換匯仍需另外授權。
5. 「修改今天的想法」更新的是**接下來**的預測，已入帳消費與錢包都保留。切回「已有安排」會恢復先前保存的原定需求，不撤銷交易。

亦可從「切換情境」選「隨興旅遊・不設預算」。未選活動時顯示「等待活動資訊／待估算」，不把未排行程視為零費用或宣稱現金足夠。其他未決定日期一律標示「費用未估算」。

**未設定預算是獨立狀態：** `trip.budgetTwdMinor = null`，不沿用 NT$30,000，也不使用資產餘額假裝總預算。各頁改顯示可用資金與活動費用範圍，不提供剩餘預算、預算占比或每日消費上限。可用資金為可動用台幣加日圓展示估值，排除預備金；伺服器仍依實際幣別餘額及資金驗證，禁止動用預備金。

| 隨興展示 | Mock 結果 |
| --- | --- |
| 新宿、一整天、近郊走走 | 費用 ¥3,800–7,000；現金需求 ¥1,600–4,000 |
| 原日圓錢包 ¥2,000 | 按上緣需補 ¥2,000；方案 B 總成本 NT$450，方案 A NT$470 |
| 授權方案 B 後 | 台幣 NT$19,110、日圓 ¥4,000；總預算仍未設定，已支出仍為 NT$10,000 |
| 再記錄原定現金消費 ¥1,000 | 日圓及待支應現金需求均為 ¥3,000；已支出 NT$10,220，不重複補款 |

估算為**每人、接下來活動**的固定測試區間，不含住宿、機票與未決定日期，不代表實際路線、票價或商家價格。所有數字由程式運算，未串接旅遊資料 API 或模型。日圓估值採 0.220，與方案 B 取得成本的差異反映於資產估值，不另列旅遊消費。

## 事件驅動展示

頁面上方「切換情境」提供五個可重現的故事。切換前會確認並重置目前 Session，其他旅人的資料不受影響。額外購物與行程情境使用**已完成方案 A 的既有模擬交易測試資料**，介面與收據會明確標示為情境預載。

| 情境 | 操作 | 預期結果 |
| --- | --- | --- |
| 正常旅程 | 到 Autopilot 授權方案 A | 日圓 ¥12,000；剩餘預算 NT$19,970 |
| 額外購物 | Money Lens 輸入 ¥4,800，選「額外消費」與「日圓現金」，確認入帳 | 日圓降至 ¥7,200；剩餘預算 NT$18,914；新缺口 ¥4,800，推薦方案 B |
| 臨時增加行程 | 點選「加入 Day 4 行程」並確認 | 增加 ¥4,000 待支應需求；餘額與已支出不變；新方案等待授權 |
| 拒絕授權 | 查看預載的拒絕任務與錢包 | 保留初始台幣 NT$19,560、日圓 ¥2,000、已支出 NT$10,000 |
| 隨興旅遊・不設預算 | 選今天活動、確認需求，再到 Autopilot 授權 | 依活動的現金估算上緣準備方案，不強迫設定預算 |

推薦方案依金額重新比較：¥10,000 時 A 較便宜；額外購物後需補 ¥4,800，A 總成本 NT$1,086，B 為 NT$1,080，因此推薦 B。新任務需要新的明確授權，不延用上一次同意。

**原定消費與額外消費分開記錄。** 例如已備妥 ¥12,000 後，支付 Day 3 原定消費 ¥1,200，日圓錢包與待支應行程需求同時降至 ¥10,800，現金缺口仍為零；不會為同一筆需求重複換匯。超過單一行程未支應金額時，需改列額外消費或修正價格。

Journey 的「每日額外消費額」採保守試算：`max(0, 剩餘預算 − 預備金 − 待支應行程的台幣估值) ÷ 剩餘天數（含今天）`，向下取至台幣分。初始為 NT$4,120，方案 A 後為 NT$4,110；再額外現金購物 ¥4,800 後為 NT$3,758。這是額外消費的分配參考，不包含已預留的行程消費，也不代表銀行餘額。

## 模擬支付比較

- 純展示條件：現金帳面／卡片結算匯率 0.220 TWD/JPY；卡片手續費 1.5%，預估回饋 1%。與任何真實銀行、信用卡或即時報價無關。
- 比較器先排除餘額、預算與原定行程歸屬不符合的方式，優先保留後續所需現金，再比較預估回饋後成本。使用者可以自行選擇另一個可支付方式。
- 模擬卡片採台幣即時結算，**本金加費用全額計入支出**；預估回饋只顯示，不入帳、不增加預算，也沒有建立真實信用卡負債。
- ¥4,800 卡片消費的本金為 NT$1,056，手續費 NT$15.84，實際模擬扣款及支出為 NT$1,071.84；預估回饋 NT$10.56 不從支出扣除。
- 日圓現金消費採固定展示帳面匯率 0.220 列入旅遊支出；本版未實作加權平均成本或外匯損益會計。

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
src/domain/             共用型別、整數金融計算、支付比較、每日額度與格式化
src/mocks/              初始旅程、錢包、既有支出與展示情境
src/server/ai/          AIProvider 介面、MockAIProvider
src/server/agent/       任務狀態機
src/server/banking/     MockBankingService、驗證、模擬入帳
src/server/session.ts   Session 儲存與隔離
src/app/api/demo/       GET 狀態、POST authorize/reject/reset
src/components/         共用 Session Provider、導覽、確認對話框
src/features/           Journey、Budget、Wallet、Money Lens、Autopilot、Demo 情境控制
tests/                  核心金融與服務測試、瀏覽器測試
scripts/verify-demo.mjs  HTTP 整合測試
```

任務流程：`detecting → comparing → awaiting_authorization → authorized → executing → completed`；等待授權時亦可轉為 `rejected`。不需換匯時進入 `monitoring`。消費或行程改變後，尚未執行的方案會標為 `superseded`，保留舊任務並重新分析。任務由事件觸發，不需使用者先輸入聊天訊息。

## 驗證與授權

- API 每次在伺服器重新核對方案 ID、JPY 金額、幣別、版本、任務 ID、授權同意、報價有效期與資金餘額，並從可信規則重算成本。
- 任務 ID 同時是固定 idempotency key。相同完成授權重送會回傳原收據；改用其他方案重送會拒絕。拒絕後不能再授權同一任務。
- Session 以不可預測 UUID 的 HttpOnly、SameSite=Strict Cookie 識別；HTTPS 下設定 Secure。POST 另外核對同源 Origin。
- GET 與 POST 回應均使用 `Cache-Control: private, no-store` 及 `Vary: Cookie`，不把 Session 資料放進 Next/React 共用快取或靜態頁面。
- 重置會更換 run/task ID，使先前的授權失效。
- 消費與行程事件使用固定 UUID 操作識別碼，核對 run ID、樂觀鎖版本、同意與有效參數；相同請求重送不重複入帳，相同識別碼搭配不同內容會拒絕。兩筆不同事件搶用同一版本時只允許一筆成功。
- 本次 Session 最多接受 100 個消費／行程事件，到達上限可重置展示；所有事件、任務紀錄與交易均隨 Session 隔離。

## 測試

```powershell
npm test
npm run lint
npm run typecheck
npm run build
```

本輪驗證包含 64 項核心金融／服務測試與桌面、手機合計 28 項瀏覽器測試，涵蓋交易意圖、Mission、Passport、帳戶／現金分流、到價提醒、保障健檢、授權安全設定、原定／隨興模式、有／無預算、多人活動估算、消費入帳、舊授權失效、事件重送與 Session 隔離。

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
- 舊情境預設東京 Day 3；交易事件可建立 1–30 天、1–8 位旅客的新 Mission（預填日期為 Mock，可修改）。沒有背景排程或完整行程編輯；支援活動選項的隨興規劃、一個固定的新增行程事件，以及手動確認的現金／卡片消費入帳。所有重新分析在事件發生時執行，沒有背景持續呼叫模型。
- 報價準備後 30 分鐘到期；到期需重置 Demo。
- AWS Bedrock、串流模型工具呼叫、相機 Vision、真實支付與真實銀行優惠尚未串接。現階段 Provider 為同步規則實作，串接 Bedrock 時需加入非同步模型協調；銀行執行與金融計算仍須維持伺服器端驗證。
- Next.js 16.5 啟用 Cache Components，使用本機 `node_modules/next/dist/docs/` 的版本文件；Route Handler 不加入 `runtime`/`dynamic` 等不相容的 segment config。

請勿提交 AWS 金鑰、`.env`、憑證、瀏覽器測試快取或真實銀行資料。未經團隊確認不 Commit／Push。
