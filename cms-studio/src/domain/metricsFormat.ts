import type { DailyTrafficPoint, SectionMetricBreakdown } from './models.ts';

export function formatDwellSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBounceRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '0.0%';
  const clamped = Math.min(1, Math.max(0, rate));
  return `${(clamped * 100).toFixed(1)}%`;
}

export interface TrendCoord {
  x: number;
  y: number;
  date: string;
  views: number;
  unique_visitors: number;
}

export interface DailyTrendGeometry {
  linePath: string;
  areaPath: string;
  coords: TrendCoord[];
  maxViews: number;
}

export function buildDailyTrendGeometry(
  points: DailyTrafficPoint[],
  width = 620,
  height = 220,
  pad = 28
): DailyTrendGeometry {
  if (!Array.isArray(points) || points.length === 0) {
    return { linePath: '', areaPath: '', coords: [], maxViews: 0 };
  }

  const maxViews = Math.max(1, ...points.map((p) => Number(p.views) || 0));
  const innerWidth = Math.max(1, width - pad * 2);
  const innerHeight = Math.max(1, height - pad * 2);
  const baselineY = height - pad;

  const coords: TrendCoord[] = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? pad + innerWidth / 2
        : pad + (idx / (points.length - 1)) * innerWidth;
    const ratio = (Number(pt.views) || 0) / maxViews;
    const y = baselineY - ratio * innerHeight;
    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      date: pt.date,
      views: Number(pt.views) || 0,
      unique_visitors: Number(pt.unique_visitors) || 0,
    };
  });

  if (coords.length === 1) {
    const c = coords[0];
    const linePath = `M ${pad} ${c.y} L ${width - pad} ${c.y}`;
    const areaPath = `M ${pad} ${baselineY} L ${pad} ${c.y} L ${width - pad} ${c.y} L ${width - pad} ${baselineY} Z`;
    return { linePath, areaPath, coords, maxViews };
  }

  const lineSegments = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = `M ${first.x} ${baselineY} ${coords
    .map((c) => `L ${c.x} ${c.y}`)
    .join(' ')} L ${last.x} ${baselineY} Z`;

  return {
    linePath: lineSegments,
    areaPath,
    coords,
    maxViews,
  };
}

const SECTION_LABELS: Record<string, { label: string; color: string }> = {
  blog: { label: 'Dev Blog', color: '#91f1ef' },
  project: { label: 'Proyectos', color: '#a78bfa' },
  event: { label: 'Eventos', color: '#f2a2ce' },
  landing: { label: 'Landing', color: '#34d399' },
};

export interface SectionBarItem {
  content_type: string;
  label: string;
  color: string;
  views: number;
  unique_visitors: number;
  avg_dwell_sec: number;
  bounce_rate: number;
  percentWidth: number;
}

export function buildSectionBars(breakdown: SectionMetricBreakdown[]): SectionBarItem[] {
  if (!Array.isArray(breakdown) || breakdown.length === 0) {
    return [];
  }
  const maxViews = Math.max(1, ...breakdown.map((b) => Number(b.views) || 0));
  return breakdown.map((item) => {
    const meta = SECTION_LABELS[item.content_type] ?? {
      label: item.content_type,
      color: '#91f1ef',
    };
    const views = Number(item.views) || 0;
    return {
      content_type: item.content_type,
      label: meta.label,
      color: meta.color,
      views,
      unique_visitors: Number(item.unique_visitors) || 0,
      avg_dwell_sec: Number(item.avg_dwell_sec) || 0,
      bounce_rate: Number(item.bounce_rate) || 0,
      percentWidth: Math.min(100, Math.max(0, (views / maxViews) * 100)),
    };
  });
}
