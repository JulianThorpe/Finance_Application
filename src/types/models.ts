export type AccountType =
  | 'checking' | 'savings' | 'credit' | 'investment' | 'cash' | 'loan' | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;      // non-negative magnitude; liability vs asset derived from type
  currency: string;
  isArchived: boolean;
  updatedAt: number;    // epoch millis
  notes?: string | null;  // free-text reminder, e.g. the last thing paid for
  isLongTerm?: boolean; // super, HECS etc.; missing = false: an everyday account
  // Credit cards only: current statement period tracking.
  statementAmount?: number | null;   // statement total due
  statementPaid?: number | null;     // running total paid toward it
  statementDueDate?: string | null;  // ISO "YYYY-MM-DD"
}

export interface BalanceSnapshot {
  date: string;    // local "YYYY-MM-DD"; also the document id
  balance: number; // same non-negative magnitude convention as Account.balance
}
