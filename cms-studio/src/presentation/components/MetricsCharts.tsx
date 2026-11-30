import {
  buildDailyTrendGeometry,
  buildSectionBars,
  formatBounceRate,
  formatDwellSeconds,
} from '../../domain/metricsFormat.ts';
import type {
  ContentMetricRow,
  DailyTrafficPoint,
  SectionMetricBreakdown,
} from '../../domain/models.ts';

export interface MetricsChartsProps {
  dailyTraffic: DailyTrafficPoint[];
  sectionBreakdown: SectionMetricBreakdown[];
  topContent: ContentMetricRow[];
}

export function MetricsCharts({
  dailyTraffic,
  sectionBreakdown,
  topContent,
}: MetricsChartsProps) {
  const width = 620;
  const height = 220;
  const pad = 28;
  const trend = buildDailyTrendGeometry(dailyTraffic, width, height, pad);
  const bars = buildSectionBars(sectionBreakdown);

  return (
    <>
      <div className="charts-grid">
        <section className="glass-card" aria-label="Tendencia diaria de tráfico">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div>
              <div className="mono-label">Serie Temporal</div>
              <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.05rem' }}>Vistas diarias</h2>
            </div>
            <span className="badge">Máx: {trend.maxViews}</span>
          </div>

          {trend.coords.length === 0 ? (
            <p className="muted" style={{ padding: '2.5rem 0', textAlign: 'center', margin: 0 }}>
              Aún no hay eventos registrados en este rango de fechas.
            </p>
          ) : (
            <svg
              viewBox={`0 0 ${width} ${height}`}
              style={{ width: '100%', height: 'auto', display: 'block' }}
              role="img"
              aria-label="Gráfica de vistas diarias"
            >
              <defs>
                <linearGradient id="galaxyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#91f1ef" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="galaxyLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#91f1ef" />
                  <stop offset="55%" stopColor="#a78bfa" />
                  <stop offset="100%" stopColor="#f2a2ce" />
                </linearGradient>
              </defs>

              {[0.25, 0.5, 0.75, 1].map((step) => {
                const y = height - pad - (height - pad * 2) * step;
                return (
                  <line
                    key={step}
                    x1={pad}
                    y1={y}
                    x2={width - pad}
                    y2={y}
                    stroke="rgba(167,139,250,0.14)"
                    strokeDasharray="4 4"
                  />
                );
              })}

              <line
                x1={pad}
                y1={height - pad}
                x2={width - pad}
                y2={height - pad}
                stroke="rgba(240,238,246,0.22)"
              />

              <path d={trend.areaPath} fill="url(#galaxyAreaGrad)" />
              <path
                d={trend.linePath}
                fill="none"
                stroke="url(#galaxyLineGrad)"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {trend.coords.map((c) => (
                <g key={c.date}>
                  <circle cx={c.x} cy={c.y} r="4.2" fill="#080711" stroke="#91f1ef" strokeWidth="2.2" />
                  <title>{`${c.date}: ${c.views} vistas (${c.unique_visitors} únicos)`}</title>
                </g>
              ))}

              {trend.coords.length > 0 && (
                <>
                  <text x={pad} y={height - 7} fill="#8e8a9e" fontSize="10" fontFamily="DM Mono, monospace">
                    {trend.coords[0].date}
                  </text>
                  <text
                    x={width - pad}
                    y={height - 7}
                    textAnchor="end"
                    fill="#8e8a9e"
                    fontSize="10"
                    fontFamily="DM Mono, monospace"
                  >
                    {trend.coords[trend.coords.length - 1].date}
                  </text>
                </>
              )}
            </svg>
          )}
        </section>

        <section className="glass-card" aria-label="Distribución por sección">
          <div style={{ marginBottom: '1rem' }}>
            <div className="mono-label">Desglose</div>
            <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.05rem' }}>Por tipo de contenido</h2>
          </div>

          {bars.length === 0 ? (
            <p className="muted" style={{ padding: '2.5rem 0', textAlign: 'center', margin: 0 }}>
              Sin distribución disponible.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              {bars.map((bar) => (
                <div key={bar.content_type}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: '0.32rem' }}>
                    <strong>{bar.label}</strong>
                    <span className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                      {bar.views} vistas · {bar.unique_visitors} únicos
                    </span>
                  </div>
                  <div
                    style={{
                      height: '10px',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.06)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${bar.percentWidth}%`,
                        background: bar.color,
                        borderRadius: '999px',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="glass-card" aria-label="Ranking de contenidos">
        <div style={{ marginBottom: '0.85rem' }}>
          <div className="mono-label">Top Contenidos</div>
          <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.05rem' }}>Ranking por vistas y retención</h2>
        </div>

        {topContent.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No hay registros de telemetría para mostrar en la tabla.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Contenido / Slug</th>
                  <th>Vistas</th>
                  <th>Únicos</th>
                  <th>Permanencia</th>
                  <th>Rebote</th>
                </tr>
              </thead>
              <tbody>
                {topContent.map((row) => (
                  <tr key={`${row.content_type}:${row.content_slug}`}>
                    <td>
                      <span className="badge">{row.content_type}</span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{row.title || row.content_slug}</div>
                      <div className="muted" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
                        {row.content_slug}
                      </div>
                    </td>
                    <td>{row.views}</td>
                    <td>{row.unique_visitors}</td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>
                      {formatDwellSeconds(row.avg_dwell_sec)}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>
                      {formatBounceRate(row.bounce_rate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
