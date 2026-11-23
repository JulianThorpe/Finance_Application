import { rangeStart, baselineSnapshot, summarize, stepSeries, roundCents, combineHistories, subtractHistories } from './history';
import type { BalanceSnapshot } from '../types/models';

const s = (date: string, balance: number): BalanceSnapshot => ({ date, balance });
const TODAY = '2026-10-10';

describe('rangeStart', () => {
  it('returns null for All', () => expect(rangeStart('All', TODAY)).toBeNull());
  it('subtracts months', () => {
    expect(rangeStart('1M', TODAY)).toBe('2026-09-10');
    expect(rangeStart('3M', TODAY)).toBe('2026-07-10');
    expect(rangeStart('1Y', TODAY)).toBe('2025-10-10');
  });
  it('subtracts a week', () => {
    expect(rangeStart('1W', TODAY)).toBe('2026-10-03');
    expect(rangeStart('1W', '2026-01-03')).toBe('2025-12-27');
  });
  it('crosses year boundary', () => expect(rangeStart('3M', '2026-01-15')).toBe('2025-10-15'));
  it('clamps month-end', () => {
    expect(rangeStart('1M', '2026-03-31')).toBe('2026-02-28');
    expect(rangeStart('1M', '2028-03-31')).toBe('2028-02-29');
  });
});

describe('baselineSnapshot', () => {
  const hist = [s('2026-07-01', 100), s('2026-09-01', 200), s('2026-10-05', 300)];
  it('uses last snapshot on/before start', () => expect(baselineSnapshot(hist, '2026-09-10')).toEqual(hist[1]));
  it('uses snapshot dated exactly on start', () => expect(baselineSnapshot(hist, '2026-09-01')).toEqual(hist[1]));
  it('falls back to first snapshot when tracking began inside range', () =>
    expect(baselineSnapshot(hist, '2026-01-01')).toEqual(hist[0]));
  it('uses first snapshot for All', () => expect(baselineSnapshot(hist, null)).toEqual(hist[0]));
  it('is undefined for empty history', () => expect(baselineSnapshot([], null)).toBeUndefined());
});

describe('summarize', () => {
  it('returns null for empty history', () => expect(summarize([], 'All', TODAY, false)).toBeNull());

  it('asset increase is good and positive', () => {
    const r = summarize([s('2026-07-01', 1000), s('2026-10-05', 1210)], 'All', TODAY, false)!;
    expect(r.delta).toBe(210);
    expect(r.displayPct).toBeCloseTo(21);
    expect(r.tone).toBe('good');
    expect(r.since).toBe('2026-07-01');
    expect(r.points).toBe(2);
  });

  it('asset decrease is bad and negative', () => {
    const r = summarize([s('2026-07-01', 1000), s('2026-10-05', 900)], 'All', TODAY, false)!;
    expect(r.displayPct).toBeCloseTo(-10);
    expect(r.tone).toBe('bad');
  });

  it('liability decrease is good and shown positive', () => {
    const r = summarize([s('2026-08-01', 1000), s('2026-10-01', 800)], 'All', TODAY, true)!;
    expect(r.delta).toBe(-200);
    expect(r.pct).toBeCloseTo(-20);
    expect(r.displayPct).toBeCloseTo(20);
    expect(r.tone).toBe('good');
  });

  it('liability increase is bad and shown negative', () => {
    const r = summarize([s('2026-08-01', 800), s('2026-10-01', 1000)], 'All', TODAY, true)!;
    expect(r.displayPct).toBeCloseTo(-25);
    expect(r.tone).toBe('bad');
  });

  it('no change is neutral', () => {
    const r = summarize([s('2026-08-01', 500), s('2026-10-01', 500)], 'All', TODAY, true)!;
    expect(r.tone).toBe('neutral');
    expect(r.displayPct).toBe(0);
  });

  it('zero baseline gives null pct but still a tone', () => {
    const r = summarize([s('2026-08-01', 0), s('2026-10-01', 150)], 'All', TODAY, true)!;
    expect(r.pct).toBeNull();
    expect(r.displayPct).toBeNull();
    expect(r.tone).toBe('bad');
  });

  it('uses the range baseline', () => {
    const hist = [s('2026-07-01', 1000), s('2026-09-01', 1100), s('2026-10-05', 1210)];
    expect(summarize(hist, '1M', TODAY, false)!.displayPct).toBeCloseTo(10);
  });
});

describe('stepSeries', () => {
  const hist = [s('2026-07-01', 100), s('2026-09-01', 200), s('2026-10-05', 300)];
  it('pins baseline at range start and extends to today', () => {
    expect(stepSeries(hist, '1M', TODAY)).toEqual([
      s('2026-09-10', 200), s('2026-10-05', 300), s('2026-10-10', 300),
    ]);
  });
  it('All keeps every snapshot and extends to today', () => {
    expect(stepSeries(hist, 'All', TODAY)).toEqual([...hist, s('2026-10-10', 300)]);
  });
  it('starts at first snapshot when tracking began inside range', () => {
    expect(stepSeries(hist, '1Y', TODAY)[0]).toEqual(hist[0]);
  });
  it('does not duplicate today', () => {
    expect(stepSeries([s('2026-10-10', 5)], 'All', TODAY)).toEqual([s('2026-10-10', 5)]);
  });
  it('is empty for empty history', () => expect(stepSeries([], 'All', TODAY)).toEqual([]));
});

it('roundCents removes float noise', () => expect(roundCents(1200 - 200 - 50.5 - 0.1 - 0.2)).toBe(949.2));

