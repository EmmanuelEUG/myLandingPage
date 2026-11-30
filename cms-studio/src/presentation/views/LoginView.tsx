import { useState, type FormEvent } from 'react';

export interface LoginViewProps {
  apiBase: string;
  initialNotice?: string | null;
  onLogin: (email: string, password: string) => Promise<void>;
}

export function LoginView({ apiBase, initialNotice, onLogin }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialNotice ?? null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Ingresa tu correo y contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      await onLogin(email.trim(), password);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No fue posible iniciar sesión.';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-stage">
      <div className="login-card">
        <div className="orbital-brand">
          <div className="orbital-mark" aria-hidden="true" />
          <div>
            <div className="mono-label">EMMANUEL URBINA · AWS SAAS CMS</div>
            <h1 style={{ margin: '0.15rem 0 0', fontSize: '1.45rem' }}>Emmanuel Studio</h1>
          </div>
        </div>

        <p className="muted" style={{ marginTop: 0, marginBottom: '1.35rem', fontSize: '0.92rem' }}>
          Inicia sesión para gestionar métricas, artículos del Dev Blog y secciones de la landing.
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-email">Correo administrativo</label>
            <input
              id="login-email"
              type="email"
              className="input"
              autoComplete="email"
              placeholder="admin@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Contraseña</label>
            <input
              id="login-password"
              type="password"
              className="input"
              autoComplete="current-password"
              placeholder="••••••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '0.5rem', padding: '0.78rem 1rem' }}
            disabled={submitting}
          >
            {submitting ? 'Autenticando...' : 'Entrar al Studio'}
          </button>
        </form>

        <div className="muted" style={{ marginTop: '1.25rem', fontSize: '0.76rem', fontFamily: 'var(--font-mono)' }}>
          Endpoint activo: {apiBase}
        </div>
      </div>
    </div>
  );
}
