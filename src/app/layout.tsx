import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "TravelFlow AI · 旅遊資金自動駕駛",
  description: "讓資金跟上旅程。TravelFlow AI 旅遊金融代理人 — 黑客松模擬展示。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-Hant"><body><DashboardShell>{children}</DashboardShell></body></html>;
}
