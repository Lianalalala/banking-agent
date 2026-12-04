import { NextRequest, NextResponse } from "next/server";
import { BankingError } from "@/server/banking";
import { getMarket } from "@/server/rates";
import { applyCommand, openSession, SESSION_MAX_AGE } from "@/server/session";

const COOKIE = "travelflow_demo";
const headers = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };

export async function GET(request: NextRequest) {
  const { id, state } = openSession(request.cookies.get(COOKIE)?.value, await getMarket());
  const response = NextResponse.json({ state }, { headers });
  response.cookies.set(COOKIE, id, { httpOnly: true, sameSite: "strict", path: "/", maxAge: SESSION_MAX_AGE,
    secure: request.nextUrl.protocol === "https:" });
  return response;
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("origin") !== request.nextUrl.origin) throw new BankingError("僅接受來自本網站的授權操作。", 403);
    const raw = await request.text();
    if (raw.length > 8_192) throw new BankingError("操作內容過大。", 413);
    const state = applyCommand(request.cookies.get(COOKIE)?.value, JSON.parse(raw), await getMarket());
    return NextResponse.json({ state }, { headers });
  } catch (error) {
    const status = error instanceof BankingError ? error.status : error instanceof SyntaxError ? 400 : 500;
    const message = error instanceof BankingError ? error.message : "暫時無法完成操作，請重試。";
    return NextResponse.json({ error: message }, { status, headers });
  }
}
