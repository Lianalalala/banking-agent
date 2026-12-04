import { BedrockRuntimeClient, ConverseCommand, type ToolConfiguration } from "@aws-sdk/client-bedrock-runtime";
import { DESTINATIONS, type Country } from "../domain/destinations.ts";
import { ruleDraft, sanitizeDraft, type TripDraft } from "../domain/trip-draft.ts";

// Reads AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN from the environment (.env.local), never from the client.
const REGION = process.env.AWS_REGION ?? "us-west-2";
const MODEL_ID = process.env.BEDROCK_MODEL_ID ?? "";
// A base model ID that only runs through a cross-region inference profile is retried once with the region-group prefix.
let modelId = MODEL_ID;
const PROFILE_PREFIX = REGION.split("-")[0] + ".";
const TIMEOUT_MS = Number(process.env.BEDROCK_TIMEOUT_MS ?? 15_000);
let client: BedrockRuntimeClient | null = null;

export type DraftResult = { draft: TripDraft; source: "model"; model: string } | { draft: TripDraft; source: "rules"; reason: string };

export const modelConfigured = () => !!MODEL_ID;
export const currentModel = () => modelId;
export const agentStatus = () => MODEL_ID ? { connected: true as const, model: modelId, region: REGION } : { connected: false as const };

const TOOL = "fill_trip_form";
const toolConfig = (forced: boolean): ToolConfiguration => ({
  tools: [{ toolSpec: { name: TOOL, description: "把旅客的描述填進建立旅行計畫的表單。只填旅客有說或明確暗示的欄位，其餘省略。",
    inputSchema: { json: { type: "object", required: ["summary"], properties: {
      country: { type: "string", enum: Object.keys(DESTINATIONS), description: "目的地國家代碼" },
      city: { type: "string", description: "城市或地區，用繁體中文，例如 京都、峇里島" },
      departureDate: { type: "string", description: "出發日 YYYY-MM-DD" },
      returnDate: { type: "string", description: "返程日 YYYY-MM-DD，旅程第一天到最後一天，最多 30 天" },
      travelers: { type: "array", items: { type: "string" }, description: "同行者稱呼，第一位固定是「我」，例如 [\"我\",\"爸爸\",\"媽媽\"]，最多 8 位" },
      budgetTwd: { type: "number", description: "整趟旅行總預算，新台幣整數元，含機票" },
      dailyCash: { type: "number", description: "每人每日打算帶的當地現金，以該國準備的幣別整數計" },
      summary: { type: "string", description: "用一句繁體中文（40 字內）複述你理解到的旅行需求，包含節奏或偏好" },
    } } } } }],
  ...(forced ? { toolChoice: { tool: { name: TOOL } } } : {}),
});

function systemPrompt(today: string) {
  const places = (Object.keys(DESTINATIONS) as Country[]).map(code => `${code}=${DESTINATIONS[code].name}`).join("、");
  return [
    "你是華南銀行 TravelFlow AI 的旅行規劃助理。旅客剛刷了一張機票，正在建立旅行計畫。",
    `今天是 ${today}（台灣時間）。只支援這些國家：${places}。`,
    `請呼叫 ${TOOL} 工具，把旅客的描述轉成表單欄位：`,
    "- 只填旅客說過或明確暗示的資訊，不要自己編造日期、預算或同行者。",
    "- 相對日期（下個月、聖誕節、下週五）依今天換算成實際日期；只說天數沒說日期時，出發日留空。",
    "- 「5 天」代表返程日 = 出發日 + 4 天；「4 天 3 夜」也一樣。",
    "- 「8 萬」= 80000 新台幣。預算若是每人金額，乘以人數換成總額。",
    "- 同行者第一位一律是「我」；「三個同學」寫成 同學 1、同學 2、同學 3。",
    "- 目的地不在支援清單內就不要填 country，並在 summary 說明目前不支援。",
  ].join("\n");
}

// One Converse call that asks the model to answer through a single tool; returns the tool input (or JSON found in text).
export async function callTool(system: string, text: string, config: ToolConfiguration, tool: string, maxTokens = 600) {
  client ??= new BedrockRuntimeClient({ region: REGION });
  const response = await client.send(new ConverseCommand({
    modelId,
    system: [{ text: system }],
    messages: [{ role: "user", content: [{ text }] }],
    toolConfig: config,
    inferenceConfig: { maxTokens }, // newer models reject temperature
  }), { abortSignal: AbortSignal.timeout(TIMEOUT_MS) });
  const content = response.output?.message?.content ?? [];
  const use = content.find(block => block.toolUse?.name === tool)?.toolUse;
  if (use) return use.input;
  // Some models answer in text instead of calling the tool: take the first JSON object in the reply.
  const reply = content.map(block => block.text ?? "").join("");
  const json = reply.match(/\{[\s\S]*\}/);
  if (json) return JSON.parse(json[0]);
  throw new Error("模型沒有回傳結構化內容");
}

const callModel = (text: string, today: string, forced: boolean) => callTool(systemPrompt(today), text, toolConfig(forced), TOOL);

const ON_DEMAND = /inference profile|on-demand throughput/i;
const TOOL_CHOICE = /toolChoice|tool_choice/i;

// Forced tool choice first; a base model ID gets the profile prefix, and a model that refuses forced tool choice is asked again freely.
export async function invoke(call: (forced: boolean) => Promise<unknown>, forced = true, retried = false): Promise<unknown> {
  try { return await call(forced); }
  catch (error) {
    const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
    if (retried) throw error;
    if (ON_DEMAND.test(message) && !modelId.startsWith(PROFILE_PREFIX)) {
      modelId = PROFILE_PREFIX + modelId;
      console.warn(`[trip-agent] retrying with inference profile ${modelId}`);
      return invoke(call, forced, true);
    }
    if (forced && TOOL_CHOICE.test(message)) return invoke(call, false, true);
    throw error;
  }
}

// Logs the full error and returns a short reason the UI can show.
export function failure(error: unknown) {
  const reason = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error("[trip-agent] Bedrock call failed, falling back to rules:", reason);
  return /expired|ExpiredToken/i.test(reason) ? "AWS 臨時金鑰已過期" : /AccessDenied|not authorized|UnrecognizedClient|InvalidSignature/i.test(reason)
    ? "AWS 金鑰無效或沒有模型權限" : "模型暫時無法連線";
}

// The model fills the form when it is configured and reachable; otherwise the keyword rules do, so the demo never stalls.
export async function draftTrip(text: string, today: string): Promise<DraftResult> {
  if (!MODEL_ID) return { draft: ruleDraft(text, today), source: "rules", reason: "尚未設定 BEDROCK_MODEL_ID" };
  try {
    const draft = sanitizeDraft(await invoke(forced => callModel(text, today, forced)), today);
    return { draft, source: "model", model: modelId };
  } catch (error) {
    return { draft: ruleDraft(text, today), source: "rules", reason: failure(error) };
  }
}
