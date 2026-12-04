import { NextRequest, NextResponse } from "next/server";
import { getBoard } from "@/server/rates";
import { openSession } from "@/server/session";
import { adviseTrip } from "@/server/trip-advice";

const headers = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "僅接受來自本網站的請求。" }, { status: 403, headers });
  const cookie = request.cookies.get("travelflow_demo")?.value;
  if (!cookie) return NextResponse.json({ error: "請先建立旅行計畫。" }, { status: 400, headers });
  const { state } = openSession(cookie, await getBoard());
  if (!state.mission) return NextResponse.json({ error: "請先建立旅行計畫。" }, { status: 400, headers });
  let description = "";
  try { description = String((await request.json()).description ?? "").slice(0, 400); } catch { /* optional */ }
  return NextResponse.json(await adviseTrip(state, description), { headers });
}
