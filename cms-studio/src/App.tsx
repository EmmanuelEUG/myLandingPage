import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from './domain/models.ts';
import { HttpCmsGateway } from './infrastructure/httpCmsClient.ts';
import { BrowserSessionAdapter } from './infrastructure/sessionStorage.ts';
import { StudioShell, type StudioTab } from './presentation/components/StudioShell.tsx';
import { LoginView } from './presentation/views/LoginView.tsx';

const API_BASE =
  import.meta.env.VITE_CMS_API_BASE || 'http://localhost:8080';
const PORTFOLIO_URL =
  import.meta.env.VITE_PORTFOLIO_URL || 'http://127.0.0.1:5500';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>('metrics');

  const session = useMemo(() => new BrowserSessionAdapter(), []);

  const handleUnauthorized = useCallback(() => {
    setUser(null);
    setSessionNotice('Tu sesión expiró o dejó de ser válida. Inicia sesión nuevamente.');
  }, []);

  const gateway = useMemo(
    () =>
      new HttpCmsGateway({
        apiBase: API_BASE,
        session,
        onUnauthorized: handleUnauthorized,
      }),
    [session, handleUnauthorized]
  );

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        await gateway.checkHealth();
        if (active) setApiOnline(true);
      } catch {
        if (active) setApiOnline(false);
      }

      const token = session.getToken();
      if (!token) {
        if (active) setCheckingSession(false);
        return;
      }

      try {
        const me = await gateway.getMe();
        if (active) {
          setUser(me);
          setSessionNotice(null);
        }
      } catch {
        session.clearToken();
        if (active) setUser(null);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [gateway, session]);

  async function handleLogin(email: string, password: string) {
    const auth = await gateway.login(email, password);
    setSessionNotice(null);
    setUser(auth.user);
    setApiOnline(true);
  }

  function handleLogout() {
    session.clearToken();
    setUser(null);
    setSessionNotice(null);
  }

  return (
    <>
      <div className="cosmic-backdrop" aria-hidden="true" />
      {checkingSession ? (
        <div className="login-stage">
          <div className="glass-card" style={{ padding: '1.5rem 2rem' }}>
            <span className="mono-label">Sincronizando órbita con cms-api...</span>
          </div>
        </div>
      ) : !user ? (
        <LoginView
          apiBase={gateway.apiBase}
          initialNotice={sessionNotice}
          onLogin={handleLogin}
        />
      ) : (
        <StudioShell
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          user={user}
          apiOnline={apiOnline}
          portfolioUrl={PORTFOLIO_URL}
          onLogout={handleLogout}
        >
          {activeTab === 'metrics' && (
            <div className="glass-card">
              <div className="mono-label">Módulo Métricas listo</div>
              <p className="muted" style={{ marginBottom: 0 }}>
                Conecta aquí el dashboard de analítica (Task 10).
              </p>
            </div>
          )}
          {activeTab === 'posts' && (
            <div className="glass-card">
              <div className="mono-label">Editor de Blog listo</div>
              <p className="muted" style={{ marginBottom: 0 }}>
                Conecta aquí el editor por bloques y subida de imágenes (Task 11).
              </p>
            </div>
          )}
          {activeTab === 'landing' && (
            <div className="glass-card">
              <div className="mono-label">Gestor de Landing listo</div>
              <p className="muted" style={{ marginBottom: 0 }}>
                Conecta aquí el gestor de secciones del portafolio (Task 12).
              </p>
            </div>
          )}
        </StudioShell>
      )}
    </>
  );
}

export default App;
