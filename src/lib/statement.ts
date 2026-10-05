import type { Account } from '../types/models';

export interface StatementStatus {
  amount: number;
  paid: number;
  remaining: number;
  dueDate: string | null;
  overdue: boolean;
  paidInFull: boolean;
}

type StatementFields = Partial<Pick<Account, 'statementAmount' | 'statementPaid' | 'statementDueDate'>>;

/** Progress against the current credit-card statement, or null when no statement is set. `today` is ISO "YYYY-MM-DD". */
export function statementStatus(a: StatementFields, today: string): StatementStatus | null {
  const amount = a.statementAmount ?? 0;
  if (amount <= 0) return null;
  const paid = a.statementPaid ?? 0;
  const remaining = Math.max(0, Math.round((amount - paid) * 100) / 100);
  const dueDate = a.statementDueDate ?? null;
  const paidInFull = remaining === 0;
  return { amount, paid, remaining, dueDate, overdue: !paidInFull && dueDate !== null && dueDate < today, paidInFull };
}
