import type { ExchangeQuote, Trip, Wallet } from "../../domain/types.ts";
import { cashGap, createQuote } from "../../domain/finance.ts";

export interface FundingPlan {
  mode: "mock" | "bedrock";
  gapJpy: number;
  quotes: ExchangeQuote[];
  recommendedQuoteId: "A" | "B";
}

export interface AIProvider {
  readonly mode: "mock" | "bedrock";
  prepareFundingPlan(trip: Trip, wallet: Wallet, version: number): FundingPlan;
}

// No model invocation. All figures and the recommendation come from deterministic code.
export class MockAIProvider implements AIProvider {
  readonly mode = "mock" as const;

  prepareFundingPlan(trip: Trip, wallet: Wallet, version: number): FundingPlan {
    const gapJpy = cashGap(trip, wallet);
    const quotes = gapJpy > 0
      ? [createQuote("A", gapJpy, version), createQuote("B", gapJpy, version)]
      : [];
    const cheapest = quotes.reduce<ExchangeQuote | undefined>(
      (best, quote) => !best || quote.totalTwdMinor < best.totalTwdMinor ? quote : best,
      undefined,
    );
    return { mode: this.mode, gapJpy, quotes, recommendedQuoteId: cheapest?.id ?? "A" };
  }
}
