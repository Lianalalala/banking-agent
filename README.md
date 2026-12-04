# TravelFlow AI

Event-driven Travel Banking Agent：2026 臺大 × 華南金融科技黑客松 MVP。

**Your journey begins with a transaction. 從第一筆旅遊交易開始，銀行就已經準備好陪你出發。**

所有資料、匯率與交易均為模擬。MockAIProvider 使用程式規則，未呼叫真實 AI 模型、AWS 或銀行 API。

## 展示流程

1. **Journey `/`**：點「模擬收到機票交易」（Japan Airlines NT$12,800，已完成，不會再扣款）。在同一張卡片確認旅程資訊並建立 Travel Mission，或選「不是我的旅程」停止。
2. **Financial Passport**：四項任務各 25 分，印章由伺服器紀錄與資金狀態推導。
   - Budget：在「預算與資金」卡片按「確認資金配置」。
   - Exchange：到 Autopilot 授權換匯。
   - Protection：勾選保障健檢項目後按「記錄健檢」。
   - Security：設定模擬信用卡單筆限額並授權啟用。
3. **Autopilot `/autopilot`**：比較方案 A（0.220＋NT$30）與 B（0.225＋NT$0），按鈕上直接顯示換入金額與台幣扣款，一次點擊即授權或拒絕。換匯入帳到日圓外幣帳戶，需要現金時再按「授權模擬領鈔」。
4. **Money Lens `/money-lens`**：輸入日圓標價，比較日圓現金與模擬信用卡，確認後入帳；Agent 會重新分析並準備新方案。卡片支付會核對 Security 的啟用狀態與限額。
5. **Wallet `/wallet`**：台幣、實體日圓、外幣帳戶、預備金、交易紀錄與可下載的模擬收據。
6. 左下角（手機右上角）「重置 Demo」回到初始狀態。

預設旅程（東京五天一人、預算 NT$30,000）的數字：

| 項目 | 建立 Mission 後 | 授權方案 A 後 |
| --- | ---: | ---: |
| 台幣資金 | NT$19,560 | NT$17,330 |
| 日圓外幣帳戶 | ¥0 | ¥10,000 |
| 實體日圓現金 | ¥2,000 | ¥2,000 |
| 本旅程已支出 | NT$12,800 | NT$12,830 |
| 緊急預備金 | NT$5,000 | NT$5,000 |

現金需求為每人每天 ¥2,400 的固定 Mock 估算；非日本目的地顯示待估算，不視為零。換匯本金是資產轉換，只有手續費計入支出。

## 本機啟動

需要 Node.js 22.6 以上（測試使用 Node 原生 TypeScript 支援），不需要 API Key 或 `.env`。

```powershell
npm ci
npm run dev
```

## 模組

```text
src/domain/types.ts     zod 指令 schema 與共用型別
src/domain/finance.ts   整數金額換算、報價、預算、支付比較
src/domain/mission.ts   Mock 意圖辨識、保障清單、Passport 推導
src/server/banking.ts   指令處理：驗證、授權、模擬入帳、重新分析
src/server/session.ts   Session 儲存（lru-cache，8 小時、最多 250 個）
src/app/api/demo/       GET 狀態、POST 指令
src/components/         SWR 狀態 Provider、導覽外框、收據
src/app/                Journey、Wallet、Money Lens、Autopilot 四個頁面
tests/core.test.ts      核心金融與授權測試
```

金額規則：TWD 以整數分、JPY 以整數日圓儲存；匯率為 TWD/JPY × 1,000 的整數，換算四捨五入至台幣分。

## 伺服器端檢查

- 每個指令先經 zod schema 驗證格式與範圍。
- 指令帶 `runId`、`version`、`idempotencyKey`：重置後舊指令失效；版本不符即拒絕；相同識別碼重送回傳原結果，內容不同則拒絕。
- 未建立 Mission 前不能執行任何金融操作。
- 換匯以伺服器準備的報價為準，並核對金額、30 分鐘有效期、目前缺口、可動用台幣與預算；緊急預備金不會被動用。
- 消費入帳與 Money Lens 預覽共用同一套規則（預算、餘額、行程歸屬、卡片限額）。
- 指令在狀態副本上執行，失敗不會留下部分變更。
- Session 以 HttpOnly、SameSite=Strict Cookie 識別，POST 核對同源 Origin，回應不快取。

## 測試

```powershell
npm test
npm run lint
npm run typecheck
npm run build
```

## 已知限制

- Session 存於單一 Node.js 程序記憶體，伺服器重啟即消失，僅適用本機展示。
- 沒有登入或真實身分驗證，不是正式金融交易授權機制。
- 未串接 AWS Bedrock、真實支付、即時匯率或銀行服務。

請勿提交 AWS 金鑰、`.env`、憑證或真實銀行資料。
