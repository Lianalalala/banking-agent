"use client";

import { Activity, MapPlus, ShoppingBag } from "lucide-react";
import type { TravelEvent } from "@/domain/types";
import { localTime, yen } from "@/domain/format";

export function TravelEvents({ events }: { events: TravelEvent[] }) {
  return <section className="panel travel-events"><div className="panel-top"><span className="section-label"><Activity size={17} />旅程事件與主動回應</span><span className="activity-count">{events.length}</span></div>
    {!events.length ? <p className="event-empty">選擇今天的想法、記錄消費或加入模擬行程，Flow 就會重新評估資金與現金需求。</p> :
      <ol>{[...events].reverse().map(event => <li key={event.id}><span className="transaction-icon">{event.kind === "purchase" ? <ShoppingBag size={18} /> : <MapPlus size={18} />}</span>
        <div><strong>{event.title}</strong><p>{event.detail}</p><span>現金缺口 ¥{yen(event.gapBeforeJpy)} → ¥{yen(event.gapAfterJpy)}</span><time dateTime={event.at}>{localTime(event.at)} · 台北</time></div>
      </li>)}</ol>}
  </section>;
}
