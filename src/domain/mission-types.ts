export type PassportStatus = "pending" | "in_progress" | "needs_confirmation" | "completed";
export type ExchangeDelivery = "physical-cash" | "jpy-account";

export interface BankTransactionEvent {
  id: string;
  merchant: "Japan Airlines";
  category: "Airline";
  amountMinor: number;
  currency: "TWD";
  status: "completed";
  simulated: true;
  receivedAt: string;
}

export interface MissionProfile {
  country: "JP" | "other";
  destination: string;
  departureDate: string;
  returnDate: string;
  travelers: string[];
  budgetTwdMinor: number | null;
}

export interface TravelMission extends MissionProfile {
  id: string;
  version: number;
  sourceEventId: string;
  createdAt: string;
  budgetReviewedVersion: number | null;
  protection: {
    travelerInfo: boolean[];
    cardBenefitsReviewed: boolean;
    medicalReviewed: boolean;
    baggageReviewed: boolean;
    reviewedAt: string | null;
  };
  security: { overseasEnabled: boolean; limitTwdMinor: number; version: number; configuredAt: string | null };
}

export interface FxMarket {
  aRateMilli: number;
  bRateMilli: number;
  tick: number;
}

export interface BankingJourney {
  transaction: BankTransactionEvent | null;
  intent: "idle" | "needs_confirmation" | "collecting" | "declined" | "confirmed";
  assessment: { mode: "mock"; possibleTravel: boolean; reason: string } | null;
  mission: TravelMission | null;
  market: FxMarket;
  targetRateMilli: number | null;
  targetReached: boolean;
  operations: { id: string; signature: string; at: string; action: string }[];
}

interface MissionCommandBase {
  runId: string;
  version: number;
  idempotencyKey: string;
  consent: true;
}
export type MissionCommand = MissionCommandBase & (
  | { action: "receive-transaction" }
  | { action: "respond-travel-intent"; eventId: string; accepted: boolean }
  | { action: "create-mission"; eventId: string; profile: MissionProfile }
  | { action: "review-mission-budget"; missionId: string; missionVersion: number; budgetTwdMinor: number | null; reserveTwdMinor: number }
  | { action: "set-fx-target"; targetRateMilli: number | null }
  | { action: "simulate-fx-tick" }
  | { action: "withdraw-jpy-cash"; missionId: string; missionVersion: number; currency: "JPY"; amountJpy: number; feeTwdMinor: 0 }
  | { action: "review-protection"; missionId: string; missionVersion: number; travelerInfo: boolean[]; cardBenefitsReviewed: boolean; medicalReviewed: boolean; baggageReviewed: boolean }
  | { action: "configure-security"; missionId: string; missionVersion: number; securityVersion: number; overseasEnabled: true; limitTwdMinor: number }
);
