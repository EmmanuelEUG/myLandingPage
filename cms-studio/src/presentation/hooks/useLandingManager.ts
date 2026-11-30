import { useCallback, useEffect, useState } from 'react';
import type { CmsGatewayPort } from '../../application/ports.ts';
import type {
  LandingProfile,
  LandingSectionName,
  PortfolioPayload,
} from '../../domain/models.ts';

export function useLandingManager(gateway: CmsGatewayPort) {
  const [portfolio, setPortfolio] = useState<PortfolioPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadLanding = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await gateway.getAdminLanding();
      setPortfolio(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la configuración de la landing.');
    } finally {
      setLoading(false);
    }
  }, [gateway]);

  useEffect(() => {
    void loadLanding();
  }, [loadLanding]);

  async function saveProfile(profile: LandingProfile) {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await gateway.updateProfile(profile);
      await loadLanding();
      setNotice('Perfil y manifiesto actualizados.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al actualizar el perfil.');
    } finally {
      setSaving(false);
    }
  }

  async function saveSectionItem(
    section: LandingSectionName,
    payload: Record<string, unknown>,
    itemId?: string
  ): Promise<boolean> {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await gateway.upsertSectionItem(section, payload, itemId);
      await loadLanding();
      setNotice(itemId ? 'Elemento actualizado.' : 'Nuevo elemento agregado.');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el elemento.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function deleteSectionItem(section: LandingSectionName, itemId: string) {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await gateway.deleteSectionItem(section, itemId);
      await loadLanding();
      setNotice('Elemento eliminado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el elemento.');
    } finally {
      setSaving(false);
    }
  }

  async function moveSectionItem(
    section: LandingSectionName,
    orderedIds: string[],
    index: number,
    delta: -1 | 1
  ) {
    const target = index + delta;
    if (target < 0 || target >= orderedIds.length) return;
    const nextOrder = [...orderedIds];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await gateway.reorderSectionItems(section, nextOrder);
      await loadLanding();
      setNotice('Orden actualizado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reordenar la sección.');
    } finally {
      setSaving(false);
    }
  }

  async function syncSnapshots() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await gateway.syncSnapshots();
      setNotice(`Snapshots JSON sincronizados (${res.portfolio_snapshot}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al sincronizar snapshots.');
    } finally {
      setSaving(false);
    }
  }

  return {
    portfolio,
    loading,
    saving,
    error,
    notice,
    loadLanding,
    saveProfile,
    saveSectionItem,
    deleteSectionItem,
    moveSectionItem,
    syncSnapshots,
  };
}
