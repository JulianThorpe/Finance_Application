import { RANGES, type Range, type Summary, type Tone } from '../lib/history';
import { describeSummary } from '../lib/format';

const TONE_TEXT: Record<Tone, string> = { good: 'text-green-700', bad: 'text-red-600', neutral: 'text-gray-500' };

// "+4.2% · +AUD 502.10 since 10 Oct" with the 1M/3M/1Y/All range buttons.
export default function HistorySummary({ summary, range, onRange, currency }: {
  summary: Summary; range: Range; onRange: (r: Range) => void; currency: string;
}) {
  const { period, pctText, deltaText } = describeSummary(summary, range, currency);
  const tone = TONE_TEXT[summary.tone];
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm">
        {pctText && <span className={`font-semibold ${tone}`}>{pctText}</span>}
        {pctText && ' · '}
        <span className={pctText ? 'text-gray-600' : `font-semibold ${tone}`}>{deltaText} {period}</span>
      </p>
      <div className="flex gap-1" role="group" aria-label="Chart range">
        {RANGES.map((r) => {
          // A range longer than the history would show the same change as All.
          const reachable = summary.available.includes(r);
          return (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => onRange(r)} disabled={!reachable}
                    title={reachable ? undefined : `Not enough history yet for ${r}`}
                    className={`rounded px-2 py-0.5 text-xs ${range === r ? 'bg-blue-600 text-white'
                      : reachable ? 'border text-gray-700' : 'border text-gray-300'}`}>
              {r}
            </button>
          );
        })}
      </div>
    </div>
  );
}
