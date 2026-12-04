"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Aperture, Compass, LifeBuoy, Plane, RotateCcw, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { DemoProvider, useDemo } from "./demo-provider";
import { Modal } from "./ui";
import { DemoDirector } from "@/features/demo/demo-director";

const navigation = [
  { href: "/", label: "Journey", chinese: "我的旅程", icon: Compass },
  { href: "/wallet", label: "Wallet", chinese: "旅遊錢包", icon: Wallet },
  { href: "/money-lens", label: "Money Lens", chinese: "價格透鏡", icon: Aperture },
  { href: "/autopilot", label: "Autopilot", chinese: "資金自動駕駛", icon: Sparkles },
];

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, busy, error, load, act } = useDemo();
  const [resetOpen, setResetOpen] = useState(false);
  const active = navigation.find(item => item.href === pathname);
  async function reset() {
    if (state && await act({ action: "reset", runId: state.runId, version: state.version })) setResetOpen(false);
  }
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">跳至主要內容</a>
    <aside className="sidebar">
      <Link href="/" className="brand" aria-label="TravelFlow AI 首頁"><span className="brand-mark"><Plane size={23} strokeWidth={1.7} /></span>
        <span>TravelFlow<span className="brand-ai">AI</span><small>EVENT-DRIVEN TRAVEL BANKING</small></span></Link>
      <p className="nav-caption">YOUR TRAVEL SPACE</p>
      <nav aria-label="主要導覽">{navigation.map(({ href, label, chinese, icon: Icon }) =>
        <Link href={href} key={href} className={`nav-link ${pathname === href ? "active" : ""}`} aria-current={pathname === href ? "page" : undefined}>
          <Icon size={21} strokeWidth={1.7} /><span>{label}<small>{chinese}</small></span>
          {href === "/autopilot" && state?.task.status === "awaiting_authorization" && <span className="nav-count">1</span>}
        </Link>)}</nav>
      <div className="sidebar-bottom"><div className="agent-mode"><span className="mode-icon"><Sparkles size={18} /></span>
        <div><strong>Mock Agent</strong><small>模擬模式・未連接 AI 模型</small></div></div>
        <button className="sidebar-reset" onClick={() => setResetOpen(true)} disabled={!state || busy}><RotateCcw size={16} />重置 Demo</button>
        <div className="sidebar-note"><ShieldCheck size={15} /><span>所有資料與交易皆為模擬</span></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="breadcrumb"><span>Travel space</span><span>/</span><strong>{active?.label ?? "Journey"}</strong></div>
        <Link href="/" className="mobile-brand"><Plane size={19} />TravelFlow <span>AI</span></Link>
        <div className="topbar-right"><span className="demo-pill">DEMO <span>模擬環境</span></span><span className="topbar-divider" />
          <span className="avatar" aria-label="展示旅人">旅</span></div></header>
      <main id="main-content" className="main-content">
        {error && <div className="error-banner" role="alert"><LifeBuoy size={20} /><span>{error}</span>
          <button onClick={() => void load()} disabled={busy}>重新整理狀態</button></div>}
        <DemoDirector />
        {children}
        <footer className="page-footer"><span>Travel well. Spend mindfully.</span><span><ShieldCheck size={14} />模擬資料・非真實金融交易</span></footer>
      </main></div>
    <nav className="mobile-nav" aria-label="行動版主要導覽">{navigation.map(({ href, label, icon: Icon }) =>
      <Link key={href} href={href} className={pathname === href ? "active" : ""} aria-current={pathname === href ? "page" : undefined}>
        <Icon size={21} /><span>{label}</span></Link>)}</nav>
    {resetOpen && <Modal title="重新開始這段旅程？" onClose={() => setResetOpen(false)} busy={busy}>
      <p className="modal-description">將清除交易事件、Travel Mission、Passport、模擬換匯與授權紀錄，恢復 Day 3 初始資金。其他 Session 不受影響。</p>
      {error && <p role="alert" className="input-error">{error}</p>}
      <div className="modal-actions"><button className="button secondary" disabled={busy} onClick={() => setResetOpen(false)}>保留目前旅程</button>
        <button className="button primary" disabled={busy} onClick={() => void reset()}>{busy ? "重置中…" : "確認重置 Demo"}</button></div>
    </Modal>}
    <button className="mobile-reset icon-button" aria-label="重置 Demo" title="重置 Demo" onClick={() => setResetOpen(true)} disabled={!state || busy}><RotateCcw size={17} /></button>
  </div>;
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return <DemoProvider><Shell>{children}</Shell></DemoProvider>;
}
