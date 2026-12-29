

export function formatEventWindow(start: string | undefined, end: string | undefined): string {
  const startDay = (start || '').slice(0, 10);
  const endDay = (end || '').slice(0, 10);
  if (!startDay) return 'date unknown';
  if (!endDay) return `${startDay} · ongoing`;
  if (endDay === startDay) return startDay;
  return `${startDay} → ${endDay}`;
}

export function formatCapacityOffline(
  bcmYr: number | undefined,
  mbd: number | undefined,
): string {
  const parts: string[] = [];
  if (typeof bcmYr === 'number' && bcmYr > 0) parts.push(`${bcmYr.toFixed(1)} bcm/yr`);
  if (typeof mbd === 'number' && mbd > 0) parts.push(`${mbd.toFixed(2)} mb/d`);
  return parts.length > 0 ? parts.join(' · ') : '';
}
