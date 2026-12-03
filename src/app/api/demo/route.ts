import { NextRequest, NextResponse } from "next/server";
import { BankingError } from "@/server/banking/mock-banking-service";
import { sessions } from "@/server/session";

const COOKIE = "travelflow_demo";
const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

export async function GET(request: NextRequest) {
  const { id, state } = sessions.open(request.cookies.get(COOKIE)?.value);
  const response = NextResponse.json({ state }, { headers });
  response.cookies.set(COOKIE, id, {
    httpOnly: true, sameSite: "strict", secure: request.nextUrl.protocol === "https:",
    path: "/", maxAge: 8 * 60 * 60,
  });
  return response;
}

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get("origin");
    if (!origin || origin !== request.nextUrl.origin) {
      throw new BankingError("僅接受來自本網站的授權操作。", 403);
    }
    if (!request.headers.get("content-type")?.startsWith("application/json")) {
      throw new BankingError("請使用 JSON 格式。", 415);
    }
    const id = request.cookies.get(COOKIE)?.value;
    if (!id) throw new BankingError("缺少展示 Session，請重新整理。", 401);
    const raw = await request.text();
    if (raw.length > 8_192) throw new BankingError("操作內容過大。", 413);
    let command: unknown;
    try { command = JSON.parse(raw); }
    catch { throw new BankingError("JSON 格式不正確。", 400); }
    const state = sessions.apply(id, command);
    return NextResponse.json({ state }, { headers });
  } catch (error) {
    const status = error instanceof BankingError ? error.status : 500;
    const message = error instanceof BankingError ? error.message : "暫時無法完成操作，請重試。";
    return NextResponse.json({ error: message }, { status, headers });
  }
}
