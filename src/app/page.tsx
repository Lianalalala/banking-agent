import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { bankLogo } from "@/server/brand";

// Full-screen cover. One button leads into the app.
export default function CoverPage() {
  const logo = bankLogo();
  return <main className="cover">
    <div className="cover-copy">
      {/* eslint-disable-next-line @next/next/no-img-element -- the team's own capture, size unknown */}
      {logo && <img className="bank-logo" src={logo} alt="華南銀行" />}
      <p className="cover-brand">TravelFlow <span>AI</span></p>
      <h1>Your journey begins with a transaction.</h1>
      <p>從第一筆旅遊交易開始，銀行就已經準備好陪你出發。</p>
      <Link className="button primary" href="/home">開始我的旅程 <ArrowRight size={18} /></Link>
      <small>2026 臺大 × 華南金融科技黑客松參賽作品 · 所有資料與交易皆為模擬</small>
    </div>
  </main>;
}
