export function localToday(): string {
  return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
}

export function formatShortDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}
