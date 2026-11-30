import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(username, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <img src="./icon.svg" alt="" width={72} height={72} className="login-logo" />
        <h1>CATS Studio</h1>
        <p className="muted">Sublimación y artículos personalizados</p>

        <label className="field">
          <span className="label">Usuario</span>
          <input
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span className="label">Contraseña</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p className="alert alert-error">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
        <button type="button" className="link-btn" onClick={() => setShowHelp((s) => !s)}>
          ¿Olvidaste tu contraseña?
        </button>
        {showHelp && (
          <p className="alert alert-info">
            Las cuentas las administra el dueño del negocio. Pídele que restablezca tu contraseña.
          </p>
        )}
      </form>
    </div>
  );
}
