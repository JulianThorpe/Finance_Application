import type { Account, AccountType } from '../types/models';

export const LIABILITY_TYPES: readonly AccountType[] = ['credit', 'loan'];

export function isLiability(type: AccountType): boolean {
  return LIABILITY_TYPES.includes(type);
}

// Long-term balances (super, HECS) sit in their own section, out of the everyday total.
export function isLongTerm(a: Account): boolean {
  return a.isLongTerm === true;
}

// Phase 1 assumes a single default currency: balances are summed as raw
// numbers regardless of each account's `currency`. Mixed currencies would
// produce a meaningless total — revisit when multi-currency support lands.
export function calculateNetWorth(accounts: Account[]): number {
  return accounts
    .filter((a) => !a.isArchived)
    .reduce((sum, a) => sum + (isLiability(a.type) ? -a.balance : a.balance), 0);
}
