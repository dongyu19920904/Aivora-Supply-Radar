import assert from 'node:assert/strict';
import test from 'node:test';
import { requireRecentReport } from './radar-freshness';

test('a Shanghai report may still be from yesterday before the daily run', () => {
  const now = Date.parse('2026-12-29T23:30:00Z');
  requireRecentReport('2026-12-30', now);
  requireRecentReport('2026-12-29', now);
  for (const bad of ['2026-12-28', '2026-11-22', '2026-12-31', 'invalid']) {
    assert.throws(() => requireRecentReport(bad, now), /archive_stale/);
  }
});
