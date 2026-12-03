import { normalizeAccount } from './accounts';

test('money fields read back as whole cents', () => {
  const a = normalizeAccount('v', {
    name: 'Visa', type: 'credit', balance: 999.6999999999999, currency: 'AUD', isArchived: false, updatedAt: 0,
    statementAmount: 800.0000000000001, statementPaid: 0.30000000000000004, statementDueDate: '2026-10-12',
  });
  expect(a).toMatchObject({ id: 'v', balance: 999.7, statementAmount: 800, statementPaid: 0.3, statementDueDate: '2026-10-12' });
});

test('missing statement fields stay missing', () => {
  const a = normalizeAccount('s', { name: 'Savings', type: 'savings', balance: 10, currency: 'AUD', isArchived: false, updatedAt: 0 });
  expect(a.statementPaid).toBeUndefined();
  expect(a.statementAmount).toBeUndefined();
});

test('null statement fields stay null', () => {
  const a = normalizeAccount('s', {
    name: 'Visa', type: 'credit', balance: 10, currency: 'AUD', isArchived: false, updatedAt: 0, statementAmount: null, statementPaid: null,
  });
  expect(a.statementPaid).toBeNull();
  expect(a.statementAmount).toBeNull();
});
