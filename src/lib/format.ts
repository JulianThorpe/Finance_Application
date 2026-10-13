import { formatShortDate } from './dates';
import type { Range, Summary } from './history';

function formatPct(p: number): string {
  if (p === 0) return '0.0%';
  if (Math.abs(p) < 0.05) return `${p > 0 ? '+' : '-'}<0.1%`; // a real move too small for one decimal
  return `${p > 0 ? '+' : ''}${p.toFixed(1)}%`;
}

function formatDelta(d: number, currency: string): string {
  const sign = d > 0 ? '+' : d < 0 ? '-' : '';
  return `${sign}${currency} ${Math.abs(d).toFixed(2)}`;
}

// Text for a summary, shared by the visible line and the chart's accessible label.
export function describeSummary(summary: Summary, range: Range, currency: string) {
  const period = range === 'All' ? `since ${formatShortDate(summary.since)}` : `over ${range}`;
  const pctText = summary.displayPct === null ? null : formatPct(summary.displayPct);
  const deltaText = formatDelta(summary.delta, currency);
  return { period, pctText, deltaText, headline: `${pctText ?? deltaText} ${period}` };
}
