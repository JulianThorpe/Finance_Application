import type { Account, AccountType } from '../types/models';

export const LIABILITY_TYPES: readonly AccountType[] = ['credit', 'loan'];

export function isLiability(type: AccountType): boolean {
  return LIABILITY_TYPES.includes(type);
}

// Long-term balances (super, HECS) sit in their own section, out of the everyday total.
export function isLongTerm(a: Account): boolean {
  return a.isLongTerm === true;
}

// The accounts in the everyday total, and the long-term ones it leaves out. Archived
// accounts are in neither, as net worth never counts them.
export function everydayAccounts(accounts: Account[]): Account[] {
  return accounts.filter((a) => !a.isArchived && !isLongTerm(a));
}

export function longTermAccounts(accounts: Account[]): Account[] {
  return accounts.filter((a) => !a.isArchived && isLongTerm(a));
}

// Phase 1 assumes a single default currency: balances are summed as raw
// numbers regardless of each account's `currency`. Mixed currencies would
// produce a meaningless total — revisit when multi-currency support lands.
export function calculateNetWorth(accounts: Account[]): number {
  return accounts
    .filter((a) => !a.isArchived)
    .reduce((sum, a) => sum + (isLiability(a.type) ? -a.balance : a.balance), 0);
}
