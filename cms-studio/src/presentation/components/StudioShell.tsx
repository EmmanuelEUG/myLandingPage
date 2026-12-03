import { useState, type FormEvent, type ReactNode } from 'react';
import type { User } from '../../domain/models.ts';

export type StudioTab = 'metrics' | 'posts' | 'landing';

export interface StudioShellProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  user: User;
  apiOnline: boolean | null;
  portfolioUrl: string;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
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
  onChangePassword,
  onLogout,
  children,
}: StudioShellProps) {
  const currentMeta = TAB_META.find((t) => t.id === activeTab) ?? TAB_META[0];
  const dotClass = apiOnline === true ? 'ok' : apiOnline === false ? 'error' : 'warn';
  const healthLabel =
    apiOnline === true ? 'API online' : apiOnline === false ? 'API desconectada' : 'Verificando API';

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdOk, setPwdOk] = useState<string | null>(null);

  function openPasswordModal() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwdError(null);
    setPwdOk(null);
    setPwdOpen(true);
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPwdError(null);
    setPwdOk(null);

    if (newPassword.length < 8) {
      setPwdError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('Las nuevas contraseñas no coinciden.');
      return;
    }

    setPwdSaving(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setPwdOk('Contraseña actualizada correctamente.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'No fue posible cambiar la contraseña.');
    } finally {
      setPwdSaving(false);
    }
  }

  return (
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <div>
          <div className="sidebar-top-row">
            <div className="orbital-brand">
              <div className="orbital-mark" aria-hidden="true" />
              <div>
                <div className="mono-label">GALAXY CMS</div>
                <strong>Emmanuel Studio</strong>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-sm mobile-account-btn"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              <span className={`status-dot ${dotClass}`} aria-hidden="true" />
              <span>{mobileMenuOpen ? 'Cerrar ×' : 'Cuenta ▾'}</span>
            </button>
          </div>

          <nav className="nav-stack" aria-label="Secciones del Studio">
            {TAB_META.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => {
                  onSelectTab(tab.id);
                  setMobileMenuOpen(false);
                }}
              >
                <span>{tab.label}</span>
                <span className="nav-tab-tag">{tab.tag}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className={`sidebar-footer ${mobileMenuOpen ? 'is-open' : ''}`}>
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

          <a href={portfolioUrl} target="_blank" rel="noreferrer" className="btn">
            Ver portafolio ↗
          </a>

          <button type="button" className="btn" onClick={openPasswordModal}>
            Cambiar contraseña
          </button>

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

      {pwdOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwd-modal-title"
        >
          <div className="modal-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
              <div>
                <div className="mono-label">SEGURIDAD</div>
                <h2 id="pwd-modal-title" style={{ margin: '0.15rem 0 0', fontSize: '1.2rem' }}>
                  Cambiar contraseña
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPwdOpen(false)}
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>

            {pwdError && <div className="alert alert-error">{pwdError}</div>}
            {pwdOk && <div className="alert alert-ok">{pwdOk}</div>}

            <form onSubmit={(e) => void handlePasswordSubmit(e)}>
              <div className="field">
                <label htmlFor="pwd-current">Contraseña actual</label>
                <input
                  id="pwd-current"
                  type="password"
                  className="input"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={pwdSaving}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="pwd-new">Nueva contraseña (mín. 8 caracteres)</label>
                <input
                  id="pwd-new"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={pwdSaving}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="pwd-confirm">Confirmar nueva contraseña</label>
                <input
                  id="pwd-confirm"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={pwdSaving}
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
                <button type="button" className="btn" onClick={() => setPwdOpen(false)}>
                  Cerrar
                </button>
                <button type="submit" className="btn btn-primary" disabled={pwdSaving}>
                  {pwdSaving ? 'Actualizando...' : 'Guardar contraseña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
