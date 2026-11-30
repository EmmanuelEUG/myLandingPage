import type { CmsGatewayPort } from '../../application/ports.ts';
import { formatBounceRate, formatDwellSeconds } from '../../domain/metricsFormat.ts';
import type { MetricsPeriod, MetricsScope } from '../../domain/models.ts';
import { MetricsCharts } from '../components/MetricsCharts.tsx';
import { useMetricsStudio } from '../hooks/useMetricsStudio.ts';

export interface MetricsViewProps {
  gateway: CmsGatewayPort;
}

const PERIOD_OPTIONS: Array<{ value: MetricsPeriod; label: string }> = [
  { value: '1d', label: 'Últimas 24h' },
  { value: '7d', label: '7 días' },
  { value: '14d', label: '14 días' },
  { value: '30d', label: '30 días' },
  { value: '90d', label: '90 días' },
  { value: '1y', label: '1 año' },
];

const SCOPE_OPTIONS: Array<{ value: MetricsScope; label: string }> = [
  { value: 'all', label: 'Todo el sitio' },
  { value: 'blog', label: 'Dev Blog' },
  { value: 'project', label: 'Proyectos' },
  { value: 'event', label: 'Eventos' },
  { value: 'landing', label: 'Landing' },
];

export function MetricsView({ gateway }: MetricsViewProps) {
  const {
    period,
    setPeriod,
    scope,
    setScope,
    dashboard,
    loading,
    exporting,
    error,
    refresh,
    downloadCsv,
  } = useMetricsStudio(gateway);

  return (
    <div>
      <div
        className="glass-card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.85rem',
          marginBottom: '1.25rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <label className="mono-label" htmlFor="metrics-period">
            Periodo
          </label>
          <select
            id="metrics-period"
            className="select"
            style={{ width: 'auto', minWidth: '145px' }}
            value={period}
            onChange={(e) => setPeriod(e.target.value as MetricsPeriod)}
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <label className="mono-label" htmlFor="metrics-scope">
            Alcance
          </label>
          <select
            id="metrics-scope"
            className="select"
            style={{ width: 'auto', minWidth: '155px' }}
            value={scope}
            onChange={(e) => setScope(e.target.value as MetricsScope)}
          >
            {SCOPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem' }}>
          <button type="button" className="btn" onClick={() => void refresh()} disabled={loading}>
            {loading ? 'Actualizando...' : 'Recargar'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void downloadCsv()}
            disabled={exporting}
          >
            {exporting ? 'Exportando...' : 'Exportar CSV ↓'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="mono-label">Vistas totales</div>
          <div className="kpi-value">{dashboard ? dashboard.total_views : '—'}</div>
        </div>
        <div className="kpi-card">
          <div className="mono-label">Visitantes únicos</div>
          <div className="kpi-value">{dashboard ? dashboard.unique_visitors : '—'}</div>
        </div>
        <div className="kpi-card">
          <div className="mono-label">Permanencia promedio</div>
          <div className="kpi-value">
            {dashboard ? formatDwellSeconds(dashboard.avg_dwell_sec) : '—'}
          </div>
        </div>
        <div className="kpi-card">
          <div className="mono-label">Tasa de rebote</div>
          <div className="kpi-value">
            {dashboard ? formatBounceRate(dashboard.bounce_rate) : '—'}
          </div>
        </div>
      </div>

      {dashboard && (
        <MetricsCharts
          dailyTraffic={dashboard.daily_traffic}
          sectionBreakdown={dashboard.section_breakdown}
          topContent={dashboard.top_content}
        />
      )}
    </div>
  );
}
