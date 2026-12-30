// Daily reports carry a Shanghai calendar date, not an import timestamp.
export function requireRecentReport(day: string, now = Date.now()) {
  const midnight = Date.parse(`${day}T00:00:00+08:00`);
  if (!Number.isFinite(midnight) || midnight > now || now - midnight >= 48 * 3600_000) {
    throw new Error(`archive_stale:${day}`);
  }
}
