export interface ISoulWallet {
  readonly balance: number;
  add(amount: number): void;
  spend(amount: number): boolean;
  set(amount: number): void;
}

export class SoulWallet implements ISoulWallet {
  private current: number;
  constructor(initialBalance = 0) { this.current = Math.max(0, initialBalance); }
  get balance(): number { return this.current; }
  add(amount: number): void { if (amount > 0) this.current += amount; }
  spend(amount: number): boolean {
    if (amount < 0 || this.current < amount) return false;
    this.current -= amount;
    return true;
  }
  set(amount: number): void { this.current = Math.max(0, amount); }
}
