"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Aperture, ArrowLeftRight, Compass, House, LifeBuoy, LoaderCircle, Menu, PanelLeftClose, PanelLeftOpen, RotateCcw, Send, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { asOfLabel, rate } from "@/domain/format";
import { SOURCES } from "@/domain/sources";
import type { Market } from "@/domain/types";
import { CURRENCIES } from "@/domain/destinations";
import { DemoProvider, useDemo } from "./demo";
import { useAgentStatus } from "./trip-prompt";
import { setUnit, useUnit } from "./unit";

// Grouped by when the traveller needs each page: before leaving, then during the trip.
const navigation = [
  { href: "/home", label: "首頁", icon: House },
  { href: "/plan", label: "旅行計畫", icon: Compass, group: "出發前" },
  { href: "/autopilot", label: "換匯", icon: ArrowLeftRight },
  { href: "/money-lens", label: "消費評估", icon: Aperture, group: "旅途中" },
  { href: "/wallet", label: "錢包", icon: Wallet, group: "隨時" },
];

// On wide screens the sidebar can shrink to icons; the choice is a per-browser convenience kept in localStorage.
const SIDEBAR_KEY = "travelflow-sidebar";
const subscribeSidebar = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(SIDEBAR_KEY, notify);
  return () => { window.removeEventListener("storage", notify); window.removeEventListener(SIDEBAR_KEY, notify); };
};
const readSidebar = () => { try { return localStorage.getItem(SIDEBAR_KEY) === "collapsed"; } catch { return false; } };

const Brand = () => <Link href="/" className="brand" aria-label="TravelFlow AI · 回到封面" title="回到封面"><span className="brand-mark"><Send size={24} strokeWidth={2.2} /></span>
  <span>TravelFlow<span className="brand-ai">AI</span><small>EVENT-DRIVEN TRAVEL BANKING</small></span></Link>;

// Each page opens with one of the illustrations in public/art (original vector drawings, see scripts/art.py).
export function PageHeading({ eyebrow, title, art }: { eyebrow: string; title: string; art: "fuji" | "skyline" | "flight" }) {
  return <div className="page-heading"><div className="heading-copy"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>
    <div className="heading-art" style={{ backgroundImage: `url(/art/${art}.svg)` }} aria-hidden="true" /></div>;
}

export function NeedsMission() {
  return <div className="mission-declined" role="status"><ShieldCheck size={21} /><div><strong>尚未建立旅程。</strong>
    <p>先到<Link href="/home" className="text-link">首頁</Link>確認旅程，建立旅行計畫。</p></div></div>;
}

export const rateNote = (market: Market) => ({
  bot: `即時牌告 ${asOfLabel(market.asOf)}`,
  taifex: `${market.asOf} 參考匯率估算，非即時`,
  snapshot: `${market.asOf} 牌告快照，非即時`,
})[market.source];

function RateBar({ market }: { market: Market }) {
  const unit = useUnit();
  const source = market.source === "taifex" ? SOURCES.taifex : SOURCES.bot;
  return <div className={`rate-bar ${market.source === "bot" ? "" : "fallback"}`} role="status">
    <strong>{market.currency} {market.online ? rate(market.spotSellE5) : `現鈔 ${rate(market.cashSellE5)}`}</strong>{market.online && <span>現鈔 {rate(market.cashSellE5)}</span>}<span>{rateNote(market)}</span>
    <a className="text-link" href={source.url} target="_blank" rel="noreferrer">來源</a>
    <span className="unit-switch" role="group" aria-label="金額顯示幣別">{([["fx", CURRENCIES[market.currency].name], ["twd", "台幣"]] as const).map(([value, label]) =>
      <button key={value} type="button" aria-pressed={unit === value} onClick={() => setUnit(value)}>{label}</button>)}</span></div>;
}

function Shell({ children, logo }: { children: React.ReactNode; logo: string | null }) {
  const pathname = usePathname();
  const { state, busy, error, act } = useDemo();
  const [menuOpen, setMenuOpen] = useState(false); // the drawer on phones
  const collapsed = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const toggleSidebar = () => {
    try { localStorage.setItem(SIDEBAR_KEY, collapsed ? "open" : "collapsed"); } catch { /* storage unavailable: the sidebar simply stays as it is */ }
    window.dispatchEvent(new Event(SIDEBAR_KEY));
  };
  const reset = () => { if (window.confirm("清除本次旅程、換匯與交易紀錄，回到初始狀態？")) { setMenuOpen(false); void act({ action: "reset" }); } };
  return <div className={`app-shell ${collapsed ? "collapsed" : ""}`}>
    <a className="skip-link" href="#main-content">跳至主要內容</a>
    <header className="topbar"><button className="menu-button" onClick={() => setMenuOpen(true)} aria-label="開啟選單" aria-expanded={menuOpen}><Menu size={24} /></button>
      <Brand /><span className="demo-pill">DEMO</span></header>
    {menuOpen && <button className="scrim" aria-label="關閉選單" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- the team's own capture, size unknown */}
      {logo && <img className="bank-logo" src={logo} alt="華南銀行" />}
      <Brand />
      <button className="sidebar-toggle" onClick={toggleSidebar} aria-expanded={!collapsed} aria-label={collapsed ? "展開選單" : "收合選單"} title={collapsed ? "展開選單" : "收合選單"}>
        {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
      <nav aria-label="主要導覽">{navigation.map(({ href, label, icon: Icon, group }) => <div key={href}>
        {group && <p className="nav-caption">{group}</p>}
        <Link href={href} className={`nav-link ${pathname === href ? "active" : ""}`} aria-current={pathname === href ? "page" : undefined} title={label} onClick={() => setMenuOpen(false)}>
          <Icon size={22} strokeWidth={1.8} /><span>{label}</span>
          {href === "/autopilot" && state?.task?.status === "awaiting_authorization" && <span className="nav-count">1</span>}
        </Link></div>)}</nav>
      <div className="sidebar-bottom"><div className="agent-mode"><span className="mode-icon"><Sparkles size={20} /></span>
        <AgentMode /></div>
        <button className="sidebar-reset" onClick={reset} disabled={busy}><RotateCcw size={17} />重置 Demo</button>
        <div className="sidebar-note"><ShieldCheck size={14} /><span>所有資料與交易皆為模擬</span></div></div>
    </aside>
    <main id="main-content" className="main-content">
      {error && <div className="error-banner" role="alert"><LifeBuoy size={20} /><span>{error}</span></div>}
      {state && <RateBar market={state.market} />}
      {/* The page is always rendered (each page shows nothing until the session has loaded), so Next.js can check every route. */}
      {!state && <div className="loading-panel" role="status"><LoaderCircle className="spin" size={25} /><span>正在準備你的旅程…</span></div>}
      {children}
      <footer className="page-footer"><span><ShieldCheck size={14} />模擬資料・非真實金融交易</span></footer>
    </main>
  </div>;
}

// The cover page stands alone; every other page gets the menu and the shared state.
// Shows whether the trip agent is backed by a Bedrock model or by the keyword rules.
function AgentMode() {
  const agent = useAgentStatus();
  return agent?.connected ? <div><strong>AI Agent</strong><small>AWS Bedrock・{agent.region}</small></div>
    : <div><strong>Mock Agent</strong><small>規則模式・未連接 AI 模型</small></div>;
}

export function DashboardShell({ children, logo }: { children: React.ReactNode; logo: string | null }) {
  const pathname = usePathname();
  return pathname === "/" ? children : <DemoProvider><Shell logo={logo}>{children}</Shell></DemoProvider>;
}
