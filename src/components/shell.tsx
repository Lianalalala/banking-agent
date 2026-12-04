"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Aperture, Compass, LifeBuoy, LoaderCircle, Plane, RotateCcw, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { DemoProvider, useDemo } from "./demo";

const navigation = [
  { href: "/", label: "Journey", chinese: "我的旅程", icon: Compass },
  { href: "/wallet", label: "Wallet", chinese: "旅遊錢包", icon: Wallet },
  { href: "/money-lens", label: "Money Lens", chinese: "價格透鏡", icon: Aperture },
  { href: "/autopilot", label: "Autopilot", chinese: "資金自動駕駛", icon: Sparkles },
];

export function PageHeading({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: React.ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="page-description">{description}</p></div>{children}</div>;
}

export function NeedsMission() {
  return <div className="mission-declined" role="status"><ShieldCheck size={21} /><div><strong>尚未建立旅程。</strong>
    <p>請先到 <Link href="/" className="text-link">Journey</Link> 模擬收到機票交易並建立 Travel Mission；在此之前不會執行任何金融操作。</p></div></div>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, busy, error, act } = useDemo();
  const reset = () => { if (window.confirm("清除本次旅程、換匯與交易紀錄，回到初始狀態？")) void act({ action: "reset" }); };
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">跳至主要內容</a>
    <aside className="sidebar">
      <Link href="/" className="brand" aria-label="TravelFlow AI 首頁"><span className="brand-mark"><Plane size={23} strokeWidth={1.7} /></span>
        <span>TravelFlow<span className="brand-ai">AI</span><small>EVENT-DRIVEN TRAVEL BANKING</small></span></Link>
      <p className="nav-caption">YOUR TRAVEL SPACE</p>
      <nav aria-label="主要導覽">{navigation.map(({ href, label, chinese, icon: Icon }) =>
        <Link href={href} key={href} className={`nav-link ${pathname === href ? "active" : ""}`} aria-current={pathname === href ? "page" : undefined}>
          <Icon size={21} strokeWidth={1.7} /><span>{label}<small>{chinese}</small></span>
          {href === "/autopilot" && state?.task?.status === "awaiting_authorization" && <span className="nav-count">1</span>}
        </Link>)}</nav>
      <div className="sidebar-bottom"><div className="agent-mode"><span className="mode-icon"><Sparkles size={18} /></span>
        <div><strong>Mock Agent</strong><small>模擬模式・未連接 AI 模型</small></div></div>
        <button className="sidebar-reset" onClick={reset} disabled={busy}><RotateCcw size={16} />重置 Demo</button>
        <div className="sidebar-note"><ShieldCheck size={15} /><span>所有資料與交易皆為模擬</span></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="breadcrumb"><span>Travel space</span><span>/</span><strong>{navigation.find(item => item.href === pathname)?.label ?? "Journey"}</strong></div>
        <Link href="/" className="mobile-brand"><Plane size={19} />TravelFlow <span>AI</span></Link>
        <div className="topbar-right"><span className="demo-pill">DEMO <span>模擬環境</span></span></div></header>
      <main id="main-content" className="main-content">
        {error && <div className="error-banner" role="alert"><LifeBuoy size={20} /><span>{error}</span></div>}
        {state ? children : <div className="loading-panel" role="status"><LoaderCircle className="spin" size={25} /><span>正在準備你的旅程…</span></div>}
        <footer className="page-footer"><span>Travel well. Spend mindfully.</span><span><ShieldCheck size={14} />模擬資料・非真實金融交易</span></footer>
      </main></div>
    <nav className="mobile-nav" aria-label="行動版主要導覽">{navigation.map(({ href, label, icon: Icon }) =>
      <Link key={href} href={href} className={pathname === href ? "active" : ""} aria-current={pathname === href ? "page" : undefined}>
        <Icon size={21} /><span>{label}</span></Link>)}</nav>
    <button className="mobile-reset" aria-label="重置 Demo" title="重置 Demo" onClick={reset} disabled={busy}><RotateCcw size={17} /></button>
  </div>;
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return <DemoProvider><Shell>{children}</Shell></DemoProvider>;
}
