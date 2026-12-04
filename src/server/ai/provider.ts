import type { ExchangeQuote, Trip, Wallet } from "../../domain/types.ts";
import { fundingGap, createQuote } from "../../domain/finance.ts";
import type { BankTransactionEvent, FxMarket } from "../../domain/mission-types.ts";

export interface FundingPlan {
  mode: "mock" | "bedrock";
  gapJpy: number;
  quotes: ExchangeQuote[];
  recommendedQuoteId: "A" | "B";
}

export interface AIProvider {
  readonly mode: "mock" | "bedrock";
  prepareFundingPlan(trip: Trip, wallet: Wallet, version: number, market?: FxMarket): FundingPlan;
  assessTravelIntent?(event: BankTransactionEvent): { mode: "mock"; possibleTravel: boolean; reason: string };
}

// No model invocation. All figures and the recommendation come from deterministic code.
export class MockAIProvider implements AIProvider {
  readonly mode = "mock" as const;

  assessTravelIntent(event: BankTransactionEvent) {
    const possibleTravel = event.status === "completed" && event.category === "Airline";
    return { mode: this.mode, possibleTravel, reason: possibleTravel
      ? "已完成的航空類交易可能與旅行有關。目的地、日期及同行人數仍需由你確認。"
      : "尚無足夠交易情境，無法確認旅遊需求。" };
  }

  prepareFundingPlan(trip: Trip, wallet: Wallet, version: number, market?: FxMarket): FundingPlan {
    const gapJpy = fundingGap(trip, wallet);
    const quotes = gapJpy > 0
      ? [createQuote("A", gapJpy, version, market), createQuote("B", gapJpy, version, market)]
      : [];
    const cheapest = quotes.reduce<ExchangeQuote | undefined>(
      (best, quote) => !best || quote.totalTwdMinor < best.totalTwdMinor ? quote : best,
      undefined,
    );
    return { mode: this.mode, gapJpy, quotes, recommendedQuoteId: cheapest?.id ?? "A" };
  }
}