describe('live balance and future-dated snapshots', () => {
  it('summarize uses the live balance as the latest value', () => {
    const r = summarize([s('2026-10-01', 1000)], 'All', TODAY, false, 1100)!;
    expect(r.end).toBe(1100);
    expect(r.delta).toBe(100);
    expect(r.points).toBe(1);
  });
  it('ignores snapshots dated after today', () => {
    const r = summarize([s('2026-10-01', 1000), s('2026-10-12', 5000)], 'All', TODAY, false)!;
    expect(r.end).toBe(1000);
    expect(r.points).toBe(1);
  });
  it('stepSeries ends at the live balance today', () => {
    expect(stepSeries([s('2026-09-01', 100)], 'All', TODAY, 150)).toEqual([s('2026-09-01', 100), s('2026-10-10', 150)]);
    expect(stepSeries([s('2026-10-10', 100)], 'All', TODAY, 150)).toEqual([s('2026-10-10', 150)]);
  });
});

describe('negative baselines', () => {
  it('an improving negative balance reads as a positive %', () => {
    const r = summarize([s('2026-09-01', -1000), s('2026-10-01', -500)], 'All', TODAY, false)!;
    expect(r.displayPct).toBeCloseTo(50);
    expect(r.tone).toBe('good');
  });
  it('a worsening negative balance reads as a negative %', () => {
    const r = summarize([s('2026-09-01', -1000), s('2026-10-01', -1500)], 'All', TODAY, false)!;
    expect(r.displayPct).toBeCloseTo(-50);
    expect(r.tone).toBe('bad');
  });
});

describe('combineHistories', () => {
  it('sums each account as of every date, subtracting liabilities', () => {
    const savings = { liability: false, snapshots: [s('2026-10-10', 1000), s('2026-10-12', 1200)] };
    const card = { liability: true, snapshots: [s('2026-10-11', 300)] };
    expect(combineHistories([savings, card], '2026-10-13')).toEqual([
      s('2026-10-10', 1000), s('2026-10-11', 700), s('2026-10-12', 900),
    ]);
  });
  it('counts an account as 0 before its first snapshot', () => {
    const a = { liability: false, snapshots: [s('2026-10-10', 100)] };
    const b = { liability: false, snapshots: [s('2026-10-11', 50)] };
    expect(combineHistories([a, b], '2026-10-13')).toEqual([s('2026-10-10', 100), s('2026-10-11', 150)]);
  });
  it('leaves out dates on or after the cutoff', () => {
    const a = { liability: false, snapshots: [s('2026-10-10', 100), s('2026-10-13', 200), s('2026-10-20', 300)] };
    expect(combineHistories([a], '2026-10-13')).toEqual([s('2026-10-10', 100)]);
  });
  it('rounds to cents', () => {
    const a = { liability: false, snapshots: [s('2026-10-10', 0.1)] };
    const b = { liability: false, snapshots: [s('2026-10-10', 0.2)] };
    expect(combineHistories([a, b], '2026-10-13')).toEqual([s('2026-10-10', 0.3)]);
  });
  it('is empty with no history', () => expect(combineHistories([], '2026-10-13')).toEqual([]));
});

describe('summarize available ranges', () => {
  it('offers only ranges the history reaches back to, plus All', () => {
    const hist = [s('2026-09-20', 100), s('2026-10-08', 120)];
    expect(summarize(hist, 'All', TODAY, false)!.available).toEqual(['1W', 'All']);
  });
  it('counts a snapshot dated exactly on the range start', () => {
    const hist = [s('2026-09-10', 100)];
    expect(summarize(hist, 'All', TODAY, false)!.available).toEqual(['1W', '1M', 'All']);
  });
  it('measures 1W from the last value on or before a week ago', () => {
    const hist = [s('2026-09-20', 100), s('2026-10-01', 200), s('2026-10-08', 220)];
    expect(summarize(hist, '1W', TODAY, false)!.displayPct).toBeCloseTo(10);
  });
});

describe('subtractHistories', () => {
  const asset = (...snapshots: BalanceSnapshot[]) => ({ liability: false, snapshots });
  it('no long-term accounts returns the total unchanged', () => {
    const total = [s('2026-09-01', 1000), s('2026-10-01', 1200)];
    expect(subtractHistories(total, [])).toEqual(total);
  });
  it('subtracts a long-term asset', () => {
    expect(subtractHistories([s('2026-09-01', 1000), s('2026-10-01', 1200)], [asset(s('2026-09-01', 300), s('2026-10-01', 350))]))
      .toEqual([s('2026-09-01', 700), s('2026-10-01', 850)]);
  });
  it('adds back a long-term liability', () => {
    expect(subtractHistories([s('2026-09-01', 500)], [{ liability: true, snapshots: [s('2026-09-01', 200)] }]))
      .toEqual([s('2026-09-01', 700)]);
  });
  it('an account starting later counts as 0 before', () => {
    expect(subtractHistories([s('2026-09-01', 1000), s('2026-10-10', 1500)], [asset(s('2026-10-10', 400))]))
      .toEqual([s('2026-09-01', 1000), s('2026-10-10', 1100)]);
  });
  it('a date only in the account history gets a point', () => {
    expect(subtractHistories([s('2026-09-01', 1000)], [asset(s('2026-09-01', 300), s('2026-09-15', 350))]))
      .toEqual([s('2026-09-01', 700), s('2026-09-15', 650)]);
  });
  it('account dates before the first total are dropped', () => {
    expect(subtractHistories([s('2026-09-01', 1000)], [asset(s('2026-08-01', 100), s('2026-09-01', 300))]))
      .toEqual([s('2026-09-01', 700)]);
  });
  it('rounds to cents', () => {
    expect(subtractHistories([s('2026-09-01', 0.3)], [asset(s('2026-09-01', 0.1))])).toEqual([s('2026-09-01', 0.2)]);
  });
});
