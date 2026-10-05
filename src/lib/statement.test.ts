import { statementStatus } from './statement';

const TODAY = '2026-10-05';

test('returns null when no statement amount is set', () => {
  expect(statementStatus({ statementAmount: null }, TODAY)).toBeNull();
  expect(statementStatus({}, TODAY)).toBeNull();
  expect(statementStatus({ statementAmount: 0 }, TODAY)).toBeNull();
});

test('computes paid and remaining for a part-paid statement', () => {
  expect(statementStatus({ statementAmount: 800, statementPaid: 450, statementDueDate: '2026-10-12' }, TODAY))
    .toEqual({ amount: 800, paid: 450, remaining: 350, dueDate: '2026-10-12', overdue: false, paidInFull: false });
});

test('treats a missing paid total as zero', () => {
  expect(statementStatus({ statementAmount: 800, statementDueDate: '2026-10-12' }, TODAY))
    .toMatchObject({ paid: 0, remaining: 800 });
});

test('is paid in full once payments reach the amount, never with negative remaining', () => {
  expect(statementStatus({ statementAmount: 800, statementPaid: 900, statementDueDate: '2026-10-01' }, TODAY))
    .toMatchObject({ remaining: 0, paidInFull: true, overdue: false });
});

test('is overdue when the due date has passed and money is still owing', () => {
  expect(statementStatus({ statementAmount: 800, statementPaid: 100, statementDueDate: '2026-10-04' }, TODAY))
    .toMatchObject({ overdue: true });
});

test('is not overdue on the due date itself', () => {
  expect(statementStatus({ statementAmount: 800, statementDueDate: TODAY }, TODAY))
    .toMatchObject({ overdue: false });
});

test('is never overdue without a due date', () => {
  expect(statementStatus({ statementAmount: 800 }, TODAY))
    .toMatchObject({ dueDate: null, overdue: false });
});
