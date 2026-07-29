import { useState, type FormEvent } from 'react';
import { Building2, LogIn, AlertCircle } from 'lucide-react';
import { findAccount, type DemoAccount } from '@/lib/auth';
import { Button } from '@/components/ui/Button';

interface LoginProps {
  onLogin: (account: DemoAccount) => void;
}

export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const account = findAccount(email.trim(), password);
    if (!account) {
      setError('Correo o contraseña incorrectos.');
      return;
    }
    setError('');
    onLogin(account);
  }

  return (
    <div className="min-h-screen bg-ink-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-soft mb-3">
            <Building2 className="w-6 h-6 text-white" />
          </div>
          <h1 className="text-xl font-extrabold text-ink-900 tracking-tight">Livo</h1>
          <p className="text-xs text-ink-400 font-medium">Panel administrativo</p>
        </div>

        <form onSubmit={handleSubmit} className="card p-6 space-y-4">
          <div>
            <label className="label">Correo</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@livo.com"
              className="input"
              autoFocus
            />
          </div>
          <div>
            <label className="label">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-danger-50 border border-danger-200">
              <AlertCircle className="w-4 h-4 text-danger-600 shrink-0" />
              <p className="text-xs text-danger-700">{error}</p>
            </div>
          )}

          <Button type="submit" className="w-full">
            <LogIn className="w-4 h-4" /> Iniciar sesión
          </Button>
        </form>
      </div>
    </div>
  );
}
