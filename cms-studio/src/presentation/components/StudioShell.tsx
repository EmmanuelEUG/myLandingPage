import type { ReactNode } from 'react';
import type { User } from '../../domain/models.ts';

export type StudioTab = 'metrics' | 'posts' | 'landing';

export interface StudioShellProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  user: User;
  apiOnline: boolean | null;
  portfolioUrl: string;
  onLogout: () => void;
  children: ReactNode;
}

const TAB_META: Array<{ id: StudioTab; label: string; tag: string; heading: string }> = [
  { id: 'metrics', label: 'Métricas', tag: '01', heading: 'Telemetría & Tráfico' },
  { id: 'posts', label: 'Blog & Borradores', tag: '02', heading: 'Editor del Dev Blog' },
  { id: 'landing', label: 'Landing Manager', tag: '03', heading: 'Secciones del Portafolio' },
];

export function StudioShell({
  activeTab,
  onSelectTab,
  user,
  apiOnline,
  portfolioUrl,
  onLogout,
  children,
}: StudioShellProps) {
  const currentMeta = TAB_META.find((t) => t.id === activeTab) ?? TAB_META[0];
  const dotClass = apiOnline === true ? 'ok' : apiOnline === false ? 'error' : 'warn';
  const healthLabel =
    apiOnline === true ? 'API online' : apiOnline === false ? 'API desconectada' : 'Verificando API';

  return (
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <div>
          <div className="orbital-brand">
            <div className="orbital-mark" aria-hidden="true" />
            <div>
              <div className="mono-label">GALAXY CMS</div>
              <strong>Emmanuel Studio</strong>
            </div>
          </div>

          <nav className="nav-stack" aria-label="Secciones del Studio">
            {TAB_META.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => onSelectTab(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="nav-tab-tag">{tab.tag}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="status-pill" title="Estado de conexión con cms-api">
            <span className={`status-dot ${dotClass}`} />
            <span>{healthLabel}</span>
          </div>

          <div>
            <div className="mono-label">Operador</div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>
              {user.display_name || user.username}
            </div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>
              {user.email}
            </div>
          </div>

          <a
            href={portfolioUrl}
            target="_blank"
            rel="noreferrer"
            className="btn"
          >
            Ver portafolio ↗
          </a>

          <button type="button" className="btn btn-danger" onClick={onLogout}>
            Cerrar sesión
          </button>
        </div>
      </aside>

      <main className="studio-main">
        <header className="studio-topbar">
          <div className="topbar-title">
            <div className="mono-label">CMS · MÓDULO {currentMeta.tag}</div>
            <h1>{currentMeta.heading}</h1>
          </div>
          <div className="topbar-actions">
            <span className="badge">{user.role.toUpperCase()}</span>
          </div>
        </header>

        {children}
      </main>
    </div>
  );
}
