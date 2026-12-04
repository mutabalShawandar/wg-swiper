/** Formats an ISO `YYYY-MM-DD` date as month + year in the UI language (e.g. "Feb. 2027"). */
export function formatMonthYear(iso: string, language: string): string {
  const [y, m] = iso.split('-').map(Number);
  if (!y || !m) return iso;
  // UTC avoids the date shifting a month in negative-offset time zones.
  const date = new Date(Date.UTC(y, m - 1, 1));
  return new Intl.DateTimeFormat(language, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
