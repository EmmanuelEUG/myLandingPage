import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDwellSeconds,
  formatBounceRate,
  buildDailyTrendGeometry,
  buildSectionBars,
} from '../src/domain/metricsFormat.ts';

test('formatDwellSeconds formats seconds as mm:ss and clamps negative or NaN values', () => {
  assert.equal(formatDwellSeconds(0), '00:00');
  assert.equal(formatDwellSeconds(75), '01:15');
  assert.equal(formatDwellSeconds(48.6), '00:49');
  assert.equal(formatDwellSeconds(-10), '00:00');
  assert.equal(formatDwellSeconds(Number.NaN), '00:00');
});

test('formatBounceRate converts 0..1 ratio to percentage string', () => {
  assert.equal(formatBounceRate(0), '0.0%');
  assert.equal(formatBounceRate(0.315), '31.5%');
  assert.equal(formatBounceRate(1), '100.0%');
  assert.equal(formatBounceRate(-0.2), '0.0%');
});

test('buildDailyTrendGeometry handles empty, single-point, and multi-point series without NaN', () => {
  const empty = buildDailyTrendGeometry([]);
  assert.equal(empty.linePath, '');
  assert.equal(empty.areaPath, '');
  assert.equal(empty.coords.length, 0);
  assert.equal(empty.maxViews, 0);

  const single = buildDailyTrendGeometry([
    { date: '2026-11-29', views: 12, unique_visitors: 8, avg_dwell_sec: 45 },
  ]);
  assert.equal(single.coords.length, 1);
  assert.ok(Number.isFinite(single.coords[0].x));
  assert.ok(Number.isFinite(single.coords[0].y));
  assert.ok(single.linePath.startsWith('M '));

  const multi = buildDailyTrendGeometry([
    { date: '2026-11-27', views: 5, unique_visitors: 4, avg_dwell_sec: 20 },
    { date: '2026-11-28', views: 20, unique_visitors: 14, avg_dwell_sec: 55 },
    { date: '2026-11-29', views: 10, unique_visitors: 8, avg_dwell_sec: 35 },
  ]);
  assert.equal(multi.maxViews, 20);
  assert.equal(multi.coords.length, 3);
  assert.ok(multi.coords[1].y < multi.coords[0].y); // Higher views sits higher (smaller SVG y)
  assert.ok(multi.areaPath.endsWith('Z'));
});

test('buildSectionBars computes proportional percentages and human labels', () => {
  assert.deepEqual(buildSectionBars([]), []);

  const bars = buildSectionBars([
    { content_type: 'blog', views: 60, unique_visitors: 40, avg_dwell_sec: 80, bounce_rate: 0.2 },
    { content_type: 'project', views: 30, unique_visitors: 20, avg_dwell_sec: 40, bounce_rate: 0.4 },
    { content_type: 'landing', views: 10, unique_visitors: 9, avg_dwell_sec: 25, bounce_rate: 0.5 },
  ]);
  assert.equal(bars.length, 3);
  assert.equal(bars[0].label, 'Dev Blog');
  assert.equal(bars[0].percentWidth, 100);
  assert.equal(bars[1].percentWidth, 50);
  assert.equal(Math.round(bars[2].percentWidth), 17);
});
