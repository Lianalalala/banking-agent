import type { BankingJourney, ExchangeDelivery, MissionCommand } from "./mission-types.ts";

export type Currency = "TWD" | "JPY";
export type TaskStatus =
  | "detecting"
  | "comparing"
  | "awaiting_authorization"
  | "authorized"
  | "executing"
  | "completed"
  | "rejected"
  | "monitoring"
  | "superseded";

export type PaymentMethod = "cash" | "card";
export type PurchaseAllocation = "extra" | "planned";
export type ScenarioId = "baseline" | "extra-shopping" | "itinerary-change" | "authorization-rejected" | "spontaneous";
export type PlanningMode = "planned" | "spontaneous";
export type DayOrigin = "shinjuku" | "asakusa" | "tokyo-station";
export type DayDuration = "half-day" | "full-day";
export type DayActivity = "neighborhood" | "food-markets" | "day-trip";

export interface DayPreferences {
  origin: DayOrigin;
  duration: DayDuration;
  activity: DayActivity;
}

export interface DayEstimate {
  costLowJpy: number;
  costHighJpy: number;
  cashLowJpy: number;
  cashHighJpy: number;
  parts: { label: string; lowJpy: number; highJpy: number }[];
}

export interface DayPlan {
  preferences: DayPreferences;
  estimate: DayEstimate;
  consumedJpy: number;
}

export interface CashNeed {
  id: string;
  day: number;
  label: string;
  jpy: number;
  settledJpy: number;
}

// TWD is stored in cents; JPY in whole yen. Rates are TWD/JPY × 1,000.
export interface Wallet {
  twdMinor: number;
  // Legacy jpy is the simulated physical cash wallet, never an FX bank account.
  jpy: number;
  jpyAccount?: number;
  reserveTwdMinor: number;
}

export interface Trip {
  travelersCount?: number;
  cardSecurity?: { overseasEnabled: boolean; limitTwdMinor: number };
  fxDelivery?: ExchangeDelivery;
  fxSupported?: boolean;
  destination: string;
  day: number;
  totalDays: number;
  budgetTwdMinor: number | null;
  spentTwdMinor: number;
  cashNeeds: CashNeed[];
  planningMode: PlanningMode;
  dayPlan: DayPlan | null;
  savedCashNeeds: CashNeed[] | null;
}

export interface ExchangeQuote {
  id: "A" | "B";
  label: string;
  rateMilli: number;
  feeTwdMinor: number;
  amountJpy: number;
  principalTwdMinor: number;
  totalTwdMinor: number;
  version: number;
}

export interface AgentEvent {
  status: TaskStatus;
  title: string;
  detail: string;
  at: string;
}

export interface AgentTask {
  delivery?: ExchangeDelivery;
  accountJpyAtAnalysis?: number;
  id: string;
  status: TaskStatus;
  version: number;
  gapJpy: number;
  quotes: ExchangeQuote[];
  recommendedQuoteId: "A" | "B";
  expiresAt: string;
  events: AgentEvent[];
  trigger: string;
  walletJpyAtAnalysis: number;
  cashNeedsSnapshot: CashNeed[];
}

export interface PurchaseTransaction {
  missionId?: string;
  id: string;
  kind: "purchase";
  simulated: true;
  title: string;
  at: string;
  amountJpy: number;
  method: PaymentMethod;
  allocation: PurchaseAllocation;
  cashNeedId: string | null;
  spentTwdMinor: number;
  feeTwdMinor: number;
  estimatedRewardTwdMinor: number;
  command: PurchaseCommand;
}

export interface TravelEvent {
  id: string;
  kind: "purchase" | "itinerary" | "day-plan";
  title: string;
  detail: string;
  at: string;
  gapBeforeJpy: number;
  gapAfterJpy: number;
  command: PurchaseCommand | ItineraryCommand | ConfigureDayCommand;
}

export interface ExpenseTransaction {
  missionId?: string;
  id: string;
  kind: "expense";
  title: string;
  spentTwdMinor: number;
  at: string;
}

export interface CashTransferTransaction {
  id: string;
  kind: "cash-transfer";
  simulated: true;
  missionId: string;
  amountJpy: number;
  feeTwdMinor: 0;
  title: string;
  at: string;
}

export interface ExchangeReceipt {
  delivery?: ExchangeDelivery;
  missionId?: string;
  id: string;
  kind: "exchange";
  simulated: true;
  source?: "interactive" | "scenario";
  taskId: string;
  quoteId: "A" | "B";
  version: number;
  currency: "JPY";
  amountJpy: number;
  principalTwdMinor: number;
  feeTwdMinor: number;
  totalTwdMinor: number;
  rateMilli: number;
  at: string;
}

export interface DemoState {
  bankingJourney: BankingJourney;
  runId: string;
  version: number;
  mode: "mock";
  scenarioId: ScenarioId;
  trip: Trip;
  wallet: Wallet;
  task: AgentTask;
  transactions: (ExpenseTransaction | ExchangeReceipt | PurchaseTransaction | CashTransferTransaction)[];
  receipt: ExchangeReceipt | null;
  taskHistory: AgentTask[];
  travelEvents: TravelEvent[];
}

export interface AuthorizeCommand {
  delivery?: ExchangeDelivery;
  action: "authorize";
  taskId: string;
  version: number;
  quoteId: "A" | "B";
  amountJpy: number;
  currency: "JPY";
  consent: true;
  idempotencyKey: string;
}

export interface RejectCommand {
  action: "reject";
  taskId: string;
  version: number;
}

export interface ResetCommand {
  action: "reset";
  runId: string;
  version: number;
}

export interface PurchaseCommand {
  action: "purchase";
  runId: string;
  version: number;
  idempotencyKey: string;
  title: string;
  amountJpy: number;
  currency: "JPY";
  method: PaymentMethod;
  allocation: PurchaseAllocation;
  cashNeedId: string | null;
  consent: true;
}

export interface ItineraryCommand {
  action: "add-itinerary";
  runId: string;
  version: number;
  idempotencyKey: string;
  eventId: "day4-excursion";
  consent: true;
}

export interface ScenarioCommand {
  action: "load-scenario";
  runId: string;
  version: number;
  scenarioId: ScenarioId;
  consent: true;
}

export interface ConfigureDayCommand {
  action: "configure-day";
  runId: string;
  version: number;
  idempotencyKey: string;
  planningMode: PlanningMode;
  preferences: DayPreferences | null;
  budgetTwdMinor: number | null;
  consent: true;
}

export type DemoCommand = AuthorizeCommand | RejectCommand | ResetCommand | PurchaseCommand | ItineraryCommand | ScenarioCommand | ConfigureDayCommand | MissionCommand;
