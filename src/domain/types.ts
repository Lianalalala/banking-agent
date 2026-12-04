import { z } from "zod";
import { missionDays } from "./finance.ts";

// TWD is stored in cents (minor); JPY in whole yen. Rates are TWD/JPY × 100,000 (E5).
const base = z.object({ runId: z.uuid(), version: z.int().positive(), idempotencyKey: z.uuid() });
const relation = z.enum(["self", "spouse", "child", "parent", "other"]);
// "premium" cards add whole-trip accident cover (death and disability only) on top of the in-transit cover.
const cardTier = z.enum(["standard", "premium"]);
const profileSchema = z.object({
  country: z.enum(["JP", "other"]),
  destination: z.string().trim().min(1).max(60),
  departureDate: z.iso.date(),
  returnDate: z.iso.date(),
  travelers: z.array(z.string().trim().min(1).max(30)).min(1).max(8),
  budgetTwdMinor: z.int().min(1).max(100_000_000).nullable(),
}).refine(p => missionDays(p) >= 1 && missionDays(p) <= 30, "旅程需為 1–30 天");

export const commandSchema = z.discriminatedUnion("action", [
  base.extend({ action: z.enum(["reset", "reject"]) }),
  base.extend({ action: z.literal("remove-sample"), id: z.string().max(80).nullable() }), // null removes every sample record
  base.extend({ action: z.literal("create-mission"), profile: profileSchema }),
  // Who travels and whose ticket went on the card decides who the card's complimentary insurance covers.
  base.extend({ action: z.literal("confirm-travelers"), cardTier, travelers: z.array(z.object({ relation, ticketOnCard: z.boolean() })).min(1).max(8) }),
  // The client states exactly whom it covers and for how much; the server refuses if either differs from its own figures.
  base.extend({ action: z.literal("fill-insurance"), travelers: z.array(z.int().min(0).max(7)).min(1).max(8), premiumTwdMinor: z.int().positive() }),
  base.extend({ action: z.literal("resolve-insurance"), traveler: z.int().min(0).max(7), how: z.enum(["external", "waived"]) }),
  base.extend({ action: z.literal("configure-security"), limitTwdMinor: z.int().min(100_000).max(10_000_000) }),
  base.extend({ action: z.literal("authorize"), quoteId: z.enum(["A", "B"]), amountJpy: z.int().positive() }),
  base.extend({ action: z.literal("withdraw-cash"), amountJpy: z.int().positive(), feeTwdMinor: z.int().nonnegative() }),
  base.extend({ action: z.literal("purchase"), title: z.string().trim().min(1).max(60), amountJpy: z.int().min(1).max(10_000_000),
    method: z.enum(["cash", "card"]), cashNeedId: z.string().nullable() }),
]);

export type Command = z.infer<typeof commandSchema>;
export type MissionProfile = z.infer<typeof profileSchema>;
export type PaymentMethod = "cash" | "card";
export type Relation = z.infer<typeof relation>;
export type CardTier = z.infer<typeof cardTier>;
// What the UI sends; the provider adds runId, version and a fresh idempotency key.
export type Action = Command extends infer C ? C extends Command ? Omit<C, "runId" | "version" | "idempotencyKey"> & { idempotencyKey?: string } : never : never;

export interface CashNeed { id: string; day: number; label: string; jpy: number; settledJpy: number }

export interface Wallet {
  twdMinor: number;
  jpy: number; // physical cash
  jpyAccount: number; // FX account, not cash
  reserveTwdMinor: number;
}

export interface Mission extends MissionProfile {
  id: string;
  spentTwdMinor: number;
  cashNeeds: CashNeed[];
  protection: { confirmedAt: string | null; cardTier: CardTier; travelers: { relation: Relation; ticketOnCard: boolean; waived: boolean }[] };
  security: { overseasEnabled: boolean; limitTwdMinor: number };
}

// Bank selling rates for JPY. "bot" is the live board, "taifex" a daily reference plus the board spread, "snapshot" a dated copy.
export interface Market {
  spotSellE5: number;
  cashSellE5: number;
  source: "bot" | "taifex" | "snapshot";
  asOf: string;
}

// A: buy online into the FX account at the spot rate, pay the cash-out spread when withdrawing notes.
// B: buy notes directly (FX ATM or counter) at the cash rate, no fee.
export interface Quote {
  id: "A" | "B";
  basis: string;
  delivery: "account" | "cash";
  rateE5: number;
  amountJpy: number;
  principalTwdMinor: number; // debited when authorised
  cashOutFeeTwdMinor: number; // charged later, only if the yen is withdrawn as notes
  totalTwdMinor: number; // what it costs in the end to hold the notes
}

export interface Task {
  id: string;
  status: "awaiting_authorization" | "completed" | "rejected" | "monitoring";
  trigger: string;
  requiredJpy: number;
  heldJpy: number;
  gapJpy: number;
  quotes: Quote[];
  recommendedQuoteId: "A" | "B";
  expiresAt: string;
  events: { title: string; detail: string; at: string }[];
}

export type Receipt = Omit<Quote, "id"> & { kind: "exchange"; id: string; quoteId: "A" | "B"; at: string };
export type Transaction = Receipt
  // onCard marks a purchase seen on the bank's credit card. Today it is simulated; a card feed would supply the same records.
  | { kind: "expense"; id: string; title: string; spentTwdMinor: number; onCard: boolean; at: string }
  // Everyday card records shown as examples of what a card feed would bring in. They belong to no trip and move no money here.
  | { kind: "sample"; id: string; title: string; amountTwdMinor: number; at: string }
  | { kind: "insurance"; id: string; title: string; source: "hnic" | "external"; travelers: number[]; spentTwdMinor: number; at: string }
  | { kind: "cash-transfer"; id: string; title: string; amountJpy: number; feeTwdMinor: number; at: string }
  | { kind: "purchase"; id: string; title: string; amountJpy: number; method: PaymentMethod; planned: boolean;
      spentTwdMinor: number; estimatedRewardTwdMinor: number; at: string };

export interface DemoState {
  runId: string;
  version: number;
  market: Market;
  ticket: { id: string; merchant: string; amountMinor: number; hint: string };
  mission: Mission | null;
  wallet: Wallet;
  task: Task | null;
  transactions: Transaction[];
  operations: Command[];
}
