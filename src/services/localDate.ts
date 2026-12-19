/**
 * Local calendar date helpers.
 *
 * `new Date().toISOString().split('T')[0]` returns the UTC date, which rolls
 * over at 07:00 WIB. Every daily streak, quota, and target must follow the
 * learner's local midnight instead.
 */
export function localDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Adds whole days to a local calendar date without drifting across DST. */
export function localDateKeyPlus(days: number, from: Date = new Date()): string {
  const next = new Date(from.getTime());
  next.setDate(next.getDate() + days);
  return localDateKey(next);
}
