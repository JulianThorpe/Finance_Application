import { describe, it, expect } from 'vitest';
import { calculateNetWorth, isLiability, isLongTerm, everydayAccounts, longTermAccounts } from './networth';
import type { Account } from '../types/models';

const acct = (over: Partial<Account>): Account => ({
  id: 'x', name: 'x', type: 'checking', balance: 0,
  currency: 'USD', isArchived: false, updatedAt: 0, ...over,
});

describe('isLiability', () => {
  it('treats credit and loan as liabilities', () => {
    expect(isLiability('credit')).toBe(true);
    expect(isLiability('loan')).toBe(true);
  });
  it('treats other types as assets', () => {
    expect(isLiability('checking')).toBe(false);
    expect(isLiability('investment')).toBe(false);
  });
});

describe('calculateNetWorth', () => {
  it('returns 0 for no accounts', () => {
    expect(calculateNetWorth([])).toBe(0);
  });
  it('sums asset balances', () => {
    expect(calculateNetWorth([acct({ balance: 100 }), acct({ balance: 50, type: 'savings' })])).toBe(150);
  });
  it('subtracts liability balances', () => {
    expect(calculateNetWorth([acct({ balance: 200 }), acct({ balance: 80, type: 'credit' })])).toBe(120);
  });
  it('ignores archived accounts', () => {
    expect(calculateNetWorth([acct({ balance: 100 }), acct({ balance: 999, isArchived: true })])).toBe(100);
  });
});

describe('isLongTerm', () => {
  it('is true only when flagged', () => {
    expect(isLongTerm(acct({ isLongTerm: true }))).toBe(true);
    expect(isLongTerm(acct({ isLongTerm: false }))).toBe(false);
    expect(isLongTerm(acct({}))).toBe(false);
  });
});

describe('everydayAccounts / longTermAccounts', () => {
  const day = acct({ id: 'day' });
  const sup = acct({ id: 'sup', isLongTerm: true });
  const oldSup = acct({ id: 'old', isLongTerm: true, isArchived: true });
  const oldDay = acct({ id: 'oldDay', isArchived: true });
  it('splits on the flag and drops archived accounts', () => {
    expect(everydayAccounts([day, sup, oldSup, oldDay])).toEqual([day]);
    expect(longTermAccounts([day, sup, oldSup, oldDay])).toEqual([sup]);
  });
});
