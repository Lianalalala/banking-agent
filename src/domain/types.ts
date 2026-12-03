export type Currency = "TWD" | "JPY";
export type TaskStatus =
  | "detecting"
  | "comparing"
  | "awaiting_authorization"
  | "authorized"
  | "executing"
  | "completed"
  | "rejected";

// TWD is stored in cents; JPY in whole yen. Rates are TWD/JPY × 1,000.
export interface Wallet {
  twdMinor: number;
  jpy: number;
  reserveTwdMinor: number;
}

export interface Trip {
  destination: string;
  day: number;
  totalDays: number;
  budgetTwdMinor: number;
  spentTwdMinor: number;
  cashNeeds: { day: number; label: string; jpy: number }[];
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
  id: string;
  status: TaskStatus;
  version: number;
  gapJpy: number;
  quotes: ExchangeQuote[];
  recommendedQuoteId: "A" | "B";
  expiresAt: string;
  events: AgentEvent[];
}

export interface ExpenseTransaction {
  id: string;
  kind: "expense";
  title: string;
  spentTwdMinor: number;
  at: string;
}

export interface ExchangeReceipt {
  id: string;
  kind: "exchange";
  simulated: true;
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
  runId: string;
  version: number;
  mode: "mock";
  trip: Trip;
  wallet: Wallet;
  task: AgentTask;
  transactions: (ExpenseTransaction | ExchangeReceipt)[];
  receipt: ExchangeReceipt | null;
}

export interface AuthorizeCommand {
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

export type DemoCommand = AuthorizeCommand | RejectCommand | ResetCommand;
