/** "16. bis 18. Dezember 2026", "30. März bis 1. April 2026" or a single day. Plain TypeScript: the build scripts import it too. */
export function weekRange(days: string[]): string {
  const [first, last] = [days[0], days[days.length - 1]].map(day => new Date(`${day}T12:00:00Z`));
  const text = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('de-DE', { ...options, timeZone: 'UTC' });
  const end = text(last, { day: 'numeric', month: 'long', year: 'numeric' });
  if (days.length === 1) return end;
  if (first.getUTCFullYear() !== last.getUTCFullYear()) return `${text(first, { day: 'numeric', month: 'long', year: 'numeric' })} bis ${end}`;
  return first.getUTCMonth() === last.getUTCMonth() ? `${first.getUTCDate()}. bis ${end}` : `${text(first, { day: 'numeric', month: 'long' })} bis ${end}`;
}
