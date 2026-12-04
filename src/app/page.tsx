import Link from "next/link";
import { ArrowRight } from "lucide-react";

// Full-screen cover. One button leads into the app.
export default function CoverPage() {
  return <main className="cover">
    <div className="cover-copy">
      <p className="cover-brand">TravelFlow <span>AI</span></p>
      <h1>Your journey begins with a transaction.</h1>
      <p>從第一筆旅遊交易開始，銀行就已經準備好陪你出發。</p>
      <Link className="button primary" href="/home">開始我的旅程 <ArrowRight size={18} /></Link>
      <small>黑客松 Demo · 所有資料與交易皆為模擬</small>
    </div>
  </main>;
}
