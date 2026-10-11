export function localToday(): string {
  return localDate(Date.now());
}

export function localDate(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
}

export function formatShortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}
