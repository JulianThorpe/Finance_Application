import type { Account, AccountType } from '../types/models';

export const LIABILITY_TYPES: readonly AccountType[] = ['credit', 'loan'];

export function isLiability(type: AccountType): boolean {
  return LIABILITY_TYPES.includes(type);
}

export function calculateNetWorth(accounts: Account[]): number {
  return accounts
    .filter((a) => !a.isArchived)
    .reduce((sum, a) => sum + (isLiability(a.type) ? -a.balance : a.balance), 0);
}
