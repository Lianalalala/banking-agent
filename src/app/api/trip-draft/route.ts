import { NextRequest, NextResponse } from "next/server";
import { MAX_REQUEST_CHARS } from "@/domain/trip-draft";
import { agentStatus, draftTrip } from "@/server/trip-agent";

const headers = { "Cache-Control": "private, no-store, max-age=0" };
const taipeiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());

export async function GET() {
  return NextResponse.json(agentStatus(), { headers });
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "僅接受來自本網站的請求。" }, { status: 403, headers });
  let text = "";
  try { text = String((await request.json()).text ?? "").trim(); } catch { /* handled below */ }
  if (!text) return NextResponse.json({ error: "請先描述你想要的旅行。" }, { status: 400, headers });
  if (text.length > MAX_REQUEST_CHARS) return NextResponse.json({ error: `描述請在 ${MAX_REQUEST_CHARS} 字以內。` }, { status: 413, headers });
  return NextResponse.json(await draftTrip(text, taipeiToday()), { headers });
}
