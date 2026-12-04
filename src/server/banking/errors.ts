export class BankingError extends Error {
  readonly status: number;
  constructor(message: string, publicStatus = 409) {
    super(message);
    this.name = "BankingError";
    this.status = publicStatus;
  }
}
