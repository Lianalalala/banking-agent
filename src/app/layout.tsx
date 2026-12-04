import type { Metadata } from "next";
import { DashboardShell } from "@/components/shell";
import { bankLogo } from "@/server/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: "TravelFlow AI · Event-driven Travel Banking Agent",
  description: "Your journey begins with a transaction. 從第一筆旅遊交易開始，銀行就已經準備好陪你出發。黑客松模擬展示。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-Hant"><body><DashboardShell logo={bankLogo()}>{children}</DashboardShell></body></html>;
}
