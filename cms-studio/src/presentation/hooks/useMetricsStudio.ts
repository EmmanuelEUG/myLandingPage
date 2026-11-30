import { useCallback, useEffect, useState } from 'react';
import type { CmsGatewayPort } from '../../application/ports.ts';
import type { MetricsDashboard, MetricsPeriod, MetricsScope } from '../../domain/models.ts';

export function useMetricsStudio(gateway: CmsGatewayPort) {
  const [period, setPeriod] = useState<MetricsPeriod>('30d');
  const [scope, setScope] = useState<MetricsScope>('all');
  const [dashboard, setDashboard] = useState<MetricsDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await gateway.getMetrics(period, scope);
      setDashboard(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar métricas.');
    } finally {
      setLoading(false);
    }
  }, [gateway, period, scope]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function downloadCsv() {
    setExporting(true);
    setError(null);
    try {
      const csv = await gateway.exportMetricsCsv(period, scope);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `telemetry-${period}-${scope}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible exportar el CSV.');
    } finally {
      setExporting(false);
    }
  }

  return {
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
  };
}
